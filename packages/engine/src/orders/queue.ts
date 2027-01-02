import type { Entity, Order } from '#engine/entity'
import { orderSays } from './facts'
import type { OrderInit, OrderParams } from '#engine/registry'
import { disengage, isSwingCommitted } from '#engine/systems/combat'
import { halt, joinFormation } from '#engine/systems/movement'
import type { World } from '#engine/world'
import { fighting } from '../entity'
import { isControlled } from '#engine/abilities/buffs'

/** Classic RTS games cap queues as well. Mostly a guard against runaway shift-clicking */
export const MAX_QUEUED_ORDERS = 32

export function createOrder(world: World, init: OrderInit, groupId = 0): Order {
	return {
		id: world.newId(),
		type: init.type,
		init: orderParams(init),
		groupId,
		started: false,
		state: {}
	}
}

/**
 * What an order keeps of what it was given: its fields as plain data of its own (a point copied, not the command's),
 * those that are there alone, in one order (what a save and the determinism hash meet)
 */
function orderParams(init: OrderInit): OrderParams {
	const params: OrderParams = {}
	if (init.target !== undefined) params.target = init.target
	if (init.point) params.point = { x: init.point.x, z: init.point.z }
	if (init.to) params.to = { x: init.to.x, z: init.to.z }
	if (init.unitType !== undefined) params.unitType = init.unitType
	if (init.ability !== undefined) params.ability = init.ability
	if (init.item !== undefined) params.item = init.item
	if (init.facing !== undefined) params.facing = init.facing
	if (init.path !== undefined) params.path = init.path
	if (init.towards === 'first' || init.towards === 'last') params.towards = init.towards
	if (init.speedCap !== undefined && Number.isFinite(init.speedCap)) params.speedCap = init.speedCap
	if (init.faces !== undefined) params.faces = init.faces
	return params
}

function endOrder(world: World, entity: Entity, order: Order): void {
	if (order.started) world.registry.order(order.type).end?.(world, entity, order)
}

/** Back to a neutral stance between orders: not walking, not mid swing, free to be pushed. */
export function resetStance(world: World, entity: Entity): void {
	halt(world, entity)
	disengage(world, entity)
	if (entity.get(fighting)) {
		entity.get(fighting)!.autoTarget = 0
		entity.get(fighting)!.guard = null
	}
}

/** Drops everything the entity was doing */
export function clearOrders(world: World, entity: Entity): void {
	const current = entity.orders[0]
	entity.keepOrders()
	if (current) endOrder(world, entity, current)
	resetStance(world, entity)
}

/** Whether the entity is in the middle of something it cannot be called away from, like casting (`OrderBehavior.committed`) */
export const isCommitted = (world: World, entity: Entity) => orderSays(world, entity, 'committed')

/**
 * Drops what the entity was doing, as far as it lets itself be called away:
 * what it is committed to is finished first, only what was to come after is dropped.
 */
export function interrupt(world: World, entity: Entity): void {
	if (isCommitted(world, entity)) entity.keepOrders(1)
	else clearOrders(world, entity)
}

/**
 * Gives an order. Queued orders wait their turn, anything else replaces what the unit is doing,
 * or comes right after it when the unit is committed to it.
 */
export function giveOrder(world: World, entity: Entity, order: Order, queue = false): void {
	// a buff that takes its orders (`BuffDef.control`) has them for as long as it lasts: none is taken meanwhile
	if (entity.buffs.length && isControlled(world, entity)) return
	if (world.hooks.run('beforeOrder', { entity, order, queued: queue, rejected: false }).rejected) return
	world.wake(entity)
	if (entity.get(fighting)) entity.get(fighting)!.passive = false
	if (queue) {
		if (entity.orders.length < MAX_QUEUED_ORDERS) entity.addOrder(order)
		return
	}
	// told to attack what it was already swinging at, of its own accord or on the way somewhere: the swing goes on, and
	// is not called off on the way (nothing is said of it)
	const combat = entity.get(fighting)
	const same = combat && order.type === 'attack' && order.init.target !== undefined && combat.swingTarget === order.init.target
	// and so does one past calling off, whatever it is told but to hold or to cast: the order waits for the blow (`landSwing`)
	const swing = combat && (same || (order.type !== 'hold' && order.type !== 'cast' && isSwingCommitted(world, entity))) ? combat.swing : 0
	const swingTarget = combat?.swingTarget ?? 0
	if (combat && swing > 0) combat.swing = 0
	// in the recovery after a blow (`AttackDef.recovery`): the order waits it out, unless the rules let it cut it short
	if (combat?.recovery !== undefined && world.settings.combat.recoveryCancels(world, entity)) delete combat.recovery
	interrupt(world, entity)
	// told something else: of no formation, until the command says it is of one
	joinFormation(entity)
	entity.addOrder(order)
	if (combat && swing > 0) {
		combat.swing = swing
		combat.swingTarget = swingTarget
	}
}

/** Removes the order at the front of the queue once it finished */
export function completeOrder(world: World, entity: Entity, order: Order): void {
	endOrder(world, entity, order)
	entity.removeOrder(order)
	resetStance(world, entity)
}
