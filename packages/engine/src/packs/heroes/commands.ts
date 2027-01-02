/**
 * The heroes pack's commands: buying and selling at a shop, moving what is carried between slots, taking a purchase back, hiring, putting a point into an ability, bringing a hero
 * back at an altar. Taken by a world whose game has the pack on (`heroesPack`); a game without it refuses them as it
 * does any command it does not know. Their type is among `Command`s, as the pack adds it (`Commands`)
 */
import { defineCommand, known, leastBusy, owned, producers } from '#engine/commands'
import { id, index, optional, string } from '#engine/fields'
import { learn } from '#engine/hero'
import type { Entity } from '#engine/entity'
import { buy, fallenTrader, moveItem, sell, undoBuy } from '#engine/items'
import { enqueueRevive } from '#engine/systems/production'
import type { World } from '#engine/world'
import { hire } from './hire'
import { buyBack } from './loop'

/** Who of the player's trades: one who stands, or a fallen hero where the game lets those (`ShopSettings.fallen`) */
const trader = (world: World, player: number, hero: number): Entity | undefined => fallenTrader(world, player, hero) ?? owned(world, player, [hero])[0]

/**
 * Buys from a shop, for the hero that is named, or else the one of the player that stands closest to it
 *
 * @internal
 */
export const buyCommand = defineCommand('buy', { shop: id, item: string, hero: optional(id) }, (world, player, command) => {
	// shops sell to whoever comes by, not only to their owner
	const shop = known(world, player, command.shop)
	const buyer = command.hero === undefined ? undefined : trader(world, player, command.hero)
	if (shop && !world.areEnemies(shop.owner, player)) buy(world, shop, command.item, player, buyer)
})

/**
 * Hires a unit at a place that hires, a tavern or a dock: someone of the player's has to be there
 *
 * @internal
 */
export const hireCommand = defineCommand('hire', { shop: id, unit: string }, (world, player, command) => {
	const shop = known(world, player, command.shop)
	if (shop) hire(world, shop, command.unit, player)
})

/**
 * Gives something a hero carries back at a shop nearby, for a part of its price
 *
 * @internal
 */
export const sellCommand = defineCommand('sell', { entity: id, item: index }, (world, player, command) => {
	const seller = trader(world, player, command.entity)
	if (seller) sell(world, seller, command.item)
})

/**
 * Puts something a hero carries into another of its slots, and what was there where it came from
 *
 * @internal
 */
export const moveItemCommand = defineCommand('moveItem', { entity: id, item: index, slot: index }, (world, player, command) => {
	const carrier = trader(world, player, command.entity)
	if (carrier) moveItem(world, carrier, command.item, command.slot)
})

/**
 * Takes a purchase of a hero's back (`undoBuy`, `ShopSettings.undo`): the latest it may still undo, or the one named
 *
 * @internal
 */
export const undoBuyCommand = defineCommand('undoBuy', { hero: id, purchase: optional(id) }, (world, player, command) => {
	const hero = trader(world, player, command.hero)
	if (hero) undoBuy(world, hero, command.purchase)
})

/**
 * Puts a point a hero has to spend into an ability
 *
 * @internal
 */
export const learnCommand = defineCommand('learn', { entity: id, ability: string }, (world, player, command) => {
	const [hero] = owned(world, player, [command.entity])
	if (hero) learn(world, hero, command.ability)
})

/**
 * The `revive` command: queues the revival of a dead hero at the player's least busy building that revives
 *
 * @internal
 */
export const reviveCommand = defineCommand('revive', { ...producers, hero: id }, (world, player, command) => {
	const building = leastBusy(world, player, command, (entity) => !!entity.def.revives)
	if (building) enqueueRevive(world, building, command.hero)
})

/**
 * The `buyback` command: a fallen hero of the player's back at once, for its price (`buyBack`)
 *
 * @internal
 */
export const buybackCommand = defineCommand('buyback', { hero: id }, (world, player, command) => {
	const hero = world.entities.get(command.hero)
	if (hero && hero.owner === player) buyBack(world, hero)
})

/**
 * The commands of the heroes pack (`heroesPack`): buying, hiring, selling, learning, bringing a hero back at an altar
 * or buying it back. A game without the pack refuses them as it does any command it does not know
 *
 * @internal
 */
export const heroCommands = [buyCommand, hireCommand, sellCommand, moveItemCommand, undoBuyCommand, learnCommand, reviveCommand, buybackCommand] as const

declare module '#engine/commands' {
	interface Commands {
		heroes: (typeof heroCommands)[number]
	}
}
