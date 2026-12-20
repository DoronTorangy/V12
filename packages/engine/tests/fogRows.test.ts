import { describe, expect, it } from 'vitest'
import { FogOfWar, Rng } from '@v12-engine/engine'

/** What lighting a circle was before it was done in rows of bits: every cell of its square looked at */
function reference(width: number, depth: number, levels: Uint8Array, x: number, z: number, radius: number, level: number): Uint8Array {
	const lit = new Uint8Array(width * depth)
	const minX = Math.max(Math.floor(x - radius), 0)
	const maxX = Math.min(Math.ceil(x + radius), width - 1)
	const minZ = Math.max(Math.floor(z - radius), 0)
	const maxZ = Math.min(Math.ceil(z + radius), depth - 1)
	for (let cz = minZ; cz <= maxZ; cz++) {
		const dz = cz + 0.5 - z
		for (let cx = minX; cx <= maxX; cx++) {
			const dx = cx + 0.5 - x
			if (dx * dx + dz * dz > radius * radius) continue
			if (levels[cz * width + cx] > level) continue
			lit[cz * width + cx] = 1
		}
	}
	return lit
}

describe('the fog lit in rows of bits', () => {
	// a size that is not a multiple of 32, with cliffs: levels in blocks, 0 to 3
	const width = 77
	const depth = 53
	const levels = new Uint8Array(width * depth)
	for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) levels[z * width + x] = (Math.floor(x / 9) + Math.floor(z / 7) * 2) % 4

	const viewers = () => {
		const rng = new Rng(5)
		return Array.from({ length: 400 }, () => ({
			x: rng.next() * (width + 8) - 4,
			z: rng.next() * (depth + 8) - 4,
			radius: rng.next() * 14,
			// on the ground and up the cliffs, and a flyer
			level: [0, 1, 2, 3, Infinity][Math.floor(rng.next() * 5)]
		}))
	}

	it('lights the same cells as every cell of the square looked at, on ground with cliffs', () => {
		const fog = new FogOfWar(width, depth, [1], levels)
		for (const { x, z, radius, level } of viewers()) {
			fog.beginUpdate()
			fog.reveal(1, x, z, radius, level)
			fog.endUpdate()
			const { visible, explored } = fog.cells(1)!
			const expected = reference(width, depth, levels, x, z, radius, level)
			expect([...visible]).toEqual([...expected])
			// ground seen once stays explored: what was lit by now, and nothing else
			for (let i = 0; i < expected.length; i++) if (expected[i]) expect(explored[i]).toBe(1)
		}
	})

	it('lights many viewers in one update, a team each, and clears what is not lit again next time', () => {
		const fog = new FogOfWar(width, depth, [1, 2], levels)
		const all = viewers()
		fog.beginUpdate()
		const want = [new Uint8Array(width * depth), new Uint8Array(width * depth)]
		all.forEach(({ x, z, radius, level }, n) => {
			fog.reveal(n % 2 ? 2 : 1, x, z, radius, level)
			const lit = reference(width, depth, levels, x, z, radius, level)
			for (let i = 0; i < lit.length; i++) want[n % 2][i] |= lit[i]
		})
		fog.endUpdate()
		expect([...fog.cells(1)!.visible]).toEqual([...want[0]])
		expect([...fog.cells(2)!.visible]).toEqual([...want[1]])
		const seen = fog.cells(1)!.explored.slice()
		fog.beginUpdate()
		fog.reveal(1, 3, 3, 2)
		fog.endUpdate()
		expect(fog.cells(1)!.visible.reduce((sum, cell) => sum + cell, 0)).toBeLessThan(30)
		// what was seen stays explored
		for (let i = 0; i < seen.length; i++) if (seen[i]) expect(fog.cells(1)!.explored[i]).toBe(1)
	})

	it('still lights at once when it is not in an update, and leaves the grids as they were until one ends', () => {
		const fog = new FogOfWar(width, depth, [1], levels)
		fog.reveal(1, 20, 20, 5)
		expect(fog.isVisible(1, 20, 20)).toBe(true)
		fog.beginUpdate()
		fog.reveal(1, 60, 40, 4)
		expect(fog.isVisible(1, 20, 20)).toBe(true)
		fog.endUpdate()
		expect(fog.isVisible(1, 20, 20)).toBe(false)
		expect(fog.isExplored(1, 20, 20)).toBe(true)
		expect(fog.isVisible(1, 60, 40)).toBe(true)
	})

	it('takes a change of the ground’s levels once it is told of it', () => {
		const flat = new Uint8Array(width * depth)
		const fog = new FogOfWar(width, depth, [1], flat)
		fog.beginUpdate()
		fog.reveal(1, 30, 20, 6, 0)
		fog.endUpdate()
		expect(fog.isVisible(1, 33, 20)).toBe(true)
		flat[20 * width + 33] = 2
		fog.levelsChanged()
		fog.beginUpdate()
		fog.reveal(1, 30, 20, 6, 0)
		fog.endUpdate()
		expect(fog.isVisible(1, 33, 20)).toBe(false)
		expect(fog.isVisible(1, 32, 20)).toBe(true)
	})
})
