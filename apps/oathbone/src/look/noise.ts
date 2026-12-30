/** Numbers that look like chance and are the same every time: a script gives one map however often it runs */

/** A number 0..1 of a place and a seed */
export function hashOf(x: number, z: number, seed: number): number {
	let h = (Math.floor(x) * 374761393 + Math.floor(z) * 668265263 + seed * 982451653) | 0
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	h = Math.imul(h ^ (h >>> 16), 2246822519)
	return ((h ^ (h >>> 13)) >>> 0) / 4294967295
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** A soft noise 0..1, its hills about `size` cells across */
export function noise(seed: number, size: number): (x: number, z: number) => number {
	return (x, z) => {
		const [gx, gz] = [x / size, z / size]
		const [x0, z0] = [Math.floor(gx), Math.floor(gz)]
		const [tx, tz] = [smooth(gx - x0), smooth(gz - z0)]
		return lerp(lerp(hashOf(x0, z0, seed), hashOf(x0 + 1, z0, seed), tx), lerp(hashOf(x0, z0 + 1, seed), hashOf(x0 + 1, z0 + 1, seed), tx), tz)
	}
}

/** Noise on noise, each half as large and half as strong, 0..1: what ground, coasts and thickets are shaped by */
export function rough(seed: number, size: number, layers = 4): (x: number, z: number) => number {
	const each = Array.from({ length: layers }, (_, i) => noise(seed + i * 17, size / 2 ** i))
	const whole = 2 - 2 ** (1 - layers)
	return (x, z) => {
		let sum = 0
		// each layer turned a little against the last, so that no grid shows
		for (let i = 0; i < layers; i++) {
			const [cos, sin] = [Math.cos(i * 0.7), Math.sin(i * 0.7)]
			sum += each[i](x * cos - z * sin, x * sin + z * cos) / 2 ** i
		}
		return sum / whole
	}
}

/** Sharp crests with valleys between them, 0..1: mountains */
export function ridges(seed: number, size: number, layers = 5): (x: number, z: number) => number {
	const each = Array.from({ length: layers }, (_, i) => noise(seed + i * 31, size / 2 ** i))
	return (x, z) => {
		let [sum, strength, whole, keep] = [0, 1, 0, 1]
		for (let i = 0; i < layers; i++) {
			const [cos, sin] = [Math.cos(i * 1.1), Math.sin(i * 1.1)]
			const crest = (1 - Math.abs(each[i](x * cos - z * sin, x * sin + z * cos) * 2 - 1)) ** 2
			// a valley stays smooth, a crest gets crests of its own
			sum += crest * strength * keep
			whole += strength
			keep = Math.min(1, crest * 1.6)
			strength *= 0.5
		}
		return sum / whole
	}
}
