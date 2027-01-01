import { edgeDistance, type Entity, type EntityId, type Order } from '#engine/entity'
import type { Vec2 } from '#engine/math'
import type { OrderBehavior, OrderInits } from '#engine/registry'
import { statsOf } from '#engine/stats'
import { acquireInRange, bombard, canAttack, canSee, cancelSwing, disengage, engage, fireOnTheMove, searchTarget } from '#engine/systems/combat'
import { attackStat, groundAttack } from '#engine/attacks'
import { halt, isMovingTo, moveTo, moveToEntity, setAnchored } from '#engine/systems/movement'
import type { World } from '#engine/world'
import { engageWith, isBlocked, shun } from '#engine/engagement'
import { engineMessage } from '#engine/messages'
import { holdOff, waitBy, type WaitState } from '#engine/orders/waiting'
import { hypot } from '#engine/exactMath'
import { moving, fighting } from '../entity'

/**
 * What `hold` keeps in its order: what it is fighting, 0 for nothing
 *
 * @beta
 */
export interface HoldState {
	/** What it fights, 0 for nothing */
	target?: EntityId
}

/**
 * What `attack` keeps: whether it lost sight and walks to where it last saw its target, and whether it waits for room
 * by it (`WaitState`)
 *
 * @beta
 */
export interface AttackState extends WaitState {
	/** Walking to where it last saw its target */
	searching?: boolean
	/** Where it last saw it */
	lastSeen?: Vec2
}

/**
 * What walking to a point and fighting on the way keeps (`attackMove`, `attackPath`, `patrol`)
 *
 * @beta
 */
export interface AdvanceState extends WaitState {
	/** What it fights, 0 for nothing */
	target?: EntityId
	/** To walk on again once the fight is over */
	resume?: boolean
	/** The point it last set out for */
	heading?: Vec2
}

/**
 * What an order along a path keeps (`followPath`, `attackPath`): the bend it goes to next, and which way. Set as it starts
 *
 * @beta
 */
export interface AlongPath {
	/** The bend of the path it goes to next, by its place in the path */
	leg: number
	/** Which way along the path: towards its last point (1) or its first (-1) */
	step: 1 | -1
}

/**
 * What `patrol` keeps: its two ends and the one it goes to (set as it starts), and whether it found one out of reach
 *
 * @beta
 */
export interface PatrolState extends AdvanceState {
	/** The point it was sent to, and where it stood */
	ends: [Vec2, Vec2]
	/** Which of the two it goes to */
	leg: number
	/** It could not get to the other end */
	stuck?: boolean
}

/**
 * What `follow` keeps: the tick it last set out after its target
 *
 * @beta
 */
export interface FollowState {
	/** The tick it last set out after its target */
	tried?: number
}

/**
 * What `attackGround` keeps: whether it walked into range already
 *
 * @beta
 */
export interface AttackGroundState {
	/** It walked into range already */
	walked?: boolean
}

/** How close a unit gets to the unit or building it was sent to */
const FOLLOW_RANGE = 0.75

/** What a move remembers: what it shoots at on its way, with an attack that fires on the move (`AttackDef.onTheMove`) */
export interface MoveState {
	shooting?: number
}

export const moveOrder: OrderBehavior<MoveState, OrderInits['move']> = {
	type: 'move',
	formation: true,
	accepts: (_world, entity) => !!entity.get(moving),
	start(world, entity, order) {
		const target = world.get(order.init.target)
		// at its group's pace, where it goes together (GP1)
		const m = entity.get(moving)
		if (m) {
			m.cap = order.init.speedCap
			m.faces = order.init.faces
		}
		if (target) moveToEntity(world, entity, target, FOLLOW_RANGE)
		else if (order.init.point) moveTo(world, entity, order.init.point, { groupId: order.groupId, facing: order.init.facing })
	},
	update(world, entity, order, dt) {
		const m = entity.get(moving)!
		// an attack that fires on the move: what it passes, shot at as it goes
		if (entity.def.attacks?.some((attack) => attack.onTheMove)) order.state.shooting = fireOnTheMove(world, entity, order.state.shooting, dt)
		if (order.init.target) {
			const target = world.get(order.init.target)
			if (!target || target.hidden) return 'done'
			// a moving target is chased until caught up with, and that is the end of it
			if (m.status === 'moving') return 'running'
			return m.status === 'failed' ? 'failed' : 'done'
		}
		if (m.status === 'moving') return 'running'
		return m.status === 'failed' ? 'failed' : 'done'
	},
	end(world, entity, order) {
		if (order.state.shooting !== undefined) cancelSwing(world, entity)
		const m = entity.get(moving)
		if (m) {
			m.cap = undefined
			delete m.faces
		}
	}
}

