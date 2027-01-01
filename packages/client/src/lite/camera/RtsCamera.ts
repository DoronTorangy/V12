/**
 * The RTS camera with no Babylon camera under it: `client/RtsCamera.ts` member for member (its focus on the ground,
 * its distance, pitch and yaw, the limits and the bounds, the edges, the keys and the drag, the wheel's zoom about the
 * pointer, a shake, a cinematic's hold and its shot), placing a plain `ViewCamera` (`view`) where that one placed a
 * `FreeCamera`. The renderer's camera is driven by it (`drive(renderer.camera)`): written each time the view is
 * placed. What reads a camera's matrices, a point on the screen or a ray asks `CameraMaths` of `view`.
 *
 * What is not as it was: the horizon's tilt is exact (Babylon kept the up of the frame the roll last changed in, so
 * a rolled camera that then turned drifted off its roll); a view looking along the x axis is not moved a thousandth
 * of a cell aside (`setTarget`'s way round a view of no depth); a view without perspective is as high as its lens
 * (`view.ortho.halfHeight`) and as wide as whoever draws it makes it, not as wide as Babylon's engine was.
 */
import { clamp, type Terrain, type Vec2 } from '@v12-engine/engine'
import type { CameraState } from '@v12-engine/render'
import { type ActionDef, Actions } from '#client/client/actions'
import { CAMERA_ACTIONS } from '#client/client/gameActions'
import { isTyping, keyIsFor } from '#client/client/keys'
import { buttonHeld, capturePointer } from '#client/client/locks'
import type { BoundsChanged, CameraActions, CameraBounds, CameraLimits, CameraMove, CinematicPose, RtsCameraOptions } from '#client/client/RtsCamera'
import { type Ease, ease as curves } from '#client/client/viewTimers'
import type { ViewCamera } from './CameraMaths'

/**
 * The lens of the RTS view, in radians: what `CinematicPose.fov` eases back to
 *
 */
export const REST_FOV = 0.6

/** How steeply the view may be tilted, in radians: from low over the ground to straight down */
const MIN_PITCH = (12 * Math.PI) / 180
const MAX_PITCH = (89 * Math.PI) / 180
/** Radians the view turns or tilts for a pixel of a drag that looks around */
const LOOK_SPEED = 0.005
/** How steep the view gets as it zooms out, at most, in degrees, where the game says nothing of it (`zoomPitch`) */
const ZOOM_PITCH_MOST = 56

/** The keys that fly the view while the editor's right button is held */
const FLY_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'])

/**
 * How steep a game's view is as it zooms when the game says nothing of it (`RtsCameraOptions.pitch`, `pitchCurve`): the
 * examples' (`apps/examples`, "Every pass at once"), `pitch` degrees at `at` cells away and half a degree steeper for
 * each cell farther, flatter as it comes in, from 15 to 56 degrees: zoomed all the way out it stays at an angle, as
 * a classic RTS's does, never looking straight down. At the usual zoom range: 25 at 12 cells, 35 at 32, 43 at 48
 *
 * @beta
 */
export function zoomPitch(at = 26, pitch = 32): (distance: number) => number {
	return (distance) => Math.min(ZOOM_PITCH_MOST, Math.max(15, pitch + (distance - at) * 0.5))
}

/** How far the view goes when a game says nothing, in cells (decision 2 of the end-to-end plan) @internal */
export const FARTHEST_ZOOM = 48
/** How much a pixel of the wheel zooms, at `zoomSpeed` 1 */
const WHEEL_SPEED = 0.0012
/** Nothing nearer than this is drawn in the RTS view, in cells (`CinematicPose.near`) */
const REST_NEAR = 1
/** How often where the view is on the page is measured, in seconds */
const MEASURED_EVERY = 0.25
/** The far plane, in cells: as it is for any view of a game, and how many times its distance a view farther off sees */
const FAR_PLANE = 400
const FAR_PER_DISTANCE = 4

/**
 * A cinematic's camera that jumps farther than this in a frame has cut, where whoever moves it does not say (`setPose`):
 * so many cells, or this share of how far off it stands
 */
const CUT_CELLS = 1.5
const CUT_SHARE = 0.25

/** How fast a shake settles, in strength a second, and how far the view is thrown by a shake of 1 */
const SETTLE = 1.6
const JOLT = 0.9

/**
 * Top-down camera that looks at a point on the ground.
 * Scrolls with the screen edges, the arrow keys and middle mouse drag,
 * zooms with the wheel, and looks around with Q and E for as long as they are held. The keys and the button are
 * actions (`camera.left`, `camera.turnLeft`, `camera.drag`…), so the player's own where there are some.
 *
 * @beta
 */
