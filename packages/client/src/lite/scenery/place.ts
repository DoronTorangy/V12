/**
 * Where scenery stands, as matrices of the renderer's layout (16 floats, the translation at 12..14, a point a row):
 * a doodad's own place, a picture's card turned to the camera or to the sun, and what is merged of many doodads
 * into one geometry in the world's own place. The client's `placeOf`, `placeCard`, `faceSun`, `cardView` and the
 * vertices' part of `mergeAt`, without Babylon's vectors.
 */
import type { GeometryParts } from '@v12-engine/render'
import { IMPOSTOR_ABOVE } from './shaders'
import { SURFACE_FLOATS } from './surfaces'
import { SWAY_FLOATS, SWAY_REACH } from './sway'

/** How much of its height a gate that opens by going into the ground goes down */
const SUNK = 0.95
/** A camera looking down more steeply than this sees the pictures' view from above: their cards then lie flat */
const TOP_FROM = (72 * Math.PI) / 180
/** How far above the horizon the views around were taken from */
const ELEVATION = (50 * Math.PI) / 180

/**
 * A size, a turn (about y, then tipped about x, then rolled about z, as Babylon's `RotationYawPitchRoll`) and a
 * place as one matrix, written at `at` of `out`
 */
export function compose(
	sx: number,
	sy: number,
	sz: number,
	yaw: number,
	pitch: number,
	roll: number,
	x: number,
	y: number,
	z: number,
	out: Float32Array,
	at = 0
): void {
	const cy = Math.cos(yaw)
	const sny = Math.sin(yaw)
	const cp = Math.cos(pitch)
	const sp = Math.sin(pitch)
	const cr = Math.cos(roll)
	const sr = Math.sin(roll)
	// the roll, then the pitch, then the yaw: the rows of Rz * Rx * Ry
	out[at] = (cr * cy + sr * sp * sny) * sx
	out[at + 1] = sr * cp * sx
	out[at + 2] = (-cr * sny + sr * sp * cy) * sx
	out[at + 3] = 0
	out[at + 4] = (-sr * cy + cr * sp * sny) * sy
	out[at + 5] = cr * cp * sy
	out[at + 6] = (sr * sny + cr * sp * cy) * sy
	out[at + 7] = 0
	out[at + 8] = cp * sny * sz
	out[at + 9] = -sp * sz
	out[at + 10] = cp * cy * sz
	out[at + 11] = 0
	out[at + 12] = x
	out[at + 13] = y
	out[at + 14] = z
	out[at + 15] = 1
}

/** A doodad as far as its place goes */
export interface Placed {
	x: number
	z: number
	y?: number
	yaw: number
	pitch?: number
	roll?: number
	scale: readonly [number, number, number] | readonly number[]
	gate?: boolean
	open?: boolean
}

/**
 * Where a doodad stands, turned and stretched: `ground` the ground's height under it, `tall` its model's height. `down`,
 * how far a gate that opens by going into the ground has gone, 0 to 1: all the way for an open one when left out
 */
export function placeDoodad(
	doodad: Placed,
	ground: number,
	tall: number,
	out: Float32Array,
	at = 0,
	down = doodad.gate && doodad.open ? 1 : 0
): void {
	const sunk = tall * doodad.scale[1] * SUNK * down
	compose(
		doodad.scale[0],
		doodad.scale[1],
		doodad.scale[2],
		doodad.yaw,
		doodad.pitch ?? 0,
		doodad.roll ?? 0,
		doodad.x,
		ground + (doodad.y ?? 0) - sunk,
		doodad.z,
		out,
		at
	)
}

/** The camera's way round and down from the way it looks: what the pictures' cards face and which view each shows */
export function lookOf(forward: readonly number[], out: { yaw: number; pitch: number } = { yaw: 0, pitch: 0 }): { yaw: number; pitch: number } {
	const length = Math.hypot(forward[0], forward[1], forward[2]) || 1
	out.yaw = Math.atan2(-forward[0], -forward[2])
	out.pitch = Math.asin(Math.min(1, Math.max(-1, -forward[1] / length)))
	return out
}

export const seenFromAbove = (cameraPitch: number): boolean => cameraPitch >= TOP_FROM

/** The number a copy of a picture carries: the way its thing faces, in [0, 2π), and `IMPOSTOR_ABOVE` more where the camera sees it from above */
export function cardView(cameraPitch: number, yaw: number): number {
	const turn = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
	return seenFromAbove(cameraPitch) ? turn + IMPOSTOR_ABOVE : turn
}

