/**
 * How a player's own unit moves, as the host tells it to a screen that predicts it (`ConnectOptions.predict`): beside
 * the snapshots, with each of them, and to who asked for it alone (`predict`). What `predict.ts` goes on from
 */
import { isControlled, isStunned } from '#engine/abilities/buffs'
import { dashing } from '#engine/dashing'
import { type Entity, fighting, moving } from '#engine/entity'
import type { AgentState } from '#engine/navigation/navigation'
import { isCommitted } from '#engine/orders/queue'
import { attackTiming } from '#engine/stats'
import type { World } from '#engine/world'

/**
 * How one unit moves at a tick: where it is, how fast it goes and may go, and where to. What says nothing is left out
 *
 * @beta
 */
export interface UnitMotion {
	/** The unit's id */
	id: number
	/** Where it is, as x and z */
	at: [x: number, z: number]
	/** Its velocity, in cells a second, as x and z: none for one that stands */
	going?: [x: number, z: number]
	/** Which way it faces, in radians */
	facing: number
	/** How fast it may go now, in cells a second: slowed, hasted, 0 for one held to the ground */
	speed: number
	/** Where it walks to, for one on its way */
	goal?: [x: number, z: number]
	/** How near it is there: to the point, or to the edge of `target` */
	range?: number
	/** What it walks to, for one that walks to another */
	target?: number
	/** The next corner of its way, and the one after where there is one: the host's own, not the screen's guess at the way */
	way?: [x: number, z: number, nextX?: number, nextZ?: number]
	/** The way is round some who stand in it, and on to the goal from its end */
	round?: 1
	/** Where the next of its orders has it walk, once it is there */
	then?: [x: number, z: number]
	/** An order given now has to wait: it is stunned, casting, recovering from a blow, or someone else's for a while */
	deaf?: 1
	/** Something else moves it: it is on a rush, thrown or pulled */
	carried?: 1
	/** What it is swinging at: told to attack it, it stands and goes on */
	swings?: number
	/**
	 * Its swing is past calling off (`RuleSettings.combat.swingCommit`) from so many ticks on until so many: an order
	 * carried out in between waits for the later
	 */
	lands?: [from: number, until: number]
}

/**
 * What goes with a delta to a screen that predicts some of its units (`Delta.motion`)
 *
 * @beta
 */
export interface MotionReport {
	/** The last of the player's commands that was carried out, by its number (`seq`), and the tick it was done in */
	done?: [seq: number, tick: number]
	/** The units asked for, those that are alive and on the map */
	units: UnitMotion[]
}

const agent: AgentState = { x: 0, z: 0, vx: 0, vz: 0, cx: 0, cz: 0, nx: 0, nz: 0 }

/** Rounded for the wire: to a thousandth */
const short = (value: number): number => Math.round(value * 1000) / 1000

/** How a unit moves now, or nothing for one dead, inside something, or that does not move */
export function motionOf(world: World, entity: Entity): UnitMotion | undefined {
	const m = entity.get(moving)
	if (!m || !entity.alive || entity.hidden) return undefined
	const motion: UnitMotion = { id: entity.id, at: [short(entity.pos.x), short(entity.pos.z)], facing: short(entity.facing), speed: short(m.speed) }
	const { x, z } = entity.velocity
	if (Math.abs(x) + Math.abs(z) > 0.001) motion.going = [short(x), short(z)]
	if (m.status === 'moving') {
		const to = m.goalEntity ? m.navGoal : m.goal
		motion.goal = [short(to.x), short(to.z)]
		motion.range = short(m.range)
		if (m.goalEntity) motion.target = m.goalEntity
		if (m.detour) motion.round = 1
		if (world.nav.readAgent(entity.id, agent)) {
			motion.way = [short(agent.cx), short(agent.cz)]
			if (agent.nx !== agent.cx || agent.nz !== agent.cz) motion.way.push(short(agent.nx), short(agent.nz))
		}
		const next = entity.orders[1]
		if ((next?.type === 'move' || next?.type === 'attackMove') && next.init.point && !next.init.target)
			motion.then = [short(next.init.point.x), short(next.init.point.z)]
	}
	const recovering = entity.get(fighting)?.recovery !== undefined && !world.settings.combat.recoveryCancels(world, entity)
	if (entity.has(dashing)) motion.carried = 1
	if (motion.carried || recovering || isStunned(world, entity) || isCommitted(world, entity) || isControlled(world, entity)) motion.deaf = 1
	const combat = entity.get(fighting)
	if (combat && combat.swing > 0 && combat.swingTarget > 0) {
		motion.swings = combat.swingTarget
		const windup = attackTiming(world, entity, combat.weapon ?? 0).swing
		const commit = entity.def.attacks?.[combat.weapon ?? 0]?.onTheMove ? 0 : world.settings.combat.swingCommit(world, entity, windup)
		if (commit > 0) {
			const ticks = (seconds: number) => Math.ceil(seconds * world.tickRate - 1e-4)
			const until = ticks(combat.swing) - 1
			if (until > 0) motion.lands = [Math.max(ticks(combat.swing - commit), 0), until]
		}
	}
	return motion
}
