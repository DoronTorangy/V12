/**
 * What a ray can hit, kept on the CPU and asked with no renderer: the views write into it as they place what they
 * draw, the input asks it. It takes the place of Babylon's `scene.pickWithRay` over the meshes (`pickDrawn`), of
 * `DoodadView.boxHit` and of `EntityRenderer.staticBoxHit`, with their rules:
 *
 * - a **shape** is one thing as it stands: the box its model was made in, the matrix that puts it in the world, and
 *   its model's triangles where the view keeps them (the model's own arrays, shared by every copy of it). An entity
 *   (a building, a tree, a mine, a unit's own mesh), a doodad drawn as a copy, an item on the ground;
 * - a **chunk** is scenery merged into one mesh: its triangles where they stand, and which doodad each run of them is;
 * - a **foot** is a tree's or a mine's box around where it stands, as high as it is drawn: a square inside its
 *   model's own box;
 * - a **unit** (the kind `unit`) is a shape with no triangles: the box round its body as it is posed now, in its own
 *   space, under the matrix that stands it in the world, so the box is turned and sized as the unit is. The units'
 *   view writes it and keeps it up (`units/picks.ts`); a tree or a mine that is an entity (`resource`) is its box too.
 *
 * `rayHit` is the pick by triangles, the nearest along the ray (a tree's canopy, not its foot); `boxHit` and `footHit`
 * are the last resort of a pick, for a ray through a model's holes (a canopy's leaves cut out of their cards, a
 * fence's gaps) that meets none of its triangles. A unit has no triangles here (a skinned model's are where it was
 * made, not where it is drawn): its box says that a ray comes near it (`through`), and the units' view, which knows its
 * pose, whether it is hit (`ScreenPick.entityAt`, `units/drawnMesh.ts`). `rayHit` passes the kind over unless it is
 * asked for by name with `boxes`.
 *
 * Thousands of shapes are passed over by a sphere each, kept in one array; only the few a ray passes near are tried.
 */
import { rayHitsBox, rayNearSphere, type PickRay } from '#client/client/pickBox'
import { invertToRef } from '../maths/mat4'
import type { MatrixLike, XYZ } from '../maths/types'
import { meshHit, meshHitAt, type PickMesh, rangeOwner } from './triangles'

/**
 * What a shape is of: the three kinds of thing the client picks by their triangles, each with ids of its own, and
 * the units (`unit`) and the trees and mines that are entities (`resource`) by their boxes: an entity's id
 */
export type PickKind = 'entity' | 'doodad' | 'item' | 'unit' | 'resource'

/** One thing as it stands */
export interface PickShape {
	/** What puts its model in the world: sixteen floats, from `offset` of the array (a batch's copy) */
	matrix: MatrixLike
	offset?: number
	/** The box its model was made in, in the model's own space */
	box: { min: XYZ; max: XYZ }
	/**
	 * Its model's triangles, in the model's own space, where it is picked by them: one mesh, or one for each of the
	 * model's parts. By its box alone when left out
	 */
	mesh?: PickMesh | readonly PickMesh[]
}

/** Scenery merged into one mesh, where it stands */
export interface PickChunk {
	/** Its points in the world, three floats each */
	positions: ArrayLike<number>
	indices: ArrayLike<number>
	/** Pairs of the first triangle of a run and the doodad it is, in the order of the triangles */
	ranges: ArrayLike<number>
}

/** A tree's or a mine's box around where it stands (`footHit`) */
export interface PickFoot {
	x: number
	z: number
	/** The height of the ground under it: written again when the ground there changes */
	floor: number
	/** How far round it reaches from its foot, and how high, as drawn (`EntityRenderer.staticSizeOf`) */
	radius: number
	top: number
}

/**
 * What a ray hit by its triangles
 *
 * @beta
 */
export interface PickHit {
	/** What kind of thing was hit */
	kind: PickKind
	/** Its id among those of its kind */
	id: number
	/** How far from the ray's start, in world units */
	distance: number
	/** Where, in the world */
	point: { x: number; y: number; z: number }
}

