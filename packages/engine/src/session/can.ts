/**
 * What a session can do besides being a seat (`SessionCan`), made of its own members: what a game played in this page
 * gives, in its thread (`LocalSession`) or in a worker (`WorkerSession`)
 */
import type { WorldSave } from '#engine/save'
import type { Message } from '#engine/messages'
import type { SessionPace, SessionSaves } from './protocol'

/** A session's pace, as `SessionCan.pace`: its own `speed` and `advance` */
export function paceOf(session: { speed: number; advance(ticks?: number): void }): SessionPace {
	return {
		get speed() {
			return session.speed
		},
		set speed(speed: number) {
			session.speed = speed
		},
		advance: (ticks) => session.advance(ticks)
	}
}

/** A session's saves, as `SessionCan.saves`: its own `save` and `checkpoint` */
export function savesOf(session: { save(): Promise<WorldSave>; readonly checkpoint?: { label: Message; save: WorldSave } }): SessionSaves {
	return {
		save: () => session.save(),
		get checkpoint() {
			return session.checkpoint
		}
	}
}
