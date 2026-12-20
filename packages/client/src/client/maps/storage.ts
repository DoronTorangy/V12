import { type KeptStorage, pageStorage } from '#client/client/storage'
import { errorFields, type GameMap, mapFileStem, mapText, parseMap, serializeMap } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import { indexedStore } from '#client/client/store'

/**
 * A map kept in the browser
 *
 * @beta
 */
export interface StoredMap {
	/** The map's id among those kept in the browser */
	id: string
	/** The map's name, as a list of maps shows it */
	name: string
	/** The map's width in cells */
	width: number
	/** The map's depth in cells */
	depth: number
	/** Milliseconds since 1970 */
	saved: number
	/** The map file of the project it is a copy of, by name: where saving it goes, while developing */
	file?: string
	/** A small picture of it, as it was saved: what the list of maps shows, with nothing to draw */
	preview?: string
}

const INDEX = 'maps'
const key = (id: string) => `map:${id}`

function readIndex(storage: KeptStorage): StoredMap[] {
	try {
		const list = JSON.parse(storage.read(INDEX) ?? '[]')
		return Array.isArray(list) ? list : []
	} catch {
		return []
	}
}

/**
 * Maps kept in this browser, the last saved first
 *
 * @beta
 */
export function listMaps(storage: KeptStorage = pageStorage): StoredMap[] {
	return readIndex(storage).sort((a, b) => b.saved - a.saved)
}

/**
 * The maps themselves, in IndexedDB: a large map is megabytes, and `localStorage` holds about five for the whole page.
 * The list of them (names, sizes, small pictures) stays in `localStorage`, read at once
 */
const bodiesOf = (storage: KeptStorage) => indexedStore<{ id: string; map: unknown }>('editor-maps', 'maps', undefined, storage)

/** A map kept the old way, in `localStorage`, moved into IndexedDB: where it takes no room from the rest */
async function moveOldMap(id: string, storage: KeptStorage): Promise<unknown> {
	const text = storage.read(key(id))
	if (!text) return undefined
	const data: unknown = JSON.parse(text)
	await bodiesOf(storage).write({ id, map: data })
	storage.keep(key(id), null)
	return data
}

/**
 * Moves every map still kept the old way (`localStorage`) into IndexedDB, freeing `localStorage` for the rest. Done
 * once as the editor opens; nothing when there is none
 *
 * @beta
 */
export async function moveOldMaps(storage: KeptStorage = pageStorage): Promise<number> {
	let moved = 0
	for (const stored of readIndex(storage)) {
		try {
			if ((await moveOldMap(stored.id, storage)) !== undefined) moved++
		} catch (error) {
			clientLog.error('editor', 'a map kept in the browser could not be moved', { error: errorFields(error) })
		}
	}
	return moved
}

/**
 * A map kept in this browser, by its id (`saveMap`): nothing for one that is not there, or cannot be read
 *
 * @beta
 */
export async function loadMap(id: string, storage: KeptStorage = pageStorage): Promise<GameMap | null> {
	try {
		const data = (await bodiesOf(storage).read(id))?.map ?? (await moveOldMap(id, storage))
		return data ? parseMap(data) : null
	} catch (error) {
		clientLog.error('editor', 'a map kept in the browser could not be read', { error: errorFields(error) })
		return null
	}
}

/** Maps read ahead, for what is made at once with one (the editor, opened on a map kept in the browser) */
const prepared = new Map<string, GameMap>()

/**
 * Reads a map ahead, to be taken at once by `preparedMap`
 *
 * @beta
 */
export async function prepareMap(id: string, storage: KeptStorage = pageStorage): Promise<void> {
	const map = await loadMap(id, storage)
	if (map) prepared.set(id, map)
}

/**
 * A map read ahead (`prepareMap`), once
 *
 * @beta
 */
export function preparedMap(id: string): GameMap | null {
	const map = prepared.get(id) ?? null
	prepared.delete(id)
	return map
}

/**
 * What the browser keeps about a map, without the map itself
 *
 * @beta
 */
export const storedMap = (id: string, storage: KeptStorage = pageStorage): StoredMap | undefined =>
	readIndex(storage).find((stored) => stored.id === id)

/**
 * Keeps a map in the browser (IndexedDB). Resolves to its id, a new one when it had none. Rejects when the browser has
 * no room. `file` says which map file of the project it is a copy of, if it is one; `preview` is a small picture of it
 * for the list. Each of these keeps under the app's name (`storage`, its runtime's), the page's when left out
 *
 * @beta
 */
export async function saveMap(map: GameMap, id?: string, file?: string, preview?: string, storage: KeptStorage = pageStorage): Promise<string> {
	const mapId = id ?? `m${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
	await bodiesOf(storage).write({ id: mapId, map: serializeMap(map) })
	// (one kept the old way is not kept twice)
	storage.keep(key(mapId), null)
	const entry: StoredMap = {
		id: mapId,
		name: map.name,
		width: map.width,
		depth: map.depth,
		saved: Date.now(),
		...(file && { file }),
		...(preview && { preview })
	}
	localStorage.setItem(storage.key(INDEX), JSON.stringify([...readIndex(storage).filter((stored) => stored.id !== mapId), entry]))
	return mapId
}

/**
 * Forgets a map kept in this browser
 *
 * @beta
 */
export async function deleteMap(id: string, storage: KeptStorage = pageStorage): Promise<void> {
	await bodiesOf(storage).remove(id)
	storage.keep(key(id), null)
	storage.keep(INDEX, JSON.stringify(readIndex(storage).filter((stored) => stored.id !== id)))
}

/**
 * Hands the map to the browser as a file to download, written as a file of a project is: to be read and compared
 *
 * @beta
 */
export function exportMap(map: GameMap): void {
	const blob = new Blob([mapText(map)], { type: 'application/json' })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = `${mapFileStem(map.name)}.vgmap.json`
	link.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Reads a map from a file the player picked. Rejects with what is wrong with it
 *
 * @beta
 */
export async function importMap(file: File): Promise<GameMap> {
	const text = await file.text()
	let data: unknown
	try {
		data = JSON.parse(text)
	} catch {
		throw new Error(`${file.name} is not a map file`)
	}
	return parseMap(data)
}
