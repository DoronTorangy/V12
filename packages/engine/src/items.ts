import { inventoryChanged as inventoryChangedEvent, itemDropped, itemPicked, itemUndone } from '#engine/engineEvents'
import { defineComponent } from './components'
import { freeSlot, inventorySlots, slotsOf } from './inventory'
import type { Cost, ItemDef, ItemTier } from './defs'
import type { Entity, ItemInstance, Placed, StockState } from './entity'
import type { PurchaseInfo, StockInfo } from './session/protocol'
import { sellValue } from './shared'
import { heroState } from './hero'
import { refreshVitals } from './stats'
import { dist, type Vec2 } from './math'
import { currencyOf, earn, giveBack, shortOf, spend } from './player'
import type { World } from './world'
import { engineMessage, type Message, toMessage } from './messages'
import type { Registry } from './registry'
import { replicateEvent, snapshotField } from './replication'

/**
 * A hero has to stand this close to a shop to buy from it
 *
 * @internal
 */
export const SHOP_RANGE = 6
/**
 * And this close to something on the ground to pick it up, or to someone to hand it over
 *
 * @internal
 */
export const REACH = 1.2

/**
 * An item lying on the ground
 *
 * @beta
 */
export interface GroundItem {
	/** The item instance's id, kept when it is picked up again */
	id: number
	/** The item type's id */
	item: string
	/** How many charges the item has left */
	charges: number
	/** The item's place on the map's x axis */
	x: number
	/** The item's place on the map's z axis */
	z: number
}

/**
 * Makes an instance of an item type with an id of its own, with the charges given or those of the type (0 when it has none)
 *
 * @beta
 */
export function createItem(world: World, item: string, charges?: number): ItemInstance {
	const def = world.registry.item(item)
	return {
		id: world.newId(),
		item,
		charges: charges ?? def.charges ?? 0,
		state: def.ability ? { id: def.ability, level: 1, cooldown: 0, autocast: false } : undefined
	}
}

/** Call after the inventory changed: what is carried changes what the carrier can do, and the game is told */
function inventoryChanged(world: World, entity: Entity): void {
	const { health } = entity
	refreshVitals(world, entity)
	// (more health at most is more health now, but not for a fallen hero who trades: they have none until they are back)
	if (!entity.alive) entity.health = health
	world.events.emit(inventoryChangedEvent, { entity })
}

/**
 * The tier of an item, `epic` (the old word) read as `intermediate`: what the registry keeps of it (`ItemTier`)
 *
 * @beta
 */
export function itemTier(def: Pick<ItemDef, 'tier'>): ItemTier | undefined {
	return def.tier === 'epic' ? 'intermediate' : def.tier
}

/**
 * The items of the game with a tag (`ItemDef.tags`), in the game's order: `itemsTagged(registry, 'lifesteal')`
 *
 * @beta
 */
export function itemsTagged(registry: Pick<Registry, 'items'>, tag: string): ItemDef[] {
	const wanted = tag.toLowerCase()
	return registry.items.all().filter((def) => def.tags?.some((each) => each.toLowerCase() === wanted))
}

/**
 * The most of an item's group one carrier may have (`ItemDef.group`): the item's own limit, the game's of the group
 * (`ItemSettings.groups`), or 1. No limit for an item of no group
 *
 * @beta
 */
export function groupLimitOf(world: World, def: ItemDef): number {
	if (def.group === undefined) return Infinity
	return def.groupLimit ?? world.settings.items.groups[def.group] ?? 1
}

/**
 * The slot of a carried one of the item that another of it (with these charges) goes into: a stack with room. -1 for
 * none, and for an item without charges: what stacks is its charges, and one with none would go into the stack as
 * nothing, gone (the rules' check calls its `stack` odd)
 */
function stackSlot(world: World, entity: Entity, item: string, charges: number): number {
	const def = world.registry.item(item)
	if (!def.stack || def.stack < 2 || !def.charges) return -1
	const most = def.stack * def.charges
	return slotsOf(entity)?.findIndex((carried) => carried?.item === item && carried.charges + charges <= most) ?? -1
}

