/**
 * The versions of a map kept at each save (campaign plan EQ15): its file's text gzipped, a map's apart from another's
 * and a game's from another's, the newest first, the last so many, none kept that is the same as the newest
 */
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { deleteMapVersion, loadMapVersions, MAP_VERSIONS, mapVersionText, saveMapVersion } from '@v12-engine/client'

const text = (n: number) => JSON.stringify({ name: 'North', objects: Array.from({ length: n }, (_, id) => ({ id, type: 'footman' })) })

describe('the versions of a map', () => {
	it('are kept gzipped, the newest first, and read back as they were saved', async () => {
		await saveMapVersion('versions-game', { key: 'file:north', name: 'North', text: text(1), at: 10 })
		const kept = await saveMapVersion('versions-game', { key: 'file:north', name: 'North', text: text(200), at: 20 })
		expect(kept?.size).toBe(text(200).length)
		// what repeats is smaller kept
		expect(kept!.kept).toBeLessThan(kept!.size)
		const versions = await loadMapVersions('versions-game', 'file:north')
		expect(versions.map((each) => each.at)).toEqual([20, 10])
		expect(await mapVersionText(versions[0]!)).toBe(text(200))
		expect(await mapVersionText(versions[1]!)).toBe(text(1))
	})

	it('are a map’s own and a game’s own', async () => {
		await saveMapVersion('versions-apart', { key: 'file:north', name: 'North', text: text(1), at: 1 })
		await saveMapVersion('versions-apart', { key: 'file:north-2', name: 'North 2', text: text(2), at: 2 })
		await saveMapVersion('versions-apart-2', { key: 'file:north', name: 'North', text: text(3), at: 3 })
		expect((await loadMapVersions('versions-apart', 'file:north')).map((each) => each.at)).toEqual([1])
		expect((await loadMapVersions('versions-apart', 'file:north-2')).map((each) => each.at)).toEqual([2])
		expect((await loadMapVersions('versions-apart-2', 'file:north')).map((each) => each.at)).toEqual([3])
	})

	it('are the last so many, with none kept that is the newest again, and are forgotten one at a time', async () => {
		for (let n = 1; n <= MAP_VERSIONS + 3; n++) await saveMapVersion('versions-last', { key: 'kept:abc', name: 'A', text: text(n), at: n })
		const versions = await loadMapVersions('versions-last', 'kept:abc')
		expect(versions).toHaveLength(MAP_VERSIONS)
		expect(versions[0]!.at).toBe(MAP_VERSIONS + 3)
		expect(versions.at(-1)!.at).toBe(4)
		// saved again with nothing changed: nothing new
		expect(await saveMapVersion('versions-last', { key: 'kept:abc', name: 'A', text: text(MAP_VERSIONS + 3), at: 99 })).toBeUndefined()
		// two saves in one millisecond: both kept, in the order they were saved
		await saveMapVersion('versions-last', { key: 'kept:abc', name: 'A', text: text(1), at: 50 })
		await saveMapVersion('versions-last', { key: 'kept:abc', name: 'A', text: text(2), at: 50 })
		const after = await loadMapVersions('versions-last', 'kept:abc')
		expect(after.slice(0, 2).map((each) => each.at)).toEqual([51, 50])
		await deleteMapVersion('versions-last', after[0]!)
		expect((await loadMapVersions('versions-last', 'kept:abc'))[0]!.at).toBe(50)
	})
})
