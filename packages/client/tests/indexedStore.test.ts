/**
 * The browser's store with heads (RV51): a list of saves or replays reads the records without their world, kept apart
 * beside the whole ones, and not the worlds themselves
 */
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { indexedStore, listSaves, type SavedGame } from '@v12-engine/client'

interface Record {
	id: string
	name: string
	save: string
}

const record = (id: string, save = 'x'.repeat(1000)): Record => ({ id, name: `Record ${id}`, save })

let counter = 0
const database = () => `heads-${counter++}`

/** The object stores whole records were asked of by `getAll` and `get`, for as long as the spy lives */
function watchReads() {
	const asked: string[] = []
	const getAll = IDBObjectStore.prototype.getAll
	const get = IDBObjectStore.prototype.get
	vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<typeof getAll>) {
		asked.push(`getAll ${this.name}`)
		return getAll.apply(this, args)
	})
	vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<typeof get>) {
		asked.push(`get ${this.name}`)
		return get.apply(this, args)
	})
	return asked
}

afterEach(() => vi.restoreAllMocks())

describe('a store in IndexedDB with a heavy field', () => {
	it('lists heads without the field, reads whole records, and forgets both together', async () => {
		const store = indexedStore<Record>(database(), 'things', 'save')
		await store.write(record('a'))
		await store.write(record('b'))
		const heads = (await store.heads!()).sort((x, y) => x.id!.localeCompare(y.id!))
		expect(heads).toEqual([
			{ id: 'a', name: 'Record a' },
			{ id: 'b', name: 'Record b' }
		])
		expect((await store.read('a'))?.save).toHaveLength(1000)
		expect(await store.list()).toHaveLength(2)
		await store.remove('a')
		expect((await store.heads!()).map((head) => head.id)).toEqual(['b'])
		expect(await store.read('a')).toBeUndefined()
		// a record written again replaces its head
		await store.write({ ...record('b'), name: 'Renamed' })
		expect((await store.heads!()).map((head) => head.name)).toEqual(['Renamed'])
	})

	it('gives the heads to records kept before there were any, once, and reads no whole record after', async () => {
		const name = database()
		const before = indexedStore<Record>(name, 'things')
		await before.write(record('old'))
		await before.write(record('older'))
		const store = indexedStore<Record>(name, 'things', 'save')
		const asked = watchReads()
		expect((await store.heads!()).map((head) => head.id).sort()).toEqual(['old', 'older'])
		expect(asked.filter((each) => each === 'getAll things')).toEqual([])
		const filling = asked.length
		expect((await store.heads!()).map((head) => head.id).sort()).toEqual(['old', 'older'])
		// the second time only the heads are read
		expect(asked.slice(filling)).toEqual(['getAll things-heads'])
	})
})

describe('the saves listed from a store with heads', () => {
	it('read no world: the list is the heads', async () => {
		const store = indexedStore<SavedGame>(database(), 'saves', 'save')
		for (const [id, at] of [
			['one', 1],
			['two', 2]
		] as const)
			await store.write({ id, name: id, scene: 'mission', args: {}, at, seconds: 0, save: 'w'.repeat(5000) })
		const asked = watchReads()
		const listed = await listSaves(['mission'], undefined, store)
		expect(listed.map((each) => each.id)).toEqual(['two', 'one'])
		expect(listed[0]).not.toHaveProperty('save')
		expect(asked).toEqual(['getAll saves-heads'])
	})
})