export class RtsCamera {
	/**
	 * The camera the view is drawn with, placed every frame: where it stands, what it looks at, its lens, its far
	 * plane, the horizon's tilt and whether it is drawn without perspective
	 */
	readonly view: ViewCamera = { position: [0, 0, 0], target: [0, 0, 1], fov: REST_FOV, near: REST_NEAR, far: FAR_PLANE, roll: 0 }
	/** The renderer's camera, where one is driven (`drive`) */
	private driven: CameraState | undefined
	/** What `view.ortho` is while the view is drawn without perspective: kept, not made each frame */
	private readonly orthoView = { halfHeight: 1 }
	/** Point on the ground the camera looks at */
	readonly focus: Vec2 = { x: 0, z: 0 }
	/** Rotation around the vertical axis. 0 looks north */
	yaw = 0
	/** Radians per second while Q or E is held */
	rotateSpeed = 1.8
	/** Angle between the view direction and the ground, in radians */
	pitch: number
	/** How far back the camera is from its focus, in cells */
	distance: number
	/** Whether the pointer at the edge of the view scrolls it; yes by default */
	edgePan = true
	/**
	 * Whether the edges of the view that are not the window's scroll it too: those of a game in a page of its own. No
	 * for an editor's, whose view is bordered by its bars and panels, which the pointer crosses on its way in and out.
	 * Either way an edge scrolls only under the pointer on the view itself (not over what floats on it: a panel, a menu)
	 * but where the view's edge is the window's, where the pointer stops and whatever is there counts
	 */
	insideEdges = true
	/**
	 * Whether the view turns back to its usual heading once let go of, as a game's does. An editor's stays where it is
	 * left, as in Unity
	 */
	springBack = true
	/**
	 * Flying, as in Unity with the right button held: W, A, S and D move the view, Q and E take it down and up, Shift
	 * goes faster. The editor turns it on while the button is down
	 */
	flying = false
	/** Pixels from the screen edge where the view starts to scroll */
	edgeSize: number
	/** Ground units per second at the usual zoom */
	panSpeed = 40
	/** How fast the wheel zooms, times the usual (`RtsCameraOptions.zoomSpeed`) */
	zoomSpeed: number
	/** Whether the wheel zooms about what is under the pointer (`RtsCameraOptions.zoomToPointer`) */
	zoomToPointer: boolean
	/** How steep the view is at a distance, in degrees (`RtsCameraOptions.pitchCurve`) */
	pitchCurve: ((distance: number) => number) | undefined
	/** The distance past which the view is an overview of the map (`RtsCameraOptions.overviewFrom`) */
	overviewFrom: number | undefined
	/**
	 * Drawn without perspective (an editor's top view, Numpad 5): what is far as big as what is near, the view as wide
	 * as the lens would show it at `distance`. Perspective, as a game's, when left as it is
	 */
	ortho = false

	/**
	 * Held by a cinematic: the player's keys, the edges, the wheel and dragging move nothing, and the view does not swing
	 * back to the north. Whoever holds it moves it with `setPose`
	 */
	held = false

	/** Whether the view shakes for what is heavy (`shake`): the player's setting `screenShake` (RV91). Yes when left as it is */
	shakes = true
	/** How hard the view shakes, as a part of what is asked (`shake`): the player's setting `shakeStrength`. All of it when left as it is */
	shakeScale = 1
	/** How hard the view is shaking, from 0 up. It settles by itself */
	private trembling = 0
	/** What the camera is placed by each frame (`apply`): the point it stands by, what it looks at, a shake's jolt */
	private readonly pivot = { x: 0, y: 0, z: 0 }
	/**
	 * What a cinematic's shot adds to the RTS view (`CinematicPose`): the lens in radians, the roll, the height of the
	 * point looked at, and a point to look at instead of it. `target` is what they ease to once the shot lets go
	 */
	private readonly shot = { fov: REST_FOV, near: REST_NEAR, roll: 0, height: 0, lookAt: null as { x: number; y: number; z: number } | null }
	private readonly shotTarget = { fov: REST_FOV, roll: 0, height: 0 }
	/** Whether a shot set the lens, the roll, the height or a point to look at: `pose()` says them while it did */
	private staged = false

	private targetDistance: number
	/** The pitch the camera eases back to, after a cinematic left it at another */
	private targetPitch: number
	/** The view it starts with, which `resetView` goes back to: how steeply and how far */
	private readonly restPitch: number
	private readonly restDistance: number
	private closest: number
	private cap: number
	private zoomShare = 1
	/** The point on the ground that stays under the pointer while the wheel's zoom eases (`zoomToPointer`) */
	private anchor: Vec2 | null = null
	private focusHeight = 0
	/** The height it goes over instead of the ground's (`RtsCameraOptions.level`) */
	private readonly level: number | undefined
	/** The keys of flying that are down */
	private readonly keys = new Set<string>()
	/**
	 * Which keys scroll and turn the view, and which button drags the map (`camera.left`, `camera.turnLeft`,
	 * `camera.drag`…): the game's actions where the client gave them, which hears the keyboard itself; the camera's
	 * own otherwise (a map editor's view), which it feeds from the keyboard
	 */
	private readonly actions: CameraActions
	private readonly ownActions: boolean

	/**
	 * Whether it takes the keyboard and the mouse: arrows, turning, dragging with the middle button. Off, it stays where
	 * it is, as the map editor's does while a game is played over it. What code does to it (`lookAt`, a cinematic) works
	 * all the same
	 */
	get enabled(): boolean {
		return this.inputOn
	}
	set enabled(on: boolean) {
		this.inputOn = on
		if (!on) {
			this.keys.clear()
			if (this.ownActions) this.actions.release()
			this.drag = null
			this.pointer = null
		}
	}
	private inputOn = true
	/** Where the pointer is, and whether over the view itself rather than over what is over it */
	private pointer: { x: number; y: number; onView: boolean } | null = null
	private drag: { x: number; y: number; button: number } | null = null