/** What a pick by ray is asked */
export interface RayPick {
	/** Which kinds are picked: all of them when left out */
	kinds?: readonly PickKind[]
	/** Nothing farther than this along the ray */
	far?: number
	/** What is passed over: the ray goes on through it */
	skip?: (kind: PickKind, id: number) => boolean
	/** Whether a shape with no triangles is hit by its box, as if that were its mesh. No when left out */
	boxes?: boolean
}

/**
 * How far round a tree's or a mine's box goes in a pick (`footHit`), of how far it reaches: a square inside its
 * model's own box
 */
const FOOT_BOX = 0.6
const KINDS: readonly PickKind[] = ['entity', 'doodad', 'item']
const EVERY_KIND: readonly PickKind[] = ['entity', 'doodad', 'item', 'unit', 'resource']

const INVERSE = new Float32Array(16)
const MATRIX = new Float32Array(16)

/** The shapes of one kind, side by side in arrays: a slot each, the last moved into one let go of */
class Shapes {
	count = 0
	ids = new Int32Array(64)
	/** x, y, z and radius around each */
	spheres = new Float32Array(64 * 4)
	/** From the world into each model's own space, and from it into the world */
	inverses = new Float32Array(64 * 16)
	matrices = new Float32Array(64 * 16)
	/** Each model's box: its lowest corner, then its highest */
	boxes = new Float32Array(64 * 6)
	hidden = new Uint8Array(64)
	meshes: (PickMesh | readonly PickMesh[] | undefined)[] = []
	readonly slots = new Map<number, number>()

	private grow(): void {
		const size = this.ids.length * 2
		const wider = <T extends Int32Array | Float32Array | Uint8Array>(from: T, per: number): T => {
			const to = new (from.constructor as new (length: number) => T)(size * per)
			to.set(from)
			return to
		}
		this.ids = wider(this.ids, 1)
		this.spheres = wider(this.spheres, 4)
		this.inverses = wider(this.inverses, 16)
		this.matrices = wider(this.matrices, 16)
		this.boxes = wider(this.boxes, 6)
		this.hidden = wider(this.hidden, 1)
	}

	set(id: number, shape: PickShape): void {
		let slot = this.slots.get(id)
		if (slot === undefined) {
			if (this.count === this.ids.length) this.grow()
			slot = this.count++
			this.slots.set(id, slot)
			this.ids[slot] = id
			this.hidden[slot] = 0
		}
		const { min, max } = shape.box
		const at = slot * 6
		this.boxes[at] = min.x
		this.boxes[at + 1] = min.y
		this.boxes[at + 2] = min.z
		this.boxes[at + 3] = max.x
		this.boxes[at + 4] = max.y
		this.boxes[at + 5] = max.z
		this.meshes[slot] = shape.mesh
		this.place(slot, shape.matrix, shape.offset ?? 0)
	}

	/** A shape's matrix taken again: its way back into its own space, and the sphere around its box as it stands */
	place(slot: number, matrix: MatrixLike, offset: number): void {
		for (let i = 0; i < 16; i++) MATRIX[i] = matrix[offset + i]
		invertToRef(MATRIX, INVERSE)
		this.inverses.set(INVERSE, slot * 16)
		this.matrices.set(MATRIX, slot * 16)
		const b = slot * 6
		const { boxes } = this
		const cx = (boxes[b] + boxes[b + 3]) / 2
		const cy = (boxes[b + 1] + boxes[b + 4]) / 2
		const cz = (boxes[b + 2] + boxes[b + 5]) / 2
		const reach = Math.hypot(boxes[b + 3] - boxes[b], boxes[b + 4] - boxes[b + 1], boxes[b + 5] - boxes[b + 2]) / 2
		const m = MATRIX
		const scale = Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10]))
		const s = slot * 4
		this.spheres[s] = cx * m[0] + cy * m[4] + cz * m[8] + m[12]
		this.spheres[s + 1] = cx * m[1] + cy * m[5] + cz * m[9] + m[13]
		this.spheres[s + 2] = cx * m[2] + cy * m[6] + cz * m[10] + m[14]
		this.spheres[s + 3] = reach * scale
	}

	remove(id: number): boolean {
		const slot = this.slots.get(id)
		if (slot === undefined) return false
		this.slots.delete(id)
		const last = --this.count
		if (slot !== last) {
			const moved = this.ids[last]
			this.ids[slot] = moved
			this.hidden[slot] = this.hidden[last]
			this.spheres.copyWithin(slot * 4, last * 4, last * 4 + 4)
			this.inverses.copyWithin(slot * 16, last * 16, last * 16 + 16)
			this.matrices.copyWithin(slot * 16, last * 16, last * 16 + 16)
			this.boxes.copyWithin(slot * 6, last * 6, last * 6 + 6)
			this.meshes[slot] = this.meshes[last]
			this.slots.set(moved, slot)
		}
		this.meshes.length = last
		return true
	}

	clear(): void {
		this.count = 0
		this.slots.clear()
		this.meshes.length = 0
	}
}

