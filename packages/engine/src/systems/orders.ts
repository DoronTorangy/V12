import { clearOrders } from '#engine/orders/queue'
import { orderSays } from '../orders/facts'
import { constructionSite } from './construction'
import { isStunned } from '#engine/abilities/buffs'
import { idle } from '#engine/orders/idle'
import { completeOrder } from '#engine/orders/queue'
import type { Entity, Order } from '#engine/entity'
import type { System } from '#engine/registry'
import type { World } from '#engine/world'
import { cancelSwing, landSwing } from './combat'
import { fighting } from '#engine/entity'
import { halt } from './movement'
import { dashing } from '../dashing'
import { controlled, steerControlled } from '#engine/abilities/control'

/** Runs the order at the front of every queue */
export const orderSystem: System = {
	name: 'orders',
	phase: 'decide',
	update(world, dt) {
		for (const entity of world.units.values()) {
			// (a site is a structure's: what moves is never one, and is most of what there is)
			if (!entity.alive || (entity.isStructure && entity.has(constructionSite))) continue
			if (isStunned(world, entity)) {
				// out cold: whatever it was doing waits, but what it was keeping up is broken off
				if (orderSays(world, entity, 'channelling')) clearOrders(world, entity)
				halt(world, entity)
				cancelSwing(world, entity)
				continue
			}
			// a buff takes its orders (fear, charm, taunt): what it was told waits, and goes on once it lets go
			if ((entity.buffs.length || entity.has(controlled)) && steerControlled(world, entity, dt)) continue
			// in the air, on a leap or thrown, or dragged by a pull: what it was doing goes on when it is let go
			const dash = entity.get(dashing)
			if (dash && (dash.height || dash.pulled)) continue
			// a swing past calling off strikes first (`RuleSettings.combat.swingCommit`), and what it was told goes on in the same tick
			if (!dash && (landSwing(world, entity, dt) || !entity.alive)) continue
			// in the recovery after a blow (`AttackDef.recovery`): held, what it was told waits until it is over
			if (entity.get(fighting)?.recovery !== undefined) continue
			const order = entity.orders[0]
			if (!order) {
				if (!entity.hidden) idle(world, entity, dt)
				continue
			}
			try {
				runOrder(world, entity, order, dt)
			} catch (error) {
				// what the world says of errors (`World.caught`): it throws, or the order is taken off the unit
				world.caught(error, { kind: 'order', id: order.type, entity: entity.id })
				dropOrder(world, entity, order)
			}
		}
	}
}

/** Takes an order that threw off its unit, without asking the order anything more: it stands where it is */
function dropOrder(world: World, entity: Entity, order: Order): void {
	entity.removeOrder(order)
	if (entity.alive) halt(world, entity)
}

/** One tick of an order: started when it has not been, and taken off the queue when it is over */
export function runOrder(world: World, entity: Entity, order: Order, dt: number): void {
	const behavior = world.registry.order(order.type)
	if (!order.started) {
		order.started = true
		behavior.start?.(world, entity, order)
	}
	const status = behavior.update(world, entity, order, dt)
	if (status !== 'running' && entity.alive) completeOrder(world, entity, order)
}
