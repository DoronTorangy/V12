/**
 * Fire in grass and bushes (`foliagePack`'s `fire`): a cell set alight burns for its style's seconds and is burnt, and
 * on the way lights the cells about it by a chance of their style, the wind, the slope and the wet; a firebreak holds
 * unless a gale jumps it; it is put out, stopped, refused by the game, held to a most at once and a time; rain puts it
 * out; it hurts who stands in it and hides nobody; it is the same twice and from a save, on every screen as far as each
 * sees, and an ability's effect sets it
 */
import { describe, expect, it, vi } from 'vitest'
import {
	type AbilityDef,
	burningCells,
	type CellLayerDef,
	cellsSeen,
	clearFoliage,
	connect,
	createMap,
	createWorldFromMap,
	damaged,
	defineCellLayer,
	defineHook,
	extinguish,
	firebreak,
	FOLIAGE_STATE,
	foliageAt,
	foliageBurnt,
	foliageFireOut,
	type FoliageFire,
	foliageIgnite,
	foliageIgnited,
	type FoliageOptions,
	foliagePack,
	foliageStateLayer,
	ignite,
	LocalSession,
	loopback,
	type MapEnvironment,
	type Rules,
	SessionHost,
	setFoliage,
	stopFire,
	rememberedCells,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const STATE = foliageStateLayer('grass')
const { burning: BURNING, burnt: BURNT, cut: CUT, whole: WHOLE } = FOLIAGE_STATE

const grass: CellLayerDef = defineCellLayer({
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Dry grass', foliage: { flammable: 1, burns: 4 } },
		{ value: 2, name: 'Tall grass', foliage: { conceals: true, flammable: 1, burns: 6 } },
		{ value: 3, name: 'Moss', foliage: { flammable: 0 } }
	]
})
const thicket: CellLayerDef = defineCellLayer({
	id: 'thicket',
	name: 'Thicket',
	values: [{ value: 1, name: 'Thicket', foliage: { flammable: 1, burns: 8 } }]
})

/** A fire arrow: grass alight where it lands, two cells about; and a rain spell that puts it out */
const abilities: AbilityDef[] = [
	{ id: 'fireArrow', name: 'Fire Arrow', target: 'point', range: 30, effects: [{ type: 'foliage', act: 'ignite', radius: 2 }] },
	{ id: 'douse', name: 'Douse', target: 'point', range: 30, effects: [{ type: 'foliage', act: 'extinguish', layer: 'grass', radius: 3 }] },
	{ id: 'mow', name: 'Mow', target: 'point', range: 30, effects: [{ type: 'foliage', act: 'clear' }] }
]

/** The fixture game with grass (and a thicket beside it) and the pack on them, as `options` and `fire` say */
function fireGame(fire: FoliageFire | false = {}, options: Partial<FoliageOptions> = {}): Rules {
	const fixture = fixtureGame()
	return {
		...fixture,
		units: fixture.units.map((unit) =>
			unit.id === 'soldier' ? { ...unit, abilities: [...(unit.abilities ?? []), 'fireArrow', 'douse', 'mow'] } : unit
		),
		abilities: [...(fixture.abilities ?? []), ...abilities],
		tiles: [
			{ id: 'grass', name: 'Grass' },
			{ id: 'road', name: 'Road' }
		],
		cellLayers: [grass, thicket],
		packs: [...fixture.packs!, foliagePack({ layer: 'grass', also: [{ layer: 'thicket' }], fire, ...options })]
	}
}

/** A rectangle of cells, from its corner, in cells */
const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x: x + width / 2, z: z + depth / 2, width, depth })

/** The wind and the weather, as the screens' environment says them (the client's fields: the engine names none) */
const air = (said: { wind?: { around: number; strength: number }; weather?: { kind: string; amount: number } }) => said as Partial<MapEnvironment>

/** A world of `size` cells a side, its grass painted before it is made (as a map's is) */
async function field(game: Rules, size: number, paint: (world: World) => void, seed = 7): Promise<World> {
	const terrain = flatTerrain(size)
	const painter = await testWorld(game, { terrain })
	paint(painter)
	painter.dispose()
	return testWorld(game, { terrain, seed })
}

