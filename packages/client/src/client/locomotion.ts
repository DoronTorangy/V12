/*
 * The clips a character moves and stands with, chosen from how it moves (`UnitLook.loop`): forwards, backwards or
 * sideways by the way it goes against the way it faces (a unit that keeps facing a foe as it gives ground,
 * `OrderParams.faces`, walks backwards), at a walk or a run by its speed, and its idles taken in turn
 */
import type { EntityView } from './GameState'
import type { UnitLook } from './looks'

/**
 * The clips of each way a character goes, by name in its model: any left out is the forward one's
 *
 * @beta
 */
export interface MoveClips {
	/** Going the way it faces */
	forward: string
	/** Going away from the way it faces, facing it still */
	back?: string
	/** Going to its left, facing ahead */
	left?: string
	/** Going to its right, facing ahead */
	right?: string
}

/**
 * What a character moves and stands with (`locomotion`)
 *
 * @beta
 */
export interface LocomotionClips {
	/** Its walk, each way */
	walk: MoveClips
	/** Its run, each way, from `runFrom` cells a second: it walks at any speed when left out */
	run?: MoveClips
	/** Cells a second from which it runs: 3.5 when left out */
	runFrom?: number
	/** Its idle, or several taken in turn, each for `idleFor` seconds: the model's own when left out */
	idle?: string | readonly string[]
	/** Seconds each idle is kept before the next: 8 when left out */
	idleFor?: number
}

/** The share of a step that goes sideways past which the side clip plays, rather than forward or back */
const SIDEWAYS = Math.SQRT1_2

/** Which of a way's clips a step takes: as it goes against the way it faces (`facing` 0 along +z) */
function clipOf(clips: MoveClips, dx: number, dz: number, facing: number): string {
	const length = Math.hypot(dx, dz)
	if (length === 0) return clips.forward
	// along the way it faces, and across it: to its right is +x as it faces +z
	const ahead = (dx * Math.sin(facing) + dz * Math.cos(facing)) / length
	const across = (dx * Math.cos(facing) - dz * Math.sin(facing)) / length
	if (Math.abs(across) > SIDEWAYS) return (across > 0 ? clips.right : clips.left) ?? clips.forward
	return ahead < 0 ? (clips.back ?? clips.forward) : clips.forward
}

/**
 * A character's walks, runs and idles chosen as it moves (`UnitLook.loop`): forwards, backwards or to a side as it goes
 * against the way it faces, a run past `runFrom`, its idles in turn. Each of its units its own turn of idles
 *
 * ```ts
 * loop: locomotion({ walk: { forward: 'walk', back: 'walk_back', left: 'strafe_left', right: 'strafe_right' }, idle: ['idle', 'idle_2'] })
 * ```
 *
 * @beta
 */
export function locomotion(clips: LocomotionClips): NonNullable<UnitLook['loop']> {
	const idles = typeof clips.idle === 'string' ? [clips.idle] : (clips.idle ?? [])
	const idleFor = (clips.idleFor ?? 8) * 1000
	const runFrom = clips.runFrom ?? 3.5
	// each unit's idle and until when it is kept, by the unit
	const idling = new WeakMap<EntityView, { index: number; until: number }>()
	return (entity, { speed, walking }) => {
		if (walking) {
			const way = clips.run && speed >= runFrom ? clips.run : clips.walk
			return clipOf(way, entity.pos.x - entity.prevPos.x, entity.pos.z - entity.prevPos.z, entity.facing)
		}
		if (idles.length < 2) return idles[0]
		const now = performance.now()
		let turn = idling.get(entity)
		// a new unit starts on one of them by its id, so a crowd does not breathe as one
		if (!turn) idling.set(entity, (turn = { index: entity.id % idles.length, until: now + idleFor }))
		else if (now >= turn.until) {
			turn.index = (turn.index + 1) % idles.length
			turn.until = now + idleFor
		}
		return idles[turn.index]
	}
}
