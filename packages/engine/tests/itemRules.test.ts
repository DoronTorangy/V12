/**
 * The item rules (items-and-spells plan, phase 5): a group's limit refusing a buy, a pick-up and a hand-over and saying
 * why, unique passives working once, stacks, refills, recipe prices with parts carried, selling at an item's own rate,
 * `epic` read as `intermediate`, tags, and the game's own rule of what may be carried
 */
import { describe, expect, it } from 'vitest'
import {
	carriedPassives,
	carryRefusal,
	createItem,
	createRegistry,
	defaultItemSet,
	type Entity,
	giveItem,
	type ItemDef,
	itemsTagged,
	messageSent,
	priceOf,
	type Rules,
	shopStock,
	slotsOf,
	statsOf,
	useDefaults
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1

const fixture = fixtureGame()
/** Items of the test's own beside the default set's: a flask that refills, one more of the boots, an old `epic` */
const own: ItemDef[] = [
	{ id: 'flask', name: 'Flask', tier: 'starter', cost: { gold: 150 }, charges: 2, ability: 'drink', refill: { shop: true, every: 10 } },
	{ id: 'oldEpic', name: 'Old Epic', tier: 'epic', cost: { gold: 100 } },
	{ id: 'cheapRing', name: 'Cheap Ring', tier: 'basic', cost: { gold: 100 }, sellRate: 0.25 }
]
const base: Rules = {
	...fixture,
	items: [...fixture.items!, ...own],
	units: [
		...fixture.units,
		{ id: 'shop', name: 'Shop', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 9, sells: [] }
	]
}
/** The fixture with the default items, its shop selling all of them but the relics, and its own */
const game: Rules = (() => {
	const withSet = useDefaults(base, [defaultItemSet])
	const sells = withSet.items!.filter((item) => item.tier !== 'relic').map((item) => item.id)
	return { ...withSet, units: withSet.units.map((unit) => (unit.id === 'shop' ? { ...unit, sells } : unit)) }
})()

const setup = async (rules: Rules = game) => {
	const world = await testWorld(rules)
	const shop = world.spawn('shop', PLAYER, { x: 24, z: 24 })
	const hero = world.spawn('hero', PLAYER, { x: 24, z: 28 })
	world.issue({ type: 'stop', player: PLAYER, entities: [hero.id] })
	world.player(PLAYER).resources.gold = 20000
	const messages: string[] = []
	world.events.on(messageSent, (m) => messages.push(m.message.key))
	run(world, 0.2)
	const buy = (item: string) => {
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item })
		run(world, 0.1)
	}
	return { world, shop, hero, messages, buy }
}

const carried = (hero: Entity) => slotsOf(hero)!.flatMap((item) => (item ? [item.item] : []))

describe('item groups', () => {
	it('refuse a second pair of boots, saying why, and let a pair be built into another', async () => {
		const { world, hero, messages, buy } = await setup()
		buy('boots')
		buy('boots')
		expect(carried(hero)).toEqual(['boots'])
		expect(messages).toEqual(['groupLimit'])
		// the boots carried are a part of the greaves: they go out as the greaves come in
		const gold = world.player(PLAYER).resources.gold
		buy('greavesOfHaste')
		expect(carried(hero)).toEqual(['greavesOfHaste'])
		expect(gold - world.player(PLAYER).resources.gold).toBe(1100 - 300)
		// and the greaves are boots too
		buy('ironTreads')
		expect(carried(hero)).toEqual(['greavesOfHaste'])
		expect(messages.at(-1)).toBe('groupLimit')
	})

	it('refuse a pick-up and a hand-over past the limit', async () => {
		const { world, hero, messages } = await setup()
		giveItem(world, hero, createItem(world, 'boots'))
		const other = world.spawn('hero', PLAYER, { x: 25, z: 28 })
		giveItem(world, other, createItem(world, 'wanderersBoots'))
		// handed over: refused, the giver told why
		order(world, [other], { type: 'dropItem', item: slotsOf(other)![0]!.id, target: hero.id })
		run(world, 2)
		expect(carried(hero)).toEqual(['boots'])
		expect(carried(other)).toEqual(['wanderersBoots'])
		expect(messages).toContain('theirGroupLimit')
		// put on the ground, then picked up: refused too
		order(world, [other], { type: 'dropItem', item: slotsOf(other)![0]!.id, point: { x: 22, z: 30 } })
		run(world, 2)
		const lying = world.items.find((item) => item.item === 'wanderersBoots')!
		order(world, [hero], { type: 'pickUp', item: lying.id })
		run(world, 4)
		expect(carried(hero)).toEqual(['boots'])
		expect(messages.filter((key) => key === 'groupLimit')).toHaveLength(1)
		expect(world.items.some((item) => item.item === 'wanderersBoots')).toBe(true)
	})

	it('go by the game’s limits of a group and its own rule', async () => {
		const twoPairs: Rules = { ...game, settings: { ...game.settings, items: { groups: { boots: 2 } } } }
		const { hero, buy, messages } = await setup(twoPairs)
		buy('boots')
		buy('boots')
		expect(carried(hero)).toEqual(['boots', 'boots'])
		expect(messages).toEqual([])
		// a game's own rule: no legendaries before level 6
		const picky: Rules = {
			...game,
			settings: { ...game.settings, items: { mayCarry: (_world, _carrier, item) => (item.tier === 'legendary' ? 'tooYoung' : undefined) } }
		}
		const second = await setup(picky)
		second.buy('nightfang')
		expect(carried(second.hero)).toEqual([])
		expect(second.messages).toEqual(['tooYoung'])
		expect(carryRefusal(second.world, second.hero, 'ironSword')).toBeUndefined()
	})
})

