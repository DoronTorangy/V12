/**
 * A model cut into pieces of itself on the renderer of our own (`shatter`, a collapse that crumbles or explodes: the
 * client's `Debris.shatter`): its triangles as it stands now, in the world (`posedTriangles`: each vertex skinned on
 * the processor by the pose the unit is drawn in, its row of the poses' texture or its bake's, then its unit's
 * matrix), cut into about so many pieces by the client's own `fracture` (each triangle to the nearest of seeds spread
 * over the model), each piece its triangles about its middle, both sides of every one so that a piece of a shell does
 * not show it is hollow from behind, lit by its faces (the client's `cut`). The pieces fly as the debris' do
 * (`debris.ts`), drawn with their model's pictures and colours (`LiteDebris.shards`).
 */
import { fracture } from '#client/client/fracture'
import type { SkinnedPiece } from './gltfSkin'

/** A piece of a model: its triangles about its middle, both sides, and how far it reaches from its middle each way */
export interface Shard {
	/** Where its middle is, in the world */
	middle: [number, number, number]
	positions: Float32Array
	normals: Float32Array
	uvs?: Float32Array
	indices: Uint32Array
	/** Half its box's size along each axis */
	half: [number, number, number]
}

/**
 * A skinned piece's triangles where they stand now, corner after corner (nine floats a triangle): each vertex moved by
 * its four joints' matrices of a row of poses (`row` from `at`: sixteen floats a joint, as `pointInto` reads it), then
 * by its model's matrix in the world. Its picture's place a corner, where it has one
 */
export function posedTriangles(piece: Pick<SkinnedPiece, 'positions' | 'uvs' | 'joints' | 'weights' | 'indices'>, row: Float32Array | undefined, at: number, model: Float32Array): { positions: Float32Array; uvs: Float32Array } {
	const { positions: source, joints, weights, indices } = piece
	const vertices = source.length / 3
	const placed = new Float32Array(vertices * 3)
	for (let v = 0; v < vertices; v++) {
		let x = source[v * 3]
		let y = source[v * 3 + 1]
		let z = source[v * 3 + 2]
		if (row) {
			let px = 0
			let py = 0
			let pz = 0
			let sum = 0
			for (let k = 0; k < 4; k++) {
				const w = weights[v * 4 + k]
				if (!(w > 0)) continue
				const m = at + joints[v * 4 + k] * 16
				px += w * (row[m] * x + row[m + 4] * y + row[m + 8] * z + row[m + 12])
				py += w * (row[m + 1] * x + row[m + 5] * y + row[m + 9] * z + row[m + 13])
				pz += w * (row[m + 2] * x + row[m + 6] * y + row[m + 10] * z + row[m + 14])
				sum += w
			}
			if (sum > 0) {
				x = px / sum
				y = py / sum
				z = pz / sum
			}
		}
		placed[v * 3] = x * model[0] + y * model[4] + z * model[8] + model[12]
		placed[v * 3 + 1] = x * model[1] + y * model[5] + z * model[9] + model[13]
		placed[v * 3 + 2] = x * model[2] + y * model[6] + z * model[10] + model[14]
	}
	const corners = indices.length
	const positions = new Float32Array(corners * 3)
	const uvs = new Float32Array(corners * 2)
	for (let i = 0; i < corners; i++) {
		const v = indices[i]
		positions[i * 3] = placed[v * 3]
		positions[i * 3 + 1] = placed[v * 3 + 1]
		positions[i * 3 + 2] = placed[v * 3 + 2]
		uvs[i * 2] = piece.uvs[v * 2] ?? 0
		uvs[i * 2 + 1] = piece.uvs[v * 2 + 1] ?? 0
	}
	return { positions, uvs }
}

/**
 * Triangles (their corners one after the other, nine floats a triangle) cut into about `count` pieces (`fracture`):
 * each its triangles about its middle, the front and then the back (the same corners the other way round), each
 * corner lit by its triangle's face (the client's `cut`, its normals Babylon's of the same triangles). Fewer pieces
 * for fewer triangles
 */
export function cutShards(triangles: { positions: Float32Array; uvs?: Float32Array }, count: number, random = Math.random): Shard[] {
	const { positions, uvs } = triangles
	const many = Math.floor(positions.length / 9)
	const middles = new Float32Array(many * 3)
	for (let t = 0; t < many; t++)
		for (let axis = 0; axis < 3; axis++) middles[t * 3 + axis] = (positions[t * 9 + axis] + positions[t * 9 + 3 + axis] + positions[t * 9 + 6 + axis]) / 3
	const pieceOf = fracture(middles, count, random)
	const byPiece = new Map<number, number[]>()
	for (let t = 0; t < many; t++) {
		let list = byPiece.get(pieceOf[t])
		if (!list) byPiece.set(pieceOf[t], (list = []))
		list.push(t)
	}
	return [...byPiece.values()].map((list) => {
		const corners = list.length * 3
		const middle: [number, number, number] = [0, 0, 0]
		for (const t of list) for (let axis = 0; axis < 3; axis++) middle[axis] += middles[t * 3 + axis] / list.length
		const local = new Float32Array(corners * 6)
		const normals = new Float32Array(corners * 6)
		const coords = uvs ? new Float32Array(corners * 4) : undefined
		const indices = new Uint32Array(corners * 2)
		const low = [Infinity, Infinity, Infinity]
		const high = [-Infinity, -Infinity, -Infinity]
		list.forEach((t, i) => {
			// its face: the cross of two of its sides, a unit long
			const p = t * 9
			const ax = positions[p + 3] - positions[p]
			const ay = positions[p + 4] - positions[p + 1]
			const az = positions[p + 5] - positions[p + 2]
			const bx = positions[p + 6] - positions[p]
			const by = positions[p + 7] - positions[p + 1]
			const bz = positions[p + 8] - positions[p + 2]
			let nx = ay * bz - az * by
			let ny = az * bx - ax * bz
			let nz = ax * by - ay * bx
			const length = Math.hypot(nx, ny, nz) || 1
			nx /= length
			ny /= length
			nz /= length
			for (let c = 0; c < 3; c++) {
				const from = p + c * 3
				const to = (i * 3 + c) * 3
				const back = corners * 3 + to
				for (let axis = 0; axis < 3; axis++) {
					const value = positions[from + axis] - middle[axis]
					local[to + axis] = local[back + axis] = value
					low[axis] = Math.min(low[axis], value)
					high[axis] = Math.max(high[axis], value)
				}
				normals[to] = nx
				normals[to + 1] = ny
				normals[to + 2] = nz
				normals[back] = -nx
				normals[back + 1] = -ny
				normals[back + 2] = -nz
				if (coords && uvs) {
					coords[(i * 3 + c) * 2] = coords[(corners + i * 3 + c) * 2] = uvs[(t * 3 + c) * 2]
					coords[(i * 3 + c) * 2 + 1] = coords[(corners + i * 3 + c) * 2 + 1] = uvs[(t * 3 + c) * 2 + 1]
				}
				indices[i * 3 + c] = i * 3 + c
				indices[corners + i * 3 + c] = corners + i * 3 + 2 - c
			}
		})
		const half: [number, number, number] = [0, 1, 2].map((axis) => Math.max(Math.abs(low[axis]), Math.abs(high[axis]), 0.02)) as [number, number, number]
		return { middle, positions: local, normals, ...(coords && { uvs: coords }), indices, half }
	})
}
