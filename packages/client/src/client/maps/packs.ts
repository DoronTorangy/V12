import { errorFields } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import { type KeptStorage, pageStorage } from '#client/client/storage'
import type { MapPack } from '#client/client/assets'

/**
 * The files maps kept in this browser bring with them (`MapPack`), by the id of the map: in IndexedDB, as they are
 * too big for where the maps are kept. A map without files has nothing here
 */

const STORE = 'packs'
/** Drafts of the maps being edited, by `<game>:<map>` (`Draft.key`): kept as each changes, offered again after a crash */
const DRAFTS = 'drafts'
/** A game's prefabs in a built editor, by `<game>:<name>` */
const PREFABS = 'prefabs'
/** The versions of maps kept at each save, by `<game>:<map>:<when>` (`MapVersion`) */
const VERSIONS = 'versions'
const STORES = [STORE, DRAFTS, PREFABS, VERSIONS]

/** The database, with the store of packs in it: made, or added to one that is there without it, at a version up */
function open(storage: KeptStorage, version?: number): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		// the app's own database (`KeptStorage.database`)
		const request = indexedDB.open(storage.database(), version)
		request.onupgradeneeded = () => {
			for (const store of STORES) if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store)
		}
		request.onsuccess = () => {
			const database = request.result
			if (STORES.every((store) => database.objectStoreNames.contains(store))) return resolve(database)
			const next = database.version + 1
			database.close()
			open(storage, next).then(resolve, reject)
		}
		request.onerror = () => reject(request.error)
	})
}

