import { isObject } from '@v12-engine/engine'
import { codeKey, codeValue } from '../codeText'
import { defineViewFile } from '../files/viewFile'
import { PRESET_FX } from './presets'
import type { FxDef, FxPart, FxParams } from './types'
import { isColor, mergeParams } from './values'

/*
 * A game's `fx.json` (effects plan F1): effects as data, next to the code, written by the editor's FX panel. The view
 * lays it over the effects of its code (`layFx`), as `looks.json` is laid over its looks: what the file says
 * of an effect wins, field by field; what it leaves out is the code's.
 */

/**
 * An effect as data (`fx.json`): an `FxDef` with nothing in it that is code. Most only tune another effect
 * (`{ "extends": "fire", "params": { "size": 1.6 } }`) or the code's one of the same name (`{ "params": { … } }`)
 *
 * @beta
 */
export type FxFileEntry = Omit<FxDef, 'make'>

/**
 * A game's `fx.json`: effects by name
 *
 * @beta
 */
export type FxFile = Record<string, FxFileEntry>

/** The fields of an effect a file may have: those of an `FxDef` that are not code */
const ENTRY_FIELDS = [
	'extends',
	'parts',
	'params',
	'knobs',
	'loop',
	'length',
	'stop',
	'fade',
	'priority',
	'range',
	'seed',
	'detail',
	'tags',
	'about',
	'offset'
]
/** What a part of an effect may be in a file: every kind but the game's own in code (`make`) */
const PART_KINDS = ['particles', 'model', 'light', 'decal', 'sound', 'shake', 'flash', 'trail', 'band', 'fx']
const NAME = /^[a-z0-9][a-z0-9_.:-]*$/i

/** A value of JSON, checked: numbers, words, yes or no, lists and objects of them, not too deep. Throws on what is not */
function json(value: unknown, what: string, depth = 0): unknown {
	if (depth > 10) throw new Error(`${what} goes too deep`)
	if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) throw new Error(`${what} is not a number`)
		return value
	}
	if (Array.isArray(value)) return value.map((each, i) => json(each, `${what}[${i}]`, depth + 1))
	if (isObject(value)) {
		const out: Record<string, unknown> = {}
		for (const [key, each] of Object.entries(value)) {
			if (key === 'make') throw new Error(`${what}.make is code: it cannot be in fx.json`)
			// a knob that names nothing (a sound left out) is left out, as JSON leaves it
			if (each === undefined) continue
			out[key] = json(each, `${what}.${key}`, depth + 1)
		}
		return out
	}
	throw new Error(`${what} is not data`)
}

/** A part of an effect as data, checked: one kind, its timing. Throws on what is wrong */
function readPart(data: unknown, what: string): FxPart {
	if (!isObject(data)) throw new Error(`${what} is a part of an effect`)
	const kinds = PART_KINDS.filter((kind) => kind in data)
	if (kinds.length !== 1) throw new Error(`${what} is one of ${PART_KINDS.join(', ')}`)
	if ('when' in data) throw new Error(`${what}.when is code: it cannot be in fx.json`)
	const part = json(data, what) as Record<string, unknown>
	if ('mark' in part && (typeof part.mark !== 'string' || !part.mark)) throw new Error(`${what}.mark is the name of a mark of the clip: "hit"`)
	if ('at' in part && (typeof part.at !== 'number' || !Number.isFinite(part.at)))
		throw new Error(`${what}.at is seconds (after the mark, where there is a mark)`)
	if (isObject(part.particles)) readOver(part.particles, `${what}.particles`)
	return ('trail' in part ? { ...part, trail: trailOf(part.trail, `${what}.trail`) } : part) as unknown as FxPart
}

/** Whether a value is a curve as data: a number, a pair of them, or keys */
const isCurveData = (value: unknown): boolean =>
	typeof value === 'number' ||
	(Array.isArray(value) &&
		value.length > 0 &&
		((value.length === 2 && value.every((each) => typeof each === 'number')) ||
			value.every((key) => Array.isArray(key) && (key.length === 2 || key.length === 3) && key.every((each) => typeof each === 'number'))))