/** How many cells of the state layer hold a value */
const count = (world: World, value: number) =>
	(world.terrain.cells[STATE] ?? []).reduce((sum: number, each: number) => sum + (each === value ? 1 : 0), 0)

/** Runs a world until nothing of its grass burns, or `seconds` went by: how long it took */
const burnOut = (world: World, seconds: number) => run(world, seconds, () => burningCells(world, 'grass').length === 0)

/** How far a fire lit at a cell went each way along the axes (+x, -x, +z, -z) and the corners, in cells */
function reach(world: World, at: { x: number; z: number }) {
	const { width } = world.terrain
	const states = world.terrain.cells[STATE]
	const far = (dx: number, dz: number) => {
		let last = 0
		for (let step = 1; step < width; step++) {
			const x = at.x + dx * step
			const z = at.z + dz * step
			if (x < 0 || z < 0 || x >= width || z >= width) break
			const state = states[z * width + x]
			if (state === BURNING || state === BURNT) last = step * Math.hypot(dx, dz)
		}
		return last
	}
	return { east: far(1, 0), west: far(-1, 0), south: far(0, 1), north: far(0, -1), corners: [far(1, 1), far(-1, 1), far(1, -1), far(-1, -1)] }
}

describe('a fire in grass', () => {
	it('burns a field out in still air: each cell for its style’s seconds, then burnt, and tells it', async () => {
		const world = await field(fireGame(), 48, (painter) => setFoliage(painter, 'grass', rect(8, 8, 32, 32), 1))
		const told = { ignited: 0, burnt: 0, out: 0, spread: 0 }
		world.events.on(foliageIgnited, ({ cells, cause }) => ((told.ignited += cells.length), cause === 'spread' && (told.spread += cells.length)))
		world.events.on(foliageBurnt, ({ cells }) => (told.burnt += cells.length))
		world.events.on(foliageFireOut, ({ layer }) => layer === 'grass' && told.out++)
		expect(ignite(world, 'grass', [24 * 48 + 24])).toEqual([24 * 48 + 24])
		expect(foliageAt(world, 'grass', 24.5, 24.5)).toMatchObject({ state: 'burning', burning: true, left: 4 })
		run(world, 1)
		expect(foliageAt(world, 'grass', 24.5, 24.5)?.left).toBeCloseTo(3, 1)
		const took = burnOut(world, 120)
		expect(took).toBeLessThan(120)
		// nearly all of the field, none of what is not grass
		expect(count(world, BURNT)).toBeGreaterThan(32 * 32 * 0.9)
		expect(count(world, BURNING)).toBe(0)
		expect(world.terrain.cells[STATE][2 * 48 + 2]).toBe(WHOLE)
		expect(told.burnt).toBe(count(world, BURNT))
		expect(told.ignited).toBe(told.burnt)
		expect(told.spread).toBe(told.burnt - 1)
		expect(told.out).toBe(1)
		expect(foliageAt(world, 'grass', 24.5, 24.5)).toMatchObject({ state: 'burnt', burning: false, left: 0 })
		world.dispose()
	})

	it('catches only where it may: a style that burns, whole, not on water, a road or what blocks the way', async () => {
		const world = await field(fireGame(), 32, (painter) => {
			setFoliage(painter, 'grass', rect(0, 0, 8, 1), 1)
			setFoliage(painter, 'grass', [8], 3)
		})
		const { terrain } = world
		terrain.water[1] = 1
		terrain.blocked[2] = 2
		terrain.tiles[3] = world.registry.tile('road')
		terrain.tiles[6] = world.registry.tile('grass')
		world.setCells(STATE, [4], CUT)
		world.setCells(STATE, [5], BURNT)
		// water, blocked, a road, cut, burnt, moss (flammable 0), no grass
		expect(ignite(world, 'grass', [0, 1, 2, 3, 4, 5, 6, 8, 9])).toEqual([0, 6])
		// what burns already does not catch again
		expect(ignite(world, 'grass', rect(0, 0, 8, 1))).toEqual([7])
		world.dispose()
	})

	it('goes round in still air, and stretches downwind in a wind', async () => {
		const middle = { x: 48, z: 48 }
		const lit = async (environment: Partial<MapEnvironment> | undefined, seed: number) => {
			const world = await field(fireGame(), 96, (painter) => setFoliage(painter, 'grass', rect(0, 0, 96, 96), 2), seed)
			if (environment) world.setEnvironment(environment)
			ignite(world, 'grass', [middle.z * 96 + middle.x])
			run(world, 12)
			const found = reach(world, middle)
			world.dispose()
			return found
		}
		const still = { east: 0, west: 0, south: 0, north: 0, corners: 0 }
		const windy = { east: 0, west: 0, south: 0, north: 0 }
		const SEEDS = [1, 2, 3, 4]
		for (const seed of SEEDS) {
			const calm = await lit(undefined, seed)
			for (const way of ['east', 'west', 'south', 'north'] as const) still[way] += calm[way] / SEEDS.length
			still.corners += calm.corners.reduce((a, b) => a + b, 0) / 4 / SEEDS.length
			// blowing east (+x)
			const blown = await lit(air({ wind: { around: 90, strength: 0.5 } }), seed)
			for (const way of ['east', 'west', 'south', 'north'] as const) windy[way] += blown[way] / SEEDS.length
		}
		// round: every way about as far, the corners too
		const ways = [still.east, still.west, still.south, still.north, still.corners]
		expect(Math.min(...ways)).toBeGreaterThan(6)
		expect(Math.max(...ways) / Math.min(...ways)).toBeLessThan(1.35)
		// an ellipse downwind: twice as far, the far side much less, across about as far as in still air
		const across = (still.east + still.west + still.south + still.north) / 4
		expect(windy.east).toBeGreaterThan(2 * across)
		expect(windy.west).toBeLessThan(0.75 * across)
		expect(windy.east).toBeGreaterThan(3 * windy.west)
		expect((windy.north + windy.south) / 2).toBeLessThan(windy.east * 0.6)
	})

	it('is held by a firebreak, which a gale jumps where the game says', async () => {
		const burntPast = async (environment: Partial<MapEnvironment> | undefined, fire: FoliageFire) => {
			const world = await field(fireGame(fire), 48, (painter) => setFoliage(painter, 'grass', rect(0, 0, 48, 24), 1))
			if (environment) world.setEnvironment(environment)
			expect(firebreak(world, 'grass', rect(24, 0, 1, 24))).toHaveLength(24)
			expect(foliageAt(world, 'grass', 24.5, 5.5)?.state).toBe('cut')
			ignite(world, 'grass', rect(4, 10, 2, 2))
			burnOut(world, 90)
			let past = 0
			for (let z = 0; z < 24; z++) for (let x = 25; x < 48; x++) if (world.terrain.cells[STATE][z * 48 + x] === BURNT) past++
			let before = 0
			for (let z = 0; z < 24; z++) for (let x = 0; x < 24; x++) if (world.terrain.cells[STATE][z * 48 + x] === BURNT) before++
			world.dispose()
			return { past, before }
		}
		// still air: the near side burns, the far side not a cell
		const still = await burntPast(undefined, { jump: 0.8 })
		expect(still.before).toBeGreaterThan(24 * 24 * 0.8)
		expect(still.past).toBe(0)
		// a wind under the jump's: held
		expect((await burntPast(air({ wind: { around: 90, strength: 0.6 } }), { jump: 0.8 })).past).toBe(0)
		// a gale over it: jumped, and the far side burns
		expect((await burntPast(air({ wind: { around: 90, strength: 1 } }), { jump: 0.8 })).past).toBeGreaterThan(24 * 23 * 0.5)
		// a gale, in a game whose fire never jumps: held
		expect((await burntPast(air({ wind: { around: 90, strength: 1 } }), {})).past).toBe(0)
	})

	it('goes out where it is put out, and everywhere when it is stopped', async () => {
		const world = await field(fireGame(), 48, (painter) => {
			setFoliage(painter, 'grass', rect(0, 0, 48, 48), 1)
			painter.setCells('thicket', rect(30, 30, 10, 10), 1)
		})
		const outs: string[] = []
		world.events.on(foliageFireOut, ({ layer }) => outs.push(layer))
		ignite(world, 'grass', rect(10, 10, 4, 4))
		run(world, 2)
		const burningNow = [...burningCells(world, 'grass')]
		expect(burningNow.length).toBeGreaterThan(16)
		expect(burningNow).toEqual([...burningNow].sort((a, b) => a - b))
		const put = extinguish(world, 'grass', rect(0, 0, 48, 48))
		expect(put).toEqual(burningNow)
		expect(burningCells(world, 'grass')).toHaveLength(0)
		expect(put.every((cell) => world.terrain.cells[STATE][cell] === BURNT)).toBe(true)
		expect(outs).toEqual(['grass'])
		const before = count(world, BURNT)
		run(world, 3)
		expect(count(world, BURNT)).toBe(before)
		// two fires, one of each layer: stopped, both
		ignite(world, 'grass', rect(40, 2, 3, 3))
		ignite(world, 'thicket', rect(32, 32, 2, 2))
		run(world, 0.5)
		const all = burningCells(world, 'grass').length + burningCells(world, 'thicket').length
		expect(stopFire(world)).toBe(all)
		expect(burningCells(world, 'grass')).toHaveLength(0)
		expect(burningCells(world, 'thicket')).toHaveLength(0)
		expect(stopFire(world, 'grass')).toBe(0)
		expect(() => stopFire(world, 'bush')).toThrow(/"bush" is no layer of the foliage pack/)
		world.dispose()
	})

	it('passes from one layer of the pack to another where both grow', async () => {
		const world = await field(fireGame(), 32, (painter) => {
			setFoliage(painter, 'grass', rect(0, 0, 16, 32), 1)
			painter.setCells('thicket', rect(14, 0, 18, 32), 1)
		})
		ignite(world, 'grass', rect(2, 14, 2, 2))
		run(world, 60, () => !burningCells(world, 'grass').length && !burningCells(world, 'thicket').length)
		const thicketState = world.terrain.cells[foliageStateLayer('thicket')]
		let burnt = 0
		for (let z = 0; z < 32; z++) for (let x = 16; x < 32; x++) if (thicketState?.[z * 32 + x] === BURNT) burnt++
		expect(burnt).toBeGreaterThan(16 * 32 * 0.8)
		world.dispose()
	})

	it('asks the game of every cell it would light, which refuses or changes the chance', async () => {
		const asked: { cause: string; from?: number; by?: number; chance: number }[] = []
		const refuse = defineHook({
			hook: foliageIgnite,
			id: 'wet valley',
			run(_world, event) {
				asked.push({ cause: event.cause, from: event.from, by: event.by?.id, chance: event.chance })
				if (event.x > 24) event.cancel()
			}
		})
		const fixture = fireGame()
		const world = await field({ ...fixture, hooks: [...(fixture.hooks ?? []), refuse] }, 48, (painter) =>
			setFoliage(painter, 'grass', rect(0, 0, 48, 24), 1)
		)
		const lighter = world.spawn('soldier', PLAYER, { x: 2, z: 30 })
		expect(ignite(world, 'grass', [10 * 48 + 30, 10 * 48 + 10], { by: lighter })).toEqual([10 * 48 + 10])
		expect(asked).toEqual([
			{ cause: 'ignite', by: lighter.id, chance: 1 },
			{ cause: 'ignite', by: lighter.id, chance: 1 }
		])
		burnOut(world, 90)
		let past = 0
		for (let z = 0; z < 24; z++) for (let x = 25; x < 48; x++) if (world.terrain.cells[STATE][z * 48 + x] !== WHOLE) past++
		expect(past).toBe(0)
		const spread = asked.filter((each) => each.cause === 'spread')
		expect(spread.length).toBeGreaterThan(100)
		expect(spread.every((each) => each.by === lighter.id && each.from !== undefined && each.chance > 0 && each.chance < 1)).toBe(true)
		world.dispose()

		// a sure catch: the front a cell a try at the least, every way, the field alight in the time of a try a cell
		const sure = defineHook({ hook: foliageIgnite, id: 'tinder', run: (_world, event) => void (event.chance = 1) })
		const dry = await field({ ...fixture, hooks: [...(fixture.hooks ?? []), sure] }, 48, (painter) =>
			setFoliage(painter, 'grass', rect(0, 0, 48, 48), 1)
		)
		ignite(dry, 'grass', [24 * 48 + 24])
		// 24 cells to the farthest corner, each a try (8 ticks) at the most
		run(dry, (24 * 8) / 30)
		expect(count(dry, WHOLE)).toBe(0)
		dry.dispose()
		// and none: what was set alight burns alone
		const never = defineHook({ hook: foliageIgnite, id: 'rain', run: (_world, event) => void (event.cause === 'spread' && (event.chance = 0)) })
		const damp = await field({ ...fixture, hooks: [...(fixture.hooks ?? []), never] }, 48, (painter) =>
			setFoliage(painter, 'grass', rect(0, 0, 48, 48), 1)
		)
		ignite(damp, 'grass', [24 * 48 + 24])
		burnOut(damp, 20)
		expect(count(damp, BURNT)).toBe(1)
		damp.dispose()
	})

	it('burns no more cells at once than the most, the rest waiting their turn', async () => {
		const world = await field(fireGame({ maxBurning: 40 }), 48, (painter) => setFoliage(painter, 'grass', rect(0, 0, 48, 48), 1))
		const lit = ignite(world, 'grass', rect(0, 0, 10, 10))
		expect(lit).toHaveLength(40)
		let most = 0
		for (let i = 0; i < 30 * 30; i++) {
			world.step()
			most = Math.max(most, burningCells(world, 'grass').length)
		}
		expect(most).toBe(40)
		// those set alight that waited were lit as there was room
		let square = 0
		for (let z = 0; z < 10; z++) for (let x = 0; x < 10; x++) if (world.terrain.cells[STATE][z * 48 + x] !== WHOLE) square++
		expect(square).toBe(100)
		world.dispose()
	})

	it('dies after its time, whatever is left; and spreads not at all where the game says so', async () => {
		const world = await field(fireGame({ lasts: 3 }), 64, (painter) => setFoliage(painter, 'grass', rect(0, 0, 64, 64), 1))
		ignite(world, 'grass', [32 * 64 + 32])
		run(world, 2.9)
		expect(burningCells(world, 'grass').length).toBeGreaterThan(0)
		run(world, 0.2)
		expect(burningCells(world, 'grass')).toHaveLength(0)
		expect(count(world, BURNT)).toBeLessThan(64 * 64 * 0.2)
		world.dispose()

		const alone = await field(fireGame({ spread: false }), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		ignite(alone, 'grass', rect(10, 10, 3, 3))
		burnOut(alone, 10)
		expect(count(alone, BURNT)).toBe(9)
		alone.dispose()

		// a game whose grass never burns: nothing catches, nothing runs
		const never = await field(fireGame(false), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		expect(ignite(never, 'grass', rect(10, 10, 3, 3))).toEqual([])
		expect(burningCells(never, 'grass')).toEqual([])
		expect(never.systems.some((system) => system.name === 'foliage.fire')).toBe(false)
		never.dispose()
	})

	it('is damped and put out by rain, unless the game says the weather does nothing', async () => {
		const burnt = async (environment: Partial<MapEnvironment> | undefined, fire: FoliageFire = {}) => {
			const world = await field(fireGame(fire), 64, (painter) => setFoliage(painter, 'grass', rect(0, 0, 64, 64), 1))
			if (environment) world.setEnvironment(environment)
			ignite(world, 'grass', rect(28, 28, 8, 8))
			const took = burnOut(world, 120)
			const found = { burnt: count(world, BURNT), took }
			world.dispose()
			return found
		}
		const dry = await burnt(undefined)
		const rain = await burnt(air({ weather: { kind: 'rain', amount: 1 } }))
		const snow = await burnt(air({ weather: { kind: 'snow', amount: 0.6 } }))
		expect(dry.burnt).toBeGreaterThan(64 * 64 * 0.9)
		expect(rain.burnt).toBeLessThan(200)
		expect(rain.took).toBeLessThan(dry.took / 5)
		expect(snow.burnt).toBeLessThan(dry.burnt / 2)
		// a weather of the game's own, or one the game says nothing of: as dry
		expect((await burnt(air({ weather: { kind: 'ash', amount: 1 } }))).burnt).toBeGreaterThan(64 * 64 * 0.9)
		expect((await burnt(air({ weather: { kind: 'rain', amount: 1 } }), { weather: false })).burnt).toBeGreaterThan(64 * 64 * 0.9)
		// a game's own wet: nothing catches at 1
		expect((await burnt(undefined, { wet: 1 })).burnt).toBe(64)
	})

	it('hurts who stands in it, by whoever lit it, and hides nobody', async () => {
		const world = await field(fireGame({ damage: 20 }), 48, (painter) => setFoliage(painter, 'grass', rect(14, 14, 12, 12), 2))
		// in sight of the one in the grass, outside it
		const lighter = world.spawn('soldier', PLAYER, { x: 28.5, z: 20.5 })
		const hidden = world.spawn('soldier', ENEMY, { x: 20.5, z: 20.5 })
		const outside = world.spawn('soldier', ENEMY, { x: 40, z: 20 })
		order(world, [lighter], { type: 'hold' })
		order(world, [hidden, outside], { type: 'hold' })
		run(world, 0.3)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		const blows: { target: number; source?: number; amount: number; tags?: string[] }[] = []
		world.events.on(damaged, ({ target, source, amount, tags }) => blows.push({ target: target.id, source: source?.id, amount, tags }))
		ignite(world, 'grass', rect(19, 19, 3, 3), { by: lighter })
		expect(foliageAt(world, 'grass', 20.5, 20.5)?.by).toBe(lighter.id)
		run(world, 1.05)
		// burning: seen
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(true)
		// twice a second, 10 a blow
		const onHidden = blows.filter((blow) => blow.target === hidden.id)
		expect(onHidden.length).toBeGreaterThanOrEqual(2)
		expect(onHidden.length).toBeLessThanOrEqual(3)
		expect(onHidden[0].amount).toBeCloseTo(10)
		expect(onHidden.every((blow) => blow.source === lighter.id && blow.tags?.includes('fire'))).toBe(true)
		expect(hidden.maxHealth - hidden.health).toBeGreaterThan(0)
		expect(blows.some((blow) => blow.target === outside.id || blow.target === lighter.id)).toBe(false)
		// burnt: still seen, and no longer hurt
		burnOut(world, 90)
		const hurt = hidden.health
		run(world, 2)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(true)
		expect(hidden.health).toBe(hurt)
		world.dispose()
	})

	it('never has the ways weighed again', async () => {
		const world = await field(fireGame(), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		const weighed = vi.spyOn(world.nav, 'groundChanged')
		ignite(world, 'grass', [16 * 32 + 16])
		run(world, 5)
		expect(count(world, BURNING) + count(world, BURNT)).toBeGreaterThan(20)
		expect(weighed).not.toHaveBeenCalled()
		world.dispose()
	})

	it('is set by an ability where it lands, by the caster: alight, put out, taken away', async () => {
		const world = await field(fireGame(), 48, (painter) => setFoliage(painter, 'grass', rect(0, 0, 48, 48), 1))
		const archer = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [archer.id], ability: 'fireArrow', point: { x: 20, z: 20 } })
		run(world, 0.5, () => burningCells(world, 'grass').length > 0)
		expect(foliageAt(world, 'grass', 20.5, 20.5)).toMatchObject({ burning: true, by: archer.id })
		expect(foliageAt(world, 'grass', 24.5, 20.5)?.burning).toBe(false)
		world.issue({ type: 'cast', player: PLAYER, entities: [archer.id], ability: 'douse', point: { x: 20, z: 20 } })
		run(world, 0.5, () => burningCells(world, 'grass').length === 0)
		expect(burningCells(world, 'grass')).toHaveLength(0)
		world.issue({ type: 'cast', player: PLAYER, entities: [archer.id], ability: 'mow', point: { x: 5.5, z: 5.5 } })
		run(world, 0.5, () => !world.terrain.cells.grass[5 * 48 + 5])
		expect(world.terrain.cells.grass[5 * 48 + 5]).toBe(0)
		expect(world.terrain.cells.grass[5 * 48 + 6]).toBe(1)
		world.dispose()
	})

	it('is said wrong where there is no pack or no such layer', async () => {
		const plain = await testWorld(fixtureGame(), { size: 16 })
		expect(() => ignite(plain, 'grass', [0])).toThrow(/no foliage pack/)
		plain.dispose()
		const world = await testWorld(fireGame(), { size: 16 })
		expect(() => ignite(world, 'bush', [0])).toThrow(/"bush" is no layer of the foliage pack \(grass, thicket\)/)
		expect(() => burningCells(world, 'bush')).toThrow(/no layer/)
		expect(burningCells(world, 'grass')).toEqual([])
		expect(extinguish(world, 'grass', [0])).toEqual([])
		world.dispose()
	})
})

describe('a fire, kept and told', () => {
	/** A game of fire with a wind and a weather now and then, units walking through it and hurt by it */
	const game = fireGame({ damage: 10, jump: 0.9, lasts: 25 })

	it('comes out the same twice and from a save taken mid-fire', async () => {
		const report = await checkDeterminism(
			async () => {
				const world = await field(game, 64, (painter) => {
					setFoliage(painter, 'grass', rect(4, 4, 56, 56), 1)
					setFoliage(painter, 'grass', rect(20, 20, 12, 12), 2)
					setFoliage(painter, 'grass', rect(36, 4, 2, 56), 3)
					painter.setCells('thicket', rect(40, 30, 16, 16), 1)
				})
				world.setEnvironment(air({ wind: { around: 120, strength: 0.95 } }))
				const lighter = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
				for (let i = 0; i < 6; i++) world.spawn('soldier', ENEMY, { x: 22 + i * 2, z: 26 })
				for (const unit of [...world.units.values()].filter((entity) => entity.owner === ENEMY))
					order(world, [unit], { type: 'move', point: { x: 60, z: 50 } })
				ignite(world, 'grass', rect(8, 8, 3, 3), { by: lighter })
				ignite(world, 'grass', rect(50, 10, 2, 2))
				return world
			},
			{ ticks: 600, from: 150, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})

	it('is on every screen as far as it sees, and on the screen of one who joins mid-fire', async () => {
		const map = createMap({ name: 'Field', width: 48, depth: 48, players: 2, game: 'fixture' })
		map.players[0].team = 1
		map.players[1].team = 2
		map.cells = { grass: new Uint8Array(48 * 48).fill(1) }
		const world = await createWorldFromMap({ map, rules: game, seed: 3 })
		world.spawn('soldier', 1, { x: 24, z: 24 })
		world.spawn('soldier', 2, { x: 26, z: 26 })
		run(world, 0.2)
		const host = new SessionHost(world)
		const [aClient, aServer] = loopback()
		host.connect(1, aServer)
		const a = await connect(aClient, { rules: game })
		ignite(world, 'grass', rect(24, 24, 2, 2))
		const step = async (ticks: number) => {
			for (let i = 0; i < ticks; i++) {
				world.step()
				host.update(world.dt)
				await new Promise((resolve) => setTimeout(resolve, 0))
			}
		}
		await step(60)
		const [bClient, bServer] = loopback()
		host.connect(2, bServer)
		const b = await connect(bClient, { rules: game })
		await step(30)
		const states = world.terrain.cells[STATE]
		// what each sees of it is the world's, both
		let seen = 0
		for (let cell = 0; cell < 48 * 48; cell++) {
			const x = (cell % 48) + 0.5
			const z = Math.floor(cell / 48) + 0.5
			for (const [screen, team] of [
				[a, 1],
				[b, 2]
			] as const) {
				if (!world.fog.isVisible(team, x, z)) continue
				seen++
				expect([cell, screen.terrain.cells[STATE]?.[cell] ?? WHOLE]).toEqual([cell, states[cell]])
			}
		}
		expect(seen).toBeGreaterThan(100)
		expect(states.some((value) => value === BURNING)).toBe(true)
		a.dispose()
		b.dispose()
		host.dispose()
		world.dispose()
	})

	it('lit out of a team’s sight, is told to it as it comes into sight', async () => {
		const map = createMap({ name: 'Field', width: 48, depth: 48, players: 2, game: 'fixture' })
		map.players[0].team = 1
		map.players[1].team = 2
		map.cells = { grass: new Uint8Array(48 * 48).fill(1) }
		const world = await createWorldFromMap({ map, rules: game, seed: 3 })
		const scout = world.spawn('soldier', 1, { x: 4, z: 4 })
		world.spawn('soldier', 2, { x: 44, z: 44 })
		run(world, 0.2)
		const far = new LocalSession(world, 1)
		far.snapshot()
		ignite(world, 'grass', rect(36, 36, 2, 2))
		run(world, 2)
		const unseen = rememberedCells(world, 1)?.[STATE] ?? {}
		expect(Object.keys(unseen).length).toBeGreaterThan(4)
		expect(Object.values(unseen).every((was) => was === WHOLE)).toBe(true)
		const told: { value: number; at: number[] }[] = []
		world.events.on(cellsSeen, ({ team, layer, cells, value }) => team === 1 && layer === STATE && told.push({ value, at: cells }))
		world.place(scout, { x: 34, z: 34 })
		run(world, 0.2)
		const shown = new Map<number, number>()
		for (const event of far.snapshot().events)
			if (event.type === 'cells' && event.layer === STATE) for (const cell of event.at) shown.set(cell, event.value)
		expect(told.length).toBeGreaterThan(0)
		for (const { at } of told) for (const cell of at) expect(shown.get(cell)).toBe(world.terrain.cells[STATE][cell])
		expect([...shown.values()].some((value) => value === BURNING || value === BURNT)).toBe(true)
		far.dispose()
		world.dispose()
	})
})

describe('a burning cell set otherwise', () => {
	it('is the fire’s no more: painted over, cleared, its state set by the game', async () => {
		const world = await field(fireGame({ spread: false }), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		ignite(world, 'grass', [0, 1, 2, 3])
		setFoliage(world, 'grass', [0], 2)
		clearFoliage(world, 'grass', [1])
		world.setCells(STATE, [2], CUT)
		world.step()
		expect(burningCells(world, 'grass')).toEqual([3])
		burnOut(world, 10)
		expect([0, 1, 2, 3].map((cell) => world.terrain.cells[STATE][cell])).toEqual([WHOLE, WHOLE, CUT, BURNT])
		// and rain puts out a fire that does not spread
		ignite(world, 'grass', rect(10, 10, 4, 4))
		world.setEnvironment(air({ weather: { kind: 'rain', amount: 1 } }))
		expect(burnOut(world, 5)).toBeLessThan(4)
		world.dispose()
	})

	it('lit again, is the fire’s once: listed once, counted once against the most, out at its new time', async () => {
		const world = await field(fireGame({ spread: false, maxBurning: 3 }), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		ignite(world, 'grass', [5])
		world.step()
		// painted over: out of the fire's list at once, and lit again, there once
		setFoliage(world, 'grass', [5], 2)
		expect(burningCells(world, 'grass')).toEqual([])
		expect(ignite(world, 'grass', [5])).toEqual([5])
		expect(burningCells(world, 'grass')).toEqual([5])
		world.step()
		expect(burningCells(world, 'grass')).toEqual([5])
		// its state set by the game itself and lit again in the same tick: once too
		world.setCells(STATE, [5], WHOLE)
		expect(ignite(world, 'grass', [5])).toEqual([5])
		expect(burningCells(world, 'grass')).toEqual([5])
		// counted once against the most (3): two more fit, the third waits its turn
		expect(ignite(world, 'grass', [7, 9, 11])).toEqual([7, 9])
		expect(burningCells(world, 'grass')).toEqual([5, 7, 9])
		// out at its new time: tall grass burns 6 seconds, from the last time it was lit
		expect(foliageAt(world, 'grass', 5.5, 0.5)).toMatchObject({ burning: true, left: 6 })
		run(world, 5)
		expect(burningCells(world, 'grass')).toContain(5)
		run(world, 1.1)
		expect(burningCells(world, 'grass')).not.toContain(5)
		world.dispose()
	})
})

describe('a firebreak and the grass about it', () => {
	it('cuts what stands and what burns, leaves what is burnt, and says who did', async () => {
		const world = await field(fireGame(), 32, (painter) => setFoliage(painter, 'grass', rect(0, 0, 32, 32), 1))
		const mower = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
		world.setCells(STATE, [3], BURNT)
		ignite(world, 'grass', [1])
		const cut = firebreak(world, 'grass', [0, 1, 2, 3, 2, 40 * 32], { by: mower })
		expect(cut).toEqual([0, 1, 2])
		expect([0, 1, 2, 3].map((cell) => world.terrain.cells[STATE][cell])).toEqual([CUT, CUT, CUT, BURNT])
		expect(burningCells(world, 'grass')).toHaveLength(0)
		expect(clearFoliage(world, 'grass', [0])).toEqual([0])
		world.dispose()
	})
})
