/**
 * Components as the engine's own parts are made of (master plan FD1): what a player's snapshot carries of one
 * (`snapshot`), how the delta tells a change (`same`), the index by owner (`index: 'owner'`), a field of the map's
 * (`field`), and the shop as the first of the engine's parts to be one (`shopStock`), saves from before included
 */
import { describe, expect, it } from 'vitest'
import {
	buy,
	createMap,
	createWorldFromMap,
	defineComponent,
	diffFrames,
	type Frame,
	type Rules,
	type ItemDef,
	LocalSession,
	shopStock,
	snapshotOf,
	type UnitTypeDef,
	heroesPack
} from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	inventory: 2
}
const market: UnitTypeDef = {
	id: 'market',
	name: 'Market',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 800 },
	sight: 6,
	sells: ['potion', 'map']
}
const potion: ItemDef = { id: 'potion', name: 'Potion', cost: { gold: 10 }, stock: { max: 2, restock: 10 } }
const map: ItemDef = { id: 'map', name: 'Map', cost: { gold: 5 } }

/** How a knight feels: its side is told the whole of it, everyone else only that it has a mood */
let compared = 0
const mood = defineComponent<{ level: number; since: number }, { level?: number; has: true }>({
	id: 'components-test.mood',
	replicate: 'everyone',
	index: 'owner',
	snapshot: (value, _entity, view) => (view.ally ? { level: value.level, has: true } : { has: true }),
	same: (a, b) => {
		compared++
		return a.level === b.level
	},
	field: { name: 'Mood', kind: 'number', for: ['knight'], default: 3 }
})
const unfiled = defineComponent<number>({ id: 'components-test.unfiled' })

const game: Rules = {
	id: 'components-test',
	name: 'Components',
	units: [knight, market],
	items: [potion, map],
	resources: [{ id: 'gold', name: 'Gold', start: 100 }],
	components: [mood, unfiled],
	packs: [heroesPack()],
	victory: null
}

const frameOf = (session: LocalSession): Frame => ({
	snapshot: session.snapshot(),
	fog: { revealed: true, visible: [], explored: [] },
	camps: [],
	team: 1
})

describe('a component', () => {
	it('is sent as its snapshot says, to each player as they stand to the entity', async () => {
		const world = await testWorld(game)
		const mine = world.spawn('knight', 1, { x: 10, z: 10 })
		world.spawn('knight', 2, { x: 14, z: 10 })
		mine.set(mood, { level: 7, since: 0 })
		world.step()
		const own = new LocalSession(world, 1).snapshot().entities.find((e) => e.id === mine.id)!
		const theirs = new LocalSession(world, 2).snapshot().entities.find((e) => e.id === mine.id)!
		expect(snapshotOf(own, mood)).toEqual({ level: 7, has: true })
		expect(snapshotOf(theirs, mood)).toEqual({ has: true })
		world.dispose()
	})

	it('tells the delta whether it changed, its own way', async () => {
		const world = await testWorld(game)
		const mine = world.spawn('knight', 1, { x: 10, z: 10 })
		mine.set(mood, { level: 7, since: 0 })
		world.step()
		const session = new LocalSession(world, 1)
		const base = frameOf(session)
		// `since` moves, which the snapshot does not carry; `level` stays: nothing to send. The session hands the delta
		// the very state of before (what its snapshot made says the same), so there is nothing for the component to compare
		mine.get(mood)!.since = 5
		world.step()
		compared = 0
		expect(diffFrames(base, frameOf(session), world.registry).changed).toEqual([])
		expect(compared).toBe(0)
		mine.get(mood)!.level = 8
		world.step()
		const changed = diffFrames(base, frameOf(session), world.registry).changed
		expect(compared).toBeGreaterThan(0)
		expect(changed).toHaveLength(1)
		expect(changed[0][0]).toBe(mine.id)
		world.dispose()
	})

	it('is filed by owner when it asks, and follows the entity to a new owner', async () => {
		const world = await testWorld(game)
		const mine = world.spawn('knight', 1, { x: 10, z: 10 })
		const theirs = world.spawn('knight', 2, { x: 20, z: 10 })
		mine.set(mood, { level: 1, since: 0 })
		theirs.set(mood, { level: 1, since: 0 })
		expect([...world.index.with(mood)]).toEqual([mine, theirs])
		expect([...world.index.with(mood, 1)]).toEqual([mine])
		expect([...world.index.with(mood, 2)]).toEqual([theirs])
		world.setOwner(mine, 2)
		expect([...world.index.with(mood, 1)]).toEqual([])
		// in the order of the ids, as a save files them, not last for coming last
		expect([...world.index.with(mood, 2)]).toEqual([mine, theirs])
		mine.remove(mood)
		expect([...world.index.with(mood, 2)]).toEqual([theirs])
		expect(() => world.index.with(unfiled, 1)).toThrow(/index: 'owner'/)
		world.index.check(world.entities.values())
		world.dispose()
	})

	it('starts as the map says through its field, or as the field defaults', async () => {
		const file = createMap({ width: 32, depth: 32 })
		file.objects.push(
			{ id: 1, type: 'knight', owner: 1, x: 8, z: 8, facing: 0, scale: 1, data: { [mood.id]: 5 } },
			{ id: 2, type: 'knight', owner: 1, x: 12, z: 8, facing: 0, scale: 1 }
		)
		const world = await createWorldFromMap({ map: file, rules: game, seed: 1 })
		const [told, plain] = [...world.index.ownedBy(1)]
		expect(told.get(mood)).toBe(5)
		expect(plain.get(mood)).toBe(3)
		world.dispose()
	})
})

describe('the shop as a component', () => {
	it('sells from its stock, which the index files and everyone who sees it is told', async () => {
		const world = await testWorld(game)
		const shop = world.spawn('market', 1, { x: 10, z: 10 })
		const hero = world.spawn('knight', 1, { x: 12, z: 10 })
		expect([...world.index.with(shopStock)]).toEqual([shop])
		expect(shop.get(shopStock)).toEqual([
			{ item: 'potion', count: 2, restock: 10 },
			{ item: 'map', count: 1, restock: 60 }
		])
		expect(buy(world, shop, 'potion', 1, hero)).toBe(true)
		world.step()
		const seen = new LocalSession(world, 2, { observer: true }).snapshot().entities.find((e) => e.id === shop.id)!
		expect(snapshotOf(seen, shopStock)).toEqual([
			{ item: 'potion', count: 1, restock: expect.any(Number) },
			{ item: 'map', restock: 0 }
		])
		world.dispose()
	})
})
