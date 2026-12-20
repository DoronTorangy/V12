import { boarded, entityDied, unloaded } from '#engine/engineEvents'
import { defineComponent } from './components'
import { defineListener } from './events'
import { edgeDistance, type Entity, moving } from './entity'
import type { Vec2 } from './math'
import type { OrderBehavior, OrderInits, System } from './registry'
import { defineHook, type HookDef } from './hooks'
import { invalidateStats } from './stats'
import { halt, moveTo, moveToEntity } from './systems/movement'
import type { World } from './world'
import { cos, hypot, sin } from './exactMath'
import { createOrder, giveOrder } from './orders/queue'

/**
 * What a transport carries, and whether it is near enough the land to let them out: kept for its side to see, the
 * card's unload button reads it (see `UnitTypeDef.transport`)
 *
 * @beta
 */
export interface Cargo {
	/** Ids of the units inside the transport */
	passengers: number[]
	/** There is land within reach to let them out on */
	ashore: boolean
}

/**
 * The component holding a transport's passengers, replicated to allies; set on spawn for types with `transport`
 *
 * @beta
 */
export const cargo = defineComponent<Cargo>({ id: 'core.cargo', replicate: 'allies',
	// a hold, empty, for what carries: what the transports' system goes through (OB5)
	onSpawn: (entity) => {
		if (entity.def.transport) entity.set(cargo, { passengers: [], ashore: false })
	} })

/**
 * How far from its edge a transport reaches to take someone in, and to let them out on the land
 *
 * @internal
 */
export const BOARD_REACH = 1.5
/**
 * How far from its edge a transport reaches to let passengers out onto land, in world units
 *
 * @internal
 */
export const UNLOAD_REACH = 3.5
/** How much further a boat reaches: the walkable bank stops short of the deep water it floats on */
const SHORE_GAP = 2.5

/** How far from its edge a transport takes someone in */
const boardReach = (transport: Entity) => BOARD_REACH + (transport.def.naval ? SHORE_GAP : 0)

const passengersOf = (transport: Entity): number[] => transport.get(cargo)?.passengers ?? []

/**
 * How many more a transport has room for
 *
 * @beta
 */
export function roomIn(transport: Entity): number {
	const capacity = transport.def.transport?.capacity ?? 0
	return Math.max(capacity - passengersOf(transport).length, 0)
}

/**
 * Whether a unit can get into a transport: one of its side's that has room, and a unit that walks. What flies, what
 * sails and what carries others do not get in
 *
 * @beta
 */
export function canBoard(world: World, passenger: Entity, transport: Entity): boolean {
	if (passenger === transport || !transport.def.transport || !transport.alive || passenger.hidden) return false
	if (passenger.def.kind !== 'unit' || !passenger.get(moving) || passenger.flying || passenger.def.naval || passenger.def.transport) return false
	if (!world.areAllies(passenger.owner, transport.owner)) return false
	const takes = transport.def.transport.takes
	if (takes && !takes(passenger.def)) return false
	return roomIn(transport) > 0
}

/**
 * Puts a unit into a transport at once, wherever the two are. False when it cannot get in
 *
 * @beta
 */
export function board(world: World, passenger: Entity, transport: Entity): boolean {
	if (!canBoard(world, passenger, transport)) return false
	halt(world, passenger)
	world.setHidden(passenger, true)
	transport.set(cargo, { passengers: [...passengersOf(transport), passenger.id], ashore: transport.get(cargo)?.ashore ?? false })
	// one more inside: an armed garrison hits harder
	invalidateStats(world, transport)
	world.events.emit(boarded, { passenger, transport })
	return true
}

/**
 * The land nearest a point, within reach of it: where what is carried gets out. Nothing out on open water
 *
 * @internal
 */
export function shoreNear(world: World, at: Vec2, reach = UNLOAD_REACH): Vec2 | null {
	return world.nav.closestPoint(at, reach)
}

/**
 * Lets out what a transport carries, on the land nearest it (or nearest `near`, within reach of the transport), spread
 * around it. How many got out: none when there is no land in reach
 *
 * @beta
 */
