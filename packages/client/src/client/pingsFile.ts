import { isObject } from '@v12-engine/engine'
import { defineViewFile } from './files/viewFile'
import type { PingDef } from './game/pingDefs'
import type { PingWheelLook } from './game/pingWheel'

/*
 * A game's `pings.json` (indicators-plan P5): the pings a player sends as data, next to the code, written by the editor's
 * Pings fold (the Look panel). The view lays it over what its code says (`layPings`, `layPingWheel`), as
 * `floats.json` is laid over its floats: the file's def of a kind is that kind's def in place of the code's, whole (`null`:
 * the kind is taken away); a kind the code has not is added; `order` puts them in an order of the file's (the wheel's,
 * where a def names no slot); `wheel` is laid over the code's wheel field by field. Data only: an effect def made in code
 * (`fx` is a name of `GameView.fx.defs` here) and a mark of the game's own drawing (`render` a function) stay in code.
 *
 * The engine lets only the kinds its rules name go (`RuleSettings.talk.pings.kinds`): a kind added in the file is let go when the
 * game's module reads the same file, `pingKindsOf(layPings(code, file))`, or, where the module keeps clear of the
 * client, the file's kinds as they are: `Object.keys(file.kinds ?? {})`.
 */

/**
 * A kind of ping as data (`pings.json`): a `PingDef` with nothing in it that is code, its id the key it is under
 *
 * @beta
 */
export type PingsFileEntry = Omit<PingDef, 'id' | 'fx' | 'render'> & {
	/** An effect played at the spot: a name of the game's effects (`GameView.fx.defs`) */
	fx?: string
	/** Drawn in the scene over everything (default), or on the overlay canvas */
	render?: 'scene' | 'overlay'
}

/**
 * The wheel's look as data (`pings.json`'s `wheel`): a `PingWheelLook` drawn by the HUD or on the canvas, not by the
 * game's own mount
 *
 * @beta
 */
export type PingsFileWheel = Omit<PingWheelLook, 'render'> & { render?: 'dom' | 'canvas' }

/**
 * A game's `pings.json`: the def of each kind it says (`null`: taken away), the kinds' order, and the wheel's look
 *
 * @beta
 */
export interface PingsFile {
	/** The kinds by their id: each a def in place of the code's whole, or `null` to take the code's away */
	kinds?: Record<string, PingsFileEntry | null>
	/** The kinds in this order (the wheel's, where a def names no slot); those not named after them, in the code's order */
	order?: string[]
	/** The wheel's look, laid over the code's field by field (`layPingWheel`) */
	wheel?: PingsFileWheel
}

const ENTRY_FIELDS = [
	'label',
	'short',
	'icon',
	'glyph',
	'color',
	'says',
	'sound',
	'fx',
	'seconds',
	'audience',
	'wheel',
	'cooldown',
	'focus',
	'render'
]
const WHEEL_FIELDS = ['radius', 'deadZone', 'itemSize', 'labels', 'slots', 'release', 'render']
/** A kind's id: words, digits, `_`, `.`, `:` and `-` */
const KIND = /^[A-Za-z0-9_][\w.:-]*$/

const word = (value: unknown, what: string): string => {
	if (typeof value !== 'string') throw new Error(`${what} is words`)
	return value
}
const amount = (value: unknown, what: string, least = 0): number => {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < least) throw new Error(`${what} is a number, ${least} or more`)
	return value
}
const yesNo = (value: unknown, what: string): boolean => {
	if (typeof value !== 'boolean') throw new Error(`${what} is yes or no`)
	return value
}
const oneOf = <T extends string>(value: unknown, what: string, allowed: readonly T[]): T => {
	if (typeof value !== 'string' || !allowed.includes(value as T)) throw new Error(`${what} is one of ${allowed.join(', ')}`)
	return value as T
}

/**
 * A kind of ping as data, checked: a label, and nothing that is code. Throws on what is wrong
 *
 * @internal
 */
