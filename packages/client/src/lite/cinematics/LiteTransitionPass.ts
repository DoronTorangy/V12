/**
 * The transitions between a cinematic's shots on the renderer of our own: `client/cinematics/transition.ts`'s
 * `TransitionPass` as the cinematics' side uses it (`registry`, `armed`, `begin`, `set`, `end`, `frame`), with the
 * renderer's stages in the place of Babylon's post-processes (`@v12-engine/render`, `post/screen.ts`). The client's
 * own transitions are the stages' (the same shader, in WGSL of ours); a game's is its mask in WGSL (`maskWGSL`).
 *
 * **The old shot.** `kept`: while a cinematic plays (`armed`) the picture goes through the stages' targets, and at a
 * cut the one the last frame was drawn into is left as it is: no copy is made. `live`: a side view of the world from
 * the old shot's camera, drawn every frame for the transition's length through the picture's own passes less the
 * temporal blend (`renderer.view({ shows: 'world', live: true })`). The view is made the first time one is asked for
 * (its targets and the world's slots for it take a few frames) and kept until the cinematic is over; the frames
 * before it is there show the kept frame.
 *
 * **What is refused**, by name: a game's transition of a file written for another renderer, its mask in GLSL alone
 * (`mask` without `maskWGSL`) or a post-process of its own (`process`). It is not put into the registry, so a cinematic
 * that names it is told there is none and cuts (`refusedTransition` says why).
 */
import type { Vec2 } from '@v12-engine/engine'
import { type PictureSettings, type Renderer, type ScreenStages, type ScreenTransition, type SideView, TRANSITION_KINDS } from '@v12-engine/render'
import { DIRECTIONS, SHAPES, type TransitionDef, type TransitionOptions, TransitionRegistry } from '#client/client/cinematics/transitionDefs'
import type { CinematicPose } from '#client/client/RtsCamera'
import type { Rgb } from '#client/client/render/kit'
import { screenColor } from '#client/client/screenState'
import type { ViewCamera } from '../camera/CameraMaths'
import { placeCamera } from '../camera/RtsCamera'

/**
 * Why a game's transition cannot be drawn, or nothing where it can: one of a file written for another renderer, its
 * mask in GLSL alone (`mask`) or a post-process of its own (`process`)
 */
export function refusedTransition(def: TransitionDef): string | undefined {
	const old = def as TransitionDef & { mask?: unknown; process?: unknown }
	if (old.process !== undefined)
		return `the transition "${def.id}" is a post-process of the game's own (TransitionDef.process): a game's transition is a mask in WGSL (maskWGSL), and this one is not played`
	if (old.mask !== undefined && def.maskWGSL === undefined)
		return `the transition "${def.id}" has its mask in GLSL alone (TransitionDef.mask): the renderer draws WGSL, so give it the same mask as maskWGSL; it is not played`
	return undefined
}

/** What a transition's stage is given each frame: how far along, and the options as numbers */
export interface LiteTransitionValues {
	t: number
	color: Rgb
	angle: number
	at: Vec2
	soft: number
	shape: number
	reverse: boolean
}

/** What the pass asks of what draws */
export interface LiteTransitionHost {
	/** The renderer's stages (`renderer.post.settings.screen`) */
	readonly stages: ScreenStages
	/** The picture's settings as they are now: the old shot's view is drawn through the same passes */
	settings(): PictureSettings
	/** A view of the world from another camera (`Renderer.view`) */
	view: Renderer['view']
	/** The main camera's near and far planes */
	planes(): { near: number; far: number }
	/** The picture's size in pixels */
	size(): { width: number; height: number }
	/** Where a point of the world is on the screen, as shares of it from its top left; none where it is not in view */
	project(x: number, y: number, z: number): { x: number; y: number } | undefined
}

/** The old shot's view of the world: its camera, and the view once the renderer has made it */
interface OldShot {
	view?: SideView
	camera: ViewCamera
}

/** A transition being played: its def, how, how far along, and the old shot where it is drawn live */
interface Running {
	def: TransitionDef
	options: TransitionOptions
	at?: () => Vec2 | undefined
	t: number
	elapsed: number
	live?: (seconds: number) => CinematicPose
	/** What the stages read of it */
	drawn: ScreenTransition
}

/**
 * The transitions between a cinematic's shots on this renderer, the client's `TransitionPass` as the cinematics use it:
 * played on the renderer's `ScreenStages` over the kept frame or a live view from the old shot
 *
 * @beta
 */
export class LiteTransitionPass {
	/** The transitions known: the client's own, and the game's added (`GameView.cinematics.transitions`) */
	readonly registry = new TransitionRegistry()
	/** Ready to keep the last frame at a cut: while a cinematic plays, the picture goes through the stages' targets */
	armed = false

	private running: Running | undefined
	/** The old shot's view of the world, once one was asked for: kept while a cinematic plays */
	private old: OldShot | undefined
	private disposed = false

	constructor(
		private readonly host: LiteTransitionHost,
		/** The ground's height at a point: where a unit an iris opens on stands, and the old shot's camera */
		private readonly heightAt: (x: number, z: number) => number = () => 0
	) {}

	/** Whether a transition plays now */
	get active(): boolean {
		return !!this.running
	}

	/** Whether the picture goes through the stages now */
	get on(): boolean {
		return this.armed || !!this.running
	}

