import type { GameData } from '../gameData'
/*
 * A map as its file: written, read, brought up from an older format, copied (design review E8a: `map.ts` in parts)
 */
import { packBytes, unpackBytes } from '../bytes'
import type { GeneratedWith } from '../generate'
import { plain } from '../plain'
import { LEGACY_TILESET, MAX_TILES } from '../tiles'
import type { MapEnvironment } from './look'
import { KNOWN, MAP_FIELD_SPECS, type MapFieldSpec } from './schema'
import {
	type CellRect,
	type GameMap,
	MAP_FORMAT,
	MAX_MAP_SIZE,
	MIN_MAP_SIZE,
	type MapCamera,
	type MapCamp,
	type MapDay,
	type MapDoodad,
	type MapForce,
	type MapItemTable,
	type MapObject,
	type MapPath,
	type MapPlayer,
	type MapPoint,
	type MapRandomGroup,
	type MapRegion
} from './types'

// ---- files

/**
 * A map the way it is written to a file: JSON, with the layers packed
 *
 * @beta
 */
export interface MapFile {
	/** The file format's version (`MAP_FORMAT` when written), which the reader brings older files up from */
	format: number
	/** The map's name (`GameMap.name`) */
	name: string
	/** The map's description (`GameMap.description`) */
	description: string
	/** The game the map was made for, by the id of its module (`GameMap.game`); any game when left out */
	game?: string
	/** The map's width in cells */
	width: number
	/** The map's depth in cells */
	depth: number
	/** How much higher a level stands than the one below (`GameMap.cliffHeight`) */
	cliffHeight: number
	/**
	 * The layers of the ground, a line of text for each row (since format 3: before, one line for the whole layer): two
	 * people who change different rows change different lines, which git merges. The heights by corner, a row of the
	 * corners along x for each z; the rest by cell, a row of cells for each z
	 */
	ground: string[]
	/** The cliff levels, a line of text per row of cells (`GameMap.levels`) */
	levels: string[]
	/** The ramp flags, a line of text per row of cells (`GameMap.ramps`) */
	ramps: string[]
	/** The water layer, a line of text per row of cells (`GameMap.water`) */
	water: string[]
	/** The paint layer, a line of text per row of cells (`GameMap.tiles`) */
	tiles: string[]
	/** The game's layers of cells (`GameMap.cells`), by id, a line of text for each row as the layers above. Left out for none */
	cells?: Record<string, string[]>
	/** What is kept off cells by hand (`GameMap.pathing`), a line of text for each row as the layers above. Left out for none */
	pathing?: string[]
	/** See `GameMap.tileset`. Since format 2 */
	tileset: string[]
	/** The players who can take part (`GameMap.players`) */
	players: MapPlayer[]
	/** What stands on the map when the game begins (`GameMap.objects`) */
	objects: MapObject[]
	/** The creeps that guard spots (`GameMap.camps`) */
	camps: MapCamp[]
	/** Left out when there are none, as files made before regions were have none */
	regions?: MapRegion[]
	/** Left out when there are none */
	points?: MapPoint[]
	/** The named lines of the map (`GameMap.paths`); left out when there are none */
	paths?: MapPath[]
	/** The scenery of the map (`GameMap.doodads`); left out when there are none */
	doodads?: MapDoodad[]
	/** The saved views of the map (`GameMap.cameras`); left out when there are none */
	cameras?: MapCamera[]
	/** The groups that placed things can be drawn from (`GameMap.randomGroups`) */
	randomGroups?: MapRandomGroup[]
	/** The tables of what drops when something dies (`GameMap.itemTables`) */
	itemTables?: MapItemTable[]
	/** The map's own definitions (`GameMap.definitions`) */
	definitions?: GameData
	/** The map's teams, named (`GameMap.forces`) */
	forces?: MapForce[]
	/** The races a lobby offers on the map, by id (`GameMap.races`) */
	races?: string[]
	/** Who made the map (`GameMap.author`) */
	author?: string
	/** The map's checks it does not want, by their rules' ids (`GameMap.silence`) */
	silence?: string[]
	/** Who the map is for, as lists show it (`GameMap.meantFor`) */
	meantFor?: string
	/** Whether the whole map starts explored (`GameMap.explored`) */
	explored?: boolean
	/** What the loading screen says (`GameMap.loading`) */
	loading?: string
	/** A small picture of the map as a data URL, for lists of maps (`GameMap.preview`) */
	preview?: string
	/** What the map looks like beyond its ground: its water, light, sky (`GameMap.environment`) */
	environment?: MapEnvironment
	/** The hour the game starts at and whether it moves (`GameMap.day`) */
	day?: MapDay
	/** How the map was made when a generator made it: the seed and options (`GameMap.generated`) */
	generated?: GeneratedWith
	/** The part of the map play happens in, in cells (`GameMap.bounds`) */
	bounds?: CellRect
	/** Left out when the game keeps nothing with the map */
	data?: Record<string, unknown>
	/** Left out when the editor keeps nothing with the map */
	editor?: Record<string, unknown>
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/**
 * Brings a file of one format up to the next
 *
 * @beta
 */
export type MapMigration = (file: Record<string, unknown>) => Record<string, unknown>

/** The steps from each format to the one after it, by the format they start from */
const MIGRATIONS: Record<number, MapMigration> = {
	// format 2 says which tile each index of the paint is. Before, the index was into the client's own list
	1: (file) => ({ ...file, tileset: [...LEGACY_TILESET] }),
	// format 3 writes each layer of the ground a row to a line, for git to merge. Before, a layer was one line
	2: (file) => {
		const width = Number(file.width)
		const depth = Number(file.depth)
		const split = (key: string, count: number, bytes: number) => {
			const packed = file[key]
			const whole = typeof packed === 'string' ? unpackBytes(packed, count * bytes) : undefined
			// what does not match is left for the reader to say so
			return whole ? rowsOf(whole, bytes) : packed
		}
		return {
			...file,
			ground: split('ground', depth + 1, (width + 1) * 4),
			levels: split('levels', depth, width),
			ramps: split('ramps', depth, width),
			water: split('water', depth, width),
			tiles: split('tiles', depth, width)
		}
	}
}

/** The layers of cells of a map with anything in them, as the file has them: none when there are none */
function mapCells(map: GameMap): Record<string, string[]> | undefined {
	const layers = Object.entries(map.cells ?? {}).filter(([, cells]) => cells.some((value) => value !== 0))
	return layers.length
		? Object.fromEntries(layers.sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, cells]) => [id, rowsOf(cells, map.width)]))
		: undefined
}

