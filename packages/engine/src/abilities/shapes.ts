/**
 * The shapes of what an effect covers (E2E-PLAN AB10): a circle (its `radius`), a cone, a line, a rectangle, a ring, an
 * arc and a cross, turned the way the ability was aimed, worked out where it lands (`effectArea`) and asked of each unit
 * (`inArea`). `effectTargets` reads them for every effect, a zone for what is inside it
 */
import type { AnyEffect, EffectDef, EffectShape } from '#engine/defs'
import type { Entity } from '#engine/entity'
import { atan2, cos, hypot, sin } from '#engine/exactMath'
import type { Vec2 } from '#engine/math'
import { valueOf } from './amounts'
import type { EffectContext } from './effects'
import { effectOrigin } from './land'

/**
 * What an effect covers where it lands (`effectArea`): its shape, where it is laid and the way it faces, with its sizes
 * worked out. A circle, a ring, a rectangle and a cross lie around the point it landed on; a cone, a line and an arc go
 * off from where the effects do (the caster, or the context's `origin`)
 *
 * @beta
 */
export interface EffectArea {
	/** Which shape it is: circle, cone, line, rect, ring, arc or cross (`EffectCommon.shape`) */
	shape: EffectShape
	/** Where it is laid: its middle (circle, ring, rect, cross), or where it goes off from (cone, line, arc) */
	x: number
	/** Where it is laid along z, as `x` is along x */
	z: number
	/** The way it faces, as a unit's `facing` is (radians, 0 along +z) */
	heading: number
	/** Of a circle, a ring and an arc: how far out it reaches */
	radius: number
	/** Of a cone, a line, a rectangle and a cross: how long it is, end to end */
	length: number
	/** Of a line, a rectangle and a cross: how far out it covers on either side; of a ring and an arc, how thick */
	width: number
	/** Of a cone and an arc: how wide it opens, in radians */
	angle: number
}

/** The shapes that go off from where the effects go off from, rather than lie around where they landed */
const FROM_ORIGIN: ReadonlySet<EffectShape> = new Set(['cone', 'line', 'arc'])

/**
 * The way the effects of a context face: its `heading` where it has one (a zone's, a missile's way), from where they go
 * off from (`effectOrigin`) to where they landed otherwise, and the way the caster looks where those are one place
 *
 * @beta
 */
export function effectHeading(context: EffectContext): number {
	if (context.heading !== undefined) return context.heading
	const from = effectOrigin(context)
	const dx = context.point.x - from.x
	const dz = context.point.z - from.z
	return hypot(dx, dz) > 0.01 ? atan2(dx, dz) : context.caster.facing
}

/**
 * What an effect covers where it lands (`EffectCommon.shape`, its `radius`, `length`, `width` and `angle`, code asked as
 * it lands): undefined for one that covers no area (no shape, and no radius), which is for its target alone. What a game's
 * own effect asks to cover what the engine's would (`inArea` of each unit)
 *
 * @beta
 */
export function effectArea(context: EffectContext, effect: EffectDef): EffectArea | undefined {
	const fields = effect as AnyEffect
	const radius = valueOf(context, fields.radius)
	const shape = fields.shape ?? (radius ? 'circle' : undefined)
	if (!shape || (shape === 'circle' && !radius)) return undefined
	const at = FROM_ORIGIN.has(shape) ? effectOrigin(context) : context.point
	return {
		shape,
		x: at.x,
		z: at.z,
		heading: shape === 'circle' ? 0 : effectHeading(context),
		radius,
		length: valueOf(context, fields.length),
		width: valueOf(context, fields.width, undefined, 1),
		angle: valueOf(context, fields.angle)
	}
}

/**
 * How far from where an area is laid (`EffectArea.x`, `z`) the farthest of it is: what to look for units within
 *
 * @beta
 */
export function areaReach(area: EffectArea): number {
	switch (area.shape) {
		case 'circle':
		case 'ring':
		case 'arc':
			return area.radius
		case 'cone':
			return area.length
		case 'line':
			return hypot(area.length, area.width)
		default:
			return hypot(area.length / 2, area.width)
	}
}

/** How far a point is from a stretch along `heading`, `from` to `to` of the way, and `width` out on either side */
function fromBand(area: EffectArea, at: Vec2, heading: number, from: number, to: number): number {
	const dx = at.x - area.x
	const dz = at.z - area.z
	const s = sin(heading)
	const c = cos(heading)
	const along = dx * s + dz * c
	const across = Math.abs(dx * c - dz * s)
	return hypot(Math.max(from - along, along - to, 0), Math.max(across - area.width, 0))
}

/** How far round from the way an area faces a point lies, either way: 0 to π */
function turnFrom(heading: number, dx: number, dz: number): number {
	let turn = Math.abs(atan2(dx, dz) - heading) % (Math.PI * 2)
	if (turn > Math.PI) turn = Math.PI * 2 - turn
	return turn
}

/**
 * Whether something `radius` round at a place is in an area, any of it (`effectArea`): what an effect with a shape
 * reaches
 *
 * @beta
 */
export function inArea(area: EffectArea, at: Vec2, radius = 0): boolean {
	const dx = at.x - area.x
	const dz = at.z - area.z
	const far = hypot(dx, dz)
	switch (area.shape) {
		case 'circle':
			return far - radius <= area.radius
		case 'ring':
			return Math.max(area.radius - area.width - far, far - area.radius, 0) <= radius
		case 'line':
			return fromBand(area, at, area.heading, 0, area.length) <= radius
		case 'rect':
			return fromBand(area, at, area.heading, -area.length / 2, area.length / 2) <= radius
		case 'cross':
			return (
				fromBand(area, at, area.heading + Math.PI / 4, -area.length / 2, area.length / 2) <= radius ||
				fromBand(area, at, area.heading - Math.PI / 4, -area.length / 2, area.length / 2) <= radius
			)
		case 'cone': {
			if (far - radius > area.length) return false
			if (far <= radius) return true
			const past = turnFrom(area.heading, dx, dz) - area.angle / 2
			// within its opening, or near enough to one of its sides
			return past <= 0 || (past < Math.PI / 2 ? far * sin(past) : far) <= radius
		}
		case 'arc': {
			const out = Math.max(area.radius - area.width - far, far - area.radius, 0)
			const past = turnFrom(area.heading, dx, dz) - area.angle / 2
			const round = past <= 0 ? 0 : far * sin(Math.min(past, Math.PI / 2))
			return hypot(out, round) <= radius
		}
	}
}

/** How far round a unit is, for an area: its footprint's half, for a building */
export const edgeRadius = (entity: Entity): number =>
	entity.def.footprint ? Math.max(entity.def.footprint.w, entity.def.footprint.d) / 2 : entity.def.radius

/** Whether an effect, or one it holds, covers an area of a shape other than a circle: what a zone and a delay keep the way of */
export function shaped(effects: readonly EffectDef[] | undefined): boolean {
	for (const effect of effects ?? []) {
		const fields = effect as AnyEffect
		if ((fields.shape && fields.shape !== 'circle') || shaped(fields.effects) || shaped(fields.onEnd) || shaped(fields.split) || shaped(fields.onWall)) return true
	}
	return false
}
