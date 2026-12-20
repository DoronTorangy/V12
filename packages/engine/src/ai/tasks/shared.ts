/**
 * What the kit's tasks share (design review B10): where a task's data says it goes, what is fighting near a place, how a
 * fight is gone to and watched, a way round, a walk's end
 */
import { distSq, type Vec2 } from '#engine/math'
import type { Brain } from '../brain'
import { point, where } from '../geometry'
import { FIGHT_REACH } from '../reach'
import type { Squad } from '../squads'
import type { TaskDone, TaskState } from '../task'
import type { UnitSet } from '../view'

/** How near the place it was sent to a squad is there */
export const ARRIVE = 8
/** How near a place of its round a patrol is there, and a little more for each of its units (they stand round it) */
export const PATROL_ARRIVE = 4
/** How near the place it was sent to look at a scout that stopped short is as near as the ground lets it: further is stuck */
export const SCOUT_NEAR = 16

/**
 * What a task that fights somewhere is given (`attack`, `harass`, `creep`): a place, or a target (an entity, as it
 * goes), a way round their army (`avoid: 'army'`) or by a place (`via`)
 *
 * @beta
 */
export type FightData = {
	at?: Vec2
	target?: number
	avoid?: 'army' | false
	via?: Vec2
}

/**
 * What a task that fights remembers: its way round, and the worker it hunts (`harass`)
 *
 * @beta
 */
export type FightMemory = {
	routed?: boolean
	waypoints?: Vec2[]
	prey?: number
}

/** Where a task's data says it goes: its target where it is in sight, else its place */
export function placeOf(ai: Brain, state: TaskState<FightData, FightMemory>): Vec2 | undefined {
	const target = typeof state.data.target === 'number' ? ai.view.byId(state.data.target) : undefined
	if (target) return point(target)
	return state.data.at
}

/** Whether a place is on the map */
export function onMap(ai: Brain, at: Vec2): boolean {
	const { width, depth } = ai.session.terrain
	return at.x >= 0 && at.z >= 0 && at.x < width && at.z < depth
}

/** What is hostile and alive near a place: what a squad there fights */
export function foesNear(ai: Brain, at: Vec2, radius = FIGHT_REACH): UnitSet {
	return ai.view.hostile.alive().near(at, radius)
}

/**
 * Sets a task on its way to fight at its place: by the waypoints of a way round (`avoid`) where there are any, walking
 * them, then attack-moving there; else attack-moving, or attacking its target
 */
export function goFight(ai: Brain, squad: Squad, state: TaskState<FightData, FightMemory>): void {
	const at = placeOf(ai, state)
	if (!at) return
	state.phase = 'going'
	state.phaseSince = ai.tick
	const waypoints = state.memory.waypoints ?? []
	const target = inSight(ai, state)
	const units = squad.data.units
	if (waypoints.length) {
		// a waypoint already passed is not gone back to: the squad goes on from the next
		const middle = squad.centre()
		const next = middle ? waypoints.findIndex((each) => distSq(each, middle) > ARRIVE * ARRIVE) : 0
		const left = next < 0 ? [] : waypoints.slice(next)
		left.forEach((each, i) => squad.order({ type: 'move', point: each }, units, i > 0))
		if (left.length) {
			squad.fight(at, units, target, true)
			return
		}
	}
	squad.fight(at, units, target)
}

/**
 * Watches a squad on its way to fight or fighting: done once there with nothing left to fight, or once its target is
 * gone; the units that stand idle short of it sent again
 */
export function watchFight(ai: Brain, squad: Squad, state: TaskState<FightData, FightMemory>): void {
	const target = typeof state.data.target === 'number' ? state.data.target : undefined
	if (target !== undefined && !ai.view.byId(target)) {
		squad.finish('lost')
		return
	}
	const at = placeOf(ai, state)
	if (!at || !onMap(ai, at)) {
		squad.finish('lost')
		return
	}
	const middle = squad.centre()
	if (!middle) return
	const fighting = foesNear(ai, middle).length > 0
	if (state.phase !== 'regrouping') {
		const phase = fighting ? 'fighting' : 'going'
		if (phase !== state.phase) {
			state.phase = phase
			state.phaseSince = ai.tick
		}
	}
	if (!fighting && distSq(middle, at) < ARRIVE * ARRIVE && !foesNear(ai, at).length) {
		squad.finish('cleared')
		return
	}
	if (state.phase === 'regrouping' || !squad.mayResend()) return
	// what stands idle short of the place lost its order (a target fell, a path ended): on to the place again
	const idle = squad.idleUnits().filter((unit) => distSq(unit, at) >= ARRIVE * ARRIVE || foesNear(ai, at).length > 0)
	if (idle.length)
		squad.fight(
			at,
			idle.map((unit) => unit.id),
			inSight(ai, state)
		)
}

/**
 * A task's target where it is in sight, to attack it by name: a building remembered out of sight (`visible: false`)
 * cannot be told to be attacked, and is attack-moved to instead
 */
export function inSight(ai: Brain, state: TaskState<FightData, FightMemory>): number | undefined {
	if (typeof state.data.target !== 'number') return undefined
	const entity = ai.view.byId(state.data.target)
	return entity && entity.visible ? entity.id : undefined
}

/** Works out the way round for a task that avoids, as it begins: kept in its memory, said in the decision log */
export function planRoute(ai: Brain, squad: Squad, state: TaskState<FightData, FightMemory>): void {
	// a way of its own, given: by that place
	const via = state.data.via
	if (via && !state.memory.routed) {
		state.memory.routed = true
		state.memory.waypoints = [point(via)]
		return
	}
	if (state.data.avoid !== 'army' || state.memory.routed) return
	state.memory.routed = true
	const from = squad.centre()
	const to = placeOf(ai, state)
	if (!from || !to) return
	const { waypoints, note } = ai.squads.route(from, to, squad)
	if (waypoints.length) state.memory.waypoints = waypoints
	if (note) ai.decide(`squad ${squad.name} ${state.kind}s ${where(to)}: ${note}`, { kind: 'squad' })
}

/** The capture points of the game (`capturePack`), as the report tells the brain: none for a game without them */
export function capturePointsOf(ai: Brain): { id: string; owner: number | null; x: number; z: number }[] {
	const listed = (ai.view.report as { captures?: unknown } | undefined)?.captures
	return Array.isArray(listed) ? (listed as { id: string; owner: number | null; x: number; z: number }[]) : []
}

/**
 * A walk's think: done (as `done` says) once its middle is near the place, or once all of it stands idle as near as the
 * ground let it go; what stands idle short of it, while others walk on, is sent again
 */
export function arrive(done: TaskDone): (ai: Brain, squad: Squad, state: TaskState<{ at?: Vec2 }>) => void {
	return (ai, squad, state) => {
		const at = state.data.at
		const middle = squad.centre()
		if (!at || !middle) {
			squad.finish(done)
			return
		}
		const near = Math.max(ARRIVE / 2, squad.spread() / 2)
		const idle = squad.idleUnits()
		if (
			distSq(middle, at) <= near * near ||
			(ai.tick > state.phaseSince && idle.length === squad.data.units.length && distSq(middle, at) <= squad.spread() * squad.spread() * 4)
		) {
			squad.finish(done)
			return
		}
		if (idle.length && squad.mayResend())
			squad.order(
				{ type: 'move', point: at },
				idle.map((unit) => unit.id)
			)
	}
}
