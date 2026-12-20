/**
 * Ruined grass and grass growing back (`ruin`, `regrow`, `FoliageStyleDef.regrows`): cut, crushed and scorched, each
 * its state, what burns there going out, told by whom; ruined cells hide nobody and do not burn, growing ones do both;
 * the ability effect ruins a circle and has it grow back; a style that regrows comes back by itself after its seconds
 * (cut, crushed, scorched, burnt by a fire, a firebreak), growing over its `grows`, whole after; `regrow` at once or
 * over seconds; a cell ruined again waits again; at most so many a tick; the same twice and from a save taken
 * mid-regrow; told to the screens with how long it grows, and to a team as it comes into its sight; and never the
 * ways weighed again
 */
import { describe, expect, it, vi } from 'vitest'
import {
	type AbilityDef,
	burningCells,
	type CellLayerDef,
	cellsSeen,
	createMap,
	createWorldFromMap,
	decodeSave,
	defineCellLayer,
	encodeSave,
	firebreak,
	FOLIAGE_STATE,
	foliageAt,
	type FoliageOptions,
	foliagePack,
	foliageRegrown,
	foliageRuined,
	foliageStateLayer,
	ignite,
	loadWorld,
	LocalSession,
	regrow,
	rememberedCells,
	ruin,
	type Rules,
	saveWorld,
	setFoliage,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const STATE = foliageStateLayer('grass')
const { whole: WHOLE, flattened: FLATTENED, cut: CUT, burning: BURNING, burnt: BURNT, growing: GROWING } = FOLIAGE_STATE

const grass: CellLayerDef = defineCellLayer({
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Meadow', foliage: { flammable: 1, burns: 2, regrows: 5, grows: 3 } },
		{ value: 2, name: 'Tall grass', foliage: { conceals: true, flammable: 1, regrows: 4, grows: 2 } },
		{ value: 3, name: 'Old wood', foliage: { flammable: 1 } }
	]
})

/** A mower: grass cut where it lands, two cells about; a blessing that has it grow back over 4 seconds */
const abilities: AbilityDef[] = [
	{ id: 'mow', name: 'Mow', target: 'point', range: 30, effects: [{ type: 'foliage', act: 'ruin', how: 'crush', layer: 'grass', radius: 2 }] },
	{ id: 'bless', name: 'Bless', target: 'point', range: 30, effects: [{ type: 'foliage', act: 'regrow', over: 4, radius: 3 }] }
]

/** The fixture game with the grass and the pack on it */
function ruinGame(options: Partial<FoliageOptions> = {}): Rules {
	const fixture = fixtureGame()
	return {
		...fixture,
		units: fixture.units.map((unit) => (unit.id === 'soldier' ? { ...unit, abilities: [...(unit.abilities ?? []), 'mow', 'bless'] } : unit)),
		abilities: [...(fixture.abilities ?? []), ...abilities],
		cellLayers: [grass],
		packs: [...fixture.packs!, foliagePack({ layer: 'grass', ...options })]
	}
}

/** A rectangle of cells, from its corner, in cells */
const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x: x + width / 2, z: z + depth / 2, width, depth })

/** A world of `size` cells a side, its grass painted before it is made (as a map's is) */
async function field(game: Rules, size: number, paint: (world: World) => void, seed = 7): Promise<World> {
	const terrain = flatTerrain(size)
	const painter = await testWorld(game, { terrain })
	paint(painter)
	painter.dispose()
	return testWorld(game, { terrain, seed })
}

const stateOf = (world: World, cells: readonly number[]) => cells.map((cell) => world.terrain.cells[STATE]?.[cell] ?? WHOLE)

