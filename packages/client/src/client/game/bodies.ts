/**
 * What stands under a point of the view, by its body: each entity as an upright capsule, as tall as its look says
 * (`UnitLook.height`, over its altitude) and as wide as its radius, projected onto the screen. A click on a tall
 * unit's head or a building's roof takes it, wherever its model's own triangles are (a skinned model is picked by
 * Babylon in the pose it was made in, not the one it is drawn in): what a mesh pick misses, this finds
 */
import type { Vec2 } from '@v12-engine/engine'

/** A thing that has a body to click: where it stands, how wide */
export interface Body {
	id: number
	pos: Vec2
	radius: number
}

/** A point of the view and how far into it (0 at the camera, 1 at the far plane), or nothing behind the camera */
export type Projector = (x: number, y: number, z: number) => { x: number; y: number; z: number } | null

/** How many pixels around a body a click still takes it */
const SLACK = 4

/** The distance from a point to a segment, on the screen */
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
	const dx = bx - ax
	const dy = by - ay
	const length = dx * dx + dy * dy
	const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0
	return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** A box in the world: what a model is drawn in, posed */
export interface DrawnBox {
	min: { x: number; y: number; z: number }
	max: { x: number; y: number; z: number }
}

/**
 * The body under a point of the view, the one nearest the camera where several are: `span` says how high each stands
 * from and to above the ground (`ground`), `right` is the camera's right along the ground, for how wide it is seen.
 * Where `drawn` gives the box a body's model is drawn in now, posed, that box seen on the screen is what is hit (a
 * helmet, a shoulder, a raised weapon, as wide as it is drawn); its capsule otherwise. Says how far into the view
 * the body is, its middle's depth (0 near, 1 far)
 */
export function bodyAt<T extends Body>(
	x: number,
	y: number,
	bodies: Iterable<T>,
	span: (body: T) => { bottom: number; top: number },
	ground: (x: number, z: number) => number,
	project: Projector,
	right: Vec2,
	drawn?: (body: T) => DrawnBox | undefined
): T | undefined {
	return bodyHit(x, y, bodies, span, ground, project, right, drawn)?.body
}

/**
 * As `bodyAt`, with how far into the view what was hit is: its middle's depth, 0 near, 1 far
 *
 * @internal
 */
export function bodyHit<T extends Body>(
	x: number,
	y: number,
	bodies: Iterable<T>,
	span: (body: T) => { bottom: number; top: number },
	ground: (x: number, z: number) => number,
	project: Projector,
	right: Vec2,
	drawn?: (body: T) => DrawnBox | undefined
): { body: T; depth: number } | undefined {
	let best: T | undefined
	let nearest = Infinity
	for (const body of bodies) {
		const floor = ground(body.pos.x, body.pos.z)
		const { bottom, top } = span(body)
		if (top <= bottom) continue
		const foot = project(body.pos.x, floor + bottom, body.pos.z)
		const head = project(body.pos.x, floor + top, body.pos.z)
		if (!foot || !head) continue
		const middle = floor + (bottom + top) / 2
		const centre = project(body.pos.x, middle, body.pos.z)
		const side = project(body.pos.x + right.x * body.radius, middle, body.pos.z + right.z * body.radius)
		if (!centre || !side) continue
		const width = Math.hypot(side.x - centre.x, side.y - centre.y)
		const along = toSegment(x, y, foot.x, foot.y, head.x, head.y)
		const box = drawn && along <= Math.max(width, Math.abs(head.y - foot.y) * 0.75) + SLACK ? drawn(body) : undefined
		if (box) {
			// the box it is drawn in, seen on the screen: its corners' bounds
			let left = Infinity
			let right2 = -Infinity
			let up = Infinity
			let down = -Infinity
			// (its eight corners by the bits of a number: no list made for each body, RV45)
			for (let corner = 0; corner < 8; corner++) {
				const seen = project(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z)
				if (!seen) continue
				left = Math.min(left, seen.x)
				right2 = Math.max(right2, seen.x)
				up = Math.min(up, seen.y)
				down = Math.max(down, seen.y)
			}
			if (x < left - SLACK || x > right2 + SLACK || y < up - SLACK || y > down + SLACK) continue
		} else if (along > width + SLACK) continue
		if (centre.z < nearest) {
			nearest = centre.z
			best = body
		}
	}
	return best && { body: best, depth: nearest }
}
