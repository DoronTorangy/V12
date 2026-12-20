import type { FxPart, FxColor, FxCurve, FxParams, Gradient } from '@v12-engine/client'

/*
 * The Effects panel's curves and gradients (AU2), with no page: a field that goes over a particle's life (`FxCurve`,
 * `Gradient`) read as keys the editors draw and drag, and written back as short as it says the same (one number, a
 * pair, or keys). Which fields of a part are curves and gradients
 */

/**
 * A key of a curve as the curve editor has it: when (0 born, 1 gone), its value, and a most for a random between
 *
 * @beta
 */
export interface CurveKey {
	/** When on the curve the key is, from 0 (the particle is born) to 1 (it is gone) */
	t: number
	/** The curve's value at the key */
	value: number
	/** The most the value may reach where it is a random between two; none for a fixed value */
	max?: number
}

/**
 * A stop of a gradient as the gradient editor has it: when, its colour (`#rrggbb`, `#rrggbbaa` with how opaque), and
 * another for a random between the two
 *
 * @beta
 */
export interface GradientStop {
	/** When on the gradient the stop is, from 0 (born) to 1 (gone) */
	t: number
	/** The stop's colour as CSS text: `#rrggbb`, or `#rrggbbaa` with its opacity */
	color: string
	/** A second colour at the stop, for a random between the two; none for a fixed colour */
	other?: string
}

/** The fields of a part that go over a life (`FxCurve`), by the kind of part */
const CURVES: Record<string, readonly string[]> = {
	particles: ['drag', 'size', 'alpha', 'rotation', 'velocity'],
	model: ['scale'],
	trail: ['strength']
}

/**
 * Whether a field of a part of a kind is a curve over a life
 *
 * @beta
 */
export const isCurveField = (kind: string, field: string): boolean => !!CURVES[kind]?.includes(field)

/**
 * Whether a field of a part of a kind is a colour over a life (`Gradient`)
 *
 * @beta
 */
export const isGradientField = (kind: string, field: string): boolean => kind === 'particles' && field === 'color'

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * Whether a value reads as a curve: a number, a pair of them, or keys
 *
 * @beta
 */
export function isCurve(value: unknown): value is FxCurve {
	if (isNumber(value)) return true
	if (!Array.isArray(value) || !value.length) return false
	if (value.length === 2 && value.every(isNumber)) return true
	return value.every((key) => Array.isArray(key) && (key.length === 2 || key.length === 3) && key.every(isNumber))
}

/**
 * A curve as keys, in order of when
 *
 * @beta
 */
export function curveKeys(curve: FxCurve): CurveKey[] {
	if (isNumber(curve)) return [{ t: 0, value: curve }]
	const list = curve as readonly unknown[]
	if (list.length === 2 && list.every(isNumber)) {
		const [from, to] = list as [number, number]
		return [
			{ t: 0, value: from },
			{ t: 1, value: to }
		]
	}
	return (list as readonly (readonly [number, number, number?])[])
		.map(([t, value, max]): CurveKey => (max === undefined || max === value ? { t: clamp01(t), value } : { t: clamp01(t), value, max }))
		.sort((a, b) => a.t - b.t)
}

/**
 * Keys as a curve, as short as says the same: one number, `[from, to]`, else the keys
 *
 * @beta
 */
export function curveOf(keys: readonly CurveKey[]): FxCurve {
	const sorted = [...keys].sort((a, b) => a.t - b.t)
	const plain = sorted.every((key) => key.max === undefined || key.max === key.value)
	if (plain && sorted.length === 1) return sorted[0].value
	if (plain && sorted.length === 2 && sorted[0].t === 0 && sorted[1].t === 1) return [sorted[0].value, sorted[1].value]
	return sorted.map((key) => (key.max === undefined || key.max === key.value ? [key.t, key.value] : [key.t, key.value, key.max]))
}

/**
 * The values the curve editor is drawn between: from 0 (or below, for one that goes under) to its most, with room over
 *
 * @beta
 */
export function curveRange(keys: readonly CurveKey[]): [low: number, high: number] {
	const values = keys.flatMap((key) => (key.max === undefined ? [key.value] : [key.value, key.max]))
	const low = Math.min(0, ...values)
	const most = Math.max(...values, low)
	const high = most - low < 1e-6 ? low + 1 : most + (most - low) * 0.25
	return [low, high]
}