/** Bytes as a line of text for each row of `bytes` of them */
function rowsOf(bytes: Uint8Array, row: number): string[] {
	const lines: string[] = []
	for (let at = 0; at < bytes.length; at += row) lines.push(pack(bytes.subarray(at, at + row)))
	return lines
}

/**
 * A map file brought up to the format this reader knows, step by step. Throws for what is not a map file, and for
 * one of a newer format: what changed in it cannot be known here. `to` and `steps` are the reader's own when left out
 *
 * @beta
 */
export function migrateMap(data: unknown, to: number = MAP_FORMAT, steps: Record<number, MapMigration> = MIGRATIONS): Record<string, unknown> {
	if (!isObject(data)) throw new Error('Map file: not a map')
	let file = data
	const format = file.format
	if (typeof format !== 'number' || !Number.isInteger(format) || format < 1)
		throw new Error(`Map file: format ${String(format)} is not one this game reads`)
	if (format > to) throw new Error(`Map file: format ${format} is newer than this game reads (${to}): it was saved by a newer version of the editor`)
	for (let from = format; from < to; from++) {
		const step = steps[from]
		if (!step) throw new Error(`Map file: there is no way from format ${from} to ${from + 1}`)
		file = { ...step(file), format: from + 1 }
	}
	return file
}

const pack = packBytes

function unpack(text: string, length: number, what: string): Uint8Array {
	const bytes = unpackBytes(text, length)
	if (!bytes) throw new Error(`Map file: ${what} does not match the size of the map`)
	return bytes
}

/** Whether a value holds anything: text not empty, a list or an object with something in it, a layer with a cell set */
function filled(value: unknown): boolean {
	if (value === undefined || value === null || value === '' || value === false) return false
	if (value instanceof Uint8Array) return value.some((each) => each !== 0)
	if (Array.isArray(value)) return value.length > 0
	if (typeof value === 'object') return Object.keys(value).length > 0
	return true
}

/** The bytes of a layer, and how many to a row: the heights by corner (four bytes each), the rest by cell */
function layerBytes(map: GameMap, field: MapFieldSpec, layer: Float32Array | Uint8Array): { bytes: Uint8Array; row: number } {
	return field.perVertex
		? { bytes: new Uint8Array(layer.buffer, layer.byteOffset, layer.byteLength), row: (map.width + 1) * 4 }
		: { bytes: layer as Uint8Array, row: map.width }
}

/** A field as its file has it, or none where the file leaves it out (`MapFieldSpec.written`) */
function written(map: GameMap, field: MapFieldSpec): unknown {
	const value = map[field.key] as unknown
	if (field.written === 'defined' && value === undefined) return undefined
	if (field.kind === 'layers') return mapCells(map)
	if (field.written === 'filled' && !filled(value)) return undefined
	switch (field.kind) {
		case 'layer':
		case 'mask': {
			const { bytes, row } = layerBytes(map, field, value as Float32Array | Uint8Array)
			return rowsOf(bytes, row)
		}
		case 'names':
			// a list of names asked only where it holds any is a copy; the tileset is the map's own
			return field.written === 'filled' ? [...(value as string[])] : value
		case 'object':
			return field.plain ? plain(value, field.key, 'Map', 'keep numbers, text, lists and plain objects with a map') : value
		default:
			return value
	}
}