	/** How close the view may come, in cells */
	get minDistance(): number {
		return this.closest
	}
	/** How far the game lets the view go, in cells */
	get maxDistance(): number {
		return this.cap
	}
	/** How far the player's view goes now, in cells: the game's limit, as far of it as the player wants (`playerZoom`) */
	get farthest(): number {
		return Math.max(this.closest, this.cap * this.zoomShare)
	}
	/**
	 * How much of the game's limit the player zooms out to, from 0 to 1: the setting `zoom`. All of it when left as it
	 * is; `setLimits` moves the limit, and this stays a share of it
	 */
	get playerZoom(): number {
		return this.zoomShare
	}
	set playerZoom(share: number) {
		this.zoomShare = clamp(share, 0, 1)
		this.targetDistance = clamp(this.targetDistance, this.closest, this.farthest)
	}

	/**
	 * How close and how far the view may zoom from now on, in cells: what is left out stays, or moves with the other
	 * where the other passed it. A view past them eases back inside. What a cinematic does is not bound by them
	 *
	 * @throws RangeError for a limit not over 0, or a `min` over a `max`
	 */
	setLimits(limits: CameraLimits): void {
		const { min, max } = limits
		if ((min !== undefined && !(min > 0)) || (max !== undefined && !(max > 0)) || (min !== undefined && max !== undefined && min > max))
			throw new RangeError(`The camera's limits must be over 0, and min under max: ${min} to ${max}`)
		this.closest = min ?? Math.min(this.closest, max!)
		this.cap = max ?? Math.max(this.cap, min!)
		this.targetDistance = clamp(this.targetDistance, this.closest, this.farthest)
	}

	/** How many cells farther than `overviewFrom` the view is now: 0 where it is not, and for a camera with none */
	get overview(): number {
		return this.overviewFrom === undefined ? 0 : Math.max(0, this.distance - this.overviewFrom)
	}

