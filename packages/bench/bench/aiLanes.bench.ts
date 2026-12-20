/**
 * What the lanes brain costs (AI plan D5), beside the melee brain's numbers of `ai.bench.ts` and the mission brain's of
 * `aiMission.bench.ts`.
 *
 * The lanes game of `lanesGame.ts` (a map of 96, three lanes, a wave a lane every 20 seconds, two heroes a side), two
 * against two computers; and the same game with no computer seated (the heroes stand at home), for what the computers add
 * to a tick (their heroes' fights included: the two games differ by them). A minute of play first, then two measured,
 * three rounds. Printed: milliseconds a tick (the middle round) with and without, a think (mean, 95th percentile, over
 * the four seats), and each module's time a think from a fourth round with the world profiling.
 *
 * Run with `npm run bench -- bench/aiLanes.bench.ts`, nothing else running
 */
import { it } from 'vitest'
import type { ComputerSystem } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import type { Brain } from '@v12-engine/engine/ai'
import { BLUE, lanesWorld, RED } from 'example/src/scenes/lanesGame'

const WARM = 1800
const MEASURED = 3600
const ROUNDS = 3
const SEATS = [...BLUE, ...RED]

const f = (ms: number, digits = 3) => ms.toFixed(digits)
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

it('the lanes brain at play, two against two', async () => {
	setDebugChecks(false)
	const ticks: Record<string, number[]> = { with: [], without: [] }
	const thinks: number[] = []
	for (let round = 0; round < ROUNDS; round++) {
		for (const seated of [true, false]) {
			const world = await lanesWorld({ computers: seated ? SEATS : [] })
			for (let i = 0; i < WARM; i++) world.step()
			const seats = seated ? SEATS.map((player) => world.computers.get(player) as ComputerSystem<Brain>) : []
			const seen = seats.map((seat) => seat.computer.thinks)
			const start = performance.now()
			for (let i = 0; i < MEASURED; i++) {
				world.step()
				seats.forEach((seat, k) => {
					if (seat.computer.thinks === seen[k]) return
					seen[k] = seat.computer.thinks
					thinks.push(seat.timing().last)
				})
			}
			ticks[seated ? 'with' : 'without'].push((performance.now() - start) / MEASURED)
			world.dispose()
		}
	}
	const profiled = await lanesWorld({ computers: SEATS })
	for (let i = 0; i < WARM; i++) profiled.step()
	profiled.scheduler.profiling = true
	for (let i = 0; i < MEASURED; i++) profiled.step()
	const timing = (profiled.computers.get(BLUE[0]) as ComputerSystem<Brain>).timing()
	profiled.dispose()
	const sorted = [...thinks].sort((a, b) => a - b)
	const mean = thinks.reduce((sum, ms) => sum + ms, 0) / Math.max(1, thinks.length)
	process.stdout.write(
		`AI lanes brain: ${f(middle(ticks.with))} ms a tick with four, ${f(middle(ticks.without))} without; ` +
			`a think ${f(mean)} mean, ${f(sorted[Math.floor(sorted.length * 0.95)] ?? 0)} p95 (${thinks.length} thinks); ` +
			`snapshot ${f(timing.snapshot ?? 0)}, knowledge ${f(timing.knowledge ?? 0)}, ` +
			`${Object.entries(timing.modules ?? {})
				.map(([id, ms]) => `${id} ${f(ms)}`)
				.join(', ')}\n`
	)
}, 600_000)