/** A chunk as it is kept: with the sphere around all of it */
interface KeptChunk extends PickChunk {
	x: number
	y: number
	z: number
	radius: number
	mesh: PickMesh
}

/** The ray in a shape's own space, worked out once for its box and its triangles */
const local = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 }

/** How far along the ray in `local` it first meets a shape's triangles, nearer than `far`, or -1 */
function shapeHit(mesh: PickMesh | readonly PickMesh[], far: number): number {
	if (!Array.isArray(mesh)) return meshHit(mesh as PickMesh, local.ox, local.oy, local.oz, local.dx, local.dy, local.dz, far)
	let nearest = -1
	for (const part of mesh as readonly PickMesh[]) {
		const along = meshHit(part, local.ox, local.oy, local.oz, local.dx, local.dy, local.dz, nearest < 0 ? far : nearest)
		if (along >= 0) nearest = along
	}
	return nearest
}

export class PickIndex {
	private readonly shapes: Record<PickKind, Shapes> = { entity: new Shapes(), doodad: new Shapes(), item: new Shapes(), unit: new Shapes(), resource: new Shapes() }
	private readonly chunks = new Map<unknown, KeptChunk>()
	private readonly feet = new Map<number, PickFoot>()

	/** Which doodad's triangles of a chunk a pick takes: kept, and told each chunk's runs (`takes`) */
	private taking: { ranges: ArrayLike<number>; skip: (kind: PickKind, id: number) => boolean } | undefined
	private readonly take = (triangle: number): boolean => {
		const owner = rangeOwner(this.taking!.ranges, triangle)
		return owner !== undefined && !this.taking!.skip('doodad', owner)
	}
	private takes(ranges: ArrayLike<number>, skip: (kind: PickKind, id: number) => boolean): (triangle: number) => boolean {
		if (this.taking) {
			this.taking.ranges = ranges
			this.taking.skip = skip
		} else this.taking = { ranges, skip }
		return this.take
	}

	/** What has the units to write and was not asked for them yet (`owe`) */
	private owed: (() => void) | undefined

	/**
	 * The units moved: `write` sets and moves them, and is called before the next thing asked of the units and not at
	 * all where nothing is. Every unit moves every frame; a pick is made when the pointer moves, a few times a second
	 */
	owe(write: () => void): void {
		this.owed = write
	}

	/** What is owed written, before an answer of this kind is given */
	private settle(kind: PickKind): void {
		const { owed } = this
		if (!owed || kind !== 'unit') return
		this.owed = undefined
		owed()
	}

	/** A thing as it stands now: new, or in place of what was said of it before */
	set(kind: PickKind, id: number, shape: PickShape): void {
		this.shapes[kind].set(id, shape)
	}

	/** A thing moved: its matrix again (sixteen floats from `offset`). Nothing for one that was never set */
	move(kind: PickKind, id: number, matrix: MatrixLike, offset = 0): void {
		const shapes = this.shapes[kind]
		const slot = shapes.slots.get(id)
		if (slot !== undefined) shapes.place(slot, matrix, offset)
	}

	/** A thing no longer drawn, or drawn again: a hidden one is passed over by every pick */
	hide(kind: PickKind, id: number, hidden = true): void {
		const shapes = this.shapes[kind]
		const slot = shapes.slots.get(id)
		if (slot !== undefined) shapes.hidden[slot] = hidden ? 1 : 0
	}

