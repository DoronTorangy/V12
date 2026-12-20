/**
 * The ground a camera sees: where the corners of its view meet it (the minimap's outline of the view, how far the
 * sun's shadows are drawn) and how far the shadows go for that. `game/sceneSetup.ts`'s `viewCornersOf`, `groundCorner`
 * and `fitShadows` with `WorldShadows.fit`'s sum, on `CameraMaths` and the renderer's sun rather than on a scene.
 */
import type { Terrain, Vec2 } from '@v12-engine/engine'
import type { PickRay } from '#client/client/pickBox'
import type { CameraMaths } from './CameraMaths'

/**
 * Where a ray from the camera meets the ground at `ground` high, no farther than `reach` from `focus` along the ground:
 * a ray that meets it beyond, or never (it goes up, or along), is cut there, the way it points. Into `out`
 */
export function groundCornerTo(
	origin: { x: number; y: number; z: number },
	direction: { x: number; y: number; z: number },
	ground: number,
	focus: Vec2,
	reach: number,
	out: Vec2
): Vec2 {
	const down = direction.y < -1e-4
	const t = down ? (ground - origin.y) / direction.y : reach * 4
	// along the ground the way it points, when it points straight down there is no way: where it is
	const along = Math.hypot(direction.x, direction.z) || 1
	const x = down ? origin.x + direction.x * t : origin.x + (direction.x / along) * t
	const z = down ? origin.z + direction.z * t : origin.z + (direction.z / along) * t
	const dx = x - focus.x
	const dz = z - focus.z
	const far = Math.hypot(dx, dz)
	if (far <= reach) {
		out.x = x
		out.z = z
	} else {
		out.x = focus.x + (dx / far) * reach
		out.z = focus.z + (dz / far) * reach
	}
	return out
}

const CORNER_RAY: PickRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }

/**
 * Where the corners of the view meet the ground, as a flat plane at the height under what the camera looks at
 * (`focus`): close enough, and unlike the terrain it is there beyond the edge of the map. No farther from what the
 * camera looks at than the map is across: a corner that meets the ground far off at a shallow pitch, or above the
 * horizon not at all, is that far along its way. Clockwise from the top left, into `out`'s four
 */
export function viewCornersTo(maths: CameraMaths, focus: Vec2, terrain: Terrain, out: Vec2[]): Vec2[] {
	const { width, height } = maths
	const ground = terrain.heightAt(focus.x, focus.z)
	const reach = Math.hypot(terrain.width, terrain.depth)
	for (let corner = 0; corner < 4; corner++) {
		const ray = maths.rayTo(corner === 1 || corner === 2 ? width : 0, corner >= 2 ? height : 0, CORNER_RAY)
		groundCornerTo(ray.origin, ray.direction, ground, focus, reach, (out[corner] ??= { x: 0, z: 0 }))
	}
	return out
}

/** As `viewCornersTo`, in a new array */
export const viewCorners = (maths: CameraMaths, focus: Vec2, terrain: Terrain): Vec2[] => viewCornersTo(maths, focus, terrain, [])

/** How far from the camera the farthest corner of the ground it sees is, in cells: what the shadows are fitted to */
export function farthestGround(corners: readonly Vec2[], eye: { x: number; y: number; z: number }, terrain: Terrain): number {
	let farthest = 0
	for (const corner of corners)
		farthest = Math.max(farthest, Math.hypot(corner.x - eye.x, terrain.heightAt(corner.x, corner.z) - eye.y, corner.z - eye.z))
	return farthest
}

/** Beyond what the camera sees of the ground, how much farther the shadows are drawn: what casts onto the view from outside it */
const SHADOW_REACH = 10
/** The shadows are drawn this far at most, and at least, where a map says nothing */
const SHADOW_FARTHEST = 90
const SHADOW_NEAREST = 24
/** The distance is followed in steps this long: a cascade is drawn at another scale only as the zoom crosses one */
const SHADOW_STEP = 8
/** How fast the distance eases to a step, a second */
const SHADOW_EASE = 6
/** The fade at the shadows' end is this share of their distance at most */
const FADE_SHARE = 0.5

/** What a map says of how far its shadows go (`MapShadows.distance`, `fade`): 0 for a distance fitted to the view */
export interface ShadowReach {
	distance: number
	fade: number
}

/**
 * How far the sun's shadows are drawn for a view whose farthest ground is `farthest` cells off: the map's own
 * distance where it says one, else the view's with a margin, in steps, between the nearest and the farthest (or
 * where the map's fog starts, where that is later)
 */
export function shadowDistanceFor(farthest: number, asked = 0, fogStart = 0): number {
	if (asked > 0) return asked
	return Math.min(Math.max(SHADOW_FARTHEST, fogStart), Math.max(SHADOW_NEAREST, Math.ceil((farthest + SHADOW_REACH) / SHADOW_STEP) * SHADOW_STEP))
}

/**
 * The sun's shadows drawn as far as the camera sees ground, eased from step to step: `WorldShadows.fit`'s sum, kept
 * from frame to frame. `distance` is what the renderer's sun takes (`renderer.sun.shadowDistance`); `far` and
 * `fadeWidth` where the shadows end and over how many cells they fade out there
 */
export class ShadowFit {
	/** How far the shadows are drawn now */
	distance = 0
	/** Where they end: the camera's far plane where that is nearer */
	far = 0
	/** Over how many cells they fade out before `far` */
	fadeWidth = 0.001
	private fitted = false

	/**
	 * Fits the shadows to a view whose farthest ground is `farthest` cells from the camera (`farthestGround`), eased
	 * over the `seconds` gone since the last frame (at once the first time, and when left out). Once a frame
	 */
	fit(farthest: number, seconds = Infinity, options: { reach?: ShadowReach; fogStart?: number; cameraFar?: number } = {}): number {
		const wanted = shadowDistanceFor(farthest, options.reach?.distance ?? 0, options.fogStart ?? 0)
		const from = this.distance
		const eased = this.fitted ? from + (wanted - from) * (1 - Math.exp(-seconds * SHADOW_EASE)) : wanted
		const next = Math.abs(wanted - eased) < 0.25 ? wanted : eased
		this.fitted = true
		this.distance = next
		const { cameraFar = 0 } = options
		this.far = cameraFar > 0 ? Math.min(next, cameraFar) : next
		this.fadeWidth = Math.max(Math.min(options.reach?.fade ?? 0, this.far * FADE_SHARE), 0.001)
		return next
	}

	/** Forgets what it eased from: the next fit is at once (a new map) */
	reset(): void {
		this.fitted = false
	}
}
