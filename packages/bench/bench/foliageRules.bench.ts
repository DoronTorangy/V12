/**
 * What grass and bushes cost the rules, with no view of either renderer's (GRASS-PLAN GR12, GR13, GR19): the `fire`
 * scene's tick with about 2,000 cells burning against the same world with nothing alight, the regrow timers of 20,000
 * cells, what the teams remember of cells changed out of their sight, and a style that slows painted in play (and the
 * ground reshaped with it). The engine's alone, the same whichever renderer draws it: moved out of `foliage.bench.ts`
 * (the views' side, on Babylon, twinned on lite by `liteFoliage.bench.ts` and `liteFoliageRest.bench.ts`) so that it
 * stays once that file goes. Each the middle of several rounds, recorded (`record`) for a baseline under the names it
 * always had. Run with `npm run bench -- foliageRules`.
 */
import { burningCells, type FoliageFire, regrow, rememberedCells, ruin, Terrain, terrainPatch, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { it } from 'vitest'
// the engine's own, which it does not export: by its path, the same module the package's source is
import { tellCellsInSight } from '../../engine/src/cellLayers'
import { FOLIAGE_SCENES, foliageCells, foliageFireGame, foliageFirePlayers, foliageFireWorld } from '../src/foliageScenes'
import { record } from './record'

const SIZE = FOLIAGE_SCENES.meadow.size
const ROUNDS = 5

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

/** A world's ticks timed one by one, with how much burns after each */
function timeTicks(world: World, ticks: number): { ms: number[]; burning: number[] } {
	const ms: number[] = []
	const burning: number[] = []
	for (let i = 0; i < ticks; i++) {
		const start = performance.now()
		world.step()
		ms.push(performance.now() - start)
		burning.push(burningCells(world, 'bush').length)
	}
	return { ms, burning }
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

// the fire's tick with about 2,000 cells burning on the meadow (the `fire` scene, `foliageFireWorld`: a column lit
// across the map, a wind of 0.5 blowing the front east, eight teams), against the same world with nothing alight: the
// whole tick, so that what the fire sets off is in it (the hiding patches following the cells, what each team
// remembers of cells out of its sight, the events). Once the front has 2,000 burning, 300 ticks timed; again with the
// most that may burn held to 2,000 (`maxBurning`), and with two teams for eight
const FIRE = FOLIAGE_SCENES.fire
it('foliage: the fire tick with 2,000 cells burning', async () => {
	setDebugChecks(false)
	const TICKS = 300
	const rows: { name: string; burning: number; mean: number; worst: number; p95: number }[] = []
	const measure = async (name: string, fire: FoliageFire, lit: boolean, teams = 8) => {
		const means: number[] = []
		const worsts: number[] = []
		const p95s: number[] = []
		const counts: number[] = []
		for (let round = 0; round < ROUNDS; round++) {
			const world = await foliageFireWorld({ fire, lit, teams })
			// into it: the front up to 2,000 (or a minute), and the code warm
			run(world, 60, () => !lit || burningCells(world, 'bush').length >= 2000)
			const { ms, burning } = timeTicks(world, TICKS)
			world.dispose()
			means.push(mean(ms))
			worsts.push(Math.max(...ms))
			p95s.push([...ms].sort((a, b) => a - b)[Math.floor(ms.length * 0.95)]!)
			counts.push(mean(burning))
		}
		rows.push({ name, burning: middle(counts), mean: middle(means), worst: middle(worsts), p95: middle(p95s) })
	}
	await measure('nothing burning', {}, false)
	await measure('a front, about 2,000 burning', {}, true)
	await measure('2,000 burning at the most', { maxBurning: 2000 }, true)
	await measure('nothing burning, 2 teams', {}, false, 2)
	await measure('a front, 2 teams', {}, true, 2)
	const [still, front, held, still2, front2] = rows
	record('foliage tick, pack on, nothing burning', still!.mean, 'ms')
	record('foliage fire tick, 2000 burning', front!.mean - still!.mean, 'ms')
	record('foliage fire tick, 2000 burning, worst', front!.worst, 'ms')
	console.log(
		`FOLIAGE FIRE (meadow ${SIZE}x${SIZE}, 8 teams of 4 soldiers, wind ${FIRE.fire!.wind.strength}; ${TICKS} ticks, median of ${ROUNDS} rounds)\n` +
			rows
				.map(
					(row) =>
						`  ${row.name.padEnd(30)} ${row.burning.toFixed(0).padStart(5)} burning  tick ${row.mean.toFixed(3)} ms (p95 ${row.p95.toFixed(3)}, worst ${row.worst.toFixed(3)})`
				)
				.join('\n') +
			`\n  the fire's part of a tick: ${(front!.mean - still!.mean).toFixed(3)} ms (front), ${(held!.mean - still!.mean).toFixed(3)} ms (held at 2,000), ` +
			`${(front2!.mean - still2!.mean).toFixed(3)} ms (front, 2 teams)`
	)
}, 600_000)

// grass growing back (GR12): the same world with nothing alight, with 20,000 cells cut (the style does not grow back:
// nothing waits; what the cut costs by itself, the teams' memory of 20,000 cells changed out of their sight among it),
// and with them cut and set growing back in 60 groups, one a second (`regrow` over 1 to 60 seconds): while all of them
// wait (each due a minute or more on) the tick looks at the front of the list alone; while they come due (from a second
// on) about 330 a second stand whole, each tick's in one `setCells`. Regrowth's part is against the cut alone. 300
// ticks timed, the middle of 5 rounds
it('foliage: regrow timers, 20,000 cells due over a minute', async () => {
	setDebugChecks(false)
	const TICKS = 300
	const CELLS = 20_000
	const rows: { name: string; mean: number; worst: number; waiting: number }[] = []
	const measure = async (name: string, from: number | undefined, cut = from !== undefined) => {
		const means: number[] = []
		const worsts: number[] = []
		let waiting = 0
		for (let round = 0; round < ROUNDS; round++) {
			const world = await foliageFireWorld({ lit: false })
			const layer = FIRE.layers[0]!.layer
			if (cut) {
				const cells: number[] = []
				const values = world.terrain.cells[layer]!
				for (let c = 0; c < values.length && cells.length < CELLS; c++) if (values[c]) cells.push(c)
				ruin(world, layer, cells, { how: 'cut' })
				if (from !== undefined) {
					const per = Math.ceil(cells.length / 60)
					for (let g = 0; g < 60; g++) regrow(world, layer, cells.slice(g * per, (g + 1) * per), { over: from + g })
					waiting = cells.length
				}
			}
			run(world, 0.5)
			const { ms } = timeTicks(world, TICKS)
			world.dispose()
			means.push(mean(ms))
			worsts.push(Math.max(...ms))
		}
		rows.push({ name, mean: middle(means), worst: middle(worsts), waiting })
	}
	await measure('nothing ruined', undefined)
	await measure('20,000 cut, nothing waiting', undefined, true)
	await measure('20,000 waiting, none due', 60)
	await measure('20,000 coming due over a minute', 1)
	const [, still, waiting, due] = rows
	record('foliage regrow tick, 20000 waiting', waiting!.mean - still!.mean, 'ms')
	record('foliage regrow tick, 20000 due over a minute', due!.mean - still!.mean, 'ms')
	console.log(
		`FOLIAGE REGROW (meadow ${SIZE}x${SIZE}, 8 teams of 4 soldiers; ${TICKS} ticks, median of ${ROUNDS} rounds)\n` +
			rows.map((row) => `  ${row.name.padEnd(34)} tick ${row.mean.toFixed(3)} ms (worst ${row.worst.toFixed(3)})`).join('\n') +
			`\n  regrowth's part of a tick, against the cut alone: ${(waiting!.mean - still!.mean).toFixed(3)} ms (waiting), ${(due!.mean - still!.mean).toFixed(3)} ms (coming due)`
	)
}, 600_000)

// what the teams remember of cells changed out of their sight (GR19): 20,000 cells cut where the eight teams do not
// see most of them, each team remembering what it last saw of them (`TeamMemory.cells`); as the fog is worked out
// again (every third tick), each team's memory is gone through for the cells that came into sight
// (`tellCellsInSight`): a call of it timed alone, 200 at a time, none of them in sight, the middle of 5 rounds
it('foliage: fog memory, 20,000 cells remembered by 8 teams', async () => {
	setDebugChecks(false)
	const CALLS = 200
	const calls: number[] = []
	let remembered: number[] = []
	for (let round = 0; round < ROUNDS; round++) {
		const world = await foliageFireWorld({ lit: false })
		const layer = FIRE.layers[0]!.layer
		const cells: number[] = []
		const values = world.terrain.cells[layer]!
		for (let c = 0; c < values.length && cells.length < 20_000; c++) if (values[c]) cells.push(c)
		ruin(world, layer, cells, { how: 'cut' })
		run(world, 0.5)
		remembered = world.fog.teams.map((team) => Object.values(rememberedCells(world, team) ?? {}).reduce((sum, each) => sum + Object.keys(each).length, 0))
		for (let i = 0; i < CALLS; i++) tellCellsInSight(world)
		const start = performance.now()
		for (let i = 0; i < CALLS; i++) tellCellsInSight(world)
		calls.push((performance.now() - start) / CALLS)
		world.dispose()
	}
	record('foliage fog memory, 20000 remembered by 8 teams', middle(calls), 'ms')
	console.log(
		`FOLIAGE FOG MEMORY (meadow ${SIZE}x${SIZE}, 8 teams of 4 soldiers, ${remembered.join(', ')} cells remembered by team; median of ${ROUNDS} rounds)\n` +
			`  tellCellsInSight     ${middle(calls).toFixed(4)} ms a call [${Math.min(...calls).toFixed(4)}, ${Math.max(...calls).toFixed(4)}], ` +
			`${(middle(calls) / 3).toFixed(4)} ms a tick (the fog's every third)`
	)
}, 600_000)


// a style of grass that slows (`speed`) painted in play, as the rules paint it, at the end of a tick: the tiles of the
// ways it is in cut again, for each unit size. A 10 x 10 square painted once; four squares of 5 x 5 beside one another
// in four `setCells` (each its own paint, as a fire's front, a tick's crushed cells and those grown back are); and
// my-game's tide, a 10 x 10 part of the ground reshaped (levelled) and then its cells painted. Each a tick's time
// (`world.step`) over the tick just before it with nothing painted, 24 of each a world (painted and undone in turn),
// all of them of 5 worlds together: the middle, and the tenth and ninetieth hundredths. On the meadow's ground made
// uneven, its grass on 60% of the cells, with two teams of four soldiers walking about
it('foliage: a style that slows painted in play, and the ground reshaped with it', async () => {
	setDebugChecks(false)
	const EACH = 24
	const layer = FIRE.layers[0]!.layer
	type Paint = 'once' | 'four' | 'tide'
	const rows = new Map<Paint, number[]>([
		['once', []],
		['four', []],
		['tide', []]
	])
	const square = (x: number, z: number, size: number) => {
		const cells: number[] = []
		for (let cz = z; cz < z + size; cz++) for (let cx = x; cx < x + size; cx++) cells.push(cz * SIZE + cx)
		return cells
	}
	const TIDE = { x: 180, z: 180, width: 10, depth: 10 }
	for (let round = 0; round < ROUNDS; round++) {
		let asked: { paint: Paint; on: boolean } | undefined
		let unlevelled: number[] | undefined
		const painter = {
			id: 'painter',
			systems: [
				{
					name: 'painter',
					phase: 'cleanup' as const,
					update(world: World) {
						if (!asked) return
						const { paint, on } = asked
						asked = undefined
						const value = on ? 1 : 0
						if (paint === 'once') world.setCells(layer, square(120, 120, 10), value)
						if (paint === 'four')
							for (const [x, z] of [
								[60, 60],
								[65, 60],
								[60, 65],
								[65, 65]
							] as const)
								world.setCells(layer, square(x, z, 5), value)
						if (paint === 'tide') {
							// levelled, and back as it was: within the ground's highest and lowest, so that it is cut on the same grid
							const patch = terrainPatch(world.terrain, TIDE)
							if (on) patch.heights.fill(1.2)
							else patch.heights.splice(0, patch.heights.length, ...unlevelled!)
							delete patch.cells
							world.reshapeGround(patch)
							world.setCells(layer, square(TIDE.x, TIDE.z, TIDE.width), value)
						}
					}
				}
			]
		}
		const base = foliageFireGame()
		const slowing = { ...base.cellLayers![0]!, values: [{ value: 1, name: 'Tall grass', foliage: { conceals: true, speed: 0.5 } }] }
		const game = { ...base, cellLayers: [slowing], packs: [...base.packs!, painter] }
		const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
		for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = 1 + ((x * 7 + z * 13) % 17) / 34
		// the meadow's grass, 60% of the cells: the ways part about each patch of it
		const terrain = new Terrain(SIZE, SIZE, heights, undefined, { cells: { [layer]: foliageCells(SIZE, FIRE.layers[0]!) } })
		const world = await testWorld(game, { terrain, players: foliageFirePlayers(2), seed: 11 })
		unlevelled = terrainPatch(world.terrain, TIDE).heights
		for (let i = 0; i < 8; i++) {
			const soldier = world.spawn('soldier', 1 + (i % 2), { x: 100 + i * 6, z: 100 + (i % 3) * 8 })
			order(world, [soldier], { type: 'move', point: { x: 150 - i * 4, z: 150 - (i % 2) * 30 } })
		}
		run(world, 0.5)
		for (let i = 0; i < EACH; i++) {
			for (const [paint, times] of rows) {
				// what the paint before leaves to the next tick (the hiding patches, the crowd finding its ways again) not counted
				world.step()
				let start = performance.now()
				world.step()
				const plain = performance.now() - start
				asked = { paint, on: i % 2 === 0 }
				start = performance.now()
				world.step()
				times.push(performance.now() - start - plain)
			}
		}
		world.dispose()
	}
	const at = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * share)]!
	record('foliage slowing style painted, 10 x 10', middle(rows.get('once')!), 'ms')
	record('foliage slowing style painted, four in a tick', middle(rows.get('four')!), 'ms')
	record('foliage ground reshaped and painted in a tick', middle(rows.get('tide')!), 'ms')
	console.log(
		`FOLIAGE SLOWING PAINT (${SIZE}x${SIZE}, uneven, a style of speed 0.5, 2 teams of 4 soldiers walking; a tick over the one before, ${EACH} of each in each of ${ROUNDS} worlds)\n` +
			[...rows].map(([paint, values]) => `  ${paint.padEnd(5)} ${middle(values).toFixed(2)} ms [p10 ${at(values, 0.1).toFixed(2)}, p90 ${at(values, 0.9).toFixed(2)}]`).join('\n')
	)
}, 600_000)
