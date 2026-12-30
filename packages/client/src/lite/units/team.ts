/**
 * The owner's colour in the cells of a model's picture (`ModelDef.team`): the client's `ModelLibrary.paint` worked
 * out for a shader instead of painted into a copy of the picture a colour.
 *
 * A picture is a grid of 8 by 4 cells, counted from its top left. The client's paint: every texel times the model's
 * tint (rounded to a byte), then, for each cell named, the cell's mean lightness (0.3 r + 0.59 g + 0.11 b) and each
 * of its texels the owner's colour times its own lightness over that mean, no more than white. Here the means are
 * worked out once for a model (`teamCells`: thirty-two floats, 0 for a cell that keeps its own colours) and kept in
 * its material's block; a copy carries its owner's colour; the shader does the rest a pixel (`teamPainted` is the
 * same sum on the CPU, for the tests). One batch for every owner, one bake, one picture.
 *
 * What differs from a picture painted: the shader works on the picture as the card filters it, so a pixel on the
 * line between a painted cell and a plain one is of one or the other, not of both mixed; and a small copy far off
 * reads the picture's smaller sizes, made of the unpainted texels (the lightness of a mean, not the mean of the lightness).
 */
import type { Rgb } from './looks'

/** The cells across and down a picture */
export const TEAM_GRID: readonly [number, number] = [8, 4]

/** How light a colour is, as the client's paint weighs it */
export const lightness = (r: number, g: number, b: number): number => r * 0.3 + g * 0.59 + b * 0.11

/**
 * The mean lightness of each cell that takes the owner's colour, 0 to 1, in the tint: thirty-two floats, row by row
 * from the top, 0 where a cell keeps its own colours. `pixels`: RGBA bytes, the top row first. `worn` (`ModelDef.teamWorn`):
 * how far to go from that mean to `WORN_FULL`, so that a cloth painted dull stays dull
 */
export function teamCells(
	pixels: ArrayLike<number>,
	width: number,
	height: number,
	cells: readonly (readonly [number, number])[],
	tint?: Rgb,
	worn = 0
): Float32Array {
	const out = new Float32Array(TEAM_GRID[0] * TEAM_GRID[1])
	const cw = width / TEAM_GRID[0]
	const ch = height / TEAM_GRID[1]
	for (const [cx, cy] of cells) {
		if (cx < 0 || cy < 0 || cx >= TEAM_GRID[0] || cy >= TEAM_GRID[1]) continue
		let sum = 0
		for (let y = cy * ch; y < (cy + 1) * ch; y++)
			for (let x = cx * cw; x < (cx + 1) * cw; x++) {
				const i = (y * width + x) * 4
				// (the tint as the client lays it: on the bytes, rounded)
				const r = tint ? Math.round(pixels[i] * tint[0]) : pixels[i]
				const g = tint ? Math.round(pixels[i + 1] * tint[1]) : pixels[i + 1]
				const b = tint ? Math.round(pixels[i + 2] * tint[2]) : pixels[i + 2]
				sum += lightness(r, g, b) / 255
			}
		// (a cell all black is painted as if it were all of its mean: the client's `|| 1`)
		out[cy * TEAM_GRID[0] + cx] = (sum / (cw * ch) || 1) * (1 - worn) + WORN_FULL * worn
	}
	return out
}

/** The cell of a picture a place on it is in, row by row from the top */
function cellAt(u: number, v: number): number {
	const cx = Math.min(Math.floor((u - Math.floor(u)) * TEAM_GRID[0]), TEAM_GRID[0] - 1)
	const cy = Math.min(Math.floor((v - Math.floor(v)) * TEAM_GRID[1]), TEAM_GRID[1] - 1)
	return cy * TEAM_GRID[0] + cx
}

/** How light a grey is that takes the owner's colour pure, where that is all worn (`ModelDef.teamWorn` 1): a darker one takes it as much darker */
export const WORN_FULL = 0.66
/** What a grey texel keeps of itself under the owner's colour where that is all worn (`ModelDef.teamWorn` 1), and between how colourful a texel (0 grey, 1 pure) goes from that to all of itself */
export const WORN_GREY = 0.34
export const WORN_COLOURFUL: readonly [number, number] = [0.3, 0.55]

/**
 * A texel as the shader paints it, 0 to 1 each: times the tint, and in a cell that takes the owner's colour that
 * colour as light as the texel is against its cell's mean. `u`, `v`: where on the picture, from its top left; `worn`:
 * how much shows through of what is under it (`ModelDef.teamWorn`)
 */
export function teamPainted(
	texel: Rgb,
	u: number,
	v: number,
	cells: Float32Array,
	team: Rgb,
	tint: Rgb = [1, 1, 1],
	worn = 0
): [number, number, number] {
	const r = texel[0] * tint[0]
	const g = texel[1] * tint[1]
	const b = texel[2] * tint[2]
	const mean = cells[cellAt(u, v)]
	if (!(mean > 0)) return [r, g, b]
	const light = lightness(r, g, b) / mean
	const [from, to] = WORN_COLOURFUL
	const t = Math.min(1, Math.max(0, (1 - Math.min(r, g, b) / Math.max(r, g, b, 0.001) - from) / (to - from)))
	const own = worn * (WORN_GREY + (1 - WORN_GREY) * t * t * (3 - 2 * t))
	const laid = (paint: number, under: number) => Math.min(1, paint * light) * (1 - own) + under * own
	return [laid(team[0], r), laid(team[1], g), laid(team[2], b)]
}

/** A model's triangles by whose colour they take: those that keep their own, and those of each cell of the owner's with its mean */
export interface TeamTriangles {
	triangles: { positions: Float32Array; uvs: Float32Array }
	/** The mean lightness of the cell they are painted from; none for what keeps its own colours */
	mean?: number
}

/**
 * Triangles (their corners one after the other: nine floats a triangle, six of its picture) parted by the cell of the
 * picture each has its middle in, for what is drawn by a plain material (`LiteDebris.shards`): such a cell's texel times
 * the owner's colour over the cell's mean is what the units' own shader paints
 */
export function byTeamCell(triangles: TeamTriangles['triangles'], cells: Float32Array | undefined): TeamTriangles[] {
	if (!cells?.some((mean) => mean > 0)) return [{ triangles }]
	const { positions, uvs } = triangles
	const parted = new Map<number, number[]>()
	for (let t = 0; t < positions.length / 9; t++) {
		const middle = (axis: number) => (uvs[t * 6 + axis] + uvs[t * 6 + 2 + axis] + uvs[t * 6 + 4 + axis]) / 3
		const cell = cellAt(middle(0), middle(1))
		const key = cells[cell] > 0 ? cell : -1
		const list = parted.get(key)
		if (list) list.push(t)
		else parted.set(key, [t])
	}
	return [...parted].map(([cell, list]) => {
		const own = { positions: new Float32Array(list.length * 9), uvs: new Float32Array(list.length * 6) }
		list.forEach((t, i) => {
			own.positions.set(positions.subarray(t * 9, t * 9 + 9), i * 9)
			own.uvs.set(uvs.subarray(t * 6, t * 6 + 6), i * 6)
		})
		return { triangles: own, ...(cell >= 0 && { mean: cells[cell] }) }
	})
}
