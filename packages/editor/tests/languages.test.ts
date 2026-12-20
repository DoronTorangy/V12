/**
 * The game's words in each of its languages in the editor (campaign plan LO2): every key gathered (the client's, the
 * engine's, the game's, its maps', its campaign's, its cinematics') and every name, with its source; a word set as a
 * step of the history into `languages/<id>.json` with the hash of its source, stale once the source changes and kept
 * again; the table out to CSV and back, quotes, commas, new lines and right to left words as they were
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import type { CampaignFile, MessagesFile } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import type { OwnStep } from '#editor/editor/history'
import { readCsv, writeCsv } from '#editor/editor/csv'
import { toCsv } from '#editor/editor/cinematicSubtitles'
import { gatherWords, readWordsCsv, sourceHash, wordsCsv } from '#editor/editor/languageWords'
import { EditorLanguages, type LanguagesHost } from '#editor/editor/parts/languages'

const game: Rules = {
	id: 'words-test',
	name: 'Words',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	items: [{ id: 'ring', name: 'Ring', description: 'A ring of power', effects: [] } as never],
	victory: null
}

/** Words a translator would break a CSV with: quotes, commas, a new line, spaces at the ends, Hebrew */
const HARD = ['He said "hold", then, left', 'two\nlines', '  spaced  ', 'אין מספיק "זהב", עדיין', 'plain']

/** The languages part over a game's files held in memory, a history, a map with an objective and a rule, a campaign and a cinematic */
function languagesOver(files: Record<string, string> = {}, view: Record<string, unknown> = {}) {
	const done: OwnStep[] = []
	const taken: [string, MessagesFile][] = []
	const map = createMap({ width: 16, depth: 16, tileset: [] })
	map.data.objectives = [{ id: 'm.gate', text: 'Hold the gate', detail: { key: 'm.gate.detail' } }]
	map.data.rules = [{ id: 'r', when: { told: 'bell' }, do: [{ say: { speaker: 'commander', text: 'The bell rings' } }] }]
	const campaign: CampaignFile = {
		id: 'road',
		name: 'The Long Road',
		missions: [{ id: 'one', name: 'Homecoming', map: 'home', debrief: { text: 'Well done' } }]
	}
	const host = {
		changes: new EditorChanges(),
		game: 'words-test',
		file: 'home',
		map,
		registry: createRegistry(game),
		view: {
			languages: { en: {}, he: () => Promise.resolve({ messages: { queueFull: 'from the code' } }) },
			hud: { messages: { 'game.hello': 'Hello {player}', supplyBlocked: 'Build farms' } },
			races: { undead: { messages: { supplyBlocked: 'Raise spires' } } },
			cinematics: { speakers: { commander: { name: 'The commander' } } },
			...view
		},
		files: {
			read: async (path: string) => files[path],
			write: async (path: string, text: string) => void (files[path] = text)
		},
		history: { step: (step: OwnStep) => (step.do(), done.push(step)) },
		project: { has: () => false },
		campaign: { file: () => campaign, load: async () => campaign },
		cinematics: {
			defs: () =>
				new Map([
					[
						'intro',
						{ id: 'intro', lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0, for: 2, speaker: 'commander', key: 'intro.1', text: 'Ride on' }] }] }
					]
				])
		},
		takeLanguage: (id: string, table: MessagesFile) => void taken.push([id, table])
	}
	return { languages: new EditorLanguages(host as unknown as LanguagesHost), files, done, taken, host }
}

