/**
 * Picking with no renderer (`lite/picking`): a `PickIndex` fed what a scenery of doodads draws (its copies' triangles
 * and matrices, its merged chunks' triangles and runs) picks what a ray against every triangle of the world picks, as
 * far along the ray and at the same point, for rays all over it (the test's own, by `rayTriangle` alone: what the old
 * file held it to was Babylon's `scene.pickWithRay`); its boxes what the old client's `DoodadView.boxHit` found (its
 * sums written here: the ray into each box's own space, `rayHitsBox`), its feet what `EntityRenderer.staticBoxHit`
 * found (the same, a square round each foot); entities' meshes turned and stretched; and a pick among 12,000 is quick
 */
import { type MapDoodad, Rng } from '@v12-engine/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { doodadPicked } from '#client/client/DoodadView'
import { mat4, Quat, Vec3 } from '#client/lite/maths/index'
import { PickIndex, type PickMesh, type PickRay, rangeOwner, rayHitsBox, rayTriangle } from '#client/lite/picking/index'
import { least, slowed } from './timing'

let time = 0
beforeEach(() => {
	time = 0
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
})
afterEach(() => vi.restoreAllMocks())

type Box = { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }

/** Boxes made one mesh, where they stand: a model of parts (eight corners and twelve triangles a box) */
function parts(boxes: { width: number; height: number; depth: number; x?: number; y: number; z?: number }[]): PickMesh {
	const positions: number[] = []
	const indices: number[] = []
	const FACES = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]
	for (const { width, height, depth, x = 0, y, z = 0 } of boxes) {
		const base = positions.length / 3
		for (const dy of [-1, 1])
			for (const [dx, dz] of [
				[-1, -1],
				[1, -1],
				[1, 1],
				[-1, 1]
			])
				positions.push(x + (dx * width) / 2, y + (dy * height) / 2, z + (dz * depth) / 2)
		for (const at of FACES) indices.push(base + at)
	}
	return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }
}

/** A ball of `rings` rings of `sides` points, its poles shared: a dome's model */
function ball(diameter: number, rings = 6, sides = 8): PickMesh {
	const positions: number[] = [0, diameter / 2, 0]
	const indices: number[] = []
	for (let ring = 1; ring < rings; ring++) {
		const up = Math.PI * (ring / rings)
		for (let side = 0; side < sides; side++) {
			const round = (2 * Math.PI * side) / sides
			positions.push((Math.sin(up) * Math.cos(round) * diameter) / 2, (Math.cos(up) * diameter) / 2, (Math.sin(up) * Math.sin(round) * diameter) / 2)
		}
	}
	positions.push(0, -diameter / 2, 0)
	const bottom = positions.length / 3 - 1
	const at = (ring: number, side: number) => 1 + (ring - 1) * sides + (side % sides)
	for (let side = 0; side < sides; side++) indices.push(0, at(1, side), at(1, side + 1))
	for (let ring = 1; ring < rings - 1; ring++)
		for (let side = 0; side < sides; side++) indices.push(at(ring, side), at(ring + 1, side), at(ring + 1, side + 1), at(ring, side), at(ring + 1, side + 1), at(ring, side + 1))
	for (let side = 0; side < sides; side++) indices.push(at(rings - 1, side), bottom, at(rings - 1, side + 1))
	return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }
}

/** The box around a mesh's own points */
function boxOf(positions: ArrayLike<number>): Box {
	const min = { x: Infinity, y: Infinity, z: Infinity }
	const max = { x: -Infinity, y: -Infinity, z: -Infinity }
	for (let i = 0; i < positions.length; i += 3) {
		min.x = Math.min(min.x, positions[i])
		min.y = Math.min(min.y, positions[i + 1])
		min.z = Math.min(min.z, positions[i + 2])
		max.x = Math.max(max.x, positions[i])
		max.y = Math.max(max.y, positions[i + 1])
		max.z = Math.max(max.z, positions[i + 2])
	}
	return { min, max }
}

/**
 * The two models of `picking.test.ts`: `tree.glb` a trunk 0.4 across up to 2 and a crown 2 across from 2 to 4;
 * `hoop.glb` four walls 2 across, 2 high, open at the top and the bottom
 */
