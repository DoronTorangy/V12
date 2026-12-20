import sharp from 'sharp'

/**
 * Whether a picture of a canvas has something drawn on it: colours of more than a few kinds, and not all near black.
 * A canvas whose WebGL failed is one colour; one that draws nothing yet is the clear colour
 */
export async function drawn(png: Buffer): Promise<boolean> {
	const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
	const colours = new Set<number>()
	let bright = 0
	for (let i = 0; i < data.length; i += info.channels * 7) {
		const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
		colours.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3))
		if (r + g + b > 60) bright++
	}
	return colours.size > 50 && bright > (data.length / info.channels / 7) * 0.2
}