export function readPingsEntry(data: unknown, what = 'it'): PingsFileEntry {
	if (!isObject(data)) throw new Error(`${what} is a ping: a label, a colour, a mark…`)
	const entry: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(data)) {
		if (!ENTRY_FIELDS.includes(key)) throw new Error(`${what}.${key}: a ping has no such field`)
		if (value === undefined) continue
		const at = `${what}.${key}`
		switch (key) {
			case 'says':
				entry.says = value === false ? false : word(value, at)
				break
			case 'seconds':
			case 'cooldown':
				entry[key] = amount(value, at)
				break
			case 'audience':
				entry.audience = oneOf(value, at, ['allies', 'all'])
				break
			case 'focus':
				entry.focus = yesNo(value, at)
				break
			case 'render':
				if (typeof value !== 'string') throw new Error(`${at}: a mark of the game's own drawing is code, it cannot be in pings.json`)
				entry.render = oneOf(value, at, ['scene', 'overlay'])
				break
			case 'fx':
				if (typeof value !== 'string') throw new Error(`${at} is a name of the game's effects: a def made in code stays there`)
				entry.fx = value
				break
			case 'wheel': {
				if (!isObject(value)) throw new Error(`${at} is a slot and whether it is hidden`)
				const wheel: { slot?: number; hidden?: boolean } = {}
				for (const [field, each] of Object.entries(value)) {
					if (each === undefined) continue
					if (field === 'slot') {
						if (!Number.isInteger(each) || (each as number) < 0) throw new Error(`${at}.slot is a whole number, 0 or more`)
						wheel.slot = each as number
					} else if (field === 'hidden') wheel.hidden = yesNo(each, `${at}.hidden`)
					else throw new Error(`${at}.${field}: the wheel has a slot and hidden`)
				}
				entry.wheel = wheel
				break
			}
			default:
				entry[key] = word(value, at)
		}
	}
	if (typeof entry.label !== 'string') throw new Error(`${what}.label is the words it is shown with: it needs them`)
	return entry as PingsFileEntry
}

/**
 * The wheel's look as data, checked. Throws on what is wrong
 *
 * @internal
 */
export function readPingsWheel(data: unknown, what = 'wheel'): PingsFileWheel {
	if (!isObject(data)) throw new Error(`${what} is the wheel's radius, dead zone, sizes, labels, slots, release and drawing`)
	const wheel: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(data)) {
		if (!WHEEL_FIELDS.includes(key)) throw new Error(`${what}.${key}: the wheel has no such field`)
		if (value === undefined) continue
		const at = `${what}.${key}`
		if (key === 'labels') wheel.labels = oneOf(value, at, ['always', 'hover', 'never'])
		else if (key === 'release') wheel.release = oneOf(value, at, ['nothing', 'default'])
		else if (key === 'render') {
			if (typeof value !== 'string') throw new Error(`${at}: a wheel of the game's own is code, it cannot be in pings.json`)
			wheel.render = oneOf(value, at, ['dom', 'canvas'])
		} else if (key === 'slots') {
			if (!Number.isInteger(value) || (value as number) < 1) throw new Error(`${at} is a whole number, 1 or more`)
			wheel.slots = value
		} else wheel[key] = amount(value, at)
	}
	return wheel as PingsFileWheel
}

/**
 * A game's `pings.json`, checked. Throws on what is wrong
 *
 * @beta
 */
export function readPingsFile(data: unknown): PingsFile {
	if (!isObject(data)) throw new Error('pings.json is kinds, an order and the wheel')
	const file: PingsFile = {}
	for (const key of Object.keys(data))
		if (!['kinds', 'order', 'wheel'].includes(key)) throw new Error(`${key}: pings.json has kinds, order and wheel`)
	if (data.kinds !== undefined) {
		if (!isObject(data.kinds)) throw new Error('kinds is the pings by their id')
		const kinds: Record<string, PingsFileEntry | null> = {}
		for (const [kind, entry] of Object.entries(data.kinds)) {
			if (!KIND.test(kind)) throw new Error(`"${kind}" is not an id of a kind of ping`)
			kinds[kind] = entry === null ? null : readPingsEntry(entry, kind)
		}
		file.kinds = kinds
	}
	if (data.order !== undefined) {
		if (!Array.isArray(data.order) || data.order.some((kind) => typeof kind !== 'string')) throw new Error('order is the ids of kinds, in order')
		file.order = [...new Set(data.order as string[])]
	}
	if (data.wheel !== undefined) file.wheel = readPingsWheel(data.wheel)
	return file
}