describe('unique passives', () => {
	it('work once for two carried, and each without the rule', async () => {
		const { world, hero } = await setup()
		giveItem(world, hero, createItem(world, 'brambleCharm'))
		giveItem(world, hero, createItem(world, 'wildheart'))
		giveItem(world, hero, createItem(world, 'shadowCowl'))
		giveItem(world, hero, createItem(world, 'shadowveil'))
		// Wildheart shares Bramble's name, Shadowveil the Cowl's: the first carried of each works
		expect(carriedPassives(world, hero)).toEqual(['brambleCharmPassive', 'shadowCowlShroud'])
		const each: Rules = { ...game, settings: { ...game.settings, items: { unique: false } } }
		const other = await setup(each)
		giveItem(other.world, other.hero, createItem(other.world, 'brambleCharm'))
		giveItem(other.world, other.hero, createItem(other.world, 'wildheart'))
		expect(carriedPassives(other.world, other.hero)).toEqual(['brambleCharmPassive', 'wildheartPassive'])
	})

	it('of two of the same item work once: two Kingsedges execute as one', async () => {
		const { world, hero } = await setup()
		giveItem(world, hero, createItem(world, 'kingsedge'))
		giveItem(world, hero, createItem(world, 'kingsedge'))
		expect(carriedPassives(world, hero)).toEqual(['kingsedgeExecution'])
	})
})

describe('stacks', () => {
	it('put more of a consumable in one slot, up to its stack, and sell for each', async () => {
		const { world, hero, buy } = await setup()
		for (let i = 0; i < 3; i++) buy('healingDraught')
		expect(carried(hero)).toEqual(['healingDraught'])
		expect(slotsOf(hero)![0]!.charges).toBe(3)
		// a full inventory still takes one more into the stack
		for (let i = 0; i < 5; i++) giveItem(world, hero, createItem(world, 'ironSword'))
		buy('healingDraught')
		expect(slotsOf(hero)![0]!.charges).toBe(4)
		buy('healingDraught')
		buy('healingDraught')
		// five at most: the sixth has no room
		expect(slotsOf(hero)![0]!.charges).toBe(5)
		const gold = world.player(PLAYER).resources.gold
		world.issue({ type: 'sell', player: PLAYER, entity: hero.id, item: slotsOf(hero)![0]!.id })
		run(world, 0.1)
		expect(world.player(PLAYER).resources.gold - gold).toBe(Math.round(50 * 0.7 * 5))
	})

	it('are of charges: one of an item without them takes a slot of its own, stack or not', async () => {
		// a token that says it stacks, and has no charges to stack: the rules' check calls that odd, and nothing stacks
		const token: ItemDef = { id: 'token', name: 'Token', cost: { gold: 10 }, stack: 3 }
		const { world, hero } = await setup({ ...game, items: [...game.items!, token] })
		expect(giveItem(world, hero, createItem(world, 'token'))).toBe(true)
		expect(giveItem(world, hero, createItem(world, 'token'))).toBe(true)
		expect(carried(hero)).toEqual(['token', 'token'])
	})

	it('are used one at a time', async () => {
		const { world, hero, buy } = await setup()
		buy('manaDraught')
		buy('manaDraught')
		hero.mana = 0
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', item: slotsOf(hero)![0]!.id } })
		run(world, 1.5)
		expect(hero.mana).toBeGreaterThan(50)
		expect(slotsOf(hero)![0]!.charges).toBe(1)
	})
})