describe('ruined grass', () => {
	it('is cut, crushed or scorched, each its state, left as it is where it is that already, and told by whom', async () => {
		const world = await field(ruinGame({ fire: false }), 16, (painter) => setFoliage(painter, 'grass', rect(0, 0, 16, 16), 3))
		const mower = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
		const told: { cells: number[]; how: string; by?: number }[] = []
		world.events.on(foliageRuined, ({ cells, how, by }) => told.push({ cells, how, ...(by !== undefined && { by }) }))
		expect(ruin(world, 'grass', [3, 1, 2, 1, 40 * 16], { how: 'cut', by: mower })).toEqual([1, 2, 3])
		expect(stateOf(world, [1, 2, 3])).toEqual([CUT, CUT, CUT])
		// crushed: not what is cut (nothing stands to lay flat)
		expect(ruin(world, 'grass', [2, 4, 5], { how: 'crush' })).toEqual([4, 5])
		expect(stateOf(world, [4, 5])).toEqual([FLATTENED, FLATTENED])
		expect(ruin(world, 'grass', [4, 5], { how: 'crush' })).toEqual([])
		// scorched: what stands, is cut or is crushed; then nothing is left to cut, crush or scorch
		expect(ruin(world, 'grass', [3, 5, 6], { how: 'scorch' })).toEqual([3, 5, 6])
		expect(stateOf(world, [3, 5, 6])).toEqual([BURNT, BURNT, BURNT])
		for (const how of ['cut', 'crush', 'scorch'] as const) expect(ruin(world, 'grass', [6], { how })).toEqual([])
		// none where no grass is
		setFoliage(world, 'grass', [7], 0)
		expect(ruin(world, 'grass', [7], { how: 'cut' })).toEqual([])
		expect(told).toEqual([
			{ cells: [1, 2, 3], how: 'cut', by: mower.id },
			{ cells: [4, 5], how: 'crush' },
			{ cells: [3, 5, 6], how: 'scorch' }
		])
		expect(foliageAt(world, 'grass', 1.5, 0.5)).toMatchObject({ state: 'cut' })
		expect(() => ruin(world, 'grass', [0], { how: 'chop' as never })).toThrow(/"chop" is no way to ruin grass/)
		expect(() => ruin(world, 'bush', [0], { how: 'cut' })).toThrow(/"bush" is no layer of the foliage pack/)
		world.dispose()
		const plain = await testWorld(fixtureGame(), { size: 16 })
		expect(() => ruin(plain, 'grass', [0], { how: 'cut' })).toThrow(/ruin: the game has no foliage pack/)
		expect(() => regrow(plain, 'grass', [0])).toThrow(/regrow: the game has no foliage pack/)
		plain.dispose()
	})

	it('puts out what burns there, each way', async () => {
		for (const how of ['cut', 'crush', 'scorch'] as const) {
			const world = await field(ruinGame({ fire: { spread: false } }), 16, (painter) => setFoliage(painter, 'grass', rect(0, 0, 16, 16), 3))
			ignite(world, 'grass', [0, 1, 2])
			expect(stateOf(world, [0, 1, 2])).toEqual([BURNING, BURNING, BURNING])
			expect(ruin(world, 'grass', [1, 2, 3], { how })).toEqual([1, 2, 3])
			expect(burningCells(world, 'grass')).toEqual([0])
			const to = { cut: CUT, crush: FLATTENED, scorch: BURNT }[how]
			expect(stateOf(world, [1, 2, 3])).toEqual([to, to, to])
			run(world, 6.2)
			expect(stateOf(world, [0, 1, 2])).toEqual([BURNT, to, to])
			world.dispose()
		}
	})

	it('hides nobody and does not burn; growing back, it does both again', async () => {
		const world = await testWorld(ruinGame(), { size: 64 })
		setFoliage(world, 'grass', rect(20, 20, 6, 6), 2)
		const hidden = world.spawn('soldier', ENEMY, { x: 23, z: 23 })
		const watcher = world.spawn('soldier', PLAYER, { x: 30, z: 23 })
		order(world, [hidden, watcher], { type: 'hold' })
		run(world, 0.2)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		for (const how of ['cut', 'crush', 'scorch'] as const) {
			setFoliage(world, 'grass', rect(20, 20, 6, 6), 2)
			ruin(world, 'grass', rect(20, 20, 6, 6), { how })
			run(world, 0.1)
			expect([how, world.isVisibleTo(hidden, PLAYER)]).toEqual([how, true])
			expect([how, ignite(world, 'grass', rect(20, 20, 6, 6))]).toEqual([how, []])
		}
		// growing back: hidden again, and it catches
		expect(regrow(world, 'grass', rect(20, 20, 6, 6), { over: 30 })).toHaveLength(36)
		run(world, 0.1)
		expect(foliageAt(world, 'grass', 23, 23)?.state).toBe('growing')
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		expect(ignite(world, 'grass', [23 * 64 + 23])).toEqual([23 * 64 + 23])
		world.dispose()
	})

	it('changes the state alone: the ways are not weighed again', async () => {
		const world = await field(ruinGame(), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		const weighed = vi.spyOn(world.nav, 'groundChanged')
		expect(ruin(world, 'grass', rect(10, 10, 10, 10), { how: 'cut' })).toHaveLength(100)
		run(world, 9)
		expect(regrow(world, 'grass', rect(0, 0, 32, 32))).toHaveLength(0)
		expect(weighed).not.toHaveBeenCalled()
		world.dispose()
	})
})

describe('the foliage ability effect', () => {
	it('ruins a circle where it lands, by the caster, and has it grow back', async () => {
		const world = await field(ruinGame(), 48, (painter) => setFoliage(painter, 'grass', rect(0, 0, 48, 48), 3))
		const mower = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const ruined: { cells: number[]; how: string; by?: number }[] = []
		const regrown: { cells: number[]; by?: number }[] = []
		world.events.on(foliageRuined, (event) => ruined.push(event))
		world.events.on(foliageRegrown, (event) => regrown.push(event))
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [mower.id], ability: 'mow', point: { x: 20, z: 20 } })
		run(world, 1, () => ruined.length > 0)
		expect(ruined).toHaveLength(1)
		expect(ruined[0]).toMatchObject({ how: 'crush', by: mower.id })
		// a circle of two cells about where it landed: the cells whose middle is in it
		const cells = ruined[0].cells
		expect(cells.length).toBeGreaterThan(9)
		expect(cells.length).toBeLessThan(17)
		for (const cell of cells) expect(Math.hypot((cell % 48) + 0.5 - 20, Math.floor(cell / 48) + 0.5 - 20)).toBeLessThanOrEqual(2)
		expect(foliageAt(world, 'grass', 20, 20)?.state).toBe('flattened')
		expect(foliageAt(world, 'grass', 23.5, 20)?.state).toBe('whole')
		// old wood never grows back by itself: blessed, it does, over 4 seconds
		run(world, 10)
		expect(foliageAt(world, 'grass', 20, 20)?.state).toBe('flattened')
		world.issue({ type: 'cast', player: PLAYER, entities: [mower.id], ability: 'bless', point: { x: 20, z: 20 } })
		run(world, 1, () => foliageAt(world, 'grass', 20, 20)?.state === 'growing')
		expect(foliageAt(world, 'grass', 20, 20)?.state).toBe('growing')
		run(world, 4.2, () => regrown.length > 0)
		expect(regrown).toEqual([{ layer: 'grass', cells, by: mower.id }])
		expect(stateOf(world, cells).every((state) => state === WHOLE)).toBe(true)
		world.dispose()
	})
})

