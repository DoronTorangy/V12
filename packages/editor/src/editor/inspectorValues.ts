import type { CollectionId } from './map/collections'

/*
 * The Inspector's values copied from things and pasted onto others (EQ6): what the selected things have alike, as
 * JSON on the clipboard (Ctrl+Shift+C), set on what is selected as one step (Ctrl+Shift+V). What says where a thing
 * is or what it is (its id, place, name, type, shape, points) is no value: those are moved, renamed and retyped.
 */

/**
 * The fields of a thing that are no value to copy: what it is and where it stands
 *
 * @internal
 */
export const NOT_VALUES: ReadonlySet<string> = new Set(['id', 'x', 'y', 'z', 'name', 'type', 'model', 'kind', 'shape', 'points'])

/**
 * Values copied from things of a kind (`EditorClipboard.copyValues`), as the clipboard has them
 *
 * @beta
 */
export interface CopiedValues {
	/** What the clipboard's text is: values, not things (`v12-clip`) */
	kind: 'v12-values'
	/** The kind of thing they were copied from */
	of: CollectionId
	/** What every one of them had alike, by field; the game's fields (`data`) field by field */
	values: Record<string, unknown>
}

/**
 * The fields of the map the Map settings have a dot for, back to what a new map has (`editor.resetMapField`); the
 * game's own are `data.<id>` besides
 *
 * @beta
 */
export const RESETTABLE_MAP_FIELDS = ['author', 'meantFor', 'explored', 'loading', 'description', 'cliffHeight'] as const

/**
 * What an object placed is with nothing set (as `objects.place` puts one down), for the fields whose default is a
 * value: the rest of what it starts as is nothing set (as its type)
 *
 * @internal
 */
export const OBJECT_DEFAULTS = { facing: 0, scale: 1 } as const

/**
 * What an object starts as beyond where it stands (`ObjectProperties`), each nothing by default, and what its type may not have
 *
 * @internal
 */
export const OBJECT_PROPERTY_KEYS = ['health', 'mana', 'level', 'abilities', 'items', 'amount', 'underConstruction', 'lifetime', 'orders'] as const

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * What every one of some things has alike, by field: a field one has and another has not, or has otherwise, is
 * mixed and left out; the game's fields (`data`) are looked at one by one
 *
 * @internal
 */
export function sharedValues(items: readonly object[]): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	if (!items.length) return out
	const records = items as readonly Record<string, unknown>[]
	const keys = new Set(records.flatMap((item) => Object.keys(item)))
	for (const key of keys) {
		if (NOT_VALUES.has(key)) continue
		if (key === 'data') {
			const data = records.map((item) => (item.data ?? {}) as Record<string, unknown>)
			const alike: Record<string, unknown> = {}
			for (const field of new Set(data.flatMap((each) => Object.keys(each))))
				if (data.every((each) => field in each && same(each[field], data[0][field]))) alike[field] = structuredClone(data[0][field])
			if (Object.keys(alike).length) out.data = alike
			continue
		}
		const first = records[0][key]
		if (first !== undefined && records.every((item) => same(item[key], first))) out[key] = structuredClone(first)
	}
	return out
}

/**
 * What values copied change on a thing: every one onto a thing of the kind they were copied from (`sameKind`), only
 * the fields it has onto another; the game's fields joined to its own. Nothing of what is no value (`NOT_VALUES`)
 *
 * @internal
 */
export function pastedChange(item: object, values: Record<string, unknown>, sameKind: boolean): Record<string, unknown> {
	const own = item as Record<string, unknown>
	const change: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(values)) {
		if (NOT_VALUES.has(key) || (!sameKind && !(key in own))) continue
		if (key === 'data' && value && typeof value === 'object') {
			const data = { ...((own.data ?? {}) as Record<string, unknown>), ...structuredClone(value as Record<string, unknown>) }
			if (!same(data, own.data)) change.data = data
		} else if (!same(own[key], value)) change[key] = structuredClone(value)
	}
	return change
}

/**
 * Values copied, from the clipboard's text: the editor's own (`CopiedValues`), or a plain object of fields, as
 * typed or copied from a map file. Nothing for anything else
 *
 * @internal
 */
export function readValues(text: string | undefined): (Pick<CopiedValues, 'values'> & { of?: CollectionId }) | undefined {
	if (!text) return undefined
	try {
		const data = JSON.parse(text) as unknown
		if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined
		const record = data as Record<string, unknown>
		if (record.kind === 'v12-values' && record.values && typeof record.values === 'object')
			return { of: record.of as CollectionId, values: record.values as Record<string, unknown> }
		// a copy of things (`v12-clip`) is no values
		if (record.kind === 'v12-clip') return undefined
		return { values: record }
	} catch {
		return undefined
	}
}
