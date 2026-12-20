import { type KeptStorage, pageStorage } from './storage'

/*
 * Where a game keeps what a player makes and sets (saves, settings): a store, four asynchronous functions over records
 * with an `id`. The browser's own (IndexedDB, `localStorage`) is the one used when none is given; a desktop app keeps
 * them as files, and a game with accounts or a cloud keeps them where it likes. A record is plain data: what a store
 * writes is JSON, whatever the browser keeps it as.
 */

/**
 * Records of plain data with an id, kept where a game says: `list`, `read`, `write` and `remove`, all asynchronous
 *
 * @beta
 */
export interface Store<R extends { id: string } = { id: string }> {
	/** Every record kept, in no particular order */
	list(): Promise<R[]>
	/**
	 * Every record without its heavy field (the world of a save), for a list that shows what is about them: left out
	 * by a store that has no cheaper way than `list`, which the caller then strips itself. `indexedStore` keeps the
	 * records without the field beside the whole ones, so a list reads no world
	 */
	heads?(): Promise<Partial<R>[]>
	/** The record of an id, or `undefined` when there is none */
	read(id: string): Promise<R | undefined>
	/** Keeps a record, replacing the one of its id */
	write(record: R): Promise<void>
	/** Forgets the record of an id; nothing when there is none */
	remove(id: string): Promise<void>
}

/**
 * A store in IndexedDB: one object store of records, in a database of its own under the app's name (`storage`, its
 * runtime's: `KeptStorage.database`; the page's when left out). Each call opens the database and closes it again.
 * With no IndexedDB (a page made in a test, a server that draws a map), nothing is kept and nothing is listed.
 *
 * Given the `heavy` field of a record (the world of a save, the data of a replay), it keeps the record without it in
 * a second object store beside, and `heads()` lists those: a list of the saves reads no world. Records kept before
 * that are given theirs the first time `heads()` is asked
 *
 * @beta
 */
export function indexedStore<R extends { id: string }>(
	database: string,
	name: string,
	heavy?: keyof R,
	storage: KeptStorage = pageStorage
): Store<R> {
	const headsName = `${name}-heads`
	const open = (): Promise<IDBDatabase> =>
		new Promise((resolve, reject) => {
			// the version with the heads is 2: a database made without them is given them as it opens
			const request = indexedDB.open(storage.database(database), heavy ? 2 : 1)
			request.onupgradeneeded = () => {
				for (const each of heavy ? [name, headsName] : [name])
					if (!request.result.objectStoreNames.contains(each)) request.result.createObjectStore(each, { keyPath: 'id' })
			}
			request.onsuccess = () => resolve(request.result)
			request.onerror = () => reject(request.error)
		})
	/** The requests of one transaction over some of the object stores, done when it is */
	const transact = async <T>(mode: IDBTransactionMode, names: string[], work: (stores: IDBObjectStore[]) => Promise<T> | T): Promise<T> => {
		const connection = await open()
		try {
			const transaction = connection.transaction(names, mode)
			const done = new Promise<void>((resolve, reject) => {
				transaction.oncomplete = () => resolve()
				transaction.onerror = () => reject(transaction.error)
				transaction.onabort = () => reject(transaction.error)
			})
			done.catch(() => {})
			const result = await work(names.map((each) => transaction.objectStore(each)))
			await done
			return result
		} finally {
			connection.close()
		}
	}
	const ask = <T>(request: IDBRequest<T>): Promise<T> =>
		new Promise<T>((resolve, reject) => {
			request.onsuccess = () => resolve(request.result)
			request.onerror = () => reject(request.error)
		})
	const without = (record: R): R => {
		const head = { ...record }
		delete head[heavy as keyof R]
		return head
	}
	return {
		async list() {
			if (typeof indexedDB === 'undefined') return []
			return transact('readonly', [name], ([store]) => ask(store.getAll())) as Promise<R[]>
		},
		async read(id) {
			return transact('readonly', [name], ([store]) => ask(store.get(id))) as Promise<R | undefined>
		},
		async write(record) {
			if (!heavy) return transact('readwrite', [name], ([store]) => void store.put(record))
			await transact('readwrite', [name, headsName], ([store, heads]) => {
				store.put(record)
				heads.put(without(record))
			})
		},
		async remove(id) {
			await transact('readwrite', heavy ? [name, headsName] : [name], (stores) => {
				for (const store of stores) store.delete(id)
			})
		},
		...(heavy
			? {
					async heads() {
						if (typeof indexedDB === 'undefined') return []
						const [kept, heads] = await transact('readonly', [name, headsName], async ([store, headStore]) => [
							(await ask(store.getAllKeys())) as string[],
							(await ask(headStore.getAll())) as R[]
						])
						const have = new Set(heads.map((head) => head.id))
						const missing = kept.filter((id) => !have.has(id))
						const stale = heads.filter((head) => !kept.includes(head.id))
						if (missing.length === 0 && stale.length === 0) return heads
						// kept before the heads were: read whole once, given theirs; a head with no record left is dropped
						const made: R[] = []
						await transact('readwrite', [name, headsName], async ([store, headStore]) => {
							for (const id of missing) {
								const record = (await ask(store.get(id))) as R | undefined
								if (!record) continue
								const head = without(record)
								headStore.put(head)
								made.push(head)
							}
							for (const head of stale) headStore.delete(head.id)
						})
						return [...heads.filter((head) => kept.includes(head.id)), ...made]
					}
				}
			: {})
	}
}