	remove(kind: PickKind, id: number): void {
		this.shapes[kind].remove(id)
	}

	has(kind: PickKind, id: number): boolean {
		this.settle(kind)
		return this.shapes[kind].slots.has(id)
	}

	/** How many shapes of a kind there are */
	count(kind: PickKind): number {
		this.settle(kind)
		return this.shapes[kind].count
	}

	/**
	 * The eight corners of a shape's box where it stands in the world, three floats each, into `out` (24 floats): what
	 * a box of the view is tried against. False, and `out` left alone, for one that is not there or is hidden
	 */
	corners(kind: PickKind, id: number, out: Float32Array | number[]): boolean {
		this.settle(kind)
		const shapes = this.shapes[kind]
		const slot = shapes.slots.get(id)
		if (slot === undefined || shapes.hidden[slot]) return false
		const { boxes, matrices } = shapes
		const b = slot * 6
		const m = slot * 16
		for (let corner = 0; corner < 8; corner++) {
			const x = boxes[b + (corner & 1 ? 3 : 0)]
			const y = boxes[b + (corner & 2 ? 4 : 1)]
			const z = boxes[b + (corner & 4 ? 5 : 2)]
			out[corner * 3] = x * matrices[m] + y * matrices[m + 4] + z * matrices[m + 8] + matrices[m + 12]
			out[corner * 3 + 1] = x * matrices[m + 1] + y * matrices[m + 5] + z * matrices[m + 9] + matrices[m + 13]
			out[corner * 3 + 2] = x * matrices[m + 2] + y * matrices[m + 6] + z * matrices[m + 10] + matrices[m + 14]
		}
		return true
	}

	/**
	 * A chunk of scenery merged, by whatever its view knows it by (`key`): new, in place of the one before, or gone
	 * (`undefined`: merged again, or drawn as copies while the ground changes)
	 */
	setChunk(key: unknown, chunk: PickChunk | undefined): void {
		if (!chunk) {
			this.chunks.delete(key)
			return
		}
		const { positions } = chunk
		let minX = Infinity
		let minY = Infinity
		let minZ = Infinity
		let maxX = -Infinity
		let maxY = -Infinity
		let maxZ = -Infinity
		for (let i = 0; i + 2 < positions.length; i += 3) {
			if (positions[i] < minX) minX = positions[i]
			if (positions[i] > maxX) maxX = positions[i]
			if (positions[i + 1] < minY) minY = positions[i + 1]
			if (positions[i + 1] > maxY) maxY = positions[i + 1]
			if (positions[i + 2] < minZ) minZ = positions[i + 2]
			if (positions[i + 2] > maxZ) maxZ = positions[i + 2]
		}
		this.chunks.set(key, {
			positions,
			indices: chunk.indices,
			ranges: chunk.ranges,
			x: (minX + maxX) / 2,
			y: (minY + maxY) / 2,
			z: (minZ + maxZ) / 2,
			radius: Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2,
			mesh: { positions, indices: chunk.indices }
		})
	}

	/** A tree's or a mine's foot, by its entity's id: new, in place of the one before, or gone (`undefined`) */
	setFoot(id: number, foot: PickFoot | undefined): void {
		if (foot) this.feet.set(id, foot)
		else this.feet.delete(id)
	}

	/** Everything forgotten: a new map */
	clear(): void {
		this.owed = undefined
		for (const kind of EVERY_KIND) this.shapes[kind].clear()
		this.chunks.clear()
		this.feet.clear()
	}

