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
 * from the top, 0 where a cell keeps its own colours. `pixels`: RGBA bytes, the top row first
 */
export function teamCells(pixels: ArrayLike<number>, width: number, height: number, cells: readonly (readonly [number, number])[], tint?: Rgb): Float32Array {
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
		out[cy * TEAM_GRID[0] + cx] = sum / (cw * ch) || 1
	}
	return out
}

/**
 * A texel as the shader paints it, 0 to 1 each: times the tint, and in a cell that takes the owner's colour that
 * colour as light as the texel is against its cell's mean. `u`, `v`: where on the picture, from its top left
 */
export function teamPainted(texel: Rgb, u: number, v: number, cells: Float32Array, team: Rgb, tint: Rgb = [1, 1, 1]): [number, number, number] {
	const cx = Math.min(Math.floor((u - Math.floor(u)) * TEAM_GRID[0]), TEAM_GRID[0] - 1)
	const cy = Math.min(Math.floor((v - Math.floor(v)) * TEAM_GRID[1]), TEAM_GRID[1] - 1)
	const r = texel[0] * tint[0]
	const g = texel[1] * tint[1]
	const b = texel[2] * tint[2]
	const mean = cells[cy * TEAM_GRID[0] + cx]
	if (!(mean > 0)) return [r, g, b]
	const light = lightness(r, g, b) / mean
	return [Math.min(1, team[0] * light), Math.min(1, team[1] * light), Math.min(1, team[2] * light)]
}