/**
 * Whether the entity has room for an item: a free slot, or a stack of it with room (`ItemDef.stack`)
 *
 * @beta
 */
export function hasRoomFor(world: World, entity: Entity, item: string, charges = world.registry.item(item).charges ?? 0): boolean {
	return freeSlot(entity) >= 0 || stackSlot(world, entity, item, charges) >= 0
}

/**
 * Why a carrier may not take an item, or nothing when it may: one more of its group than it may carry (`ItemDef.group`),
 * or what the game's own rule says (`ItemSettings.mayCarry`). `uses`, the parts buying it uses up, by id: they go out as
 * it comes in. `handed`: it is handed over, and the words say "they". Asked as an item is bought, picked up or handed
 * over; room in the inventory is asked apart (`hasRoomFor`)
 *
 * @beta
 */
export function carryRefusal(world: World, carrier: Entity, item: string, uses: readonly string[] = [], handed = false): Message | undefined {
	const refused = groupRefusal(world.registry, carriedBy(carrier), item, uses, handed)
	if (refused) return refused
	const own = world.settings.items.mayCarry?.(world, carrier, world.registry.item(item), uses)
	return own === undefined ? undefined : toMessage(own)
}

/**
 * Why one who carries these items (by id) may not take one more of an item's group (`ItemDef.group`), or nothing when
 * it may: the engine's part of `carryRefusal`, which a screen asks too, with the game's registry alone, to say so before
 * the buy (the shop window). `uses` are the parts buying it uses up: they go out as it comes in, so they are not
 * counted. The limit is the item's own, the game's of the group (`ItemSettings.groups`), or 1
 *
 * @beta
 */
export function groupRefusal(
	registry: Pick<Registry, 'items' | 'settings'>,
	carried: readonly string[],
	item: string,
	uses: readonly string[] = [],
	handed = false
): Message | undefined {
	const def = registry.items.find(item)
	if (!def || def.group === undefined) return undefined
	const limit = def.groupLimit ?? registry.settings.items.groups[def.group] ?? 1
	const going = [...uses]
	let count = 0
	for (const other of carried) {
		const index = going.indexOf(other)
		if (index >= 0) {
			going.splice(index, 1)
			continue
		}
		if (registry.items.find(other)?.group === def.group) count++
	}
	return count + 1 > limit ? engineMessage(handed ? 'theirGroupLimit' : 'groupLimit', { item, group: def.group, limit }) : undefined
}

/**
 * Puts an item into the inventory: into a stack of it with room (`ItemDef.stack`, its charges added), or the first free
 * slot. False when there is neither. The engine's rules of what may be carried are asked before (`carryRefusal`)
 *
 * @beta
 */
export function giveItem(world: World, entity: Entity, instance: ItemInstance): boolean {
	const slots = slotsOf(entity)
	if (!slots) return false
	const stack = world.registry.items.has(instance.item) ? stackSlot(world, entity, instance.item, instance.charges) : -1
	if (stack >= 0) {
		slots[stack]!.charges += instance.charges
		inventoryChanged(world, entity)
		return true
	}
	const slot = freeSlot(entity)
	if (slot < 0) return false
	slots[slot] = instance
	inventoryChanged(world, entity)
	return true
}

/**
 * Takes the item instance with this id out of the entity's inventory and returns it; undefined when it does not carry it
 *
 * @beta
 */
export function takeItem(world: World, entity: Entity, instanceId: number): ItemInstance | undefined {
	const slots = slotsOf(entity)
	const slot = slots?.findIndex((instance) => instance?.id === instanceId) ?? -1
	if (slot < 0) return undefined
	const instance = slots![slot]!
	slots![slot] = null
	inventoryChanged(world, entity)
	return instance
}

/**
 * Puts an item the entity carries into another of its slots (from 0): what was there goes where it came from. False when it
 * does not carry it, or has no such slot, or the item is in it already
 *
 * @beta
 */
