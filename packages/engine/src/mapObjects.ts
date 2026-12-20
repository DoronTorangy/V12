import { deposit, type Entity } from './entity'
import { learn, setHeroLevel } from './hero'
import { inventorySlots } from './inventory'
import { createItem, giveItem } from './items'
import type { GameMap, MapObject, MapObjectOrder } from './map'
import { mapObjectData } from './mapFields'
import { clamp } from './math'
import { createOrder, giveOrder } from './orders/queue'
import { mapDrops } from './randomGroups'
import type { World } from './world'

/*
 * What stands on a map put in the world: as the world is made of the map (`createWorldFromMap`), and one at a time
 * after, as the editor's Play here puts down what was placed on the map while it plays (`debug.mapObject`, EQ10)
 */

/**
 * Makes an entity what the map says it starts as, beyond where it stands and whose it is: hurt, at a level, with
 * items. In an order that lets each count on the one before: the level first, which the health follows from
 */
function startAs(world: World, entity: Entity, object: MapObject): void {
	if (object.level !== undefined) setHeroLevel(world, entity, object.level)
	// a point at a time, as a player would: what the level does not allow yet is left out
	for (const [ability, level] of Object.entries(object.abilities ?? {})) {
		for (let i = 0; i < level; i++) if (!learn(world, entity, ability)) break
	}
	for (const item of object.items ?? []) {
		if (world.registry.items.has(item) && entity.has(inventorySlots)) giveItem(world, entity, createItem(world, item))
	}
	if (object.amount !== undefined && entity.get(deposit)) entity.get(deposit)!.amount = Math.max(object.amount, 0)
	if (object.health !== undefined) entity.health = Math.max(Math.round(entity.maxHealth * clamp(object.health, 0, 1)), 1)
	if (object.mana !== undefined) entity.mana = Math.round(entity.maxMana * clamp(object.mana, 0, 1))
}

/**
 * Puts an object of the map in the world as the map has it: where it stands, whose, turned, as big, named, hurt, at a
 * level, with items and its drops, the game's fields on it and the game told (`mapObject`), and kept as the entity of
 * that object (`World.fromMap`). Not its orders: those are given once everything stands (`giveMapOrders`). Its
 * type as said: one drawn from a random group is drawn before
 *
 * @internal
 */
export function spawnMapObject(world: World, object: MapObject, map?: GameMap): Entity {
	const entity = world.spawn(object.type, object.owner, object, {
		facing: object.facing,
		scale: object.scale,
		look: object.look,
		name: object.name,
		lifetime: object.lifetime,
		underConstruction: object.underConstruction
	})
	startAs(world, entity, object)
	if (object.drops) entity.set(mapDrops, object.drops)
	const data = mapObjectData(world.registry, object, map)
	// a component with a field of the map's starts as the object says, or as the field's default
	for (const component of world.registry.listedComponents()) {
		if (component.field && component.id in data) entity.set(component, structuredClone(data[component.id]))
	}
	// the game's turn: what its own fields mean is its to say
	if (world.hooks.has('mapObject')) world.hooks.run('mapObject', { entity, object, data })
	world.fromMap.set(object.id, entity.id)
	return entity
}

/**
 * A unit of the map given what it does as the game begins (`MapObject.orders`): its own orders, one after the other,
 * as no player's command. What it cannot be given (a path the map has not) is left out
 *
 * @internal
 */
export function giveMapOrders(world: World, entity: Entity, orders: readonly MapObjectOrder[]): void {
	let queue = false
	for (const { kind, path, point } of orders) {
		const init =
			kind === 'hold'
				? { type: 'hold' as const }
				: path
					? { type: kind === 'patrol' ? ('patrolPath' as const) : ('followPath' as const), path }
					: point
						? { type: kind === 'patrol' ? ('patrol' as const) : ('move' as const), point: { x: point.x, z: point.z } }
						: undefined
		// a guard with nowhere to go guards where it stands: what an idle unit does
		if (!init) continue
		const order = createOrder(world, init as never)
		if (!world.registry.order(init.type).accepts(world, entity, init as never)) continue
		giveOrder(world, entity, order, queue)
		queue = true
	}
}
