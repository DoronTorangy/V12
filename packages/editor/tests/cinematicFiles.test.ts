/**
 * The game's cinematics as files the editor knows (cinematic plan E4): every one read and kept as it changes, the
 * names they give checked against the map's (a unit renamed is a problem until it is fixed, a click opening the panel
 * on the clip), what the search finds of them (the cinematics and their markers), an entry of the panel read back,
 * tracks.json brought in once, and a letter of the search that is a prefix only alone or before a space
 */
import { describe, expect, it } from 'vitest'
import { type CinematicDef, readCinematic, writeCinematic } from '@v12-engine/client'
import { defineLane, LaneRegistry } from '@v12-engine/client'
import { BUILT_IN_LANES } from '@v12-engine/client'
import { CinematicFiles } from '#editor/editor/cinematic'
import {
	CinematicCatalog,
	cinematicEntry,
	cinematicItemProblems,
	cinematicProblems,
	cinematicSearch,
	namesOf,
	readCinematicEntry
} from '#editor/editor/cinematicCatalog'
import { type EditorFiles, EditorGameFiles } from '#editor/editor/gameFiles'
import { searchEntries } from '#editor/editor/search'

const lanes = new LaneRegistry(BUILT_IN_LANES)

const names = {
	units: new Set(['hero', 'gatekeeper']),
	regions: new Set(['valley']),
	cameras: new Set(['gate']),
	paths: new Set(['road']),
	cinematics: new Set(['td.intro', 'td.boss'])
}

function intro(): CinematicDef {
	return readCinematic(
		{
			id: 'td.intro',
			refs: { king: { name: 'aldric' }, spot: { region: 'valley' }, guard: { query: { type: 'footman', near: 'nobody' } } },
			params: { road: { kind: 'points' } },
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { view: 'gate' } },
						{ at: 2, value: { view: 'tower' } },
						{ at: 4, value: { rail: 'river', distance: 20, pitch: 0.8 } },
						{ at: 5, for: 2, follow: ['hero', 'ghost'] }
					]
				},
				{ id: 'dialog', kind: 'dialog', items: [{ at: 1, speaker: 'hero', text: 'Here.' }] },
				{
					id: 'units',
					kind: 'units',
					items: [
						{ at: 1, unit: 'hero', clip: 'cheer' },
						{ at: 2, unit: 'villain', clip: 'roar' },
						{ at: 3, unit: 'king', clip: 'wave' }
					]
				},
				{ id: 'control', kind: 'control', items: [{ at: 6, include: 'td.outro' }] },
				{ id: 'cheer', kind: 'melee.cheer', items: [{ at: 1 }] }
			],
			markers: [{ at: 2, name: 'gate' }]
		},
		{ lanes: lanes.list(), log: { warn: () => {}, info: () => {}, error: () => {}, debug: () => {} } as never }
	)
}

