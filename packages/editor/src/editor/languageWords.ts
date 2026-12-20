import type { MessagesFile, MessageWords, NameKind } from '@v12-engine/client'
import { CLIENT_WORDS, engineWords } from '@v12-engine/client/common'
import type { Registry } from '@v12-engine/engine'
import { readCsv, writeCsv } from './csv'

/*
 * The game's words in each of its languages, as a table (campaign plan LO2): every key there is to say (the client's,
 * the engine's, the game's, the plain texts of its maps, campaign and cinematics) and every name of what it defines,
 * each with its source (what the game's first language says) and its words in each other language. A translation keeps
 * a hash of the source it was made from (`MessagesFile.sources`): one whose source changed since is stale. Out to CSV
 * and back in, a row a key and a column a language.
 */

/**
 * Where the game's languages are kept among its files, a table each: `languages/he.json`
 *
 * @beta
 */
export const LANGUAGES_FOLDER = 'languages'

/**
 * Which table of a language a row is of: what keys say (`messages`), or what definitions are called (`names`)
 *
 * @beta
 */
export type WordTable = 'messages' | 'names'

/**
 * Where a key is from: the client's own words, the engine's, the game's view (its messages and its races'), a map's
 * plain texts (objectives, mission rules' lines), the campaign's, a cinematic's lines, a name of a definition, or only
 * a language's table
 *
 * @beta
 */
export type WordFrom = 'client' | 'engine' | 'game' | 'map' | 'campaign' | 'cinematic' | 'name' | 'table'

/**
 * A key of the game's to put in words: what it is, where it is from, and its source where it has words of its own (a
 * cinematic's line); the key itself is the source where nothing else says it (plain text is its own key)
 *
 * @beta
 */
export interface WordText {
	/** The key of the text, which the game says it by */
	key: string
	/** Where the key is from: the client, the engine, the game, a map, the campaign, a cinematic, a name or only a table */
	from: WordFrom
	/** The words of the text in the game's first language, where the text has words of its own */
	source?: string
}

/**
 * A row of the table: a key of a table (`names` for what a definition is called), where it is from, its source (what
 * the game's first language says, or the code where it has no words for it), its words in each language that has
 * some, and the languages whose words were made from another source than it has now
 *
 * @beta
 */
export interface WordRow {
	/** The key of the row, its identity in its table */
	key: string
	/** Which table the row is in: messages or the names of definitions */
	table: WordTable
	/** Where the key is from */
	from: WordFrom
	/** The words the game's first language says, or the code where it has none */
	source: string
	/** The words in each language that has some, by the language's id */
	words: Readonly<Record<string, string>>
	/** The languages whose words were made from another source than the row has now */
	stale: readonly string[]
}

/**
 * What the table is gathered from: the game's languages in order (the first its own) and their tables as read, the
 * view's words, the registry's definitions, the speakers, and the plain texts of the maps, the campaign and the
 * cinematics
 *
 * @beta
 */
export interface WordsSources {
	/** The game's languages in order; the first is its own */
	languages: readonly string[]
	/** The languages' tables as they were read, by language */
	tables: Readonly<Record<string, MessagesFile>>
	/** The view's own words (`GameView.hud.messages`) */
	messages?: Readonly<Record<string, MessageWords>>
	/** Each race's words (`GameView.races`), said as `race.<race>.<key>` */
	races?: Readonly<Record<string, { messages?: Readonly<Record<string, MessageWords>> }>>
	/** The speakers of the cinematics and the lines (`GameView.cinematics.speakers`), by id */
	speakers?: Readonly<Record<string, { name: string }>>
	/** The registry whose definitions give the `names` rows */
	registry?: Registry
	/** The plain texts of the maps, campaign and cinematics that need words */
	texts?: readonly WordText[]
}

/**
 * A short hash of a source's words (FNV-1a, 32 bits, in hex): what a translation keeps of what it was made from
 *
 * @beta
 */
export function sourceHash(text: string): string {
	let hash = 0x811c9dc5
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i)
		hash = Math.imul(hash, 0x01000193)
	}
	return (hash >>> 0).toString(16).padStart(8, '0')
}

/** A param that stands for itself, `{player}`, as words in code are given it to say their English */
const SAMPLE: Record<string, unknown> = new Proxy({}, { get: (_, param) => (typeof param === 'string' ? `{${param}}` : undefined) })

/** What words say in English: as written, or a function's said with params standing for themselves (none where it throws) */
function said(words: MessageWords | undefined, registry: Registry | undefined): string | undefined {
	if (words === undefined || typeof words === 'string') return words
	try {
		return words(SAMPLE as never, registry as Registry, {})
	} catch {
		return undefined
	}
}

/** The names a definition has, by `<kind>.<id>`, and what it says it is: the registry's and the speakers' */
function names(sources: WordsSources): { key: string; source: string }[] {
	const out: { key: string; source: string }[] = []
	const add = (kind: NameKind, id: string, def: { name?: string; description?: string }) => {
		out.push({ key: `${kind}.${id}`, source: def.name ?? id })
		if (def.description) out.push({ key: `${kind}.${id}.description`, source: def.description })
	}
	const registry = sources.registry
	if (registry) {
		for (const def of registry.units.all()) add('unit', def.id, def)
		for (const def of registry.abilities.all()) add('ability', def.id, def)
		for (const def of registry.items.all()) add('item', def.id, def)
		for (const def of registry.upgrades.all()) add('upgrade', def.id, def)
		for (const def of registry.buffs.all()) add('buff', def.id, def as { name?: string; description?: string })
		for (const def of registry.resources) add('resource', def.id, def)
		for (const def of registry.races.all()) add('race', def.id, def)
	}
	for (const [id, speaker] of Object.entries(sources.speakers ?? {})) add('speaker', id, speaker)
	return out
}

