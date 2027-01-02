/**
 * Undoing a purchase (items-and-spells plan, phase 6, `ShopSettings.undo`): within the seconds, for all it cost, as
 * long as the buyer stands at the shop still and has not used the item; the parts it used up come back as they were,
 * the shop has it back in stock, a stacked consumable comes out of its stack; what the player is told of it; off
 */
import { describe, expect, it } from 'vitest'
import {
	defaultItemSet,
	type Entity,
	itemUndone,
	LocalSession,
	messageSent,
	purchases,
	type Rules,
	shopStock,
	slotsOf,
	snapshotOf,
	undoable,
	useDefaults
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1

/** The fixture with the default items, its shop selling all of them but the relics */
const game: Rules = (() => {
	const fixture = fixtureGame()
	const base: Rules = {
		...fixture,
		units: [
			...fixture.units,
			{ id: 'shop', name: 'Shop', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 9, sells: [] }
		]
	}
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
	const undone: string[] = []
	world.events.on(itemUndone, (event) => undone.push(event.item))
	run(world, 0.2)
	const buy = (item: string) => {
		world.issue({ type: 'buy', player: PLAYER, shop: shop.id, item })
		run(world, 0.1)
	}
	const undo = (purchase?: number) => {
		world.issue({ type: 'undoBuy', player: PLAYER, hero: hero.id, ...(purchase !== undefined && { purchase }) })
		run(world, 0.1)
	}
	const gold = () => world.player(PLAYER).resources.gold
	return { world, shop, hero, messages, undone, buy, undo, gold }
}

const carried = (hero: Entity) => slotsOf(hero)!.flatMap((item) => (item ? [item.item] : []))

describe('undoing a purchase', () => {
	it('gives all it cost back and takes the item, within the seconds, while the hero stands at the shop', async () => {
		const { world, hero, buy, undo, gold, undone, messages } = await setup()
		buy('ironSword')
		expect(carried(hero)).toEqual(['ironSword'])
		expect(gold()).toBe(20000 - 350)
		expect(hero.get(purchases)).toHaveLength(1)
		expect(undoable(world, hero, hero.get(purchases)![0])).toBe(true)
		run(world, 5)
		undo()
		expect(carried(hero)).toEqual([])
		expect(gold()).toBe(20000)
		expect(hero.get(purchases)).toEqual([])
		expect(undone).toEqual(['ironSword'])
		expect(messages).toEqual([])
	})

	it('is refused once the seconds are up, and the player told', async () => {
		const { world, hero, buy, undo, gold, messages } = await setup()
		buy('ironSword')
		// one that is not there
		undo(9999)
		expect(messages).toEqual(['nothingToUndo'])
		run(world, 10.5)
		// dropped as the time ran out: the player sees no Undo
		expect(hero.get(purchases)).toEqual([])
		undo()
		expect(messages).toEqual(['nothingToUndo', 'nothingToUndo'])
		expect(carried(hero)).toEqual(['ironSword'])
		expect(gold()).toBe(20000 - 350)
	})

	it('is refused once the hero walked away from the shop, even if it comes back in time', async () => {
		const { world, hero, buy, undo, gold, messages } = await setup()
		buy('ironSword')
		order(world, [hero], { type: 'move', point: { x: 24, z: 44 } })
		run(world, 3)
		expect(hero.get(purchases)).toEqual([])
		order(world, [hero], { type: 'move', point: { x: 24, z: 28 } })
		run(world, 4)
		undo()
		expect(messages).toEqual(['nothingToUndo'])
		expect(carried(hero)).toEqual(['ironSword'])
		expect(gold()).toBe(20000 - 350)
	})

	it('is refused once the item was used', async () => {
		const { world, hero, buy, undo, gold, messages } = await setup()
		buy('elixirOfMight')
		order(world, [hero], { type: 'cast', item: slotsOf(hero)![0]!.id })
		run(world, 1)
		expect(carried(hero)).toEqual([])
		expect(hero.get(purchases)).toEqual([])
		undo()
		expect(messages).toEqual(['nothingToUndo'])
		expect(gold()).toBe(20000 - 500)
	})

	it('brings the parts the purchase used up back as they were, and only the price of the rest', async () => {
		const { world, hero, buy, undo, gold } = await setup()
		buy('ironSword')
		buy('ironSword')
		const swords = slotsOf(hero)!.flatMap((slot) => (slot ? [slot.id] : []))
		expect(swords).toHaveLength(2)
		buy('huntersKnife')
		expect(carried(hero)).toEqual(['huntersKnife'])
		expect(gold()).toBe(20000 - 700 - 300)
		// the latest first: the knife goes, the swords come back as the very instances they were
		undo()
		expect(carried(hero)).toEqual(['ironSword', 'ironSword'])
		expect(slotsOf(hero)!.flatMap((slot) => (slot ? [slot.id] : []))).toEqual(swords)
		expect(gold()).toBe(20000 - 700)
		// then the swords, one at a time, the latest first
		expect(hero.get(purchases)!.map((purchase) => purchase.id)).toEqual(swords)
		undo()
		expect(slotsOf(hero)!.flatMap((slot) => (slot ? [slot.id] : []))).toEqual([swords[0]])
		undo(swords[0])
		expect(carried(hero)).toEqual([])
		expect(gold()).toBe(20000)
		expect(world.time).toBeLessThan(10)
	})

	it('cannot undo a part a later purchase used up, while the later stands', async () => {
		const { hero, buy, undo, gold, messages } = await setup()
		buy('ironSword')
		const [sword] = hero.get(purchases)!.map((purchase) => purchase.id)
		buy('ironSword')
		buy('huntersKnife')
		undo(sword)
		expect(messages).toEqual(['nothingToUndo'])
		expect(carried(hero)).toEqual(['huntersKnife'])
		expect(gold()).toBe(20000 - 1000)
	})

	it('gives the shop the item back in stock', async () => {
		const { shop, buy, undo } = await setup()
		const stock = () => shop.get(shopStock)!.find((entry) => entry.item === 'elixirOfMight')!.count
		expect(stock()).toBe(2)
		buy('elixirOfMight')
		expect(stock()).toBe(1)
		undo()
		expect(stock()).toBe(2)
	})

	it('takes a stacked consumable out of its stack, and the stack away with its last', async () => {
		const { hero, buy, undo, gold } = await setup()
		buy('healingDraught')
		buy('healingDraught')
		expect(carried(hero)).toEqual(['healingDraught'])
		expect(slotsOf(hero)![0]!.charges).toBe(2)
		expect(hero.get(purchases)!.map((purchase) => purchase.into)).toEqual([undefined, slotsOf(hero)![0]!.id])
		undo()
		expect(slotsOf(hero)![0]!.charges).toBe(1)
		expect(gold()).toBe(20000 - 50)
		undo()
		expect(carried(hero)).toEqual([])
		expect(gold()).toBe(20000)
	})

	it('is refused when the parts have no room to come back', async () => {
		const { world, hero, buy, undo, messages } = await setup()
		buy('ironSword')
		buy('ironSword')
		buy('huntersKnife')
		// the hero fills every other slot in the meantime
		for (let i = 0; i < 5; i++) buy('paddedCoat')
		expect(slotsOf(hero)!.every((slot) => slot)).toBe(true)
		// the coats are the latest: the one named is the knife
		const knife = hero.get(purchases)!.find((purchase) => purchase.item === 'huntersKnife')!.id
		undo(knife)
		expect(messages).toEqual(['inventoryFull'])
		expect(carried(hero)).toContain('huntersKnife')
		expect(world.time).toBeLessThan(10)
	})

	it('is sent to the hero’s player with the seconds left, and nobody else', async () => {
		const { world, hero, buy } = await setup()
		buy('ironSword')
		run(world, 2.4)
		const own = new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === hero.id)!
		expect(snapshotOf(own, purchases)).toEqual([{ id: slotsOf(hero)![0]!.id, item: 'ironSword', left: 8 }])
		const other = new LocalSession(world, 2).snapshot().entities.find((entity) => entity.id === hero.id)
		expect(other && snapshotOf(other, purchases)).toBeUndefined()
	})

	it('lets a fallen hero buy, undo and sell where the game says so, from no shop else, and leaves them fallen', async () => {
		const rules = (fallen?: boolean): Rules => ({ ...game, settings: { ...game.settings, shop: { undo: 10, ...(fallen !== undefined && { fallen: () => fallen }) } } })
		for (const no of [undefined, false]) {
			const shut = await setup(rules(no))
			shut.world.kill(shut.hero, undefined)
			run(shut.world, 0.2)
			shut.world.issue({ type: 'buy', player: PLAYER, shop: shut.shop.id, item: 'paddedCoat', hero: shut.hero.id })
			run(shut.world, 0.1)
			expect(carried(shut.hero)).toEqual([])
			expect(shut.messages).toContain('heroAtShop')
			expect(shut.gold()).toBe(20000)
		}
		const { world, shop, hero, undo, gold } = await setup(rules(true))
		world.place(hero, { x: 50, z: 50 })
		world.kill(hero, undefined)
		run(world, 0.2)
		const buy = (item: string, player = PLAYER) => {
			world.issue({ type: 'buy', player, shop: shop.id, item, hero: hero.id })
			run(world, 0.1)
		}
		// (nobody buys for another's)
		buy('paddedCoat', 2)
		expect(carried(hero)).toEqual([])
		buy('paddedCoat')
		expect([carried(hero), hero.alive, hero.health <= 0]).toEqual([['paddedCoat'], false, true])
		undo()
		expect([carried(hero), gold()]).toEqual([[], 20000])
		buy('ironSword')
		world.issue({ type: 'sell', player: PLAYER, entity: hero.id, item: slotsOf(hero)![0]!.id })
		run(world, 0.1)
		expect(carried(hero)).toEqual([])
		expect(gold()).toBeGreaterThan(20000 - 350)
	})

	it('is off at 0 seconds, and takes the game’s seconds', async () => {
		const off = await setup({ ...game, settings: { ...game.settings, shop: { undo: 0 } } })
		off.buy('ironSword')
		expect(off.hero.get(purchases)).toBeUndefined()
		off.undo()
		expect(off.messages).toEqual(['nothingToUndo'])
		expect(carried(off.hero)).toEqual(['ironSword'])

		const short = await setup({ ...game, settings: { ...game.settings, shop: { undo: 2 } } })
		short.buy('ironSword')
		run(short.world, 2.5)
		short.undo()
		expect(short.messages).toEqual(['nothingToUndo'])
	})
})