describe('the names a cinematic gives, against the map', () => {
	it('says each name the map has not, where it is, and opens the panel on it', () => {
		const problems = cinematicProblems(intro(), names, lanes)
		const messages = problems.map((problem) => problem.message)
		expect(messages).toEqual([
			'td.intro: the ref king: no unit is called "aldric" on the map',
			'td.intro: the ref guard: it is near "nobody", which is neither a ref nor a unit of the map',
			'td.intro: the map has no view "tower", Camera at 2s',
			'td.intro: the map has no path "river" to run along, Camera at 4s',
			'td.intro: no unit is called "ghost" on the map, Camera at 5s',
			'td.intro: no unit is called "villain" on the map, Units at 2s',
			'td.intro: there is no cinematic "td.outro" to include, Control at 6s',
			'td.intro: nothing plays a lane of the kind melee.cheer (no lane of the game’s is registered for it)'
		])
		// a ref's name (king) and a unit of the map (hero) are names a lane may give
		expect(messages.some((message) => message.includes('"king"') || message.includes('"hero"'))).toBe(false)
		expect(problems.every((problem) => problem.rule === 'cinematic' && !problem.error)).toBe(true)
		expect(problems[2].reveal).toEqual({ panel: 'cinematic', entry: cinematicEntry.item('td.intro', 'camera', 1) })
		// renamed back on the map: no longer a problem
		const fixed = cinematicProblems(intro(), { ...names, units: new Set([...names.units, 'villain', 'ghost', 'aldric']) }, lanes)
		expect(fixed.some((problem) => problem.message.includes('villain'))).toBe(false)
	})

	it('takes a unit the cinematic puts down itself (the director’s spawn) for one that is there (campaign plan CI1)', () => {
		const def = readCinematic(
			{
				id: 'td.riders',
				lanes: [
					{
						id: 'units',
						kind: 'units',
						items: [
							{ at: 1, unit: 'rider', spawn: 'knight', owner: 1, place: { x: 4, z: 4 } },
							{ at: 2, unit: 'rider', order: 'move', to: { x: 9, z: 9 } },
							{ at: 3, unit: 'stranger', order: 'move', to: { x: 9, z: 9 } }
						]
					}
				]
			},
			{ lanes: lanes.list(), log: { warn: () => {}, info: () => {}, error: () => {}, debug: () => {} } as never }
		)
		expect(cinematicProblems(def, names, lanes).map((problem) => problem.message)).toEqual([
			'td.riders: no unit is called "stranger" on the map, Units at 3s'
		])
	})

	it('hears a lane of the game’s own check its items', () => {
		const cheer = defineLane({
			kind: 'melee.cheer',
			name: 'Cheers',
			editor: { color: '#fff', fields: [{ key: 'who', kind: 'unit' }], check: (item) => ((item as { loud?: boolean }).loud ? 'too loud' : undefined) }
		})
		const def = readCinematic(
			{ id: 'c', lanes: [{ id: 'cheer', kind: 'melee.cheer', items: [{ at: 1, who: 'nobody', loud: true }] }], markers: [] },
			{ lanes: [cheer] }
		)
		expect(cinematicProblems(def, names, new LaneRegistry([cheer])).map((problem) => problem.message)).toEqual([
			'c: no unit is called "nobody" on the map, Cheers at 1s',
			'c: too loud, Cheers at 1s'
		])
	})

	it('says a sound the game’s files have not, once they are known', () => {
		const def = readCinematic({
			id: 'c',
			lanes: [
				{
					id: 'audio',
					kind: 'audio',
					items: [
						{ at: 1, sound: 'gong' },
						{ at: 2, stinger: 'horn' },
						{ at: 3, music: 'nowhere' }
					]
				}
			],
			markers: []
		})
		expect(cinematicProblems(def, { ...names, sounds: new Set(['horn']) }, lanes).map((problem) => problem.message)).toEqual([
			'c: the game has no sound "gong", Audio at 1s'
		])
		// the files not known yet: nothing said
		expect(cinematicProblems(def, names, lanes)).toEqual([])
	})

	it('says a video the game’s files have not, on its clip too, once their listing is read; an address is not the game’s', () => {
		const def = readCinematic({
			id: 'c',
			lanes: [
				{
					id: 'video',
					kind: 'video',
					items: [
						{ at: 1, for: 2, video: 'gone.mp4' },
						{ at: 4, for: 1, video: 'intro.mp4' },
						{ at: 6, for: 1, video: 'https://example.com/a.mp4' }
					]
				}
			],
			markers: []
		})
		const known = { ...names, videos: new Set(['intro.mp4']) }
		expect(cinematicProblems(def, known, lanes).map((problem) => problem.message)).toEqual(['c: the game has no video "gone.mp4", Video at 1s'])
		expect(cinematicItemProblems(def, known, lanes)).toEqual(new Map([['video:0', ['the game has no video "gone.mp4"']]]))
		expect(cinematicProblems(def, names, lanes)).toEqual([])
		// what the editor knows of them: the map's, the game's, the shared ones, once the listing is read; nothing before
		const editor = {
			map: { objects: [], regions: [], cameras: [], paths: [] },
			view: {},
			assets: { manifest: { videos: ['intro.mp4'], music: [], sounds: {} }, soundNames: () => [] },
			pack: { 'videos/own.webm': 'blob:own' },
			assetIndex: { all: [] as { kind: string; path: string; place: string }[] }
		}
		expect(namesOf(editor as never, []).videos).toBeUndefined()
		editor.assetIndex.all = [{ kind: 'video', path: 'videos/shared.mp4', place: 'project' }]
		expect([...(namesOf(editor as never, []).videos ?? [])].sort()).toEqual(['intro.mp4', 'own.webm', 'shared.mp4'])
	})

	it('reads back the entries of the panel', () => {
		expect(readCinematicEntry(cinematicEntry.cinematic('td.intro'))).toEqual({ id: 'td.intro' })
		expect(readCinematicEntry(cinematicEntry.marker('td.intro', 2))).toEqual({ id: 'td.intro', marker: 2 })
		expect(readCinematicEntry(cinematicEntry.item('td.intro', 'game:lane', 3))).toEqual({ id: 'td.intro', item: { lane: 'game:lane', index: 3 } })
		expect(readCinematicEntry('nothing')).toBeUndefined()
	})
})

