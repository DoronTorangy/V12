import type { GameMap } from '@v12-engine/engine'
import { mapObjectivesOf, type MessageRef, missionRulesOf } from '@v12-engine/engine'
import type { CampaignFile, MessagesFile } from '@v12-engine/client'
import type { EditorClient } from '#editor/editor/EditorClient'
import { localizationRows } from '#editor/editor/cinematicSubtitles'
import {
	gatherWords,
	LANGUAGES_FOLDER,
	readWordsCsv,
	sourceHash,
	type WordRow,
	type WordTable,
	type WordText,
	wordsCsv
} from '#editor/editor/languageWords'

/**
 * What the languages part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type LanguagesHost = Pick<
	EditorClient,
	'campaign' | 'changes' | 'cinematics' | 'file' | 'files' | 'game' | 'history' | 'map' | 'project' | 'registry' | 'takeLanguage' | 'view'
>

/** The key a map's or a file's words are known by: plain text is its own key */
const keyOf = (text: MessageRef | undefined): string | undefined => (text === undefined ? undefined : typeof text === 'string' ? text : text.key)

/** The plain texts of a map: its objectives' words and more about them, its rules' lines */
function mapTexts(map: Pick<GameMap, 'data'>): WordText[] {
	const texts: WordText[] = []
	const add = (text: MessageRef | undefined) => {
		const key = keyOf(text)?.trim()
		if (key) texts.push({ key, from: 'map' })
	}
	for (const objective of mapObjectivesOf(map)) {
		add(objective.text)
		add(objective.detail)
	}
	for (const rule of missionRulesOf(map)) for (const action of rule.do ?? []) if ('say' in action) add(action.say.text)
	return texts
}

/** The plain texts of the campaign's file: its name and menu, its chapters', and its missions' names, briefings, loading screens and debriefs */
function campaignTexts(file: CampaignFile | undefined): WordText[] {
	if (!file) return []
	const all = [
		file.name,
		file.menu?.title,
		file.menu?.subtitle,
		...(file.chapters ?? []).map((chapter) => chapter.name),
		...file.missions.flatMap((mission) => [
			mission.name,
			mission.description,
			...(mission.briefing && 'text' in mission.briefing ? [mission.briefing.text, ...(mission.briefing.objectives ?? [])] : []),
			mission.loading?.text,
			mission.debrief?.text
		])
	]
	return all.flatMap((text) => (text?.trim() ? [{ key: text, from: 'campaign' as const }] : []))
}

/** A language's table as the file has it: tidy, with tabs, a line at the end */
const tableText = (table: MessagesFile) => `${JSON.stringify(table, null, '\t')}\n`

/** A table with a key's words set (or taken out, `undefined`) and the hash of the source they were made from kept with them */
function withWords(table: MessagesFile, kind: WordTable, key: string, words: string | undefined, source: string | undefined): MessagesFile {
	const { [key]: _, ...others } = table[kind] ?? {}
	const { [key]: __, ...made } = table.sources?.[kind] ?? {}
	const now = words === undefined ? others : { ...others, [key]: words }
	const kept = words === undefined || source === undefined ? made : { ...made, [key]: sourceHash(source) }
	const sources = { ...table.sources, [kind]: kept }
	if (!Object.keys(kept).length) delete sources[kind]
	const out: MessagesFile = { ...table, [kind]: now }
	if (!Object.keys(now).length) delete out[kind]
	if (Object.keys(sources).length) out.sources = sources
	else delete out.sources
	return out
}

/**
 * The game's words in each of its languages (campaign plan LO2): a table of every key there is to say (the client's, the
 * engine's, the game's view's, the plain texts of its maps, its campaign and its cinematics) and every name of what it
 * defines, with the source of each (what the game's first language says) and its words in each language
 * (`GameView.languages`), stale where the source changed since it was translated. Each language a file of the game's,
 * `languages/<id>.json` (a `MessagesFile`), read here and written as a step of the history (a change until the map is
 * saved, Ctrl+S), laid at once over the view here and in a game played here; out to CSV and back in. What the Languages
 * panel does, in code
 *
 * A part of the editor, as it gives it (`editor.languages`)
 *
 * @beta
 */
export class EditorLanguages {
	/** Each language's table as it was read from the game's files, or last written */
	private readonly tables = new Map<string, MessagesFile>()
	/** What was wrong with a language's file as it was last read */
	private readonly wrong = new Map<string, string>()
	/** The plain texts of the game's other maps, by map, once read (`readMaps`) */
	private readonly others = new Map<string, WordText[]>()
	private loading?: Promise<void>

	/** @internal */
	constructor(private readonly host: LanguagesHost) {}

