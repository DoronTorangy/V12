/*
 * Heights to and from the pixels of a picture (design review E8a: `map.ts` in parts)
 */
import { clamp } from '../math'
import type { GameMap } from './types'

/**
 * Heights from the pixels of a picture (RGBA, as a canvas gives them): dark is `low`, light is `high`, the picture
 * stretched over the corners of the map's ground. A heightmap made elsewhere, read into a map
 *
 * @beta
 */
export function heightsFromPixels(
	pixels: ArrayLike<number>,
	imageWidth: number,
	imageHeight: number,
	map: Pick<GameMap, 'width' | 'depth'>,
	low: number,
	high: number
): Float32Array {
	const row = map.width + 1
	const ground = new Float32Array(row * (map.depth + 1))
	const at = (x: number, y: number) => {
		const i = (clamp(y, 0, imageHeight - 1) * imageWidth + clamp(x, 0, imageWidth - 1)) * 4
		// the brightness of it, as the eye sees it
		return (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 255
	}
	for (let iz = 0; iz <= map.depth; iz++) {
		for (let ix = 0; ix <= map.width; ix++) {
			// between the four pixels around where this corner falls
			const fx = (ix / map.width) * (imageWidth - 1)
			const fy = (iz / map.depth) * (imageHeight - 1)
			const x = Math.floor(fx)
			const y = Math.floor(fy)
			const tx = fx - x
			const ty = fy - y
			const top = at(x, y) * (1 - tx) + at(x + 1, y) * tx
			const bottom = at(x, y + 1) * (1 - tx) + at(x + 1, y + 1) * tx
			ground[iz * row + ix] = low + (top * (1 - ty) + bottom * ty) * (high - low)
		}
	}
	return ground
}

/**
 * The heights of a terrain as the pixels of a picture (RGBA), a pixel a corner: the lowest black, the highest white
 *
 * @beta
 */
export function heightsToPixels(heights: Float32Array, width: number, depth: number): { pixels: Uint8ClampedArray; low: number; high: number } {
	let low = Infinity
	let high = -Infinity
	for (const h of heights) {
		low = Math.min(low, h)
		high = Math.max(high, h)
	}
	const span = high - low || 1
	const pixels = new Uint8ClampedArray((width + 1) * (depth + 1) * 4)
	for (let i = 0; i < heights.length; i++) {
		const value = Math.round(((heights[i] - low) / span) * 255)
		pixels.set([value, value, value, 255], i * 4)
	}
	return { pixels, low, high }
}
