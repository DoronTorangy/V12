/*
 * What this page keeps in the browser, all of it, and taking it away (the editor's Storage in this browser): every
 * IndexedDB database of the page's address (not only the game's), its stores and records with how big each is, the
 * Cache Storage (the files a game keeps between visits), `localStorage`, and how much of what the browser allows
 * that is. Sizes are worked out from what is kept: close, not to the byte.
 */

/**
 * How much the browser says the page keeps, and how much it may (`navigator.storage.estimate`). Nothing where it does
 * not say
 *
 * @beta
 */
export async function storageUsage(): Promise<{ used: number; quota: number; persisted: boolean } | undefined> {
	if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return undefined
	const { usage = 0, quota = 0 } = await navigator.storage.estimate()
	const persisted = (await navigator.storage.persisted?.()) ?? false
	return { used: usage, quota, persisted }
}

/**
 * About how many bytes a value takes: what files and pictures hold, text two bytes a character, the rest as it is
 *
 * @beta
 */
export function sizeOf(value: unknown, seen = new Set<object>()): number {
	if (value === null || value === undefined) return 0
	if (typeof value === 'string') return value.length * 2
	if (typeof value === 'number') return 8
	if (typeof value === 'boolean') return 4
	if (typeof value !== 'object') return 0
	if (seen.has(value)) return 0
	seen.add(value)
	if (typeof Blob !== 'undefined' && value instanceof Blob) return value.size
	if (value instanceof ArrayBuffer) return value.byteLength
	if (ArrayBuffer.isView(value)) return value.byteLength
	if (value instanceof Map) {
		let total = 0
		for (const [key, each] of value) total += sizeOf(key, seen) + sizeOf(each, seen)
		return total
	}
	let total = 0
	for (const [key, each] of Object.entries(value)) total += key.length * 2 + sizeOf(each, seen)
	return total
}

/**
 * A store of an IndexedDB database: how many records and about how big
 *
 * @beta
 */
export interface StoredTable {
	/** The store's name in its database */
	name: string
	/** How many records the store holds */
	records: number
	/** About how many bytes the records take */
	bytes: number
}

/**
 * An IndexedDB database of the page, with its stores
 *
 * @beta
 */
export interface StoredDatabase {
	/** The database's name */
	name: string
	/** The database's version number */
	version: number
	/** Its stores, each with its record count and size */
	stores: StoredTable[]
	/** About how many bytes all its stores take */
	bytes: number
}

/**
 * A record of a store: its key, about how big, and what it is at a glance (`what`: its name or id, the kind of value)
 *
 * @beta
 */
export interface StoredRecord {
	/** The record's key in its store */
	key: IDBValidKey
	/** About how many bytes the record takes */
	bytes: number
	/** A short account of the record: its name or id, or the kind of its value */
	what: string
}

const openDatabase = (name: string): Promise<IDBDatabase> =>
	new Promise((resolve, reject) => {
		const request = indexedDB.open(name)
		// a database that was not there is not made here: it is taken away again
		request.onupgradeneeded = () => request.transaction?.abort()
		request.onsuccess = () => resolve(request.result)
		request.onerror = () => reject(request.error)
	})

const done = <T>(request: IDBRequest<T>): Promise<T> =>
	new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result)
		request.onerror = () => reject(request.error)
	})

/** Walks the records of a store, each given to `each` with its key */
async function walk(database: IDBDatabase, store: string, each: (key: IDBValidKey, value: unknown) => void): Promise<void> {
	const request = database.transaction(store, 'readonly').objectStore(store).openCursor()
	await new Promise<void>((resolve, reject) => {
		request.onsuccess = () => {
			const cursor = request.result
			if (!cursor) return resolve()
			each(cursor.primaryKey, cursor.value)
			cursor.continue()
		}
		request.onerror = () => reject(request.error)
	})
}

/**
 * Every IndexedDB database of the page, its stores, how many records and about how big. Each record is read to be
 * weighed: a database of many large files takes a moment
 *
 * @beta
 */
export async function listDatabases(): Promise<StoredDatabase[]> {
	if (typeof indexedDB === 'undefined' || !indexedDB.databases) return []
	const out: StoredDatabase[] = []
	for (const info of await indexedDB.databases()) {
		if (!info.name) continue
		const database = await openDatabase(info.name)
		try {
			const stores: StoredTable[] = []
			for (const name of Array.from(database.objectStoreNames)) {
				let records = 0
				let bytes = 0
				await walk(database, name, (key, value) => {
					records++
					bytes += sizeOf(key) + sizeOf(value)
				})
				stores.push({ name, records, bytes })
			}
			out.push({ name: info.name, version: database.version, stores, bytes: stores.reduce((sum, store) => sum + store.bytes, 0) })
		} finally {
			database.close()
		}
	}
	return out.sort((a, b) => b.bytes - a.bytes)
}

