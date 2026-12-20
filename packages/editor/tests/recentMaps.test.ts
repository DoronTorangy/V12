/**
 * The maps opened last (File › Open Recent, ED1): each opened or saved with a file or a place in the browser goes
 * first, once, at most ten, by game, kept across sessions; one opens as File › Open does, asked first whether what is
 * not saved may go; the one before the open map is on Ctrl+Alt+O; the list is forgotten
 */
import { createMap } from '@v12-engine/engine'
import type { KeptStorage } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { EditorRecentMaps, RECENT_MOST, type RecentHost } from '#editor/editor/parts/recent'
import { defaultMenus, entriesOf, EditorMenus, labelOf } from '#editor/editor/menus'
import type { EditorClient } from '#editor/editor/EditorClient'

/** A browser's storage of its own, kept in a map */
function storage(): KeptStorage {
	const kept = new Map<string, string>()
	return {
		read: (name: string) => kept.get(name) ?? null,
		keep: (name: string, value: string | null) => (value === null ? kept.delete(name) : kept.set(name, value))
	} as unknown as KeptStorage
}

/** As much of an editor as the list asks of it: a project with the files `files`, and whether what is not saved may go */
function host(options: { storage?: KeptStorage; game?: string; files?: string[]; discard?: boolean } = {}) {
	const opened: { file?: string; id?: string }[] = []
	const said: string[] = []
	const files = options.files ?? ['north', 'south']
	const made = {
		game: options.game ?? 'recent-test',
		map: createMap({ width: 8, depth: 8, tileset: [], name: 'North' }),
		file: undefined as string | undefined,
		mapId: undefined as string | undefined,
		runtime: { storage: options.storage ?? storage() },
		changes: { mark: () => undefined },
		say: (text: string) => void said.push(text),
		mayDiscard: async () => options.discard ?? true,
		project: {
			has: () => true,
			loadMap: async (_game: string, name: string) => {
				if (!files.includes(name)) throw new Error(`There is no map file ${name}`)
				return createMap({ width: 8, depth: 8, tileset: [], name })
			}
		},
		open: (_map: unknown, id: string | undefined, file?: string) => {
			opened.push({ file, id })
			made.file = file
			made.mapId = id
			return true
		}
	}
	return { host: made, recent: new EditorRecentMaps(made as unknown as RecentHost), opened, said }
}

describe('the maps opened last', () => {
	it('puts each map opened or saved first, once, and leaves out one of neither a file nor a place', () => {
		const { recent, host: editor } = host()
		recent.note({ file: 'north' })
		editor.map.name = 'South'
		recent.note({ file: 'south' })
		recent.note({})
		editor.map.name = 'North again'
		recent.note({ file: 'north' })
		expect(recent.list().map((entry) => [entry.name, entry.file])).toEqual([
			['North again', 'north'],
			['South', 'south']
		])
		// a map of the browser, by its place
		recent.note({ id: 'b1' })
		expect(recent.list()[0]).toMatchObject({ id: 'b1' })
	})

	it(`keeps the last ${RECENT_MOST}, by game, across sessions`, () => {
		const kept = storage()
		const { recent } = host({ storage: kept })
		for (let n = 0; n < RECENT_MOST + 3; n++) recent.note({ file: `map${n}` })
		expect(recent.list()).toHaveLength(RECENT_MOST)
		expect(recent.list()[0]!.file).toBe(`map${RECENT_MOST + 2}`)
		// another session of the same game reads it; another game has its own
		expect(host({ storage: kept }).recent.list()).toHaveLength(RECENT_MOST)
		expect(host({ storage: kept, game: 'other' }).recent.list()).toEqual([])
		recent.clear()
		expect(host({ storage: kept }).recent.list()).toEqual([])
	})

	it('opens one as File › Open does, asked first; one no longer there is said and left out', async () => {
		const { recent, opened, said } = host({ files: ['north'] })
		recent.note({ file: 'gone' })
		recent.note({ file: 'north' })
		recent.note({ id: 'b1' })
		expect(await recent.open(recent.list()[1]!)).toBe(true)
		expect(opened).toEqual([{ file: 'north', id: undefined }])
		expect(await recent.open(recent.list().find((entry) => entry.file === 'gone')!)).toBe(false)
		expect(said.at(-1)).toMatch(/no map file gone/)
		const refused = host({ discard: false })
		refused.recent.note({ file: 'north' })
		expect(await refused.recent.open(refused.recent.list()[0]!)).toBe(false)
		expect(refused.opened).toEqual([])
	})

	it('opens the map before the open one, and says when there is none', async () => {
		const { recent, host: editor, opened, said } = host()
		expect(await recent.openPrevious()).toBe(false)
		expect(said).toEqual(['No map was opened before this one'])
		recent.note({ file: 'south' })
		recent.note({ file: 'north' })
		editor.file = 'north'
		expect(recent.previous()?.file).toBe('south')
		expect(await recent.openPrevious()).toBe(true)
		expect(opened).toEqual([{ file: 'south', id: undefined }])
	})

	it('are File › Open Recent: the one before on its key, each map, and a line to clear them', () => {
		const { recent, host: editor } = host()
		editor.map.name = 'south'
		recent.note({ file: 'south' })
		editor.map.name = 'north'
		recent.note({ file: 'north' })
		editor.file = 'north'
		const client = { ...editor, recent, shell: {}, keys: { def: () => undefined } } as unknown as EditorClient
		const file = new EditorMenus(defaultMenus()).list()[0]!
		const line = (typeof file.items === 'function' ? file.items(client) : file.items).find((each) => each.id === 'recent')!
		const lines = entriesOf(line, client)
		expect(lines.map((each) => each.id)).toEqual(['reopen-map', 'recent-0', 'recent-1', 'clear-recent'])
		expect(lines.map((each) => labelOf(each, client))).toEqual(['The map before this one', 'north', 'south', 'Clear the list'])
		expect(lines[1]!.checked?.(client)).toBe(true)
		expect(lines[3]!.disabled?.(client)).toBe(false)
	})
})
