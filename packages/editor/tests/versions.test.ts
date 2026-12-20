/**
 * The versions of the map open (campaign plan EQ15): one kept at each save of a map kept somewhere, none of a map kept
 * nowhere; what changed since one, as `map diff --text` says it; one taken back over the map as a change to save, its
 * file not written, and not while a game is played here
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import type { MapVersion } from '@v12-engine/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorVersions } from '#editor/editor/parts/versions'

/** The browser's store of versions, in memory: the client's own is proved by its test */
const store = vi.hoisted(() => ({ versions: [] as { game: string; version: MapVersion; text: string }[] }))
// (the editor imports the client's names that draw nothing by `@v12-engine/client/common`)
vi.mock('@v12-engine/client/common', async (importOriginal) => ({
	...(await importOriginal<typeof import('@v12-engine/client/common')>()),
	saveMapVersion: async (game: string, version: { key: string; name: string; text: string }) => {
		const mine = store.versions.filter((each) => each.game === game && each.version.key === version.key)
		if (mine.at(-1)?.text === version.text) return undefined
		const kept = { key: version.key, name: version.name, at: store.versions.length + 1, size: version.text.length, kept: 1, bytes: new Uint8Array() }
		store.versions.push({ game, version: kept, text: version.text })
		return kept
	},
	loadMapVersions: async (game: string, key: string) =>
		store.versions
			.filter((each) => each.game === game && each.version.key === key)
			.map((each) => each.version)
			.reverse(),
	mapVersionText: async (version: MapVersion) => store.versions.find((each) => each.version === version)!.text,
	deleteMapVersion: async (_game: string, version: MapVersion) => {
		store.versions = store.versions.filter((each) => each.version !== version)
	}
}))

const game: Rules = {
	id: 'versions-test',
	name: 'Versions',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)

/** The versions part over a map editor, with as much of the editor as it asks */
function versionsOver(file?: string) {
	const doc = new MapEditor(createMap({ name: 'North', width: 16, depth: 16, tileset: [] }), registry)
	const opened: { map: unknown; id?: string; file?: string; pack?: unknown }[] = []
	const host = {
		doc,
		get map() {
			return doc.map
		},
		game: game.id,
		file,
		mapId: undefined as string | undefined,
		pack: { 'images/a.png': new Uint8Array([1]) },
		runtime: {},
		playing: () => false,
		changes: { mark: vi.fn() },
		said: [] as string[],
		say(words: string) {
			this.said.push(words)
		},
		mayDiscard: vi.fn(async () => true),
		unrecorded: 0,
		mapFiles: {
			get draftKey() {
				return host.file ? `file:${host.file}` : 'new:x'
			},
			changedUnrecorded: () => host.unrecorded++
		},
		open: (map: unknown, id?: string, file?: string, pack?: unknown) => (opened.push({ map, id, file, pack }), true)
	}
	return { doc, host, versions: new EditorVersions(host as never), opened }
}

beforeEach(() => {
	store.versions = []
})

describe('the versions of the map open', () => {
	it('are kept at each save of a map kept somewhere, not again the same, and none of a map kept nowhere', async () => {
		const nowhere = versionsOver()
		expect(await nowhere.versions.keep()).toBeUndefined()
		expect(store.versions).toHaveLength(0)

		const { doc, versions } = versionsOver('north')
		expect(versions.entries()).toEqual([])
		await versions.keep()
		// saved again with nothing changed: none more
		await versions.keep()
		doc.objects.place('footman', 1, { x: 4, z: 4 })
		await versions.keep()
		expect(versions.entries().map((each) => [each.key, each.at])).toEqual([
			['file:north', 2],
			['file:north', 1]
		])
		// another map's are its own
		const other = versionsOver('south')
		expect(await other.versions.list()).toEqual([])
	})

	it('say what changed since one, as map diff --text does', async () => {
		const { doc, versions } = versionsOver('north')
		await versions.keep()
		const [first] = await versions.list()
		expect(await versions.diff(first!)).toEqual([])
		doc.objects.place('footman', 1, { x: 4, z: 4 })
		const lines = await versions.diff(first!)
		expect(lines).toHaveLength(1)
		expect(lines[0]).toMatch(/added object \d+ \(footman\) at \(4, 4\)/)
	})

	it('take one back over the map as a change to save, with its file and files, once the map may be let go of', async () => {
		const { doc, host, versions, opened } = versionsOver('north')
		await versions.keep()
		doc.objects.place('footman', 1, { x: 4, z: 4 })
		const [first] = await versions.list()
		expect(await versions.restore(first!)).toBe(true)
		expect(host.mayDiscard).toHaveBeenCalled()
		expect(opened).toHaveLength(1)
		expect(opened[0]!.file).toBe('north')
		expect(opened[0]!.pack).toBe(host.pack)
		expect((opened[0]!.map as { objects: unknown[] }).objects).toHaveLength(0)
		expect(host.unrecorded).toBe(1)

		// said no to letting the map go: not taken back
		host.mayDiscard.mockResolvedValueOnce(false)
		expect(await versions.restore(first!)).toBe(false)
		// nor while a game is played here
		host.playing = () => true
		expect(await versions.restore(first!)).toBe(false)
		expect(opened).toHaveLength(1)
	})

	it('are forgotten one at a time', async () => {
		const { doc, versions } = versionsOver('north')
		await versions.keep()
		doc.objects.place('footman', 1, { x: 4, z: 4 })
		await versions.keep()
		const [newest] = await versions.list()
		await versions.remove(newest!)
		expect(versions.entries().map((each) => each.at)).toEqual([1])
	})
})
