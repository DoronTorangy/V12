import { clamp, type Vec2 } from './math'
import { atan2, hypot } from './exactMath'

/**
 * A spot, and the way it faces: where a wave comes in, where a hero stands, where a camera looks from
 *
 * @beta
 */
export interface Spot extends Vec2 {
	/** Radians, the way entities face: 0 is along +z */
	facing: number
}

/**
 * A line on the map, through points in order, with a width: a road, a patrol route, the way a wave walks. What the
 * rules ask of one a game would otherwise write each time: how long it is, where along it something is, how far a
 * point is from it, whether a point is on it
 *
 * @beta
 */
export class Path {
	/** How far along the path each of its points is */
	private readonly along: number[]

	constructor(
		/** Its points, in order. Not to be changed: the path works out its length from them once */
		readonly points: readonly Vec2[],
		/** How wide it is: a point is on it when it is no more than half of this from its middle */
		readonly width: number
	) {
		this.along = [0]
		for (let i = 1; i < points.length; i++) this.along.push(this.along[i - 1] + hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z))
	}

	/** How long it is, from its first point to its last */
	get length(): number {
		return this.along[this.along.length - 1] ?? 0
	}

	/** A copy of the path's first point */
	get start(): Vec2 {
		return { ...this.points[0] }
	}

	/** A copy of the path's last point */
	get end(): Vec2 {
		return { ...this.points[this.points.length - 1] }
	}

	/**
	 * Where on the path something is that has gone `distance` along it from its start, facing the way it goes. Before
	 * the start is the start, past the end the end
	 */
	at(distance: number): Spot {
		const { points, along } = this
		if (points.length === 1) return { ...points[0], facing: 0 }
		const d = clamp(distance, 0, this.length)
		let i = 1
		while (i < points.length - 1 && along[i] < d) i++
		const a = points[i - 1]
		const b = points[i]
		const stretch = along[i] - along[i - 1]
		const t = stretch > 0 ? (d - along[i - 1]) / stretch : 0
		return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, facing: atan2(b.x - a.x, b.z - a.z) }
	}

	/** The nearest point of its middle line to a point, and how far along the path that is */
	nearest(point: Vec2): { at: Vec2; distance: number; along: number } {
		const { points, along } = this
		if (points.length === 1) return { at: { ...points[0] }, distance: hypot(point.x - points[0].x, point.z - points[0].z), along: 0 }
		let best = { at: { ...points[0] }, distance: Infinity, along: 0 }
		for (let i = 1; i < points.length; i++) {
			const a = points[i - 1]
			const b = points[i]
			const dx = b.x - a.x
			const dz = b.z - a.z
			const lengthSq = dx * dx + dz * dz
			const t = lengthSq > 0 ? clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSq, 0, 1) : 0
			const at = { x: a.x + dx * t, z: a.z + dz * t }
			const distance = hypot(point.x - at.x, point.z - at.z)
			if (distance < best.distance) best = { at, distance, along: along[i - 1] + (along[i] - along[i - 1]) * t }
		}
		return best
	}

	/** How far a point is from the middle of the path */
	distanceTo(point: Vec2): number {
		return this.nearest(point).distance
	}

	/** Whether a point is on the path: no more than half its width from its middle */
	contains(point: Vec2): boolean {
		return this.distanceTo(point) <= this.width / 2
	}

	/** Whether the middle of a cell of the map is on the path: what it paints, and keeps clear */
	containsCell(cx: number, cz: number): boolean {
		return this.contains({ x: cx + 0.5, z: cz + 0.5 })
	}
}
