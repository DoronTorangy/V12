/**
 * How the fog keeps what was seen (master plan OH5, `RuleSettings.fog`): remembered by default (a building seen once is
 * shown as it was), nothing kept (out of sight is forgotten); and the whole map explored from the start (melee's
 * maps, `FogSettings.startExplored`, `MapDef.explored` over it): the ground dim, what is no player's known from the first
 * moment, units and players' buildings only once seen
 */
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createWorldFromMap,
	type FogSettings,
	type Rules,
	loadWorld,
	LocalSession,
	MAP_NEUTRAL,
	saveWorld,
	type UnitTypeDef
} from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 6 }
const tower: UnitTypeDef = { id: 'tower', name: 'Tower', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 500 }, sight: 2 }

const tree: UnitTypeDef = { id: 'tree', name: 'Tree', kind: 'resource', radius: 0.5, footprint: { w: 1, d: 1 }, stats: { health: 50 }, sight: 0 }
const shop: UnitTypeDef = { id: 'shop', name: 'Shop', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 500 }, sight: 0 }

const gameOf = (fog?: Partial<FogSettings>): Rules => ({
	id: 'fog',
	name: 'Fog',
	units: [scout, tower, tree, shop],
	...(fog && { settings: { fog } })
})

/** Two players far apart; far from player 1, a tree and a shop of no one's, an enemy tower and an enemy scout */
async function worldOf(fog?: Partial<FogSettings>, explored?: boolean) {
	const game = gameOf(fog)
	const map = createMap({ name: 'Fog', width: 48, depth: 48, players: 2, game: 'fog' })
	map.players[0].team = 1
	map.players[1].team = 2
	if (explored !== undefined) map.explored = explored
	const object = (id: number, type: string, owner: number, x: number, z: number) => ({ id, type, owner, x, z, facing: 0, scale: 1 })
	map.objects.push(object(1, 'tree', MAP_NEUTRAL, 40.5, 40.5), object(2, 'shop', MAP_NEUTRAL, 36, 40), object(3, 'tower', 2, 40, 34))
	return createWorldFromMap({ map, rules: game, seed: 1 })
}

/** What player 1's screen is told, in the first snapshot, of the far tree, shop and tower, and of an enemy scout by them */
async function firstLook(fog?: Partial<FogSettings>, explored?: boolean) {
	const world = await worldOf(fog, explored)
	world.spawn('scout', 1, { x: 6, z: 6 })
	const enemy = world.spawn('scout', 2, { x: 38, z: 38 })
	run(world, 0.2)
	const entities = new LocalSession(world, 1).snapshot().entities
	const of = (type: string) => entities.find((entity) => entity.type === type && entity.owner !== 1)
	return { world, tree: of('tree'), shop: of('shop'), tower: of('tower'), enemy: entities.find((entity) => entity.id === enemy.id) }
}

/** A scout of player 1 sees an enemy tower, walks away, and what player 1's screen is told of the tower then */
async function towerAfterLeaving(fog?: Partial<FogSettings>) {
	const world = await worldOf(fog)
	const scout = world.spawn('scout', 1, { x: 10, z: 10 })
	const tower = world.spawn('tower', 2, { x: 14, z: 10 })
	const session = new LocalSession(world, 1)
	run(world, 0.5)
	const seen = session.snapshot().entities.some((entity) => entity.id === tower.id)
	order(world, [scout], { type: 'move', point: { x: 40, z: 40 } })
	run(world, 12, () => scout.pos.x > 39)
	run(world, 0.5)
	const after = session.snapshot().entities.find((entity) => entity.id === tower.id)
	const explored = world.fog.isExplored(1, 14, 10)
	world.dispose()
	return { seen, after, explored }
}

describe('the fog’s rules', () => {
	it('remember a building seen once, as it was, by default', async () => {
		const { seen, after, explored } = await towerAfterLeaving()
		expect(seen).toBe(true)
		expect(after?.visible).toBe(false)
		expect(explored).toBe(true)
	})

	it('forget it once out of sight where nothing is kept, the ground still explored for building', async () => {
		const { seen, after, explored } = await towerAfterLeaving({ explored: 'nothing' })
		expect(seen).toBe(true)
		expect(after).toBeUndefined()
		expect(explored).toBe(true)
	})

	it('know nothing far off at first, by default: no tree, no shop, the ground black', async () => {
		const { world, tree, shop, tower } = await firstLook()
		expect([tree, shop, tower]).toEqual([undefined, undefined, undefined])
		expect(world.fog.isExplored(1, 40, 40)).toBe(false)
		world.dispose()
	})

	it('have the whole map explored from the start where the game says: what is no one’s known, units and players’ buildings not', async () => {
		const { world, tree, shop, tower, enemy } = await firstLook({ startExplored: true })
		expect(world.fog.isExplored(1, 40, 40)).toBe(true)
		expect(world.fog.isVisible(1, 40, 40)).toBe(false)
		// out of sight, as they stood
		expect(tree?.visible).toBe(false)
		expect(shop?.visible).toBe(false)
		expect(tower).toBeUndefined()
		expect(enemy).toBeUndefined()
		// a team made later starts explored too
		world.fog.addTeam(7)
		expect(world.fog.isExplored(7, 1, 1)).toBe(true)
		world.dispose()
	})

	it('have what is no one’s known to the screen though its ground is not, where the game says so (`startKnown`)', async () => {
		const { world, tree, shop, tower, enemy } = await firstLook({ startKnown: true })
		expect(world.fog.isExplored(1, 40, 40)).toBe(false)
		expect([tree?.visible, shop?.visible]).toEqual([false, false])
		expect([tower, enemy]).toEqual([undefined, undefined])
		// a map shown for a moment (a film) and hidden again: they stay known, a player's building does not
		const session = new LocalSession(world, 1)
		const types = () =>
			session
				.snapshot()
				.entities.filter((entity) => entity.owner !== 1)
				.map((entity) => entity.type)
		world.fog.setRevealed(1, true)
		run(world, 0.2)
		expect(types()).toContain('tower')
		world.fog.setRevealed(1, false)
		run(world, 0.2)
		const after = types()
		expect(after).toEqual(expect.arrayContaining(['tree', 'shop']))
		expect(after).not.toContain('tower')
		world.dispose()
	})

	it('take the map’s word over the game’s, either way', async () => {
		const no = await firstLook({ startExplored: true }, false)
		expect(no.tree).toBeUndefined()
		expect(no.world.fog.isExplored(1, 40, 40)).toBe(false)
		no.world.dispose()
		const yes = await firstLook(undefined, true)
		expect(yes.tree?.visible).toBe(false)
		expect(yes.world.fog.isExplored(1, 40, 40)).toBe(true)
		yes.world.dispose()
	})

	it('keep the map explored in a save, and what was known of it', async () => {
		const { world } = await firstLook({ startExplored: true })
		const loaded = await loadWorld(saveWorld(world), { rules: gameOf({ startExplored: true }) })
		expect(loaded.fog.exploredFromStart).toBe(true)
		const entities = new LocalSession(loaded, 1).snapshot().entities
		expect(entities.some((entity) => entity.type === 'shop')).toBe(true)
		world.dispose()
		loaded.dispose()
	})
})
