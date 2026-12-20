import type { FxCurve, FxColor, FxParams, Gradient, Param, Range } from './types'

/** A field as it is now: read from the knobs when it is a function of them */
export function read<T>(value: Param<T> | undefined, params: FxParams): T | undefined {
	return typeof value === 'function' ? (value as (params: FxParams) => T)(params) : value
}

/**
 * The knobs of an effect over its own: knobs of the effects it is made of merged too (`smoke: { darkness }`)
 *
 * @beta
 */
export function mergeParams(under: FxParams | undefined, over: FxParams | undefined): FxParams {
	if (!over) return { ...under }
	const merged: Record<string, unknown> = { ...under }
	for (const [key, value] of Object.entries(over)) {
		const before = merged[key]
		merged[key] = isPlain(before) && isPlain(value) ? mergeParams(before as FxParams, value as FxParams) : value
	}
	return merged
}

const isPlain = (value: unknown): boolean => !!value && typeof value === 'object' && !Array.isArray(value)

/** A colour as four numbers, 0 to 1: CSS hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) or numbers */
export function rgba(color: FxColor): [number, number, number, number] {
	if (typeof color !== 'string') return [color[0], color[1], color[2], color[3] ?? 1]
	let hex = color.trim().replace(/^#/, '')
	if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('')
	const value = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16) / 255
	if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return [1, 1, 1, 1]
	return [value(0), value(2), value(4), hex.length === 8 ? value(6) : 1]
}

/** Whether a value is one colour, not a pair or keys of them */
export const isColor = (value: unknown): value is FxColor =>
	typeof value === 'string' || (Array.isArray(value) && value.length >= 3 && value.length <= 4 && value.every((n) => typeof n === 'number'))

/** The least and the most of a range */
export function range(value: Range | undefined, fallback: number): [number, number] {
	if (value === undefined) return [fallback, fallback]
	return typeof value === 'number' ? [value, value] : [value[0], value[1]]
}

/** A key of a curve: when (0 to 1), and the least and most */
export type Key = [t: number, min: number, max: number]

/** A curve as keys, in order of when */
export function keys(curve: FxCurve): Key[] {
	if (typeof curve === 'number') return [[0, curve, curve]]
	if (curve.length === 2 && typeof curve[0] === 'number' && typeof curve[1] === 'number') {
		const [from, to] = curve as readonly [number, number]
		return [
			[0, from, from],
			[1, to, to]
		]
	}
	return (curve as readonly (readonly [number, number, number?])[])
		.map(([t, value, max]): Key => [clamp01(t), value, max ?? value])
		.sort((a, b) => a[0] - b[0])
}

/** A curve's value at a time of life, its least: for what has one number */
export function at(curve: Key[], t: number): number {
	if (curve.length === 0) return 0
	if (t <= curve[0][0]) return curve[0][1]
	for (let i = 1; i < curve.length; i++) {
		const [t1, v1] = curve[i]
		if (t <= t1) {
			const [t0, v0] = curve[i - 1]
			return v0 + ((v1 - v0) * (t - t0)) / Math.max(t1 - t0, 1e-6)
		}
	}
	return curve[curve.length - 1][1]
}

/** A key of a gradient: when, its colour, and another for a random between the two */
export type ColorKey = [t: number, color: [number, number, number, number], other?: [number, number, number, number]]

/** A gradient as keys, in order of when */
export function colorKeys(gradient: Gradient): ColorKey[] {
	if (isColor(gradient)) return [[0, rgba(gradient)]]
	const list = gradient as readonly unknown[]
	// keys say when first: `[[0, '#fff'], [1, '#000']]`
	const keyed = list.every((key) => Array.isArray(key) && (key.length === 2 || key.length === 3) && typeof key[0] === 'number' && isColor(key[1]))
	if (keyed)
		return (list as readonly (readonly [number, FxColor, FxColor?])[])
			.map(([t, color, other]): ColorKey => (other === undefined ? [clamp01(t), rgba(color)] : [clamp01(t), rgba(color), rgba(other)]))
			.sort((a, b) => a[0] - b[0])
	const [from, to] = list as readonly [FxColor, FxColor]
	return [
		[0, rgba(from)],
		[1, rgba(to)]
	]
}

/** A gradient's colour at a time of life */
export function colorAt(gradient: ColorKey[], t: number): [number, number, number, number] {
	if (gradient.length === 0) return [1, 1, 1, 1]
	if (t <= gradient[0][0]) return gradient[0][1]
	for (let i = 1; i < gradient.length; i++) {
		const [t1, c1] = gradient[i]
		if (t <= t1) {
			const [t0, c0] = gradient[i - 1]
			const f = (t - t0) / Math.max(t1 - t0, 1e-6)
			return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f, c0[3] + (c1[3] - c0[3]) * f]
		}
	}
	return gradient[gradient.length - 1][1]
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** A random from 0 to 1 that goes the same way for the same seed (mulberry32) */
export function seeded(seed: number): () => number {
	let state = seed >>> 0
	return () => {
		state = (state + 0x6d2b79f5) >>> 0
		let t = state
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}