export function moveItem(world: World, entity: Entity, instanceId: number, slot: number): boolean {
	const slots = slotsOf(entity)
	const from = slots?.findIndex((instance) => instance?.id === instanceId) ?? -1
	if (!slots || from < 0 || from === slot || !(slot in slots)) return false
	;[slots[from], slots[slot]] = [slots[slot]!, slots[from]!]
	inventoryChanged(world, entity)
	return true
}

/**
 * Finds the item instance with this id in the entity's inventory; undefined when it is not there or no id is given
 *
 * @beta
 */
export function findItem(entity: Entity, instanceId: number | undefined): ItemInstance | undefined {
	return slotsOf(entity)?.find((instance) => instance?.id === instanceId) ?? undefined
}

/**
 * Puts the item on the ground at the closest walkable point to `at`, tells the game (`itemDropped`) and returns the ground item
 *
 * @beta
 */
export function dropOnGround(world: World, instance: ItemInstance, at: Vec2): GroundItem {
	const point = world.nav.closestPoint(at, 6) ?? at
	const item = { id: instance.id, item: instance.item, charges: instance.charges, x: point.x, z: point.z }
	world.items.push(item)
	world.events.emit(itemDropped, item)
	return item
}

/**
 * Has the entity pick up the item lying on the ground by its id; returns false when none is there, no slot is free or `beforePickUp` refuses
 *
 * @beta
 */
export function pickUp(world: World, entity: Entity, groundId: number): boolean {
	const index = world.items.findIndex((item) => item.id === groundId)
	if (index < 0 || !hasRoomFor(world, entity, world.items[index].item, world.items[index].charges)) return false
	const refused = carryRefusal(world, entity, world.items[index].item)
	if (refused) {
		world.message(entity.owner, refused)
		return false
	}
	if (world.hooks.has('beforePickUp')) {
		const before = world.hooks.run('beforePickUp', { entity, item: world.items[index].item, ground: groundId, cancelled: false })
		if (before.cancelled) {
			if (before.reason) world.message(entity.owner, before.reason)
			return false
		}
	}
	const [item] = world.items.splice(index, 1)
	const instance = createItem(world, item.item, item.charges)
	instance.id = item.id
	giveItem(world, entity, instance)
	world.events.emit(itemPicked, { entity, item: instance })
	return true
}

/**
 * One use of an item that has charges. The last one takes the item with it
 *
 * @beta
 */
export function spendCharge(world: World, entity: Entity, instance: ItemInstance): void {
	const def = world.registry.item(instance.item)
	if (!def.charges) return
	instance.charges--
	// what refills is kept, empty, until its charges come back
	if (instance.charges <= 0 && !def.refill) takeItem(world, entity, instance.id)
}

/**
 * The charges of what an entity carries coming back (`ItemDef.refill`): every one while it stands at a shop it may
 * trade with, one every so many seconds wherever it is. Run by the abilities system every tick
 *
 * @internal
 */
export function refillItems(world: World, entity: Entity, dt: number): void {
	let atShop: boolean | undefined
	for (const instance of slotsOf(entity) ?? []) {
		if (!instance) continue
		const def = world.registry.item(instance.item)
		if (!def.refill || !def.charges) continue
		const most = def.charges * Math.max(def.stack ?? 1, 1)
		if (instance.charges >= most) {
			instance.refill = undefined
			continue
		}
		if (def.refill.shop && entity.alive && (atShop ??= !!shopNear(world, entity))) {
			instance.charges = most
			instance.refill = undefined
			continue
		}
		if (!def.refill.every || def.refill.every <= 0) continue
		instance.refill = (instance.refill ?? def.refill.every) - dt
		if (instance.refill <= 0) {
			instance.charges++
			instance.refill = instance.charges < most ? def.refill.every : undefined
		}
	}
}


/** Part of its price an item is bought back for */

/**
 * Whether someone stands close enough to a shop to trade with it. Anything with a place will do: an entity, or what a screen knows of one
 *
 * @beta
 */