	/** Whether the map is being dragged with the middle button */
	get dragging(): boolean {
		return this.drag !== null
	}
	private readonly disposers: (() => void)[] = []

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly terrain: Terrain,
		options: RtsCameraOptions = {},
		/**
		 * The game's actions, where there is a game: the camera's keys and button are among them (`camera.left`,
		 * `camera.drag`…), and the game hears the keyboard. Or the camera's own as a tool wants them (a list, from
		 * `CAMERA_ACTIONS`): the camera then hears the keyboard itself, as it does with nothing given
		 */
		actions?: CameraActions | readonly ActionDef[]
	) {
		this.cap = options.maxDistance ?? FARTHEST_ZOOM
		this.closest = options.minDistance ?? Math.min(12, this.cap)
		this.setLimits({ min: this.closest, max: this.cap })
		this.distance = this.targetDistance = this.restDistance = clamp(options.distance ?? 32, this.closest, this.cap)
		this.zoomSpeed = options.zoomSpeed ?? 1
		this.zoomToPointer = options.zoomToPointer ?? false
		this.pitchCurve = options.pitchCurve
		this.overviewFrom = options.overviewFrom
		this.level = options.level
		this.pitch = this.targetPitch = this.restPitch = this.pitchCurve ? this.curvedPitch(this.pitchCurve) : ((options.pitch ?? 56) * Math.PI) / 180
		this.edgeSize = options.edgeSize ?? 12
		this.ownBounds = options.bounds
		this.restYaw = this.yaw = ((options.yaw ?? 0) * Math.PI) / 180
		this.turns = options.turn ?? true

		this.ownActions = !actions || Array.isArray(actions)
		this.actions =
			!actions || Array.isArray(actions) ? new Actions((actions as readonly ActionDef[] | undefined) ?? CAMERA_ACTIONS) : (actions as CameraActions)
		// what the view is on the page: keys pressed with the focus elsewhere of it are not the camera's
		const root = canvas.parentElement ?? canvas
		this.listen(window, 'keydown', (e) => {
			if (!this.enabled || isTyping(e.target) || !keyIsFor(e, root)) return
			if (e.ctrlKey || e.metaKey) return
			if (this.flying && FLY_KEYS.has(e.code)) {
				this.keys.add(e.code)
				e.preventDefault()
				return
			}
			// its keys are actions: by where they are on the keyboard, so they work whatever the layout
			if (this.ownActions && this.actions.keyDown(e)) e.preventDefault()
		})
		this.listen(window, 'keyup', (e) => {
			this.keys.delete(e.code)
			if (this.ownActions) this.actions.keyUp(e)
		})
		this.listen(window, 'resize', () => (this.onPage = undefined))
		this.listen(window, 'blur', () => {
			this.keys.clear()
			if (this.ownActions) this.actions.release()
			this.pointer = null
			this.drag = null
		})
		// where the pointer is, for the edges: pointer events, as everything of the pointer's is
		this.listen(window, 'pointermove', (e) => {
			this.pointer = { x: e.clientX, y: e.clientY, onView: e.target === canvas }
		})
		this.listen(document.documentElement, 'pointerleave', () => (this.pointer = null))
		// with capture, so the drag keeps going over the HUD and outside the window
		this.listen(canvas, 'pointerdown', (e) => {
			if (!this.enabled || this.held || this.drag || !this.actions.is('camera.drag', e)) return
			this.drag = { x: e.clientX, y: e.clientY, button: e.button }
			capturePointer(canvas, e.pointerId)
			e.preventDefault()
		})
		this.listen(canvas, 'pointermove', (e) => {
			if (!this.drag) return
			// its button let go of where the release was not heard: the drag is over
			if (!buttonHeld(e, this.drag.button)) {
				this.drag = null
				return
			}
			this.panByPixels(this.drag.x - e.clientX, this.drag.y - e.clientY)
			this.drag = { x: e.clientX, y: e.clientY, button: this.drag.button }
		})
		const release = (e: PointerEvent) => {
			if (!this.drag || (e.type === 'pointerup' && e.button !== this.drag.button)) return
			this.drag = null
			if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
		}
		this.listen(canvas, 'pointerup', release)
		this.listen(canvas, 'pointercancel', release)
		// the pointer taken away from it (a menu, a dialog, the browser): the drag ends with it
		this.listen(canvas, 'lostpointercapture', () => (this.drag = null))
		// let go of anywhere, heard or not on the canvas
		this.listen(window, 'pointerup', (e) => {
			if (this.drag && e.button === this.drag.button) this.drag = null
		})
		// the browser's own middle button behaviour, autoscroll and paste, which it starts from the mouse's own event
		this.listen(canvas, 'mousedown', (e) => {
			if (e.button === 1) e.preventDefault()
		})
		this.listen(canvas, 'auxclick', (e) => e.preventDefault())
		this.listen(
			canvas,
			'wheel',
			(e) => {
				e.preventDefault()
				if (this.held) return
				const wanted = clamp(this.targetDistance * Math.exp(wheelPixels(e) * WHEEL_SPEED * this.zoomSpeed), this.closest, this.farthest)
				if (this.zoomToPointer && wanted !== this.targetDistance) this.anchor = this.groundUnder(e)
				this.targetDistance = wanted
			},
			{ passive: false }
		)

		this.apply()
	}

	private listen<K extends keyof GlobalEventHandlersEventMap>(
		target: EventTarget,
		type: K,
		handler: (event: GlobalEventHandlersEventMap[K]) => void,
		options?: AddEventListenerOptions
	): void {
		target.addEventListener(type, handler as EventListener, options)
		this.disposers.push(() => target.removeEventListener(type, handler as EventListener, options))
	}

	/**
	 * Where the player may look (see `RtsCameraOptions.bounds`): a cinematic goes where it likes. A view outside comes
	 * inside at once. A `lock` has the say while there is one
	 */
	get bounds(): CameraBounds | undefined {
		return this.ownBounds
	}
	set bounds(bounds: CameraBounds | undefined) {
		this.ownBounds = bounds
		if (!this.lockedTo) this.boundsMoved()
	}
	private ownBounds: CameraBounds | undefined
	/** The part of the map the view is locked in, if any (`lock`) */
	get locked(): CameraBounds | undefined {
		return this.lockedTo
	}
	private lockedTo: CameraBounds | undefined
	/** What hears that what the view is held in changed: the client's `boundsChanged` */
	onBoundsChanged?: (change: BoundsChanged) => void
	/** The bounds changed under a cinematic, which goes where it likes: the view comes inside as it lets go */
	private outside = false
	/** A move under way (`panTo`) */
	private moving: { from: Vec2; to: Vec2; seconds: number; elapsed: number; ease: Ease } | null = null
	/** The yaw the view rests at, in radians */
	restYaw: number
	/** Whether the player may turn the view */
	turns: boolean

	/**
	 * Moves the view so that it looks at the given point, inside the bounds: at once, or eased over `seconds` as
	 * `panTo` does (`lookAt(point, { seconds: 1 })`). Stops any move under way
	 */
	lookAt(point: Vec2, move: CameraMove = {}): void {
		if (move.seconds) return this.panTo(point, move.seconds, move.ease)
		this.moving = null
		this.place(point, true)
	}

	/**
	 * Moves the view over to a point, inside the bounds, in `seconds`, by an ease (see `CameraMove`). The player scrolling
	 * or dragging takes it back, as does anything else that places the view (`lookAt`, a cinematic taking the camera), and
	 * it ends a follow (`GameClient.follow`)
	 */
	panTo(point: Vec2, seconds = 1, ease: Ease | string = 'inOutQuad'): void {
		this.anchor = null
		if (!(seconds > 0)) {
			this.lookAt(point)
			return
		}
		const curve = typeof ease === 'function' ? ease : (curves[ease as keyof typeof curves] ?? curves.linear)
		this.moving = { from: { x: this.focus.x, z: this.focus.z }, to: { x: point.x, z: point.z }, seconds, elapsed: 0, ease: curve }
	}

	/** Whether a move is under way (`panTo`) */
	get panning(): boolean {
		return this.moving !== null
	}

	/** Stops a move where it has got to (`panTo`) */
	stopPan(): void {
		this.moving = null
	}

	/**
	 * Keeps the view in a part of the map, whatever the player does and whatever the code asks, till `free`: over a
	 * `bounds` for as long as it lasts. A view outside comes inside at once (`panTo` first for a move). A cinematic still
	 * goes where it likes; a part of no size pins the view to a point
	 *
	 * @throws RangeError for a part with its minimum over its maximum
	 */
	lock(bounds: CameraBounds): void {
		if (!(bounds.minX <= bounds.maxX && bounds.minZ <= bounds.maxZ))
			throw new RangeError(`A camera's lock has its minimum under its maximum: ${JSON.stringify(bounds)}`)
		this.lockedTo = { minX: bounds.minX, minZ: bounds.minZ, maxX: bounds.maxX, maxZ: bounds.maxZ }
		this.boundsMoved()
	}

	/** Lets go of the lock (`lock`): the view is held by `bounds` again */
	free(): void {
		if (!this.lockedTo) return
		this.lockedTo = undefined
		this.boundsMoved()
	}

	/** What the view is held in changed: the view inside it, and who wants to know told */
	private boundsMoved(): void {
		if (this.held) this.outside = true
		else this.place(this.focus, false)
		this.onBoundsChanged?.({ ...(this.holdsIn && { bounds: { ...this.holdsIn } }), locked: !!this.lockedTo })
	}

	/** What the view is held in now */
	private get holdsIn(): CameraBounds | undefined {
		return this.lockedTo ?? this.ownBounds
	}

	/** Puts the point the view looks at inside what it is held in, the height of the ground there at once or caught up with */
	private place(point: Vec2, snap: boolean): void {
		const bounds = this.holdsIn
		this.focus.x = clamp(point.x, bounds?.minX ?? 0, bounds?.maxX ?? this.terrain.width)
		this.focus.z = clamp(point.z, bounds?.minZ ?? 0, bounds?.maxZ ?? this.terrain.depth)
		if (snap) this.focusHeight = this.restHeight()
	}

	/**
	 * A share of the way to a point, for this frame: the share a thing `smoothing` seconds behind has to catch up in `dt`.
	 * What a smoothed follow does (`GameClient.follow`)
	 */
	chase(point: Vec2, dt: number, smoothing: number): void {
		this.moving = null
		const share = 1 - Math.exp(-dt / smoothing)
		this.place({ x: this.focus.x + (point.x - this.focus.x) * share, z: this.focus.z + (point.z - this.focus.z) * share }, false)
	}

	/**
	 * Where the camera is now. With what a shot added (`CinematicPose`: the lens in degrees, the roll, the height, the
	 * point looked at) while a shot has it; the RTS pose alone otherwise, so the editor's K keys a shot as the view is
	 */
	pose(): CinematicPose {
		const pose: CinematicPose = { x: this.focus.x, z: this.focus.z, distance: this.distance, yaw: this.yaw, pitch: this.pitch }
		if (this.staged) {
			const { shot } = this
			pose.fov = (shot.fov * 180) / Math.PI
			pose.roll = shot.roll
			if (shot.near !== REST_NEAR) pose.near = shot.near
			pose.height = shot.height
			if (shot.lookAt) pose.lookAt = { x: shot.lookAt.x, z: shot.lookAt.z, y: shot.lookAt.y - this.terrain.heightAt(shot.lookAt.x, shot.lookAt.z) }
		}
		return pose
	}

	/**
	 * Puts the camera at a pose at once: a cinematic moves it this way, a little every frame. A shot's lens, roll,
	 * height and point looked at are set with it, and what the pose leaves out of them is the RTS view's own (34°, no
	 * roll, the ground). While a cinematic holds the camera (`held`) it goes where it likes, off the map too; the
	 * player's camera stays over the map, inside what it is held in. Stops any move under way. A cut to another place
	 * (`cut`; told by a jump no moving shot makes in a frame when left out) has the height of the ground there at once
	 */
	setPose(pose: CinematicPose, cut?: boolean): void {
		this.moving = null
		if (this.held) {
			// a cut stands on its own ground from its first frame; a shot that moves goes smoothly over the bumps
			cut ??= Math.hypot(pose.x - this.focus.x, pose.z - this.focus.z) > Math.max(CUT_CELLS, pose.distance * CUT_SHARE)
			this.focus.x = pose.x
			this.focus.z = pose.z
			if (cut) this.focusHeight = this.terrain.heightAt(pose.x, pose.z)
		} else this.place(pose, false)
		this.distance = this.targetDistance = pose.distance
		this.anchor = null
		this.yaw = pose.yaw
		this.pitch = this.targetPitch = pose.pitch
		const { shot, shotTarget } = this
		shot.fov = shotTarget.fov = pose.fov === undefined ? REST_FOV : (pose.fov * Math.PI) / 180
		shot.near = pose.near ?? REST_NEAR
		shot.roll = shotTarget.roll = pose.roll ?? 0
		shot.height = shotTarget.height = pose.height ?? 0
		shot.lookAt = pose.lookAt
			? { x: pose.lookAt.x, y: this.terrain.heightAt(pose.lookAt.x, pose.lookAt.z) + (pose.lookAt.y ?? 0), z: pose.lookAt.z }
			: null
		this.staged = pose.fov !== undefined || pose.roll !== undefined || pose.height !== undefined || !!pose.lookAt
	}

	/**
	 * Eases back to how far and how steeply the player looks, from where a cinematic left the camera; and to the lens,
	 * the roll and the height the view has (the RTS view's own where left out), looking at the ground again
	 */
	easeTo(view: { distance: number; pitch: number; fov?: number; roll?: number; height?: number }): void {
		this.targetDistance = clamp(view.distance, this.closest, this.farthest)
		this.anchor = null
		this.targetPitch = view.pitch
		this.shotTarget.fov = view.fov === undefined ? REST_FOV : (view.fov * Math.PI) / 180
		this.shot.near = REST_NEAR
		this.shotTarget.roll = view.roll ?? 0
		this.shotTarget.height = view.height ?? 0
		this.shot.lookAt = null
	}

	/**
	 * Looks around by a drag of so many pixels, as Unity's right button does: across turns the view, up and down tilts
	 * it. It turns about where it looks
	 */
	look(dx: number, dy: number): void {
		this.yaw += dx * LOOK_SPEED
		this.tilt(dy * LOOK_SPEED)
	}

	/** Closer, or farther, by a drag of so many pixels: down brings it closer */
	dolly(dy: number): void {
		this.targetDistance = clamp(this.targetDistance * Math.exp(-dy * 0.005), this.closest, this.farthest)
		this.anchor = null
	}

	/**
	 * Looks at a part of the map, from far enough to see all of it, as Unity's F does: a box of the ground, in cells.
	 * As it looks now otherwise: as steep, turned as it is
	 */
	frame(box: { minX: number; minZ: number; maxX: number; maxZ: number }): void {
		this.lookAt({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 })
		const size = Math.max(box.maxX - box.minX, box.maxZ - box.minZ, 4)
		this.targetDistance = clamp((size * 0.75) / Math.tan(this.view.fov / 2), this.closest, this.farthest)
		this.anchor = null
	}

	/** Looks straight down at the ground, or (`false`) back at the slant it usually has */
	topDown(on = true): void {
		this.targetPitch = on ? MAX_PITCH : this.restPitch
	}

	/** Tilts the view by `radians`: up towards the horizon when less than 0, down towards the ground when more */
	tilt(radians: number): void {
		this.pitch = this.targetPitch = clamp(this.pitch + radians, MIN_PITCH, MAX_PITCH)
	}

	/** Eases back to the view it started with: as steep, as far, turned as it rests. It still looks where it looks */
	resetView(): void {
		this.targetPitch = this.restPitch
		this.targetDistance = clamp(this.restDistance, this.closest, this.farthest)
		this.anchor = null
		this.yaw = this.restYaw + Math.atan2(Math.sin(this.yaw - this.restYaw), Math.cos(this.yaw - this.restYaw))
	}

	/** Pans along the screen axes, in ground units */
	pan(right: number, forward: number): void {
		const sin = Math.sin(this.yaw)
		const cos = Math.cos(this.yaw)
		this.place({ x: this.focus.x + right * cos + forward * sin, z: this.focus.z - right * sin + forward * cos }, false)
	}

	private panByPixels(dx: number, dy: number): void {
		// ground units covered by one pixel at the focus point
		const scale = (2 * this.distance * Math.tan(this.view.fov / 2)) / this.canvas.clientHeight
		this.moving = null
		this.pan(dx * scale, (-dy * scale) / Math.sin(this.pitch))
	}

	/**
	 * Shakes the view for something heavy that happened at a spot: `strength` is how hard where the camera looks at it,
	 * and it is felt less the farther off it was, and not at all from beyond two screens away. Not at all where the
	 * player said no (`shakes`)
	 */
	shake(x: number, z: number, strength: number): void {
		if (!this.shakes || !(this.shakeScale > 0)) return
		const off = Math.hypot(x - this.focus.x, z - this.focus.z) / (this.distance * 2)
		if (off < 1) this.trembling = Math.max(this.trembling, strength * this.shakeScale * (1 - off))
	}

	/** Moves the camera one frame: keys, edge scrolling, drags, easing toward its targets and shake, with `dt` the seconds since the last frame */
	update(dt: number): void {
		if (this.held) {
			this.keys.clear()
			if (this.ownActions) this.actions.release()
			this.drag = null
			this.moving = null
			this.settle(dt)
			return
		}
		if (this.outside) {
			this.outside = false
			this.place(this.focus, false)
		}
		let right = 0
		let forward = 0
		// flying: Q and E go down and up rather than turn
		const down = (action: string) => (this.inputOn && this.actions.held(action) ? 1 : 0)
		const turn = this.turns && !this.flying ? down('camera.turnRight') - down('camera.turnLeft') : 0
		if (this.flying) {
			if (this.keys.has('KeyA')) right -= 1
			if (this.keys.has('KeyD')) right += 1
			if (this.keys.has('KeyW')) forward += 1
			if (this.keys.has('KeyS')) forward -= 1
			const fast = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 3 : 1
			const climb = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0)
			if (climb) this.targetDistance = clamp(this.targetDistance * Math.exp(climb * dt * 1.5 * fast), this.closest, this.farthest)
			if (fast > 1 && (right || forward)) {
				right *= fast
				forward *= fast
			}
		} else {
			// let go of flying: what was held of it is no longer
			for (const code of FLY_KEYS) if (code !== 'KeyQ' && code !== 'KeyE') this.keys.delete(code)
		}

		right += down('camera.right') - down('camera.left')
		forward += down('camera.up') - down('camera.down')

		if (this.edgePan && this.pointer && !this.drag && document.hasFocus()) {
			// by the edges of the view on the page, which is all of the window only when the game is: a pointer over the
			// page around it moves nothing
			const view = this.placeOnPage(dt)
			const x = this.pointer.x - view.left
			const y = this.pointer.y - view.top
			const inside = this.insideEdges && this.pointer.onView
			// an edge of the view that is the window's: what is over it there (a bar of the HUD) scrolls too
			const edge = (atWindow: boolean) => atWindow || inside
			if (x >= 0 && y >= 0 && x <= view.width && y <= view.height) {
				if (x <= this.edgeSize && edge(view.left <= 0)) right -= 1
				else if (x >= view.width - this.edgeSize && edge(view.right >= window.innerWidth - 1)) right += 1
				if (y <= this.edgeSize && edge(view.top <= 0)) forward += 1
				else if (y >= view.height - this.edgeSize && edge(view.bottom >= window.innerHeight - 1)) forward -= 1
			}
		}

		if (right || forward) {
			const length = Math.hypot(right, forward)
			// three times as fast when flying with Shift: the keys say so by how far they go
			const boost = Math.max(Math.abs(right), Math.abs(forward)) > 1.5 ? 3 : 1
			const speed = this.panSpeed * (this.distance / 32) * dt * boost
			this.moving = null
			this.pan((right / length) * speed, (forward / length) * speed)
		}
		if (this.moving) {
			const { from, to, seconds, ease: curve } = this.moving
			const done = Math.min((this.moving.elapsed += dt) / seconds, 1)
			const along = curve(done)
			this.place({ x: from.x + (to.x - from.x) * along, z: from.z + (to.z - from.z) * along }, false)
			if (done >= 1) this.moving = null
		}

		const ease = 1 - Math.exp(-dt * 10)
		if (turn) {
			this.yaw += turn * this.rotateSpeed * dt
		} else if (this.springBack && this.yaw !== this.restYaw) {
			// let go: swing back to the usual view, the short way round
			let off = this.yaw - this.restYaw
			off = Math.atan2(Math.sin(off), Math.cos(off)) * (1 - ease)
			this.yaw = Math.abs(off) < 0.001 ? this.restYaw : this.restYaw + off
		}
		const wasDistance = this.distance
		this.distance += (this.targetDistance - this.distance) * ease
		// the view scales about what it looks at: this moves that so that the anchor stays where it is on the screen
		if (this.anchor) {
			const stay = 1 - this.distance / wasDistance
			this.place({ x: this.focus.x + (this.anchor.x - this.focus.x) * stay, z: this.focus.z + (this.anchor.z - this.focus.z) * stay }, false)
			if (Math.abs(this.targetDistance - this.distance) < 1e-3) this.anchor = null
		}
		if (this.pitchCurve) this.targetPitch = this.curvedPitch(this.pitchCurve)
		this.pitch += (this.targetPitch - this.pitch) * ease
		// what a shot added eases back to the RTS view's own once the cinematic has let go
		const { shot, shotTarget } = this
		if (this.staged) {
			shot.fov += (shotTarget.fov - shot.fov) * ease
			shot.roll += (shotTarget.roll - shot.roll) * ease
			shot.height += (shotTarget.height - shot.height) * ease
			if (
				!shot.lookAt &&
				Math.abs(shot.fov - shotTarget.fov) < 1e-4 &&
				Math.abs(shot.roll - shotTarget.roll) < 1e-4 &&
				Math.abs(shot.height - shotTarget.height) < 1e-3
			) {
				shot.fov = shotTarget.fov
				shot.roll = shotTarget.roll
				shot.height = shotTarget.height
				this.staged = shotTarget.fov !== REST_FOV || shotTarget.roll !== 0 || shotTarget.height !== 0
			}
		}
		this.settle(dt)
	}

	/**
	 * Where the view is on the page, for its edges: measured four times a second and after the window changed, not every
	 * frame, as measuring has the browser lay the whole page out there and then
	 */
	private placeOnPage(dt: number): DOMRect {
		this.measured += dt
		if (!this.onPage || this.measured >= MEASURED_EVERY) {
			this.onPage = this.canvas.getBoundingClientRect()
			this.measured = 0
		}
		return this.onPage
	}
	private onPage?: DOMRect
	private measured = 0

	/** How steep a curve says the view is at its distance, in radians, as steep as a view may be */
	private curvedPitch(curve: (distance: number) => number): number {
		return clamp((curve(this.distance) * Math.PI) / 180, MIN_PITCH, MAX_PITCH)
	}

	/**
	 * The point on the level of the ground looked at that is under the pointer, from where the camera stands: nothing
	 * off the view's page, or over the horizon
	 */
	private groundUnder(pointer: { clientX: number; clientY: number }): Vec2 | null {
		const view = this.canvas.getBoundingClientRect()
		if (!view.width || !view.height) return null
		const across = ((pointer.clientX - view.left) / view.width) * 2 - 1
		const up = 1 - ((pointer.clientY - view.top) / view.height) * 2
		const half = Math.tan(this.view.fov / 2)
		const sinYaw = Math.sin(this.yaw)
		const cosYaw = Math.cos(this.yaw)
		const sinPitch = Math.sin(this.pitch)
		const cosPitch = Math.cos(this.pitch)
		const right = across * half * (view.width / view.height)
		if (this.ortho) {
			// every ray is the same: what is under the pointer is off the middle as the pointer is, stretched along the slant
			const forward = (up * half * this.distance) / sinPitch
			const wide = right * this.distance
			return { x: this.focus.x + wide * cosYaw + forward * sinYaw, z: this.focus.z - wide * sinYaw + forward * cosYaw }
		}
		// the ray through the pointer, as the view's forward, right and up make it
		const rayY = -sinPitch + up * half * cosPitch
		if (rayY > -0.02) return null
		const along = (sinPitch * this.distance) / -rayY
		const flat = cosPitch + up * half * sinPitch
		const horizontal = cosPitch * this.distance
		return {
			x: this.focus.x - sinYaw * horizontal + along * (flat * sinYaw + right * cosYaw),
			z: this.focus.z - cosYaw * horizontal + along * (flat * cosYaw - right * sinYaw)
		}
	}

	/** The height the view rests at: the ground's it looks at, or the one it was given, which a cinematic has no use for */
	private restHeight(): number {
		return this.level === undefined || this.held ? this.terrain.heightAt(this.focus.x, this.focus.z) : this.level
	}

	/** The height of the ground it looks at caught up with, the shaking calmed, and the camera put where it goes */
	private settle(dt: number): void {
		const ease = 1 - Math.exp(-dt * 10)
		this.focusHeight += (this.restHeight() - this.focusHeight) * ease
		this.trembling = Math.max(this.trembling - dt * SETTLE, 0)
		this.apply()
	}

	private apply(): void {
		const { shot, view, pivot } = this
		const { position, target } = view
		const horizontal = Math.cos(this.pitch) * this.distance
		// the point the camera is placed by: on the ground it looks at, or a shot's height above it
		pivot.x = this.focus.x
		pivot.y = this.focusHeight + shot.height
		pivot.z = this.focus.z
		position[0] = pivot.x - Math.sin(this.yaw) * horizontal
		position[1] = pivot.y + Math.sin(this.pitch) * this.distance
		position[2] = pivot.z - Math.cos(this.yaw) * horizontal
		// a shot may look elsewhere than where it stands by: a camera on a rail watching the hero
		const at = shot.lookAt ?? pivot
		target[0] = at.x
		target[1] = at.y
		target[2] = at.z
		if (this.trembling > 0) {
			// all of it moves together, so the ground jolts rather than the view turning
			const by = this.trembling * JOLT
			const x = (Math.random() - 0.5) * by
			const y = (Math.random() - 0.5) * 0.6 * by
			const z = (Math.random() - 0.5) * by
			position[0] += x
			position[1] += y
			position[2] += z
			target[0] += x
			target[1] += y
			target[2] += z
		}
		// as far as a view from up there sees; a view of a game keeps the plane it always had
		view.far = Math.max(FAR_PLANE, this.distance * FAR_PER_DISTANCE)
		// the lens, and the horizon tilted
		view.fov = shot.fov
		view.near = shot.near
		view.roll = shot.roll
		// without perspective: as much of the ground as the lens sees where it looks
		if (this.ortho) {
			this.orthoView.halfHeight = this.distance * Math.tan(shot.fov / 2)
			view.ortho = this.orthoView
		} else view.ortho = undefined
		const { driven } = this
		if (driven) {
			driven.fov = view.fov
			driven.near = view.near
			driven.far = view.far
		}
	}

	/**
	 * Has a renderer's camera follow this one (`renderer.camera`): it stands and looks where `view` does from now on
	 * (the very arrays), and takes its lens and its planes each time the view is placed. The renderer's camera has no
	 * tilt of the horizon and no view without perspective of its own yet: `view.roll` and `view.ortho` say them
	 */
	drive(camera: CameraState): void {
		this.driven = camera
		camera.position = this.view.position
		camera.target = this.view.target
		camera.fov = this.view.fov
		camera.near = this.view.near
		camera.far = this.view.far
	}

	/** Where the camera stands: `view.position` */
	get eye(): readonly [number, number, number] {
		return this.view.position
	}

	/** The lens now, in radians: the RTS view's own, or a shot's */
	get fovNow(): number {
		return this.view.fov
	}

	/** The view's right along the ground, of length 1, into `out`: by how it is turned, whatever a shot looks at */
	rightTo(out: Vec2): Vec2 {
		out.x = Math.cos(this.yaw)
		out.z = -Math.sin(this.yaw)
		return out
	}

	/** Removes the camera's listeners */
	dispose(): void {
		for (const dispose of this.disposers) dispose()
		this.disposers.length = 0
	}
}