const TREE = parts([
	{ width: 0.4, height: 2, depth: 0.4, y: 1 },
	{ width: 2, height: 2, depth: 2, y: 3 }
])
const HOOP = parts([
	{ width: 2, height: 2, depth: 0.1, y: 1, z: -0.95 },
	{ width: 2, height: 2, depth: 0.1, y: 1, z: 0.95 },
	{ width: 0.1, height: 2, depth: 2, x: -0.95, y: 1 },
	{ width: 0.1, height: 2, depth: 2, x: 0.95, y: 1 }
])
const MODELS: Record<string, { mesh: PickMesh; box: Box }> = {
	'tree.glb': { mesh: TREE, box: boxOf(TREE.positions) },
	'hoop.glb': { mesh: HOOP, box: boxOf(HOOP.positions) }
}

/** Where a doodad stands: its size, turned about y, on a flat ground at 0 */
const placeOf = (one: MapDoodad): Float32Array => {
	const out = new Float32Array(16)
	mat4.composeAt(new Vec3(one.scale[0], one.scale[1], one.scale[2]), Quat.RotationYawPitchRoll(one.yaw, 0, 0), new Vec3(one.x, 0, one.z), out, 0)
	return out
}

/** A thing of the world as the test's own pick sees it: its triangles in the world, or its box in its own space */
interface Placed {
	kind: 'doodad' | 'entity'
	id: number
	matrix: Float32Array
	mesh?: PickMesh
	box: Box
}

/** What a ray hits first by triangles, every triangle of every thing tried */
function pickAll(things: readonly Placed[], ray: PickRay, chunks: readonly { positions: Float32Array; indices: Uint32Array; ranges: Int32Array }[] = []) {
	const { origin: o, direction: d } = ray
	let best: { kind: string; id: number; distance: number } | undefined
	const world = new Float32Array(9)
	const at = (positions: ArrayLike<number>, index: number, matrix: Float32Array | undefined, out: number) => {
		if (matrix) mat4.transformPointInto(matrix, positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2], world, out)
		else for (let k = 0; k < 3; k++) world[out + k] = positions[index * 3 + k]
	}
	const tryMesh = (kind: string, id: number | ((triangle: number) => number | undefined), mesh: PickMesh, matrix?: Float32Array) => {
		for (let i = 0; i < mesh.indices.length; i += 3) {
			at(mesh.positions, mesh.indices[i], matrix, 0)
			at(mesh.positions, mesh.indices[i + 1], matrix, 3)
			at(mesh.positions, mesh.indices[i + 2], matrix, 6)
			const along = rayTriangle(o.x, o.y, o.z, d.x, d.y, d.z, world[0], world[1], world[2], world[3], world[4], world[5], world[6], world[7], world[8])
			if (along < 0 || (best && along >= best.distance)) continue
			const owner = typeof id === 'number' ? id : id(i / 3)
			if (owner !== undefined) best = { kind, id: owner, distance: along }
		}
	}
	for (const thing of things) if (thing.mesh) tryMesh(thing.kind, thing.id, thing.mesh, thing.matrix)
	for (const chunk of chunks) tryMesh('doodad', (triangle) => rangeOwner(chunk.ranges, triangle), chunk)
	return best && { ...best, point: { x: o.x + d.x * best.distance, y: o.y + d.y * best.distance, z: o.z + d.z * best.distance } }
}

/** What the old `DoodadView.boxHit` found: the ray into each box's own space, the nearest box along it */
function boxAll(things: readonly Placed[], ray: PickRay, far = Infinity, skip?: (id: number) => boolean) {
	const inverse = mat4.identity()
	const point = new Float32Array(3)
	const towards = new Float32Array(3)
	let best: number | undefined
	let nearest = far
	for (const thing of things) {
		if (skip?.(thing.id)) continue
		mat4.invertToRef(thing.matrix, inverse)
		const { origin: o, direction: d } = ray
		mat4.transformPointInto(inverse, o.x, o.y, o.z, point)
		mat4.transformNormalInto(inverse, d.x, d.y, d.z, towards)
		const { min, max } = thing.box
		const along = rayHitsBox(point[0], point[1], point[2], towards[0], towards[1], towards[2], min.x, min.y, min.z, max.x, max.y, max.z)
		if (along === undefined || along >= nearest) continue
		nearest = along
		best = thing.id
	}
	return best === undefined ? undefined : { id: best, distance: nearest }
}

