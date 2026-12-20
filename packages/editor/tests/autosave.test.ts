/**
 * The drafts kept while a map is edited (ED3): every so often as the editor's settings say (never, for 0), only with
 * changes not saved and not halfway through a drag; a map opened that has a draft newer than it was saved is offered
 * it, a draft taken up is not offered again
 */
import { createMap, createRegistry, type Rules, serializeMap } from '@v12-engine/engine'
import { type Draft, pageRuntime } from '@v12-engine/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorMapFiles } from '#editor/editor/parts/files'
import { parsePrefs } from '#editor/editor/prefs'

const kept = vi.hoisted(() => ({ saved: [] as unknown[], drafts: [] as unknown[] }))
// (the editor imports the client's names that draw nothing by `@v12-engine/client/common`)
vi.mock('@v12-engine/client/common', async (importOriginal) => ({
	...(await importOriginal<typeof import('@v12-engine/client/common')>()),
	saveDraft: async (_game: string, draft: unknown) => void kept.saved.push(draft),
	loadDrafts: async () => [...kept.drafts],
	clearDraft: async () => undefined
}))

const game: Rules = {
	id: 'autosave-test',
	name: 'Autosave',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)

/** The map's files over a map editor, with as much of the editor as opening a map asks of it */
function filesOver(draftEvery = 20) {
	const doc = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
	const host = {
		doc,
		get map() {
			return doc.map
		},
		game: game.id,
		runtime: pageRuntime,
		prefs: { draftEvery },
		drafts: [] as Draft[],
		disposed: false,
		file: undefined as string | undefined,
		mapId: undefined as string | undefined,
		pack: {},
		plays: { paused: false },
		prefabEditing: undefined,
		options: { rules: game },
		project: { has: () => false },
		changes: { mark: () => undefined },
		tabs: { leaving: () => undefined },
		selection: { clear: () => undefined },
		setTool: () => undefined,
		assets: { setPack: () => undefined },
		drawing: { invalidate: () => undefined, terrainView: { setLooks: () => undefined }, groundLooks: () => [], refresh: () => undefined },
		camera: { lookAt: () => undefined },
		say: () => undefined,
		bus: { emit: () => undefined }
	}
	const files = new EditorMapFiles(host as never)
	files.saved()
	const place = (x: number) => {
		doc.objects.place('footman', 1, { x, z: 2 })
		files.changed()
	}
	return { doc, host, files, place }
}

/** The promises the drafts were read with, settled */
const settle = () => new Promise((done) => setTimeout(done, 0))

beforeEach(() => {
	kept.saved.length = 0
	kept.drafts.length = 0
})
afterEach(() => vi.useRealTimers())

describe('the drafts kept while a map is edited', () => {
	it('are kept every so often as the settings say, only with changes, and never for 0', () => {
		vi.useFakeTimers()
		const { files, host, place } = filesOver(10)
		files.start()
		vi.advanceTimersByTime(10_000)
		// nothing to keep yet
		expect(kept.saved).toHaveLength(0)
		place(2)
		vi.advanceTimersByTime(10_000)
		expect(kept.saved).toHaveLength(1)
		// nothing changed since the last: not written again
		vi.advanceTimersByTime(10_000)
		expect(kept.saved).toHaveLength(1)
		host.prefs.draftEvery = 0
		files.keepDrafts()
		place(4)
		vi.advanceTimersByTime(600_000)
		expect(kept.saved).toHaveLength(1)
		host.prefs.draftEvery = 60
		files.keepDrafts()
		vi.advanceTimersByTime(60_000)
		expect(kept.saved).toHaveLength(2)
		files.dispose()
	})

	it('are not kept halfway through a drag: at the next time, once it ends', () => {
		const { doc, files, place } = filesOver()
		place(2)
		doc.history.begin('Move')
		files.keepDraft()
		expect(kept.saved).toHaveLength(0)
		doc.history.commit()
		files.keepDraft()
		expect(kept.saved).toHaveLength(1)
	})

	it('are every 20 seconds when nothing was said, and the setting reads only what it offers', () => {
		expect(parsePrefs(null).draftEvery).toBe(20)
		expect(parsePrefs(JSON.stringify({ draftEvery: 0 })).draftEvery).toBe(0)
		expect(parsePrefs(JSON.stringify({ draftEvery: 7 })).draftEvery).toBe(20)
	})

	it('offer a map opened its draft newer than it was saved, and not one taken up', async () => {
		const { files, host } = filesOver()
		files.start()
		await settle()
		expect(host.drafts).toEqual([])
		const changed = createMap({ width: 16, depth: 16, tileset: [], name: 'North, changed' })
		const draft: Draft = { key: 'file:north', name: 'North', map: serializeMap(changed), file: 'north', at: Date.now() }
		kept.drafts.push(draft, { ...draft, key: 'file:south', file: 'south' })
		// a map of no file: nothing of the others' offered
		files.open(createMap({ width: 16, depth: 16, tileset: [] }), undefined)
		await settle()
		expect(host.drafts).toEqual([])
		host.file = 'north'
		files.open(createMap({ width: 16, depth: 16, tileset: [], name: 'North' }), undefined, 'north')
		await settle()
		expect(host.drafts.map((each) => each.key)).toEqual(['file:north'])
		// taken up: in the map's place, not offered again
		files.takeDraft(host.drafts[0]!, true)
		await settle()
		expect(host.drafts).toEqual([])
		expect(files.dirty).toBe(true)
	})
})