	/**
	 * What a ray hits first by the triangles it is drawn with: a shape's own (a chunk's, for a doodad merged), the
	 * nearest along the ray, the first written of two as near. Where it is drawn, its top included: a tree's canopy,
	 * not its foot. Nothing where it meets none
	 */
	rayHit(ray: PickRay, options: RayPick = {}): PickHit | undefined {
		const { skip, boxes = false } = options
		const { origin: o, direction: d } = ray
		const { x: ox, y: oy, z: oz } = o
		const { x: dx, y: dy, z: dz } = d
		let nearest = options.far ?? Infinity
		let kind: PickKind | undefined
		let id = 0
		for (const each of options.kinds ?? KINDS) {
			this.settle(each)
			const shapes = this.shapes[each]
			const { ids, spheres, hidden, meshes } = shapes
			for (let slot = 0; slot < shapes.count; slot++) {
				// (`rayNearSphere`, written out: this line is run for every shape of the map)
				const s = slot * 4
				const tx = spheres[s] - ox
				const ty = spheres[s + 1] - oy
				const tz = spheres[s + 2] - oz
				const along0 = tx * dx + ty * dy + tz * dz
				const off = tx * tx + ty * ty + tz * tz - spheres[s + 3] * spheres[s + 3]
				if (off > along0 * along0 || (along0 < 0 && off > 0)) continue
				const mesh = meshes[slot]
				if ((!mesh && !boxes) || hidden[slot] || skip?.(each, ids[slot])) continue
				const box = this.intoBox(shapes, slot, ray)
				if (box === undefined || box >= nearest) continue
				const along = mesh ? shapeHit(mesh, nearest) : box
				if (along < 0 || along >= nearest) continue
				nearest = along
				kind = each
				id = ids[slot]
			}
			if (each !== 'doodad') continue
			for (const chunk of this.chunks.values()) {
				if (!rayNearSphere(ray, chunk.x, chunk.y, chunk.z, chunk.radius)) continue
				const along = meshHit(chunk.mesh, o.x, o.y, o.z, d.x, d.y, d.z, nearest, skip && this.takes(chunk.ranges, skip))
				if (along < 0) continue
				const owner = rangeOwner(chunk.ranges, meshHitAt.triangle)
				if (owner === undefined) continue
				nearest = along
				kind = 'doodad'
				id = owner
			}
		}
		if (kind === undefined) return undefined
		return { kind, id, distance: nearest, point: { x: o.x + d.x * nearest, y: o.y + d.y * nearest, z: o.z + d.z * nearest } }
	}

	/**
	 * Every shape of a kind a ray comes near, in no order: `visit` is told its id and how far along the ray goes into its
	 * box, -1 where it only passes beside it. Beside: within what `grow` says of it in cells (what it holds out past its
	 * box; asked only of those the ray may be near) and `slack` for each unit along the ray. Nothing is made
	 */
	through(ray: PickRay, kind: PickKind, slack: number, grow: ((id: number) => number) | undefined, visit: (id: number, distance: number) => void): void {
		this.settle(kind)
		const shapes = this.shapes[kind]
		const { ids, spheres, hidden, matrices } = shapes
		const { x: ox, y: oy, z: oz } = ray.origin
		const { x: dx, y: dy, z: dz } = ray.direction
		for (let slot = 0; slot < shapes.count; slot++) {
			const s = slot * 4
			const tx = spheres[s] - ox
			const ty = spheres[s + 1] - oy
			const tz = spheres[s + 2] - oz
			const along = tx * dx + ty * dy + tz * dz
			const radius = spheres[s + 3]
			const off = tx * tx + ty * ty + tz * tz - along * along
			// (what it holds is asked of those near enough for it: no farther out than as large as it is again, and two cells)
			const most = radius * 2 + 2
			if (hidden[slot] || along < -most || off > most * most) continue
			const more = (grow?.(ids[slot]) ?? 0) + slack * Math.max(along, 0)
			if (off > (radius + more) * (radius + more)) continue
			const m = slot * 16
			const size = Math.hypot(matrices[m], matrices[m + 1], matrices[m + 2]) || 1
			const inside = this.intoBox(shapes, slot, ray)
			if (inside !== undefined) visit(ids[slot], inside)
			else if (more > 0 && this.intoBox(shapes, slot, ray, more / size) !== undefined) visit(ids[slot], -1)
		}
	}