/** Stand still and only fight what comes into range */
export const holdOrder: OrderBehavior<HoldState, OrderInits['hold']> = {
	type: 'hold',
	accepts: (_world, entity) => !!entity.get(moving),
	start(world, entity) {
		halt(world, entity)
		setAnchored(world, entity, true)
	},
	update(world, entity, order, dt) {
		if (!entity.def.attacks?.length) return 'running'
		const { state } = order
		const target = world.get(state.target)
		if (target) {
			if (engage(world, entity, target, dt, false) === 'attacking') return 'running'
			state.target = 0
		}
		if ((world.tick + entity.id) % 4 === 0) {
			const found = acquireInRange(world, entity)
			// claimed at once, so that others picking in the same tick count it
			if (found) engageWith(world, entity, found)
			state.target = found?.id ?? 0
		}
		return 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}

export const attackOrder: OrderBehavior<AttackState, OrderInits['attack']> = {
	type: 'attack',
	// waiting for room by its target, it makes way for others (`RuleSettings.movement.makesWay`)
	waiting: (order) => order.state.waiting === true,
	accepts(world, entity, init) {
		const target = world.get(init.target)
		return !!target && canAttack(world, entity, target, true)
	},
	start(world, _entity, order) {
		// a structure stays where it was seen: one remembered in the fog (the command accepts it) is walked to, not given up on
		const target = world.get(order.init.target)
		if (target?.isStructure) order.state.lastSeen = { x: target.pos.x, z: target.pos.z }
	},
	update(world, entity, order, dt) {
		const { state } = order
		const target = world.get(order.init.target)
		if (!target || !canAttack(world, entity, target, true)) return 'done'

		if (!canSee(world, entity, target)) {
			// lost sight: walk to where it was last seen, then give up
			const m = entity.get(moving)
			if (!m || !state.lastSeen) return 'done'
			if (!state.searching) {
				state.searching = true
				state.waiting = false
				state.meanwhile = 0
				state.spot = undefined
				disengage(world, entity)
				moveTo(world, entity, state.lastSeen)
				return 'running'
			}
			return m.status === 'moving' ? 'running' : 'done'
		}
		state.searching = false
		// every tick of every attacker: the point it has, written over (what walks to it takes a copy, `moveTo`)
		const seen = (state.lastSeen ??= { x: 0, z: 0 })
		seen.x = target.pos.x
		seen.z = target.pos.z

		// no room for it by its target, or no way there: it waits its turn, out of the way, instead of pushing in
		if (holdOff(world, entity, order, target, dt)) return 'running'
		const result = engage(world, entity, target, dt, !!entity.get(moving), true)
		return result === 'invalid' || result === 'outOfRange' ? 'done' : 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}

type Advance = 'fighting' | 'walking' | 'arrived' | 'failed'

/** The target the attacker let go of last and leaves alone for now (`shun`), while it is still there to fight */
function letGo(world: World, entity: Entity): Entity | undefined {
	const shunned = entity.get(fighting)?.shunned
	if (!shunned) return undefined
	for (let i = shunned.length - 1; i >= 0; i--) {
		const [id, until] = shunned[i]
		const target = until > world.time ? world.get(id) : undefined
		if (target?.alive && !target.hidden) return target
	}
	return undefined
}

/**
 * One tick of walking to a point and fighting everything met on the way.
 * What it needs to remember is kept in the state of the order.
 */
function advance(world: World, entity: Entity, order: Order<AdvanceState>, point: Vec2, dt: number): Advance {
	const { state } = order
	if (entity.def.attacks?.length) {
		const target = world.get(state.target)
		if (target) {
			const result = engage(world, entity, target, dt, true)
			const escaped = edgeDistance(entity, target) > world.settings.combat.acquisitionRange(world, entity) * 1.6
			// held up on the way to it (by its own, in a pass): something else, or on its way
			const blocked = result === 'chasing' && isBlocked(world, entity, target)
			if (result !== 'invalid' && !escaped && !blocked) return 'fighting'
			if (blocked) shun(world, entity, target)
			state.target = 0
			state.resume = true
			disengage(world, entity)
		}
		if (state.resume || (world.tick + entity.id) % 4 === 0) {
			const { target: found, passedOver: waiting } = searchTarget(world, entity)
			if (found) {
				state.waiting = false
				engageWith(world, entity, found)
				state.target = found.id
				state.resume = true
				return 'fighting'
			}
			// it let go of what it could not get at, and the fight is still on: it waits by it, out of the way, for a
			// spot or for its side to win, and does not walk on alone past it
			// it goes once to stand by the fight it let go of, out of the way of those in it (`waitBy`, as an attack waits);
			// stepping aside for others afterwards is left to go on
			if (waiting && !state.waiting) {
				const by = letGo(world, entity)
				if (by) waitBy(world, entity, order, by)
				else if (entity.get(moving)?.status === 'moving') halt(world, entity)
			}
			state.waiting = waiting
		}
		if (state.waiting) return 'fighting'
	}

	const m = entity.get(moving)!
	if (state.resume || !isMovingTo(entity, point)) {
		// on the way again after a fight, or on the way to somewhere else
		// compared by where it is, not by being the same object: order state has to come back the same from a save
		const heading = state.heading
		if (!state.resume && m.status !== 'moving' && heading?.x === point.x && heading.z === point.z) {
			// stuck in a crowd is not lost: it tries again, as long as there is a way there
			if (m.status === 'failed' && m.stuck) {
				moveTo(world, entity, point, { groupId: order.groupId, facing: order.init.facing })
				return 'walking'
			}
			return m.status === 'failed' ? 'failed' : 'arrived'
		}
		state.resume = false
		state.heading = { x: point.x, z: point.z }
		moveTo(world, entity, point, { groupId: order.groupId, facing: order.init.facing })
		return 'walking'
	}
	return 'walking'
}

/** Walk to a point, fighting everything met on the way */
export const attackMoveOrder: OrderBehavior<AdvanceState, OrderInits['attackMove']> = {
	type: 'attackMove',
	formation: true,
	waiting: (order) => order.state.waiting === true,
	accepts: (_world, entity, init) => !!entity.get(moving) && !!init.point,
	update(world, entity, order, dt) {
		const result = advance(world, entity, order, order.init.point!, dt)
		return result === 'arrived' ? 'done' : result === 'failed' ? 'failed' : 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}

/** The points of a path of the world's map, by name: none for a path it does not have */
const pathPoints = (world: World, name: string | undefined): readonly Vec2[] | undefined =>
	name === undefined ? undefined : world.map.paths.find((path) => path.name === name)?.points

/**
 * Where along a path a unit sets out from, and which way: away from the end it is nearer to, from the bend after the
 * stretch it stands by. What two sides sent along one lane from its two ends need: each goes towards the other
 */
function setOut(points: readonly Vec2[], at: Vec2, towards?: 'first' | 'last'): { leg: number; step: 1 | -1 } {
	const nearerFirst = hypot(at.x - points[0].x, at.z - points[0].z) <= hypot(at.x - points.at(-1)!.x, at.z - points.at(-1)!.z)
	const step = towards ? (towards === 'last' ? 1 : -1) : nearerFirst ? 1 : -1
	let nearest = 1
	let best = Infinity
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1]
		const b = points[i]
		const dx = b.x - a.x
		const dz = b.z - a.z
		const length = dx * dx + dz * dz
		const t = length > 0 ? Math.min(Math.max(((at.x - a.x) * dx + (at.z - a.z) * dz) / length, 0), 1) : 0
		const d = hypot(at.x - (a.x + dx * t), at.z - (a.z + dz * t))
		if (d < best) {
			best = d
			nearest = i
		}
	}
	// the bend ahead, the way it goes: the end of its stretch going forwards, the start of it going back
	return { leg: step === 1 ? nearest : nearest - 1, step }
}

/**
 * Walk along a path of the map, bend after bend, to its far end: away from the end it starts nearer to. Done there.
 * Nothing on the way stops it: a tower defense's invaders, a caravan. With `attackPath`, it fights its way instead
 *
 * @internal
 */
export const followPathOrder: OrderBehavior<AlongPath, OrderInits['followPath']> = {
	type: 'followPath',
	accepts: (world, entity, init) => !!entity.get(moving) && (pathPoints(world, init.path)?.length ?? 0) >= 2,
	start(world, entity, order) {
		const points = pathPoints(world, order.init.path)!
		Object.assign(order.state, setOut(points, entity.pos, order.init.towards))
		moveTo(world, entity, points[order.state.leg])
	},
	update(world, entity, order) {
		const points = pathPoints(world, order.init.path)
		if (!points) return 'failed'
		const { state } = order
		const status = entity.get(moving)!.status
		if (status === 'moving') return 'running'
		if (status === 'failed') {
			// pushed off its way by the crowd: on to the same bend again
			moveTo(world, entity, points[state.leg])
			return 'running'
		}
		state.leg += state.step
		if (state.leg < 0 || state.leg >= points.length) return 'done'
		moveTo(world, entity, points[state.leg])
		return 'running'
	}
}

/**
 * Go along a path of the map to its far end, fighting everything met on the way, as attack-move does to a point: a
 * lane's minions. Away from the end it starts nearer to; done at the other
 *
 * @internal
 */
export const attackPathOrder: OrderBehavior<AlongPath & AdvanceState, OrderInits['attackPath']> = {
	type: 'attackPath',
	waiting: (order) => order.state.waiting === true,
	accepts: (world, entity, init) => !!entity.get(moving) && (pathPoints(world, init.path)?.length ?? 0) >= 2,
	start(world, entity, order) {
		Object.assign(order.state, setOut(pathPoints(world, order.init.path)!, entity.pos, order.init.towards))
	},
	update(world, entity, order, dt) {
		const points = pathPoints(world, order.init.path)
		if (!points) return 'failed'
		const { state } = order
		const result = advance(world, entity, order, points[state.leg], dt)
		if (result === 'failed') return 'failed'
		if (result !== 'arrived') return 'running'
		state.leg += state.step
		if (state.leg < 0 || state.leg >= points.length) return 'done'
		// on to the next bend: what it remembered of the way to the last one is of no use
		state.heading = undefined
		return 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}

/**
 * Walk a path of the map back and forth, bend after bend, fighting everything met on the way, until told otherwise: a
 * patrol route (`MapObjectOrder`, a map's guard). From the end it starts nearer to, turned back at each end
 *
 * @internal
 */
export const patrolPathOrder: OrderBehavior<AlongPath & AdvanceState, OrderInits['patrolPath']> = {
	type: 'patrolPath',
	waiting: (order) => order.state.waiting === true,
	accepts: (world, entity, init) => !!entity.get(moving) && (pathPoints(world, init.path)?.length ?? 0) >= 2,
	start(world, entity, order) {
		Object.assign(order.state, setOut(pathPoints(world, order.init.path)!, entity.pos, order.init.towards))
	},
	update(world, entity, order, dt) {
		const points = pathPoints(world, order.init.path)
		if (!points) return 'failed'
		const { state } = order
		const result = advance(world, entity, order, points[state.leg], dt)
		if (result === 'failed') return 'failed'
		if (result !== 'arrived') return 'running'
		// at an end: back the other way
		if (state.leg + state.step < 0 || state.leg + state.step >= points.length) state.step = state.step === 1 ? -1 : 1
		state.leg += state.step
		state.heading = undefined
		return 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}

/** Walk back and forth between where the unit stands and a point, fighting everything met on the way, until told otherwise */
export const patrolOrder: OrderBehavior<PatrolState, OrderInits['patrol']> = {
	type: 'patrol',
	formation: true,
	accepts: (_world, entity, init) => !!entity.get(moving) && !!init.point,
	start(_world, entity, order) {
		order.state.ends = [
			{ x: order.init.point!.x, z: order.init.point!.z },
			{ x: entity.pos.x, z: entity.pos.z }
		]
		order.state.leg = 0
		// which way to look at the end only makes sense for one of the two
		order.init.facing = undefined
	},
	update(world, entity, order, dt) {
		const { state } = order
		const result = advance(world, entity, order, state.ends[state.leg], dt)
		if (result === 'arrived') state.leg = 1 - state.leg
		else if (result === 'failed') {
			// cannot get there: the other end then, and give up when that is out of reach as well
			if (state.stuck) return 'failed'
			state.stuck = true
			state.leg = 1 - state.leg
		} else if (result === 'walking' && entity.get(moving)!.stalledTime === 0) state.stuck = false
		return 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}

/** How far behind a unit stays that follows another */
export const FOLLOW_DISTANCE = 1.2
/** And how far the other one has to get away before it starts walking again */
const FOLLOW_SLACK = 1.5

/** Stay with a unit wherever it goes, for as long as it lives */
export const followOrder: OrderBehavior<FollowState, OrderInits['follow']> = {
	type: 'follow',
	accepts(world, entity, init) {
		const target = world.get(init.target)
		return !!entity.get(moving) && !!target && target !== entity && !!target.get(moving)
	},
	update(world, entity, order) {
		const target = world.get(order.init.target)
		if (!target) return 'done'
		// inside something: wait in front of it
		if (target.hidden) return 'running'
		if (!world.areAllies(entity.owner, target.owner) && !canSee(world, entity, target)) return 'done'
		const m = entity.get(moving)!
		const away = edgeDistance(entity, target)
		if (m.status === 'moving') return 'running'
		if (away > FOLLOW_DISTANCE + FOLLOW_SLACK) {
			if (m.status === 'failed' && order.state.tried === world.tick - 1) return 'failed'
			order.state.tried = world.tick
			moveToEntity(world, entity, target, FOLLOW_DISTANCE)
		}
		return 'running'
	}
}

/** Attack a spot on the ground, or what stands there, until told otherwise. For attacks that hit an area */
export const attackGroundOrder: OrderBehavior<AttackGroundState, OrderInits['attackGround']> = {
	type: 'attackGround',
	accepts(world, entity, init) {
		if (groundAttack(entity.def) < 0 || !entity.get(fighting)) return false
		return !!init.point || !!world.get(init.target)
	},
	start(world, _entity, order) {
		const target = world.get(order.init.target)
		if (target) order.init.point = { x: target.pos.x, z: target.pos.z }
	},
	update(world, entity, order, dt) {
		const { state } = order
		const point = order.init.point!
		// aimed at something: that is gone at some point
		if (order.init.target && !world.get(order.init.target)) return 'done'
		if (bombard(world, entity, point, dt) === 'attacking') return 'running'

		const m = entity.get(moving)
		if (!m) return 'failed'
		if (m.status === 'moving') return 'running'
		if (state.walked) {
			world.message(entity.owner, engineMessage('cannotReach'))
			return 'failed'
		}
		state.walked = true
		disengage(world, entity)
		const range = attackStat(statsOf(world, entity), entity.def.attacks?.[groundAttack(entity.def)], 'range') + entity.def.radius
		// no closer than it has to, but close enough to be in range for sure
		moveTo(world, entity, point, { range: Math.max(range - 0.6, 0.2) })
		return 'running'
	},
	end(world, entity) {
		disengage(world, entity)
	}
}
