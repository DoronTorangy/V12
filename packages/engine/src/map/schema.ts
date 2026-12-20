/*
 * The fields of a map, once (design review E8a): each with what it is (`kind`), when its file has it, what a map has
 * of it where the file has none, and the words a file that is wrong in it is told in. What reads and writes a map file
 * (`parseMap`, `serializeMap`, the parts it knows), copies one (`cloneMap`), grows one (`resizeMap`), merges two
 * (`mergeMaps`) and writes it for a person to read (`mapText`) goes by this table, so that a field is added in one place
 */
import type { GameMap } from './types'

/**
 * What a field of a map is:
 * - `text`, `number`, `boolean`: one value
 * - `layer`: a layer of the ground, a value per cell (or per corner, `perVertex`, four bytes each: the heights), a
 *   line of text a row in the file, merged cell by cell
 * - `layers`: the game's layers of cells, by id, each as a `layer` is written; merged whole
 * - `mask`: a layer that a map may have none of (what is kept off cells by hand), written where anything is set
 * - `list`: a list of plain objects, those of `byId` with an id each (merged thing by thing, a line each in `mapText`)
 * - `names`: a list of names
 * - `object`: plain data, kept as it is
 *
 * @internal
 */
export type MapFieldKind = 'text' | 'number' | 'boolean' | 'layer' | 'layers' | 'mask' | 'list' | 'names' | 'object'

/**
 * A field of a map, as the table has it
 *
 * @internal
 */
export interface MapFieldSpec {
	key: keyof GameMap
	kind: MapFieldKind
	/**
	 * When the file has it: `always`; `defined` where the map has it; `filled` where it holds anything (text not empty,
	 * a list or an object with something in it, a mask with a cell set)
	 */
	written: 'always' | 'defined' | 'filled'
	/**
	 * What a map has where the file has none, or nothing of the kind asked: none (the field left out) when left out. A
	 * `list` or a `layer` the file must have where `required`
	 */
	empty?: () => unknown
	/** A file without it, or with something else in its place, is no map (`Map file: ... is missing`) */
	required?: boolean
	/** For a layer: one by corner of the ground (the heights, four bytes each), not by cell */
	perVertex?: boolean
	/** For a list: of things with an id each */
	byId?: boolean
	/** What a file that is wrong in it is told it is, for a layer: `Map file: the ground does not match the size of the map` */
	what?: string
	/** A field kept as plain data only, said where it is not: what the game and the editor keep with a map */
	plain?: boolean
}

/**
 * Every field of a map, in the order its file has them (`format` before them, what the reader does not know of the
 * file before that). `satisfies` checks that none of `GameMap` is left out
 *
 * @internal
 */
export const MAP_FIELDS = [
	{ key: 'name', kind: 'text', written: 'always', empty: () => 'Untitled' },
	{ key: 'description', kind: 'text', written: 'always', empty: () => '' },
	{ key: 'game', kind: 'text', written: 'defined' },
	{ key: 'width', kind: 'number', written: 'always', required: true },
	{ key: 'depth', kind: 'number', written: 'always', required: true },
	{ key: 'cliffHeight', kind: 'number', written: 'always', empty: () => 3 },
	{ key: 'ground', kind: 'layer', written: 'always', required: true, perVertex: true, what: 'the ground' },
	{ key: 'levels', kind: 'layer', written: 'always', required: true, what: 'the levels' },
	{ key: 'ramps', kind: 'layer', written: 'always', required: true, what: 'the ramps' },
	{ key: 'water', kind: 'layer', written: 'always', required: true, what: 'the water' },
	{ key: 'tiles', kind: 'layer', written: 'always', required: true, what: 'the paint' },
	{ key: 'cells', kind: 'layers', written: 'filled' },
	{ key: 'pathing', kind: 'mask', written: 'filled', what: 'what is kept off cells' },
	{ key: 'tileset', kind: 'names', written: 'always', required: true, what: 'the tileset' },
	{ key: 'players', kind: 'list', written: 'always', required: true, byId: true },
	{ key: 'objects', kind: 'list', written: 'always', required: true, byId: true },
	{ key: 'camps', kind: 'list', written: 'always', required: true, byId: true },
	{ key: 'regions', kind: 'list', written: 'filled', byId: true, empty: () => [] },
	{ key: 'points', kind: 'list', written: 'filled', byId: true, empty: () => [] },
	{ key: 'paths', kind: 'list', written: 'filled', byId: true, empty: () => [] },
	{ key: 'doodads', kind: 'list', written: 'filled', byId: true, empty: () => [] },
	{ key: 'cameras', kind: 'list', written: 'filled', byId: true, empty: () => [] },
	{ key: 'randomGroups', kind: 'list', written: 'filled' },
	{ key: 'itemTables', kind: 'list', written: 'filled' },
	{ key: 'forces', kind: 'list', written: 'filled' },
	{ key: 'races', kind: 'names', written: 'filled' },
	{ key: 'author', kind: 'text', written: 'filled' },
	{ key: 'silence', kind: 'names', written: 'filled' },
	{ key: 'meantFor', kind: 'text', written: 'filled' },
	{ key: 'explored', kind: 'boolean', written: 'defined' },
	{ key: 'loading', kind: 'text', written: 'filled' },
	{ key: 'preview', kind: 'text', written: 'filled' },
	{ key: 'environment', kind: 'object', written: 'filled' },
	{ key: 'definitions', kind: 'object', written: 'filled', plain: true },
	{ key: 'generated', kind: 'object', written: 'defined' },
	{ key: 'day', kind: 'object', written: 'filled' },
	{ key: 'bounds', kind: 'object', written: 'defined' },
	{ key: 'data', kind: 'object', written: 'filled', empty: () => ({}), plain: true },
	{ key: 'editor', kind: 'object', written: 'filled', plain: true }
] as const satisfies readonly MapFieldSpec[]

/** The keys of `GameMap` the table has, and those it has not: none but what the reader keeps of the file (`extra`) */
type Missing = Exclude<keyof GameMap, (typeof MAP_FIELDS)[number]['key'] | 'extra'>
// a field of GameMap the table does not have is a type error here
const everyField: [Missing] extends [never] ? true : Missing = true
void everyField

/** The fields as specs, for what walks them */
export const MAP_FIELD_SPECS: readonly MapFieldSpec[] = MAP_FIELDS

/** What a reader of this format knows in a file: `format` and every field. The rest is carried along (`GameMap.extra`) */
export const KNOWN: ReadonlySet<string> = new Set(['format', ...MAP_FIELDS.map((field) => field.key)])

/** The fields of a kind */
export const fieldsOf = (...kinds: MapFieldKind[]): readonly MapFieldSpec[] => MAP_FIELD_SPECS.filter((field) => kinds.includes(field.kind))

/** The lists of things with ids: merged thing by thing (`mergeMaps`), an entry to a line (`mapText`) */
export const BY_ID: readonly string[] = MAP_FIELD_SPECS.filter((field) => field.byId).map((field) => field.key)

/** The layers of the ground every map has: merged cell by cell (`mergeMaps`), a row to a line (`mapText`) */
export const LAYERS: readonly ('ground' | 'levels' | 'ramps' | 'water' | 'tiles')[] = fieldsOf('layer').map(
	(field) => field.key as 'ground' | 'levels' | 'ramps' | 'water' | 'tiles'
)