	/**
	 * The shape of a kind whose box a ray goes into first, before `far` along it (the ground where the ray meets it),
	 * and how far along: the box its model was made in, turned and stretched as it stands. The last resort of a pick by
	 * ray. What is hidden and what `skip` says are passed over
	 */
	boxHit(ray: PickRay, kind: PickKind = 'doodad', far = Infinity, skip?: (id: number) => boolean): { id: number; distance: number } | undefined {
		this.settle(kind)
		const shapes = this.shapes[kind]
		const { ids, spheres, hidden } = shapes
		let best: number | undefined
		let nearest = far
		const { x: ox, y: oy, z: oz } = ray.origin
		const { x: dx, y: dy, z: dz } = ray.direction
		for (let slot = 0; slot < shapes.count; slot++) {
			// (`rayNearSphere`, written out: this line is run for every shape of the map)
			const s = slot * 4
			const tx = spheres[s] - ox
			const ty = spheres[s + 1] - oy
			const tz = spheres[s + 2] - oz
			const along0 = tx * dx + ty * dy + tz * dz
			const off = tx * tx + ty * ty + tz * tz - spheres[s + 3] * spheres[s + 3]
			if (off > along0 * along0 || (along0 < 0 && off > 0)) continue
			if (hidden[slot] || skip?.(ids[slot])) continue
			const along = this.intoBox(shapes, slot, ray)
			if (along === undefined || along >= nearest) continue
			nearest = along
			best = ids[slot]
		}
		return best === undefined ? undefined : { id: best, distance: nearest }
	}

	/**
	 * The tree or mine whose foot's box a ray goes into first, before `far` along it, and how far along: a box around
	 * its foot as high as it is drawn, a square inside its model's own box: the crown's middle, not the air beside it
	 */
	footHit(ray: PickRay, far = Infinity, skip?: (id: number) => boolean): { id: number; distance: number } | undefined {
		let best: number | undefined
		let nearest = far
		const { origin: o, direction: d } = ray
		// the ray seen from above, from the camera to the ground: the most of a map's trees are passed over by this alone
		const reach = Math.min(far, 1000)
		const ex = d.x * reach
		const ez = d.z * reach
		const length = ex * ex + ez * ez
		for (const [id, foot] of this.feet) {
			const { x, z } = foot
			const t = length > 0 ? Math.max(0, Math.min(1, ((x - o.x) * ex + (z - o.z) * ez) / length)) : 0
			const half = foot.radius * FOOT_BOX
			if (Math.hypot(o.x + ex * t - x, o.z + ez * t - z) > half * Math.SQRT2) continue
			if (skip?.(id)) continue
			const along = rayHitsBox(o.x, o.y, o.z, d.x, d.y, d.z, x - half, foot.floor, z - half, x + half, foot.floor + foot.top, z + half)
			if (along === undefined || along >= nearest) continue
			nearest = along
			best = id
		}
		return best === undefined ? undefined : { id: best, distance: nearest }
	}

	/**
	 * How far along a ray it goes into a shape's box, `more` larger on every side in its own units, or nothing; the ray in the shape's own space is left in `local`.
	 * Along the ray as in the world: the way into the box's space is not made of length 1
	 */
	private intoBox(shapes: Shapes, slot: number, ray: PickRay, more = 0): number | undefined {
		const { origin: o, direction: d } = ray
		const m = shapes.inverses
		const i = slot * 16
		local.ox = o.x * m[i] + o.y * m[i + 4] + o.z * m[i + 8] + m[i + 12]
		local.oy = o.x * m[i + 1] + o.y * m[i + 5] + o.z * m[i + 9] + m[i + 13]
		local.oz = o.x * m[i + 2] + o.y * m[i + 6] + o.z * m[i + 10] + m[i + 14]
		local.dx = d.x * m[i] + d.y * m[i + 4] + d.z * m[i + 8]
		local.dy = d.x * m[i + 1] + d.y * m[i + 5] + d.z * m[i + 9]
		local.dz = d.x * m[i + 2] + d.y * m[i + 6] + d.z * m[i + 10]
		const b = slot * 6
		const { boxes } = shapes
		return rayHitsBox(
			local.ox,
			local.oy,
			local.oz,
			local.dx,
			local.dy,
			local.dz,
			boxes[b] - more,
			boxes[b + 1] - more,
			boxes[b + 2] - more,
			boxes[b + 3] + more,
			boxes[b + 4] + more,
			boxes[b + 5] + more
		)
	}
}
