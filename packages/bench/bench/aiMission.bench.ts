/**
 * What a mission brain costs (AI plan D4), beside the melee brain's numbers of `ai.bench.ts`.
 *
 * A flat map of 192 and a mission's other side at its full: a camp of 12 held, a hall guarded by 6, 4 on patrol round
 * the map's middle, 6 riflemen in ambush, a spawner fed 2 footmen every 10 seconds and sending them in fours, a flee and
 * a surrender on conditions that never hold; 24 of the player's footmen walk the map attacking, so that the parts have
 * something to do (the ambush springs, the waves go, the camp fights). 600 ticks of play first, then 1800 measured,
 * five rounds; and the same world with no computer seated, for what the computer adds to a tick. Printed: milliseconds
 * a tick (the middle round) with and without, a think (mean, 95th percentile), and each module's time a think from a
 * sixth round with the world profiling.
 *
 * Run with `npm run bench -- bench/aiMission.bench.ts`, nothing else running
 */
import { it } from 'vitest'
import { type ComputerSystem, createWorld, type PlayerInit, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { ambush, type Brain, fleeWhen, guard, holdPosition, missionBrain, patrol, surrenderWhen, waveFrom } from '@v12-engine/engine/ai'
import { flatTerrain } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'

const WARM = 600
const MEASURED = 1800
const ROUNDS = 5
const PLAYER = 1
const ENEMY = 2

const brain = missionBrain({
	id: 'bench.mission',
	modules: [
		holdPosition('camp hall', { radius: 14, units: { type: 'footman', near: 'camp hall', within: 16 } }),
		guard('keep', { units: { type: 'footman', near: 'keep', within: 10 } }),
		patrol(
			[
				{ x: 80, z: 80 },
				{ x: 112, z: 80 },
				{ x: 112, z: 112 },
				{ x: 80, z: 112 }
			],
			{ units: { named: ['watch 1', 'watch 2', 'watch 3', 'watch 4'] } }
		),
		ambush({ x: 96, z: 150 }, { radius: 10, units: { type: 'rifleman' } }),
		waveFrom('pit', { group: 4, target: { x: 30, z: 30 } }),
		fleeWhen(() => false),
		surrenderWhen({ units: { type: 'townhall', max: 0 } })
	]
})
const game = { ...melee, brains: [brain] }
const players: PlayerInit[] = [
	{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
]

async function mission(seated: boolean): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(192), rules: game, seed: 7, players })
	world.spawn('townhall', ENEMY, { x: 160, z: 160 }, { name: 'camp hall' })
	world.spawn('castle', ENEMY, { x: 160, z: 40 }, { name: 'keep' })
	world.spawn('barracks', ENEMY, { x: 40, z: 160 }, { name: 'pit' })
	world.spawn('townhall', PLAYER, { x: 24, z: 24 })
	const row = (owner: number, type: string, count: number, x: number, z: number, name?: string) => {
		for (let i = 0; i < count; i++)
			world.spawn(type, owner, { x: x + (i % 4) * 1.5, z: z + Math.floor(i / 4) * 1.5 }, name ? { name: `${name} ${i + 1}` } : undefined)
	}
	row(ENEMY, 'footman', 12, 154, 150)
	row(ENEMY, 'footman', 6, 154, 44)
	row(ENEMY, 'footman', 4, 80, 80, 'watch')
	row(ENEMY, 'rifleman', 6, 94, 148)
	// the player's: four columns of six, sent across the map to fight what they meet
	const columns = [
		{ from: { x: 20, z: 60 }, to: { x: 170, z: 160 } },
		{ from: { x: 60, z: 20 }, to: { x: 165, z: 45 } },
		{ from: { x: 30, z: 100 }, to: { x: 96, z: 150 } },
		{ from: { x: 100, z: 30 }, to: { x: 40, z: 165 } }
	]
	for (const { from, to } of columns) {
		const ids: number[] = []
		for (let i = 0; i < 6; i++) ids.push(world.spawn('footman', PLAYER, { x: from.x + (i % 3) * 1.5, z: from.z + Math.floor(i / 3) * 1.5 }).id)
		world.issue({ type: 'attack', player: PLAYER, entities: ids, point: to })
	}
	// the mission's own rules feed the pit: two footmen every ten seconds
	world.addSystem({
		name: 'bench.pit',
		update(at) {
			if (at.tick % 300 === 0) for (let i = 0; i < 2; i++) at.spawn('footman', ENEMY, { x: 36 + i * 1.5, z: 154 })
		}
	})
	if (seated) world.computers.seat(ENEMY, { every: 1, brain })
	return world
}

const f = (ms: number, digits = 3) => ms.toFixed(digits)
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

it('a mission brain at play', async () => {
	setDebugChecks(false)
	const ticks: Record<string, number[]> = { with: [], without: [] }
	const thinks: number[] = []
	for (let round = 0; round < ROUNDS; round++) {
		for (const seated of [true, false]) {
			const world = await mission(seated)
			for (let i = 0; i < WARM; i++) world.step()
			const seat = seated ? (world.computers.get(ENEMY) as ComputerSystem<Brain>) : undefined
			let seen = seat?.computer.thinks ?? 0
			const start = performance.now()
			for (let i = 0; i < MEASURED; i++) {
				world.step()
				if (seat && seat.computer.thinks !== seen) {
					seen = seat.computer.thinks
					thinks.push(seat.timing().last)
				}
			}
			ticks[seated ? 'with' : 'without'].push((performance.now() - start) / MEASURED)
			world.dispose()
		}
	}
	const profiled = await mission(true)
	for (let i = 0; i < WARM; i++) profiled.step()
	profiled.scheduler.profiling = true
	for (let i = 0; i < MEASURED; i++) profiled.step()
	const timing = (profiled.computers.get(ENEMY) as ComputerSystem<Brain>).timing()
	const brainOf = (profiled.computers.get(ENEMY) as ComputerSystem<Brain>).computer
	const decided = brainOf.decisions.list().filter((decision) => decision.kind === 'mission').length
	profiled.dispose()
	const sorted = [...thinks].sort((a, b) => a - b)
	const mean = thinks.reduce((sum, ms) => sum + ms, 0) / Math.max(1, thinks.length)
	process.stdout.write(
		`AI mission brain: ${f(middle(ticks.with))} ms a tick with it, ${f(middle(ticks.without))} without; ` +
			`a think ${f(mean)} mean, ${f(sorted[Math.floor(sorted.length * 0.95)] ?? 0)} p95 (${thinks.length} thinks); ` +
			`snapshot ${f(timing.snapshot ?? 0)}, knowledge ${f(timing.knowledge ?? 0)}, ` +
			`${Object.entries(timing.modules ?? {})
				.map(([id, ms]) => `${id} ${f(ms)}`)
				.join(', ')}; ${decided} decisions of its parts in the profiled round\n`
	)
}, 600_000)
