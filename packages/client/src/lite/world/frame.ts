/**
 * The frame of a game on `@v12-engine/render`: the client's phases (`game/frame.ts`: `CLIENT_PHASES`, the same
 * names in the same order, so a game's own phases place themselves by them as before) run inside the renderer's
 * `onFrame`, which the renderer calls at the start of each of its frames, before anything is culled.
 *
 * The order is the client's: the simulation, then everything its snapshots change (`apply`: the state, the world's
 * views, what the host does of them), the light at the hour before the camera moves, the camera, the world once the
 * camera stands where it does for the frame (`LiteWorldView.frame`: the shadows' reach, the ground, the scenery, the
 * layers, the environment, the fog of war, the units), the marks. `render` is a marker and does nothing: the renderer
 * draws once the callback returns, so `overlay` and `hud` run before the picture is encoded, in the same task, and
 * show with the same frame.
 *
 * What the client's phases asked of parts that are not the world's (the audio, the HUD, the cinematics, the hands) the
 * host does in hooks named for the phases; a host with none of them is a world that simulates and is drawn.
 */
import type { GameSession, Snapshot } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import { CLIENT_PHASES, ClientFrame, type FrameInfo, type FramePhase, frameShownAt } from '#client/client/game/frame'
import type { GameState, StateChanges } from '#client/client/GameState'
import type { PhaseTimes } from '#client/client/debug/PhaseTimes'

/** The parts the phases run: each named for what is asked of it, so that a test runs them over parts of its own */
export interface LiteFrameHost {
	readonly session: Pick<GameSession, 'update' | 'alpha' | 'tickRate' | 'predicted'> & { readonly failure?: { message: string } | null }
	readonly state: Pick<GameState, 'apply' | 'hour' | 'report'> & Partial<Pick<GameState, 'predict'>>
	readonly world: {
		readonly daylight: { update(hour: number | undefined, report?: Record<string, unknown>): void }
		/** What a snapshot changed: the units' view, the buildings picked, the grass under what stands */
		sync(changes: StateChanges): void
		frameLight(dt: number): void
		frame(dt: number, alpha: number): void
	}
	readonly camera: { update(dt: number): void }
	/** Seconds a frame is given at most (`Limits.frameTime`): 0.1 when left out */
	readonly frameTime?: number
	/** `measure`: the canvas fitted, the screen measured once for the frame */
	measure?(): void
	/** `apply`: each snapshot once the state and the world took it: the camera's orders, the sounds, the floating words, the game's events */
	applied?(changes: StateChanges, snapshot: Snapshot): void
	/** `settle`: the score, the outcome, the selection pruned */
	settle?(frame: FrameInfo): void
	/** `light`: a cinematic's hour on this screen, over the world's */
	hour?(): number | undefined
	/** `follow`: the camera following what it follows */
	follow?(frame: FrameInfo): void
	/** `cinematic`: a cinematic's frame (the camera is its while one plays) */
	cinematic?(frame: FrameInfo): void
	/** `marks`: the hands' marks in the world (a selection's preview, a ghost, an aim) */
	marks?(frame: FrameInfo): void
	/** `overlay`: what is drawn over the picture where a point of the world is (bars, plates, pins) */
	overlay?(frame: FrameInfo): void
	/** `hud`: the cursor and the HUD's model */
	hud?(frame: FrameInfo): void
	/** The game ended on an error in its rules: the player is told, and the frame stops there */
	failed?(failure: { message: string }): void
	/** Whether the world stands still this frame (`client.freeze`): it is given no time */
	frozen?(): boolean
	/** Where the simulation's time and the world's are counted, for a panel or a script: milliseconds, summed */
	readonly spent?: { simulate: number; world: number; frames: number }
}

/**
 * The client's phases over a host on the renderer, in the client's order. `deltaMs`: the milliseconds from the last
 * frame to this one, as the renderer hands them to `onFrame`
 */
