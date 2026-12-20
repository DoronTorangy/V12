/**
 * A thousand units walking across the map (P19): a tick of the simulation, and the crowd's state read back for every
 * walker, as the movement does each tick (`Navigation.readAgent`). Run with `npm run bench`.
 */
import { it } from 'vitest'
import { type AvoidanceLevel, createWorld, type PlayerInit, Rng, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { flatTerrain } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'

const SIZE = 256
const UNITS = 1000
const TICKS = 300
const READS = 200

/** The middle of a list of timings */
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

it(`${UNITS} units walking across the map`, async () => {
	setDebugChecks(false)
	const players: PlayerInit[] = [
		{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
		{ id: 1, name: 'Player', team: 1, color: [0, 0, 1] }
	]
	const avoidance = (process.env.AVOID ?? 'medium') as AvoidanceLevel
	const world = await createWorld({ terrain: flatTerrain(SIZE), rules: melee, seed: 7, players, navigation: { avoidance } })
	const rng = new Rng(5)
	const ids: number[] = []
	for (let i = 0; i < UNITS; i++) ids.push(world.spawn('footman', 1, { x: 16 + rng.range(0, 60), z: 16 + rng.range(0, SIZE - 32) }).id)
	for (let i = 0; i < 3; i++) world.step()
	for (let i = 0; i < ids.length; i += 50) {
		world.issue({
			type: 'order',
			player: 1,
			entities: ids.slice(i, i + 50),
			order: { type: 'move', point: { x: SIZE - 30, z: 20 + ((i / 50) * (SIZE - 40)) / 20 } }
		})
	}
	for (let i = 0; i < 30; i++) world.step()
	const ticks: number[] = []
	for (let i = 0; i < TICKS; i++) {
		const start = performance.now()
		world.step()
		ticks.push(performance.now() - start)
	}
	const agent = {} as Parameters<World['nav']['readAgent']>[1]
	const reads: number[] = []
	let sum = 0
	for (let round = 0; round < READS; round++) {
		const start = performance.now()
		for (const id of ids) if (world.nav.readAgent(id, agent)) sum += agent.x + agent.cx + agent.nx
		reads.push(performance.now() - start)
	}
	process.stdout.write(
		`WALKING (${avoidance}): ${UNITS} units, ${median(ticks).toFixed(3)} ms a tick; every agent read ${(median(reads) * 1000).toFixed(0)} µs (${sum > 0 ? 'read' : 'none'})\n`
	)
	world.dispose()
}, 600_000)