/**
 * A map as its file. Throws when what the game keeps with it (`data`) is not plain data, saying where
 *
 * @beta
 */
export function serializeMap(map: GameMap): MapFile {
	// first, so that nothing in it stands in for what this reader does know
	const file: Record<string, unknown> = { ...map.extra, format: MAP_FORMAT }
	for (const field of MAP_FIELD_SPECS) {
		const value = written(map, field)
		// plain data that comes to nothing is left out, as an empty object is
		if (value === undefined || (field.kind === 'object' && field.written === 'filled' && !filled(value))) continue
		file[field.key] = value
	}
	return file as unknown as MapFile
}

/**
 * The maps of map files, by the name of each file without its folder and `.vgmap.json`: `./maps/field.vgmap.json` is
 * `field`. The files by their paths, read (`parseMap`): imported one by one, or Vite's
 * `import.meta.glob('./maps/*.vgmap.json', { eager: true, import: 'default' })` where only a page reads them
 *
 *     export const maps = mapsFrom({ './maps/field.vgmap.json': field, './maps/hills.vgmap.json': hills })
 *
 * Given what loads each file in place of the file (`import.meta.glob('./maps/*.vgmap.json', { import: 'default' })`, not
 * `eager`; or `() => import('./field.vgmap.json')`), nothing is fetched or read until a map is asked for: the result is
 * then `LazyMaps`, each a function giving the map (a promise), and the page carries one chunk a map. `appScenes` takes
 * both
 *
 *     export const maps = mapsFrom(import.meta.glob('./maps/*.vgmap.json', { import: 'default' }))
 *     const field = await maps.field()
 *
 * Throws for two files of one name, for files some given and some loaded, and with the path of a file that cannot be read
 *
 * @public
 */
export function mapsFrom(files: Readonly<Record<string, () => unknown>>): LazyMaps
/**
 * The maps of map files given whole, read at once (see above for loaders)
 *
 * @public
 */
export function mapsFrom(files: Readonly<Record<string, unknown>>): Record<string, GameMap>
export function mapsFrom(files: Readonly<Record<string, unknown>>): Record<string, GameMap> | LazyMaps {
	const entries = Object.entries(files)
	const lazy = typeof entries[0]?.[1] === 'function'
	const maps: Record<string, GameMap | (() => Promise<GameMap>)> = {}
	for (const [path, file] of entries) {
		const name = mapFileName(path)
		if (name in maps) throw new Error(`mapsFrom: two files are named "${name}"`)
		if ((typeof file === 'function') !== lazy) throw new Error('mapsFrom: some files are given and some loaded: give them all one way')
		const read = (loaded: unknown): GameMap => {
			try {
				return parseMap(mapFileOf(loaded))
			} catch (error) {
				throw new Error(`${path}: ${(error as Error).message}`)
			}
		}
		let loading: Promise<GameMap> | undefined
		// read when asked, once; a file that failed is tried again the next time
		maps[name] = lazy
			? () => (loading ??= (async () => read(await (file as () => unknown)()))().catch((error) => ((loading = undefined), Promise.reject(error))))
			: read(file)
	}
	return maps as Record<string, GameMap> | LazyMaps
}

/**
 * The maps of a game, each read as it is asked for (`mapsFrom` given loaders): a function giving the map, a promise. A
 * map is read (`parseMap`) once, when first asked; the next ask gets the same map, which a game copies before it changes
 * anything (`structuredClone`)
 *
 * @beta
 */
export type LazyMaps = Readonly<Record<string, () => Promise<GameMap>>>

/** The name of a map file: its path without the folder and `.vgmap.json` */
function mapFileName(path: string): string {
	return (path.split('/').pop() ?? path).replace(/\.vgmap\.json$|\.json$/, '')
}

/** What a loader gave: the file itself, or a module whose default is the file (a lazy glob without `import: 'default'`) */
function mapFileOf(loaded: unknown): unknown {
	return isObject(loaded) && !Array.isArray(loaded) && !('format' in loaded) && 'default' in loaded ? loaded.default : loaded
}

/**
 * Reads a map file, of this format or an older one. Throws with what is wrong with it
 *
 * @public
 */
