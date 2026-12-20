/**
 * Items and a shop: a building that `sells` items sells them to whoever has a hero near it, for the item's cost. An
 * item gives what it gives while carried (`bonus`), or is used for its ability, a charge a use (`charges`). A creep
 * can drop one when it dies (`drops`): the brute by the shop carries a salve
 */
import { defineCommand, heroesOf, oneOf, type World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { clear, ownedOf, purse } from './base'
import { camps, type CampSpot, withCamps } from './camps'
import { RTS, rtsItems } from './data'

/** A camp of one: the brute, with its salve */
const BRUTE: readonly CampSpot[] = [{ name: 'brute', at: { x: 35, z: 14 }, types: [RTS.brute] }]

/** The merchant, the paladin by it with a purse to spend, and a brute that drops a salve */
function layOut(world: World): void {
	clear(world)
	purse(world, PLAYER, 1500, 0)
	world.spawn(RTS.shop, { at: { x: 24.5, z: 26.5 }, owner: 0 })
	world.spawn(RTS.paladin, { at: { x: 24, z: 22 }, owner: PLAYER, facing: 0 })
	// the supply the hero takes
	world.spawn(RTS.farm, { at: { x: 19, z: 21 }, owner: PLAYER })
	camps(world, BRUTE)
}

/** The player's hero buys an item at the merchant, as a click on its card's item does */
export const buy = defineCommand('rts.buy', { item: oneOf(...rtsItems.map((each) => each.id)) }, (world, player, { item }) => {
	const [shop] = ownedOf(world, 0, RTS.shop)
	const [hero] = heroesOf(world, player)
	if (shop && hero) world.issue({ type: 'buy', player, shop: shop.id, item, hero: hero.id })
})

export const resetShop = defineCommand('rts.resetShop', {}, (world) => layOut(world))

export const shopExample: ExampleDef = {
	id: 'rts-shop',
	category: 'rts',
	title: 'Items and a shop',
	summary:
		'A goblin merchant sells to a hero standing by it. Buy claws, a ring or gloves and watch the paladin’s numbers go up; a salve is drunk from the inventory. The gnoll brute drops a salve when it dies.',
	tags: ['items', 'shop', 'inventory', 'buy', 'merchant', 'drops', 'loot', 'hero'],
	map: () => withCamps(exampleField({ name: 'Market', size: 44 }), BRUTE),
	start: (world) => layOut(world),
	source: ['examples/rts/shop.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
