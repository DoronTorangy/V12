import type { SessionEvent, SessionEvents } from '@v12-engine/engine'
import type { PhaseTimes } from '../debug/PhaseTimes'

/**
 * A frame of the game, as its phases are given it: the seconds since the last frame (`dt`, capped by the game's
 * `Limits.frameTime`, and at least a tick of the game on the first frame, so that what the rules do as the game starts
 * is in the first picture), and how far the frame stands between two ticks of the game (`alpha`: 1 where nothing
 * ticks). The client's `measure` phase sets `dt` and its `simulate` phase `alpha`; a phase after them reads them
 *
 * @beta
 */
export interface FrameInfo {
	/** Seconds since the last frame, capped by `Limits.frameTime` */
	dt: number
	/** How far between two ticks the frame stands, 0..1; 1 where nothing ticks */
	alpha: number
	/**
	 * The world stands still this frame (`client.freeze`: the pause menu): what moves in it is given no time, though `dt`
	 * is still the screen's. A phase of the game's that moves the world should move it by none then
	 */
	frozen?: boolean
}

/**
 * A phase of the frame (`ClientFrame`), by name: what it does with the frame. One that gives back `false` ends the
 * frame there, and nothing after it runs (the client's `apply` does, once the game ended on an error in its rules)
 *
 * @beta
 */
export interface FramePhase {
	/** The phase's name, which other phases place themselves by */
	readonly name: string
	/** Does the phase's work for one frame; gives back `false` to end the frame there */
	run(frame: FrameInfo): void | false
}

/**
 * Where a phase goes among the others: before or after one by name (`after: 'render'`, for one that draws over the
 * picture); at the end when neither is said
 *
 * @beta
 */
export interface PhasePlace {
	/** The name of a phase this one runs before */
	before?: string
	/** The name of a phase this one runs after */
	after?: string
}

/**
 * The client's phases, in the order the frame runs them:
 *
 * - `measure`: the canvas fitted to its size, the screen measured once for the frame, the frame's `dt`
 * - `simulate`: the session stepped, its snapshots taken; the frame's `alpha`
 * - `apply`: each snapshot into the state, the renderers told of the changes, every event heard (the sounds, the
 *   floating words, a cinematic's waits, the client's own handlers); the game that ended on an error stops the frame
 * - `settle`: the score and the outcome as the state now says them; the player's hands pruned
 * - `light`: the day's light at the hour (a cinematic's, or the world's), the lights, the glow and the picture at it
 * - `follow`: the camera over what it follows
 * - `cinematic`: the cinematic playing moves on (the camera is its), the transitions and the screen's frame
 * - `camera`: the camera moved for the frame
 * - `world`: the world's frame: the shadows, the ground, the detail, the scenery, the layers, the
 *   sounds, the weather, the fog, the entities, what is seen through
 * - `marks`: what is drawn in the world for the player's hands and the debug tools: the selection's preview, the ghost
 *   of a building, the brush, the aim
 * - `render`: the scene drawn
 * - `overlay`: what is drawn over the picture (`ClientHud.drawOverlay`): the line around what the pointer is over, the
 *   bars and plates, the pings' marks, the floating words, the ping wheel, the minimap; then what is pinned to the
 *   world, and the cut's own
 * - `hud`: the cursor and the kept pointer (`ClientInput.refresh`), and the HUD's model every `Limits.uiInterval`
 *   (`ClientHud.refresh`)
 *
 * @beta
 */
export const CLIENT_PHASES = [
	'measure',
	'simulate',
	'apply',
	'settle',
	'light',
	'follow',
	'cinematic',
	'camera',
	'world',
	'marks',
	'render',
	'overlay',
	'hud'
] as const

/**
 * The name of one of the client's phases
 *
 * @internal
 */
export type ClientPhase = (typeof CLIENT_PHASES)[number]

/**
 * The frame of the game: an ordered list of named phases, run one after the other each frame (`client.frame`). The
 * client's own are `CLIENT_PHASES`; a game adds its own before or after one by name (`add`, or `GameView.framePhases`
 * declared), for a pass of its own over the picture, or something to move before the camera does
 *
 * @beta
 */
export class ClientFrame {
	private readonly list: FramePhase[]
	/** The frame under way, or the last one: what the phases are given */
	readonly now: FrameInfo = { dt: 0, alpha: 1 }

	constructor(
		phases: readonly FramePhase[],
		/** Times each phase and the frames that hitched, while it is on (`PerfStats.phases`) */
		private readonly times?: PhaseTimes
	) {
		this.list = [...phases]
	}

	/** The phases, in the order they run */
	get phases(): readonly FramePhase[] {
		return this.list
	}

	/** The phases' names, in the order they run */
	get names(): string[] {
		return this.list.map((phase) => phase.name)
	}

	/**
	 * Adds a phase where `place` says (at the end when it says nothing), from the next frame on. Gives back what takes it
	 * out again. Throws when the phase it is placed by is not there, or one of its name already is
	 */
	add(phase: FramePhase, place: PhasePlace = {}): () => void {
		if (this.list.some((other) => other.name === phase.name)) throw new Error(`the frame has a phase named "${phase.name}" already`)
		const by = place.before ?? place.after
		let at = this.list.length
		if (by !== undefined) {
			const index = this.list.findIndex((other) => other.name === by)
			if (index < 0) throw new Error(`the frame has no phase named "${by}" to put "${phase.name}" ${place.before ? 'before' : 'after'}`)
			at = place.before ? index : index + 1
		}
		this.list.splice(at, 0, phase)
		return () => {
			const index = this.list.indexOf(phase)
			if (index >= 0) this.list.splice(index, 1)
		}
	}

	/** Runs the phases in order. Whether the frame ran to its end: false when a phase ended it */
	run(): boolean {
		const { list, now, times } = this
		if (times?.enabled) {
			times.frame()
			let t = times.stamp()
			for (let i = 0; i < list.length; i++) {
				const ended = list[i].run(now) === false
				t = times.lap(list[i].name, t)
				if (ended) return false
			}
			return true
		}
		for (let i = 0; i < list.length; i++) if (list[i].run(now) === false) return false
		return true
	}
}

/**
 * What the client does with each kind of event of the game as it comes (`SessionEvent`), by the event's type: one
 * handler a type, in the place of a chain of `if (event.type === …)`. A type with none is heard by nobody here
 */
export type SessionEventHandlers = { [K in keyof SessionEvents]?: (event: SessionEvents[K]) => void }

/** Hands an event to the handler of its type, if there is one */
export function handleEvent(handlers: SessionEventHandlers, event: SessionEvent): void {
	// (the handler of the event's type takes the event of that type: one cast here, in the place of one at every call)
	const handler = handlers[event.type] as ((event: SessionEvent) => void) | undefined
	handler?.(event)
}

/**
 * The time of the frame being drawn, in milliseconds, as the screen shows it: the time `requestAnimationFrame` hands
 * its callbacks, the same for every one of a frame (`document.timeline`). Null where there is none (Node, a test)
 *
 * @internal
 */
export function frameShownAt(): number | null {
	const time = typeof document !== 'undefined' ? document.timeline?.currentTime : null
	return typeof time === 'number' && Number.isFinite(time) ? time : null
}