export const atShop = (entity: Placed, shop: Placed) => dist(entity.pos, shop.pos) <= SHOP_RANGE + shop.def.radius

/**
 * Whether someone may trade with a shop from where they are: they stand at it, or are a hero who has fallen and the
 * game lets those trade there (`ShopSettings.fallen`)
 */
const mayTrade = (world: World, entity: Entity, shop: Entity): boolean =>
	entity.alive ? atShop(entity, shop) : entity.has(heroState) && !!world.settings.shop.fallen?.(world, entity, shop)

/** Whether someone is inside something, where nobody trades. A fallen hero is out of the world, which is another thing */
const isInside = (entity: Entity): boolean => entity.alive && entity.hidden

/**
 * The player's fallen hero of this id, where the game lets the fallen trade (`ShopSettings.fallen`): `World.get` knows
 * the living alone
 *
 * @internal
 */
export function fallenTrader(world: World, player: number, id: number): Entity | undefined {
	if (!world.settings.shop.fallen) return undefined
	for (const hero of world.index.with(heroState, player)) if (hero.id === id && !hero.alive) return hero
	return undefined
}

/**
 * What buying an item comes to for someone who carries these things: the items it is made of that are there are
 * used up and taken off the price, and so are the parts of the ones that are not
 *
 * @beta
 */
export function priceOf(registry: World['registry'], item: string, carried: readonly string[]): { price: number; uses: string[] } {
	const left = [...carried]
	const uses: string[] = []
	const listed = (id: string) => currencyOf(registry, registry.item(id).cost)
	const remaining = (id: string): number => {
		const def: ItemDef = registry.item(id)
		let price = listed(id)
		for (const part of def.from ?? []) {
			const index = left.indexOf(part)
			if (index >= 0) {
				left.splice(index, 1)
				uses.push(part)
				price -= listed(part)
			} else {
				price -= listed(part) - remaining(part)
			}
		}
		return Math.max(price, 0)
	}
	return { price: remaining(item), uses }
}

const carriedBy = (entity: Entity) => (slotsOf(entity) ?? []).flatMap((instance) => (instance ? [instance.item] : []))

/** Whether the entity has room for the item, counting what buying it would use up, and may carry it (`carryRefusal`) */
function fits(world: World, entity: Entity, item: string): boolean {
	const { uses } = priceOf(world.registry, item, carriedBy(entity))
	return (hasRoomFor(world, entity, item) || uses.length > 0) && !carryRefusal(world, entity, item, uses)
}

/**
 * What a shop has of each of its wares (`UnitTypeDef.sells`): how many are left and the seconds until the next one.
 * Set as the shop is spawned, counted down by the abilities system while the shop stands; filed in the index
 * (`world.index.with(shopStock)`); sent to everyone who sees the shop as `StockInfo` (how far the next one is, 0..1, not
 * the seconds), the delta comparing ware by ware
 *
 * @beta
 */
export const shopStock = defineComponent<StockState[], StockInfo[]>({ id: 'core.shop', refs: (stock) => ({ items: (stock as StockState[]).map((entry) => entry.item) }),
	replicate: 'everyone',
	index: true,
	snapshot(stock, _entity, { world }) {
		return stock.map((entry) => {
			const def = world.registry.item(entry.item).stock
			// what there is no end of has no count
			if (!def) return { item: entry.item, restock: 0 }
			const full = entry.count >= def.max
			return { item: entry.item, count: entry.count, restock: full ? 0 : Math.round((1 - entry.restock / def.restock) * 100) / 100 }
		})
	},
	same: (a, b) => a.length === b.length && a.every((ware, i) => ware.item === b[i].item && ware.count === b[i].count && ware.restock === b[i].restock) })

