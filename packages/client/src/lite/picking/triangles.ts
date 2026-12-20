/**
 * A ray against triangles kept on the CPU: what a pick by ray needs of a model once no renderer answers it. The
 * triangles are a model's own (its positions and indices, as its loader gave them), or a chunk of scenery merged into
 * one, which says by runs of its triangles which doodad each is (`ranges`).
 */

/** Triangles a ray is tried against: the points, three floats each, and three indices a triangle */
export interface PickMesh {
	positions: ArrayLike<number>
	indices: ArrayLike<number>
	/** The first index of the part of `indices` that is this mesh's, and how many: all of them when left out */
	first?: number
	count?: number
}

/**
 * How far along a ray it meets a triangle, from either side, or -1 where it does not (or behind its start): Möller and
 * Trumbore's test. The direction need not be of length 1: the distance is in lengths of it
 */
export function rayTriangle(
	ox: number,
	oy: number,
	oz: number,
	dx: number,
	dy: number,
	dz: number,
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
	cx: number,
	cy: number,
	cz: number
): number {
	const e1x = bx - ax
	const e1y = by - ay
	const e1z = bz - az
	const e2x = cx - ax
	const e2y = cy - ay
	const e2z = cz - az
	const px = dy * e2z - dz * e2y
	const py = dz * e2x - dx * e2z
	const pz = dx * e2y - dy * e2x
	const det = e1x * px + e1y * py + e1z * pz
	if (det === 0) return -1
	const inv = 1 / det
	const tx = ox - ax
	const ty = oy - ay
	const tz = oz - az
	const u = (tx * px + ty * py + tz * pz) * inv
	if (u < 0 || u > 1) return -1
	const qx = ty * e1z - tz * e1y
	const qy = tz * e1x - tx * e1z
	const qz = tx * e1y - ty * e1x
	const v = (dx * qx + dy * qy + dz * qz) * inv
	if (v < 0 || u + v > 1) return -1
	const along = (e2x * qx + e2y * qy + e2z * qz) * inv
	return along < 0 ? -1 : along
}

/** What `meshHit` found: which triangle of the mesh (its number among all of `indices`), or -1 */
export const meshHitAt = { triangle: -1 }

/**
 * How far along a ray it first meets a mesh, nearer than `far`, or -1; the triangle is left in `meshHitAt`. `take`
 * says no to a triangle (a doodad of a merged chunk that is hidden): the ray goes on through it
 */
export function meshHit(
	mesh: PickMesh,
	ox: number,
	oy: number,
	oz: number,
	dx: number,
	dy: number,
	dz: number,
	far = Infinity,
	take?: (triangle: number) => boolean
): number {
	const { positions, indices } = mesh
	const first = mesh.first ?? 0
	const end = first + (mesh.count ?? indices.length - first)
	let nearest = far
	let found = -1
	for (let i = first; i + 2 < end; i += 3) {
		const a = indices[i] * 3
		const b = indices[i + 1] * 3
		const c = indices[i + 2] * 3
		const along = rayTriangle(
			ox,
			oy,
			oz,
			dx,
			dy,
			dz,
			positions[a],
			positions[a + 1],
			positions[a + 2],
			positions[b],
			positions[b + 1],
			positions[b + 2],
			positions[c],
			positions[c + 1],
			positions[c + 2]
		)
		if (along < 0 || along >= nearest) continue
		const triangle = i / 3
		if (take && !take(triangle)) continue
		nearest = along
		found = triangle
	}
	meshHitAt.triangle = found
	return found < 0 ? -1 : nearest
}

/**
 * Of a chunk merged, which doodad a triangle is: `ranges` is pairs of the first triangle of a run and the doodad it
 * is, in the order of the triangles (`SceneryChunkMesh.ranges`). The last run that begins at the triangle or before it
 */
export function rangeOwner(ranges: ArrayLike<number>, triangle: number): number | undefined {
	if (!ranges.length || triangle < 0) return undefined
	let low = 0
	let high = ranges.length / 2 - 1
	while (low < high) {
		const middle = (low + high + 1) >> 1
		if (ranges[middle * 2] <= triangle) low = middle
		else high = middle - 1
	}
	return ranges[low * 2 + 1]
}