async function run<T>(storage: KeptStorage, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T> {
	const database = await open(storage)
	try {
		return await new Promise<T>((resolve, reject) => {
			const request = work(database.transaction(store, mode).objectStore(store))
			request.onsuccess = () => resolve(request.result)
			request.onerror = () => reject(request.error)
		})
	} finally {
		database.close()
	}
}

/**
 * The files a map kept in this browser brings with it. Empty for one without, or where there is no IndexedDB
 *
 * @beta
 */
export async function loadPack(id: string, storage: KeptStorage = pageStorage): Promise<MapPack> {
	if (typeof indexedDB === 'undefined') return {}
	try {
		return ((await run(storage, 'readonly', (store) => store.get(id))) as MapPack | undefined) ?? {}
	} catch (error) {
		clientLog.error('editor', 'the files a map brings could not be read from the browser', { error: errorFields(error) })
		return {}
	}
}

/**
 * Keeps the files of a map with it, or forgets them when there are none
 *
 * @beta
 */
export async function savePack(id: string, pack: MapPack, storage: KeptStorage = pageStorage): Promise<void> {
	if (typeof indexedDB === 'undefined') return
	if (Object.keys(pack).length) await run(storage, 'readwrite', (store) => store.put(pack, id))
	else await run(storage, 'readwrite', (store) => store.delete(id))
}

export const deletePack = (id: string, storage: KeptStorage = pageStorage): Promise<void> => savePack(id, {}, storage)

/**
 * A draft of a map being edited: the map as it was, which map it is, and when
 *
 * @beta
 */
export interface Draft {
	/**
	 * Which map it is a draft of, among the game's: its project file (`file:<name>`), its place in the browser
	 * (`kept:<id>`), or a map of neither (`new:<id>`, one of each map made). A draft of each is kept
	 */
	key: string
	/** The map's name, as a list of drafts shows it */
	name: string
	/** The map, as its file has it */
	map: unknown
	/** Where the browser keeps it, and the map file of the project it is, when it is either */
	mapId?: string
	/** The path of the file of the project the prefab is saved to, where it is */
	file?: string
	/** The files the map brings with it (a ground made of a picture), as they were: none for a map without */
	pack?: MapPack
	/** Milliseconds since 1970 */
	at: number
}

/**
 * Keeps a draft of a map being edited for a game, in place of the one before of the same map (`Draft.key`): another
 * map's, in another tab, is left as it is
 *
 * @beta
 */
export async function saveDraft(game: string, draft: Draft, storage: KeptStorage = pageStorage): Promise<void> {
	if (typeof indexedDB === 'undefined') return
	await run(storage, 'readwrite', (store) => store.put(draft, `${game}:${draft.key}`), DRAFTS)
}

/**
 * The drafts kept for a game, a map each, the newest first
 *
 * @beta
 */
export async function loadDrafts(game: string, storage: KeptStorage = pageStorage): Promise<Draft[]> {
	if (typeof indexedDB === 'undefined') return []
	try {
		// the keys of the game's: `<game>:` up to the character after the colon
		const range = IDBKeyRange.bound(`${game}:`, `${game};`, false, true)
		const drafts = (await run(storage, 'readonly', (store) => store.getAll(range), DRAFTS)) as Draft[]
		return drafts.sort((a, b) => b.at - a.at)
	} catch {
		return []
	}
}

/**
 * Forgets the draft of a map of a game (`Draft.key`): the map was saved, or the draft was turned down
 *
 * @beta
 */
export async function clearDraft(game: string, key: string, storage: KeptStorage = pageStorage): Promise<void> {
	if (typeof indexedDB === 'undefined') return
	await run(storage, 'readwrite', (store) => store.delete(`${game}:${key}`), DRAFTS)
}

/**
 * The prefabs kept in this browser for a game, by name (see `Clip`)
 *
 * @beta
 */
export async function loadBrowserPrefabs(game: string, storage: KeptStorage = pageStorage): Promise<Record<string, unknown>> {
	if (typeof indexedDB === 'undefined') return {}
	try {
		const keys = (await run(storage, 'readonly', (store) => store.getAllKeys(), PREFABS)) as string[]
		const out: Record<string, unknown> = {}
		for (const key of keys.filter((key) => key.startsWith(`${game}:`)))
			out[key.slice(game.length + 1)] = await run(storage, 'readonly', (store) => store.get(key), PREFABS)
		return out
	} catch {
		return {}
	}
}

/**
 * Deletes a prefab kept in the browser for a game, by its name; does nothing where there is no IndexedDB
 *
 * @beta
 */
export async function deleteBrowserPrefab(game: string, name: string, storage: KeptStorage = pageStorage): Promise<void> {
	if (typeof indexedDB === 'undefined') return
	await run(storage, 'readwrite', (store) => store.delete(`${game}:${name}`), PREFABS)
}

/**
 * Saves a prefab's clip in the browser for a game under its name, replacing one of that name; does nothing where there is no IndexedDB
 *
 * @beta
 */
export async function saveBrowserPrefab(game: string, name: string, clip: unknown, storage: KeptStorage = pageStorage): Promise<void> {
	if (typeof indexedDB === 'undefined') return
	await run(storage, 'readwrite', (store) => store.put(clip, `${game}:${name}`), PREFABS)
}

/**
 * How many versions of a map are kept (`saveMapVersion`): the oldest go past these
 *
 * @beta
 */
export const MAP_VERSIONS = 20

/**
 * A version of a map, kept as it was saved (campaign plan EQ15): its file's text gzipped, which map it is, and when
 *
 * @beta
 */
export interface MapVersion {
	/** Which map it is a version of, among the game's: as a draft says it (`Draft.key`: `file:<name>`, `kept:<id>`) */
	key: string
	/** The map's name as it was saved, as a list of versions shows it */
	name: string
	/** Milliseconds since 1970: when it was saved */
	at: number
	/** How big the map's file was, in bytes */
	size: number
	/** How big it is kept, gzipped, in bytes */
	kept: number
	/** The map's file, gzipped (`mapVersionText` reads it) */
	bytes: Uint8Array
}

/** Where a version is kept: its map's key and when, the time padded so that the keys sort as the times do */
const versionKey = (game: string, key: string, at: number) => `${game}:${key}:${String(at).padStart(16, '0')}`

/** Text gzipped, and back (`CompressionStream`: the browser's, Node's) */
async function gzip(text: string): Promise<Uint8Array> {
	const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
	return new Uint8Array(await new Response(stream).arrayBuffer())
}
async function gunzip(bytes: Uint8Array): Promise<string> {
	return new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

/**
 * The text of a version's map file, as it was saved
 *
 * @beta
 */
export const mapVersionText = (version: MapVersion): Promise<string> => gunzip(version.bytes)

/**
 * The versions kept of a map of a game (`MapVersion.key`), the newest first. None where there is no IndexedDB
 *
 * @beta
 */
export async function loadMapVersions(game: string, key: string, storage: KeptStorage = pageStorage): Promise<MapVersion[]> {
	if (typeof indexedDB === 'undefined') return []
	try {
		const range = IDBKeyRange.bound(`${game}:${key}:`, `${game}:${key};`, false, true)
		const versions = (await run(storage, 'readonly', (store) => store.getAll(range), VERSIONS)) as MapVersion[]
		return versions.sort((a, b) => b.at - a.at)
	} catch (error) {
		clientLog.error('editor', 'the versions of a map could not be read from the browser', { error: errorFields(error) })
		return []
	}
}

/**
 * Keeps a version of a map as it was saved: its file's text, gzipped, beside the ones before, the oldest past `keep`
 * (`MAP_VERSIONS`) forgotten. Nothing is kept where the newest is the same text. Gives back what was kept, or nothing
 *
 * @beta
 */
export async function saveMapVersion(
	game: string,
	version: { key: string; name: string; text: string; at?: number },
	storage: KeptStorage = pageStorage,
	keep = MAP_VERSIONS
): Promise<MapVersion | undefined> {
	if (typeof indexedDB === 'undefined') return undefined
	const before = await loadMapVersions(game, version.key, storage)
	if (before[0] && (await mapVersionText(before[0])) === version.text) return undefined
	const bytes = await gzip(version.text)
	const at = Math.max(version.at ?? Date.now(), (before[0]?.at ?? 0) + 1)
	const kept: MapVersion = {
		key: version.key,
		name: version.name,
		at,
		size: new TextEncoder().encode(version.text).length,
		kept: bytes.length,
		bytes
	}
	await run(storage, 'readwrite', (store) => store.put(kept, versionKey(game, version.key, at)), VERSIONS)
	for (const old of before.slice(Math.max(0, keep - 1))) await deleteMapVersion(game, old, storage)
	return kept
}

/**
 * Forgets a version of a map
 *
 * @beta
 */
export async function deleteMapVersion(game: string, version: Pick<MapVersion, 'key' | 'at'>, storage: KeptStorage = pageStorage): Promise<void> {
	if (typeof indexedDB === 'undefined') return
	await run(storage, 'readwrite', (store) => store.delete(versionKey(game, version.key, version.at)), VERSIONS)
}