/** The doodads in the index as their scenery's view writes them, and as the test's own pick sees them */
function feed(index: PickIndex, doodads: readonly MapDoodad[]): Placed[] {
	return doodads.map((one) => {
		const model = MODELS[one.model]
		const placed: Placed = { kind: 'doodad', id: one.id, matrix: placeOf(one), mesh: model.mesh, box: model.box }
		index.set('doodad', one.id, { matrix: placed.matrix, box: model.box, mesh: model.mesh })
		return placed
	})
}

/** Doodads merged into one chunk, where they stand, with the runs of their triangles */
function chunkOf(doodads: readonly MapDoodad[]) {
	const positions: number[] = []
	const indices: number[] = []
	const ranges: number[] = []
	const point = new Float32Array(3)
	for (const one of doodads) {
		const { mesh } = MODELS[one.model]
		const matrix = placeOf(one)
		const base = positions.length / 3
		ranges.push(indices.length / 3, one.id)
		for (let i = 0; i < mesh.positions.length; i += 3) {
			mat4.transformPointInto(matrix, mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2], point)
			positions.push(point[0], point[1], point[2])
		}
		for (let i = 0; i < mesh.indices.length; i++) indices.push(base + mesh.indices[i])
	}
	return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), ranges: Int32Array.from(ranges) }
}

/** A ray from a camera up and back, as a game's, to a point of the world */
function rayTo(x: number, y: number, z: number): PickRay {
	const from = { x, y: y + 40, z: z - 30 }
	const length = Math.hypot(0, 40, 30)
	return { origin: from, direction: { x: 0, y: -40 / length, z: 30 / length } }
}
const down = (x: number, z: number, from = 30): PickRay => ({ origin: { x, y: from, z }, direction: { x: 0, y: -1, z: 0 } })
const groundAlong = (ray: PickRay) => -ray.origin.y / ray.direction.y

let ids = 0
const doodad = (model: string, x: number, z: number, more: Partial<MapDoodad> = {}): MapDoodad => ({
	id: ++ids,
	model,
	x,
	z,
	yaw: 0,
	scale: [1, 1, 1],
	...more
})

/** A forest with hoops among it, turned and stretched every way */
function forest(count: number, rng = new Rng(4)): MapDoodad[] {
	return Array.from({ length: count }, (_, i) =>
		doodad(i % 4 === 3 ? 'hoop.glb' : 'tree.glb', (i % 8) * 5 + rng.next(), Math.floor(i / 8) * 5 + rng.next(), {
			yaw: rng.next() * 6,
			scale: [0.7 + rng.next(), 0.7 + rng.next(), 0.7 + rng.next()]
		})
	)
}

/** Rays at the doodads' tops, sides and the ground between them */
function raysOver(doodads: MapDoodad[], rng = new Rng(8)): PickRay[] {
	const rays: PickRay[] = []
	for (const one of doodads) for (let i = 0; i < 6; i++) rays.push(rayTo(one.x + (rng.next() - 0.5) * 4, rng.next() * 5, one.z + (rng.next() - 0.5) * 4))
	return rays
}

describe('a ray against triangles', () => {
	it('meets a triangle from either side, at its edges, and not beside or behind it', () => {
		const triangle = [0, 0, 0, 2, 0, 0, 0, 0, 2] as const
		expect(rayTriangle(0.5, 3, 0.5, 0, -1, 0, ...triangle)).toBeCloseTo(3)
		expect(rayTriangle(0.5, -3, 0.5, 0, 1, 0, ...triangle)).toBeCloseTo(3)
		expect(rayTriangle(0, 3, 0, 0, -1, 0, ...triangle)).toBeCloseTo(3)
		expect(rayTriangle(1.5, 3, 1.5, 0, -1, 0, ...triangle)).toBe(-1)
		expect(rayTriangle(0.5, 3, 0.5, 0, 1, 0, ...triangle)).toBe(-1)
		// along it: no hit
		expect(rayTriangle(-1, 0, 0.5, 1, 0, 0, ...triangle)).toBe(-1)
		// a direction of another length: the distance is in lengths of it
		expect(rayTriangle(0.5, 3, 0.5, 0, -2, 0, ...triangle)).toBeCloseTo(1.5)
	})

	it('says which doodad a triangle of a merged chunk is as the client’s `doodadPicked` does', () => {
		const ranges = new Int32Array([0, 7, 24, 9, 48, 3, 96, 12])
		const metadata = { scenery: { doodads: [], ranges } }
		for (const triangle of [0, 1, 23, 24, 47, 48, 95, 96, 500]) expect(rangeOwner(ranges, triangle)).toBe(doodadPicked(metadata, triangle, -1))
		expect(rangeOwner(ranges, -1)).toBeUndefined()
		expect(rangeOwner(new Int32Array(0), 3)).toBeUndefined()
	})
})

