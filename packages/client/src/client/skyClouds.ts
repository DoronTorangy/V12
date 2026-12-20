/*
 * The picture of a sky's clouds (`skyClouds`), alone: nothing of Babylon, so that the ground's worker makes
 * it too (`GroundWorks.clouds`), the page going on (63 ms a picture on the Well, as its world was made)
 */
import { smoothstep } from './groundTextures'
import { layered } from './groundTextures'

/** How big a cloud is on the layer they float on, its height 1: the noise of the clouds a cell this wide */
const CLOUD_CELL = 1.2

/**
 * The clouds of a sky, as a picture of them alone: around in its width, from straight up at its top to straight down at
 * its bottom; red how light each is, alpha how much cloud. They float on a flat layer high up: each pixel shows the layer
 * where the way it looks along meets it, so clouds overhead are large and the far ones shrink and crowd towards the
 * horizon, where they thin out into haze. As many as `cover` says. Its colours are the dome's to give (`SkyDomePlugin`)
 */
export function skyClouds(cover: number, width = 1024, height = 512): Uint8Array {
	const big = layered(17, [16, 32, 64])
	const fine = layered(29, [128, 256])
	const scale = 1 / (16 * CLOUD_CELL)
	const edge = 0.66 - Math.min(Math.max(cover, 0), 1) * 0.4
	const pixels = new Uint8Array(width * height * 4)
	for (let y = 0; y < height; y++) {
		// 0 straight up, 0.5 the horizon, 1 straight down
		const v = y / (height - 1)
		const up = 1 - Math.min(v / 0.5, 1)
		// how high it looks, and how far off on the layer of clouds that is: none below the horizon, haze just above it
		const rise = up * (Math.PI / 2)
		const band = smoothstep(0.012, 0.09, rise)
		if (band <= 0) continue
		const far = 1 / Math.tan(Math.max(rise, 0.01))
		for (let x = 0; x < width; x++) {
			const around = (x / width) * Math.PI * 2
			const lx = Math.cos(around) * far * scale
			const lz = Math.sin(around) * far * scale
			const shape = big(lx, lz) * 0.75 + fine(lx, lz) * 0.25
			const i = (y * width + x) * 4
			pixels[i] = Math.round((0.8 + fine(lx + 0.37, lz + 0.11) * 0.2) * 255)
			pixels[i + 3] = Math.round(smoothstep(edge - 0.05, edge + 0.12, shape) * band * 255)
		}
	}
	return pixels
}