describe('CSV', () => {
	it('goes out and comes back as it was: quotes, commas, new lines, spaces at the ends and Hebrew', () => {
		const rows = [['key', 'he'], ...HARD.map((words, i) => [`k${i}`, words])]
		const text = writeCsv(rows)
		expect(text).toContain('"He said ""hold"", then, left"')
		expect(readCsv(text)).toEqual(rows)
		// a byte order mark and Windows' line ends read as well
		expect(readCsv(`﻿${text.replace(/\n/g, '\r\n').replace('two\r\nlines', 'two\nlines')}`)).toEqual(rows)
		// the cinematics' lines to translate are the same CSV
		expect(readCsv(toCsv([{ key: 'td.1', speaker: 'a', text: HARD[0] }]))).toEqual([
			['key', 'speaker', 'text'],
			['td.1', 'a', HARD[0]]
		])
	})

	it('of the table: a column a language, each row read back with its table and source', () => {
		const rows = HARD.map((words, i) => ({
			key: `k${i}`,
			table: i === 4 ? ('names' as const) : ('messages' as const),
			from: 'game' as const,
			source: `source, "${i}"`,
			words: { he: words, ar: i === 1 ? '' : `ع ${i}` },
			stale: []
		}))
		const text = wordsCsv(rows, ['he', 'ar'])
		expect(text.startsWith('﻿key,table,source,he,ar\n')).toBe(true)
		const read = readWordsCsv(text, ['en', 'he', 'ar'])
		expect(read.languages).toEqual(['he', 'ar'])
		expect(read.unknown).toEqual([])
		expect(read.rows).toEqual(
			rows.map((row) => ({
				key: row.key,
				table: row.table,
				source: row.source,
				words: Object.fromEntries(Object.entries(row.words).filter(([, said]) => said))
			}))
		)
		// a spreadsheet's own: other columns said, a column that is no language, no key column refused
		expect(readWordsCsv('Key,fr,notes\nqueueFull,La file est pleine,x\n', ['en', 'fr'])).toEqual({
			rows: [{ key: 'queueFull', words: { fr: 'La file est pleine' } }],
			languages: ['fr'],
			unknown: ['notes']
		})
		expect(() => readWordsCsv('he\nשלום\n', ['he'])).toThrow(/key column/)
	})
})