/**
 * A curve's value at a time of life, its least, between the keys around it
 *
 * @beta
 */
export function curveAt(keys: readonly CurveKey[], t: number): number {
	if (!keys.length) return 0
	if (t <= keys[0].t) return keys[0].value
	for (let i = 1; i < keys.length; i++) {
		if (t <= keys[i].t) {
			const a = keys[i - 1]
			const b = keys[i]
			return a.value + ((b.value - a.value) * (t - a.t)) / Math.max(b.t - a.t, 1e-6)
		}
	}
	return keys[keys.length - 1].value
}

/** Where a new key or stop goes: in the middle of the widest gap, the ends counted */
function widestGap(times: readonly number[]): number {
	const sorted = [...times].sort((a, b) => a - b)
	if (!sorted.length) return 0
	if (sorted.length === 1) return sorted[0] < 0.5 ? 1 : 0
	let at = sorted[0] / 2
	let widest = sorted[0]
	for (let i = 1; i < sorted.length; i++) {
		const gap = sorted[i] - sorted[i - 1]
		if (gap > widest) [widest, at] = [gap, (sorted[i] + sorted[i - 1]) / 2]
	}
	if (1 - sorted[sorted.length - 1] > widest) at = (1 + sorted[sorted.length - 1]) / 2
	return Math.round(at * 1000) / 1000
}

/**
 * A key added in the widest gap, on the curve as it is there: the keys after, and where it is among them
 *
 * @beta
 */
export function addCurveKey(keys: readonly CurveKey[], t = widestGap(keys.map((key) => key.t))): { keys: CurveKey[]; index: number } {
	const key = { t, value: Math.round(curveAt(keys, t) * 1000) / 1000 }
	const next = [...keys, key].sort((a, b) => a.t - b.t)
	return { keys: next, index: next.indexOf(key) }
}

/** Two hex digits of 0 to 1 */
const byte = (n: number) =>
	Math.round(clamp01(n) * 255)
		.toString(16)
		.padStart(2, '0')

/**
 * A colour as hex: `#rrggbb`, or `#rrggbbaa` where it is not all opaque
 *
 * @beta
 */
export function hexOf(color: FxColor): string {
	if (typeof color !== 'string') {
		const [r, g, b, a = 1] = color
		return `#${byte(r)}${byte(g)}${byte(b)}${a < 1 ? byte(a) : ''}`
	}
	let hex = color.trim().replace(/^#/, '').toLowerCase()
	if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('')
	if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex)) return '#ffffff'
	return hex.length === 8 && hex.endsWith('ff') ? `#${hex.slice(0, 6)}` : `#${hex}`
}

/**
 * How opaque a hex colour is, 0 to 1
 *
 * @beta
 */
export const alphaOf = (hex: string): number => (hex.length === 9 ? Math.round((Number.parseInt(hex.slice(7), 16) / 255) * 100) / 100 : 1)

/**
 * A hex colour with another colour (`#rrggbb`) and its own opacity, or another opacity
 *
 * @beta
 */
export const withAlpha = (hex: string, alpha: number): string => `${hex.slice(0, 7)}${alpha < 1 ? byte(alpha) : ''}`

const isColorValue = (value: unknown): value is FxColor =>
	typeof value === 'string' || (Array.isArray(value) && value.length >= 3 && value.length <= 4 && value.every(isNumber))

/**
 * Whether a value reads as a gradient: a colour, a pair of them, or stops
 *
 * @beta
 */
export function isGradient(value: unknown): value is Gradient {
	if (isColorValue(value)) return true
	if (!Array.isArray(value) || !value.length) return false
	if (value.length === 2 && value.every(isColorValue)) return true
	return value.every(
		(key) =>
			Array.isArray(key) &&
			(key.length === 2 || key.length === 3) &&
			isNumber(key[0]) &&
			isColorValue(key[1]) &&
			(key[2] === undefined || isColorValue(key[2]))
	)
}

/**
 * A gradient as stops, in order of when, their colours as hex
 *
 * @beta
 */
