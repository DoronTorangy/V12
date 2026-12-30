/**
 * Where something is on a map, as a field: how much of it is at each place, 0 (none) to 1 (all). Everything in this
 * library is laid by one: ground raised, painted, grown over. Its soft edge is what makes a border look grown rather
 * than drawn: paint frays there, a wood thins into bushes, a hill eases into the plain.
 *
 *	const wood = both(blob(60, 80, 25), not(along(road, 6)))
 */
import type { AreaShape, Vec2 } from '@v12-engine/engine'
import { rough } from './noise'

export type Field = (x: number, z: number) => number

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const smooth = (t: number) => t * t * (3 - 2 * t)

/** 0 at `from`, 1 at `to`, eased between (either may be the larger) */
export const ease = (from: number, to: number, value: number) => smooth(clamp((value - from) / (to - from)))

export const everywhere: Field = () => 1

/** A disc, whole within `radius` less its soft `edge` */
export const disc =
	(x: number, z: number, radius: number, edge = 3): Field =>
	(px, pz) =>
		ease(radius, radius - edge, Math.hypot(px - x, pz - z))

/** A disc with a coast: `ragged` (0..1) of its radius in and out */
export function blob(x: number, z: number, radius: number, options: { ragged?: number; edge?: number; seed?: number } = {}): Field {
	const { ragged = 0.35, edge = 4, seed = 3 } = options
	const coast = rough(seed + Math.round(x * 7 + z * 13), radius * 0.9, 3)
	return (px, pz) => {
		const away = Math.hypot(px - x, pz - z) + (coast(px, pz) - 0.5) * 2 * ragged * radius
		return ease(radius, radius - edge, away)
	}
}

/** A rectangle by its corners */
export const box =
	(x0: number, z0: number, x1: number, z1: number, edge = 3): Field =>
	(x, z) =>
		ease(0, edge, Math.min(x - x0, x1 - x, z - z0, z1 - z))

/** What lies past a line through `at`, toward an angle in degrees from north (+z), clockwise: half a country */
export function toward(at: Vec2, degrees: number, edge = 10): Field {
	const turn = (degrees * Math.PI) / 180
	const [dx, dz] = [Math.sin(turn), Math.cos(turn)]
	return (x, z) => ease(-edge / 2, edge / 2, (x - at.x) * dx + (z - at.z) * dz)
}

/** Within `width` across of a line of points, soft over `edge` more either side */
export function along(points: readonly Vec2[], width: number, edge = 2): Field {
	return (x, z) => ease(width / 2 + edge, width / 2, distanceToLine(points, { x, z }))
}

/** An engine's shape (a region's) as a field */
export function shape(area: AreaShape, edge = 0.01): Field {
	if (area.kind === 'circle') return disc(area.x, area.z, area.radius, edge)
	if (area.kind === 'rect') return box(area.x - area.width / 2, area.z - area.depth / 2, area.x + area.width / 2, area.z + area.depth / 2, edge)
	const corners = area.points.map((point) => ({ x: area.x + point.x, z: area.z + point.z }))
	const outline = [...corners, corners[0]]
	return (x, z) => (insideCorners(corners, x, z) ? ease(0, edge, distanceToLine(outline, { x, z })) : 0)
}

/** Patches of a noise: about `share` of the ground, some `size` cells across */
export function patches(seed: number, size: number, share = 0.5, edge = 0.12): Field {
	const spots = rough(seed, size, 3)
	// most of a noise's values are about its middle: a share of the ground is a narrower share of its range
	const line = 0.5 + (0.5 - share) * 0.62
	return (x, z) => ease(line - edge / 2, line + edge / 2, spots(x, z))
}

export const both =
	(...fields: Field[]): Field =>
	(x, z) =>
		fields.reduce((least, field) => (least <= 0 ? 0 : Math.min(least, field(x, z))), 1)