describe('the index against every triangle of a scenery', () => {
	it('has the units written when it is asked of them, and not before', () => {
		const index = new PickIndex()
		let written = 0
		const matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 5, 1])
		const write = () => {
			written++
			index.set('unit', 7, { matrix, box: { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } } })
		}
		const down = { origin: { x: 5, y: 10, z: 5 }, direction: { x: 0, y: -1, z: 0 } }
		// three frames, nothing asked of them; what is asked of other kinds is none of theirs
		for (let frame = 0; frame < 3; frame++) index.owe(write)
		index.rayHit(down)
		expect(written).toBe(0)
		expect(index.boxHit(down, 'unit')).toMatchObject({ id: 7, distance: 8 })
		expect(index.has('unit', 7)).toBe(true)
		expect(written).toBe(1)
		// moved since: found where it went
		matrix[12] = 9
		index.owe(write)
		expect(index.boxHit(down, 'unit')).toBeUndefined()
		expect(written).toBe(2)
	})

	it('picks the copy the triangles say, as far along the ray and at the same point', () => {
		const doodads = forest(40)
		const index = new PickIndex()
		const placed = feed(index, doodads)
		expect(index.count('doodad')).toBe(40)
		let hits = 0
		for (const ray of raysOver(doodads)) {
			const theirs = pickAll(placed, ray)
			const ours = index.rayHit(ray)
			expect(ours === undefined).toBe(theirs === undefined)
			if (!theirs || !ours) continue
			hits++
			expect(ours.kind).toBe('doodad')
			expect(ours.id).toBe(theirs.id)
			expect(ours.distance).toBeCloseTo(theirs.distance, 3)
			expect(Math.hypot(ours.point.x - theirs.point.x, ours.point.y - theirs.point.y, ours.point.z - theirs.point.z)).toBeLessThan(1e-3)
		}
		expect(hits).toBeGreaterThan(60)
		// entities alone: no doodad
		expect(index.rayHit(rayTo(doodads[0].x, 1, doodads[0].z), { kinds: ['entity', 'item'] })).toBeUndefined()
	})

	it('picks the doodad of a merged chunk by the run its triangle is in', () => {
		const doodads = forest(24)
		// a chunk of every other row merged, the rest copies
		const merged = doodads.filter((_, i) => Math.floor(i / 8) % 2 === 0)
		const copies = doodads.filter((one) => !merged.includes(one))
		const index = new PickIndex()
		const placed = feed(index, copies)
		const chunk = chunkOf(merged)
		const key = {}
		index.setChunk(key, chunk)
		const mergedIds = new Set(merged.map((one) => one.id))
		const rays = raysOver(doodads)
		let hits = 0
		let ofChunks = 0
		for (const ray of rays) {
			const theirs = pickAll(placed, ray, [chunk])
			const ours = index.rayHit(ray, { kinds: ['doodad'] })
			expect(ours?.id).toBe(theirs?.id)
			if (!theirs || !ours) continue
			hits++
			if (mergedIds.has(ours.id)) ofChunks++
			expect(ours.distance).toBeCloseTo(theirs.distance, 3)
		}
		expect(hits).toBeGreaterThan(40)
		expect(ofChunks).toBeGreaterThan(8)
		// one passed over: the ray goes on through its triangles to what is behind, or to nothing
		const first = rays.map((ray) => ({ ray, hit: index.rayHit(ray) })).find((each) => each.hit)!
		const through = index.rayHit(first.ray, { skip: (_kind, id) => id === first.hit!.id })
		expect(through?.id).not.toBe(first.hit!.id)
		if (through) expect(through.distance).toBeGreaterThan(first.hit!.distance)
		// the chunk gone (merged again): nothing of it
		index.setChunk(key, undefined)
		expect(rays.every((ray) => !mergedIds.has(index.rayHit(ray)?.id ?? -1))).toBe(true)
	})

	it('falls to the boxes the client’s `boxHit` fell to, through a model’s holes', () => {
		const doodads = forest(40)
		const hoop = doodad('hoop.glb', 60, 60)
		const index = new PickIndex()
		const placed = feed(index, [...doodads, hoop])
		// straight down through the open middle: no triangle of it, the box it was made in
		const straight = down(60, 60)
		expect(index.rayHit(straight)).toBeUndefined()
		expect(pickAll(placed, straight)).toBeUndefined()
		expect(index.boxHit(straight, 'doodad', groundAlong(straight))).toEqual(boxAll(placed, straight, groundAlong(straight)))
		expect(index.boxHit(straight, 'doodad', groundAlong(straight))).toEqual({ id: hoop.id, distance: 28 })
		let hits = 0
		for (const ray of raysOver(doodads)) {
			for (const far of [Infinity, groundAlong(ray)]) {
				const theirs = boxAll(placed, ray, far)
				const ours = index.boxHit(ray, 'doodad', far)
				expect(ours?.id).toBe(theirs?.id)
				if (theirs && ours) {
					hits++
					expect(ours.distance).toBeCloseTo(theirs.distance, 3)
				}
			}
		}
		expect(hits).toBeGreaterThan(100)
		// what is not taken is passed over, by `skip` and hidden
		expect(index.boxHit(straight, 'doodad', Infinity, (id) => id === hoop.id)).toEqual(boxAll(placed, straight, Infinity, (id) => id === hoop.id))
		index.hide('doodad', hoop.id)
		expect(index.boxHit(straight)).toBeUndefined()
		index.hide('doodad', hoop.id, false)
		expect(index.boxHit(straight)?.id).toBe(hoop.id)
		// with `boxes`, a shape that has no triangles is its box to the pick by triangles too
		const at = (x: number, z: number) => mat4.translationToRef(x, 0, z, mat4.identity())
		index.set('item', 5, { matrix: at(60, 60), box: { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } } })
		expect(index.rayHit(straight, { kinds: ['item'] })).toBeUndefined()
		expect(index.rayHit(straight, { kinds: ['item'], boxes: true })).toMatchObject({ kind: 'item', id: 5, distance: 28 })
		// moved: its box goes with it; gone: nothing
		index.move('item', 5, at(90, 60))
		expect(index.rayHit(straight, { kinds: ['item'], boxes: true })).toBeUndefined()
		index.move('item', 5, at(60, 60))
		index.remove('item', 5)
		expect(index.has('item', 5)).toBe(false)
		expect(index.rayHit(straight, { kinds: ['item'], boxes: true })).toBeUndefined()
	})

	it('picks among 12,000 doodads quickly: under 0.15 ms, by triangles and by box', () => {
		const doodads: MapDoodad[] = []
		for (let i = 0; i < 12_000; i++) doodads.push(doodad('tree.glb', (i % 110) * 2.3 + 0.5, Math.floor(i / 110) * 2.3 + 0.5, { yaw: i * 0.7 }))
		const rays = Array.from({ length: 200 }, (_, i) => {
			const tree = doodads[(i * 557) % doodads.length]
			return i % 2 ? rayTo(tree.x + 0.5, 3.8, tree.z - 0.5) : rayTo(tree.x + 1.15, 0, tree.z + 1.15)
		})
		const index = new PickIndex()
		const placed = feed(index, doodads)
		expect(index.count('doodad')).toBe(12_000)
		// the same answers first (the test's own pick tried against the trees near the ray alone)
		for (const ray of rays.slice(0, 40)) {
			const near = placed.filter((one) => {
				const x = one.matrix[12]
				const z = one.matrix[14]
				// the ray's way over the ground, from where it starts to the ground and a little past
				const t = Math.max(0, Math.min(60, (x - ray.origin.x) * ray.direction.x + (z - ray.origin.z) * ray.direction.z) / Math.hypot(ray.direction.x, ray.direction.z) ** 2)
				return Math.hypot(ray.origin.x + ray.direction.x * t - x, ray.origin.z + ray.direction.z * t - z) < 3
			})
			const theirs = pickAll(near, ray)
			const ours = index.rayHit(ray)
			// (two crowns of the same height through each other are as near as each other: either, by a float)
			if (ours && theirs && ours.id !== theirs.id) expect(ours.distance).toBeCloseTo(theirs.distance, 4)
			else expect(ours?.id).toBe(theirs?.id)
		}
		vi.restoreAllMocks()
		let hits = 0
		const each =
			least(() => {
				hits = 0
				for (const ray of rays) {
					if (index.rayHit(ray)) hits++
					else index.boxHit(ray, 'doodad', groundAlong(ray))
				}
			}, 5) / rays.length
		console.log(`a pick among 12,000 doodads with no renderer: ${(each * 1000).toFixed(1)} µs`)
		expect(hits).toBeGreaterThanOrEqual(100)
		expect(each).toBeLessThan(0.15 * slowed())
	})
})