/**
 * Where a doodad's picture stands: its middle where its model's is, as big as its model, facing the camera (tipped
 * as the views were taken, or flat from above); `sun` given, flat to the sun instead: the card that casts its shadow.
 *
 * A camera lower than the views were taken from (a film's, near the ground) sees a thing taller than its picture is,
 * which was drawn from above: the card is then tipped only as far as the camera looks down, made as tall as the thing
 * is seen from there, and set so that its foot is on the ground. Left as it was, far trees hung in the air
 */
export function placeCard(
	doodad: Placed,
	ground: number,
	size: number,
	middle: number,
	look: { yaw: number; pitch: number },
	sun: readonly number[] | undefined,
	out: Float32Array,
	at = 0
): void {
	const scale = size * Math.max(Math.abs(doodad.scale[0]), Math.abs(doodad.scale[1]), Math.abs(doodad.scale[2]))
	let yaw = look.yaw
	let pitch = seenFromAbove(look.pitch) ? -Math.PI / 2 : -ELEVATION
	let taller = 1
	let up = middle
	if (sun) {
		const length = Math.hypot(sun[0], sun[1], sun[2]) || 1
		yaw = Math.atan2(-sun[0], -sun[2])
		pitch = -Math.asin(Math.min(1, Math.max(-1, -sun[1] / length)))
	} else if (look.pitch < ELEVATION) {
		const down = Math.max(look.pitch, 0)
		// half as tall and half as wide as the thing is, taken for a round one: as tall as one is seen from here, by as tall as it is in its picture
		const wide = Math.sqrt(Math.max((size * size) / 4 - middle * middle, 0) / 2)
		taller = Math.hypot(middle * Math.cos(down), wide * Math.sin(down)) / (Math.hypot(middle * Math.cos(ELEVATION), wide * Math.sin(ELEVATION)) || 1)
		up = (middle * Math.cos(ELEVATION) * taller) / Math.cos(down)
		pitch = -down
	}
	compose(scale, scale * taller, scale, yaw, pitch, 0, doodad.x, ground + (doodad.y ?? 0) + up * Math.abs(doodad.scale[1]), doodad.z, out, at)
}

/** How big a part of a merged chunk is, in cells on a side: each its own run of the indices with its box */
export const PART_CELLS = 8

/** The part of the map a place is in, as a number to lay a chunk's parts out by: row by row, every other row the
 * other way, so parts side by side are mostly next to each other in the indices too, one draw for both */
export function partOf(x: number, z: number): number {
	const column = Math.floor(x / PART_CELLS)
	const row = Math.floor(z / PART_CELLS)
	return row * 0x10000 + (row & 1 ? 0xffff - column : column)
}

/** One thing's triangles to merge: in its model's own units, with where it stands */
export interface MergeSource {
	id: number
	/** Its place: 16 floats */
	place: Float32Array
	part: number
	positions: Float32Array
	normals: Float32Array
	uvs?: Float32Array
	colours?: Float32Array
	/** What a swaying look's vertices carry (`sway.ts`) */
	sways?: Float32Array
	/** Where a look laid over with surfaces lies on them (`surfaces.ts`) */
	surfaces?: Float32Array
	indices: Uint32Array
}

export interface Merged {
	positions: Float32Array
	normals: Float32Array
	uvs?: Float32Array
	colours?: Float32Array
	/** The same in the world: how far each vertex goes, and the foot of its thing */
	sways?: Float32Array
	surfaces?: Float32Array
	indices: Uint32Array
	parts: GeometryParts
	/** Which thing each triangle is, for a pick: pairs of the first triangle of a run and the thing's id */
	ranges: Int32Array
}

/**
 * Many things' triangles as one geometry in the world's own place: every vertex where its thing stands, its normal
 * turned with it, the faces of a thing that stands mirrored wound the other way; the things in the order of their
 * parts of the map, so a part is a run of the indices with a box around it (`GeometryParts`)
 */
