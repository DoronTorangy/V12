/**
 * Where saves are kept (S52): a store of records, the browser's when a game gives none. What lists, opens and deletes
 * a save reads and writes through it, by its scene and its game; and where there is no IndexedDB, nothing is kept
 */
import { describe, expect, it } from 'vitest'
import type { Registry } from '@v12-engine/engine'
import {
	checkpointId,
	indexedStore,
	listSaves,
	loadCheckpoint,
	loadSave,
	deleteSave,
	saveCheckpoint,
	saveGame,
	type SavedGame,
	type Store
} from '@v12-engine/client'
import { saveWorld } from '@v12-engine/engine'
import { createSaves } from '#client/client/screens/saves'
import { testWorld } from '@v12-engine/engine/testing'

/** A store in memory, as any other: records of plain data by id */
function memoryStore<R extends { id: string }>(records: R[] = []): Store<R> & { records: Map<string, R> } {
	const kept = new Map(records.map((record) => [record.id, record]))
	return {
		records: kept,
		async list() {
			return [...kept.values()]
		},
		async read(id) {
			return kept.get(id)
		},
		async write(record) {
			kept.set(record.id, record)
		},
		async remove(id) {
			kept.delete(id)
		}
	}
}

/** A save as it is kept: what the list shows, and the world as text (not read here) */
const saved = (id: string, scene: string, at: number, game?: string): SavedGame => ({
	id,
	name: `Save ${id}`,
	game,
	scene,
	args: {},
	at,
	seconds: 0,
	save: '{}'
})

describe('the saves a store keeps', () => {
	const road = { game: 'road' } as Registry

	it('are listed by their scene and their game, newest first', async () => {
		const store = memoryStore([
			saved('old', 'road-mission', 1, 'road'),
			saved('new', 'road-mission', 3, 'road'),
			saved('other-scene', 'lobby', 2, 'road'),
			saved('other-game', 'road-mission', 4, 'river'),
			saved('before-games', 'road-mission', 0)
		])
		const listed = await listSaves(['road-mission'], road, store)
		// a save from before games were named is listed with any game's: it is the one place's
		expect(listed.map((each) => each.id)).toEqual(['new', 'old', 'before-games'])
		expect(listed[0]).not.toHaveProperty('save')
	})

	it('are deleted from the store, and an absent one opens to nothing', async () => {
		const store = memoryStore([saved('one', 'road-mission', 1, 'road')])
		await expect(loadSave('nothing', store)).resolves.toBeUndefined()
		await deleteSave('one', store)
		expect(store.records.size).toBe(0)
		await expect(loadSave('one', store)).resolves.toBeUndefined()
	})

	it('are not listed where the browser keeps nothing: no IndexedDB, nothing to read', async () => {
		// a page made in a test, a server that draws a map: the browser's own store lists nothing and keeps nothing
		await expect(listSaves(['road-mission'], road)).resolves.toEqual([])
		await expect(indexedStore('saves', 'saves').list()).resolves.toEqual([])
	})
})

describe('the picture a save keeps (campaign plan SV2)', () => {
	it('is kept with the save and listed with it, and a save made with none has none', async () => {
		const world = await testWorld({ id: 'road', name: 'Road', units: [] })
		const store = memoryStore<SavedGame>()
		const picture = 'data:image/jpeg;base64,/9j/4AAQ'
		const summary = await saveGame(world, 'road-mission', {}, 'At the bridge', store, { picture })
		expect(summary.picture).toBe(picture)
		await saveGame(world, 'road-mission', {}, 'Without', store)
		const listed = await listSaves(['road-mission'], world.registry, store)
		expect(Object.fromEntries(listed.map((each) => [each.name, each.picture]))).toEqual({ 'At the bridge': picture, Without: undefined })
		expect(listed.find((each) => each.name === 'Without')).not.toHaveProperty('picture')
		world.dispose()
	})
})

describe('a mission’s checkpoints, kept (campaign plan SV3)', () => {
	it('are one a mission, made again in its place, found again by the mission, and not among the saves', async () => {
		const world = await testWorld({ id: 'road', name: 'Road', units: [] })
		const store = memoryStore<SavedGame>()
		const mission = { mission: 'siege' }
		await saveCheckpoint({ label: { key: 'checkpointWave', params: { wave: 2 } }, save: saveWorld(world) }, 'campaign', mission, store)
		await saveCheckpoint({ label: { key: 'checkpointWave', params: { wave: 3 } }, save: saveWorld(world) }, 'campaign', mission, store)
		await saveCheckpoint({ label: { key: 'checkpointWave', params: { wave: 1 } }, save: saveWorld(world) }, 'campaign', { mission: 'ford' }, store)
		await saveGame(world, 'campaign', mission, 'Before the wall', store)
		expect([...store.records.keys()].filter((id) => id.startsWith('checkpoint:'))).toEqual([
			checkpointId('campaign', mission, 'road'),
			checkpointId('campaign', { mission: 'ford' }, 'road')
		])
		// as "Retry from" finds it after the page was opened again: the mission's last, and a world to load
		const found = await loadCheckpoint('campaign', mission, world.registry, store)
		expect(found?.label).toEqual({ key: 'checkpointWave', params: { wave: 3 } })
		expect(found?.save.tick).toBe(world.tick)
		expect(await loadCheckpoint('campaign', { mission: 'bridge' }, world.registry, store)).toBeUndefined()
		// the lists of saves have the player's alone
		expect((await listSaves(['campaign'], world.registry, store)).map((each) => each.name)).toEqual(['Before the wall'])
		world.dispose()
	})
})

describe('the saves of a mission played (campaign plan SV3)', () => {
	it('keep each checkpoint the rules make, and give it again to the saves made after the page is opened again', async () => {
		const world = await testWorld({ id: 'road', name: 'Road', units: [] })
		const store = memoryStore<SavedGame>()
		let made: { label: { key: string }; save: ReturnType<typeof saveWorld> } | undefined
		const playing = (session: unknown) => ({ session: () => session as never, scene: 'campaign', args: { mission: 'siege' }, name: () => 'Siege' })
		const saves = createSaves({
			scenes: ['campaign'],
			registry: () => world.registry,
			open: () => {},
			store,
			playing: playing({
				can: {
					saves: {
						get checkpoint() {
							return made
						}
					}
				}
			})
		})
		const stop = saves.keepCheckpoints!(5)
		expect(saves.checkpoint!()).toBeUndefined()
		made = { label: { key: 'checkpointWave' }, save: saveWorld(world) }
		await new Promise((resolve) => setTimeout(resolve, 30))
		expect(saves.checkpoint!()).toBe(made)
		stop()
		// the page opened again: a new game of the mission, which has made none yet
		const again = createSaves({
			scenes: ['campaign'],
			registry: () => world.registry,
			open: () => {},
			store,
			playing: playing({ can: { saves: {} } })
		})
		await new Promise((resolve) => setTimeout(resolve, 10))
		expect(again.checkpoint!()?.label).toEqual({ key: 'checkpointWave' })
		world.dispose()
	})
})
