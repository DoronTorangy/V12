/**
 * What the engine asks of an entity's current order (`orderSays`): its behaviour's to say (`OrderBehavior.committed`,
 * `waiting`, `channelling`, `building`), where it once read those fields of any order's state by name
 */
import type { Entity } from '#engine/entity'
import type { OrderFact } from '#engine/registry'
import type { World } from '#engine/world'
/**
 * What an entity's current order says of a fact (`OrderFact`): false for an entity with no order, or an order whose
 * behaviour says nothing of it
 *
 * @beta
 */
export function orderSays(world: World, entity: Entity, fact: OrderFact): boolean {
	const order = entity.orders[0]
	if (!order) return false
	return world.registry.orders.find(order.type)?.[fact]?.(order) === true
}