	/** The game's languages, by id, in its order (`GameView.languages`): the first is the one it is written in, the source */
	ids(): string[] {
		return Object.keys(this.host.view.languages ?? {})
	}

	/** The language the game is written in, its words the source of every other's: none for a game with no languages */
	first(): string | undefined {
		return this.ids()[0]
	}

	/** Where a language's file is among the game's files: `languages/he.json` */
	path(id: string): string {
		return `${LANGUAGES_FOLDER}/${id}.json`
	}

	/** A language's table as the editor has it: as read or last written, else as the view gives it; empty before `load` */
	table(id: string): MessagesFile {
		const kept = this.tables.get(id)
		if (kept) return kept
		const given = this.host.view.languages?.[id]
		return given && typeof given === 'object' ? given : {}
	}

	/** What is wrong with a language's file, where it could not be read: none when it reads */
	error(id: string): string | undefined {
		return this.wrong.get(id)
	}

	/**
	 * Reads each language's file from the game's files (`languages/<id>.json`; again, after one changed on disk: `text`
	 * for `id`), else what the view gives for it (fetched where it is a function), and the campaign's file. Each read is
	 * laid over the view at once. A file that does not read is left as it was, and what is wrong kept (`error`)
	 */
	load(id?: string, text?: string): Promise<void> {
		const reading = (async () => {
			const ids = id === undefined ? this.ids() : [id]
			await Promise.all(
				ids.map(async (each) => {
					const found = each === id && text !== undefined ? text : await this.host.files.read(this.path(each)).catch(() => undefined)
					try {
						const table = found !== undefined ? (JSON.parse(found) as MessagesFile) : await this.given(each)
						if (!table || typeof table !== 'object' || Array.isArray(table))
							throw new Error(`${this.path(each)} is a table: { "messages": { … }, "names": { … } }`)
						this.tables.set(each, table)
						this.wrong.delete(each)
						if (found !== undefined) this.host.takeLanguage(each, table)
					} catch (problem) {
						this.wrong.set(each, problem instanceof Error ? problem.message : String(problem))
					}
				})
			)
			if (id === undefined && !this.host.campaign.file()) await this.host.campaign.load().catch(() => undefined)
			this.host.changes.mark('files')
		})()
		this.loading = reading
		return reading
	}

	/**
	 * Reads the plain texts of every other map of the game in the project (their objectives and their rules' lines), so
	 * the table has their keys too: the map open is always read as it is. How many maps were read
	 */
	async readMaps(): Promise<number> {
		if (!this.host.project.has()) return 0
		const maps = await this.host.project.listMaps(this.host.game).catch(() => [])
		let read = 0
		for (const { name } of maps) {
			if (name === this.host.file) continue
			const map = await this.host.project.loadMap(this.host.game, name).catch(() => undefined)
			if (!map) continue
			this.others.set(name, mapTexts(map))
			read++
		}
		this.host.changes.mark('files')
		return read
	}

	/** Every key and name of the game, a row each, with its source and its words in each language, and where they are stale */
	rows(): WordRow[] {
		const view = this.host.view
		const languages = this.ids()
		const texts: WordText[] = [
			...mapTexts(this.host.map),
			...[...this.others.values()].flat(),
			...campaignTexts(this.host.campaign.file()),
			...[...this.host.cinematics.defs().values()].flatMap((def) =>
				localizationRows(def).map((line) => ({ key: line.key, from: 'cinematic' as const, source: line.text }))
			)
		]
		return gatherWords({
			languages,
			tables: Object.fromEntries(languages.map((id) => [id, this.table(id)])),
			messages: view.hud?.messages,
			races: view.races,
			speakers: view.cinematics?.speakers,
			registry: this.host.registry,
			texts
		})
	}

	/** Every key of the table, as `rows` has them: a name's too (`unit.footman`) */
	keys(): string[] {
		return this.rows().map((row) => row.key)
	}

	/** A row of the table, by its key (and its table, where a key is of both) */
	row(key: string, table?: WordTable): WordRow | undefined {
		return this.rows().find((row) => row.key === key && (table === undefined || row.table === table))
	}

	/** What a key (or a name) says in a language, as its table has it: none where it has no words for it */
	word(id: string, key: string, table: WordTable = 'messages'): string | undefined {
		return this.table(id)[table]?.[key]
	}

	/** The keys whose words in a language were made from another source than they have now */
	stale(id: string): string[] {
		return this.rows()
			.filter((row) => row.stale.includes(id))
			.map((row) => row.key)
	}

