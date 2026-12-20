/**
 * What trees that burn cost the rules (GRASS-PLAN GR20): a forest of 30,000 trees on a 256 x 256 map, eight teams of
 * four soldiers about it, ticked in Node. The same forest without the burning pack, with it and nothing alight (which
 * must cost nothing: no tree is woken, the pack's system looks at an empty list), and with 2,000 trees alight: each
 * burning out its time with nothing more (`spread` off), then passing fire on in a wind and hurting who stands by,
 * held at 2,000 at once (`maxBurning`). Milliseconds a tick, the middle of several rounds. Run with
 * `npm run bench -- burning`.
 */
import { it } from 'vitest'
import { type BurningOptions, burningPack, burningThings, type MapEnvironment, type Rules, setAlight, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fixtureGame, flatTerrain, testWorld } from '@v12-engine/engine/testing'
import { foliageFirePlayers } from '../src/foliageScenes'
import { record } from './record'

const SIZE = 256
const TREES = 30_000
const ALIGHT = 2_000
const ROUNDS = 5
const TICKS = 300

/** The fixture game, with the burning pack as `options` say, or without it */
function game(options?: BurningOptions): Rules {
	const fixture = fixtureGame()
	return options ? { ...fixture, packs: [...(fixture.packs ?? []), burningPack(options)] } : fixture
}

/** The forest: 30,000 trees on every other cell of a checker, the soldiers about it, a wind */
async function forest(rules: Rules): Promise<World> {
	const world = await testWorld(rules, { terrain: flatTerrain(SIZE), players: foliageFirePlayers(8), seed: 11 })
	world.setEnvironment({ wind: { around: 90, strength: 0.5 } } as Partial<MapEnvironment>)
	let planted = 0
	for (let z = 2; z < SIZE - 2 && planted < TREES; z++)
		for (let x = 2; x < SIZE - 2 && planted < TREES; x++)
			if ((x + z) % 2 === 0 && world.grid.canPlace(x, z, 1, 1)) {
				world.spawn('tree', 0, { x: x + 0.5, z: z + 0.5 })
				planted++
			}
	for (let i = 0; i < 32; i++) world.spawn('soldier', 1 + (i % 8), { x: 16 + ((i * 53) % (SIZE - 32)), z: 16 + ((i * 97) % (SIZE - 32)) })
	return world
}

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

/** A world's ticks, timed together: milliseconds a tick, and the most of one */
function time(world: World, ticks: number): { mean: number; worst: number } {
	let worst = 0
	const start = performance.now()
	for (let i = 0; i < ticks; i++) {
		const at = performance.now()
		world.step()
		worst = Math.max(worst, performance.now() - at)
	}
	return { mean: (performance.now() - start) / ticks, worst }
}

it('burning: a forest of 30,000 trees, nothing alight and 2,000 alight', async () => {
	setDebugChecks(false)
	const cases: { name: string; options: BurningOptions | undefined; alight: boolean }[] = [
		{ name: 'without the pack', options: undefined, alight: false },
		{ name: 'the pack on, nothing alight', options: { spread: true, damage: 10 }, alight: false },
		{ name: '2,000 alight, burning out', options: { seconds: 600 }, alight: true },
		{ name: '2,000 alight, spreading in a wind, hurting', options: { seconds: 600, spread: { chance: 0.3 }, damage: 10 }, alight: true }
	]
	const runs = cases.map(() => ({ means: [] as number[], worsts: [] as number[], own: [] as number[], burning: 0, actors: 0 }))
	/** One round of a case: a fresh forest, set alight as it says, warmed, timed */
	const once = async (index: number) => {
		const { options, alight } = cases[index]!
		const world = await forest(game(options))
		if (alight) {
			// every 15th tree, over the whole forest: 2,000 fires apart, each with its neighbours to light
			const trees = [...world.entities.values()].filter((entity) => entity.def.id === 'tree')
			for (let i = 0; i < ALIGHT; i++) setAlight(world, trees[i * 15]!)
		}
		// the pack's own part of each tick, timed apart from the rest: what the machine's other work adds to the whole
		// tick (the rounds of it apart by more than the pack costs, under load) falls on it far less
		let own = 0
		const system = world.systems.find((each) => each.name === 'burning')
		const update = system?.update
		if (system && update)
			(system as { update: typeof update }).update = (on, dt) => {
				const at = performance.now()
				update(on, dt)
				own += performance.now() - at
			}
		time(world, 60)
		own = 0
		const { mean, worst } = time(world, TICKS)
		const run = runs[index]!
		run.means.push(mean)
		run.worsts.push(worst)
		run.own.push(own / TICKS)
		run.burning = options ? burningThings(world).length : 0
		run.actors = world.units.size
		world.dispose()
	}
	// the code warm first; then the cases in turn, round after round, so that what else the machine does falls on each alike
	await once(3)
	for (const run of runs) run.means.length = run.worsts.length = 0
	for (let round = 0; round < ROUNDS; round++) for (let index = 0; index < cases.length; index++) await once(index)
	const rows = cases.map((each, index) => ({
		name: each.name,
		mean: middle(runs[index]!.means),
		worst: middle(runs[index]!.worsts),
		own: middle(runs[index]!.own),
		burning: runs[index]!.burning,
		actors: runs[index]!.actors
	}))
	const [none, idle, burning, spreading] = rows
	record('burning tick, forest, pack on, nothing alight', idle!.mean, 'ms')
	record('burning tick, 2000 alight, the pack', burning!.own, 'ms')
	record('burning tick, 2000 alight spreading, the pack', spreading!.own, 'ms')
	process.stdout.write(
		`BURNING (forest of ${TREES} trees, ${SIZE}x${SIZE}, 8 teams of 4 soldiers, wind 0.5; ${TICKS} ticks, median of ${ROUNDS} rounds)\n` +
			rows
				.map(
					(row) =>
						`  ${row.name.padEnd(44)} ${String(row.burning).padStart(5)} burning, ${String(row.actors).padStart(3)} actors  tick ${row.mean.toFixed(3)} ms (worst ${row.worst.toFixed(3)}), the pack's ${row.own.toFixed(4)} ms`
				)
				.join('\n') +
			`\n  the pack on, nothing alight: ${(idle!.mean - none!.mean).toFixed(3)} ms over none; 2,000 alight: ${(burning!.mean - idle!.mean).toFixed(3)} ms, ` +
			`spreading and hurting: ${(spreading!.mean - idle!.mean).toFixed(3)} ms\n` +
			`  rounds (ms a tick): ${runs.map((run) => run.means.map((ms) => ms.toFixed(3)).join(' ')).join(' | ')}\n`
	)
}, 900_000)