/**
 * Puts a camera where a pose says, as the RTS camera places its own: over the ground at `x`, `z` (and its height
 * there, and a shot's `height` above it), `distance` away, turned by `yaw`, as steep as `pitch`, with the lens, the
 * roll and a point looked at. For a second camera on a shot: a transition's old shot played live
 */
export function placeCamera(view: ViewCamera, pose: CinematicPose, heightAt: (x: number, z: number) => number = () => 0): void {
	const horizontal = Math.cos(pose.pitch) * pose.distance
	const x = pose.x
	const y = heightAt(pose.x, pose.z) + (pose.height ?? 0)
	const z = pose.z
	view.position[0] = x - Math.sin(pose.yaw) * horizontal
	view.position[1] = y + Math.sin(pose.pitch) * pose.distance
	view.position[2] = z - Math.cos(pose.yaw) * horizontal
	if (pose.lookAt) {
		view.target[0] = pose.lookAt.x
		view.target[1] = heightAt(pose.lookAt.x, pose.lookAt.z) + (pose.lookAt.y ?? 0)
		view.target[2] = pose.lookAt.z
	} else {
		view.target[0] = x
		view.target[1] = y
		view.target[2] = z
	}
	view.fov = pose.fov === undefined ? REST_FOV : (pose.fov * Math.PI) / 180
	view.near = pose.near ?? REST_NEAR
	view.roll = pose.roll ?? 0
}

/** Pixels in a line and in a page of a wheel that says how far it went by those (Firefox's lines, a page turned) */
const LINE = 16
const PAGE = 800

/** How far a wheel went, in pixels, whatever it counted in (`deltaMode`): a mouse that says lines zooms as one that says pixels */
export const wheelPixels = (event: Pick<WheelEvent, 'deltaY' | 'deltaMode'>): number =>
	event.deltaY * (event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? PAGE : 1)