describe('grass growing back', () => {
	it('by itself after its style’s seconds, growing over its own, whole after; never where the style says nothing', async () => {
		const world = await field(ruinGame({ fire: false }), 16, (painter) => {
			setFoliage(painter, 'grass', rect(0, 0, 16, 1), 1)
			setFoliage(painter, 'grass', rect(0, 1, 16, 1), 3)
		})
		const regrown: number[][] = []
		world.events.on(foliageRegrown, ({ cells, by }) => (expect(by).toBeUndefined(), regrown.push(cells)))
		ruin(world, 'grass', [0, 1], { how: 'cut' })
		ruin(world, 'grass', [2], { how: 'crush' })
		ruin(world, 'grass', [3, 16], { how: 'scorch' })
		const at = (seconds: number) => {
			while (world.tick * world.dt < seconds - 1e-9) world.step()
			return stateOf(world, [0, 1, 2, 3, 16])
		}
		expect(at(4.9)).toEqual([CUT, CUT, FLATTENED, BURNT, BURNT])
		// 5 seconds after: growing, for 3
		expect(at(5.1)).toEqual([GROWING, GROWING, GROWING, GROWING, BURNT])
		expect(at(7.9)).toEqual([GROWING, GROWING, GROWING, GROWING, BURNT])
		expect(at(8.2)).toEqual([WHOLE, WHOLE, WHOLE, WHOLE, BURNT])
		expect(regrown).toEqual([[0, 1, 2, 3]])
		// old wood never, by itself
		expect(at(60)).toEqual([WHOLE, WHOLE, WHOLE, WHOLE, BURNT])
		world.dispose()
	})

	it('after a fire burnt it out, put it out, or a firebreak cut it', async () => {
		const world = await field(ruinGame({ fire: { spread: false } }), 16, (painter) => setFoliage(painter, 'grass', rect(0, 0, 16, 16), 1))
		ignite(world, 'grass', [0, 1, 2])
		run(world, 1)
		// put out (burnt) at once: 1; cut as it burns: 2; burnt out after its 2 seconds: 0
		ruin(world, 'grass', [2], { how: 'cut' })
		firebreak(world, 'grass', [5])
		expect(stateOf(world, [0, 1, 2, 5])).toEqual([BURNING, BURNING, CUT, CUT])
		run(world, 1.2)
		expect(stateOf(world, [0, 1, 2, 5])).toEqual([BURNT, BURNT, CUT, CUT])
		// 5 seconds after each was ruined (cut at 1, burnt out at 2): growing, then whole 3 later
		run(world, 4)
		expect(stateOf(world, [0, 1, 2, 5])).toEqual([BURNT, BURNT, GROWING, GROWING])
		run(world, 1)
		expect(stateOf(world, [0, 1, 2, 5])).toEqual([GROWING, GROWING, GROWING, GROWING])
		run(world, 2)
		expect(stateOf(world, [0, 1, 2, 5])).toEqual([GROWING, GROWING, WHOLE, WHOLE])
		run(world, 1)
		expect(stateOf(world, [0, 1, 2, 5])).toEqual([WHOLE, WHOLE, WHOLE, WHOLE])
		world.dispose()
	})

	it('by a call: at once, or over seconds; only what is ruined, burnt or growing', async () => {
		const world = await field(ruinGame({ fire: false }), 16, (painter) => setFoliage(painter, 'grass', rect(0, 0, 16, 16), 3))
		const druid = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
		const regrown: { cells: number[]; by?: number }[] = []
		world.events.on(foliageRegrown, ({ cells, by }) => regrown.push({ cells, ...(by !== undefined && { by }) }))
		ruin(world, 'grass', [0, 1, 2, 3], { how: 'cut' })
		ruin(world, 'grass', [4], { how: 'scorch' })
		// what stands whole is left as it is
		expect(regrow(world, 'grass', [0, 1, 9])).toEqual([0, 1])
		expect(stateOf(world, [0, 1])).toEqual([WHOLE, WHOLE])
		expect(regrown).toEqual([{ cells: [0, 1] }])
		expect(regrow(world, 'grass', [4, 3, 2], { over: 2, by: druid })).toEqual([2, 3, 4])
		expect(stateOf(world, [2, 3, 4])).toEqual([GROWING, GROWING, GROWING])
		// growing: over seconds again leaves it as it grows; at once, it is whole now
		expect(regrow(world, 'grass', [2], { over: 1 })).toEqual([])
		expect(regrow(world, 'grass', [2])).toEqual([2])
		run(world, 1.9)
		expect(stateOf(world, [3, 4])).toEqual([GROWING, GROWING])
		run(world, 0.2)
		expect(stateOf(world, [2, 3, 4])).toEqual([WHOLE, WHOLE, WHOLE])
		expect(regrown).toEqual([{ cells: [0, 1] }, { cells: [2] }, { cells: [3, 4], by: druid.id }])
		expect(() => regrow(world, 'grass', [0], { over: -1 })).toThrow(/over is seconds/)
		world.dispose()
	})

	it('waits again where it is ruined again, and not where it was set otherwise', async () => {
		const world = await field(ruinGame({ fire: false }), 16, (painter) => setFoliage(painter, 'grass', rect(0, 0, 16, 16), 1))
		ruin(world, 'grass', [0, 1, 2, 3], { how: 'cut' })
		run(world, 3)
		// at 3 seconds: 0 scorched (5 from now), 1 grown at once and cut again, 2 painted over (whole: nothing waits), 3 as it was
		ruin(world, 'grass', [0], { how: 'scorch' })
		regrow(world, 'grass', [1])
		ruin(world, 'grass', [1], { how: 'cut' })
		setFoliage(world, 'grass', [2], 2)
		run(world, 2.1)
		expect(stateOf(world, [0, 1, 2, 3])).toEqual([BURNT, CUT, WHOLE, GROWING])
		run(world, 3)
		expect(stateOf(world, [0, 1, 2, 3])).toEqual([GROWING, GROWING, WHOLE, WHOLE])
		world.dispose()
	})

	it('does at most so many cells a tick, the rest the next, in their order', async () => {
		const world = await field(ruinGame({ fire: false }), 64, (painter) => setFoliage(painter, 'grass', rect(0, 0, 64, 64), 1))
		ruin(world, 'grass', rect(0, 0, 64, 48), { how: 'cut' })
		run(world, 5 - world.dt / 2)
		const growing: number[] = []
		for (let i = 0; i < 4; i++) {
			world.step()
			growing.push(stateOf(world, [...Array(64 * 48).keys()]).filter((state) => state === GROWING).length)
		}
		expect(growing).toEqual([1024, 2048, 3072, 3072])
		world.dispose()
	})
})

