/**
 * Items: bought at a shop by a hero standing there, run out and come back, carried while there is room, changing what
 * their carrier can do, used up, dropped, picked up and handed over, kept through a hero's fall, left by creeps, and
 * shown in the snapshot to whom they may be
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type Entity,
	type Rules,
	type ItemDef,
	LocalSession,
	createItem,
	dist,
	giveItem,
	inventorySlots,
	shopStock,
	slotsOf,
	snapshotOf,
	statsOf,
	moving
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The fixture's sword and potion (three in stock, a new one every minute), and more of each kind */
const fixture = fixtureGame()
const items: ItemDef[] = [
	...fixture.items!.map((item) => (item.id === 'potion' ? { ...item, stock: { max: 3, restock: 60 } } : item)),
	{ id: 'scroll', name: 'Scroll', tier: 'consumable', cost: { gold: 100 }, charges: 1, ability: 'drink', stock: { max: 1, restock: 120 } },
	{ id: 'manaPotion', name: 'Mana Potion', tier: 'consumable', cost: { gold: 50 }, charges: 1, ability: 'drink' },
	{ id: 'shield', name: 'Shield', tier: 'basic', cost: { gold: 100 }, bonus: { stats: { armor: 15 } } },
	{ id: 'boots', name: 'Boots', tier: 'basic', cost: { gold: 100 }, bonus: { stats: { moveSpeed: 0.5 } } },
	{ id: 'crystal', name: 'Crystal', tier: 'basic', cost: { gold: 100 }, bonus: { stats: { health: 150 } } }
]
const game: Rules = {
	...fixture,
	items,
	units: [
		...fixture.units,
		{
			id: 'shop',
			name: 'Shop',
			kind: 'building',
			radius: 1.5,
			footprint: { w: 3, d: 3 },
			stats: { health: 1000 },
			sight: 9,
			sells: items.map((item) => item.id)
		},
		// leaves things behind, each half the time
		{
			...fixture.units.find((def) => def.id === 'creep')!,
			id: 'brute',
			drops: [
				{ item: 'sword', chance: 0.5 },
				{ item: 'shield', chance: 0.5 },
				{ item: 'manaPotion', chance: 0.5 }
			]
		}
	]
}
const HERO_SPEED = fixture.units.find((def) => def.id === 'hero')!.stats.moveSpeed!

const setup = async () => {
	const world = await testWorld(game)
	const shop = world.spawn('shop', PLAYER, { x: 24, z: 24 })
	const hero = world.spawn('hero', PLAYER, { x: 24, z: 28 })
	world.issue({ type: 'stop', player: PLAYER, entities: [hero.id] })
	const messages: string[] = []
	world.events.on(messageSent, (m) => messages.push(m.message.key))
	run(world, 0.2)
	return { world, shop, hero, messages }
}

const carried = (hero: Entity) => slotsOf(hero)!.flatMap((item) => (item ? [item.item] : []))