/** The player's hero that is closest to a shop and has room for the item, or for anything when none is named, if one is close enough */
export function shopper(world: World, shop: Entity, player: number, item?: string): Entity | undefined {
	let best: Entity | undefined
	let bestDistance = Infinity
	for (const entity of world.index.ownedBy(player)) {
		if (!entity.alive || entity.hidden || !entity.has(inventorySlots)) continue
		const distance = dist(entity.pos, shop.pos)
		if (!atShop(entity, shop) || distance >= bestDistance) continue
		if (item ? !fits(world, entity, item) : freeSlot(entity) < 0) continue
		bestDistance = distance
		best = entity
	}
	return best
}

/**
 * Sells an item to a hero standing at the shop: the one that is named, or the closest one with room.
 * Tells the player why when it cannot
 *
 * @beta
 */
export function buy(world: World, shop: Entity, item: string, player: number, buyer?: Entity): boolean {
	const stock = shop.get(shopStock)?.find((entry) => entry.item === item)
	if (!stock || !shop.operational || !world.registry.items.has(item)) return false
	const def: ItemDef = world.registry.item(item)
	const purse = world.player(player).resources
	if (def.stock && stock.count <= 0) {
		world.message(player, engineMessage('outOfStock'))
		return false
	}
	const named = buyer && !isInside(buyer) && buyer.has(inventorySlots) && mayTrade(world, buyer, shop) && fits(world, buyer, item) ? buyer : undefined
	const hero = named ?? shopper(world, shop, player, item)
	if (!hero) {
		// a hero there that has room and may not carry it is told why: one pair of boots
		const there = buyer?.has(inventorySlots) && mayTrade(world, buyer, shop) ? buyer : shopper(world, shop, player)
		const refused = there && carryRefusal(world, there, item, priceOf(world.registry, item, carriedBy(there)).uses)
		world.message(player, refused || engineMessage('heroAtShop'))
		return false
	}
	const { price, uses } = priceOf(world.registry, item, carriedBy(hero))
	let cost = world.registry.currency ? { ...def.cost, [world.registry.currency]: price } : def.cost
	// what the game makes of it: a discount, only heroes of a kind
	if (world.hooks.has('beforeBuy')) {
		const before = world.hooks.run('beforeBuy', { buyer: hero, shop, item, cost: { ...cost }, cancelled: false })
		if (before.cancelled) {
			if (before.reason) world.message(player, before.reason)
			return false
		}
		cost = before.cost
	}
	const short = shortOf(purse, cost)
	if (short) {
		world.message(player, engineMessage('notEnough', { resource: short }))
		return false
	}
	spend(world, player, cost, 'item', item)
	if (def.stock) stock.count--
	const used: ItemInstance[] = []
	for (const part of uses) {
		const taken = slotsOf(hero)!.find((instance) => instance?.item === part)
		if (taken) used.push(takeItem(world, hero, taken.id)!)
	}
	const instance = createItem(world, item)
	// into a stack of it, when there is one with room: then undoing takes its charges back out of the stack
	const stack = stackSlot(world, hero, item, instance.charges)
	const into = stack >= 0 ? slotsOf(hero)![stack]! : undefined
	giveItem(world, hero, instance)
	if (world.settings.shop.undo > 0) {
		const list = hero.get(purchases) ?? []
		list.push({
			id: instance.id,
			item,
			shop: shop.id,
			at: world.time,
			paid: cost,
			charges: into ? into.charges : instance.charges,
			...(into && { into: into.id }),
			used,
			stocked: !!def.stock
		})
		hero.set(purchases, list)
	}
	world.events.emit(itemPicked, { entity: hero, item: instance })
	return true
}

/**
 * A purchase that may still be undone (`undoBuy`), kept on the buyer (`purchases`) for `ShopSettings.undo` seconds
 * while it stands at the shop and has not used the item
 *
 * @beta
 */
export interface Purchase {
	/** The purchase's id: the id of the item instance bought (what `undoBuy` names it by) */
	id: number
	/** The item type's id */
	item: string
	/** The shop it was bought at: the buyer has to be there still */
	shop: number
	/** The game's time it was bought at */
	at: number
	/** What was paid, given back whole */
	paid: Cost
	/** The charges the item had as bought, or the stack had with it: fewer, and it was used */
	charges: number
	/** The stack it went into (its instance id), when it was stacked onto one carried rather than put in a slot of its own */
	into?: number
	/** The parts it used up, as they were, to come back */
	used: ItemInstance[]
	/** Whether the shop counted it off its stock, to count it back */
	stocked: boolean
}

