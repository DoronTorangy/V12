/**
 * The mesh the water is drawn on: rings of squares round the eye, each ring's twice as large as those of the one inside it,
 * so that a wave has its shape near by and the sea still reaches the horizon. What is seen through is drawn from the far
 * to the near: so are its squares, and a crest hides the trough behind it
 */
import type { Geometry, Renderer } from '@v12-engine/render'

/** How fine it is: squares from its middle to a ring's edge, how large the innermost are in cells, how many rings */
export interface SheetSize {
	half: number
	spacing: number
	rings: number
}
export const FINE: SheetSize = { half: 64, spacing: 0.25, rings: 8 }
export const COARSE: SheetSize = { half: 32, spacing: 0.5, rings: 8 }

/** Its points (x and z in squares of its ring, the ring as y) and its triangles, the furthest first */
export function sheetShape({ half, rings }: SheetSize): { positions: Float32Array; indices: Uint32Array } {
	const side = half * 2 + 1
	const positions = new Float32Array(side * side * rings * 3)
	const squares: [x: number, z: number][] = []
	for (let z = -half; z < half; z++) for (let x = -half; x < half; x++) squares.push([x, z])
	const away = ([x, z]: [number, number]) => Math.hypot(x + 0.5, z + 0.5)
	squares.sort((a, b) => away(b) - away(a))
	// (the ring inside is drawn there: all but the squares it may leave open as it moves)
	const hole = half / 2 - 2
	const indices: number[] = []
	for (let ring = rings - 1; ring >= 0; ring--) {
		const first = ring * side * side
		for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) positions.set([x - half, ring, z - half], (first + z * side + x) * 3)
		for (const [x, z] of squares) {
			if (ring && Math.min(x, z) >= -hole && Math.max(x, z) < hole) continue
			const a = first + (z + half) * side + x + half
			indices.push(a, a + 1, a + side, a + 1, a + side + 1, a + side)
		}
	}
	return { positions, indices: new Uint32Array(indices) }
}

export function seaSheet(renderer: Renderer, size: SheetSize): Geometry {
	const geometry = renderer.geometry(sheetShape(size))
	// (it goes with the eye: never out of the view)
	geometry.bounds([0, 0, 0], 1e9)
	return geometry
}