	/**
	 * Starts a transition: the last frame drawn is the old shot (or the old shot's camera goes on drawing, `live`); from
	 * here the new shot comes in over it as `set` moves it from 0 to 1. One playing is let go of
	 */
	begin(def: TransitionDef, options: TransitionOptions = {}, at?: () => Vec2 | undefined): void {
		this.end()
		if (def.builtIn === 'cut' || this.disposed) return
		const played = { ...def.defaults, ...options }
		let live: Running['live']
		if (played.source === 'live') {
			const old = played.old
			if (!old) return
			live = typeof old === 'function' ? old : () => old
			this.makeOld()
		}
		const drawn: ScreenTransition = {
			kind: def.builtIn ? TRANSITION_KINDS[def.builtIn] : TRANSITION_KINDS.dissolve,
			...(def.maskWGSL !== undefined && { mask: { id: def.id.replace(/[^a-zA-Z0-9_]/g, '_'), wgsl: def.maskWGSL } }),
			t: 0,
			colour: [0, 0, 0],
			angle: 0,
			at: [0.5, 0.5],
			soft: 0.02,
			shape: 0,
			reverse: false,
			old: 'kept'
		}
		this.running = { def, options: played, at, t: 0, elapsed: 0, live, drawn }
		this.write()
	}

	/** How far along the transition is (0 all old, 1 all new), and the seconds it has been going, for a live old shot */
	set(t: number, elapsed?: number): void {
		if (!this.running) return
		this.running.t = Math.min(Math.max(t, 0), 1)
		if (elapsed !== undefined) this.running.elapsed = elapsed
	}

	/** The transition over (or skipped): the stages draw none, and the old shot's view stops drawing */
	end(): void {
		this.running = undefined
		this.host.stages.transition = undefined
		if (this.old?.view) this.old.view.live = false
	}

	/** The old shot's view of the world, made once: through the picture's passes as they are now, less the temporal blend and the screen's own */
	private makeOld(): void {
		if (this.old) return
		const old: OldShot = { camera: { position: [0, 0, 0], target: [0, 0, 1], fov: 0.6, near: 1, far: 400, roll: 0 } }
		this.old = old
		const { width, height } = this.host.size()
		void this.host
			.view({ name: 'the old shot', shows: 'world', width, height, live: false, clear: [0, 0, 0, 1], post: { ...this.host.settings(), taa: false, screen: undefined } })
			.then((view) => {
				if (this.disposed || this.old !== old) view.dispose()
				else old.view = view
			})
			.catch(() => undefined)
	}

	/** Once a frame: the stages told what to draw of the transition playing, and whether to keep the picture for a cut */
	frame(): void {
		if (this.disposed) return
		const { stages } = this.host
		stages.keep = this.armed
		if (!this.armed && !this.running && this.old) {
			// the cinematic is over: the old shot's view let go of
			const { old } = this
			this.old = undefined
			old.view?.dispose()
		}
		this.write()
	}

	/** The transition's values into what the stages read, and the old shot's camera where it is drawn live */
	private write(): void {
		const running = this.running
		const { stages } = this.host
		if (!running) {
			stages.transition = undefined
			return
		}
		const values = this.values()
		const { drawn } = running
		drawn.t = values.t
		drawn.colour = values.color
		drawn.angle = values.angle
		drawn.at = [values.at.x, values.at.z]
		drawn.soft = values.soft
		drawn.shape = values.shape
		drawn.reverse = values.reverse
		const view = running.live && this.old?.view
		if (view && running.live) {
			const camera = this.old!.camera
			const planes = this.host.planes()
			camera.near = planes.near
			camera.far = planes.far
			placeCamera(camera, running.live(running.elapsed), this.heightAt)
			const state = view.camera
			state.position = camera.position
			state.target = camera.target
			state.fov = camera.fov
			state.near = camera.near
			state.far = camera.far
			state.roll = camera.roll
			view.live = true
			drawn.old = view.picture
		}
		stages.transition = drawn
	}

	/** The values a transition's stage reads */
	values(): LiteTransitionValues {
		const running = this.running
		const options = running?.options ?? {}
		return {
			t: running?.t ?? 1,
			color: screenColor(options.color ?? 'black'),
			angle: options.direction ? DIRECTIONS[options.direction] : (options.angle ?? 0),
			at: this.screenAt(running),
			soft: options.soft ?? 0.02,
			shape: SHAPES[options.shape ?? 'circle'],
			reverse: !!options.reverse
		}
	}

	/** Where the iris is on the screen: the point or the unit projected, the middle where none. The screen's y down, the shader's up */
	private screenAt(running: Running | undefined): Vec2 {
		const point = running?.at?.()
		const projected = point && this.host.project(point.x, this.heightAt(point.x, point.z), point.z)
		if (!projected) return { x: 0.5, z: 0.5 }
		return { x: projected.x, z: 1 - projected.y }
	}

	/** Nothing is made ahead here: the stages' shaders are the renderer's, made with the first cut's frame */
	warm(): { ready(): boolean } | undefined {
		return this.disposed ? undefined : { ready: () => true }
	}

	/** The transition let go of, the stages told nothing, the old shot's view freed; calling it again does nothing */
	dispose(): void {
		if (this.disposed) return
		this.end()
		this.disposed = true
		this.host.stages.keep = false
		this.old?.view?.dispose()
		this.old = undefined
	}
}