export function unload(world: World, transport: Entity, near?: Vec2): number {
	const passengers = passengersOf(transport)
	if (!passengers.length) return 0
	const reach = UNLOAD_REACH + transport.def.radius
	const land =
		(near && hypot(near.x - transport.pos.x, near.z - transport.pos.z) <= reach ? shoreNear(world, near, 2) : null) ??
		shoreNear(world, transport.pos, reach)
	if (!land) return 0
	let out = 0
	passengers.forEach((id, i) => {
		const passenger = world.entities.get(id)
		if (!passenger) return
		// a ring around where they come ashore, so they do not all stand on one spot
		const turn = (i / Math.max(passengers.length, 1)) * Math.PI * 2
		const spread = i === 0 ? 0 : 0.9 + Math.floor(i / 6) * 0.8
		world.setHidden(passenger, false, { x: land.x + cos(turn) * spread, z: land.z + sin(turn) * spread })
		world.events.emit(unloaded, { passenger, transport })
		out++
	})
	transport.set(cargo, { passengers: [], ashore: true })
	invalidateStats(world, transport)
	return out
}

/**
 * What `board` keeps: the tick it last set out for its transport
 *
 * @beta
 */
export interface BoardState {
	/** The tick it last set out for its transport */
	tried?: number
}

/**
 * What `unload` keeps: whether it set its passengers down already
 *
 * @beta
 */
export interface UnloadState {
	/** It set them down already */
	sent?: boolean
}

/**
 * Getting into a transport: the unit walks to it, as near as the land goes when it is on the water, and gets in once
 * it is within reach. Done when it is in; failed when there is no room, or no way to it
 *
 * @internal
 */
export const boardOrder: OrderBehavior<BoardState, OrderInits['board']> = {
	type: 'board',
	accepts(world, entity, init) {
		const transport = world.get(init.target)
		return !!transport && canBoard(world, entity, transport)
	},
	update(world, entity, order) {
		const transport = world.get(order.init.target)
		if (!transport || !canBoard(world, entity, transport)) return 'failed'
		if (edgeDistance(entity, transport) <= boardReach(transport)) return board(world, entity, transport) ? 'done' : 'failed'
		const m = entity.get(moving)!
		if (m.status === 'moving') return 'running'
		if (m.status === 'failed' && order.state.tried === world.tick - 1) return 'failed'
		order.state.tried = world.tick
		// a boat out on the water: to the shore nearest it
		if (transport.def.naval) {
			const shore = shoreNear(world, transport.pos, transport.def.radius + boardReach(transport) + 4)
			if (!shore) return 'failed'
			if (hypot(shore.x - entity.pos.x, shore.z - entity.pos.z) < 0.5) return 'failed'
			moveTo(world, entity, shore)
		} else moveToEntity(world, entity, transport, BOARD_REACH * 0.5)
		return 'running'
	}
}

/**
 * What `load` keeps: the tick it last set out for its passenger, and where it was then
 *
 * @beta
 */
export interface LoadState {
	/** The tick it last set out for its passenger */
	tried?: number
	/** Where it was when it last set out */
	from?: Vec2
}

/**
 * Taking a unit in, from the transport's side: it goes to the unit and takes it in once it is within reach. A boat
 * goes as near as the water does; when it can get no nearer, a passenger of its own side is told to come aboard
 * (`board`), and that is done. Failed when there is no room, or the unit cannot get in
 *
 * @internal
 */
export const loadOrder: OrderBehavior<LoadState, OrderInits['load']> = {
	type: 'load',
	accepts(world, entity, init) {
		const passenger = world.get(init.target)
		return !!passenger && canBoard(world, passenger, entity)
	},
	update(world, entity, order) {
		const passenger = world.get(order.init.target)
		if (!passenger || !canBoard(world, passenger, entity)) return 'failed'
		if (edgeDistance(entity, passenger) <= boardReach(entity)) return board(world, passenger, entity) ? 'done' : 'failed'
		const m = entity.get(moving)
		if (!m) return 'failed'
		if (m.status === 'moving') return 'running'
		const from = order.state.from
		// stopped where it stopped last time: it gets no nearer
		if (order.state.tried !== undefined && from && hypot(from.x - entity.pos.x, from.z - entity.pos.z) < 0.5) {
			if (!entity.def.naval || passenger.owner !== entity.owner) return 'failed'
			giveOrder(world, passenger, createOrder(world, { type: 'board', target: entity.id }))
			return 'done'
		}
		order.state.tried = world.tick
		order.state.from = { x: entity.pos.x, z: entity.pos.z }
		moveToEntity(world, entity, passenger, BOARD_REACH * 0.5)
		return 'running'
	}
}

