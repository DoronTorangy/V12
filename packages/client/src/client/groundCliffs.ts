import type { Terrain } from '@v12-engine/engine'

/**
 * How much higher than the lowest corner of its cell a corner must stand to be the top of a cliff's wall, in world
 * units: a cliff rises a level's height (`GameMap.cliffHeight`, 3) within a cell, a ramp about half a unit a cell
 *
 * @beta
 */
export const CLIFF_RISE = 1

/**
 * Which cells of a terrain are the walls of cliffs, a byte a cell, row by row, into `out`: 0 for none, else which of
 * its corners stand on the top, a bit each (1 the corner at its lowest x and z, 2 at x + 1, 4 at z + 1, 8 at both).
 * A wall is in the cell below a cliff: its corners on the edge are lifted to the level above (`updateMapTerrain`).
 * A corner is on the top where a cell around it is of a higher level and it stands `CLIFF_RISE` over the lowest
 * corner, so that a ramp, a hill or a cell sunk between cliffs (all four corners lifted, flat) is no wall. Within
 * `area` only (and the ring of cells around it) when it is given: what a change to those cells can have changed
 *
 * @beta
 */
export function cliffCells(
	terrain: Terrain,
	out: Uint8Array<ArrayBuffer> = new Uint8Array(terrain.width * terrain.depth),
	area?: { x: number; z: number; width: number; depth: number }
): Uint8Array<ArrayBuffer> {
	const { width, depth, levels, heights, vertsX } = terrain
	const x0 = area ? Math.max(Math.floor(area.x) - 1, 0) : 0
	const z0 = area ? Math.max(Math.floor(area.z) - 1, 0) : 0
	const x1 = area ? Math.min(Math.ceil(area.x + area.width) + 1, width) : width
	const z1 = area ? Math.min(Math.ceil(area.z + area.depth) + 1, depth) : depth
	for (let cz = z0; cz < z1; cz++) {
		for (let cx = x0; cx < x1; cx++) {
			const level = levels[cz * width + cx]
			const at = cz * vertsX + cx
			const lowest = Math.min(heights[at], heights[at + 1], heights[at + vertsX], heights[at + vertsX + 1])
			let bits = 0
			for (let k = 0; k < 4; k++) {
				if (heights[at + (k & 1) + (k >> 1) * vertsX] - lowest < CLIFF_RISE) continue
				// the cells around the corner: is one of them higher?
				const vx = cx + (k & 1)
				const vz = cz + (k >> 1)
				let higher = false
				for (let nz = vz - 1; nz <= vz && !higher; nz++)
					for (let nx = vx - 1; nx <= vx; nx++) if (nx >= 0 && nz >= 0 && nx < width && nz < depth && levels[nz * width + nx] > level) higher = true
				if (higher) bits |= 1 << k
			}
			out[cz * width + cx] = bits
		}
	}
	return out
}

/**
 * How far up the wall of a cliff a point of its cell is, 0 at its foot and 1 on its top: the corners of `bits`
 * (`cliffCells`) on the top, the others at the foot, over the two triangles of the cell as the ground's mesh has them
 * (`Terrain.heightAt`). `x` and `z` are within the cell, 0..1. What the shader cuts the top's ground from the wall by
 *
 * @beta
 */
export function cliffUp(bits: number, x: number, z: number): number {
	const a = bits & 1
	const b = (bits >> 1) & 1
	const c = (bits >> 2) & 1
	const d = (bits >> 3) & 1
	if (x + z <= 1) return a + (b - a) * x + (c - a) * z
	return d + (c - d) * (1 - x) + (b - d) * (1 - z)
}

/**
 * Which way the top of a cliff is from its wall's cell, by the corners on the top (`cliffCells`): -1, 0 or 1 along x
 * and z, to the cell whose ground hangs over the wall's lip. None (0, 0) where the corners on the top are opposite
 *
 * @beta
 */
export function cliffTop(bits: number): { x: number; z: number } {
	let x = 0
	let z = 0
	for (let k = 0; k < 4; k++) {
		if (!(bits & (1 << k))) continue
		x += (k & 1) - 0.5
		z += (k >> 1) - 0.5
	}
	return { x: Math.sign(x) || 0, z: Math.sign(z) || 0 }
}