export function gradientStops(gradient: Gradient): GradientStop[] {
	if (isColorValue(gradient)) return [{ t: 0, color: hexOf(gradient) }]
	const list = gradient as readonly unknown[]
	if (list.length === 2 && list.every(isColorValue))
		return [
			{ t: 0, color: hexOf(list[0] as FxColor) },
			{ t: 1, color: hexOf(list[1] as FxColor) }
		]
	return (list as readonly (readonly [number, FxColor, FxColor?])[])
		.map(([t, color, other]): GradientStop =>
			other === undefined ? { t: clamp01(t), color: hexOf(color) } : { t: clamp01(t), color: hexOf(color), other: hexOf(other) }
		)
		.sort((a, b) => a.t - b.t)
}

/**
 * Stops as a gradient, as short as says the same: one colour, `[from, to]`, else the stops
 *
 * @beta
 */
export function gradientOf(stops: readonly GradientStop[]): Gradient {
	const sorted = [...stops].sort((a, b) => a.t - b.t)
	const plain = sorted.every((stop) => stop.other === undefined)
	if (plain && sorted.length === 1) return sorted[0].color
	if (plain && sorted.length === 2 && sorted[0].t === 0 && sorted[1].t === 1) return [sorted[0].color, sorted[1].color]
	return sorted.map((stop) => (stop.other === undefined ? [stop.t, stop.color] : [stop.t, stop.color, stop.other]))
}

/** A hex colour as four numbers, 0 to 1 */
function channels(hex: string): [number, number, number, number] {
	const at = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255
	return [at(1), at(3), at(5), hex.length === 9 ? at(7) : 1]
}

/**
 * A gradient's colour at a time of life, as hex, between the stops around it
 *
 * @beta
 */
export function gradientAt(stops: readonly GradientStop[], t: number): string {
	if (!stops.length) return '#ffffff'
	if (t <= stops[0].t) return stops[0].color
	for (let i = 1; i < stops.length; i++) {
		if (t <= stops[i].t) {
			const a = channels(stops[i - 1].color)
			const b = channels(stops[i].color)
			const f = (t - stops[i - 1].t) / Math.max(stops[i].t - stops[i - 1].t, 1e-6)
			return hexOf(a.map((n, j) => n + (b[j] - n) * f) as [number, number, number, number])
		}
	}
	return stops[stops.length - 1].color
}

/**
 * A stop added in the widest gap, of the colour the gradient is there: the stops after, and where it is among them
 *
 * @beta
 */
export function addGradientStop(
	stops: readonly GradientStop[],
	t = widestGap(stops.map((stop) => stop.t))
): { stops: GradientStop[]; index: number } {
	const stop = { t, color: gradientAt(stops, t) }
	const next = [...stops, stop].sort((a, b) => a.t - b.t)
	return { stops: next, index: next.indexOf(stop) }
}

/**
 * A gradient as CSS, left to right: what the gradient editor's bar is painted with
 *
 * @beta
 */
export function gradientCss(stops: readonly GradientStop[]): string {
	if (stops.length === 1) return stops[0].color
	return `linear-gradient(to right, ${stops.map((stop) => `${stop.color} ${Math.round(stop.t * 1000) / 10}%`).join(', ')})`
}

/**
 * What of an emitter goes over its part's time (`ParticleOver`)
 *
 * @beta
 */
export type OverChannel = 'rate' | 'size' | 'color' | 'speed' | 'shape'

/**
 * What goes over a part's time, as the timeline and the panel have it: what it is called, what it does, and its keys' colour
 *
 * @beta
 */
export const OVER_CHANNELS: readonly { id: OverChannel; label: string; about: string; color: string }[] = [
	{ id: 'rate', label: 'Rate', about: 'How many a second, times its rate', color: '#ffb347' },
	{ id: 'size', label: 'Size', about: 'How big they are let go, times their size', color: '#5ec8f2' },
	{ id: 'color', label: 'Colour', about: 'What they are tinted as they are let go, times their colour', color: '#f27ea9' },
	{ id: 'speed', label: 'Speed', about: 'How fast they set off, times their speed', color: '#8ee07a' },
	{ id: 'shape', label: 'Shape', about: 'How wide what they start from is, times its sizes', color: '#c4a2f5' }
]

