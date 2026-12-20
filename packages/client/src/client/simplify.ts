/**
 * Lighter levels of a model made in the page (lod-plan D5): a model's triangles simplified by meshoptimizer's simplifier
 * (the one `npm run lod` uses, in WebAssembly, loaded the first time it is wanted), part by part, into new indices of
 * the same vertices: a level made so costs an index buffer, nothing more. What the full model's vertices say the same
 * (where it is, its picture's place) is one vertex for the simplifier, so seams of normals alone do not hold it back
 */

/** A part of a mesh to simplify on its own: a range of its indices (one material's) */
export interface IndexRange {
	start: number
	count: number
}

/** What is made: the new indices, and each part's range in them, in the order given */
export interface Simplified {
	indices: Uint32Array
	parts: IndexRange[]
	triangles: number
}

type Simplifier = typeof import('meshoptimizer').MeshoptSimplifier

let simplifier: Promise<Simplifier> | undefined

/** meshoptimizer's simplifier, loaded once */
function load(): Promise<Simplifier> {
	return (simplifier ??= import('meshoptimizer').then(async ({ MeshoptSimplifier }) => {
		await MeshoptSimplifier.ready
		return MeshoptSimplifier
	}))
}

/**
 * A mesh's indices simplified to about `ratio` of its triangles, part by part: what goes to the same vertices of its
 * own. `uvs` keep a picture's seams where they are
 */
export async function simplifyIndices(
	positions: Float32Array,
	uvs: Float32Array | null | undefined,
	indices: Uint32Array,
	parts: readonly IndexRange[],
	ratio: number
): Promise<Simplified> {
	const meshopt = await load()
	const out: Uint32Array[] = []
	const ranges: IndexRange[] = []
	let at = 0
	for (const part of parts) {
		const own = indices.subarray(part.start, part.start + part.count)
		// its vertices, alike ones as one, in a compact list: the simplifier reads a seam from two at one place
		const canon = new Map<string, number>()
		const back: number[] = []
		const compactIndices = new Uint32Array(own.length)
		for (let k = 0; k < own.length; k++) {
			const vertex = own[k]
			const key = keyOf(positions, uvs, vertex)
			let compact = canon.get(key)
			if (compact === undefined) {
				compact = back.length
				canon.set(key, compact)
				back.push(vertex)
			}
			compactIndices[k] = compact
		}
		const compactPositions = new Float32Array(back.length * 3)
		back.forEach((vertex, j) => compactPositions.set(positions.subarray(vertex * 3, vertex * 3 + 3), j * 3))
		const target = Math.max(3, Math.floor((ratio * own.length) / 3) * 3)
		const [made] = meshopt.simplify(compactIndices, compactPositions, 3, target, 1, [])
		const mapped = new Uint32Array(made.length)
		for (let k = 0; k < made.length; k++) mapped[k] = back[made[k]]
		out.push(mapped)
		ranges.push({ start: at, count: mapped.length })
		at += mapped.length
	}
	const all = new Uint32Array(at)
	out.forEach((part, i) => all.set(part, ranges[i].start))
	return { indices: all, parts: ranges, triangles: at / 3 }
}

/** What makes two vertices one for the simplifier: where they are and where on the picture, to a ten-thousandth */
function keyOf(positions: Float32Array, uvs: Float32Array | null | undefined, vertex: number): string {
	const p = vertex * 3
	let key = `${Math.round(positions[p] * 1e4)},${Math.round(positions[p + 1] * 1e4)},${Math.round(positions[p + 2] * 1e4)}`
	if (uvs) key += `|${Math.round(uvs[vertex * 2] * 1e4)},${Math.round(uvs[vertex * 2 + 1] * 1e4)}`
	return key
}

/** A short hash of a model's vertices: what a level made of it is kept under, made again when it changes */
export function hashOf(positions: Float32Array): string {
	const words = new Uint32Array(positions.buffer, positions.byteOffset, positions.length)
	let hash = 2166136261
	for (let i = 0; i < words.length; i++) hash = Math.imul(hash ^ words[i], 16777619)
	return `${positions.length}-${(hash >>> 0).toString(36)}`
}
