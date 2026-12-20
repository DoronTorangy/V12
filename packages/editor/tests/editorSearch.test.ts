/**
 * Search everything (S49), as far as it is data: what a search finds and in what order (the words anywhere in an
 * entry, labels that start with them first, what was used last before the rest), a first character that searches one
 * kind alone, and sources added and taken out
 */
import { describe, expect, it } from 'vitest'
import type { EditorClient } from '#editor/editor/EditorClient'
import { EditorSearch, editorSearchSources, type FoundEntry, SETTING_PLACES, searchEntries, settingEntriesOf, splitPrefix } from '#editor/editor/search'

const entry = (source: string, id: string, label: string, more: Partial<FoundEntry> = {}): FoundEntry => ({
	source,
	id,
	label,
	kind: 'Thing',
	run: () => {},
	...more
})

const found: FoundEntry[] = [
	entry('actions', 'save', 'Save the map', { detail: 'Ctrl S' }),
	entry('actions', 'undo', 'Undo', { detail: 'Ctrl Z' }),
	entry('put-down', 'footman', 'Footman', { words: 'soldier' }),
	entry('map', 'object:4', 'Footman 4'),
	entry('map', 'named:gate', 'North gate'),
	entry('settings', 'fog', 'Sky and mist', { words: 'fog clouds' }),
	entry('files', 'map:arena', 'arena.map.json')
]
const prefixes = { '>': 'actions', '@': 'map', '#': 'files' }
const labels = (list: FoundEntry[]) => list.map((each) => each.label)

describe('a search', () => {
	it('finds every word anywhere in an entry: its label, kind, detail or hidden words', () => {
		expect(labels(searchEntries(found, 'fog'))).toEqual(['Sky and mist'])
		expect(labels(searchEntries(found, 'ctrl s'))).toEqual(['Save the map'])
		expect(labels(searchEntries(found, 'soldier'))).toEqual(['Footman'])
		expect(searchEntries(found, 'nothing like it')).toEqual([])
	})

	it('puts the label that is what was typed first, then those that start with it, then those with a word that does, then the rest', () => {
		const more = [entry('put-down', 'w', 'Southnorthern'), entry('put-down', 'x', 'A man of the north'), ...found, entry('put-down', 'y', 'North')]
		// (among equals, the order of the sources)
		expect(labels(searchEntries(more, 'north'))).toEqual(['North', 'North gate', 'A man of the north', 'Southnorthern'])
		expect(labels(searchEntries(found, 'footman'))[0]).toBe('Footman')
	})

	it('finds what a typo meant, after everything found as typed, unless the entry’s source says not', () => {
		expect(labels(searchEntries(found, 'fotman'))).toEqual(['Footman', 'Footman 4'])
		expect(labels(searchEntries(found, 'gaet'))).toEqual(['North gate'])
		// as typed first: Footman has `foot`, the gate is nearly `foto`
		expect(labels(searchEntries([...found, entry('map', 'named:foto', 'Foto')], 'foot'))).toEqual(['Footman', 'Footman 4', 'Foto'])
		expect(labels(searchEntries(found, 'fotman', { fuzzy: false }))).toEqual([])
		expect(labels(searchEntries(found, 'fotman', { fuzzy: (entry) => entry.source !== 'map' }))).toEqual(['Footman'])
		// what is typed as it is still finds, whatever `fuzzy` says
		expect(labels(searchEntries(found, 'footman', { fuzzy: false }))).toEqual(['Footman', 'Footman 4'])
	})

	it('splits a first character that searches one kind alone from the words', () => {
		expect(splitPrefix('>save', prefixes)).toEqual({ only: 'actions', text: 'save' })
		expect(splitPrefix('# arena', prefixes)).toEqual({ only: 'files', text: ' arena' })
		expect(splitPrefix('wall', { w: 'waves' })).toEqual({ text: 'wall' })
		expect(splitPrefix('w all', { w: 'waves' })).toEqual({ only: 'waves', text: ' all' })
		expect(splitPrefix('>save')).toEqual({ text: '>save' })
	})

	it('searches one kind alone after its first character', () => {
		expect(labels(searchEntries(found, '@foot', { prefixes }))).toEqual(['Footman 4'])
		expect(labels(searchEntries(found, '>', { prefixes }))).toEqual(['Save the map', 'Undo'])
		expect(labels(searchEntries(found, '# arena', { prefixes }))).toEqual(['arena.map.json'])
		// a character that is no source's is a word like the rest
		expect(searchEntries(found, '>', {})).toEqual([])
	})

	it('shows what was used last with nothing typed, and before the rest with words', () => {
		const recent = ['map:object:4', 'actions:undo']
		expect(labels(searchEntries(found, '', { recent }))).toEqual(['Footman 4', 'Undo'])
		expect(labels(searchEntries(found, 'foot', { recent }))).toEqual(['Footman 4', 'Footman'])
	})
})