describe('refills', () => {
	it('keep an empty flask, fill it at a shop, and give a charge back over time', async () => {
		const { world, hero, shop, messages } = await setup()
		giveItem(world, hero, createItem(world, 'flask'))
		const flask = slotsOf(hero)![0]!
		// away from the shop, drunk twice: kept, empty, and refused while it is
		order(world, [hero], { type: 'move', point: { x: 40, z: 40 } })
		run(world, 6)
		for (let i = 0; i < 2; i++) {
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', item: flask.id } })
			run(world, 0.5)
			flask.state!.cooldown = 0
		}
		expect(carried(hero)).toEqual(['flask'])
		expect(flask.charges).toBe(0)
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', item: flask.id } })
		run(world, 0.2)
		expect(messages).toContain('noCharges')
		// one comes back every ten seconds
		run(world, 10.5)
		expect(flask.charges).toBe(1)
		// all of them at the shop
		order(world, [hero], { type: 'move', point: { x: shop.pos.x, z: shop.pos.z + 3 } })
		run(world, 6)
		expect(flask.charges).toBe(2)
	})
})

describe('prices and sales', () => {
	it('take the parts carried off a recipe, and sell at an item’s own rate', async () => {
		const { world, hero, buy } = await setup()
		expect(priceOf(world.registry, 'kingsedge', []).price).toBe(3400)
		expect(priceOf(world.registry, 'kingsedge', ['ironSword', 'keenGlass']).price).toBe(3400 - 350 - 600)
		// a recurve bow carried, and its daggers the price takes off too when it is not
		expect(priceOf(world.registry, 'kingsedge', ['recurveBow']).uses).toEqual(['recurveBow'])
		buy('cheapRing')
		const gold = world.player(PLAYER).resources.gold
		world.issue({ type: 'sell', player: PLAYER, entity: hero.id, item: slotsOf(hero)![0]!.id })
		run(world, 0.1)
		expect(world.player(PLAYER).resources.gold - gold).toBe(25)
	})

	it('read an epic item as intermediate', async () => {
		const registry = createRegistry(game)
		expect(registry.item('oldEpic').tier).toBe('intermediate')
		expect(registry.item('chainVest').tier).toBe('intermediate')
	})
})

describe('moving between slots', () => {
	const ids = (hero: Entity) => slotsOf(hero)!.map((slot) => slot?.item ?? null)
	const swap = (world: Awaited<ReturnType<typeof setup>>['world'], hero: Entity, item: number, slot: number, player = PLAYER) => {
		world.issue({ type: 'moveItem', player, entity: hero.id, item, slot })
		run(world, 0.1)
	}

	it('swaps two items, or puts one into an empty slot, each staying what it is', async () => {
		const { world, hero } = await setup()
		giveItem(world, hero, createItem(world, 'healingDraught', 3))
		giveItem(world, hero, createItem(world, 'ironSword'))
		const [draught, sword] = slotsOf(hero)!
		const damage = statsOf(world, hero).attackDamage
		swap(world, hero, draught!.id, 1)
		expect(ids(hero)).toEqual(['ironSword', 'healingDraught', null, null, null, null])
		expect(slotsOf(hero)![1]).toBe(draught)
		expect(draught!.charges).toBe(3)
		swap(world, hero, sword!.id, 5)
		expect(ids(hero)).toEqual([null, 'healingDraught', null, null, null, 'ironSword'])
		expect(statsOf(world, hero).attackDamage).toBe(damage)
	})

	it('is refused into a slot there is not, of an item not carried, and for another player’s hero', async () => {
		const { world, hero } = await setup()
		giveItem(world, hero, createItem(world, 'ironSword'))
		const sword = slotsOf(hero)![0]!
		swap(world, hero, sword.id, 6)
		swap(world, hero, sword.id + 1000, 2)
		swap(world, hero, sword.id, 2, 2)
		expect(ids(hero)).toEqual(['ironSword', null, null, null, null, null])
		expect(slotsOf(hero)).toHaveLength(6)
	})
})

describe('tags', () => {
	it('find the items of a tag, named and given a look by the set', async () => {
		const registry = createRegistry(game)
		expect(itemsTagged(registry, 'anti-heal').map((item) => item.id)).toEqual(['stoneheart', 'embercrown'])
		expect(itemsTagged(registry, 'Jungle').map((item) => item.id)).toEqual(['huntersKnife', 'brambleCharm', 'wildheart', 'wolfhideCharm'])
		expect(registry.tags.get('anti-heal')).toMatchObject({ name: 'Anti-heal', filter: true })
		// a tag nothing names is its word, and finds what says it
		expect(registry.tags.has('elixir')).toBe(false)
		expect(itemsTagged(registry, 'nothing')).toEqual([])
	})
})

describe('the shop', () => {
	it('restocks what is used up', async () => {
		const { shop } = await setup()
		expect(shop.get(shopStock)!.find((ware) => ware.item === 'healingDraught')!.count).toBe(5)
	})
})