/** An editor as the catalogue reads it: its files in memory, a map with a footman named hero, nothing of the game's */
function editorOf(kept: Map<string, string>) {
	const store: EditorFiles = {
		read: async (path) => kept.get(path),
		write: async (path, text) => void kept.set(path, text),
		list: async (dir = '') => [...kept.keys()].filter((path) => path.startsWith(`${dir}/`)),
		remove: async (path) => void kept.delete(path)
	}
	const editor = {
		files: new EditorGameFiles(store, () => {}),
		view: {},
		map: { objects: [{ id: 1, type: 'footman', name: 'hero' }], regions: [], cameras: [], paths: [] },
		doc: { version: 1 }
	}
	const catalog = new CinematicCatalog(editor as never)
	;(editor as Record<string, unknown>).cinematics = catalog
	return { editor, catalog }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the catalogue of the game’s cinematics', () => {
	it('reads every one, keeps them as they change, and says the problems of the map as it is now', async () => {
		const kept = new Map<string, string>([
			[
				'cinematics/a.json',
				writeCinematic(
					readCinematic({
						id: 'a',
						lanes: [{ id: 'units', kind: 'units', items: [{ at: 1, unit: 'hero', clip: 'cheer' }] }],
						markers: [{ at: 1, name: 'go' }]
					})
				)
			],
			['cinematics/broken.json', '{ not json']
		])
		const { editor, catalog } = editorOf(kept)
		catalog.start()
		await settle()
		await settle()
		expect(catalog.ids()).toEqual(['a', 'broken'])
		expect([...catalog.defs().keys()]).toEqual(['a'])
		expect(catalog.problems().map((problem) => [problem.message.slice(0, 32), !!problem.error])).toEqual([['cinematics/broken.json does not ', true]])
		// the unit renamed on the map: a problem, until it is named so again
		editor.map.objects[0].name = 'king'
		editor.doc.version++
		expect(catalog.problems().map((problem) => problem.message)).toContain('a: no unit is called "hero" on the map, Units at 1s')
		editor.map.objects[0].name = 'hero'
		editor.doc.version++
		expect(catalog.problems()).toHaveLength(1)
		// one written here is read again at once; a new one is in the list
		const files = new CinematicFiles(editor.files)
		await files.write({ ...catalog.defs().get('a')!, id: 'b' })
		await settle()
		await settle()
		expect(catalog.ids()).toEqual(['a', 'b', 'broken'])
		// the search finds the cinematics and their markers
		const found = cinematicSearch(editor as never)
		expect(found.map((entry) => [entry.id, entry.label])).toEqual([
			['c:a', 'a'],
			['m:a:0', 'go'],
			['c:b', 'b'],
			['m:b:0', 'go']
		])
		await files.remove('b')
		await settle()
		expect(catalog.ids()).toEqual(['a', 'broken'])
		catalog.dispose()
	})

	it('brings tracks.json in once, deleting nothing', async () => {
		const kept = new Map<string, string>()
		const { editor } = editorOf(kept)
		const files = new CinematicFiles(editor.files)
		const track = { length: 2, camera: [{ at: 0, view: 'gate' }], lines: [{ at: 1, speaker: 'hero', text: 'Hi' }], clips: [] }
		expect(await files.importTracks({ 'td.intro': track, 'boss entrance': track } as never)).toEqual(['td.intro', 'boss-entrance'])
		expect(await files.importTracks({ 'td.intro': track } as never)).toEqual([])
		expect((await files.read('boss-entrance'))?.lanes.map((lane) => lane.kind)).toContain('dialog')
	})
})

describe('a prefix of the search', () => {
	it('is a sign at once, and a letter alone or before a space', () => {
		const found = [
			{ source: 'panel:cinematic', id: 'c:intro', label: 'intro', kind: 'Cinematic', run: () => {} },
			{ source: 'editor', id: 'cliffs', label: 'Cliffs', kind: 'Tool', run: () => {} }
		]
		const prefixes = { c: 'panel:cinematic' }
		const labels = (query: string) => searchEntries(found, query, { prefixes }).map((each) => each.label)
		expect(labels('cliffs')).toEqual(['Cliffs'])
		expect(labels('c intro')).toEqual(['intro'])
		expect(labels('c')).toEqual(['intro'])
	})
})