/** Whether a value is a gradient as data: a colour, a pair of them, or keys, which says it is by when each comes */
const isGradientData = (value: unknown): boolean =>
	isColor(value) ||
	(Array.isArray(value) &&
		value.length > 0 &&
		((value.length === 2 && value.every(isColor)) ||
			value.every(
				(key) =>
					Array.isArray(key) &&
					(key.length === 2 || key.length === 3) &&
					typeof key[0] === 'number' &&
					isColor(key[1]) &&
					(key[2] === undefined || isColor(key[2]))
			)))

/** What is over a part's time (`ParticleDef.over`), checked. Throws on what is wrong */
function readOver(particles: Record<string, unknown>, what: string): void {
	if ('rateOver' in particles) throw new Error(`${what}.rateOver is now over.rate`)
	if (!('over' in particles)) return
	const over = particles.over
	if (!isObject(over)) throw new Error(`${what}.over is curves by name: rate, size, color, speed, shape`)
	for (const [field, value] of Object.entries(over)) {
		if (field === 'color') {
			if (!isGradientData(value)) throw new Error(`${what}.over.color is a colour over the part's time`)
		} else if (!['rate', 'size', 'speed', 'shape'].includes(field))
			throw new Error(`${what}.over.${field}: it goes over rate, size, color, speed, shape`)
		else if (!isCurveData(value)) throw new Error(`${what}.over.${field} is a curve over the part's time`)
	}
}

/**
 * A trail as data: its `length` of before (frames, made for 60 a second) read as its `time` in seconds, so a file
 * written then keeps its look
 */
function trailOf(data: unknown, what: string): unknown {
	if (!isObject(data) || !('length' in data)) return data
	const { length, ...rest } = data
	if (typeof length !== 'number') throw new Error(`${what}.length is a number`)
	return 'time' in rest ? rest : { ...rest, time: length / 60 }
}

/**
 * An effect as data, checked: nothing in it that is not of an `FxFileEntry`. Throws on what is wrong
 *
 * @beta
 */
