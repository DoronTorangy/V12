/**
 * The mist (the client's `mist.ts`): a layer lying on the ground, thick at its base and thinning to nothing at its
 * top, and up to eight areas of it standing over a circle or a box of the map, with wisps where they drift. A pixel
 * takes the mist's colour by how much of it the line from the eye passes through; the WGSL is in the frame's library
 * (`worldMist` in shaders.ts), these are its numbers.
 */
import type { Vec3 } from './math'

/** Areas of mist drawn at most (the client's `limits.mistAreas`) */
export const MIST_AREAS = 8

/** The floats the mist takes in the world's block of uniforms */
export const MIST_FLOATS = 8 + MIST_AREAS * 16

/**
 * The layer of mist on the ground: thick at its base, thinning to nothing at its top
 *
 * @beta
 */
export interface MistGround {
	/** The height it is thickest at */
	base: number
	/** The height it thins to nothing at */
	top: number
	/** How much of what is behind a cell of it is hidden at its base, 0 to 1 */
	density: number
	/** Its colour */
	colour: Vec3
}

/**
 * An area of mist standing over a circle or a box of the map, thick at its base and thinning to its top
 *
 * @beta
 */
export interface MistArea {
	/** Its middle on the map */
	x: number
	/** Its middle on the map, along the other way */
	z: number
	/** A circle's radius; or a box's half width and half depth */
	radius?: number
	/** A box's half width, where there is no `radius` (1) */
	halfWidth?: number
	/** A box's half depth, where there is no `radius` (1) */
	halfDepth?: number
	/** The height it is thickest at (0) */
	base?: number
	/** Three cells over its base where left out */
	top?: number
	/** How much of what is behind a cell of it is hidden at its base, 0 to 1 */
	density: number
	/** Its colour */
	colour: Vec3
	/** Over how many cells its sides and its top fade (1) */
	softness?: number
	/** How far its wisps have drifted (x, z): moved by who owns it, each frame */
	offset?: readonly [number, number]
	/** Whether it is in wisps (an area that drifts, or the wind blowing) */
	wisps?: boolean
}

/**
 * The mist of the world: its layer on the ground and its areas, either left out for none
 *
 * @beta
 */
export interface MistState {
	/** The layer on the ground */
	ground?: MistGround
	/** The areas over the map, the first `MIST_AREAS` of them drawn */
	areas?: readonly MistArea[]
}

/** How thick a mist of a density is, a cell of it */
const perCell = (density: number): number => -Math.log(1 - Math.min(Math.max(density, 0), 0.99))

/** Writes the mist into the world's floats from `at` on: the ground's layer and its colour (its alpha how many areas), then each area's four vectors */
export function writeMist(mist: MistState | undefined, data: Float32Array, at: number): void {
	const ground = mist?.ground
	const areas = mist?.areas ?? []
	const count = Math.min(areas.length, MIST_AREAS)
	if (ground) {
		data[at] = ground.base
		data[at + 1] = Math.max(ground.top, ground.base + 0.01)
		data[at + 2] = perCell(ground.density)
		data[at + 3] = 1
		data[at + 4] = ground.colour[0]
		data[at + 5] = ground.colour[1]
		data[at + 6] = ground.colour[2]
	} else data[at + 3] = 0
	data[at + 7] = count
	for (let i = 0; i < count; i++) {
		const area = areas[i]
		const to = at + 8 + i * 16
		const circle = area.radius !== undefined
		const base = area.base ?? 0
		data[to] = area.x
		data[to + 1] = area.z
		data[to + 2] = circle ? area.radius! : (area.halfWidth ?? 1)
		data[to + 3] = circle ? area.radius! : (area.halfDepth ?? 1)
		data[to + 4] = base
		data[to + 5] = Math.max(area.top ?? base + 3, base + 0.01)
		data[to + 6] = perCell(area.density)
		data[to + 7] = area.softness ?? 1
		data[to + 8] = area.colour[0]
		data[to + 9] = area.colour[1]
		data[to + 10] = area.colour[2]
		data[to + 11] = 1
		data[to + 12] = area.offset?.[0] ?? 0
		data[to + 13] = area.offset?.[1] ?? 0
		data[to + 14] = area.wisps ? 1 : 0
		data[to + 15] = circle ? 1 : 0
	}
}