	/**
	 * Sets what a key (or a name, `table: 'names'`) says in a language, as a step of the history: written into its file
	 * with the hash of the source it is a translation of, so it is stale once that changes. Empty words or `undefined`
	 * take it out. Changes with the same `merge` key one after another are one step. Settles once it is written
	 */
	async set(id: string, key: string, words: string | undefined, table: WordTable = 'messages', merge?: string): Promise<void> {
		await this.ready(id)
		const source = this.row(key, table)?.source ?? key
		const before = this.table(id)
		const after = withWords(before, table, key, words || undefined, source)
		if (tableText(after) === tableText(before)) return
		this.step(
			words ? `Say ${key} in ${id}` : `Take ${key} out of ${id}`,
			new Map([[id, before]]),
			new Map([[id, after]]),
			merge && `languages:${id}:${key}:${merge}`
		)
	}

	/** Marks a key's words in a language as made from its source as it is now: no longer stale. A step of the history */
	async keep(id: string, key: string, table: WordTable = 'messages'): Promise<void> {
		await this.ready(id)
		const words = this.word(id, key, table)
		if (words === undefined) return
		const before = this.table(id)
		const after = withWords(before, table, key, words, this.row(key, table)?.source ?? key)
		if (tableText(after) === tableText(before)) return
		this.step(`Keep ${key} in ${id}`, new Map([[id, before]]), new Map([[id, after]]))
	}

	/**
	 * The table as CSV (`wordsCsv`): `key,table,source` and a column a language, every other than the first when
	 * `languages` names none
	 */
	exportCsv(languages: readonly string[] = this.ids().slice(1)): string {
		return wordsCsv(this.rows(), languages)
	}

	/**
	 * Reads a table back from CSV (`exportCsv`'s, translated): each language column's words in the place of what that
	 * language says, one step of the history over every file changed. A row's `source` is what its words were made from
	 * (so words translated from a source changed since are stale); the source as it is now where the file has none.
	 * An empty cell changes nothing. What changed, how many, the keys the game has not (kept all the same) and the
	 * columns that are no language of the game's
	 */
	async importCsv(text: string): Promise<{ changed: number; languages: string[]; unknown: string[]; columns: string[] }> {
		await this.ready()
		const read = readWordsCsv(text, this.ids())
		const rows = this.rows()
		const known = new Map(rows.map((row) => [`${row.table}:${row.key}`, row]))
		const names = new Set(rows.filter((row) => row.table === 'names').map((row) => row.key))
		const before = new Map(read.languages.map((id) => [id, this.table(id)]))
		const after = new Map(before)
		const unknown = new Set<string>()
		let changed = 0
		for (const row of read.rows) {
			const table: WordTable = row.table ?? (names.has(row.key) && !known.has(`messages:${row.key}`) ? 'names' : 'messages')
			const found = known.get(`${table}:${row.key}`)
			if (!found) unknown.add(row.key)
			for (const [id, words] of Object.entries(row.words)) {
				const was = after.get(id)!
				if (was[table]?.[row.key] === words) continue
				after.set(id, withWords(was, table, row.key, words, row.source ?? found?.source ?? row.key))
				changed++
			}
		}
		const touched = new Map([...after].filter(([id, table]) => tableText(table) !== tableText(before.get(id)!)))
		if (touched.size) this.step('Import words from CSV', new Map([...touched.keys()].map((id) => [id, before.get(id)!])), touched)
		return { changed, languages: read.languages, unknown: [...unknown], columns: read.unknown }
	}

	/** What the view gives for a language that has no file: its table, or what fetches one */
	private async given(id: string): Promise<MessagesFile> {
		const given = this.host.view.languages?.[id]
		if (!given) return {}
		const file = typeof given === 'function' ? await given() : given
		return file && 'default' in file && typeof file.default === 'object' ? (file.default as MessagesFile) : (file as MessagesFile)
	}

	/** The languages' files, read: those of a language not read yet */
	private async ready(id?: string): Promise<void> {
		if (!this.loading) await this.load()
		else await this.loading
		if (id !== undefined && !this.ids().includes(id))
			throw new Error(`The game has no language ${id}: its languages are ${this.ids().join(', ') || 'none'} (GameView.languages)`)
	}

	private step(name: string, before: ReadonlyMap<string, MessagesFile>, after: ReadonlyMap<string, MessagesFile>, merge?: string): void {
		this.host.history.step({ name, do: () => this.write(after), undo: () => this.write(before), merge })
	}

	/** The tables as they are now, laid at once and written into the game's files */
	private write(tables: ReadonlyMap<string, MessagesFile>): void {
		for (const [id, table] of tables) {
			this.tables.set(id, table)
			this.wrong.delete(id)
			this.host.takeLanguage(id, table)
			void this.host.files.write(this.path(id), tableText(table))
		}
		this.host.changes.mark('files')
	}
}
