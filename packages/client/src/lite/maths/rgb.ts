/**
 * Colours as the client and the renderer already have them: three numbers, red, green and blue, each from 0 to 1 (the
 * client's `Rgb`, a renderer's `colour`). Tuples rather than a class: a colour is handed to the renderer, to a
 * uniform block and to a look's file as it is. What Babylon's `Color3` did for the client as general maths, with its
 * numbers: mixing, the hex of a stylesheet, linear and gamma space, hue, saturation and value.
 *
 * `…ToRef` writes into `out` and makes nothing.
 */

/** Red, green and blue, each from 0 to 1 */
export type Rgb = [number, number, number]
/** A colour and how much of it shows */
export type Rgba = [number, number, number, number]
/** A colour read: a tuple, or three floats anywhere */
export type RgbLike = ArrayLike<number>

/** A new black: what `Color3.Black()` was */
export const black = (): Rgb => [0, 0, 0]
/** A new white */
export const white = (): Rgb => [1, 1, 1]

export const fromArray = (array: ArrayLike<number>, offset = 0): Rgb => [array[offset], array[offset + 1], array[offset + 2]]

export function fromArrayToRef(array: ArrayLike<number>, offset: number, out: Rgb): Rgb {
	out[0] = array[offset]
	out[1] = array[offset + 1]
	out[2] = array[offset + 2]
	return out
}

/** A colour into three floats of an array at `offset` */
export function toArray(colour: RgbLike, array: Float32Array | number[], offset = 0): void {
	array[offset] = colour[0]
	array[offset + 1] = colour[1]
	array[offset + 2] = colour[2]
}

export function copyToRef(colour: RgbLike, out: Rgb): Rgb {
	out[0] = colour[0]
	out[1] = colour[1]
	out[2] = colour[2]
	return out
}

export function setAll(out: Rgb, value: number): Rgb {
	out[0] = out[1] = out[2] = value
	return out
}

export const equals = (a: RgbLike, b: RgbLike): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]

export function lerpToRef(from: RgbLike, to: RgbLike, amount: number, out: Rgb): Rgb {
	out[0] = from[0] + (to[0] - from[0]) * amount
	out[1] = from[1] + (to[1] - from[1]) * amount
	out[2] = from[2] + (to[2] - from[2]) * amount
	return out
}

/** Part of the way from one colour to another, in a new one */
export const mix = (from: RgbLike, to: RgbLike, amount: number): Rgb => lerpToRef(from, to, amount, [0, 0, 0])

export function scaleToRef(colour: RgbLike, by: number, out: Rgb): Rgb {
	out[0] = colour[0] * by
	out[1] = colour[1] * by
	out[2] = colour[2] * by
	return out
}

/** Each of red, green and blue times the other's */
export function multiplyToRef(a: RgbLike, b: RgbLike, out: Rgb): Rgb {
	out[0] = a[0] * b[0]
	out[1] = a[1] * b[1]
	out[2] = a[2] * b[2]
	return out
}

export function addToRef(a: RgbLike, b: RgbLike, out: Rgb): Rgb {
	out[0] = a[0] + b[0]
	out[1] = a[1] + b[1]
	out[2] = a[2] + b[2]
	return out
}

/** A colour with how much of it shows: what `new Color4(r, g, b, a)` was */
export const withAlpha = (colour: RgbLike, alpha = 1): Rgba => [colour[0], colour[1], colour[2], alpha]

/** `#RRGGBB` into a colour: black for anything else, as `Color3.FromHexString` gives */
export function fromHexToRef(hex: string, out: Rgb): Rgb {
	if (hex.charAt(0) !== '#' || hex.length !== 7) return setAll(out, 0)
	out[0] = parseInt(hex.substring(1, 3), 16) / 255
	out[1] = parseInt(hex.substring(3, 5), 16) / 255
	out[2] = parseInt(hex.substring(5, 7), 16) / 255
	return out
}

export const fromHex = (hex: string): Rgb => fromHexToRef(hex, [0, 0, 0])

const hexOf = (value: number): string => {
	const text = Math.round(value * 255)
		.toString(16)
		.toUpperCase()
	return text.length < 2 ? `0${text}` : text
}

/** A colour as `#RRGGBB`, in capitals as `Color3.toHexString` writes it */
export const toHex = (colour: RgbLike): string => `#${hexOf(colour[0])}${hexOf(colour[1])}${hexOf(colour[2])}`

/** What a power of 2.2 stands in for: Babylon's `ToLinearSpace` and `ToGammaSpace` */
const TO_LINEAR = 2.2
const TO_GAMMA = 1 / 2.2

const linearExact = (c: number): number => (c <= 0.04045 ? 0.0773993808 * c : Math.pow(0.947867299 * (c + 0.055), 2.4))
const gammaExact = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 0.41666) - 0.055)

/**
 * A colour of a picture or a stylesheet (gamma space) as light adds up (linear space): by a power of 2.2 as Babylon
 * does by default, or with `exact` by sRGB's own curve
 */
export function toLinearToRef(colour: RgbLike, out: Rgb, exact = false): Rgb {
	for (let i = 0; i < 3; i++) out[i] = exact ? linearExact(colour[i]) : Math.pow(colour[i], TO_LINEAR)
	return out
}

export const toLinear = (colour: RgbLike, exact = false): Rgb => toLinearToRef(colour, [0, 0, 0], exact)

/** A colour as light adds up back to a picture's (gamma space) */
export function toGammaToRef(colour: RgbLike, out: Rgb, exact = false): Rgb {
	for (let i = 0; i < 3; i++) out[i] = exact ? gammaExact(colour[i]) : Math.pow(colour[i], TO_GAMMA)
	return out
}

export const toGamma = (colour: RgbLike, exact = false): Rgb => toGammaToRef(colour, [0, 0, 0], exact)

/** A colour from its hue (0 to 360), its saturation and its value (0 to 1) */
export function fromHsvToRef(hue: number, saturation: number, value: number, out: Rgb): Rgb {
	const chroma = value * saturation
	const h = hue / 60
	const x = chroma * (1 - Math.abs((h % 2) - 1))
	let r = 0
	let g = 0
	let b = 0
	if (h >= 0 && h <= 1) {
		r = chroma
		g = x
	} else if (h >= 1 && h <= 2) {
		r = x
		g = chroma
	} else if (h >= 2 && h <= 3) {
		g = chroma
		b = x
	} else if (h >= 3 && h <= 4) {
		g = x
		b = chroma
	} else if (h >= 4 && h <= 5) {
		r = x
		b = chroma
	} else if (h >= 5 && h <= 6) {
		r = chroma
		b = x
	}
	const m = value - chroma
	out[0] = r + m
	out[1] = g + m
	out[2] = b + m
	return out
}

/** A colour's hue (0 to 360), saturation and value (0 to 1), in that order. `out` may be the colour */
export function toHsvToRef(colour: RgbLike, out: Rgb): Rgb {
	const r = colour[0]
	const g = colour[1]
	const b = colour[2]
	const max = Math.max(r, g, b)
	const min = Math.min(r, g, b)
	const range = max - min
	let h = 0
	if (max !== min) {
		if (max === r) h = (g - b) / range + (g < b ? 6 : 0)
		else if (max === g) h = (b - r) / range + 2
		else h = (r - g) / range + 4
		h *= 60
	}
	out[0] = h
	out[1] = max !== 0 ? range / max : 0
	out[2] = max
	return out
}
