import { isObject, number } from '@v12-engine/engine'
import type { UnitHudDef, UnitHudPlate, UnitHudSource, Widget } from './game/unitHud'
import type { UnitLook } from './looks'
import { defineViewFile } from './files/viewFile'

/*
 * A game's `hud.json` (indicators-plan U5): the HUD over its units as data, next to the code, written by the editor's
 * Unit HUD panel. The view lays it over what its code says (`layHud`), as `fx.json` is laid over its effects: the
 * file's def of a unit type is its HUD (`UnitLook.unitHud`) in place of the code's, the file's default is the game's
 * (`GameView.units.hud.def`). Data only: a value worked out in code (a function), a widget of the game's own drawing (`dom`,
 * `gui`, `draw`) and a plate picked by code (`when.of`) stay in code.
 */

/**
 * The HUD over a unit as data (`hud.json`): a `UnitHudDef` with nothing in it that is code
 *
 * @beta
 */
export type HudFileEntry = UnitHudDef

/**
 * A game's `hud.json`: the HUD of every unit where its type has none (`default`, the game's `GameView.units.hud.def`), and
 * each unit type's (`types`, over its `UnitLook.unitHud`)
 *
 * @beta
 */
export interface HudFile {
	/** Every unit's HUD where its type has none: in place of the game's `GameView.units.hud.def` */
	default?: HudFileEntry
	/** Each unit type's HUD by its id: in place of its `UnitLook.unitHud` */
	types?: Record<string, HudFileEntry>
}

/** The kinds of widget a file may have: those that are data */
const KINDS = ['bar', 'text', 'badge', 'icon', 'row', 'column', 'stack', 'space', 'abilities', 'buffs', 'portrait', 'ring'] as const
/** The kinds that are the game's own drawing, code alone */
const CODE_KINDS = ['dom', 'gui', 'draw'] as const
const DEF_FIELDS = ['plates', 'within', 'far', 'fixedSize', 'sizeAt', 'above', 'fade', 'audience', 'render', 'remembered', 'grey']
const PLATE_FIELDS = ['show', 'items', 'gap', 'lift', 'when']
const WHEN_FIELDS = ['relation', 'selected', 'hovered', 'hurt', 'asleep', 'constructing', 'remembered']
const AUDIENCES = ['owner', 'allies', 'enemies', 'everyone']
const RELATIONS = ['self', 'ally', 'enemy', 'neutral']
const SHOWS = ['always', 'hurt', 'selected', 'hover', 'never']
const ID = /^[a-z0-9][a-z0-9_.-]*$/i

/** A value of JSON, checked: numbers, words, yes or no, lists and objects of them, not too deep. Throws on what is not */
function json(value: unknown, what: string, depth = 0): unknown {
	if (depth > 12) throw new Error(`${what} goes too deep`)
	if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) throw new Error(`${what} is not a number`)
		return value
	}
	if (Array.isArray(value)) return value.map((each, i) => json(each, `${what}[${i}]`, depth + 1))
	if (isObject(value)) {
		const out: Record<string, unknown> = {}
		for (const [key, each] of Object.entries(value)) if (each !== undefined) out[key] = json(each, `${what}.${key}`, depth + 1)
		return out
	}
	throw new Error(`${what} is code: it cannot be in hud.json`)
}

const oneOf = (value: unknown, what: string, allowed: readonly string[]): string => {
	if (typeof value !== 'string' || !allowed.includes(value)) throw new Error(`${what} is one of ${allowed.join(', ')}`)
	return value
}

/** Which kind a widget is: the one of its fields that says what it is (`plate` for a plate) @beta */
export const widgetKind = (widget: object): string | undefined =>
	[...KINDS, ...CODE_KINDS].find((kind) => kind in widget) ?? (Array.isArray((widget as { items?: unknown }).items) ? 'plate' : undefined)

/** A widget as data, checked: one kind, its children checked too. Throws on what is wrong */
function readWidget(data: unknown, what: string): Widget {
	if (!isObject(data)) throw new Error(`${what} is a widget`)
	const code = CODE_KINDS.find((kind) => kind in data)
	if (code) throw new Error(`${what}.${code} is the game's own drawing, code: it cannot be in hud.json`)
	const kinds = KINDS.filter((kind) => kind in data)
	if (kinds.length !== 1) throw new Error(`${what} is one of ${KINDS.join(', ')}`)
	if ('left' in data) throw new Error(`${what}.left is code: it cannot be in hud.json`)
	if (data.for !== undefined) oneOf(data.for, `${what}.for`, AUDIENCES)
	const kind = kinds[0]
	if (kind === 'row' || kind === 'column' || kind === 'stack') {
		const list = data[kind]
		if (!Array.isArray(list)) throw new Error(`${what}.${kind} is a list of widgets`)
		const { [kind]: _children, ...rest } = data
		return { ...(json(rest, what) as object), [kind]: list.map((each, i) => readWidget(each, `${what}.${kind}[${i}]`)) } as unknown as Widget
	}
	return json(data, what) as Widget
}