/** What a record is at a glance: its name or id, else the kind of value */
const whatOf = (value: unknown): string => {
	if (value && typeof value === 'object') {
		const named = value as { name?: unknown; id?: unknown; title?: unknown }
		for (const key of ['name', 'title', 'id'] as const) if (typeof named[key] === 'string') return named[key] as string
		if (typeof Blob !== 'undefined' && value instanceof Blob) return value.type || 'a file'
		if (Array.isArray(value)) return `a list of ${value.length}`
		return 'a record'
	}
	return typeof value
}

/**
 * The records of a store of a database, the biggest first
 *
 * @beta
 */
export async function listRecords(databaseName: string, store: string): Promise<StoredRecord[]> {
	const database = await openDatabase(databaseName)
	try {
		const records: StoredRecord[] = []
		await walk(database, store, (key, value) => records.push({ key, bytes: sizeOf(key) + sizeOf(value), what: whatOf(value) }))
		return records.sort((a, b) => b.bytes - a.bytes)
	} finally {
		database.close()
	}
}

/**
 * A record's value, to look at
 *
 * @beta
 */
export async function readRecord(databaseName: string, store: string, key: IDBValidKey): Promise<unknown> {
	const database = await openDatabase(databaseName)
	try {
		return await done(database.transaction(store, 'readonly').objectStore(store).get(key))
	} finally {
		database.close()
	}
}

/**
 * Takes records away from a store, by their keys; all of them when no keys are given
 *
 * @beta
 */
export async function deleteRecords(databaseName: string, store: string, keys?: readonly IDBValidKey[]): Promise<void> {
	const database = await openDatabase(databaseName)
	try {
		const transaction = database.transaction(store, 'readwrite')
		const table = transaction.objectStore(store)
		if (keys) for (const key of keys) table.delete(key)
		else table.clear()
		await new Promise<void>((resolve, reject) => {
			transaction.oncomplete = () => resolve()
			transaction.onerror = () => reject(transaction.error)
			transaction.onabort = () => reject(transaction.error)
		})
	} finally {
		database.close()
	}
}

/**
 * Takes a whole database away. Waits while another tab holds it open (`blocked`), and says so
 *
 * @beta
 */
export function deleteDatabase(name: string, onBlocked?: () => void): Promise<void> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.deleteDatabase(name)
		request.onsuccess = () => resolve()
		request.onerror = () => reject(request.error)
		request.onblocked = () => onBlocked?.()
	})
}

/**
 * A cache of the Cache Storage (files a game keeps between visits), how many files and about how big
 *
 * @beta
 */
export interface StoredCache {
	/** The cache's name in the Cache Storage */
	name: string
	/** How many files the cache holds */
	files: number
	/** About how many bytes the files take */
	bytes: number
}

/**
 * Every cache of the Cache Storage, weighed by reading each file's length (what it says, or its body)
 *
 * @beta
 */
export async function listCaches(): Promise<StoredCache[]> {
	if (typeof caches === 'undefined') return []
	const out: StoredCache[] = []
	for (const name of await caches.keys()) {
		const cache = await caches.open(name)
		let bytes = 0
		const requests = await cache.keys()
		for (const request of requests) {
			const response = await cache.match(request)
			const length = Number(response?.headers.get('content-length'))
			bytes += Number.isFinite(length) && length > 0 ? length : ((await response?.blob())?.size ?? 0)
		}
		out.push({ name, files: requests.length, bytes })
	}
	return out.sort((a, b) => b.bytes - a.bytes)
}

/**
 * Takes a cache of the Cache Storage away
 *
 * @beta
 */
export async function deleteCache(name: string): Promise<void> {
	if (typeof caches !== 'undefined') await caches.delete(name)
}

/**
 * What `localStorage` keeps: each key, about how big (two bytes a character)
 *
 * @beta
 */
export function listLocalStorage(): { key: string; bytes: number }[] {
	if (typeof localStorage === 'undefined') return []
	const out: { key: string; bytes: number }[] = []
	for (let i = 0; i < localStorage.length; i++) {
		const key = localStorage.key(i)
		if (key === null) continue
		out.push({ key, bytes: (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2 })
	}
	return out.sort((a, b) => b.bytes - a.bytes)
}

/**
 * Takes keys of `localStorage` away
 *
 * @beta
 */
export function deleteLocalStorage(keys: readonly string[]): void {
	for (const key of keys) localStorage.removeItem(key)
}

/**
 * A size in words: bytes, kB, MB, GB
 *
 * @beta
 */
export function bytesText(bytes: number): string {
	if (bytes < 1024) return `${Math.round(bytes)} B`
	if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} kB`
	if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
	return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}