describe('items', () => {
	it('are bought by a hero standing at the shop', async () => {
		const { world, shop, hero, messages } = await setup()
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item: 'potion' })
		run(world, 0.1)
		expect(carried(hero)).toEqual(['potion'])
		expect(world.player(PLAYER).resources.gold).toBe(950)
		expect(shop.get(shopStock)!.find((s) => s.item === 'potion')!.count).toBe(2)

		// nobody there, no sale
		order(world, [hero], { type: 'move', point: { x: 40, z: 40 } })
		run(world, 8)
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item: 'potion' })
		run(world, 0.1)
		expect(carried(hero)).toEqual(['potion'])
		expect(messages).toEqual(['heroAtShop'])
	})

	it('run out, and the shop gets new ones after a while', async () => {
		const { world, shop, hero, messages } = await setup()
		world.player(PLAYER).resources.gold = 5000
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item: 'scroll' })
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item: 'scroll' })
		run(world, 0.1)
		expect(carried(hero)).toEqual(['scroll'])
		expect(messages).toEqual(['outOfStock'])
		run(world, 121)
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item: 'scroll' })
		run(world, 0.1)
		expect(carried(hero)).toEqual(['scroll', 'scroll'])
	})

	it('only fit while there is room', async () => {
		const { world, shop, hero, messages } = await setup()
		world.player(PLAYER).resources.gold = 5000
		for (let i = 0; i < 6; i++) giveItem(world, hero, createItem(world, 'manaPotion'))
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item: 'potion' })
		run(world, 0.1)
		expect(carried(hero)).toHaveLength(6)
		expect(messages).toHaveLength(1)
		expect(world.player(PLAYER).resources.gold).toBe(5000)
	})

	it('change what their carrier can do for as long as they are carried', async () => {
		const { world, hero } = await setup()
		const armor = statsOf(world, hero).armor
		const damage = statsOf(world, hero).attackDamage
		const hp = hero.maxHealth
		const items = ['sword', 'shield', 'boots', 'crystal'].map((id) => createItem(world, id))
		for (const item of items) giveItem(world, hero, item)
		run(world, 0.1)
		expect(statsOf(world, hero).armor).toBeCloseTo(armor + 15)
		expect(statsOf(world, hero).attackDamage).toBe(damage + 10)
		expect(hero.maxHealth).toBe(hp + 150)
		expect(hero.get(moving)!.speed).toBeCloseTo(HERO_SPEED + 0.5)

		for (const item of items) order(world, [hero], { type: 'dropItem', item: item.id, point: { x: 24, z: 29 } }, true)
		run(world, 3)
		expect(carried(hero)).toEqual([])
		expect(world.items.map((item) => item.item).sort()).toEqual(['boots', 'crystal', 'shield', 'sword'])
		expect(statsOf(world, hero).armor).toBeCloseTo(armor)
		expect(statsOf(world, hero).attackDamage).toBe(damage)
		expect(hero.maxHealth).toBe(hp)
		expect(hero.health).toBe(hp)
		expect(hero.get(moving)!.speed).toBeCloseTo(HERO_SPEED)
	})

	it('are used up by using them, and need no mana', async () => {
		const { world, hero, messages } = await setup()
		const potion = createItem(world, 'potion')
		const second = createItem(world, 'potion')
		giveItem(world, hero, potion)
		giveItem(world, hero, second)
		hero.health = 50
		hero.mana = 0
		order(world, [hero], { type: 'cast', item: potion.id })
		run(world, 0.5)
		// 100 a potion
		expect(hero.health).toBeCloseTo(150)
		expect(carried(hero)).toEqual(['potion'])

		// every potion has its own cooldown
		order(world, [hero], { type: 'cast', item: second.id })
		run(world, 0.5)
		expect(hero.health).toBeCloseTo(250)
		expect(carried(hero)).toEqual([])
		expect(messages).toEqual([])
	})

	it('are picked up from the ground and handed from hero to hero', async () => {
		const { world, hero } = await setup()
		const friend = world.spawn('hero', PLAYER, { x: 30, z: 30 })
		const sword = createItem(world, 'sword')
		giveItem(world, hero, sword)
		order(world, [hero], { type: 'dropItem', item: sword.id, point: { x: 20, z: 34 } })
		run(world, 6)
		expect(world.items).toHaveLength(1)
		expect(dist(world.items[0], { x: 20, z: 34 })).toBeLessThan(0.5)

		order(world, [friend], { type: 'pickUp', item: world.items[0].id })
		run(world, 8)
		expect(world.items).toHaveLength(0)
		expect(carried(friend)).toEqual(['sword'])

		order(world, [friend], { type: 'dropItem', item: slotsOf(friend)![0]!.id, target: hero.id })
		run(world, 8)
		expect(carried(friend)).toEqual([])
		expect(carried(hero)).toEqual(['sword'])
		// not to the enemy
		const enemy = world.spawn('hero', ENEMY, { x: 26, z: 30 })
		order(world, [hero], { type: 'dropItem', item: slotsOf(hero)![0]!.id, target: enemy.id })
		run(world, 3)
		expect(carried(hero)).toEqual(['sword'])
	})

	it('stay with a hero that falls and comes back', async () => {
		const { world, hero } = await setup()
		const altar = world.spawn('altar', PLAYER, { x: 34, z: 24 })
		giveItem(world, hero, createItem(world, 'crystal'))
		const hp = hero.maxHealth
		world.kill(hero)
		run(world, 0.2)
		world.issue({ type: 'revive', player: PLAYER, building: altar.id, hero: hero.id })
		run(world, 40, () => hero.alive)
		expect(carried(hero)).toEqual(['crystal'])
		expect(hero.maxHealth).toBe(hp)
		expect(hero.health).toBe(hp)
	})

	it('are left behind by creeps', async () => {
		const { world, hero } = await setup()
		// the generator decides, so try a few
		const brutes = Array.from({ length: 12 }, (_, i) => world.spawn('brute', ENEMY, { x: 10 + i * 2, z: 40 }))
		for (const brute of brutes) world.kill(brute, hero)
		expect(world.items.length).toBeGreaterThan(6)
		expect(world.items.length).toBeLessThan(30)
		expect(new Set(world.items.map((item) => item.item))).toEqual(new Set(['sword', 'shield', 'manaPotion']))
		// nothing for what just dies
		const before = world.items.length
		world.kill(world.spawn('brute', ENEMY, { x: 10, z: 44 }))
		expect(world.items).toHaveLength(before)
	})

	it('show in the snapshot: on the ground where the player sees the ground, in detail for the owner', async () => {
		const { world, shop, hero } = await setup()
		const enemy = world.spawn('hero', ENEMY, { x: 27, z: 30 })
		world.issue({ type: 'stop', player: ENEMY, entities: [enemy.id] })
		giveItem(world, hero, createItem(world, 'potion'))
		giveItem(world, enemy, createItem(world, 'boots'))
		world.items.push({ id: 9001, item: 'crystal', charges: 0, x: 25, z: 30 }, { id: 9002, item: 'crystal', charges: 0, x: 45, z: 45 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.5)
		const snapshot = session.snapshot()
		expect(snapshot.items.map((item) => item.id)).toEqual([9001])
		const own = snapshot.entities.find((entity) => entity.id === hero.id)!
		const other = snapshot.entities.find((entity) => entity.id === enemy.id)!
		expect(snapshotOf(own, inventorySlots)?.slots?.[0]).toMatchObject({ item: 'potion', charges: 1, cooldown: 0 })
		expect(snapshotOf(own, inventorySlots)?.slots?.slice(1)).toEqual([null, null, null, null, null])
		// an enemy's: what it carries, not its slots
		expect(snapshotOf(other, inventorySlots)).toEqual({ items: ['boots'] })
		expect(other.own).toBeUndefined()
		expect(
			snapshotOf(
				snapshot.entities.find((entity) => entity.id === shop.id)!,
				shopStock
			)
		).toContainEqual({ item: 'potion', count: 3, restock: 0 })

		// and what is out of sight cannot be picked up
		order(world, [hero], { type: 'pickUp', item: 9002 })
		run(world, 1)
		expect(hero.orders).toHaveLength(0)
	})
})