/**
 * The purchases a hero may still undo (`Purchase`, `undoBuy`): kept on the buyer, sent to its player (`PurchaseInfo`:
 * each with the seconds left to undo it), dropped as they run out, as the hero leaves the shop or as the item is used
 * (`expirePurchases`, the abilities system's every tick)
 *
 * @beta
 */
export const purchases = defineComponent<Purchase[], PurchaseInfo[]>({
	id: 'core.purchases',
	replicate: 'owner',
	snapshot(list, entity, { world }) {
		const undo = world.settings.shop.undo
		// (one a later purchase used up is kept for after it, and not shown until then)
		return list
			.filter((purchase) => undoable(world, entity, purchase))
			.map((purchase) => ({ id: purchase.id, item: purchase.item, left: Math.max(Math.ceil(purchase.at + undo - world.time), 0) }))
	},
	same: (a, b) => a.length === b.length && a.every((purchase, i) => purchase.id === b[i].id && purchase.left === b[i].left)
})

/**
 * Whether a purchase may still be undone (`undoBuy`): within `ShopSettings.undo` seconds of it, the buyer alive and at
 * the shop still, the shop standing, the item carried with its charges as bought and its ability not used
 *
 * @beta
 */
export function undoable(world: World, entity: Entity, purchase: Purchase): boolean {
	if (!inTime(world, entity, purchase)) return false
	const instance = findItem(entity, purchase.into ?? purchase.id)
	if (!instance || instance.charges < purchase.charges) return false
	// its ability cast is a use, whether or not it has charges
	return !instance.state || instance.state.cooldown <= 0
}

/** Whether a purchase is within its seconds, with the buyer alive and at the shop still, and the shop standing */
function inTime(world: World, entity: Entity, purchase: Purchase): boolean {
	const undo = world.settings.shop.undo
	if (undo <= 0 || world.time - purchase.at > undo || isInside(entity)) return false
	const shop = world.entities.get(purchase.shop)
	return !!shop?.alive && shop.operational && mayTrade(world, entity, shop)
}

/** Whether a later purchase of the list used the purchase's item up as a part: undoing the later brings it back */
const usedUp = (list: readonly Purchase[], purchase: Purchase): boolean => list.some((later) => later.used.some((part) => part.id === purchase.id))

/**
 * Drops the purchases of an entity that may not be undone any more (`undoable`): a purchase a later one used up as a
 * part is kept while the later may be undone, to be undone after it. Run by the abilities system every tick
 *
 * @internal
 */
export function expirePurchases(world: World, entity: Entity): void {
	const list = entity.get(purchases)
	if (!list?.length) return
	const kept = list.filter((purchase) => undoable(world, entity, purchase) || (inTime(world, entity, purchase) && usedUp(list, purchase)))
	if (kept.length !== list.length) entity.set(purchases, kept)
}

/**
 * Why a purchase of the hero's may not be undone, or nothing when it may: nothing to undo (none within the time, the
 * hero away from the shop, the item used), or no room for the parts to come back
 *
 * @beta
 */
export function undoRefusal(world: World, entity: Entity, purchaseId?: number): Message | undefined {
	const purchase = purchaseOf(world, entity, purchaseId)
	if (!purchase) return engineMessage('nothingToUndo')
	// the item's slot is freed as it goes; the parts need one each besides
	const free = (slotsOf(entity) ?? []).filter((slot) => !slot).length + (purchase.into === undefined ? 1 : 0)
	if (purchase.used.length > free) return engineMessage('inventoryFull')
	return undefined
}

/** The purchase named, or the latest, of those that may be undone */
function purchaseOf(world: World, entity: Entity, purchaseId?: number): Purchase | undefined {
	const list = (entity.get(purchases) ?? []).filter((purchase) => undoable(world, entity, purchase))
	return purchaseId === undefined ? list.at(-1) : list.find((purchase) => purchase.id === purchaseId)
}