/**
 * Every key and name of the game in a table, a row each, in the order of where they are from (the game's, its maps',
 * its campaign's, its cinematics', the names, the engine's, the client's, then what only a language's table has): the
 * source of each and its words in each language, and where those are stale
 *
 * @beta
 */
export function gatherWords(sources: WordsSources): WordRow[] {
	const [first] = sources.languages
	const firstTable = (first !== undefined && sources.tables[first]) || {}
	const rows = new Map<string, WordRow>()
	const id = (table: WordTable, key: string) => `${table}:${key}`
	const put = (table: WordTable, key: string, from: WordFrom, code: string | undefined) => {
		if (!key || rows.has(id(table, key))) return
		const source = firstTable[table]?.[key] ?? code ?? key
		const words: Record<string, string> = {}
		const stale: string[] = []
		for (const language of sources.languages) {
			const file = sources.tables[language]
			const said = file?.[table]?.[key]
			if (said === undefined) continue
			words[language] = said
			const made = file?.sources?.[table]?.[key]
			if (language !== first && made !== undefined && made !== sourceHash(source)) stale.push(language)
		}
		rows.set(id(table, key), { key, table, from, source, words, stale })
	}
	const { registry } = sources
	for (const [key, words] of Object.entries(sources.messages ?? {})) put('messages', key, 'game', said(words, registry))
	for (const [race, look] of Object.entries(sources.races ?? {}))
		for (const [key, words] of Object.entries(look.messages ?? {})) put('messages', `race.${race}.${key}`, 'game', said(words, registry))
	for (const from of ['map', 'campaign', 'cinematic'] as const)
		for (const text of sources.texts ?? []) if (text.from === from) put('messages', text.key, from, text.source)
	for (const text of sources.texts ?? []) put('messages', text.key, text.from, text.source)
	for (const name of names(sources)) put('names', name.key, 'name', name.source)
	for (const [key, words] of Object.entries(engineWords)) put('messages', key, 'engine', said(words as MessageWords, registry))
	for (const [key, words] of Object.entries(CLIENT_WORDS)) put('messages', key, 'client', words)
	for (const language of sources.languages)
		for (const table of ['messages', 'names'] as const)
			for (const key of Object.keys(sources.tables[language]?.[table] ?? {})) put(table, key, 'table', undefined)
	return [...rows.values()]
}

/** The columns of the table as CSV before the languages' */
const HEAD = ['key', 'table', 'source'] as const

/**
 * The table as CSV: `key,table,source` and a column a language (by its id), a row a key, quoted where a field needs it
 * (commas, quotes, new lines); a byte order mark first, so a spreadsheet reads it as UTF-8 (Hebrew, Arabic)
 *
 * @beta
 */
export function wordsCsv(rows: readonly WordRow[], languages: readonly string[]): string {
	return `﻿${writeCsv([[...HEAD, ...languages], ...rows.map((row) => [row.key, row.table, row.source, ...languages.map((language) => row.words[language] ?? '')])])}`
}

/**
 * A row of a table read from CSV: its key, its table where the file says it, the source it was translated from where it
 * says it (an empty cell says none), and its words in each language it has a column of (an empty cell left out)
 *
 * @beta
 */
export interface ReadWordRow {
	/** The key of the row */
	key: string
	/** Which table the row is of, when the file says it */
	table?: WordTable
	/** The source the words were translated from, when the file says it; an empty cell says none */
	source?: string
	/** The words in each language the file has a column of, by language */
	words: Record<string, string>
}

/**
 * A table read from CSV (`wordsCsv`'s, or a spreadsheet's of it): a header with `key` and a column a language, `table`
 * and `source` where it has them. The languages are the columns named as one of `languages`; `unknown` the other
 * columns. Throws where it has no `key` column
 *
 * @beta
 */
export function readWordsCsv(text: string, languages: readonly string[]): { rows: ReadWordRow[]; languages: string[]; unknown: string[] } {
	const [header, ...lines] = readCsv(text)
	if (!header) return { rows: [], languages: [], unknown: [] }
	const names = header.map((cell) => cell.trim())
	const at = (name: string) => names.findIndex((cell) => cell.toLowerCase() === name)
	const keyAt = at('key')
	if (keyAt < 0) throw new Error('The table has no key column: its first line names the columns, key, table, source and a language each')
	const tableAt = at('table')
	const sourceAt = at('source')
	const columns = names.flatMap((name, index) => (languages.includes(name) ? [{ name, index }] : []))
	const unknown = names.filter((name, index) => name && index !== keyAt && index !== tableAt && index !== sourceAt && !languages.includes(name))
	const rows = lines.flatMap((line): ReadWordRow[] => {
		const key = line[keyAt]?.trim()
		if (!key) return []
		const table = line[tableAt]?.trim()
		if (tableAt >= 0 && table && table !== 'messages' && table !== 'names')
			throw new Error(`The row of ${key} is of the table "${table}": messages or names`)
		const words = Object.fromEntries(columns.flatMap(({ name, index }) => (line[index] ? [[name, line[index]]] : [])))
		return [{ key, ...(table && { table: table as WordTable }), ...(sourceAt >= 0 && line[sourceAt] && { source: line[sourceAt] }), words }]
	})
	return { rows, languages: columns.map((column) => column.name), unknown }
}