describe('the index against every triangle of entities', () => {
	/** Buildings of two shapes turned, stretched and placed */
	function town(count: number) {
		const rng = new Rng(21)
		const index = new PickIndex()
		const hall = parts([{ width: 3, height: 2, depth: 2, y: 0 }])
		const dome = ball(3)
		const models = [hall, dome].map((mesh) => ({ shape: mesh, box: boxOf(mesh.positions) }))
		const places: { id: number; x: number; z: number }[] = []
		const placed: Placed[] = []
		for (let i = 0; i < count; i++) {
			const model = models[i % 2]
			const x = (i % 6) * 7 + rng.next() * 2
			const z = Math.floor(i / 6) * 7 + rng.next() * 2
			const matrix = new Float32Array(16)
			const y = 1 + rng.next()
			const turn = Quat.RotationYawPitchRoll(rng.next() * 6, rng.next() * 0.4, rng.next() * 0.4)
			mat4.composeAt(new Vec3(0.6 + rng.next(), 0.6 + rng.next(), 0.6 + rng.next()), turn, new Vec3(x, y, z), matrix, 0)
			index.set('entity', 100 + i, { matrix, box: model.box, mesh: model.shape })
			places.push({ id: 100 + i, x, z })
			placed.push({ kind: 'entity', id: 100 + i, matrix, mesh: model.shape, box: model.box })
		}
		return { index, places, placed, rng, models }
	}

	it('picks the building the triangles say, the nearest along the ray, at the same point', () => {
		const { index, places, placed, rng } = town(30)
		let hits = 0
		let misses = 0
		for (const place of places)
			for (let i = 0; i < 12; i++) {
				const ray = rayTo(place.x + (rng.next() - 0.5) * 6, rng.next() * 3, place.z + (rng.next() - 0.5) * 6)
				const theirs = pickAll(placed, ray)
				const ours = index.rayHit(ray, { kinds: ['entity'] })
				expect(ours?.id).toBe(theirs?.id)
				if (!theirs || !ours) {
					misses++
					continue
				}
				hits++
				expect(ours.distance).toBeCloseTo(theirs.distance, 3)
				expect(Math.hypot(ours.point.x - theirs.point.x, ours.point.y - theirs.point.y, ours.point.z - theirs.point.z)).toBeLessThan(1e-3)
				// no farther than asked: what is past `far` is not hit
				expect(index.rayHit(ray, { far: ours.distance - 0.01 })?.id).not.toBe(ours.id)
			}
		expect(hits).toBeGreaterThan(100)
		expect(misses).toBeGreaterThan(20)
	})

	it('keeps its shapes through others coming, going and moving', () => {
		const { index, places, placed, models } = town(12)
		const at = (x: number, y: number, z: number) => mat4.translationToRef(x, y, z, mat4.identity())
		// many more than its first arrays hold, then most of them gone again
		for (let i = 0; i < 300; i++) index.set('entity', 1000 + i, { matrix: at(500 + i * 4, 0, 500), box: models[0].box, mesh: models[0].shape })
		expect(index.count('entity')).toBe(312)
		for (let i = 0; i < 300; i += 2) index.remove('entity', 1000 + i)
		index.remove('entity', places[0].id)
		const left = placed.slice(1)
		expect(index.count('entity')).toBe(161)
		for (const place of places) {
			const ray = rayTo(place.x, 1.5, place.z)
			expect(index.rayHit(ray)?.id).toBe(pickAll(left, ray)?.id)
		}
		expect(index.rayHit(rayTo(500 + 4, 1, 500))?.id).toBe(1001)
		expect(index.rayHit(rayTo(500, 1, 500))).toBeUndefined()
		// one moved: picked where it is now
		const moved = left.find((one) => one.id === places[3].id)!
		mat4.setTranslation(moved.matrix as never, 200, 1, 200)
		index.move('entity', places[3].id, moved.matrix)
		expect(index.rayHit(rayTo(places[3].x, 1.5, places[3].z))?.id).not.toBe(places[3].id)
		expect(index.rayHit(rayTo(200, 1.5, 200))?.id).toBe(places[3].id)
		expect(pickAll(left, rayTo(200, 1.5, 200))?.id).toBe(places[3].id)
		// a model of two parts is picked by either
		const [hall, dome] = models
		index.set('entity', 7, {
			matrix: at(300, 0, 300),
			box: { min: { x: -2, y: -2, z: -2 }, max: { x: 2, y: 2, z: 2 } },
			mesh: [hall.shape, dome.shape]
		})
		expect(index.rayHit(down(300, 300))?.distance).toBeCloseTo(28.5, 3)
		expect(index.rayHit(down(301.45, 300.9))?.distance).toBeCloseTo(29, 3)
		index.clear()
		expect(index.count('entity')).toBe(0)
		expect(index.rayHit(rayTo(200, 1.5, 200))).toBeUndefined()
	})

	it('finds the tree or mine at whose foot the client’s `staticBoxHit` found one', () => {
		const rng = new Rng(13)
		const index = new PickIndex()
		const heightAt = (x: number, z: number) => Math.sin(x * 0.3) + Math.cos(z * 0.2)
		const entities = new Map<number, { id: number; pos: { x: number; z: number }; hidden: boolean; isUnit: boolean }>()
		const sizes = new Map<number, { radius: number; top: number }>()
		for (let i = 0; i < 80; i++) {
			const entity = { id: i + 1, pos: { x: rng.next() * 40, z: rng.next() * 40 }, hidden: i % 9 === 0, isUnit: i % 7 === 0 }
			entities.set(entity.id, entity)
			// (some not loaded yet: no size, no foot)
			if (i % 11 === 5) continue
			const size = { radius: 0.5 + rng.next() * 2, top: 1 + rng.next() * 5 }
			sizes.set(entity.id, size)
			index.setFoot(entity.id, { x: entity.pos.x, z: entity.pos.z, floor: heightAt(entity.pos.x, entity.pos.z), ...size })
		}
		/** The old client's `staticBoxHit`: a square round each foot, 0.6 of how far it reaches, up to its top */
		const theirs = (ray: PickRay, far = Infinity) => {
			let best: number | undefined
			let nearest = far
			const { origin: o, direction: d } = ray
			for (const entity of entities.values()) {
				if (entity.hidden || entity.isUnit) continue
				const size = sizes.get(entity.id)
				if (!size) continue
				const { x, z } = entity.pos
				const half = size.radius * 0.6
				const floor = heightAt(x, z)
				const along = rayHitsBox(o.x, o.y, o.z, d.x, d.y, d.z, x - half, floor, z - half, x + half, floor + size.top, z + half)
				if (along === undefined || along >= nearest) continue
				nearest = along
				best = entity.id
			}
			return best === undefined ? undefined : { id: best, distance: nearest }
		}
		const skip = (id: number) => entities.get(id)!.hidden || entities.get(id)!.isUnit
		let hits = 0
		for (let i = 0; i < 600; i++) {
			const x = rng.next() * 40
			const z = rng.next() * 40
			const from = { x, y: 40, z: z - 30 }
			const to = { x, y: rng.next() * 4, z }
			const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
			const ray = { origin: from, direction: { x: (to.x - from.x) / length, y: (to.y - from.y) / length, z: (to.z - from.z) / length } }
			for (const far of [Infinity, 50 + rng.next() * 5]) {
				const wanted = theirs(ray, far)
				const found = index.footHit(ray, far, skip)
				expect(found?.id).toBe(wanted?.id)
				if (wanted && found) {
					hits++
					expect(found.distance).toBeCloseTo(wanted.distance, 9)
				}
			}
		}
		expect(hits).toBeGreaterThan(200)
		// gone: its foot with it
		const ray = { origin: { x: 20, y: 40, z: -10 }, direction: { x: 0, y: -0.8, z: 0.6 } }
		const first = index.footHit(ray)
		if (first) {
			index.setFoot(first.id, undefined)
			expect(index.footHit(ray)?.id).not.toBe(first.id)
		}
	})
})
