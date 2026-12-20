import { type AreaShape, areaShapeOf, inShape, type MapRegion, type Vec2, shapeBounds } from '@v12-engine/engine'
import type { ZoneLook } from './picture'
import { type MapFog, type MapPictureZone, PICTURE_ZONE_BLEND } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'

/*
 * The map's picture zones (`MapPictureZone`), as the camera looks into them: how far into each what it looks at is
 * (none at the edge, all of it `blend` cells in, eased), and so how much of each one's picture, mist and light there
 * is. Worked out once a frame from where the camera looks; a zone's box is all that is asked of it while the point is
 * outside, so a camera in none of them costs a comparison or four a zone, and nothing is made or changed.
 */

/** How far mist by distance starts and ends where there is none: past where anything is drawn (as an easing grows it, `ease.ts`) */
const NO_FOG = { start: 500, end: 1000 }

/** A zone as it is looked into: its shape where it lies now, the box round it, how far in it is all there */
interface Zone {
	zone: MapPictureZone
	shape: AreaShape
	x0: number
	z0: number
	x1: number
	z1: number
	blend: number
	/** How much of it there is now, 0 to 1 */
	weight: number
	/** Its look as the picture lays it over the map's (`ZoneLook`), its weight that of the zone */
	look: ZoneLook
}

/**
 * How far inside a shape a point is, in cells: from its nearest edge, 0 or less outside
 *
 * @internal
 */
export function depthIn(shape: AreaShape, point: Vec2): number {
	const dx = point.x - shape.x
	const dz = point.z - shape.z
	if (shape.kind === 'circle') return shape.radius - Math.hypot(dx, dz)
	if (shape.kind === 'rect') return Math.min(shape.width / 2 - Math.abs(dx), shape.depth / 2 - Math.abs(dz))
	if (!inShape(shape, point)) return 0
	// a polygon: the nearest of its edges
	const { points } = shape
	let nearest = Infinity
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const ax = points[j].x
		const az = points[j].z
		const ex = points[i].x - ax
		const ez = points[i].z - az
		const length = ex * ex + ez * ez
		const t = length > 0 ? Math.min(Math.max(((dx - ax) * ex + (dz - az) * ez) / length, 0), 1) : 0
		nearest = Math.min(nearest, Math.hypot(dx - ax - ex * t, dz - az - ez * t))
	}
	return nearest
}

/**
 * How much of a zone there is where the camera looks: 0 at its edge and outside, 1 `blend` cells in, eased between (a
 * smooth step, so that its look neither starts nor stops with a jolt)
 *
 * @internal
 */
export function zoneWeight(shape: AreaShape, blend: number, point: Vec2): number {
	const depth = depthIn(shape, point)
	if (depth <= 0) return 0
	if (blend <= 0 || depth >= blend) return 1
	const t = depth / blend
	return t * t * (3 - 2 * t)
}

/**
 * The map's picture zones as the camera looks into them (`MapPictureZone`): `set` as the map's look is applied,
 * `frame` once a frame with where the camera looks; `looks` is what the picture lays over the map's
 * (`WorldPicture.zones`), `fog` and `tint` the mist and the light they make
 *
 * @beta
 */
export class PictureZones {
	private zones: Zone[] = []
	/** The zones looked into now, each with how much of it there is, in the map's order: the picture's (`WorldPicture.zones`), the same list kept */
	readonly looks: ZoneLook[] = []
	/**
	 * A zone shown whole wherever the camera looks, by its id: the editor's look at one (its Look panel's "See it here");
	 * none when left out
	 */
	preview: number | undefined

	/** The map's zones, where they lie now (a zone over a region where the region is; one over a region not there, nowhere) */
	set(zones: readonly MapPictureZone[] | undefined, regions: readonly MapRegion[]): void {
		const was = new Map(this.zones.map((each) => [each.zone.id, each.weight]))
		this.zones = []
		for (const zone of zones ?? []) {
			const shape = areaShapeOf(zone.shape, regions)
			if (!shape) continue
			const { x0, z0, x1, z1 } = shapeBounds(shape)
			// (as much of it as there was: a zone changed in the editor stays as it is looked into)
			const weight = was.get(zone.id) ?? 0
			this.zones.push({
				zone,
				shape,
				x0,
				z0,
				x1,
				z1,
				blend: Math.max(zone.blend ?? PICTURE_ZONE_BLEND, 0),
				weight,
				look: { look: zone.look ?? {}, weight }
			})
		}
		this.gather()
	}

	/** How many zones the map has, where they lie */
	get size(): number {
		return this.zones.length
	}

	/**
	 * Once a frame, with where the camera looks: how much of each zone there is. True where that changed (the picture,
	 * the mist and the light to be drawn again); nothing made or changed where it did not
	 */
	frame(focus: Vec2): boolean {
		const { zones } = this
		let changed = false
		for (let i = 0; i < zones.length; i++) {
			const zone = zones[i]
			const weight =
				zone.zone.id === this.preview
					? 1
					: focus.x < zone.x0 || focus.x > zone.x1 || focus.z < zone.z0 || focus.z > zone.z1
						? 0
						: zoneWeight(zone.shape, zone.blend, focus)
			if (weight === zone.weight) continue
			zone.weight = weight
			changed = true
		}
		if (changed) this.gather()
		return changed
	}

	/** The zones looked into, in order, into `looks` */
	private gather(): void {
		const { looks } = this
		looks.length = 0
		for (const zone of this.zones) {
			if (zone.weight <= 0) continue
			// a new look a frame it changes: the picture compares looks by what they say, never by the object
			zone.look = { look: zone.zone.look ?? {}, weight: zone.weight }
			looks.push(zone.look)
		}
	}

	/** Whether the camera looks into any zone now */
	get any(): boolean {
		return this.looks.length > 0
	}

	/**
	 * The mist by distance with the zones looked into over it (`MapFog`): the map's (none where it has none) where it
	 * looks into none. Colours left out are `color`, the mist's where the map says none
	 */
	fog(base: MapFog | undefined, color: Rgb): MapFog | undefined {
		let out = base
		for (const zone of this.zones) {
			const own = zone.zone.fog
			if (zone.weight <= 0 || !own) continue
			const from: MapFog = out ?? { ...NO_FOG, color: own.color ?? color }
			const to: MapFog = { ...from, ...own }
			const a = from.color ?? color
			const b = to.color ?? color
			const t = zone.weight
			out = {
				start: from.start + (to.start - from.start) * t,
				end: from.end + (to.end - from.end) * t,
				color: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
			}
		}
		return out
	}

	/** What the light is multiplied by in the zones looked into: white (as it is) in none */
	tint(): Rgb {
		let r = 1
		let g = 1
		let b = 1
		for (const zone of this.zones) {
			const light = zone.zone.light
			if (zone.weight <= 0 || !light) continue
			const t = zone.weight * Math.min(Math.max(light.amount ?? 1, 0), 1)
			r *= 1 + (light.tint[0] - 1) * t
			g *= 1 + (light.tint[1] - 1) * t
			b *= 1 + (light.tint[2] - 1) * t
		}
		return [r, g, b]
	}
}
