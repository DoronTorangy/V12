/**
 * The drawing a game's own looks ask for, with no renderer's types in it: what stands in for the Babylon half of the
 * client's `RenderKit` (`kit.source`, `kit.instance`, `kit.material`, `kit.shape`, `kit.castShadow`) as far as
 * my-game's looks of parts use it (spec-client-assembly.md 6.3, kept small).
 *
 * `shape(solid, look)` is every copy of a solid drawn one way (lit or not, casting or not): one batch. `add()` gives
 * a **copy**: put somewhere (`set`), given its colour (`tint`), taken away (`remove`). A copy is a slot of the batch
 * (`slots.ts`): nothing is made per copy on the card, and a copy taken away costs a move of the last one.
 * `flush()` once a frame, after every copy is set.
 *
 * Chosen: colours a copy (a set is not of a colour: a part in its owner's colour needs no set of its own), a
 * placement by numbers (yaw, pitch, roll and three sizes: what a Babylon node gave), solids alone (the client's five
 * and the ring). TODO: a model's mesh as a shape, lines, discs and planes, blended copies (`alpha`), glow.
 */
import type { Geometry, Renderer } from '@v12-engine/render'
import { Copies } from './copies'
import type { Rgb } from './looks'
import { composeInto } from './place'
import { PART_BINDINGS, UNIT_PARTS } from './shaders'
import { solid, type SolidKind } from './solids'

export interface ShapeLook {
	/** Its colour as it is, no light and no shadow on it (a ring, a glowing ball) */
	unlit?: boolean
	/** Whether its copies throw the sun's shadow (true; never where `unlit`) */
	casts?: boolean
	/** How many copies it holds from the start (64): made again twice as long where that fills */
	capacity?: number
}

export interface CopyPlace {
	x: number
	y: number
	z: number
	yaw?: number
	pitch?: number
	roll?: number
	/** One size, or across, up and deep */
	scale?: number | readonly [number, number, number]
}

/**
 * A copy of a shape set: put somewhere, given its colour, taken away
 *
 * @beta
 */
export interface DrawnCopy {
	/** Puts it where `place` says: its place, its turns and its size */
	set(place: CopyPlace): void
	/** Its colour, and how much of it is there (less than 1: dithered away where the set is told it may be) */
	tint(colour: Rgb, share?: number): void
	/** Takes it away: the set's last copy moved into its slot */
	remove(): void
}

/**
 * Every copy of a solid drawn one way (`DrawKit.shape`): one batch
 *
 * @beta
 */
export interface ShapeSet {
	/** A new copy, where `place` says (at the origin where left out) and of `colour` (white) */
	add(place?: CopyPlace, colour?: Rgb): DrawnCopy
	/** How many copies it holds now */
	readonly count: number
	/** Takes away its copies and its batch */
	dispose(): void
}

/**
 * The drawing a game's own looks of parts ask for: sets of a solid's copies, with no renderer's types in it
 *
 * @beta
 */
export interface DrawKit {
	/** A new set of copies of a solid, drawn as `look` says: its geometry made once a solid and shared */
	shape(shape: SolidKind, look?: ShapeLook): ShapeSet
	/** Once a frame: the renderer told what changed */
	flush(): void
	/** Takes away every set it made and the solids' geometries */
	dispose(): void
}

/**
 * A draw kit on the renderer
 *
 * @beta
 */
export function createDrawKit(renderer: Renderer): DrawKit {
	const geometries = new Map<SolidKind, Geometry>()
	const sets = new Set<Copies>()
	return {
		shape(shape, look = {}) {
			let geometry = geometries.get(shape)
			if (!geometry) {
				const data = solid(shape)
				geometry = renderer.geometry({ positions: data.positions, normals: data.normals, indices: data.indices })
				geometries.set(shape, geometry)
			}
			const material = renderer.kindMaterial(UNIT_PARTS, { flags: look.unlit ? 'unlit' : '', bindings: PART_BINDINGS, resources: {} })
			const copies = new Copies(renderer, geometry, material, look.capacity ?? 64, { castsShadows: !look.unlit && look.casts !== false, moving: true })
			sets.add(copies)
			return {
				get count() {
					return copies.count
				},
				add(place, colour = [1, 1, 1]) {
					const handle = copies.add()
					const copy: DrawnCopy = {
						set(at) {
							const scale = at.scale ?? 1
							const [sx, sy, sz] = typeof scale === 'number' ? [scale, scale, scale] : scale
							composeInto(copies.matrices, copies.place(handle) * 16, at.x, at.y, at.z, at.yaw ?? 0, at.pitch ?? 0, at.roll ?? 0, sx, sy, sz)
							copies.touched()
						},
						tint(rgb, share = 1) {
							const at = copies.place(handle) * copies.floats
							copies.extra[at] = rgb[0]
							copies.extra[at + 1] = rgb[1]
							copies.extra[at + 2] = rgb[2]
							copies.extra[at + 3] = share
							copies.extra.fill(0, at + 4, at + 8)
							copies.carriedChanged()
						},
						remove() {
							copies.remove(handle)
						}
					}
					copy.set(place ?? { x: 0, y: 0, z: 0 })
					copy.tint(colour)
					return copy
				},
				dispose() {
					copies.dispose()
					sets.delete(copies)
				}
			}
		},
		flush() {
			for (const copies of sets) copies.flush()
		},
		dispose() {
			for (const copies of sets) copies.dispose()
			for (const geometry of geometries.values()) geometry.dispose()
			sets.clear()
		}
	}
}
