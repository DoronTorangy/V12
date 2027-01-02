/*
 * Waiting for room at a fight: an attacker that closes in on a target with no room left for it, or no way to it through
 * its own, does not push into the backs of those fighting it. It stands just behind them on its own side, out of the
 * way (it makes way for others: `OrderBehavior.waiting`), hits what else comes into its reach, and goes in again as a
 * place by the target frees up. `attack` waits so; a game's own order that fights can too
 */
import { edgeDistance, type Entity, type EntityId, fighting, moving, type Order } from '#engine/entity'
import type { Vec2 } from '#engine/math'
import type { World } from '#engine/world'
import { acquireInRange, cancelSwing, engage, STRUCTURE_REACH } from '#engine/systems/combat'
import { halt, moveTo, setAnchored } from '#engine/systems/movement'
import { anchoredInWay, engageWith, freeSpot, isBlocked, isCrowded, queuePoint, release, ringSpot, takeSpot } from '#engine/engagement'
import { rangeAgainst } from '#engine/attacks'
import { atan2, hypot } from '#engine/exactMath'

/**
 * What an order that waits for room at its target keeps (`holdOff`): `attack`'s, and a game's own
 *
 * @beta
 */
export interface WaitState {
	/** Waiting by its target for room there, out of the way of those fighting it */
	waiting?: boolean
	/** What it hits while it waits, 0 for nothing: the target it was told to attack is still its order's */
	meanwhile?: EntityId
	/** Where it goes in to by a building, once a place there is free */
	spot?: Vec2
	/** The time it gives itself to get there, from the world's start (`World.time`): past it, it waits again */
	until?: number
	/** Whether it has looked, once, for anchored allies between it and its place at the target */
	looked?: boolean
}

/** How often, in ticks, a waiting attacker looks for a place by its target and for something in reach */
const LOOK_EVERY = 4

/** Whether the attacker is still on its way to the target: not in reach of it, nor swinging at it */
function closingIn(world: World, entity: Entity, target: Entity): boolean {
	const combat = entity.get(fighting)
	if (combat && combat.swing > 0 && combat.swingTarget === target.id) return false
	return edgeDistance(entity, target) > rangeAgainst(world, entity, target) + (target.isStructure ? STRUCTURE_REACH : 0)
}

/**
 * Has the attacker let go of the target and wait for room by it (`queuePoint`): no spot held there, no swing, walking
 * out of the way of those fighting it to stand. What `holdOff` does when there is no room or no way; a game's own
 * order may call it as it likes
 *
 * @beta
 */
export function waitBy(world: World, entity: Entity, order: Order<WaitState>, target: Entity): void {
	const { state } = order
	state.waiting = true
	state.spot = undefined
	state.until = undefined
	state.meanwhile = 0
	cancelSwing(world, entity)
	release(entity, world)
	const m = entity.get(moving)
	if (!m) return
	setAnchored(world, entity, false)
	// round the ring towards a place it can go in to, or just behind those fighting on its own side
	const point = roundPoint(world, entity, target) ?? queuePoint(world, entity, target)
	if (hypot(point.x - entity.pos.x, point.z - entity.pos.z) > 0.5) moveTo(world, entity, point)
	else halt(world, entity)
}

/**
 * Goes in to the free place by the target: to its spot around a unit, by `engage`; to the place by a building, walked
 * to. True while it walks there
 */
function goIn(world: World, entity: Entity, order: Order<WaitState>, target: Entity, spot: Vec2): boolean {
	const { state } = order
	state.waiting = false
	if (state.meanwhile) {
		cancelSwing(world, entity)
		state.meanwhile = 0
	}
	release(entity, world)
	engageWith(world, entity, target)
	if (entity.flying) return false
	if (target.def.footprint && closingIn(world, entity, target)) {
		state.spot = { x: spot.x, z: spot.z }
		// as long as the walk would take at half its speed, and the game's patience with a chase that stalls
		const speed = Math.max(entity.get(moving)?.speed ?? 0, 0.5)
		const away = hypot(spot.x - entity.pos.x, spot.z - entity.pos.z)
		state.until = world.time + (away * 2) / speed + world.settings.combat.giveUpChase(world, entity, target)
		moveTo(world, entity, state.spot)
		return true
	}
	// its spot there is the free one it found ('+ 0': no -0, which a save writes as 0)
	takeSpot(world, entity, target, atan2(spot.x - target.pos.x, spot.z - target.pos.z) + 0)
	return false
}

