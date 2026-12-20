/**
 * Things that burn (`burningPack`): a tree set alight burns for its seconds and burns down as it says (felled, burnt
 * away, a stump with its wood or without), stays asleep as scenery while it burns, is put out and lit again, is asked
 * of the game, passes fire on in the wind where the game says, hurts who stands by, is held to a most at once, is set
 * by an ability, is the same twice and from a save, is told to the screens, and lights the grass and is lit by it
 * where both packs are on
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	burningOf,
	type BurningOptions,
	burningPack,
	burningThings,
	burnPutOut,
	burnStart,
	burnStarted,
	burnt,
	canBurn,
	type CellLayerDef,
	damaged,
	defineCellLayer,
	defineHook,
	deposit,
	type Entity,
	type EventKey,
	burningCells,
	FOLIAGE_STATE,
	type FoliageFire,
	foliageIgnite,
	foliageIgnited,
	foliagePack,
	foliageStateLayer,
	ignite,
	isBurning,
	LocalSession,
	type MapEnvironment,
	onFire,
	putOut,
	type Rules,
	setAlight,
	setFoliage,
	snapshotOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const NEUTRAL = 0

/** What a tree leaves when the game says so: a charred stump, with a little wood of its own */
const stump: UnitTypeDef = {
	id: 'stump',
	name: 'Charred stump',
	kind: 'resource',
	radius: 0.4,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	resource: { id: 'lumber', amount: 5, slots: 1 }
}

/** A torch: what burns where it lands, a cell about it; a bucket that puts it out; a blight that withers */
const abilities: AbilityDef[] = [
	{ id: 'torch', name: 'Torch', target: 'point', range: 30, effects: [{ type: 'burn', act: 'light', radius: 1 }] },
	{ id: 'bucket', name: 'Bucket', target: 'point', range: 30, effects: [{ type: 'burn', act: 'putOut', radius: 3 }] },
	{ id: 'wither', name: 'Wither', target: 'point', range: 30, effects: [{ type: 'burn', act: 'light', how: 'withered', seconds: 2 }] }
]

/** The fixture game with the burning pack on, as `options` say; a hut that burns, a stump, and the abilities */
function burningGame(options: BurningOptions = {}, more: Partial<Rules> = {}): Rules {
	const fixture = fixtureGame()
	return {
		...fixture,
		units: [
			...fixture.units.map((unit) =>
				unit.id === 'soldier'
					? { ...unit, abilities: [...(unit.abilities ?? []), 'torch', 'bucket', 'wither'] }
					: unit.id === 'supply'
						? { ...unit, burns: { seconds: 6, leaves: 'nothing' } }
						: unit
			),
			stump
		],
		abilities: [...(fixture.abilities ?? []), ...abilities],
		...more,
		packs: [...fixture.packs!, burningPack(options), ...(more.packs ?? [])]
	}
}

/** The wind, as the screens' environment says it (the client's fields: the engine names none) */
const wind = (around: number, strength: number) => ({ wind: { around, strength } }) as Partial<MapEnvironment>

/** A row of trees along x at `z`, from `x0` to `x1`, a cell apart */
function trees(world: World, x0: number, x1: number, z: number, step = 1): Entity[] {
	const row: Entity[] = []
	for (let x = x0; x <= x1; x += step) row.push(world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 }))
	return row
}

/** Every death of the world, with its reason and how, as the game's last `death` hook sees it */
function deaths(game: Rules): { game: Rules; seen: { id: number; reason: string; how?: string }[] } {
	const seen: { id: number; reason: string; how?: string }[] = []
	const hook = defineHook({ hook: 'death', id: 'test.deaths', run: (_world, death) => void seen.push({ id: death.entity.id, reason: death.reason, how: death.how }) })
	return { game: { ...game, hooks: [...(game.hooks ?? []), hook] }, seen }
}

/** Every event of a kind the world told, in order */
function heard<T>(world: World, key: EventKey<T>): T[] {
	const got: T[] = []
	world.events.on(key, (payload) => void got.push(payload))
	return got
}