describe('the game’s words in the editor', () => {
	it('gathers every key: the client’s, the engine’s, the game’s and its races’, the map’s, the campaign’s, the cinematics’, and the names', async () => {
		const { languages } = languagesOver({ 'languages/he.json': JSON.stringify({ messages: { 'only.here': 'רק כאן' } }) })
		await languages.load()
		const rows = languages.rows()
		const of = (key: string, table: 'messages' | 'names' = 'messages') => rows.find((row) => row.key === key && row.table === table)
		expect(of('card.move')).toMatchObject({ from: 'client', source: 'Move' })
		expect(of('queueFull')).toMatchObject({ from: 'engine', source: 'The queue is full' })
		// words in code said with their params standing for themselves
		expect(of('surrendered')).toMatchObject({ from: 'engine', source: '{player} gave up' })
		expect(of('game.hello')).toMatchObject({ from: 'game', source: 'Hello {player}' })
		expect(of('supplyBlocked')).toMatchObject({ from: 'game', source: 'Build farms' })
		expect(of('race.undead.supplyBlocked')).toMatchObject({ from: 'game', source: 'Raise spires' })
		expect(of('Hold the gate')).toMatchObject({ from: 'map', source: 'Hold the gate' })
		expect(of('m.gate.detail')).toMatchObject({ from: 'map' })
		expect(of('The bell rings')).toMatchObject({ from: 'map' })
		expect(of('The Long Road')).toMatchObject({ from: 'campaign' })
		expect(of('Well done')).toMatchObject({ from: 'campaign' })
		expect(of('intro.1')).toMatchObject({ from: 'cinematic', source: 'Ride on' })
		expect(of('unit.footman', 'names')).toMatchObject({ from: 'name', source: 'Footman' })
		expect(of('item.ring', 'names')).toMatchObject({ source: 'Ring' })
		expect(of('item.ring.description', 'names')).toMatchObject({ source: 'A ring of power' })
		expect(of('unit.footman.description', 'names')).toBeUndefined()
		expect(of('speaker.commander', 'names')).toMatchObject({ source: 'The commander' })
		expect(of('only.here')).toMatchObject({ from: 'table', source: 'only.here', words: { he: 'רק כאן' } })
		expect(languages.keys()).toContain('unit.footman')
		// a key once, where it is first from
		expect(rows.filter((row) => row.key === 'supplyBlocked')).toHaveLength(1)
	})

	it('reads a language without a file as the view gives it, and the first language’s words are the source', async () => {
		const { languages } = languagesOver(
			{},
			{
				languages: {
					en: { messages: { queueFull: 'No room in the queue' } },
					he: () => Promise.resolve({ default: { messages: { queueFull: 'התור מלא' } } })
				}
			}
		)
		await languages.load()
		expect(languages.row('queueFull')).toMatchObject({ source: 'No room in the queue', words: { en: 'No room in the queue', he: 'התור מלא' } })
	})

	it('sets a word as a step into the language’s file, with its source’s hash; stale once the source changes, kept again', async () => {
		const { languages, files, done, taken, host } = languagesOver({ 'languages/he.json': JSON.stringify({ dir: 'rtl', messages: {} }) })
		await languages.load()
		await languages.set('he', 'game.hello', 'שלום {player}')
		await languages.set('he', 'unit.footman', 'רגלי', 'names')
		expect(done.map((step) => step.name)).toEqual(['Say game.hello in he', 'Say unit.footman in he'])
		const file = JSON.parse(files['languages/he.json']) as MessagesFile
		expect(file).toEqual({
			dir: 'rtl',
			messages: { 'game.hello': 'שלום {player}' },
			sources: { messages: { 'game.hello': sourceHash('Hello {player}') }, names: { 'unit.footman': sourceHash('Footman') } },
			names: { 'unit.footman': 'רגלי' }
		})
		expect(taken.at(-1)).toEqual(['he', file])
		expect(languages.stale('he')).toEqual([])

		// the source changed: stale, until kept
		;(host.view.hud.messages as Record<string, string>)['game.hello'] = 'Greetings, {player}'
		expect(languages.stale('he')).toEqual(['game.hello'])
		expect(languages.row('game.hello')?.stale).toEqual(['he'])
		await languages.keep('he', 'game.hello')
		expect(languages.stale('he')).toEqual([])
		expect(languages.word('he', 'game.hello')).toBe('שלום {player}')

		// undone, the file is as it was before
		done.at(-1)!.undo()
		expect(languages.stale('he')).toEqual(['game.hello'])
		// words taken out take their source with them
		await languages.set('he', 'game.hello', '')
		expect((JSON.parse(files['languages/he.json']) as MessagesFile).sources).toEqual({ names: { 'unit.footman': sourceHash('Footman') } })
		await expect(languages.set('fr', 'queueFull', 'x')).rejects.toThrow(/no language fr/)
	})

	it('exports the table to CSV and imports it back as one step, a row translated from an older source stale', async () => {
		const { languages, files, done } = languagesOver({ 'languages/he.json': '{}' })
		await languages.load()
		const text = languages.exportCsv()
		const [header, ...lines] = readCsv(text)
		expect(header).toEqual(['key', 'table', 'source', 'he'])
		expect(lines.find((line) => line[0] === 'unit.footman')).toEqual(['unit.footman', 'names', 'Footman', ''])
		const translated = writeCsv([
			header,
			['queueFull', 'messages', 'The queue is full', HARD[3]],
			['game.hello', 'messages', 'Hello there {player}', 'שלום\n{player}'],
			['unit.footman', '', '', 'רגלי'],
			['not.yet', 'messages', '', 'עוד לא']
		])
		const result = await languages.importCsv(translated)
		expect(result).toEqual({ changed: 4, languages: ['he'], unknown: ['not.yet'], columns: [] })
		expect(done.map((step) => step.name)).toEqual(['Import words from CSV'])
		expect(languages.word('he', 'queueFull')).toBe(HARD[3])
		expect(languages.word('he', 'game.hello')).toBe('שלום\n{player}')
		expect(languages.word('he', 'unit.footman', 'names')).toBe('רגלי')
		// translated from another source than the game's now
		expect(languages.stale('he')).toEqual(['game.hello'])
		// out again, as it came in
		const again = readCsv(languages.exportCsv())
		expect(again.find((line) => line[0] === 'queueFull')).toEqual(['queueFull', 'messages', 'The queue is full', HARD[3]])
		// the same table again changes nothing
		expect((await languages.importCsv(translated)).changed).toBe(0)
		done[0].undo()
		expect(JSON.parse(files['languages/he.json'])).toEqual({})
	})

	it('marks stale only what was translated from another source, and leaves words with no source kept', () => {
		const rows = gatherWords({
			languages: ['en', 'he'],
			tables: {
				en: {},
				he: { messages: { queueFull: 'התור מלא', defeated: 'הובסת' }, sources: { messages: { queueFull: sourceHash('Something else') } } }
			}
		})
		expect(rows.find((row) => row.key === 'queueFull')?.stale).toEqual(['he'])
		expect(rows.find((row) => row.key === 'defeated')?.stale).toEqual([])
	})
})