/** Hits what else is in its reach while it waits, as long as it can: what has room for it, its order's target aside */
function hitMeanwhile(world: World, entity: Entity, order: Order<WaitState>, target: Entity, dt: number): void {
	const { state } = order
	const other = state.meanwhile ? world.get(state.meanwhile) : undefined
	if (other) {
		if (engage(world, entity, other, dt, false) === 'attacking') return
		// out of reach, or gone: let be, and free to be asked aside again
		state.meanwhile = 0
		setAnchored(world, entity, false)
	}
	if ((world.tick + entity.id) % LOOK_EVERY !== 0 || !entity.def.attacks?.length) return
	const found = acquireInRange(world, entity)
	if (!found || found === target || isCrowded(world, found, entity)) return
	state.meanwhile = found.id
	// claimed at once, so that others picking in the same tick count it
	engageWith(world, entity, found)
}

/**
 * One tick of an attacker that may have to wait for room at the target it was told to fight, called before `engage`.
 * Closing in on a target with no room left for one like it (`isCrowded`), or held up on the way past the game's
 * patience (`isBlocked`), it waits (`waitBy`): just behind those fighting it, on its own side, making way for others,
 * hitting what else comes into its reach without letting go of its target. Every fourth tick it asks for a free place
 * by the target (`freeSpot`) and, given one, goes in again. True while it holds off: the caller does not engage this
 * tick; false when it is to fight as ever
 *
 * @beta
 */
export function holdOff(world: World, entity: Entity, order: Order<WaitState>, target: Entity, dt: number): boolean {
	const m = entity.get(moving)
	// what does not walk does not wait: it fights from where it is or not at all
	if (!m) return false
	// nor one that goes straight in (`RuleSettings.combat.straightIn`): it takes no turns
	if (world.settings.combat.straightIn(world, entity)) return false
	const { state } = order
	if (state.spot) {
		// on its way in to a free place by a building: there, in reach, or stopped, it fights as ever
		if (m.status !== 'moving' || !closingIn(world, entity, target)) {
			state.spot = undefined
			state.until = undefined
			return false
		}
		// held up on the way, past the time it gave itself: back to wait
		if (world.time > (state.until ?? 0)) waitBy(world, entity, order, target)
		return true
	}
	if (!state.waiting) {
		if (!closingIn(world, entity, target)) return false
		if (!isCrowded(world, target, entity) && !isBlocked(world, entity, target)) {
			// its side of the target held by those anchored in the fight: once, it trades its place for one it can get to
			if (state.looked || (world.tick + entity.id) % LOOK_EVERY !== 0) return false
			state.looked = true
			if (!anchoredInWay(world, entity, target)) return false
		}
		waitBy(world, entity, order, target)
		return true
	}
	if ((world.tick + entity.id) % LOOK_EVERY === 0) {
		// in reach where it stands, with room for it: in it goes from there
		const spot = closingIn(world, entity, target) ? freeSpot(world, entity, target) : isCrowded(world, target, entity) ? undefined : entity.pos
		if (spot) return goIn(world, entity, order, target, spot)
		// standing, or all but at the waypoint it walks to: on to the next
		if (!state.meanwhile && (m.status !== 'moving' || (m.goalEntity === 0 && hypot(m.goal.x - entity.pos.x, m.goal.z - entity.pos.z) < 1)))
			goRound(world, entity, target)
	}
	hitMeanwhile(world, entity, order, target, dt)
	return true
}

/** The most a waiting attacker goes round its target at a time, as an angle: a waypoint every 45 degrees, outside those fighting it */
const ROUND_STEP = Math.PI / 4

/**
 * The next waypoint for a waiting attacker, round a unit towards the nearest free place by angle that it can go in to
 * from outside those fighting it (`ringSpot`): at queue distance, at most 45 degrees round from where it is. After a
 * target that walked off, where it waits now. None when there is no place, or it is at the angle of it already (it goes
 * in from there once its way is clear), or for a building (the way round is the navigation's)
 */
function roundPoint(world: World, entity: Entity, target: Entity): Vec2 | undefined {
	if (target.isStructure) return undefined
	const away = hypot(entity.pos.x - target.pos.x, entity.pos.z - target.pos.z)
	if (away > world.settings.combat.queueDistance(world, entity, target) + 2) return queuePoint(world, entity, target)
	const spot = ringSpot(world, entity, target)
	if (!spot) return undefined
	const from = atan2(entity.pos.x - target.pos.x, entity.pos.z - target.pos.z)
	let turn = atan2(spot.x - target.pos.x, spot.z - target.pos.z) - from
	if (turn > Math.PI) turn -= Math.PI * 2
	else if (turn < -Math.PI) turn += Math.PI * 2
	if (Math.abs(turn) < 0.05) return undefined
	return queuePoint(world, entity, target, from + Math.min(Math.max(turn, -ROUND_STEP), ROUND_STEP))
}

/** Has a waiting attacker that stands still, or is all but at its waypoint, walk on round the ring (`roundPoint`) */
function goRound(world: World, entity: Entity, target: Entity): void {
	const point = roundPoint(world, entity, target)
	if (point && hypot(point.x - entity.pos.x, point.z - entity.pos.z) > 0.5) moveTo(world, entity, point)
}