/** A plate as data, checked. Throws on what is wrong */
function readPlate(data: unknown, what: string, when: boolean): UnitHudPlate {
	if (!isObject(data)) throw new Error(`${what} is a plate`)
	for (const key of Object.keys(data)) {
		if (!PLATE_FIELDS.includes(key) || (key === 'when' && !when)) throw new Error(`${what}.${key}: a plate has no such field`)
	}
	if (!Array.isArray(data.items)) throw new Error(`${what}.items is a list of widgets`)
	const plate: UnitHudPlate = { items: data.items.map((each, i) => readWidget(each, `${what}.items[${i}]`)) }
	if (data.show !== undefined)
		plate.show = typeof data.show === 'boolean' ? data.show : (oneOf(data.show, `${what}.show`, SHOWS) as UnitHudPlate['show'])
	if (data.gap !== undefined) plate.gap = number(data.gap, `${what}.gap`)
	if (data.lift !== undefined) plate.lift = number(data.lift, `${what}.lift`)
	if (data.when !== undefined) {
		if (!isObject(data.when)) throw new Error(`${what}.when is what must hold`)
		const out: Record<string, unknown> = {}
		for (const [key, value] of Object.entries(data.when)) {
			if (key === 'of') throw new Error(`${what}.when.of is code: it cannot be in hud.json`)
			if (!WHEN_FIELDS.includes(key)) throw new Error(`${what}.when.${key}: a plate's when has no such field`)
			if (key === 'relation') {
				if (!Array.isArray(value)) throw new Error(`${what}.when.relation is a list of ${RELATIONS.join(', ')}`)
				out.relation = value.map((each, i) => oneOf(each, `${what}.when.relation[${i}]`, RELATIONS))
			} else if (typeof value !== 'boolean') throw new Error(`${what}.when.${key} is yes or no`)
			else out[key] = value
		}
		plate.when = out
	}
	return plate
}

/**
 * The HUD over a unit as data, checked: nothing in it that is code. Throws on what is wrong
 *
 * @internal
 */
export function readHudEntry(data: unknown, what = 'it'): HudFileEntry {
	if (!isObject(data)) throw new Error(`${what} is a unit's HUD`)
	const def: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(data)) {
		if (!DEF_FIELDS.includes(key)) throw new Error(`${what}.${key}: a unit's HUD has no such field`)
		if (value === undefined) continue
		switch (key) {
			case 'plates':
				def.plates = Array.isArray(value)
					? value.map((each, i) => readPlate(each, `${what}.plates[${i}]`, true))
					: readPlate(value, `${what}.plates`, false)
				break
			case 'far':
				def.far = value === null ? null : readPlate(value, `${what}.far`, false)
				break
			case 'fixedSize':
				if (typeof value !== 'boolean') throw new Error(`${what}.fixedSize is yes or no`)
				def.fixedSize = value
				break
			case 'audience':
				def.audience = oneOf(value, `${what}.audience`, AUDIENCES)
				break
			case 'render':
				// (`gui`, of the files written while plates could be Babylon's GUI, is drawn on the canvas)
				def.render = oneOf(value, `${what}.render`, ['canvas', 'dom', 'gui']) === 'dom' ? 'dom' : 'canvas'
				break
			case 'remembered':
				def.remembered = oneOf(value, `${what}.remembered`, ['none', 'plate', 'far'])
				break
			case 'grey':
				if (value !== false && typeof value !== 'string') throw new Error(`${what}.grey is a CSS filter, or false`)
				def.grey = value
				break
			default:
				def[key] = number(value, `${what}.${key}`)
		}
	}
	if (!def.plates) throw new Error(`${what}.plates: a unit's HUD has a plate`)
	return def as unknown as HudFileEntry
}

/**
 * A game's `hud.json`, checked. Throws on what is wrong
 *
 * @beta
 */
export function readHudFile(data: unknown): HudFile {
	if (!isObject(data)) throw new Error('hud.json is { default, types }')
	const file: HudFile = {}
	for (const key of Object.keys(data)) if (key !== 'default' && key !== 'types') throw new Error(`hud.json.${key}: it has default and types`)
	if (data.default !== undefined) file.default = readHudEntry(data.default, 'default')
	if (data.types !== undefined) {
		if (!isObject(data.types)) throw new Error('hud.json.types is HUDs by unit type')
		file.types = {}
		for (const [type, entry] of Object.entries(data.types)) {
			if (!ID.test(type)) throw new Error(`"${type}" is not a unit type's id`)
			file.types[type] = readHudEntry(entry, type)
		}
	}
	return file
}

/**
 * A `hud.json` as its file has it: the default, then the types by id, a tab in
 *
 * @beta
 */
export function hudText(file: HudFile): string {
	const out: HudFile = {}
	if (file.default) out.default = file.default
	const types = Object.keys(file.types ?? {}).sort()
	if (types.length) out.types = Object.fromEntries(types.map((type) => [type, file.types![type]]))
	return `${JSON.stringify(out, null, '\t')}\n`
}

