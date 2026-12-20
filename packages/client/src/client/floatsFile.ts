import { isObject, number } from '@v12-engine/engine'
import { defineViewFile } from './files/viewFile'
import type { FloatRule, FloatSet } from './game/floatSets'
import type { FloatDef, FloatMotion } from './game/floats'

/*
 * A game's `floats.json` (indicators-plan F5): the floating words of each kind as data, next to the code, written by the
 * editor's Words panel. The view lays it over what its code says (`layFloats`), as `hud.json` is laid over its units'
 * HUD: the file's def of a kind is that kind's def in place of the code's, whole (a kind's def is one look, its motions a
 * list that reorders, as a HUD's widgets are); `null` floats nothing for the kind. Data only: words, a size or a colour
 * worked out in code, a motion of the game's own (`custom`), a merge keyed in code and a drawing of the game's own stay
 * in code. Words fill in what is floated by braces (`'-{amount}'`), so most need no code.
 */

/**
 * A kind's floating words as data (`floats.json`): a `FloatDef` with nothing in it that is code
 *
 * @beta
 */
export type FloatsFileEntry = FloatDef

/**
 * A game's `floats.json`: the def of each kind it says (`damage`, `heal`, a game event's id), or `null` for nothing
 *
 * @beta
 */
export type FloatsFile = Record<string, FloatsFileEntry | null>

const DEF_FIELDS = ['text', 'style', 'motion', 'seconds', 'fade', 'at', 'offset', 'spread', 'merge', 'follow', 'render', 'within', 'most']
const STYLE_FIELDS = ['font', 'weight', 'size', 'color', 'stroke', 'background', 'icon', 'opacity', 'lit']
const MERGE_FIELDS = ['key', 'window', 'mode', 'countUp', 'pulse', 'restart']
/** The kinds of motion a file may have: every one but the game's own (`custom`) */
const MOTIONS = ['rise', 'drift', 'arc', 'pop', 'bounce', 'shake', 'scaleBy'] as const
/** A kind's name: the client's (`damageTaken`), a game's pool (`resource.rage`), a game event's id */
const KIND = /^[A-Za-z0-9_][\w.:-]*$/

const word = (value: unknown, what: string): string => {
	if (typeof value !== 'string') throw new Error(`${what} is words`)
	return value
}
const oneOf = <T extends string>(value: unknown, what: string, allowed: readonly T[]): T => {
	if (typeof value !== 'string' || !allowed.includes(value as T)) throw new Error(`${what} is one of ${allowed.join(', ')}`)
	return value as T
}
const yesNo = (value: unknown, what: string): boolean => {
	if (typeof value !== 'boolean') throw new Error(`${what} is yes or no`)
	return value
}
/** Numbers by name, checked: those named and no other */
function numbers(value: unknown, what: string, names: readonly string[], needed: readonly string[] = []): Record<string, number> {
	if (!isObject(value)) throw new Error(`${what} is ${names.join(', ')}`)
	const out: Record<string, number> = {}
	for (const [key, each] of Object.entries(value)) {
		if (!names.includes(key)) throw new Error(`${what}.${key}: it has ${names.join(', ')}`)
		if (each !== undefined) out[key] = number(each, `${what}.${key}`)
	}
	for (const key of needed) if (out[key] === undefined) throw new Error(`${what}.${key} is a number it needs`)
	return out
}
const ease = (motion: Record<string, unknown>, what: string) => (motion.ease === undefined ? {} : { ease: word(motion.ease, `${what}.ease`) })

/** A motion as data, checked: one kind, its numbers. Throws on what is wrong */
function readMotion(data: unknown, what: string): FloatMotion {
	if (!isObject(data)) throw new Error(`${what} is a motion`)
	if ('custom' in data) throw new Error(`${what}.custom is code: it cannot be in floats.json`)
	const kinds = MOTIONS.filter((kind) => kind in data)
	if (kinds.length !== 1) throw new Error(`${what} is one of ${MOTIONS.join(', ')}`)
	const kind = kinds[0]
	const value = data[kind]
	const at = `${what}.${kind}`
	for (const key of Object.keys(data)) if (key !== kind && key !== 'ease') throw new Error(`${what}.${key}: a motion has no such field`)
	switch (kind) {
		case 'rise':
			return { rise: number(value, at), ...ease(data, what) }
		case 'drift':
			return { drift: numbers(value, at, ['x', 'up'], ['x']) as { x: number; up?: number }, ...ease(data, what) }
		case 'arc':
			return { arc: numbers(value, at, ['x', 'height'], ['x', 'height']) as { x: number; height: number }, ...ease(data, what) }
		case 'pop': {
			if (!isObject(value)) throw new Error(`${at} is from, to, seconds and an ease`)
			const { ease: popEase, ...rest } = value
			const pop = numbers(rest, at, ['from', 'to', 'seconds'], ['from', 'seconds']) as { from: number; to?: number; seconds: number }
			return { pop: { ...pop, ...(popEase !== undefined && { ease: word(popEase, `${at}.ease`) }) } }
		}
		case 'bounce':
			return { bounce: numbers(value, at, ['height', 'times', 'seconds'], ['height']) as { height: number; times?: number; seconds?: number } }
		case 'shake':
			return { shake: numbers(value, at, ['amount', 'seconds'], ['amount', 'seconds']) as { amount: number; seconds: number } }
		case 'scaleBy':
			return {
				scaleBy: typeof value === 'number' ? number(value, at) : (numbers(value, at, ['small', 'big', 'most'], ['small', 'big', 'most']) as never)
			}
	}
}