/**
 * Letting out what a transport carries: where it is, when there is land in reach; or at a point, sailing (or driving)
 * as near it as it goes first, and letting them out on the land nearest it. Failed when there is no land to let them
 * out on
 *
 * @internal
 */
export const unloadOrder: OrderBehavior<UnloadState, OrderInits['unload']> = {
	type: 'unload',
	accepts(_world, entity) {
		return !!entity.def.transport && passengersOf(entity).length > 0
	},
	update(world, entity, order) {
		if (!passengersOf(entity).length) return 'done'
		const point = order.init.point
		if (!point || !entity.get(moving)) return unload(world, entity) ? 'done' : 'failed'
		if (hypot(point.x - entity.pos.x, point.z - entity.pos.z) <= UNLOAD_REACH + entity.def.radius)
			return unload(world, entity, point) ? 'done' : 'failed'
		const m = entity.get(moving)!
		if (m.status === 'moving') return 'running'
		if (order.state.sent) return unload(world, entity, point) ? 'done' : 'failed'
		order.state.sent = true
		moveTo(world, entity, point)
		return 'running'
	}
}

/** Keeps each transport's word of whether it is near the land, for its card. A few times a second */
export const transportSystem: System = {
	name: 'transports',
	phase: 'cleanup',
	every: 6,
	// only what carries (given its hold as it is made: `World.spawn`, `morph`), not every unit and tree (OB5)
	over: cargo,
	each(world, entity) {
		if (!entity.def.transport || !entity.alive || entity.scenery) return
		const held = entity.get(cargo)!
		const ashore = !!shoreNear(world, entity.pos, UNLOAD_REACH + entity.def.radius)
		if (held.ashore !== ashore) entity.set(cargo, { passengers: held.passengers, ashore })
		// what got out some other way, or is gone
		if (held.passengers.some((id) => !world.entities.get(id)?.hidden)) {
			entity.set(cargo, { passengers: held.passengers.filter((id) => world.entities.get(id)?.hidden), ashore })
		}
	}
}

/** A transport that dies takes down what it carries with it: a boat. A building that falls lets them out */
export const transportSank = defineListener({
	id: 'core.transportSank',
	event: entityDied,
	run(world, { entity, killer }) {
		if (entity.isStructure) {
			unload(world, entity)
			return
		}
		for (const id of passengersOf(entity)) {
			const passenger = world.entities.get(id)
			if (passenger?.alive) world.kill(passenger, killer)
		}
	}
})

/**
 * An armed garrison (`transport.armed`): it attacks only while someone is inside, and each one inside adds to its attack
 * damage
 *
 * @internal
 */
export const garrisonHooks: HookDef[] = [
	defineHook({
		hook: 'canAttack',
		id: 'emptyGarrison',
		run(_world, event) {
			if (!event.cancelled && event.attacker.def.transport?.armed !== undefined && !passengersOf(event.attacker).length) event.cancelled = true
		}
	}),
	defineHook({
		hook: 'stats',
		id: 'garrisonDamage',
		run(world, { entity, add }) {
			const armed = entity.def.transport?.armed
			const inside = armed === undefined ? [] : passengersOf(entity)
			if (!inside.length) return
			// as declared, so much for each; or as the game works it out, from who is inside
			if (typeof armed === 'function') {
				const passengers = inside.map((id) => world.entities.get(id)).filter((passenger): passenger is Entity => !!passenger)
				add({ stats: { attackDamage: armed(world, entity, passengers) } })
			} else if (armed) add({ stats: { attackDamage: armed } }, inside.length)
		}
	})
]