export function litePhases(host: LiteFrameHost, deltaMs: () => number): FramePhase[] {
	const { session, state, world, camera, spent } = host
	const frameTime = host.frameTime ?? 0.1
	let drawn = false
	let shownAt: number | null = null
	let snapshots: Snapshot[] = []
	const phases: Record<(typeof CLIENT_PHASES)[number], (frame: FrameInfo) => void | false> = {
		measure(frame) {
			host.measure?.()
			const took = deltaMs() / 1000
			// what moves moves by the time from one shown frame to the next, as the screen shows them: evenly
			const at = frameShownAt()
			const step = at !== null && shownAt !== null && at > shownAt ? (at - shownAt) / 1000 : took
			shownAt = at
			let dt = Math.min(step, frameTime)
			// the first frame lets a tick of the game pass before anything is drawn
			if (!drawn) {
				drawn = true
				dt = Math.max(dt, 1 / session.tickRate)
			}
			frame.dt = dt
			frame.frozen = host.frozen?.() ?? false
		},
		simulate(frame) {
			const began = spent ? performance.now() : 0
			snapshots = session.update(frame.dt)
			if (spent) spent.simulate += performance.now() - began
			frame.alpha = session.alpha
		},
		apply() {
			for (const snapshot of snapshots) {
				const changes = state.apply(snapshot)
				world.sync(changes)
				host.applied?.(changes, snapshot)
			}
			// the player's own units that answer at once, where they will be: for all that is drawn, and all that asks where they are
			if (session.predicted) state.predict?.(session.predicted, session.tickRate)
			// a game that ended on an error in its rules does not go on: the player is told, and the frame stops there
			const failed = session.failure
			if (failed) {
				host.failed?.(failed)
				return false
			}
		},
		settle: (frame) => host.settle?.(frame),
		light(frame) {
			// a cinematic's hour on this screen, or the world's
			world.daylight.update(host.hour?.() ?? state.hour, state.report)
			world.frameLight(frame.frozen ? 0 : frame.dt)
		},
		follow: (frame) => host.follow?.(frame),
		cinematic: (frame) => host.cinematic?.(frame),
		camera: (frame) => camera.update(frame.dt),
		world(frame) {
			const began = spent ? performance.now() : 0
			world.frame(frame.frozen ? 0 : frame.dt, frame.alpha)
			if (spent) {
				spent.world += performance.now() - began
				spent.frames++
			}
		},
		marks: (frame) => host.marks?.(frame),
		// (the renderer draws after the callback: nothing to do where the client rendered its scene)
		render() {},
		overlay: (frame) => host.overlay?.(frame),
		hud: (frame) => host.hud?.(frame)
	}
	return CLIENT_PHASES.map((name) => ({ name, run: phases[name] }))
}

/** A frame run by a renderer: what stops it again */
export interface LiteFrame {
	/** The phases, to add a game's own to (`ClientFrame.add`) */
	readonly frame: ClientFrame
	/** Out of the renderer's frame: the phases run no more */
	dispose(): void
}

/**
 * Runs the phases inside the renderer's frame from now on. What a phase throws ends that frame's phases, stops the
 * renderer (the client's `halt`) and is handed to `halted`; with no `halted` it is thrown on, to the page
 */
export function runFrame(
	renderer: Pick<Renderer, 'onFrame' | 'onError' | 'stop'>,
	host: LiteFrameHost,
	options: { halted?: (error: unknown) => void; times?: PhaseTimes } = {}
): LiteFrame {
	let deltaMs = 0
	const frame = new ClientFrame(
		litePhases(host, () => deltaMs),
		options.times
	)
	const offFrame = renderer.onFrame((delta) => {
		deltaMs = delta
		frame.run()
	})
	const offError = options.halted
		? renderer.onError((error) => {
				renderer.stop()
				options.halted!(error)
			})
		: undefined
	return {
		frame,
		dispose() {
			offFrame()
			offError?.()
		}
	}
}

export { CLIENT_PHASES, ClientFrame, type FrameInfo, type FramePhase }
