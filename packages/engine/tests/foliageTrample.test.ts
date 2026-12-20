/**
 * Grass trampled in the rules (`FoliageStyleDef.trample: 'crush'`, `FoliageLayerOptions.tramples`): a unit that moves
 * over a style that is crushed lays the cells under it flat for good (`flattened`), which hides nobody; standing still
 * crushes nothing, nor does what the pack's `tramples` leaves out; a style not crushed is never; the cells crushed in
 * a tick are set in one `setCells`, kept by a save and the same in a game played twice and from a save. And a style
 * nobody on foot goes through (`walkable: false`): the ways go round it, painted before the game or in play
 */
import { describe, expect, it } from 'vitest'
import {
	type CellLayerDef,
	cellsChanged,
	decodeSave,
	defineCellLayer,
	encodeSave,
	FOLIAGE_STATE,
	foliageAt,
	foliagePack,
	foliageRuined,
	foliageStateLayer,
	type GamePack,
	loadWorld,
	patchAt,
	type Rules,
	saveWorld,
	setFoliage
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const STATE = foliageStateLayer('grass')

const grass: CellLayerDef = defineCellLayer({
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Meadow' },
		{ value: 2, name: 'Wheat', foliage: { conceals: true, trample: 'crush' } },
		{ value: 3, name: 'Tall grass', foliage: { conceals: true } },
		{ value: 4, name: 'Thicket', foliage: { conceals: true, walkable: false } }
	]
})

/** The fixture game with the layer of grass, the pack on it as `options` says, and a giant 1 in radius */
function grassGame(options: Partial<Parameters<typeof foliagePack>[0]> = {}): Rules {
	const fixture = fixtureGame()
	const soldier = fixture.units.find((unit) => unit.id === 'soldier')!
	return {
		...fixture,
		units: [...fixture.units, { ...soldier, id: 'giant', name: 'Giant', radius: 1 }],
		cellLayers: [grass],
		packs: [...fixture.packs!, foliagePack({ layer: 'grass', fire: false, ...options })]
	}
}

const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x: x + width / 2, z: z + depth / 2, width, depth })

/** The cells of the state layer that are flattened, row by row */
function flattened(world: { terrain: { cells: Record<string, Uint8Array | undefined> } }): number[] {
	const states = world.terrain.cells[STATE]
	const out: number[] = []
	if (states) for (let c = 0; c < states.length; c++) if (states[c] === FOLIAGE_STATE.flattened) out.push(c)
	return out
}

