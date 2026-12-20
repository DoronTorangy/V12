/**
 * Levels made in the page (lod-plan D5): a mesh's indices simplified part by part, to the same vertices, about the part
 * of the triangles asked; what is alike is one vertex for the simplifier, so seams of normals alone do not hold it back
 */
import { describe, expect, it } from 'vitest'
import { hashOf, simplifyIndices } from '#client/client/simplify'

/** A wavy grid of n by n quads, each corner its own vertex in each quad (as normals split it), with UVs */
function grid(n: number) {
	const positions: number[] = []
	const uvs: number[] = []
	const indices: number[] = []
	const at = (x: number, z: number) => [x / n, Math.sin(x * 0.5) * Math.cos(z * 0.4) * 0.3, z / n]
	for (let z = 0; z < n; z++)
		for (let x = 0; x < n; x++) {
			const base = positions.length / 3
			for (const [dx, dz] of [
				[0, 0],
				[1, 0],
				[0, 1],
				[1, 1]
			]) {
				positions.push(...at(x + dx, z + dz))
				uvs.push((x + dx) / n, (z + dz) / n)
			}
			indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
		}
	return { positions: new Float32Array(positions), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

describe('a level made in the page', () => {
	it('keeps about the part of the triangles asked, of the same vertices, part by part', async () => {
		const { positions, uvs, indices } = grid(30)
		const half = indices.length / 2
		const made = await simplifyIndices(
			positions,
			uvs,
			indices,
			[
				{ start: 0, count: half },
				{ start: half, count: half }
			],
			0.3
		)
		expect(made.triangles).toBeLessThanOrEqual((indices.length / 3) * 0.35)
		expect(made.parts).toHaveLength(2)
		expect(made.parts[1].start).toBe(made.parts[0].count)
		// every index one of the vertices there were
		expect(Math.max(...made.indices)).toBeLessThan(positions.length / 3)
		// each part's of its own vertices
		const firstHalf = new Set(indices.subarray(0, half))
		expect([...made.indices.subarray(0, made.parts[0].count)].every((vertex) => firstHalf.has(vertex))).toBe(true)
	})

	it('is kept under a hash of its vertices: another model, another key', () => {
		const a = grid(4).positions
		const b = grid(5).positions
		expect(hashOf(a)).toBe(hashOf(grid(4).positions))
		expect(hashOf(a)).not.toBe(hashOf(b))
	})
})
