/**
 * The sums of the debug views that draw a picture over the view (`debugDraws.ts`), with nothing of a renderer's:
 * where the pick ids' view asks, the colour of what a click takes, the fog's bytes as a picture. The debug views of
 * Babylon's client and of the renderer of our own (`lite/client/debugViews.ts`) draw with them alike
 */

/**
 * Where a pass of the pick ids' view picks, in a view of this size: the corner of each square
 *
 * @internal
 */
export function pickCells(width: number, height: number, cell: number): { x: number; y: number }[] {
	const cells: { x: number; y: number }[] = []
	for (let y = 0; y < height; y += cell) for (let x = 0; x < width; x += cell) cells.push({ x, y })
	return cells
}

/**
 * The colour of what a click takes (a key `DebugViewHost.pick` gives): the same thing always the same, things with keys
 * close together far apart on the wheel; the ground none
 *
 * @internal
 */
export function pickColor(key: string | number | undefined): string | undefined {
	if (key === undefined) return undefined
	let hash = 2166136261
	for (const char of String(key)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
	const hue = ((hash >>> 0) * 0.618033988749895) % 1
	return `hsl(${Math.floor(hue * 360)} 85% ${45 + ((hash >>> 8) % 3) * 10}%)`
}

/**
 * The bytes of the fog's texture (row by row from z 0) as a picture's, the north up: grey by how bright it draws, opaque
 *
 * @internal
 */
export function fogPicture(pixels: Uint8Array, width: number, depth: number, out: Uint8ClampedArray): void {
	for (let z = 0; z < depth; z++) {
		const row = (depth - 1 - z) * width
		for (let x = 0; x < width; x++) {
			const at = (z * width + x) * 4
			const value = pixels[row + x]
			out[at] = out[at + 1] = out[at + 2] = value
			out[at + 3] = 255
		}
	}
}