/** A motion or a list of them, checked */
function readMotions(data: unknown, what: string): FloatMotion | FloatMotion[] {
	return Array.isArray(data) ? data.map((each, i) => readMotion(each, `${what}[${i}]`)) : readMotion(data, what)
}

/**
 * A kind's floating words as data, checked: nothing in it that is code. Throws on what is wrong
 *
 * @internal
 */
export function readFloatsEntry(data: unknown, what = 'it'): FloatsFileEntry {
	if (!isObject(data)) throw new Error(`${what} is a float`)
	const def: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(data)) {
		if (!DEF_FIELDS.includes(key)) throw new Error(`${what}.${key}: a float has no such field`)
		if (value === undefined) continue
		const at = `${what}.${key}`
		switch (key) {
			case 'text':
				def.text = word(value, at)
				break
			case 'style': {
				if (!isObject(value)) throw new Error(`${at} is how it looks`)
				const style: Record<string, unknown> = {}
				for (const [field, each] of Object.entries(value)) {
					if (!STYLE_FIELDS.includes(field)) throw new Error(`${at}.${field}: a style has no such field`)
					if (each === undefined) continue
					const there = `${at}.${field}`
					if (field === 'size' || field === 'opacity') style[field] = number(each, there)
					else if (field === 'lit') style.lit = yesNo(each, there)
					else if (field === 'weight') style.weight = typeof each === 'number' ? number(each, there) : oneOf(each, there, ['normal', 'bold'])
					else if (field === 'stroke') {
						if (each === false) style.stroke = false
						else {
							if (!isObject(each)) throw new Error(`${there} is a colour and a width, or false`)
							const stroke: Record<string, unknown> = {}
							for (const [name, part] of Object.entries(each)) {
								if (name === 'color') stroke.color = word(part, `${there}.color`)
								else if (name === 'width') stroke.width = number(part, `${there}.width`)
								else throw new Error(`${there}.${name}: an outline has a colour and a width`)
							}
							style.stroke = stroke
						}
					} else if (field === 'background') {
						if (each === false) style.background = false
						else {
							if (!isObject(each)) throw new Error(`${there} is a colour, a padding and a radius, or false`)
							const { color, ...rest } = each
							style.background = { color: word(color, `${there}.color`), ...numbers(rest, there, ['padding', 'radius']) }
						}
					} else style[field] = word(each, there)
				}
				def.style = style
				break
			}
			case 'motion':
				def.motion = readMotions(value, at)
				break
			case 'fade':
				def.fade = oneOf(value, at, ['out', 'shrink', 'none'])
				break
			case 'at':
				def.at = oneOf(value, at, ['head', 'chest', 'feet'])
				break
			case 'offset':
				def.offset = numbers(value, at, ['x', 'y'])
				break
			case 'follow':
				def.follow = yesNo(value, at)
				break
			case 'render':
				if (typeof value !== 'string') throw new Error(`${at}: the game's own drawing is code, it cannot be in floats.json`)
				// (`gui`, of the files written while floats could be Babylon's GUI, is drawn on the canvas)
				{
					const render = oneOf(value, at, ['canvas', 'dom', 'gui', 'world'])
					def.render = render === 'gui' ? 'canvas' : render
				}
				break
			case 'merge': {
				if (!isObject(value)) throw new Error(`${at} is how several become one`)
				const merge: Record<string, unknown> = {}
				for (const [field, each] of Object.entries(value)) {
					if (!MERGE_FIELDS.includes(field)) throw new Error(`${at}.${field}: a merge has no such field`)
					if (each === undefined) continue
					const there = `${at}.${field}`
					if (field === 'key') merge.key = oneOf(each, there, ['entity', 'entity+kind', 'source'])
					else if (field === 'mode') merge.mode = oneOf(each, there, ['sum', 'count', 'max'])
					else if (field === 'countUp') merge.countUp = each === false ? false : number(each, there)
					else if (field === 'pulse') merge.pulse = each === false ? false : readMotions(each, there)
					else if (field === 'restart') merge.restart = yesNo(each, there)
					else merge[field] = number(each, there)
				}
				def.merge = merge
				break
			}
			default:
				def[key] = number(value, at)
		}
	}
	return def as FloatsFileEntry
}