/**
 * What each is as it is first keyed: as its field says, all along
 *
 * @beta
 */
export const OVER_FLAT: Readonly<Record<OverChannel, FxCurve | Gradient>> = {
	rate: [1, 1],
	size: [1, 1],
	color: ['#ffffff', '#ffffff'],
	speed: [1, 1],
	shape: [1, 1]
}

/**
 * A key on a part's bar: of what, which of its keys, when (0 the part's start, 1 its end)
 *
 * @beta
 */
export interface OverKey {
	/** The channel of a part's particles the key is of (over its life) */
	channel: OverChannel
	/** Which key of the channel it is, counted from 0 */
	index: number
	/** When on the part's bar the key is, from 0 (the part's start) to 1 (its end) */
	t: number
}

/**
 * What goes over a part's time, as data with its knobs as they are now: nothing for a part that is not particles
 *
 * @beta
 */
export function overOf(part: FxPart, params: FxParams): Partial<Record<OverChannel, FxCurve | Gradient>> {
	const over = 'particles' in part ? part.particles.over : undefined
	const read: Partial<Record<OverChannel, FxCurve | Gradient>> = {}
	for (const { id } of OVER_CHANNELS) {
		const said = over?.[id] as unknown
		const value = typeof said === 'function' ? (said as (params: FxParams) => unknown)(params) : said
		if (value !== undefined) read[id] = value as FxCurve | Gradient
	}
	return read
}

/** The times of what goes over a part's time, as it has them */
const overTimes = (channel: OverChannel, value: FxCurve | Gradient): number[] =>
	channel === 'color' ? gradientStops(value as Gradient).map((stop) => stop.t) : curveKeys(value as FxCurve).map((key) => key.t)

/**
 * Every key of a part's bar, of all that go over its time
 *
 * @beta
 */
export function overKeysOf(part: FxPart, params: FxParams): OverKey[] {
	const over = overOf(part, params)
	return OVER_CHANNELS.flatMap(({ id }) => {
		const value = over[id]
		return value === undefined ? [] : overTimes(id, value).map((t, index) => ({ channel: id, index, t }))
	})
}

/**
 * A key moved to another moment of its part, kept between the ones beside it: what it goes over then
 *
 * @beta
 */
export function moveOverKey(channel: OverChannel, value: FxCurve | Gradient, index: number, t: number): FxCurve | Gradient {
	const times = overTimes(channel, value)
	const low = index > 0 ? times[index - 1] : 0
	const high = index < times.length - 1 ? times[index + 1] : 1
	const to = Math.round(Math.min(high, Math.max(low, t)) * 1000) / 1000
	return channel === 'color'
		? gradientOf(gradientStops(value as Gradient).map((stop, i) => (i === index ? { ...stop, t: to } : stop)))
		: curveOf(curveKeys(value as FxCurve).map((key, i) => (i === index ? { ...key, t: to } : key)))
}

/**
 * A key put at a moment of a part, of what it goes through there (as its field says where it is not keyed yet); where one
 * is there already, nothing added: what it goes over then, and which key it is
 *
 * @beta
 */
export function keyOverAt(channel: OverChannel, value: FxCurve | Gradient | undefined, t: number): { value: FxCurve | Gradient; index: number } {
	const was = value ?? OVER_FLAT[channel]
	const times = overTimes(channel, was)
	const found = times.findIndex((each) => Math.abs(each - t) < 0.005)
	// (one value says it all along: as two, so that the new one comes between)
	if (found >= 0 && times.length > 1) return { value: was, index: found }
	if (channel === 'color') {
		const stops = gradientStops(was as Gradient)
		const whole = stops.length === 1 ? [stops[0], { t: 1, color: stops[0].color }] : stops
		const made = addGradientStop(whole, t)
		return { value: gradientOf(made.stops), index: made.index }
	}
	const keys = curveKeys(was as FxCurve)
	const whole =
		keys.length === 1
			? [
					{ t: 0, value: keys[0].value },
					{ t: 1, value: keys[0].value }
				]
			: keys
	if (keys.length === 1 && (t === 0 || t === 1)) return { value: curveOf(whole), index: t }
	const made = addCurveKey(whole, t)
	return { value: curveOf(made.keys), index: made.index }
}