export const either =
	(...fields: Field[]): Field =>
	(x, z) =>
		fields.reduce((most, field) => Math.max(most, field(x, z)), 0)
export const not =
	(field: Field): Field =>
	(x, z) =>
		1 - field(x, z)
export const times =
	(field: Field, by: number | Field): Field =>
	(x, z) =>
		field(x, z) * (typeof by === 'number' ? by : by(x, z))
/** The rim of a field: 1 where it is half there, 0 in its middle and outside */
export const rim =
	(field: Field): Field =>
	(x, z) =>
		1 - Math.abs(field(x, z) * 2 - 1)

// ---- lines

/** How far a place is from the nearest point of a line of points */
export const distanceToLine = (points: readonly Vec2[], at: Vec2): number => nearestOnLine(points, at).distance

/** The nearest place on a line of points: how far it is, how far along the line, and the line's direction there */
export function nearestOnLine(points: readonly Vec2[], at: Vec2): { distance: number; along: number; dx: number; dz: number } {
	let best = { distance: Infinity, along: 0, dx: 0, dz: 1 }
	let walked = 0
	for (let i = 0; i + 1 < points.length; i++) {
		const [a, b] = [points[i], points[i + 1]]
		const [dx, dz] = [b.x - a.x, b.z - a.z]
		const length = Math.hypot(dx, dz) || 1e-6
		const t = clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / length ** 2)
		const distance = Math.hypot(at.x - a.x - dx * t, at.z - a.z - dz * t)
		if (distance < best.distance) best = { distance, along: walked + t * length, dx: dx / length, dz: dz / length }
		walked += length
	}
	return best
}

/** A line made to wander as a path or a river does: a curve through its points, swinging `amount` cells either side of it */
export function wander(points: readonly Vec2[], amount = 2, seed = 5): Vec2[] {
	const swing = rough(seed, 14, 2)
	const curve: Vec2[] = []
	for (let i = 0; i + 1 < points.length; i++) {
		const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
		const steps = Math.max(2, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / 2))
		for (let k = 0; k < steps; k++) curve.push({ x: spline(a.x, b.x, c.x, d.x, k / steps), z: spline(a.z, b.z, c.z, d.z, k / steps) })
	}
	curve.push(points[points.length - 1])
	return curve.map((at, i) => {
		const [a, b] = [curve[Math.max(0, i - 1)], curve[Math.min(curve.length - 1, i + 1)]]
		const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
		// its ends stay where they were asked for
		const side = (swing(i * 2, seed) - 0.5) * 2 * amount * Math.min(1, i / 4, (curve.length - 1 - i) / 4)
		return { x: at.x - ((b.z - a.z) / length) * side, z: at.z + ((b.x - a.x) / length) * side }
	})
}

/** The curve of Catmull and Rom through four values, between the middle two */
const spline = (a: number, b: number, c: number, d: number, t: number) =>
	0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)

/** Places every `every` cells along a line, `aside` cells to its right (minus: its left), with the line's facing there */
export function placesAlong(points: readonly Vec2[], every: number, aside = 0): (Vec2 & { facing: number })[] {
	const out: (Vec2 & { facing: number })[] = []
	let left = every / 2
	for (let i = 0; i + 1 < points.length; i++) {
		const [a, b] = [points[i], points[i + 1]]
		const length = Math.hypot(b.x - a.x, b.z - a.z)
		if (!length) continue
		const [dx, dz] = [(b.x - a.x) / length, (b.z - a.z) / length]
		for (; left <= length; left += every) out.push({ x: a.x + dx * left + dz * aside, z: a.z + dz * left - dx * aside, facing: Math.atan2(dx, dz) })
		left -= length
	}
	return out
}

function insideCorners(corners: readonly Vec2[], x: number, z: number): boolean {
	let yes = false
	for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
		const [a, b] = [corners[i], corners[j]]
		if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) yes = !yes
	}
	return yes
}