/**
 * A `pings.json` as its file has it: the kinds by id in order of their ids, the order, the wheel, a tab in
 *
 * @beta
 */
export function pingsText(file: PingsFile): string {
	const out: PingsFile = {}
	if (file.kinds)
		out.kinds = Object.fromEntries(
			Object.keys(file.kinds)
				.sort()
				.map((kind) => [kind, file.kinds![kind]])
		)
	if (file.order?.length) out.order = file.order
	if (file.wheel && Object.keys(file.wheel).length) out.wheel = file.wheel
	return `${JSON.stringify(out, null, '\t')}\n`
}

/**
 * A kind's def made data, for `pings.json`: what is code (an effect def made in code, a mark of its own drawing) left
 * out and said (`dropped`: `fx`, `render`)
 *
 * @beta
 */
export function plainPing(def: PingDef): { entry: PingsFileEntry; dropped: string[] } {
	const dropped: string[] = []
	const entry: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(def)) {
		if (key === 'id' || value === undefined) continue
		if ((key === 'fx' && typeof value !== 'string') || (key === 'render' && typeof value === 'function')) dropped.push(key)
		else entry[key] = typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value
	}
	return { entry: entry as PingsFileEntry, dropped }
}

/**
 * The pings of a game (`GameView.pings.kinds`) with its `pings.json` laid over its code's: each kind the file says, its
 * def in place of the code's (`null`: taken away), the file's own kinds after the code's, all in the file's `order`
 * where it has one
 *
 * @beta
 */
export function layPings(code: readonly PingDef[] = [], file: PingsFile = {}): PingDef[] {
	const kinds = file.kinds ?? {}
	const out: PingDef[] = []
	for (const def of code) {
		if (!(def.id in kinds)) out.push(def)
		else if (kinds[def.id]) out.push({ ...kinds[def.id]!, id: def.id })
	}
	for (const [id, entry] of Object.entries(kinds)) if (entry && !code.some((def) => def.id === id)) out.push({ ...entry, id })
	const order = file.order ?? []
	const place = (def: PingDef) => (order.includes(def.id) ? order.indexOf(def.id) : order.length)
	return out
		.map((def, i) => ({ def, i }))
		.sort((a, b) => place(a.def) - place(b.def) || a.i - b.i)
		.map(({ def }) => def)
}

/**
 * The wheel of a game (`GameView.pings.wheel`) with its `pings.json`'s `wheel` laid over the code's, field by field
 *
 * @beta
 */
export function layPingWheel(code: PingWheelLook = {}, file: PingsFile = {}): PingWheelLook {
	return { ...code, ...file.wheel }
}

/**
 * A game's `pings.json`, laid over the view's pings and their wheel (`layPings`, `layPingWheel`): a game
 * played sends, draws and puts on its wheel the kinds as they are now, at once
 *
 * @beta
 */
export const PINGS_FILE = defineViewFile<PingsFile>({
	name: 'pings.json',
	read: readPingsFile,
	text: pingsText,
	fields: ['pings'],
	lay: (code, file) => ({
		pings: { ...code.pings, kinds: layPings(code.pings?.kinds, file), wheel: layPingWheel(code.pings?.wheel, file) }
	}),
	game(client, view) {
		const defs = view.pings?.kinds ?? []
		const { pings } = client
		const same = pings.defs.length === defs.length && pings.defs.every((def, i) => def === defs[i])
		if (!same) {
			for (const def of [...pings.defs]) pings.remove(def.id)
			for (const def of defs) pings.define(def)
		}
		client.pingWheel.look = view.pings?.wheel ?? {}
	}
})