describe('a thing that burns', () => {
	it('burns for its seconds, then is felled by the fire, still asleep as scenery the whole time', async () => {
		const { game, seen } = deaths(burningGame({ seconds: 3 }))
		const world = await testWorld(game, { size: 32 })
		const [tree, other] = trees(world, 10, 11, 10)
		const lighter = world.spawn('soldier', PLAYER, { x: 4, z: 4 })
		const started = heard(world, burnStarted)
		const down = heard(world, burnt)
		const actors = world.units.size
		expect(isBurning(tree)).toBe(false)
		expect(setAlight(world, tree, { by: lighter })).toBe(true)
		expect(setAlight(world, tree)).toBe(false)
		expect(isBurning(tree)).toBe(true)
		expect(burningThings(world)).toEqual([tree.id])
		run(world, 1.5)
		expect(tree.scenery).toBe(true)
		expect(world.units.size).toBe(actors)
		expect(burningOf(world, tree)).toMatchObject({ burning: true, how: 'burnt', by: lighter.id })
		expect(burningOf(world, tree)!.share).toBeGreaterThan(0.4)
		expect(burningOf(world, tree)!.left).toBeGreaterThan(1)
		run(world, 2)
		expect(tree.alive).toBe(false)
		// out once it has burnt down, though what it was is still on it
		expect(isBurning(tree)).toBe(false)
		expect(burningOf(world, tree)).toMatchObject({ burning: false, left: 0 })
		expect(other.alive).toBe(true)
		expect(burningThings(world)).toEqual([])
		expect(seen).toEqual([{ id: tree.id, reason: 'felled', how: 'burnt' }])
		expect(started).toEqual([{ entity: tree.id, cause: 'light', how: 'burnt', by: lighter.id }])
		expect(down).toEqual([{ entity: tree.id, how: 'burnt', by: lighter.id }])
		world.dispose()
	})

	it('leaves what it says: nothing, or a stump with its wood or without', async () => {
		for (const [leaves, wood, reason, left] of [
			['nothing', false, 'burnt', undefined],
			['stump', false, 'burnt', 5],
			['stump', true, 'burnt', 50]
		] as const) {
			const { game, seen } = deaths(burningGame({ seconds: 1, leaves, wood }))
			const world = await testWorld(game, { size: 32 })
			const [tree] = trees(world, 10, 10, 10)
			setAlight(world, tree)
			run(world, 1.5)
			expect(seen.map((death) => death.reason)).toEqual([reason])
			const stumps = [...world.entities.values()].filter((entity) => entity.def.id === 'stump')
			expect(stumps.map((each) => each.get(deposit)?.amount)).toEqual(left === undefined ? [] : [left])
			if (stumps.length) expect(stumps[0].pos).toEqual({ x: 10.5, z: 10.5 })
			world.dispose()
		}
	})

	it('burns where the game says: trees, a type that says so, what code decides; not what cannot', async () => {
		const world = await testWorld(burningGame(), { size: 32 })
		const [tree] = trees(world, 10, 10, 10)
		const soldier = world.spawn('soldier', PLAYER, { x: 4, z: 4 })
		const farm = world.spawn('supply', PLAYER, { x: 20.5, z: 20.5 })
		const mine = world.spawn('mine', NEUTRAL, { x: 26, z: 6 })
		expect([canBurn(world, tree), canBurn(world, soldier), canBurn(world, farm), canBurn(world, mine)]).toEqual([true, false, true, false])
		expect(setAlight(world, soldier)).toBe(false)
		expect(setAlight(world, farm)).toBe(true)
		run(world, 6.2)
		expect(farm.alive).toBe(false)
		world.dispose()
		// in code, over the type: the tree never, the mine does, for its own kind of burning
		const coded = await testWorld(
			burningGame({ burns: (_world, entity) => (entity.def.id === 'tree' ? false : entity.def.id === 'mine' ? { how: 'melted' } : undefined) }),
			{ size: 32 }
		)
		const [oak] = trees(coded, 10, 10, 10)
		const gold = coded.spawn('mine', NEUTRAL, { x: 26, z: 6 })
		expect(setAlight(coded, oak)).toBe(false)
		expect(setAlight(coded, gold)).toBe(true)
		expect(burningOf(coded, gold)?.how).toBe('melted')
		coded.dispose()
	})

	it('is put out, charred as far as it burnt, and goes on from there when lit again', async () => {
		const world = await testWorld(burningGame({ seconds: 4 }), { size: 32 })
		const [tree] = trees(world, 10, 10, 10)
		const out = heard(world, burnPutOut)
		setAlight(world, tree)
		run(world, 1)
		expect(putOut(world, tree)).toBe(true)
		expect(putOut(world, tree)).toBe(false)
		expect(out).toEqual([{ entity: tree.id }])
		const charred = burningOf(world, tree)!
		expect(charred).toMatchObject({ burning: false, left: 0 })
		expect(charred.share).toBeCloseTo(0.25, 1)
		run(world, 5)
		expect(tree.alive).toBe(true)
		expect(burningOf(world, tree)!.share).toBe(charred.share)
		setAlight(world, tree)
		expect(burningOf(world, tree)!.share).toBeCloseTo(charred.share, 2)
		run(world, 2.8)
		expect(tree.alive).toBe(true)
		run(world, 0.4)
		expect(tree.alive).toBe(false)
		world.dispose()
	})

	it('asks the game, which refuses it or changes the chance', async () => {
		const refuse = defineHook({ hook: burnStart, id: 'test.wet', run: (_world, event) => void (event.entity.pos.x < 15 && event.cancel()) })
		const world = await testWorld(burningGame({}, { hooks: [refuse] }), { size: 32 })
		const [wet, dry] = [...trees(world, 10, 10, 10), ...trees(world, 20, 20, 10)]
		expect(setAlight(world, wet)).toBe(false)
		expect(setAlight(world, dry)).toBe(true)
		world.dispose()
		const never = defineHook({ hook: burnStart, id: 'test.never', run: (_world, event) => void (event.chance = 0) })
		const damp = await testWorld(burningGame({}, { hooks: [never] }), { size: 32 })
		expect(setAlight(damp, trees(damp, 10, 10, 10)[0])).toBe(false)
		damp.dispose()
	})

	it('does not pass on unless the game says so; then lights what is within reach, likelier downwind', async () => {
		const still = await testWorld(burningGame({ seconds: 30 }), { size: 32 })
		const row = trees(still, 8, 14, 10)
		setAlight(still, row[3])
		run(still, 10)
		expect(row.filter(isBurning)).toEqual([row[3]])
		still.dispose()
		// a wood of trees two apart, lit in its middle, a wind blowing east: how many caught east and west of it
		const spreadIn = async (strength: number, seed: number) => {
			const world = await testWorld(burningGame({ seconds: 6, spread: { reach: 1.5, chance: 0.3 } }), { size: 64, seed })
			world.setEnvironment(wind(90, strength))
			const wood = trees(world, 2, 60, 30, 2)
			const middle = wood[15]
			setAlight(world, middle)
			run(world, 40)
			const caught = (entity: Entity) => !entity.alive || isBurning(entity)
			return { east: wood.filter((each) => each.pos.x > middle.pos.x && caught(each)).length, west: wood.filter((each) => each.pos.x < middle.pos.x && caught(each)).length }
		}
		let east = 0
		let west = 0
		let calmEast = 0
		let calmWest = 0
		for (const seed of [1, 2, 3, 4]) {
			const blown = await spreadIn(0.8, seed)
			east += blown.east
			west += blown.west
			const calm = await spreadIn(0, seed)
			calmEast += calm.east
			calmWest += calm.west
		}
		expect(calmEast + calmWest).toBeGreaterThan(0)
		expect(east).toBeGreaterThan(west * 2)
		expect(east).toBeGreaterThan(calmEast)
	})

	it('burns no more at once than the most', async () => {
		const world = await testWorld(burningGame({ seconds: 30, maxBurning: 3 }), { size: 32 })
		const row = trees(world, 4, 12, 10)
		expect(row.map((tree) => setAlight(world, tree))).toEqual([true, true, true, false, false, false, false, false, false])
		expect(burningThings(world)).toHaveLength(3)
		putOut(world, row[0])
		expect(setAlight(world, row[5])).toBe(true)
		world.dispose()
	})

	it('hurts who stands by, by whoever lit it, and nobody farther off', async () => {
		const world = await testWorld(burningGame({ seconds: 10, damage: 10, damageReach: 1 }), { size: 32 })
		const [tree] = trees(world, 10, 10, 10)
		const lighter = world.spawn('soldier', ENEMY, { x: 2, z: 2 })
		const near = world.spawn('soldier', PLAYER, { x: 11.9, z: 10.5 })
		const far = world.spawn('soldier', PLAYER, { x: 16, z: 10.5 })
		for (const unit of [near, far, lighter]) world.issue({ type: 'stop', player: unit.owner, entities: [unit.id] })
		const hits: { target: number; source?: number }[] = []
		world.events.on(damaged, ({ target, source }) => void hits.push({ target: target.id, source: source?.id }))
		const before = { near: near.health, far: far.health }
		setAlight(world, tree, { by: lighter })
		run(world, 2)
		// four turns of 5 (10 a second, twice a second), less what the soldier withstands
		expect(near.health).toBeLessThan(before.near - 5)
		expect(near.health).toBeGreaterThanOrEqual(before.near - 20)
		expect(far.health).toBe(before.far)
		expect(hits.length).toBeGreaterThan(0)
		expect(hits.every((hit) => hit.target === near.id && hit.source === lighter.id)).toBe(true)
		world.dispose()
	})

	it('is set alight and put out by an ability where it lands, by the caster, of its own kind', async () => {
		const { game, seen } = deaths(burningGame({ seconds: 20 }))
		const world = await testWorld(game, { size: 48 })
		const row = trees(world, 18, 24, 20)
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability: 'torch', point: { x: 20.5, z: 20.5 } })
		run(world, 1, () => burningThings(world).length > 0)
		expect(row.filter(isBurning).map((tree) => tree.pos.x)).toEqual([19.5, 20.5, 21.5])
		expect(burningOf(world, row[2])?.by).toBe(caster.id)
		world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability: 'bucket', point: { x: 20.5, z: 20.5 } })
		run(world, 1, () => burningThings(world).length === 0)
		expect(row.filter(isBurning)).toEqual([])
		world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability: 'wither', point: { x: 24.5, z: 20.5 } })
		run(world, 3.5, () => !row[6].alive)
		expect(seen).toEqual([{ id: row[6].id, reason: 'felled', how: 'withered' }])
		world.dispose()
	})

	it('is told to everyone who sees it, as the kind and the ticks it burns from and to', async () => {
		const world = await testWorld(burningGame({ seconds: 2 }), { size: 32 })
		world.spawn('soldier', PLAYER, { x: 8, z: 10 })
		const [tree] = trees(world, 10, 10, 10)
		world.step()
		setAlight(world, tree, { how: 'withered' })
		const tick = world.tick
		world.step()
		const shown = new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === tree.id)!
		expect(snapshotOf(shown, onFire)).toEqual({ how: 'withered', since: tick, ends: tick + 60 })
		putOut(world, tree)
		world.step()
		const charred = new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === tree.id)!
		expect(snapshotOf(charred, onFire)).toEqual({ how: 'withered', since: tick, ends: tick + 60, out: tick + 1 })
		world.dispose()
	})

	it('is said wrong where there is no pack', async () => {
		const plain = await testWorld(fixtureGame(), { size: 16 })
		const tree = plain.spawn('tree', NEUTRAL, { x: 5.5, z: 5.5 })
		expect(() => setAlight(plain, tree)).toThrow(/no burning pack/)
		expect(() => burningThings(plain)).toThrow(/no burning pack/)
		expect(canBurn(plain, tree)).toBe(false)
		expect(isBurning(tree)).toBe(false)
		plain.dispose()
	})

	it('costs nothing a tick in a forest where nothing burns: no system work, nothing woken', async () => {
		const world = await testWorld(burningGame(), { size: 64 })
		for (let z = 2; z < 62; z += 2) trees(world, 2, 61, z, 2)
		const actors = world.units.size
		run(world, 2)
		expect(burningThings(world)).toEqual([])
		expect(world.units.size).toBe(actors)
		world.dispose()
	})
})

