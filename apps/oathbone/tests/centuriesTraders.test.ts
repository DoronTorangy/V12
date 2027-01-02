/** The traders in the jungle: shut behind their guards, open to both sides once those are down, and shut again when they are back */
import { campsOf, createItem, createWorldFromMap, type Entity, giveItem, inventorySlots, shopNear, shopStock, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { CLOCK } from '../src/centuries/numbers'
import { isToll, stallOf, TRADER_WARES } from '../src/centuries/traders'
import { game } from './centuriesMatch'

async function field(): Promise<World> {
	const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 5 })
	begin(world)
	return world
}
const carried = (hero: Entity) => (hero.get(inventorySlots) ?? []).flatMap((slot) => (slot ? [slot.item] : []))
const buys = (world: World, hero: Entity, stall: Entity, item: string) => {
	world.player(hero.owner).resources.gold = 1000
	world.issue({ type: 'buy', player: hero.owner, shop: stall.id, item, hero: hero.id })
	run(world, 0.2)
	return carried(hero).includes(item)
}

describe('the traders', () => {
	it('sell to nobody until their guards are down, then to both sides, and not once those are back', async () => {
		const world = await field()
		run(world, 1)
		const camps = campsOf(world).filter(isToll)
		expect(camps).toHaveLength(4)
		const camp = camps[0]
		const stall = stallOf(world, camp)!
		const [ours, theirs] = [heroOfPlayer(world, 1)!, heroOfPlayer(world, 6)!]
		const comes = (hero: Entity) => world.place(hero, { x: stall.pos.x + 3, z: stall.pos.z - 1 })
		comes(ours)
		expect([buys(world, ours, stall, 'rc.redphial'), !!shopNear(world, ours)]).toEqual([false, false])
		world.place(ours, { x: stall.pos.x + 30, z: stall.pos.z })
		run(world, CLOCK.camps)
		expect(camp.members).toHaveLength(2)
		expect(stall.has(shopStock)).toBe(false)
		for (const id of camp.members) world.kill(world.entities.get(id)!, ours)
		run(world, 2)
		comes(ours)
		expect(buys(world, ours, stall, 'rc.redphial')).toBe(true)
		expect(buys(world, ours, stall, 'rc.kingsplitter')).toBe(false)
		comes(theirs)
		expect(buys(world, theirs, stall, 'rc.cagedcrow')).toBe(true)
		world.place(ours, { x: stall.pos.x + 30, z: stall.pos.z })
		world.place(theirs, { x: stall.pos.x + 30, z: stall.pos.z })
		run(world, CLOCK.campsBack + 3)
		expect(stall.has(shopStock)).toBe(false)
		world.dispose()
	})

	it('have things that do what they say', async () => {
		const world = await field()
		const hero = heroOfPlayer(world, 1)!
		const stall = stallOf(world, campsOf(world).find(isToll)!)!
		world.place(hero, { x: stall.pos.x + 30, z: stall.pos.z })
		run(world, 0.2)
		for (const [item, buff] of [
			['rc.redphial', 'rc.redphial'],
			['rc.deepphial', 'rc.deepphial'],
			['rc.harefootoil', 'rc.harefoot'],
			['rc.barkdraught', 'rc.barked'],
			['rc.whetoil', 'rc.whetted'],
			['rc.nightsalve', 'rc.salved']
		]) {
			expect(TRADER_WARES).toContain(item)
			giveItem(world, hero, createItem(world, item))
			order(world, [hero], { type: 'cast', item: hero.get(inventorySlots)!.find((slot) => slot?.item === item)!.id } as never)
			run(world, 0.3)
			expect(
				hero.buffs.some(({ id }) => id === buff),
				item
			).toBe(true)
			expect(carried(hero), item).not.toContain(item)
		}
		world.dispose()
	})
})