/**
 * A game's `floats.json`, checked. Throws on what is wrong
 *
 * @beta
 */
export function readFloatsFile(data: unknown): FloatsFile {
	if (!isObject(data)) throw new Error('floats.json is floats by kind')
	const file: FloatsFile = {}
	for (const [kind, entry] of Object.entries(data)) {
		if (!KIND.test(kind)) throw new Error(`"${kind}" is not a kind of float`)
		file[kind] = entry === null ? null : readFloatsEntry(entry, kind)
	}
	return file
}

/**
 * A `floats.json` as its file has it: by kind, in order, a tab in
 *
 * @beta
 */
export function floatsText(file: FloatsFile): string {
	const sorted = Object.fromEntries(
		Object.keys(file)
			.sort()
			.map((kind) => [kind, file[kind]])
	)
	return `${JSON.stringify(sorted, null, '\t')}\n`
}

/** A motion as data: none for one of the game's own, or one whose size is worked out in code */
function plainMotion(motion: FloatMotion, path: string, dropped: string[]): FloatMotion | undefined {
	if ('custom' in motion) {
		dropped.push(`${path} (custom)`)
		return undefined
	}
	if ('scaleBy' in motion && typeof motion.scaleBy === 'function') {
		dropped.push(`${path} (scaleBy in code)`)
		return undefined
	}
	return JSON.parse(JSON.stringify(motion)) as FloatMotion
}

function plainMotions(motions: FloatMotion | readonly FloatMotion[], path: string, dropped: string[]): FloatMotion[] {
	const list = Array.isArray(motions) ? (motions as readonly FloatMotion[]) : [motions as FloatMotion]
	return list.flatMap((motion, i) => plainMotion(motion, `${path}.${i}`, dropped) ?? [])
}

/**
 * A kind's def made data, for `floats.json`: what is code (words, a size, a colour or an icon worked out in code, a
 * motion of the game's own, a merge keyed in code, its own drawing) left out, and said where it was (`dropped`, paths
 * as `style.color`, `motion.2`)
 *
 * @beta
 */
export function plainFloat(def: FloatDef): { def: FloatsFileEntry; dropped: string[] } {
	const dropped: string[] = []
	const out: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(def)) {
		if (value === undefined) continue
		if (key === 'style') {
			const style: Record<string, unknown> = {}
			for (const [field, each] of Object.entries(value as object)) {
				if (each === undefined) continue
				if (typeof each === 'function') dropped.push(`style.${field}`)
				else style[field] = JSON.parse(JSON.stringify(each))
			}
			out.style = style
		} else if (key === 'motion') out.motion = plainMotions(value as FloatMotion, 'motion', dropped)
		else if (key === 'merge') {
			const merge: Record<string, unknown> = {}
			for (const [field, each] of Object.entries(value as object)) {
				if (each === undefined) continue
				if (typeof each === 'function') dropped.push(`merge.${field}`)
				else if (field === 'pulse') merge.pulse = each === false ? false : plainMotions(each as FloatMotion, 'merge.pulse', dropped)
				else merge[field] = each
			}
			out.merge = merge
		} else if (typeof value === 'function') dropped.push(key)
		else out[key] = typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value
	}
	return { def: out as FloatsFileEntry, dropped }
}

/**
 * What each kind of event floats with a game's `floats.json` laid over its code's (`GameView.hud.floats`): each kind the
 * file says, its def in place of the code's (`null`: nothing for it), the others as the code says
 *
 * @internal
 */
export function layFloats(code: FloatSet = {}, file: FloatsFile = {}): FloatSet {
	const out: Record<string, FloatRule | null | undefined> = { ...code }
	for (const [kind, entry] of Object.entries(file)) out[kind] = entry
	return out
}

/**
 * A game's `floats.json`, laid over the view's `hud.floats` (`layFloats`): every kind a game played floats as it says
 * now, at once
 *
 * @beta
 */
export const FLOATS_FILE = defineViewFile<FloatsFile>({
	name: 'floats.json',
	read: readFloatsFile,
	text: floatsText,
	fields: ['hud'],
	lay: (code, file) => ({ hud: { ...code.hud, floats: layFloats(code.hud?.floats, file) } }),
	game(client, view) {
		const set = view.hud?.floats ?? {}
		for (const kind of new Set([...client.floats.kinds, ...Object.keys(set)])) client.floats.set(kind, set[kind] ?? null)
	}
})