describe('grass growing back, kept and told', () => {
	const game = ruinGame({ fire: { damage: 5 } })

	it('comes out the same twice and from a save taken mid-regrow', async () => {
		const report = await checkDeterminism(
			async () => {
				const world = await field(game, 48, (painter) => {
					setFoliage(painter, 'grass', rect(4, 4, 40, 40), 1)
					setFoliage(painter, 'grass', rect(16, 16, 10, 10), 2)
					setFoliage(painter, 'grass', rect(30, 4, 2, 40), 3)
				})
				const mower = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
				for (let i = 0; i < 4; i++) world.spawn('soldier', ENEMY, { x: 18 + i * 2, z: 20 })
				ruin(world, 'grass', rect(4, 4, 12, 12), { how: 'cut', by: mower })
				ruin(world, 'grass', rect(36, 30, 6, 6), { how: 'crush' })
				ignite(world, 'grass', rect(20, 36, 2, 2))
				regrow(world, 'grass', rect(36, 30, 3, 3), { over: 6, by: mower })
				return world
			},
			{ ticks: 600, from: 140, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})

	it('in a save, mid-wait and mid-growing: the loaded world grows back when the one saved does', async () => {
		const world = await field(game, 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		ruin(world, 'grass', rect(0, 0, 8, 8), { how: 'cut' })
		run(world, 2)
		ruin(world, 'grass', rect(0, 0, 2, 2), { how: 'scorch' })
		regrow(world, 'grass', rect(10, 10, 2, 2))
		ruin(world, 'grass', rect(10, 10, 4, 4), { how: 'crush' })
		run(world, 1)
		regrow(world, 'grass', rect(12, 12, 2, 2), { over: 4 })
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		// what is passed over (given another time since) is not kept
		const kept = saveWorld(world).state['foliage.regrow'] as Record<string, { cells: number[] }>
		expect(kept.grass.cells.length).toBe(64 + 16)
		for (let i = 0; i < 300; i++) {
			world.step()
			loaded.step()
			expect([i, loaded.terrain.cells[STATE]]).toEqual([i, world.terrain.cells[STATE]])
		}
		expect(stateOf(loaded, [0, 7 * 32 + 7, 10 * 32 + 10, 12 * 32 + 12])).toEqual([WHOLE, WHOLE, WHOLE, WHOLE])
		world.dispose()
		loaded.dispose()
	})

	it('to the screens that see it with how long it grows, and to a team as it comes into its sight', async () => {
		const map = createMap({ name: 'Field', width: 48, depth: 48, players: 2, game: 'fixture' })
		map.players[0].team = 1
		map.players[1].team = 2
		map.cells = { grass: new Uint8Array(48 * 48).fill(1) }
		const world = await createWorldFromMap({ map, rules: game, seed: 3 })
		const scout = world.spawn('soldier', 1, { x: 4, z: 4 })
		world.spawn('soldier', 2, { x: 36, z: 36 })
		run(world, 0.2)
		const far = new LocalSession(world, 1)
		const near = new LocalSession(world, 2)
		far.snapshot()
		near.snapshot()
		const cells = [36 * 48 + 36, 36 * 48 + 37]
		ruin(world, 'grass', cells, { how: 'cut' })
		regrow(world, 'grass', cells, { over: 8 })
		run(world, 0.1)
		const growing = near.snapshot().events.filter((event) => event.type === 'cells' && event.layer === STATE && event.value === GROWING)
		expect(growing).toEqual([{ type: 'cells', layer: STATE, at: cells, value: GROWING, over: 8 }])
		// out of the far team's sight: remembered as it was, told as it is when it comes into it, with no time
		expect(rememberedCells(world, 1)?.[STATE]).toEqual(Object.fromEntries(cells.map((cell) => [cell, WHOLE])))
		const seen: { value: number; at: number[] }[] = []
		world.events.on(cellsSeen, ({ team, layer, cells: at, value }) => team === 1 && layer === STATE && seen.push({ value, at }))
		world.place(scout, { x: 34, z: 34 })
		run(world, 0.2)
		expect(seen).toEqual([{ value: GROWING, at: cells }])
		const told = far.snapshot().events.filter((event) => event.type === 'cells' && event.layer === STATE)
		expect(told).toEqual([{ type: 'cells', layer: STATE, at: cells, value: GROWING, seen: true }])
		far.dispose()
		near.dispose()
		world.dispose()
	})
})