export function readFxEntry(data: unknown, what = 'it'): FxFileEntry {
	if (!isObject(data)) throw new Error(`${what} is an effect`)
	const entry: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(data)) {
		if (!ENTRY_FIELDS.includes(key)) throw new Error(`${what}.${key}: an effect has no such field`)
		if (key === 'parts') {
			if (!Array.isArray(value)) throw new Error(`${what}.parts is a list of parts`)
			entry.parts = value.map((part, i) => readPart(part, `${what}.parts[${i}]`))
		} else if (key === 'extends' || key === 'about' || key === 'stop') {
			if (typeof value !== 'string') throw new Error(`${what}.${key} is a word`)
			if (key === 'stop' && !['at-once', 'fade', 'finish'].includes(value)) throw new Error(`${what}.stop is at-once, fade or finish`)
			entry[key] = value
		} else if (key === 'params' || key === 'knobs' || key === 'detail') {
			if (!isObject(value)) throw new Error(`${what}.${key} is values by name`)
			entry[key] = json(value, `${what}.${key}`)
		} else if (key === 'tags') {
			if (!Array.isArray(value) || !value.every((tag) => typeof tag === 'string')) throw new Error(`${what}.tags is a list of words`)
			entry.tags = value
		} else if (key === 'offset') {
			if (!Array.isArray(value) || value.length !== 3 || !value.every((n) => typeof n === 'number' && Number.isFinite(n)))
				throw new Error(`${what}.offset is [x, y, z]`)
			entry.offset = value
		} else if (key === 'loop') entry.loop = value === true
		else if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${what}.${key} is a number`)
		else entry[key] = value
	}
	return entry as FxFileEntry
}

/**
 * A game's `fx.json`, checked. Throws on what is wrong
 *
 * @beta
 */
export function readFxFile(data: unknown): FxFile {
	if (!isObject(data)) throw new Error('fx.json is effects by name')
	const file: FxFile = {}
	for (const [name, entry] of Object.entries(data)) {
		if (!NAME.test(name)) throw new Error(`"${name}" is not a name for an effect`)
		file[name] = readFxEntry(entry, name)
	}
	return file
}

/**
 * A `fx.json` as its file has it: by name, in order, a tab in
 *
 * @beta
 */
export function fxText(file: FxFile): string {
	const sorted = Object.fromEntries(
		Object.keys(file)
			.sort()
			.map((name) => [name, file[name]])
	)
	return `${JSON.stringify(sorted, null, '\t')}\n`
}

/**
 * The effects of a game with its `fx.json` laid over them: for each effect the file has, its fields over the code's of
 * the same name (its knobs merged, a knob at a time), or a new effect. One that `extends` a ready-made effect the game
 * did not take (`PRESET_FX`) has it worked in
 *
 * @beta
 */
export function layFx(code: Readonly<Record<string, FxDef>> = {}, file: FxFile = {}): Record<string, FxDef> {
	const out: Record<string, FxDef> = { ...code }
	for (const [name, entry] of Object.entries(file)) out[name] = laid(code[name], entry)
	for (const [name, def] of Object.entries(out)) {
		if (!def.extends || def.extends in out || !(def.extends in PRESET_FX)) continue
		const preset: FxDef = PRESET_FX[def.extends as keyof typeof PRESET_FX]
		out[name] = { ...laid(preset, def), extends: undefined }
	}
	return out
}

/** An effect with another's fields over it: knobs merged a knob at a time, what they are merged too */
function laid(under: FxDef | undefined, over: FxDef): FxDef {
	if (!under) return over
	return {
		...under,
		...over,
		params: mergeParams(under.params, over.params),
		knobs: { ...under.knobs, ...over.knobs }
	}
}

/**
 * A game's `fx.json`, laid over the view's effects (`layFx`): played at once by the world that draws them
 *
 * @beta
 */
export const FX_FILE = defineViewFile<FxFile>({
	name: 'fx.json',
	read: readFxFile,
	text: fxText,
	fields: ['fx'],
	lay: (code, file) => ({ fx: { ...code.fx, defs: layFx(code.fx?.defs, file) } }),
	world(world, view) {
		world.renderer.kit.fx.defs = view.fx?.defs ?? {}
	}
})

/** A field as data: what is read from the knobs read now, what cannot be data (a texture made in code) left out */
function plain(value: unknown, params: FxParams): unknown {
	if (typeof value === 'function') return plain((value as (params: FxParams) => unknown)(params), params)
	if (value === null || typeof value !== 'object') return typeof value === 'number' && !Number.isFinite(value) ? undefined : value
	if (Array.isArray(value)) return value.map((each) => plain(each, params))
	// one of Babylon's objects, a mesh, a texture: not data
	if (Object.getPrototypeOf(value) !== Object.prototype) return undefined
	const out: Record<string, unknown> = {}
	for (const [key, each] of Object.entries(value)) {
		if (key === 'make' || key === 'when') continue
		const read = plain(each, params)
		if (read !== undefined) out[key] = read
	}
	return out
}

/**
 * The parts of an effect as data, with its knobs as they are now: what reads them read, what is code (`make`, a `path`, a
 * `custom` shape) left out, a part that plays only `when` code says kept where it would now. For an effect to be made
 * its own in a file
 *
 * @beta
 */
export function plainParts(parts: readonly FxPart[], params: FxParams): FxPart[] {
	const out: FxPart[] = []
	for (const part of parts) {
		if ('make' in part) continue
		if (part.when && !part.when(params)) continue
		if ('fx' in part && typeof part.fx === 'object') {
			// an effect written in the part: its own fields read with its own knobs, as it plays
			const { fx: inner, params: given, ...timing } = part
			const own = mergeParams(inner.params, typeof given === 'function' ? given(params) : given)
			const effect = { ...(plain({ ...inner, parts: undefined }, own) as FxDef), parts: plainParts(inner.parts ?? [], own) }
			out.push({ ...(plain(timing, params) as object), fx: effect, params: plain(own, own) } as FxPart)
			continue
		}
		// its `path` is code (called with its age, not the knobs): left out, as `make` is
		const { path: _code, ...data } = part as FxPart & { path?: unknown }
		const read = plain(data, params) as Record<string, unknown>
		// what it is read as nothing now (a sound no knob names): no part
		if (!PART_KINDS.some((kind) => kind in read)) continue
		const particles = read.particles as Record<string, unknown> | undefined
		if (particles && isObject(particles.shape) && (particles.shape as { type?: string }).type === 'custom') continue
		out.push(read as unknown as FxPart)
	}
	return out
}

/**
 * An effect written as TypeScript, for a game that keeps its effects in code (the FX panel's Copy as code): a line of
 * its view's `fx`
 *
 * @beta
 */
export function fxCode(name: string, entry: FxFileEntry): string {
	return `${codeKey(name)}: ${codeValue(entry, '')}`
}
