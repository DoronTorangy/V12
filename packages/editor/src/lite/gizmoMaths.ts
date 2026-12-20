/**
 * The maths of the handles on a selection, with no renderer in it: where a ray of the view meets a handle, and how
 * far a drag of one has gone. The handles are those the editor's tools use (`tools/gizmo.ts`): arrows to move along
 * x and z (and up, for doodads alone), a ring to turn about the vertical (and two more to tip a doodad), a cube to
 * resize evenly (and one an axis for a doodad). They sit at a place, turned about the vertical by `yaw` (a single
 * object's facing, where its own axes were asked for), and are as long as `size` cells: a share of how far the eye
 * is, so that they are as big on the screen wherever the selection stands.
 *
 * The world is the engine's: left-handed, y up; a turn about the vertical by `yaw` takes +z towards +x, as an
 * object's facing does.
 */
export type Axis = 'x' | 'y' | 'z'
export type GizmoKind = 'move' | 'turn' | 'size'
/** A handle: an arrow, a ring or a cube of an axis, or the one cube in the middle that resizes evenly (`size`) */
export type HandleId = `${GizmoKind}:${Axis}` | 'size'

export type Point = readonly [number, number, number]
export interface Ray {
	origin: { x: number; y: number; z: number }
	/** Of length 1 */
	direction: { x: number; y: number; z: number }
}
/** Where the handles sit, and how they are turned about the vertical */
export interface GizmoPose {
	x: number
	y: number
	z: number
	yaw: number
}

/** A ring's radius, an arrow's head and a cube's half size, as shares of the handles' size */
export const RING = 0.8
export const HEAD = 0.18
export const CUBE = 0.07
/** How far from a handle's line, as a share of the handles' size, the pointer still has it */
export const REACH = 0.09
/** How much of the eye's distance the handles are long */
export const SIZE_OF_DISTANCE = 0.16

/** An axis of the handles in the world: x and z turned about the vertical by `yaw`, y as it is */
export function axisOf(axis: Axis, yaw = 0): Point {
	const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
	return axis === 'x' ? [c, 0, -s] : axis === 'z' ? [s, 0, c] : [0, 1, 0]
}

/** How long the handles are, for an eye that far from them */
export const sizeAt = (pose: GizmoPose, eye: { x: number; y: number; z: number }): number =>
	Math.max(Math.hypot(pose.x - eye.x, pose.y - eye.y, pose.z - eye.z) * SIZE_OF_DISTANCE, 0.05)

/**
 * How far along a line (through `p`, along `d` of length 1) the point of it nearest a ray is, and how far along the
 * ray the ray's own nearest point: nothing where the two run alongside each other
 */
export function alongLine(ray: Ray, p: Point, d: Point): { line: number; ray: number } | undefined {
	const { origin: o, direction: r } = ray
	const [wx, wy, wz] = [p[0] - o.x, p[1] - o.y, p[2] - o.z]
	const b = d[0] * r.x + d[1] * r.y + d[2] * r.z
	const dw = d[0] * wx + d[1] * wy + d[2] * wz
	const rw = r.x * wx + r.y * wy + r.z * wz
	const denominator = 1 - b * b
	if (denominator < 1e-6) return undefined
	return { line: (b * rw - dw) / denominator, ray: (rw - b * dw) / denominator }
}

/** How far a ray passes from a point, and how far along the ray it is nearest */
export function fromPoint(ray: Ray, p: Point): { away: number; ray: number } {
	const { origin: o, direction: r } = ray
	const along = (p[0] - o.x) * r.x + (p[1] - o.y) * r.y + (p[2] - o.z) * r.z
	return { away: Math.hypot(o.x + r.x * along - p[0], o.y + r.y * along - p[1], o.z + r.z * along - p[2]), ray: along }
}

/** Where a ray meets the plane through `p` across `n`: nothing where it runs along it, or meets it behind its start */
export function onPlane(ray: Ray, p: Point, n: Point): Point | undefined {
	const { origin: o, direction: r } = ray
	const facing = r.x * n[0] + r.y * n[1] + r.z * n[2]
	if (Math.abs(facing) < 1e-6) return undefined
	const t = ((p[0] - o.x) * n[0] + (p[1] - o.y) * n[1] + (p[2] - o.z) * n[2]) / facing
	return t < 0 ? undefined : [o.x + r.x * t, o.y + r.y * t, o.z + r.z * t]
}