describe('the editor’s search', () => {
	it('looks in the editor’s own places, with the first characters of VS Code', () => {
		const search = new EditorSearch(editorSearchSources())
		expect(search.sources().map((source) => source.id)).toEqual(['actions', 'tools', 'put-down', 'map', 'files', 'uses', 'fx', 'settings'])
		expect(search.prefixes()).toEqual({ '>': 'actions', '@': 'map', '#': 'files', '?': 'uses' })
	})

	it('lists the actions of a panel alone after the editor’s, though the keys ask them first', async () => {
		const defs = [
			{ id: 'cinematic.play', label: 'Play the cinematic', when: 'cinematic', group: 'The cinematic', default: ['Space'] },
			{ id: 'undo', label: 'Undo', group: 'The map', default: ['Ctrl+Z'] },
			{ id: 'cinematic.stop', label: 'Stop the cinematic', when: 'cinematic', group: 'The cinematic', default: [] },
			{ id: 'save', label: 'Save the map', group: 'The map', default: ['Ctrl+S'] }
		]
		const editor = {
			playing: () => false,
			keys: { list: () => defs, key: () => '' },
			panels: {
				list: () => [{ id: 'cinematic' }],
				actionsOf: (id: string) => ({ open: `open-${id}`, toggle: `toggle-${id}` }),
				panelOf: () => undefined
			},
			menus: { list: () => [] }
		} as unknown as EditorClient
		const entries = await editorSearchSources()[0]!.entries(editor)
		expect(entries.map((each) => each.id)).toEqual(['undo', 'save', 'cinematic.play', 'cinematic.stop'])
	})

	it('takes sources of a game’s, before another or last, and gives back what takes them out', async () => {
		let told = 0
		const search = new EditorSearch([], () => told++)
		const takeOut = search.add({
			id: 'roads',
			name: 'Roads',
			prefix: '!',
			entries: () => [{ id: 'a', label: 'Where the road starts', kind: 'Road', run: () => {} }]
		})
		search.add(
			{ id: 'first', name: 'First', entries: async () => [{ id: 'b', label: 'Later', kind: 'Fetched', run: () => {} }] },
			{ before: 'roads' }
		)
		search.add({ id: 'broken', name: 'Broken', entries: () => Promise.reject(new Error('no')) })
		expect(search.sources().map((source) => source.id)).toEqual(['first', 'roads', 'broken'])
		expect(search.prefixes()).toEqual({ '!': 'roads' })
		const seen: number[] = []
		const all = await search.gather({} as EditorClient, (now) => seen.push(now.length))
		// what is at hand at once, then the rest as it comes; a source that fails is left out
		expect(seen).toEqual([1, 2])
		expect(all.map((each) => `${each.source}:${each.label}`)).toEqual(['first:Later', 'roads:Where the road starts'])
		takeOut()
		expect(search.sources().map((source) => source.id)).toEqual(['first', 'broken'])
		expect(told).toBe(4)
	})

	it('runs what is picked, and keeps it first among what was used last', async () => {
		const search = new EditorSearch([])
		let ran = 0
		const one = entry('a', '1', 'One', { run: () => void ran++ })
		const two = entry('a', '2', 'Two')
		await search.run(one, {} as EditorClient)
		await search.run(two, {} as EditorClient)
		await search.run(one, {} as EditorClient)
		expect(ran).toBe(2)
		expect(search.recent()).toEqual(['a:1', 'a:2'])
	})

	it('knows where the panels’ settings are, a fold of Map settings or Look each', () => {
		expect(SETTING_PLACES.every((place) => ['map', 'look'].includes(place.panel))).toBe(true)
		// each panel's folds are its content for the search (editor-panels C2), opening it at the fold
		const opened: string[] = []
		const editor = { showSetting: (panel: string, fold: string) => opened.push(`${panel}/${fold}`) } as unknown as EditorClient
		const look = settingEntriesOf('look')(editor) as { id: string; label: string; words?: string; run?: (editor: EditorClient) => unknown }[]
		expect(look.every((entry) => entry.id.startsWith('field:look:'))).toBe(true)
		look.find((entry) => entry.label === 'Sky and mist')!.run!(editor)
		expect(opened).toEqual(['look/Sky and mist'])
		expect(SETTING_PLACES.find((place) => place.words.split(' ').includes('fog'))?.fold).toBe('Sky and mist')
		// the Look panel's settings are found by their names and hints (X6)
		expect(SETTING_PLACES.find((place) => place.words.includes('ground mist'))?.fold).toBe('Sky and mist')
		expect(SETTING_PLACES.find((place) => place.words.split(' ').includes('thickness'))?.fold).toBe('Sky and mist')
		expect(SETTING_PLACES.find((place) => place.words.split(' ').includes('weather'))?.fold).toBe('Weather')
	})
})