/**
 * Takes a purchase back (`ShopSettings.undo`): the latest the hero may still undo, or the one named by its id. The
 * item goes (out of its stack, where it went into one), what it cost comes back whole, the parts it used up come back
 * as they were, and the shop has it back in stock. False, and the player told why, where it cannot (`undoRefusal`)
 *
 * @beta
 */
export function undoBuy(world: World, entity: Entity, purchaseId?: number): boolean {
	const refusal = undoRefusal(world, entity, purchaseId)
	if (refusal) {
		world.message(entity.owner, refusal)
		return false
	}
	const purchase = purchaseOf(world, entity, purchaseId)!
	if (purchase.into !== undefined) {
		// out of the stack it went into: the charges it brought (the stack had the rest before, or got them since)
		const stack = findItem(entity, purchase.into)!
		stack.charges -= world.registry.item(purchase.item).charges ?? 0
		if (stack.charges <= 0) takeItem(world, entity, stack.id)
		else inventoryChanged(world, entity)
	} else takeItem(world, entity, purchase.id)
	for (const part of purchase.used) giveItem(world, entity, part)
	giveBack(world, entity.owner, purchase.paid, 1, 'item', purchase.item)
	const shop = world.entities.get(purchase.shop)
	const stock = shop?.get(shopStock)?.find((entry) => entry.item === purchase.item)
	if (stock && purchase.stocked) {
		const def = world.registry.item(purchase.item).stock
		stock.count = def ? Math.min(stock.count + 1, def.max) : stock.count
	}
	entity.set(
		purchases,
		(entity.get(purchases) ?? []).filter((other) => other !== purchase)
	)
	world.events.emit(itemUndone, { entity, item: purchase.item, shop: purchase.shop })
	return true
}

/**
 * A shop the player can trade with that is close enough to the entity, or trades with the fallen (`ShopSettings.fallen`) where it is a fallen hero
 *
 * @beta
 */
export function shopNear(world: World, entity: Entity): Entity | undefined {
	for (const shop of world.index.with(shopStock)) {
		if (shop.alive && shop.operational && !world.areEnemies(shop.owner, entity.owner) && mayTrade(world, entity, shop)) return shop
	}
	return undefined
}

/**
 * Gives an item back at a shop nearby, for a part of its price. What has charges is worth as much as is left of it
 *
 * @beta
 */
export function sell(world: World, entity: Entity, instanceId: number): boolean {
	const instance = findItem(entity, instanceId)
	if (!instance || isInside(entity)) return false
	if (!shopNear(world, entity)) {
		world.message(entity.owner, engineMessage('noShopNear'))
		return false
	}
	takeItem(world, entity, instance.id)
	if (world.registry.currency)
		earn(world.player(entity.owner).resources, world.registry.currency, sellValue(world.registry, instance.item, instance.charges))
	return true
}

/** What a dead unit leaves behind: by its table of chances, or as its code decides */
export function dropLoot(world: World, entity: Entity, killer?: Entity): void {
	const { drops } = entity.def
	if (typeof drops === 'function') {
		for (const item of drops(world, entity, killer)) dropOnGround(world, createItem(world, item), entity.pos)
		return
	}
	for (const drop of drops ?? []) {
		if (world.rng.next() < drop.chance) dropOnGround(world, createItem(world, drop.item), entity.pos)
	}
}

/** An item picked up, to those who see who picked it */
export const toldPicked = replicateEvent(itemPicked, 'picked', ({ entity, item }, view) =>
	view.knows(entity) ? { type: 'picked', id: entity.id, item: item.item } : undefined
)

/** The items on the ground where the player sees (`Snapshot.items`) */
export const itemsPart = snapshotField('items', ({ world, sees }) =>
	world.items.filter((item) => sees(item.x, item.z)).map(({ id, item, x, z }) => ({ id, item, x, z }))
)
