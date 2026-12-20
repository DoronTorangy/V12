/**
 * What the computer players cost (AI plan F1): the reference every later item of the plan is measured against.
 *
 * One map, made by melee's generator (the preset's ground, a mine at each start and more about, camps, woods), 256
 * cells wide, with a start for each of 12 players, every player against every other. The computer plays the first 2,
 * 4, 8 or 12 of them (the melee brain, normal); the others keep their towns and do nothing, so that the world is the
 * same and only the number of computers changes. 1800 ticks of build-up, then 1800 measured.
 *
 * Printed for each: milliseconds a tick (the middle of five rounds), a think (mean, 95th percentile, the longest, over
 * every think of the five rounds), the computers' share of a tick (all their thinks over the ticks measured), the heap
 * the game holds after, and from a sixth round with the world profiling: each module's time a think and the snapshot's
 * (`LocalSession.snapshot()` of the computer's seat, timed apart by the brain), the view's (the picture read) and the knowledge's (brought up to date), and the most
 * one pass of each module took (F2: what `warnAfterMs` is measured against). Profiling costs two clock readings a
 * system a tick, which is why it has a round of its own.
 *
 * And the threat map and the odds at 1000 units (A4): a flat map of 512 with 500 fighters a side in sight of each
 * other, the view made, then the map built (`view.threat.at`) and the odds of the two armies worked out, each timed over
 * many views (the middle of them).
 *
 * Run with `npm run bench -- bench/ai.bench.ts`, `NODE_OPTIONS=--expose-gc` for a steady heap, nothing else running
 * (`browser-tests-speed`: the browser suite and benches skew each other)
 */