describe('trampling', () => {
	it('lays the cells a unit moves over flat for good, in one setCells a tick, and hides nobody there', async () => {
		const world = await testWorld(grassGame(), { size: 64 })
		setFoliage(world, 'grass', rect(10, 20, 30, 6), 2)
		const walker = world.spawn('soldier', PLAYER, { x: 8, z: 23 })
		const hidden = world.spawn('soldier', ENEMY, { x: 36.5, z: 21.5 })
		order(world, [hidden], { type: 'hold' })
		run(world, 0.2)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		const told: number[] = []
		const ruined: number[] = []
		world.events.on(cellsChanged, ({ layer, cells }) => layer === STATE && told.push(cells.length))
		world.events.on(foliageRuined, ({ how, cells }) => how === 'crush' && ruined.push(...cells))
		order(world, [walker], { type: 'move', point: { x: 30, z: 23 } })
		run(world, 10, () => Math.abs(walker.pos.x - 30) < 0.3)
		const crushed = flattened(world)
		// the row it walked along, from where the wheat starts
		for (let x = 11; x < 29; x++) expect(crushed).toContain(23 * 64 + x)
		expect(crushed.every((c) => Math.abs(Math.floor(c / 64) - 23) <= 1)).toBe(true)
		expect(ruined.sort((a, b) => a - b)).toEqual(crushed)
		// a cell or two a tick, each tick's in one go
		expect(told.length).toBeLessThanOrEqual(crushed.length)
		// it stays flat once it has gone by, and nobody hides in it
		run(world, 2)
		expect(flattened(world)).toEqual(crushed)
		expect(foliageAt(world, 'grass', 20.5, 23.5)).toMatchObject({ value: 2, state: 'flattened' })
		expect(patchAt(world, 'grass', 20.5, 23.5)).toBe(0)
		world.dispose()
	})

	it('is a ruin by crushing: told with who did it, and grown back by the style’s `regrows`', async () => {
		const regrowing: CellLayerDef = {
			...grass,
			values: grass.values!.map((each) => (each.value === 2 ? { ...each, foliage: { conceals: true, trample: 'crush' as const, regrows: 2, grows: 1 } } : each))
		}
		const world = await testWorld({ ...grassGame(), cellLayers: [regrowing] }, { size: 64 })
		setFoliage(world, 'grass', rect(10, 20, 30, 6), 2)
		const walker = world.spawn('soldier', PLAYER, { x: 8, z: 23.5 })
		const by = new Set<number | undefined>()
		world.events.on(foliageRuined, ({ how, by: who }) => how === 'crush' && by.add(who))
		order(world, [walker], { type: 'move', point: { x: 14, z: 23.5 } })
		run(world, 2, () => Math.abs(walker.pos.x - 14) < 0.3)
		const crushed = flattened(world)
		expect(crushed.length).toBeGreaterThan(2)
		expect([...by]).toEqual([walker.id])
		// two seconds on it grows back, a second more and it stands whole: hiding again
		order(world, [walker], { type: 'move', point: { x: 4, z: 23.5 } })
		run(world, 2.2)
		expect(foliageAt(world, 'grass', 11.5, 23.5)?.state).toBe('growing')
		run(world, 1.2)
		expect(flattened(world)).toEqual([])
		expect(foliageAt(world, 'grass', 11.5, 23.5)?.state).toBe('whole')
		expect(patchAt(world, 'grass', 11.5, 23.5)).toBeGreaterThan(0)
		world.dispose()
	})

	it('needs a style that is crushed, a unit that moves, and one the pack’s `tramples` names', async () => {
		const world = await testWorld(grassGame({ tramples: (_world, entity) => entity.def.id === 'giant' }), { size: 64 })
		setFoliage(world, 'grass', rect(10, 10, 30, 30), 2)
		setFoliage(world, 'grass', rect(10, 30, 30, 4), 3)
		const soldier = world.spawn('soldier', PLAYER, { x: 12, z: 14 })
		const giant = world.spawn('giant', PLAYER, { x: 12, z: 20 })
		const tall = world.spawn('giant', PLAYER, { x: 12, z: 32 })
		const still = world.spawn('giant', PLAYER, { x: 20, z: 25 })
		order(world, [still], { type: 'hold' })
		run(world, 1)
		// standing still crushes nothing
		expect(flattened(world)).toEqual([])
		order(world, [soldier], { type: 'move', point: { x: 24, z: 14 } })
		order(world, [giant], { type: 'move', point: { x: 24, z: 20 } })
		order(world, [tall], { type: 'move', point: { x: 24, z: 32 } })
		run(world, 6)
		const crushed = flattened(world)
		const rows = new Set(crushed.map((c) => Math.floor(c / 64)))
		// the giant's: its own row and those under its width; nothing of the soldier's, nothing in the tall grass
		expect(rows.has(20)).toBe(true)
		expect([...rows].every((row) => row >= 18 && row <= 22)).toBe(true)
		expect(crushed.length).toBeGreaterThan(20)
		world.dispose()
	})

	it('is crushed only of what stands whole or grows back, and nothing at all in a game with no style crushed', async () => {
		const world = await testWorld(grassGame(), { size: 64 })
		setFoliage(world, 'grass', rect(10, 20, 30, 6), 2)
		world.setCells(STATE, rect(10, 20, 8, 6), FOLIAGE_STATE.cut)
		const walker = world.spawn('soldier', PLAYER, { x: 8, z: 23 })
		order(world, [walker], { type: 'move', point: { x: 24, z: 23 } })
		run(world, 6)
		expect(foliageAt(world, 'grass', 14.5, 23.5)?.state).toBe('cut')
		expect(foliageAt(world, 'grass', 21.5, 23.5)?.state).toBe('flattened')
		world.dispose()

		const none = await testWorld({ ...grassGame(), cellLayers: [{ ...grass, values: grass.values!.map((each) => ({ ...each, foliage: { conceals: true } })) }] }, { size: 64 })
		setFoliage(none, 'grass', rect(10, 20, 30, 6), 2)
		const other = none.spawn('soldier', PLAYER, { x: 8, z: 23 })
		order(none, [other], { type: 'move', point: { x: 24, z: 23 } })
		run(none, 6)
		expect(flattened(none)).toEqual([])
		none.dispose()
	})

	it('is kept by a save: the loaded world has it flat and hides nobody there', async () => {
		const world = await testWorld(grassGame(), { size: 64 })
		setFoliage(world, 'grass', rect(10, 20, 30, 6), 2)
		const walker = world.spawn('soldier', PLAYER, { x: 8, z: 23 })
		const hidden = world.spawn('soldier', ENEMY, { x: 20.5, z: 23.5 })
		order(world, [hidden], { type: 'hold' })
		order(world, [walker], { type: 'move', point: { x: 18, z: 23 } })
		run(world, 6)
		const crushed = flattened(world)
		expect(crushed.length).toBeGreaterThan(5)
		// the hidden one stands where the walker did not reach: still hidden
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: grassGame() })
		expect(flattened(loaded)).toEqual(crushed)
		expect(patchAt(loaded, 'grass', 14.5, 23.5)).toBe(0)
		expect(loaded.isVisibleTo(loaded.entities.get(hidden.id)!, PLAYER)).toBe(false)
		// walked on to the hidden one: the wheat about it crushed, it is seen
		for (const each of [world, loaded]) {
			order(each, [each.entities.get(walker.id)!], { type: 'move', point: { x: 22, z: 23.5 } })
			run(each, 4)
		}
		expect(flattened(loaded)).toEqual(flattened(world))
		loaded.dispose()
		world.dispose()
	})

	it('comes out the same twice and from a save, units trampling as they go and thickets planted in their way', async () => {
		const grassy = grassGame({ conceal: { rustle: true } })
		// a thicket nobody goes through planted before the save and after it, in the way of those walking
		const planter: GamePack = {
			id: 'planter',
			systems: [
				{
					name: 'planter',
					phase: 'commands',
					update(world) {
						if (world.tick === 60) setFoliage(world, 'grass', rect(40, 16, 2, 10), 4)
						if (world.tick === 150) setFoliage(world, 'grass', rect(40, 28, 2, 10), 4)
					}
				}
			]
		}
		const game: Rules = { ...grassy, packs: [...grassy.packs!, planter] }
		const report = await checkDeterminism(
			async () => {
				const world = await testWorld(game, { terrain: flatTerrain(64) })
				world.step()
				setFoliage(world, 'grass', rect(14, 14, 24, 24), 2)
				setFoliage(world, 'grass', rect(24, 14, 4, 24), 3)
				for (let i = 0; i < 6; i++) {
					world.spawn('soldier', PLAYER, { x: 8 + i, z: 18 + i * 2 })
					world.spawn('archer', ENEMY, { x: 30 + (i % 3) * 2, z: 20 + Math.floor(i / 3) * 6 })
				}
				world.spawn('giant', ENEMY, { x: 34, z: 34 })
				for (const unit of [...world.units.values()].filter((entity) => entity.owner === PLAYER))
					order(world, [unit], { type: 'attackMove', point: { x: 48, z: 26 } })
				const giant = [...world.units.values()].find((entity) => entity.def.id === 'giant')!
				order(world, [giant], { type: 'patrol', point: { x: 16, z: 34 } })
				return world
			},
			{ ticks: 300, from: 90, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})

describe('a style nobody on foot goes through (`walkable: false`)', () => {
	/** The cells of style 4 a unit stood in, tick by tick, on the way to `to` */
	function walkThrough(world: Awaited<ReturnType<typeof testWorld>>, from: { x: number; z: number }, to: { x: number; z: number }) {
		const unit = world.spawn('soldier', PLAYER, from)
		order(world, [unit], { type: 'move', point: to })
		let inside = 0
		let lowest = Infinity
		let highest = -Infinity
		for (let i = 0; i < 30 * 30 && Math.hypot(unit.pos.x - to.x, unit.pos.z - to.z) > 0.6; i++) {
			world.step()
			if (foliageAt(world, 'grass', unit.pos.x, unit.pos.z)?.value === 4) inside++
			lowest = Math.min(lowest, unit.pos.z)
			highest = Math.max(highest, unit.pos.z)
		}
		return { unit, inside, lowest, highest, arrived: Math.hypot(unit.pos.x - to.x, unit.pos.z - to.z) <= 0.6 }
	}

	it('is gone round, painted before the game: nobody stands in it on the way', async () => {
		// a wall of thicket across the way from z 10 to 40, in the map's cells as the world is made
		const terrain = flatTerrain(64)
		const cells = terrain.cellLayer('grass')
		for (let z = 10; z < 40; z++) for (let x = 30; x < 33; x++) cells[z * 64 + x] = 4
		const world = await testWorld(grassGame(), { terrain })
		const { inside, arrived, lowest, highest } = walkThrough(world, { x: 20, z: 30 }, { x: 44, z: 30 })
		expect(arrived).toBe(true)
		expect(inside).toBe(0)
		// round one of its ends
		expect(highest > 39 || lowest < 10).toBe(true)
		world.dispose()
	})

	it('is gone round where it is painted in play, and walked through again where it is taken away', async () => {
		const world = await testWorld(grassGame(), { size: 64 })
		run(world, 0.2)
		setFoliage(world, 'grass', rect(30, 10, 3, 30), 4)
		run(world, 0.1)
		const round = walkThrough(world, { x: 20, z: 30 }, { x: 44, z: 30 })
		expect(round.arrived).toBe(true)
		expect(round.inside).toBe(0)
		expect(round.highest).toBeGreaterThan(39)
		// the thicket grubbed up: straight across
		setFoliage(world, 'grass', rect(30, 10, 3, 30), 1)
		run(world, 0.1)
		const straight = walkThrough(world, { x: 44, z: 26 }, { x: 20, z: 26 })
		expect(straight.arrived).toBe(true)
		expect(straight.highest).toBeLessThan(30)
		world.dispose()
	})
})
