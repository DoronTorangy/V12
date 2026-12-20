import type { Rgb } from '@v12-engine/client'

/** How small a picture is drawn to be averaged: enough of it, at no cost */
const SAMPLE = 32

/**
 * The colour a picture is on average, 0..1 a channel: what a ground made of it is drawn with from far off (the
 * minimap) and where its picture is not there yet. What is see-through counts as much as it is not
 */
export async function averageColor(picture: Blob): Promise<Rgb> {
	const bitmap = await createImageBitmap(picture)
	const canvas = new OffscreenCanvas(SAMPLE, SAMPLE)
	const context = canvas.getContext('2d')!
	context.drawImage(bitmap, 0, 0, SAMPLE, SAMPLE)
	bitmap.close()
	const { data } = context.getImageData(0, 0, SAMPLE, SAMPLE)
	let r = 0
	let g = 0
	let b = 0
	let weight = 0
	for (let i = 0; i < data.length; i += 4) {
		const alpha = data[i + 3] / 255
		r += data[i] * alpha
		g += data[i + 1] * alpha
		b += data[i + 2] * alpha
		weight += alpha
	}
	if (!weight) return [0.5, 0.5, 0.5]
	const channel = (sum: number) => Math.round((sum / weight / 255) * 1000) / 1000
	return [channel(r), channel(g), channel(b)]
}