import { it } from 'vitest'
import { type ComputerSystem, createRegistry, createWorldFromMap, type GameMap, generateMap, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { AiView, type Brain } from '@v12-engine/engine/ai'
import { createWorld, LocalSession, type PlayerInit, Rng } from '@v12-engine/engine'
import { flatTerrain } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'

const SIZE = 256
const PLAYERS = 12
/** Ticks before measuring (the towns get going: workers, farms, barracks, the first waves), and measured */
const WARM = 1800
const MEASURED = 1800
const ROUNDS = 5
/** Melee allows 8 players: the bench's game is melee with room for 12 */
const game = { ...melee, maxPlayers: PLAYERS }

let made: GameMap | undefined
/** The map, made once: the generator takes a while on a map this size, and every round plays the same one */
function arena(): GameMap {
	made ??= generateMap(melee.generator!, { seed: 11, width: SIZE, depth: SIZE, players: PLAYERS }, createRegistry(game)).map
	return made
}

async function match(computers: number): Promise<World> {
	const map = arena()
	const world = await createWorldFromMap({ map: structuredClone(map), rules: game, seed: 7 })
	const starts = map.players.filter((player) => player.start)
	for (const player of starts.slice(0, computers)) {
		const enemyBases = starts.filter((other) => other.id !== player.id).map((other) => other.start!)
		world.computers.seat(player.id, { enemyBases, difficulty: 'normal' })
	}
	return world
}

/** The heap in use, collected first where Node lets us (`NODE_OPTIONS=--expose-gc`): noisy otherwise */
const heapMb = () => {
	global.gc?.()
	return process.memoryUsage().heapUsed / 1024 / 1024
}

const seatsOf = (world: World) => world.computers.list().map((player) => world.computers.get(player) as ComputerSystem<Brain>)

/** Steps the world `ticks` times; each think that ends meanwhile is added to `thinks`, in milliseconds */
function play(world: World, ticks: number, thinks?: number[]): void {
	const seats = seatsOf(world)
	const seen = seats.map((seat) => seat.computer.thinks)
	for (let i = 0; i < ticks; i++) {
		world.step()
		if (!thinks) continue
		seats.forEach((seat, s) => {
			const brain = seat.computer
			if (brain.thinks === seen[s] || brain.busy) return
			seen[s] = brain.thinks
			thinks.push(seat.timing().last)
		})
	}
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
const f = (ms: number, digits = 3) => ms.toFixed(digits)

const measure = (computers: number) => async () => {
	setDebugChecks(false)
	const ticks: number[] = []
	const thinks: number[] = []
	let heap = 0
	for (let round = 0; round < ROUNDS; round++) {
		const before = heapMb()
		const world = await match(computers)
		play(world, WARM)
		const start = performance.now()
		play(world, MEASURED, thinks)
		ticks.push((performance.now() - start) / MEASURED)
		if (round === Math.floor(ROUNDS / 2)) heap = heapMb() - before
		world.dispose()
	}

	// a round with the world profiling: what each module and the snapshot take
	const profiled = await match(computers)
	play(profiled, WARM)
	profiled.scheduler.profiling = true
	play(profiled, MEASURED)
	const modules: Record<string, number[]> = {}
	const longest: Record<string, number> = {}
	const snapshots: number[] = []
	const views: number[] = []
	const knowledge: number[] = []
	for (const seat of seatsOf(profiled) as ComputerSystem<Brain>[]) {
		const timing = seat.timing()
		for (const [id, ms] of Object.entries(timing.modules ?? {})) (modules[id] ??= []).push(ms)
		for (const [id, ms] of Object.entries(timing.longestByModule ?? {})) longest[id] = Math.max(longest[id] ?? 0, ms)
		if (timing.snapshot !== undefined) snapshots.push(timing.snapshot)
		if (timing.view !== undefined) views.push(timing.view)
		if (timing.knowledge !== undefined) knowledge.push(timing.knowledge)
	}
	profiled.dispose()

	const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
	const sorted = [...thinks].sort((a, b) => a - b)
	const tick = [...ticks].sort((a, b) => a - b)[Math.floor(ROUNDS / 2)]
	const share = thinks.reduce((sum, ms) => sum + ms, 0) / (MEASURED * ROUNDS)
	process.stdout.write(
		`AI ${computers} computers: ${f(tick)} ms a tick (rounds ${ticks.map((ms) => f(ms)).join(', ')}); ` +
			`a think ${f(mean(thinks))} mean, ${f(percentile(sorted, 0.95))} p95, ${f(sorted.at(-1) ?? 0)} max (${thinks.length} thinks); ` +
			`computers ${f(share)} ms of a tick (${f((share / tick) * 100, 1)}%); heap ${f(heap, 1)} MB; ` +
			`a think by part: snapshot ${f(mean(snapshots))}, view ${f(mean(views))}, knowledge ${f(mean(knowledge))}, ${Object.entries(modules)
				.map(([id, ms]) => `${id} ${f(mean(ms))}`)
				.join(', ')}; ` +
			`the most a pass took: ${Object.entries(longest)
				.sort((a, b) => b[1] - a[1])
				.slice(0, 6)
				.map(([id, ms]) => `${id} ${f(ms)}`)
				.join(', ')}\n`
	)
}

for (const computers of [2, 4, 8, 12]) it(`${computers} computers at play`, measure(computers), 1_200_000)

/**
 * What slicing does (F2): the budget spreads a think over ticks, so it changes the longest tick, not the mean. Twelve
 * computers with no budget, then with three modules a tick, each over one round: milliseconds a tick (mean, p99, the
 * longest of the measured ticks) and the ticks a think took
 */
it('12 computers, their thinks sliced over ticks', async () => {
	setDebugChecks(false)
	for (const budget of [undefined, { modulesPerTick: 3 }]) {
		const map = arena()
		const world = await createWorldFromMap({ map: structuredClone(map), rules: game, seed: 7 })
		const starts = map.players.filter((player) => player.start)
		for (const player of starts) {
			const enemyBases = starts.filter((other) => other.id !== player.id).map((other) => other.start!)
			world.computers.seat(player.id, { enemyBases, difficulty: 'normal', ...(budget && { budget }) })
		}
		play(world, WARM)
		const ticks: number[] = []
		for (let i = 0; i < MEASURED; i++) {
			const start = performance.now()
			world.step()
			ticks.push(performance.now() - start)
		}
		const sorted = [...ticks].sort((a, b) => a - b)
		const spans = (seatsOf(world) as ComputerSystem<Brain>[]).map((seat) => seat.timing().ticks ?? 1)
		process.stdout.write(
			`AI 12 computers ${budget ? `sliced at ${budget.modulesPerTick} modules a tick` : 'with no budget'}: a tick ${f(
				ticks.reduce((sum, ms) => sum + ms, 0) / MEASURED
			)} mean, ${f(percentile(sorted, 0.99))} p99, ${f(sorted.at(-1) ?? 0)} max; a think over ${Math.min(...spans)} to ${Math.max(...spans)} ticks\n`
		)
		world.dispose()
	}
}, 600_000)

/** The middle of a list of timings */
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

it('the threat map and the odds at 1000 units', async () => {
	setDebugChecks(false)
	const size = 512
	const players: PlayerInit[] = [
		{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
		{ id: 1, name: 'Player', team: 1, color: [0, 0, 1] },
		{ id: 2, name: 'Enemy', team: 2, color: [1, 0, 0] }
	]
	const world = await createWorld({ terrain: flatTerrain(size), rules: melee, seed: 7, players })
	// each side's army spread over the middle of the map, mixed, every unit of one in sight of some of the other
	const rng = new Rng(3)
	const types = ['footman', 'footman', 'rifleman', 'gryphon', 'priest', 'catapult']
	for (let i = 0; i < 1000; i++) {
		world.spawn(types[i % types.length], 1 + (i % 2), { x: 156 + rng.range(0, 200), z: 156 + rng.range(0, 200) })
	}
	for (let i = 0; i < 3; i++) world.step()
	const session = new LocalSession(world, 1)
	const snapshot = session.snapshot()
	const views: number[] = []
	const maps: number[] = []
	const odds: number[] = []
	let before: AiView | undefined
	for (let round = 0; round < 40; round++) {
		let start = performance.now()
		const view = new AiView(snapshot, session, { before })
		views.push(performance.now() - start)
		before = view
		start = performance.now()
		view.threat.at({ x: size / 2, z: size / 2 })
		maps.push(performance.now() - start)
		start = performance.now()
		view.strength.odds(view.mine.fighters(), view.enemies.fighters())
		odds.push(performance.now() - start)
	}
	const units = snapshot.entities.filter((entity) => world.registry.unit(entity.type).kind === 'unit').length
	process.stdout.write(
		`AI threat map: ${units} units in the picture, ${before!.threat.cols}×${before!.threat.rows} cells; ` +
			`the view ${f(median(views))} ms, the map ${f(median(maps))} ms, the odds of the two armies ${f(median(odds))} ms (medians of 40)\n`
	)
	world.dispose()
}, 300_000)