/** What a part of the HUD is when made data: the parts that are code, by where they were, left out */
function plainWidget(widget: Widget, path: string, dropped: string[]): Widget | undefined {
	if (!widget) return undefined
	const code = CODE_KINDS.find((kind) => kind in widget)
	if (code) {
		dropped.push(`${path} (${code})`)
		return undefined
	}
	const kind = KINDS.find((each) => each in widget)
	if (!kind) return undefined
	const out: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(widget)) {
		if (value === undefined) continue
		if (key === kind && (kind === 'row' || kind === 'column' || kind === 'stack')) {
			out[key] = (value as Widget[]).flatMap((child, i) => plainWidget(child, `${path}.${i}`, dropped) ?? [])
			continue
		}
		if (typeof value === 'function') {
			// what the widget is (its bar, its words) worked out in code: the widget goes with it
			if (key === kind) {
				dropped.push(`${path} (${kind} in code)`)
				return undefined
			}
			dropped.push(`${path}.${key}`)
			continue
		}
		out[key] = value
	}
	return out as unknown as Widget
}

function plainPlate(plate: UnitHudPlate, path: string, dropped: string[]): UnitHudPlate {
	const out: UnitHudPlate = { items: plate.items.flatMap((item, i) => plainWidget(item, `${path}.items.${i}`, dropped) ?? []) }
	if (plate.show !== undefined) {
		if (typeof plate.show === 'function') dropped.push(`${path}.show`)
		else out.show = plate.show
	}
	if (plate.gap !== undefined) out.gap = plate.gap
	if (plate.lift !== undefined) out.lift = plate.lift
	const when = (plate as UnitHudPlate).when
	if (when) {
		const { of, ...rest } = when
		if (of) dropped.push(`${path}.when.of`)
		out.when = rest
	}
	return out
}

/**
 * A unit's HUD made data, for `hud.json`: a plain plate as a def of one plate; what is code (values worked out in
 * code, the game's own widgets, `when.of`) left out, and said where it was (`dropped`, paths as `plates.0.items.2`)
 *
 * @beta
 */
export function plainHud(hud: UnitHudDef | UnitHudPlate): { def: HudFileEntry; dropped: string[] } {
	const dropped: string[] = []
	if ('items' in hud) return { def: { plates: plainPlate(hud, 'plates', dropped) }, dropped }
	const { plates, far, ...rules } = hud
	const def: UnitHudDef = {
		...rules,
		plates: Array.isArray(plates)
			? (plates as readonly UnitHudPlate[]).map((plate, i) => plainPlate(plate, `plates.${i}`, dropped))
			: plainPlate(plates as UnitHudPlate, 'plates', dropped)
	}
	if (far !== undefined) def.far = far === null ? null : plainPlate(far, 'far', dropped)
	return { def: json(def, 'it') as HudFileEntry, dropped }
}

/** What the HUD looks are in a view: the game's HUD and its unit types' looks @internal */
export interface HudLooks {
	/** The game's HUD of every unit: `GameView.units.hud.def` */
	unitHud?: UnitHudSource
	/** The unit types' looks: `GameView.units.looks` */
	looks: Readonly<Record<string, UnitLook>>
}

/**
 * The HUD of a game's units with its `hud.json` laid over what its code says: the file's `default` in place of the
 * game's `unitHud`, each of its `types` in place of that type's `UnitLook.unitHud` (a type with no looks has none to
 * take it; each type it names a copy, the code's own looks untouched)
 *
 * @internal
 */
export function layHud(looks: HudLooks, file: HudFile = {}): { unitHud?: UnitHudSource; looks: Record<string, UnitLook> } {
	const unitLooks: Record<string, UnitLook> = { ...looks.looks }
	for (const [type, hud] of Object.entries(file.types ?? {})) {
		const visual = unitLooks[type]
		if (visual && visual.unitHud !== hud) unitLooks[type] = { ...visual, unitHud: hud }
	}
	const unitHud = file.default ?? looks.unitHud
	return { ...(unitHud !== undefined && { unitHud }), looks: unitLooks }
}

/**
 * A game's `hud.json`, laid over the view's `unitHud` and its types' looks (`layHud`): a game played draws its
 * units' HUD as it says now, at once. Laid after `LOOKS_FILE`, over the looks it made
 *
 * @beta
 */
export const HUD_FILE = defineViewFile<HudFile>({
	name: 'hud.json',
	read: readHudFile,
	text: hudText,
	fields: ['units'],
	lay: (code, file) => {
		const laid = layHud({ unitHud: code.units?.hud?.def, looks: code.units?.looks ?? {} }, file)
		// the game's HUD as the code had it (none) where the file says none
		return { units: { ...code.units, looks: laid.looks, hud: { ...code.units?.hud, def: laid.unitHud } } }
	},
	game: (client, view) => client.takeHud(view)
})