export function parseMap(file: unknown): GameMap {
	const data = migrateMap(file)
	const width = Number(data.width)
	const depth = Number(data.depth)
	const inRange = (size: number) => Number.isInteger(size) && size >= MIN_MAP_SIZE && size <= MAX_MAP_SIZE
	if (!inRange(width) || !inRange(depth)) {
		throw new Error(`Map file: the size is out of range, between ${MIN_MAP_SIZE} and ${MAX_MAP_SIZE} cells each way`)
	}
	/** A layer of the ground as its rows have it, back in one piece: `bytes` to a row */
	const rows = (lines: unknown, count: number, bytes: number, what: string) => {
		if (!Array.isArray(lines) || lines.length !== count || lines.some((line) => typeof line !== 'string'))
			throw new Error(`Map file: ${what} does not match the size of the map`)
		const whole = new Uint8Array(count * bytes)
		lines.forEach((line: string, row) => whole.set(unpack(line, bytes, what), row * bytes))
		return whole
	}
	const layer = (field: MapFieldSpec, lines: unknown, what = field.what ?? field.key) =>
		field.perVertex ? new Float32Array(rows(lines, depth + 1, (width + 1) * 4, what).buffer) : rows(lines, depth, width, what)
	/** A list's entries, each an object, with an id where the list is of things with ids (`byId`) */
	const entries = (field: MapFieldSpec, list: unknown[]) => {
		list.forEach((entry, at) => {
			if (!isObject(entry) || Array.isArray(entry)) throw new Error(`Map file: ${field.key}[${at}] is not an object`)
			if (field.byId && !Number.isFinite((entry as { id?: unknown }).id)) throw new Error(`Map file: ${field.key}[${at}] has no id`)
		})
		return list
	}
	const map: Record<string, unknown> = {}
	for (const field of MAP_FIELD_SPECS) {
		const value = data[field.key]
		let read: unknown
		switch (field.kind) {
			case 'text':
				read = typeof value === 'string' ? value : undefined
				break
			case 'number':
				read = field.key === 'width' ? width : field.key === 'depth' ? depth : Number(value) || undefined
				break
			case 'boolean':
				read = typeof value === 'boolean' ? value : undefined
				break
			case 'layer':
				read = layer(field, value)
				break
			case 'mask':
				read = value === undefined ? undefined : layer(field, value)
				break
			case 'layers':
				read = isObject(value) ? Object.fromEntries(Object.keys(value).map((id) => [id, layer(field, value[id], `the cells of ${id}`)])) : undefined
				break
			case 'names':
				if (field.required) {
					if (!Array.isArray(value)) throw new Error(`Map file: ${field.key} is missing`)
					if (value.length > MAX_TILES || value.some((id) => typeof id !== 'string'))
						throw new Error('Map file: the tileset is not a list of tile names')
					read = value
				} else read = Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : undefined
				break
			case 'list':
				if (field.required && !Array.isArray(value)) throw new Error(`Map file: ${field.key} is missing`)
				read = Array.isArray(value) ? entries(field, value) : undefined
				break
			case 'object':
				read = isObject(value) && !(field.plain && Array.isArray(value)) ? value : undefined
				break
		}
		if (read === undefined) read = field.empty?.()
		if (read !== undefined) map[field.key] = read
	}
	// a thing placed is as big as its type unless the file says otherwise
	map.objects = (map.objects as MapObject[]).map((object) => ({ ...object, scale: object.scale ?? 1 }))
	const extra = Object.fromEntries(Object.entries(data).filter(([key]) => !KNOWN.has(key)))
	if (Object.keys(extra).length > 0) map.extra = extra
	return map as unknown as GameMap
}

/** A copy of a field's value that shares nothing with it */
function copied(field: MapFieldSpec, value: unknown): unknown {
	switch (field.kind) {
		case 'layer':
		case 'mask':
			return (value as Uint8Array | Float32Array).slice()
		case 'layers':
			return Object.fromEntries(Object.entries(value as Record<string, Uint8Array>).map(([id, cells]) => [id, cells.slice()]))
		case 'names':
			return [...(value as string[])]
		case 'list':
		case 'object':
			return structuredClone(value)
		default:
			return value
	}
}

/**
 * A copy that shares nothing with the original
 *
 * @beta
 */
export function cloneMap(map: GameMap): GameMap {
	const copy: Record<string, unknown> = { ...map }
	for (const field of MAP_FIELD_SPECS) {
		const value = map[field.key] as unknown
		if (value !== undefined) copy[field.key] = copied(field, value)
	}
	return copy as unknown as GameMap
}

/**
 * The map without what its editor keeps of its own (`GameMap.editor`): what a game is given to play. The very map
 * where it has none
 *
 * @beta
 */
export function withoutEditor(map: GameMap): GameMap {
	if (!map.editor) return map
	const { editor: _, ...rest } = map
	return rest
}