describe('burning, kept', () => {
	it('comes out the same twice and from a save taken mid-fire, the wind blowing it on and units hurt by it', async () => {
		const game = burningGame({ seconds: 5, spread: { chance: 0.4, reach: 1.5 }, damage: 8, leaves: 'stump', wood: true })
		const report = await checkDeterminism(
			async () => {
				const world = await testWorld(game, { size: 48, seed: 5 })
				world.setEnvironment(wind(120, 0.7))
				for (let z = 6; z < 42; z += 2) trees(world, 6, 41, z, 2)
				const lighter = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
				for (let i = 0; i < 6; i++) world.spawn('soldier', ENEMY, { x: 10 + i * 4, z: 45 })
				const first = [...world.entities.values()].filter((entity) => entity.def.id === 'tree')
				setAlight(world, first[40], { by: lighter })
				setAlight(world, first[200])
				return world
			},
			{ ticks: 600, from: 150, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})

describe('burning beside grass', () => {
	const grass: CellLayerDef = defineCellLayer({
		id: 'grass',
		name: 'Grass',
		values: [
			{ value: 1, name: 'Dry grass', foliage: { flammable: 1, burns: 4 } },
			{ value: 2, name: 'Dry brush', foliage: { flammable: 1, burns: 6, fuel: 3 } }
		]
	})
	const STATE = foliageStateLayer('grass')
	/** The burning game with grass and the foliage pack, as each says: the grass's own spread off unless `fire` says */
	const both = (fire: FoliageFire, options: BurningOptions, more: Partial<Rules> = {}) =>
		burningGame(options, { ...more, cellLayers: [grass], packs: [foliagePack({ layer: 'grass', fire: { spread: false, ...fire } })] })
	/** A world of `size` cells a side with grass of `style` all over, painted before it is made (as a map's is) */
	async function meadow(game: Rules, size = 32, seed = 1, style = 1): Promise<World> {
		const terrain = flatTerrain(size)
		const painter = await testWorld(game, { terrain })
		setFoliage(painter, 'grass', { kind: 'rect', x: size / 2, z: size / 2, width: size, depth: size }, style)
		painter.dispose()
		return testWorld(game, { terrain, seed })
	}
	const cell = (x: number, z: number, size = 32) => z * size + x
	/** Every cell whose state is burning is in the fire's list, once; every thing that burns is in the pack's */
	function consistent(world: World): void {
		const states = world.terrain.cells[STATE] ?? []
		const cells = burningCells(world, 'grass')
		const listed = new Set(cells)
		expect(listed.size).toBe(cells.length)
		for (let at = 0; at < states.length; at++)
			if (states[at] === FOLIAGE_STATE.burning) expect(listed.has(at), `cell ${at} burns outside the list`).toBe(true)
		const things = new Set(burningThings(world))
		for (const entity of world.entities.values())
			if (isBurning(entity)) expect(things.has(entity.id), `${entity.id} burns outside the list`).toBe(true)
	}

	it('passes between grass and trees as fire does: over seconds, never within the call or the tick that lit one', async () => {
		const world = await meadow(both({ lights: true }, { seconds: 60, lightsFoliage: true }), 64, 3, 2)
		const row = trees(world, 2, 58, 10, 2)
		const caught: { entity: number; cause: string; tick: number }[] = []
		world.events.on(burnStarted, ({ entity, cause }) => void caught.push({ entity, cause, tick: world.tick }))
		const ignited: { cause: string; tick: number }[] = []
		world.events.on(foliageIgnited, ({ cause, cells }) => void ignited.push(...cells.map(() => ({ cause, tick: world.tick }))))
		// the call lights the tree alone: no grass, no other tree
		expect(setAlight(world, row[0])).toBe(true)
		expect(burningThings(world)).toEqual([row[0].id])
		expect(burningCells(world, 'grass')).toEqual([])
		world.step()
		expect(burningThings(world)).toEqual([row[0].id])
		// the fire goes along the row, tree to grass to tree, a hop at a time
		const took = run(world, 120, () => isBurning(row[10]) || !row[10].alive)
		expect(took).toBeGreaterThan(8)
		expect(took).toBeLessThan(120)
		const trees10 = caught.filter((each) => row.slice(0, 11).some((tree) => tree.id === each.entity))
		expect(trees10.map((each) => each.entity)).toEqual(row.slice(0, 11).map((tree) => tree.id))
		expect(trees10.slice(1).every((each) => each.cause === 'foliage')).toBe(true)
		// each hop takes its time: no two trees of the row caught in the same tick, nor a tree in the tick its grass did
		for (let i = 1; i < trees10.length; i++) expect(trees10[i].tick).toBeGreaterThan(trees10[i - 1].tick)
		expect(ignited.length).toBeGreaterThan(10)
		expect(ignited.every((each) => each.cause === 'burning')).toBe(true)
		expect((trees10[10].tick - trees10[0].tick) * world.dt).toBeGreaterThan(8)
		consistent(world)
		world.dispose()
	})

	it('burns a grove in a meadow with no call deeper than another, its own spread off and on, each pack held to its most', async () => {
		for (const spread of [false, true]) {
			const size = 128
			const game = both(
				{ lights: true, spread, maxBurning: 1500 },
				{ seconds: 8, lightsFoliage: true, maxBurning: 600, ...(spread ? { spread: { chance: 0.2 } } : {}) }
			)
			const world = await meadow(game, size, 5)
			world.setEnvironment(wind(45, 0.5))
			for (let z = 1; z < size - 1; z += 2) trees(world, 1, size - 2, z, 2)
			const grove = [...world.entities.values()].filter((entity) => entity.def.id === 'tree')
			expect(grove.length).toBeGreaterThan(3900)
			// how deep each ask of the game is: the same however far the fire has gone
			const limit = Error.stackTraceLimit
			Error.stackTraceLimit = Infinity
			const depths = { least: Infinity, most: 0, asks: 0 }
			// (one ask in 16 measured: a stack read is dear)
			const deep = () => {
				if (depths.asks++ % 16) return
				const depth = new Error().stack!.split('\n').length
				depths.least = Math.min(depths.least, depth)
				depths.most = Math.max(depths.most, depth)
			}
			world.hooks.add(defineHook({ hook: burnStart, id: 'test.deep', run: deep }))
			world.hooks.add(defineHook({ hook: foliageIgnite, id: 'test.deepGrass', run: deep }))
			let cells = 0
			world.events.on(foliageIgnited, (each) => void (cells += each.cells.length))
			let most = { things: 0, cells: 0 }
			try {
				expect(setAlight(world, grove[grove.length >> 1])).toBe(true)
				expect(burningCells(world, 'grass')).toEqual([])
				run(world, 100, () => {
					most = { things: Math.max(most.things, burningThings(world).length), cells: Math.max(most.cells, burningCells(world, 'grass').length) }
					return burningThings(world).length === 0 && burningCells(world, 'grass').length === 0
				})
			} finally {
				Error.stackTraceLimit = limit
			}
			const burnt = grove.filter((tree) => !tree.alive).length
			expect(burnt).toBeGreaterThan(1000)
			expect(cells).toBeGreaterThan(3000)
			expect(depths.asks).toBeGreaterThan(1000)
			// the call's own asks a few frames shallower than the tick's, and none deeper as the fire goes on
			expect(depths.most - depths.least).toBeLessThan(12)
			expect(most.things).toBeLessThanOrEqual(600)
			expect(most.cells).toBeLessThanOrEqual(1500)
			consistent(world)
			world.dispose()
		}
	}, 120_000)

	it('asks the game once a try, through the link with its own cause, and holds what a handler says', async () => {
		const asked: string[] = []
		const askedGrass: string[] = []
		let world!: World
		const things = defineHook({
			hook: burnStart,
			id: 'test.asks',
			run: (_world, event) => void asked.push(`${world.tick}:${event.entity.id}:${event.cause}:${event.from?.id ?? `${event.layer}.${event.cell}`}`)
		})
		const cells = defineHook({
			hook: foliageIgnite,
			id: 'test.asksGrass',
			run: (_world, event) => {
				askedGrass.push(`${world.tick}:${event.cell}:${event.cause}:${event.thing?.id ?? event.from}`)
				if (event.cause === 'burning') expect(event.thing).toBeDefined()
			}
		})
		const game = both({ lights: true, spread: true }, { seconds: 20, lightsFoliage: true, spread: { chance: 0.3 } }, { hooks: [things, cells] })
		world = await meadow(game, 32, 2)
		trees(world, 8, 24, 16, 2)
		trees(world, 8, 24, 20, 3)
		const caught: { entity: number; cause: string }[] = []
		world.events.on(burnStarted, (each) => void caught.push(each))
		setAlight(world, world.entities.get(burningGrove(world)[0])!)
		run(world, 20)
		expect(new Set(asked).size).toBe(asked.length)
		expect(new Set(askedGrass).size).toBe(askedGrass.length)
		expect(asked.some((each) => each.includes(':foliage:grass.'))).toBe(true)
		expect(askedGrass.some((each) => each.includes(':burning:'))).toBe(true)
		expect(caught.some((each) => each.cause === 'foliage')).toBe(true)
		world.dispose()
		// a handler that refuses what comes through the link: the trees stay as they are, the grass burns on
		const refuse = defineHook({ hook: burnStart, id: 'test.noGrass', run: (_world, event) => void (event.cause === 'foliage' && event.cancel()) })
		const refused = await meadow(both({ lights: true, spread: true }, { seconds: 20 }, { hooks: [refuse] }), 32, 2)
		const row = trees(refused, 8, 24, 16, 2)
		ignite(refused, 'grass', [cell(4, 16)])
		run(refused, 20)
		expect(row.some((tree) => isBurning(tree) || !tree.alive)).toBe(false)
		expect(refused.terrain.cells[STATE].filter((value) => value === FOLIAGE_STATE.burnt).length).toBeGreaterThan(100)
		refused.dispose()
	})

	it('asks the game once for each try of a spread, not again as it catches', async () => {
		const asks: { entity: number; tick: number }[] = []
		let world!: World
		const count = defineHook({
			hook: burnStart,
			id: 'test.count',
			run: (_world, event) => {
				if (event.cause !== 'spread') return
				asks.push({ entity: event.entity.id, tick: world.tick })
				event.chance *= 0.5
			}
		})
		world = await testWorld(burningGame({ seconds: 30, spread: { chance: 1, reach: 1.5 } }, { hooks: [count] }), { size: 32, seed: 2 })
		const [first, second] = trees(world, 10, 11, 10)
		const caught: string[] = []
		world.events.on(burnStarted, ({ entity, cause }) => void caught.push(`${entity}:${cause}`))
		setAlight(world, first)
		run(world, 30, () => isBurning(second))
		expect(isBurning(second)).toBe(true)
		expect(caught).toEqual([`${first.id}:light`, `${second.id}:spread`])
		// one ask a try: never two for the same tree in a tick (the try's, then again as it caught)
		const ofSecond = asks.filter((each) => each.entity === second.id).map((each) => each.tick)
		expect(ofSecond.length).toBeGreaterThan(0)
		expect(new Set(ofSecond).size).toBe(ofSecond.length)
		world.dispose()
	})

	it('comes out the same twice and from a save taken mid-fire, both ways linked', async () => {
		const game = both({ lights: true, spread: true, damage: 4 }, { seconds: 6, lightsFoliage: true, spread: { chance: 0.2 }, damage: 6 })
		const report = await checkDeterminism(
			async () => {
				const world = await meadow(game, 48, 9)
				world.setEnvironment(wind(200, 0.6))
				for (let z = 6; z < 42; z += 3) trees(world, 6, 41, z, 3)
				const lighter = world.spawn('soldier', PLAYER, { x: 2, z: 2 })
				for (let i = 0; i < 6; i++) world.spawn('soldier', ENEMY, { x: 10 + i * 4, z: 45 })
				const first = [...world.entities.values()].filter((entity) => entity.def.id === 'tree')
				setAlight(world, first[30], { by: lighter })
				ignite(world, 'grass', [cell(40, 40, 48)])
				return world
			},
			{ ticks: 600, from: 150, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})

	it('each way alone: grass lights the tree beside it in time where the foliage pack says so, a tree the grass round it where this one does', async () => {
		const ring = [cell(15, 15), cell(16, 15), cell(17, 15), cell(15, 16), cell(17, 16), cell(15, 17), cell(16, 17), cell(17, 17)]
		const lit = await meadow(both({ lights: true }, { seconds: 20 }))
		const [tree] = trees(lit, 16, 16, 16)
		ignite(lit, 'grass', ring)
		lit.step()
		expect(isBurning(tree)).toBe(false)
		const took = run(lit, 4, () => isBurning(tree))
		expect(isBurning(tree)).toBe(true)
		expect(took).toBeGreaterThan(1 / 30)
		expect(burningOf(lit, tree)).toMatchObject({ burning: true })
		lit.dispose()
		// without the foliage pack's word, never
		const unlit = await meadow(both({}, { seconds: 20, lightsFoliage: false }))
		const [other] = trees(unlit, 16, 16, 16)
		ignite(unlit, 'grass', ring)
		run(unlit, 4)
		expect(isBurning(other)).toBe(false)
		unlit.dispose()
		// the other way: a tree lights cells round it over its first seconds (under it nothing grows that burns), and
		// nothing farther, the grass's own spread off
		const lights = await meadow(both({}, { seconds: 20, lightsFoliage: true }))
		const [burner] = trees(lights, 16, 16, 16)
		setAlight(lights, burner)
		expect(burningCells(lights, 'grass')).toEqual([])
		run(lights, 6)
		const states = lights.terrain
		const caught = ring.filter((each) => states.cells[STATE][each] === FOLIAGE_STATE.burning || states.cells[STATE][each] === FOLIAGE_STATE.burnt)
		expect(caught.length).toBeGreaterThan(2)
		expect(states.cells[STATE][cell(16, 16)]).not.toBe(FOLIAGE_STATE.burning)
		expect(states.cells[STATE][cell(19, 16)]).toBe(FOLIAGE_STATE.whole)
		consistent(lights)
		lights.dispose()
	})

	it('works with one pack alone, its link doing nothing', async () => {
		const world = await testWorld(burningGame({ seconds: 1, lightsFoliage: true }), { size: 16 })
		const [tree] = trees(world, 5, 5, 5)
		expect(setAlight(world, tree)).toBe(true)
		run(world, 1.2)
		expect(tree.alive).toBe(false)
		expect(isBurning(tree)).toBe(false)
		world.dispose()
		// grass that lights trees, in a game where nothing else burns: it burns as grass does
		const fixture = fixtureGame()
		const alone: Rules = { ...fixture, cellLayers: [grass], packs: [...fixture.packs!, foliagePack({ layer: 'grass', fire: { lights: true } })] }
		const field = await meadow(alone)
		const [standing] = trees(field, 16, 16, 16)
		ignite(field, 'grass', [cell(17, 16)])
		run(field, 6)
		expect(standing.alive).toBe(true)
		expect(field.terrain.cells[STATE].filter((value) => value === FOLIAGE_STATE.burning || value === FOLIAGE_STATE.burnt).length).toBeGreaterThan(20)
		field.dispose()
	})

	it('leaves nothing burning outside the lists when a handler throws mid-tick', async () => {
		let asks = 0
		const throws = defineHook({
			hook: foliageIgnite,
			id: 'test.throws',
			run: (_world, event) => {
				if (event.cause === 'burning' && ++asks === 3) throw new Error('a handler that throws')
			}
		})
		const world = await meadow(both({ lights: true, spread: true }, { seconds: 20, lightsFoliage: true, spread: true }, { hooks: [throws] }), 32, 4)
		trees(world, 6, 26, 16, 2)
		setAlight(world, burningGroveFirst(world))
		expect(() => run(world, 10)).toThrow(/a handler that throws/)
		consistent(world)
		run(world, 10)
		consistent(world)
		world.dispose()
	})
})

/** The trees of a world, in order of their ids */
function burningGrove(world: World): number[] {
	return [...world.entities.values()].filter((entity) => entity.def.id === 'tree').map((entity) => entity.id)
}

/** The first tree of a world */
function burningGroveFirst(world: World): Entity {
	return world.entities.get(burningGrove(world)[0])!
}

describe('the burn effect, as its fields of whom say', () => {
	it('lights the enemy’s alone where it says enemies, and what burns of every owner where it says nothing', async () => {
		const game = burningGame(
			{ seconds: 20 },
			{
				abilities: [
					...(fixtureGame().abilities ?? []),
					...abilities,
					{ id: 'scorch', name: 'Scorch', target: 'point', range: 30, effects: [{ type: 'burn', act: 'light', radius: 5, affects: 'enemies' }] },
					{ id: 'clear', name: 'Clear', target: 'point', range: 30, effects: [{ type: 'burn', act: 'light', radius: 5, kinds: ['resource'] }] }
				]
			}
		)
		const withCasts: Rules = {
			...game,
			units: game.units.map((unit) => (unit.id === 'soldier' ? { ...unit, abilities: [...(unit.abilities ?? []), 'scorch', 'clear'] } : unit))
		}
		for (const [ability, expected] of [
			['scorch', ['enemy']],
			['clear', ['tree']],
			['torch5', ['own', 'enemy', 'tree']]
		] as const) {
			const rules: Rules =
				ability === 'torch5'
					? {
							...withCasts,
							abilities: [
								...withCasts.abilities!,
								{ id: 'torch5', name: 'Torch', target: 'point', range: 30, effects: [{ type: 'burn', act: 'light', radius: 5 }] }
							],
							units: withCasts.units.map((unit) => (unit.id === 'soldier' ? { ...unit, abilities: [...(unit.abilities ?? []), 'torch5'] } : unit))
						}
					: withCasts
			const world = await testWorld(rules, { size: 48 })
			const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
			const own = world.spawn('supply', PLAYER, { x: 20, z: 20 })
			const enemy = world.spawn('supply', ENEMY, { x: 24, z: 20 })
			const [tree] = trees(world, 22, 22, 23)
			world.step()
			world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability, point: { x: 22, z: 21 } })
			run(world, 2, () => burningThings(world).length > 0)
			const named = { own, enemy, tree }
			expect(
				Object.entries(named)
					.filter(([, entity]) => isBurning(entity))
					.map(([name]) => name)
					.sort(),
				ability
			).toEqual([...expected].sort())
			world.dispose()
		}
	})
})
