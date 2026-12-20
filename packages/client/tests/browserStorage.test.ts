/**
 * What the browser keeps, weighed: files and bytes as they are, text two bytes a character, records summed, sizes in
 * words. Nothing listed where there is no IndexedDB nor Cache Storage (a test, a server)
 */
import { describe, expect, it } from 'vitest'
import { bytesText, listCaches, listDatabases, sizeOf } from '#client/client/browserStorage'

describe('browser storage', () => {
	it('weighs what is kept', () => {
		expect(sizeOf('abcd')).toBe(8)
		expect(sizeOf(new Uint8Array(1000))).toBe(1000)
		expect(sizeOf(new Blob(['x'.repeat(300)]))).toBe(300)
		expect(sizeOf({ id: 'a', bytes: new ArrayBuffer(64) })).toBe(4 + 2 + 10 + 64)
		const looped: Record<string, unknown> = { a: 1 }
		looped.self = looped
		expect(sizeOf(looped)).toBe(2 + 8 + 8)
	})

	it('says sizes in words', () => {
		expect(bytesText(512)).toBe('512 B')
		expect(bytesText(2048)).toBe('2.0 kB')
		expect(bytesText(5 * 1024 ** 2)).toBe('5.0 MB')
		expect(bytesText(3 * 1024 ** 3)).toBe('3.00 GB')
	})

	it('lists nothing where the browser keeps nothing', async () => {
		expect(await listDatabases()).toEqual([])
		expect(await listCaches()).toEqual([])
	})
})