/**
 * The angle about an axis through `p` of where a ray meets the plane across it, growing the way a turn about that
 * axis does (about y: +z towards +x, a facing; about x: +y towards +z, a pitch; about z: +x towards +y, a roll).
 * The rings of x and z are the world's: only the vertical one turns with `yaw`, which changes nothing of its angle
 */
export function angleAbout(ray: Ray, p: Point, axis: Axis): number | undefined {
	const at = onPlane(ray, p, axisOf(axis))
	if (!at) return undefined
	const [dx, dy, dz] = [at[0] - p[0], at[1] - p[1], at[2] - p[2]]
	return axis === 'y' ? Math.atan2(dx, dz) : axis === 'x' ? Math.atan2(dz, dy) : Math.atan2(dy, dx)
}

/** The handles of a kind: the flat map's (x and z, the vertical ring, the one cube), or all three axes for doodads alone */
export function handlesOf(kind: GizmoKind, threeD: boolean): HandleId[] {
	if (kind === 'move') return threeD ? ['move:x', 'move:y', 'move:z'] : ['move:x', 'move:z']
	if (kind === 'turn') return threeD ? ['turn:x', 'turn:y', 'turn:z'] : ['turn:y']
	return threeD ? ['size', 'size:x', 'size:y', 'size:z'] : ['size']
}

export const axisOfHandle = (handle: HandleId): Axis | undefined => (handle === 'size' ? undefined : (handle.slice(-1) as Axis))

/** The handle of a kind a ray of the view goes nearest, within reach: none where it passes them all by */
export function handleAt(ray: Ray, pose: GizmoPose, kind: GizmoKind, threeD: boolean, size: number): HandleId | undefined {
	const p: Point = [pose.x, pose.y, pose.z]
	const reach = size * REACH
	let best = reach
	let found: HandleId | undefined
	const consider = (handle: HandleId, away: number, along: number) => {
		if (along <= 0 || away >= best) return
		best = away
		found = handle
	}
	for (const handle of handlesOf(kind, threeD)) {
		const axis = axisOfHandle(handle)
		if (!axis) {
			// the cube in the middle: a little easier to take than a line
			const near = fromPoint(ray, p)
			consider(handle, near.away * 0.6, near.ray)
			continue
		}
		const d = axisOf(axis, axis === 'y' ? 0 : pose.yaw)
		if (kind === 'turn') {
			const at = onPlane(ray, p, axisOf(axis))
			if (at) consider(handle, Math.abs(Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]) - size * RING), 1)
		} else if (kind === 'size') {
			const near = fromPoint(ray, [p[0] + d[0] * size, p[1] + d[1] * size, p[2] + d[2] * size])
			consider(handle, near.away * 0.6, near.ray)
		} else {
			// an arrow: from a little off the middle (the other arrows start there too) to its tip
			const nearest = alongLine(ray, p, d)
			if (!nearest) continue
			const s = Math.min(Math.max(nearest.line, size * 0.2), size)
			const near = fromPoint(ray, [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s])
			consider(handle, near.away, near.ray)
		}
	}
	return found
}

/**
 * What a drag of a handle reads off a ray of the view: how far along its axis (an arrow, an axis's cube) or the angle
 * about it (a ring). Nothing for the cube in the middle, which goes by the pointer's own way on the screen
 * (`evenScale`), and where the ray gives none (it runs along the axis, or along the ring's plane)
 */
export function dragValue(handle: HandleId, ray: Ray, pose: GizmoPose): number | undefined {
	const axis = axisOfHandle(handle)
	if (!axis) return undefined
	const p: Point = [pose.x, pose.y, pose.z]
	if (handle.startsWith('turn')) return angleAbout(ray, p, axis)
	return alongLine(ray, p, axisOf(axis, axis === 'y' ? 0 : pose.yaw))?.line
}

/** A turn from one angle to another, the short way round: between -π and π */
export function turnBetween(from: number, to: number): number {
	let turn = (to - from) % (Math.PI * 2)
	if (turn > Math.PI) turn -= Math.PI * 2
	if (turn <= -Math.PI) turn += Math.PI * 2
	return turn
}

/** A value in steps (`step` over 0), or as it is */
export const snapped = (value: number, step: number): number => (step > 0 ? Math.round(value / step) * step : value)

/** How much the cube in the middle resizes by for a pointer gone `dx` right and `dy` down, in pixels: right and up grow */
export const evenScale = (dx: number, dy: number): number => Math.max(0.05, 1 + (dx - dy) / 150)

/** How much an axis's cube resizes by, dragged from `from` along its axis to `to`: never to nothing */
export const axisScale = (from: number, to: number): number => Math.max(0.05, Math.abs(from) > 1e-6 ? to / from : 1)
