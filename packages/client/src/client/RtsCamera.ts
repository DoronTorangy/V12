import { Actions } from './actions'
import { type Ease } from './viewTimers'

/**
 * Settings for an RTS camera: its angle, how near and far it goes, its speed and its edges
 *
 * @beta
 */
export interface RtsCameraOptions {
	/**
	 * Degrees between the view direction and the ground, the same at every zoom: 56 when left out. A game's view with
	 * neither this nor `pitchCurve` tilts as it zooms, as the examples' do (`zoomPitch`)
	 */
	pitch?: number
	/** How close the view comes, in cells: 12 when left out */
	minDistance?: number
	/** How far the view goes, in cells: 48 when left out. `RtsCamera.setLimits` changes both while the game runs */
	maxDistance?: number
	/** The distance the view starts at, in cells: 32 when left out, kept between the nearest and the farthest */
	distance?: number
	/** How fast the wheel zooms, times the usual: 1 when left out */
	zoomSpeed?: number
	/** Whether the wheel zooms about what is under the pointer, which stays there, rather than about the middle of the view. No when left out */
	zoomToPointer?: boolean
	/**
	 * How steep the view is at a distance, in degrees, instead of `pitch`: closer is flatter, as in classic RTS games
	 * (`(distance) => 40 + distance * 0.4`). While there is one it has the say over `tilt` and `topDown`
	 */
	pitchCurve?: (distance: number) => number
	/**
	 * Past this distance the view looks at the map rather than from in it, as an editor's does: the map's mist and what
	 * is left out by distance (`DetailLook.cull`, a level's `draw: 'none'`) move away by as much as the view is farther
	 * than this, so they look from up there as they do from here. A game's camera stays in its look when left out
	 */
	overviewFrom?: number
	/**
	 * The height the view goes over, in world units, whatever the ground under it does: it slides level past banks, rivers and steps, as in a MOBA.
	 * Left out, it rises and falls with the ground it looks at. A cinematic's shots stand on the ground all the same
	 */
	level?: number
	/** Pixels from the screen edge where the view starts to scroll */
	edgeSize?: number
	/** Where the player may look, in world units: a part of the map. The whole map when left out */
	bounds?: CameraBounds
	/** Degrees the view rests turned by, and swings back to once the keys that turn it are let go of: 0 looks north */
	yaw?: number
	/** Whether the player may turn the view (Q and E, where the keys are as they come). Yes when left out */
	turn?: boolean
}

/** What the camera asks of the actions: whether its keys are held, whether a button is the one that drags */
export type CameraActions = Pick<Actions, 'held' | 'is' | 'keyUp' | 'release'> & { keyDown(event: KeyboardEvent): boolean }

/**
 * How close and how far the view may zoom, in cells (`RtsCamera.setLimits`)
 *
 * @beta
 */
export interface CameraLimits {
	/** How close the view comes */
	min?: number
	/** How far the view goes */
	max?: number
}

/**
 * A part of the map the camera looks at, at most
 *
 * @beta
 */
export interface CameraBounds {
	/** The west edge the camera's focus may reach, in world units */
	minX: number
	/** The north edge the camera's focus may reach, in world units */
	minZ: number
	/** The east edge the camera's focus may reach, in world units */
	maxX: number
	/** The south edge the camera's focus may reach, in world units */
	maxZ: number
}

/**
 * What the view is held in has changed (`RtsCamera.lock`, `free`, `bounds`): told to `GameClient.on('boundsChanged')`
 * and `GameView.on`'s `boundsChanged`
 *
 * @beta
 */
export interface BoundsChanged {
	/** What the view is held in now: the lock's where there is one, else the bounds. The whole map when left out */
	bounds?: CameraBounds
	/** Whether that is a lock, which `free` lets go of */
	locked: boolean
}

/**
 * How the view moves over to a point: in `seconds`, by an ease (`inOutQuad` when left out): a curve, or one of
 * `viewTimers.ease` by name. Straight there with no `seconds`, or 0
 *
 * @beta
 */
export interface CameraMove {
	/** How long it takes. At once when left out, or 0 */
	seconds?: number
	/** How it gets there: a curve, or one of `viewTimers.ease` by name */
	ease?: Ease | string
}

/**
 * Where the camera is, the way the RTS camera thinks of it: the point it looks at, how far back, which way and how steeply
 *
 * @beta
 */
export interface CameraPose {
	/** Where on the map the camera looks at, along the x axis */
	x: number
	/** Where on the map the camera looks at, along the z axis */
	z: number
	/** How far back the camera is from what it looks at, in cells */
	distance: number
	/** Rotation around the vertical axis, in radians. 0 looks north */
	yaw: number
	/** Between the view direction and the ground, in radians */
	pitch: number
}

/**
 * A pose with what a cinematic's shot may add to the RTS view (cinematic plan B1): the lens, the horizon's tilt, a
 * point to look at other than the ground. What a shot leaves out is the RTS view's own (`fov` 34°, no roll, the ground
 * itself); once the cinematic lets go, the camera eases back to those
 *
 * @beta
 */
export interface CinematicPose extends CameraPose {
	/**
	 * The lens: the angle the view takes in from top to bottom, in degrees. 34 is the RTS view's; a long lens (20)
	 * flattens the depth, a wide one (70) stretches it
	 */
	fov?: number
	/** The horizon tilted, in radians: a Dutch angle. Positive tilts it clockwise as the player sees it */
	roll?: number
	/**
	 * Nothing nearer to the camera than this is drawn, in cells: 1 when left out, as in the RTS view. A camera that comes
	 * closer than that to somebody's face needs less (0.2), or it looks through what it stands before
	 */
	near?: number
	/** How far above the ground the point looked at is: a unit's head rather than its feet, a tower's top */
	height?: number
	/**
	 * What the camera looks at, instead of the point it is placed by: it stands where `x`, `z`, `distance`, `yaw` and
	 * `pitch` put it, and turns to this (`y` above the ground there, 0 when left out). A camera on a rail watching the
	 * hero
	 */
	lookAt?: { x: number; z: number; y?: number }
}

/**
 * The lens of the RTS view, in radians: what `CinematicPose.fov` eases back to
 *
 * @internal
 */
export const REST_FOV = 0.6

/** How steep the view gets as it zooms out, at most, in degrees, where the game says nothing of it (`zoomPitch`) */
const ZOOM_PITCH_MOST = 56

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

/** Pixels in a line and in a page of a wheel that says how far it went by those (Firefox's lines, a page turned) */
const LINE = 16

const PAGE = 800

/** How far a wheel went, in pixels, whatever it counted in (`deltaMode`): a mouse that says lines zooms as one that says pixels */
export const wheelPixels = (event: Pick<WheelEvent, 'deltaY' | 'deltaMode'>): number =>
	event.deltaY * (event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? PAGE : 1)
