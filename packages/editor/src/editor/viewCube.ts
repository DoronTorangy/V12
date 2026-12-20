/*
 * The view cube (EDF7, as Unity's and Blender's gizmo): a small cube in the scene's corner that turns as the view does,
 * each face a way to look from. This is its geometry, with no page: where each face stands on the screen for a view's
 * turn and steepness, and which are in sight. The faces are named by the side of the map they are on (north is the map's
 * largest z, where the view looks at rest and the minimap has its top); there is no underside, the view never goes below
 * the ground.
 */

/**
 * A way to look from, by the face of the view cube it is: from above, or from a side of the map
 *
 * @beta
 */
export type ViewFace = 'top' | 'south' | 'east' | 'north' | 'west'

/**
 * Every face, in the order they are drawn and listed
 *
 * @beta
 */
export const VIEW_FACES: readonly ViewFace[] = ['top', 'south', 'east', 'north', 'west']

/**
 * What a face says on itself
 *
 * @beta
 */
export const VIEW_FACE_LABELS: Readonly<Record<ViewFace, string>> = { top: 'Top', south: 'S', east: 'E', north: 'N', west: 'W' }

/**
 * The turn of the view (`yaw`, in radians) that looks from each side: 0 is the view at rest, from the south looking
 * north; the camera stands at `-(sin yaw, cos yaw)` from what it looks at
 *
 * @beta
 */
export const VIEW_FACE_YAW: Readonly<Record<Exclude<ViewFace, 'top'>, number>> = {
	south: 0,
	east: -Math.PI / 2,
	north: Math.PI,
	west: Math.PI / 2
}

type Vec3 = readonly [number, number, number]

/** The face's outward normal, and the two directions its label is written along (across, then down), in the map's axes */
const FACES: Record<ViewFace, { normal: Vec3; across: Vec3; down: Vec3 }> = {
	top: { normal: [0, 1, 0], across: [1, 0, 0], down: [0, 0, -1] },
	south: { normal: [0, 0, -1], across: [1, 0, 0], down: [0, -1, 0] },
	east: { normal: [1, 0, 0], across: [0, 0, 1], down: [0, -1, 0] },
	north: { normal: [0, 0, 1], across: [-1, 0, 0], down: [0, -1, 0] },
	west: { normal: [-1, 0, 0], across: [0, 0, -1], down: [0, -1, 0] }
}

/** A face turned less than this to the viewer (about 14 degrees; past it the label is squashed past reading) is a sliver nobody could click: not in sight */
const EDGE_ON = 0.25

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * A face of the cube as it stands on the screen: whether it faces the viewer, where its middle is (x right, y down, from
 * the cube's middle, in units of the cube's half-side), and the matrix of the 2D transform that lays a square element
 * on it (`matrix(a b c d)`: the label's across and down, as they are on the screen)
 *
 * @beta
 */
export interface CubeFace {
	/** Which face of the cube it is */
	face: ViewFace
	/** Facing the viewer: the others are behind the cube */
	visible: boolean
	/** How much it faces the viewer, 0 edge-on, 1 square on: for its shade */
	facing: number
	/** Where its middle is across the screen, from the cube's middle, in units of the cube's half-side; right is positive */
	x: number
	/** Where its middle is down the screen, from the cube's middle, in units of the cube's half-side; down is positive */
	y: number
	/** `[a, b, c, d]` of `matrix(a, b, c, d, 0, 0)` */
	matrix: [number, number, number, number]
}

/**
 * Where each face of the cube stands for a view turned `yaw` and steep by `pitch` (radians, 90 degrees straight down),
 * with the cube's half-side as the unit
 *
 * @beta
 */
export function cubeFaces(yaw: number, pitch: number): CubeFace[] {
	const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
	// the view's forward, right and up, in the map's axes (x east, y up, z north)
	const forward: Vec3 = [sy * cp, -sp, cy * cp]
	const right: Vec3 = [cy, 0, -sy]
	const up: Vec3 = [sp * sy, cp, sp * cy]
	const onScreen = (d: Vec3): [number, number] => [dot(d, right), -dot(d, up)]
	return VIEW_FACES.map((face) => {
		const { normal, across, down } = FACES[face]
		const [x, y] = onScreen(normal)
		const [a, b] = onScreen(across)
		const [c, d] = onScreen(down)
		const facing = -dot(normal, forward)
		return { face, visible: facing > EDGE_ON, facing: Math.max(facing, 0), x, y, matrix: [a, b, c, d] }
	})
}

/**
 * The face of the cube that is the view's now, if the view is square on to one: looking from above, or turned to a side
 * within `tolerance` radians (at any steepness)
 *
 * @beta
 */
export function faceLookedFrom(yaw: number, pitch: number, tolerance = 0.02): ViewFace | undefined {
	if (Math.abs(pitch - Math.PI / 2) < 0.05) return 'top'
	const turn = (to: number) => Math.abs(Math.atan2(Math.sin(yaw - to), Math.cos(yaw - to)))
	for (const [face, to] of Object.entries(VIEW_FACE_YAW)) if (turn(to) < tolerance) return face as ViewFace
	return undefined
}
