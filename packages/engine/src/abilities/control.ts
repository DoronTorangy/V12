/**
 * Crowd control that takes a unit's orders (E2E-PLAN AB5): a buff's `control` (`fear`, `charm`, `taunt`, or code) steers
 * its carrier every tick in place of its orders, which wait as they do through a stun and go on after; new orders are
 * refused while it lasts (`giveOrder`). Run by the order system (`systems/orders.ts`)
 */
import type { BuffControl, ControlKind } from '#engine/defs'
import { defineComponent } from '#engine/components'
import { type Entity, edgeDistance, fighting, moving } from '#engine/entity'
import { cos, hypot, sin } from '#engine/exactMath'
import { orderSays } from '#engine/orders/facts'
import { clearOrders, resetStance } from '#engine/orders/queue'
import { canAttack, engage } from '#engine/systems/combat'
import { halt, moveTo, moveToEntity } from '#engine/systems/movement'
import type { World } from '#engine/world'
import { controlOf } from './buffs'

/**
 * A unit a buff's control holds (`BuffDef.control`): the buff, and who put it on. Set the first tick it holds it, and
 * taken off the first tick after, as what it was told goes on. Saved with the unit, told to everyone who sees it
 *
 * @beta
 */
export const controlled = defineComponent<{ buff: string; source: number }>({ id: 'core.controlled', replicate: 'everyone' })

/** How far ahead of itself a frightened unit runs, each time it looks where to */
const FLEE_STEP = 4
/** Ticks between two looks where to run, or to walk after whom it is charmed by */
const RETHINK = 8
/** How close a charmed unit comes to who charmed it */
const CHARMED_RANGE = 0.5

/**
 * One tick of a unit under a control: the first, what it was doing is put off (a channel broken off, the rest to start
 * over after); then it does what the control says. False when nothing controls it, after it let go of one
 */
export function steerControlled(world: World, entity: Entity, dt: number): boolean {
	const instance = entity.buffs.length ? controlOf(world, entity) : undefined
	const held = entity.get(controlled)
	if (!instance) {
		if (held) release(world, entity)
		return false
	}
	if (!held || held.buff !== instance.id || held.source !== instance.source) {
		if (!held) putOff(world, entity)
		entity.set(controlled, { buff: instance.id, source: instance.source })
	}
	const source = world.get(instance.source)
	const control = world.registry.buff(instance.id).control!
	if (typeof control === 'function') (control as BuffControl)(world, entity, instance, dt, source?.alive ? source : undefined)
	else steer(world, entity, control, source?.alive ? source : undefined, dt)
	return true
}

/** What it was doing waits: a channel is broken off, the rest starts over once the control lets go */
function putOff(world: World, entity: Entity): void {
	if (orderSays(world, entity, 'channelling')) {
		clearOrders(world, entity)
		return
	}
	const order = entity.orders[0]
	if (order?.started) {
		world.registry.order(order.type).end?.(world, entity, order)
		order.started = false
	}
	resetStance(world, entity)
}

/** The control let go: it stands, and what it was told starts over */
function release(world: World, entity: Entity): void {
	entity.remove(controlled)
	resetStance(world, entity)
}

function steer(world: World, entity: Entity, kind: ControlKind, source: Entity | undefined, dt: number): void {
	const m = entity.get(moving)
	if (kind === 'taunt') {
		if (!source) return halt(world, entity)
		// at who taunted it, with what it has; walking up to them where it cannot strike them
		if (entity.get(fighting) && canAttack(world, entity, source, true)) {
			engage(world, entity, source, dt, !!m, true)
			return
		}
		if (m) moveToEntity(world, entity, source, CHARMED_RANGE)
		return
	}
	if (!m) return
	const rethink = m.status !== 'moving' || (world.tick + entity.id) % RETHINK === 0
	if (kind === 'charm') {
		if (!source) return halt(world, entity)
		if (edgeDistance(entity, source) > CHARMED_RANGE && rethink) moveToEntity(world, entity, source, CHARMED_RANGE)
		return
	}
	// fear: away from who frightened it, the way it faces when there is nobody to run from
	if (!rethink) return
	let dx = source ? entity.pos.x - source.pos.x : sin(entity.facing)
	let dz = source ? entity.pos.z - source.pos.z : cos(entity.facing)
	const length = hypot(dx, dz)
	if (length < 1e-6) {
		dx = sin(entity.facing)
		dz = cos(entity.facing)
	} else {
		dx /= length
		dz /= length
	}
	const aim = { x: entity.pos.x + dx * FLEE_STEP, z: entity.pos.z + dz * FLEE_STEP }
	const spot = (entity.flying ? world.air : world.nav).closestPoint(aim, FLEE_STEP) ?? aim
	moveTo(world, entity, spot)
}

/** Whether a control buff (`BuffDef.control`) holds its carrier as its id says: the words there are */
export const CONTROL_KINDS: readonly ControlKind[] = ['fear', 'charm', 'taunt']