export function mergeSources(sources: MergeSource[]): Merged {
	const ordered = [...sources].sort((a, b) => a.part - b.part || a.id - b.id)
	let vertices = 0
	let indexCount = 0
	for (const each of ordered) {
		vertices += each.positions.length / 3
		indexCount += each.indices.length
	}
	const textured = ordered.some((each) => each.uvs)
	const coloured = ordered.some((each) => each.colours)
	const positions = new Float32Array(vertices * 3)
	const normals = new Float32Array(vertices * 3)
	const uvs = textured ? new Float32Array(vertices * 2) : undefined
	const colours = coloured ? new Float32Array(vertices * 3) : undefined
	const sways = ordered.some((each) => each.sways) ? new Float32Array(vertices * SWAY_FLOATS) : undefined
	const surfaces = ordered.some((each) => each.surfaces) ? new Float32Array(vertices * SURFACE_FLOATS) : undefined
	const indices = new Uint32Array(indexCount)
	const ranges = new Int32Array(ordered.length * 2)
	const starts: number[] = []
	const boxes: number[] = []
	let vertex = 0
	let index = 0
	let part = NaN
	ordered.forEach((each, nth) => {
		if (each.part !== part) {
			part = each.part
			starts.push(index)
			boxes.push(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity)
		}
		const box = boxes.length - 6
		const m = each.place
		// how its normals go: by the inverse of its matrix, transposed (the cofactors of its rows)
		const n0 = m[5] * m[10] - m[6] * m[9]
		const n1 = m[6] * m[8] - m[4] * m[10]
		const n2 = m[4] * m[9] - m[5] * m[8]
		const n3 = m[2] * m[9] - m[1] * m[10]
		const n4 = m[0] * m[10] - m[2] * m[8]
		const n5 = m[1] * m[8] - m[0] * m[9]
		const n6 = m[1] * m[6] - m[2] * m[5]
		const n7 = m[2] * m[4] - m[0] * m[6]
		const n8 = m[0] * m[5] - m[1] * m[4]
		const mirrored = m[0] * n0 + m[1] * n1 + m[2] * n2 < 0
		const count = each.positions.length / 3
		for (let i = 0; i < count; i++) {
			const x = each.positions[i * 3]
			const y = each.positions[i * 3 + 1]
			const z = each.positions[i * 3 + 2]
			const o = (vertex + i) * 3
			const wx = (positions[o] = x * m[0] + y * m[4] + z * m[8] + m[12])
			const wy = (positions[o + 1] = x * m[1] + y * m[5] + z * m[9] + m[13])
			const wz = (positions[o + 2] = x * m[2] + y * m[6] + z * m[10] + m[14])
			if (wx < boxes[box]) boxes[box] = wx
			if (wy < boxes[box + 1]) boxes[box + 1] = wy
			if (wz < boxes[box + 2]) boxes[box + 2] = wz
			if (wx > boxes[box + 3]) boxes[box + 3] = wx
			if (wy > boxes[box + 4]) boxes[box + 4] = wy
			if (wz > boxes[box + 5]) boxes[box + 5] = wz
			const a = each.normals[i * 3]
			const b = each.normals[i * 3 + 1]
			const c = each.normals[i * 3 + 2]
			const nx = a * n0 + b * n3 + c * n6
			const ny = a * n1 + b * n4 + c * n7
			const nz = a * n2 + b * n5 + c * n8
			const length = (Math.hypot(nx, ny, nz) || 1) * (mirrored ? -1 : 1)
			normals[o] = nx / length
			normals[o + 1] = ny / length
			normals[o + 2] = nz / length
		}
		if (sways && each.sways) {
			const tall = Math.hypot(m[4], m[5], m[6])
			let farthest = 0
			for (let i = 0; i < count; i++) {
				const o = (vertex + i) * SWAY_FLOATS
				const goes = (sways[o] = each.sways[i * SWAY_FLOATS] * tall)
				sways[o + 1] = m[12]
				sways[o + 2] = m[14]
				if (goes > farthest) farthest = goes
			}
			// (its part is seen as far as the wind may take it)
			for (let k = 0; k < 3; k++) {
				boxes[box + k] -= farthest * SWAY_REACH
				boxes[box + 3 + k] += farthest * SWAY_REACH
			}
		}
		if (uvs && each.uvs) uvs.set(each.uvs, vertex * 2)
		if (colours && each.colours) colours.set(each.colours, vertex * 3)
		if (surfaces && each.surfaces) surfaces.set(each.surfaces, vertex * SURFACE_FLOATS)
		ranges[nth * 2] = index / 3
		ranges[nth * 2 + 1] = each.id
		for (let t = 0; t + 2 < each.indices.length; t += 3) {
			indices[index + t] = vertex + each.indices[t]
			indices[index + t + 1] = vertex + each.indices[mirrored ? t + 2 : t + 1]
			indices[index + t + 2] = vertex + each.indices[mirrored ? t + 1 : t + 2]
		}
		vertex += count
		index += each.indices.length
	})
	return {
		positions,
		normals,
		uvs,
		colours,
		sways,
		surfaces,
		indices,
		parts: { starts: Uint32Array.from([...starts, index]), boxes: Float32Array.from(boxes) },
		ranges
	}
}

/** The thing a triangle of a merged geometry is, by its runs (`Merged.ranges`): the client's `doodadPicked` */
export function pickedOf(ranges: Int32Array, triangle: number): number | undefined {
	let low = 0
	let high = ranges.length / 2 - 1
	if (high < 0 || triangle < ranges[0]) return undefined
	while (low < high) {
		const middle = (low + high + 1) >> 1
		if (ranges[middle * 2] <= triangle) low = middle
		else high = middle - 1
	}
	return ranges[low * 2 + 1]
}
