import { type Accessor, createSignal } from 'solid-js'
import type { Message, MessageParams, Registry } from '@v12-engine/engine'
import { type HudWords, hudWords, hudWordsIn } from './hudWords'
import { definedName, type FormatContext, formatWords, type NameKind } from './formatWords'
import { type MessageViewer, type MessageWords, wordsFor } from './messages'

/*
 * The player's language (campaign plan LO1): the simulation sends keys and params, never words, and the view gives the
 * words in the language the player chose. A game lists its languages (`GameView.languages`), a table each, fetched as
 * it is chosen; the setting `language` chooses one (the browser's, where the game has it, else the game's first). A
 * key is looked up in the language chosen, then in the game's first, then in the view's own words, the engine's and
 * the client's, and is shown as it is where none has it: what a game or a map writes as plain text is its own key.
 * Names of what the game defines are keys too (`unit.footman`), the definition's `name` where a table has none
 */

/**
 * A language's words, as a file of a game's (`he.json`): what a key says, what a definition is called, which way it
 * is written. Every field may be left out: what it does not say is said in the game's first language
 *
 * @beta
 */
export interface MessagesFile {
	/** What the language is called, in itself, on the settings' Language: `Intl.DisplayNames` of its id when left out */
	name?: string
	/** Which way it is written: `rtl` turns the HUD and the menus over, right to left. Left to right when left out */
	dir?: 'ltr' | 'rtl'
	/**
	 * Typefaces for the letters of its script that the theme's have not (the client's are Latin, Greek and Cyrillic),
	 * as CSS, put before the theme's: a face of the game's own with a `unicode-range` of its script leaves the rest
	 * in the theme's. The system's fonts draw them when left out
	 */
	font?: string
	/**
	 * What each key says: the game's messages and texts, the engine's and the client's (see `messages.en.json` of the
	 * client), and the HUD's words (`hud.idle`, `hud.orders.move`). `{param}` is a param; `{count, plural, one {# unit}
	 * other {# units}}` is a plural; `{race, select, undead {...} other {...}}` one of a few; `{unit, unit}` the name of
	 * an id (`unit`, `ability`, `item`, `upgrade`, `buff`, `resource`, `race`, `speaker`), a list of them joined as the
	 * language joins one; `{amount, number}` a number as the language writes it. `race.<race>.<key>` is said to a
	 * player of that race
	 */
	messages?: Record<string, string>
	/** What the game's definitions are called, by `<kind>.<id>`: `unit.footman`, `ability.holyLight`, `speaker.arthur` */
	names?: Record<string, string>
	/**
	 * What each translation was made from, as the editor's Languages panel keeps it (campaign plan LO2): a hash of the
	 * first language's words of a key (`messages`) or a name (`names`) as they were when it was translated, so one whose
	 * source changed since shows as stale. The game reads nothing of it
	 */
	sources?: { messages?: Record<string, string>; names?: Record<string, string> }
}

/**
 * A game's languages, by their id (`en`, `he`, `pt-BR`), in order, the first the one the game is written in: each a
 * table, or what fetches one (`() => import('./he.json')`) as it is chosen
 *
 * @beta
 */
export type Languages = Readonly<Record<string, MessagesFile | (() => Promise<MessagesFile | { default: MessagesFile }>)>>

/**
 * The language a player reads, of those a game has: the first of the browser's (`navigator.languages`) the game has,
 * by its whole id or by its language alone (`pt-BR` for `pt`, `pt` for `pt-BR`), else the game's first
 *
 * @beta
 */
export function matchLanguage(wanted: readonly string[], have: readonly string[]): string | undefined {
	const lower = have.map((id) => id.toLowerCase())
	for (const asked of wanted) {
		const exact = lower.indexOf(asked.toLowerCase())
		if (exact >= 0) return have[exact]
		const base = asked.toLowerCase().split('-')[0]
		const near = lower.findIndex((id) => id.split('-')[0] === base)
		if (near >= 0) return have[near]
	}
	return have[0]
}

/** What the browser says its reader reads, first first: none outside a page */
export const browserLanguages = (): readonly string[] =>
	typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : []

/**
 * What a language is called in itself: its table's `name`, else what the browser calls it (`עברית` for `he`), else
 * its id
 *
 * @beta
 */
export function languageName(id: string, table?: MessagesFile): string {
	if (table?.name) return table.name
	try {
		const name = new Intl.DisplayNames([id], { type: 'language' }).of(id)
		return name ? name.charAt(0).toLocaleUpperCase(id) + name.slice(1) : id
	} catch {
		return id
	}
}

/**
 * What a client says things in (`client.words`, and the app's menus): the game's languages, the one in use, and the
 * words of a key, a message or a name in it. A signal: what reads it follows a change of language
 *
 * @beta
 */
export class Words {
	/** The game's languages, by id, in its order: none in a game with one */
	readonly languages: readonly string[]
	private readonly using = createSignal<{ id: string; table?: MessagesFile }>({ id: 'en' })
	private readonly first = createSignal<MessagesFile | undefined>()
	private readonly loaded = new Map<string, Promise<MessagesFile>>()
	/** What changing the language is told to, each time */
	private readonly listeners = new Set<(id: string) => void>()

	constructor(
		private readonly options: {
			/** The game's languages (`GameView.languages`) */
			languages?: Languages
			/** The view's own words (`GameView.hud.messages`, each race's laid in): in the game's first language */
			messages?: () => Record<string, MessageWords> | undefined
			/** The game's registry, for the names of ids: none on a menu before a game */
			registry?: () => Registry | undefined
		} = {}
	) {
		this.languages = Object.keys(options.languages ?? {})
		this.using[1]({ id: this.languages[0] ?? 'en' })
	}

	/** The language in use, by id: the game's first until another is chosen (`use`). A signal */
	readonly language: Accessor<string> = () => this.using[0]().id

	/** Which way the language in use is written. A signal */
	readonly dir: Accessor<'ltr' | 'rtl'> = () => this.using[0]().table?.dir ?? this.first[0]()?.dir ?? 'ltr'

	/** The typefaces the language in use asks for, before the theme's (`MessagesFile.font`). A signal */
	readonly font: Accessor<string | undefined> = () => this.using[0]().table?.font

	/** Fetches a language's table, once */
	private table(id: string): Promise<MessagesFile> {
		let loading = this.loaded.get(id)
		if (!loading) {
			const source = this.options.languages?.[id]
			loading = Promise.resolve(typeof source === 'function' ? source() : (source ?? {})).then((file) =>
				file && 'default' in file && typeof file.default === 'object' ? (file.default as MessagesFile) : (file as MessagesFile)
			)
			// one that could not be fetched is asked again the next time
			loading.catch(() => this.loaded.delete(id))
			this.loaded.set(id, loading)
		}
		return loading
	}

	/**
	 * Puts a language to use, by id, once its table is here: one the game has not is its first. What reads the words
	 * follows. Rejects where the table could not be fetched, the language in use staying
	 */
	async use(id: string): Promise<void> {
		const chosen = this.languages.includes(id) ? id : this.languages[0]
		if (chosen === undefined) return
		const [table, first] = await Promise.all([this.table(chosen), this.table(this.languages[0])])
		this.first[1](() => first)
		if (this.using[0]().id === chosen && this.using[0]().table === table) return
		this.using[1]({ id: chosen, table })
		for (const listener of this.listeners) listener(chosen)
	}

	/**
	 * Puts a table in the place of a language's (the editor, as it writes one): said at once where it is in use, or is
	 * the game's first. Nothing for a language the game has not
	 */
	lay(id: string, table: MessagesFile): void {
		if (!this.languages.includes(id)) return
		this.loaded.set(id, Promise.resolve(table))
		if (id === this.languages[0]) this.first[1](() => table)
		if (this.using[0]().id !== id) return
		this.using[1]({ id, table })
		for (const listener of this.listeners) listener(id)
	}

	/** Told each time the language changes: gives back what stops it */
	onChange(listener: (id: string) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** The tables a key is looked up in, in order: the language's, the game's first */
	private tables(): MessagesFile[] {
		const own = this.using[0]().table
		const first = this.first[0]()
		return own && own !== first ? (first ? [own, first] : [own]) : first ? [first] : []
	}

	private context(): FormatContext {
		return { locale: this.language(), name: (kind, id) => this.name(kind, id), registry: this.options.registry?.() }
	}

	/**
	 * What a message says in the language: a table's words for its key (said to a player of a race, `race.<race>.<key>`
	 * first), else the view's, the engine's or the client's, else the key itself
	 */
	message(message: Message, viewer: MessageViewer = {}): string {
		const { key } = message
		for (const table of this.tables()) {
			const words = (viewer.race !== undefined && table.messages?.[`race.${viewer.race}.${key}`]) || table.messages?.[key]
			if (words !== undefined) return formatWords(words, message.params, this.context())
		}
		return wordsFor(
			message,
			this.options.registry?.() as Registry,
			this.options.messages?.(),
			{ ...viewer, language: this.language() },
			this.languages[0]
		)
	}

	/** What a key of the client's or the game's says in the language, with its params: `words.text('ui.leave')` */
	text(key: string, params?: MessageParams): string {
		return this.message(params ? { key, params } : { key })
	}

	/**
	 * What a key says in the language, as `text`, or `fallback` where nothing has words for it: what has words of its
	 * own as it is defined (a setting's label, over `setting.<id>`)
	 */
	textOr(key: string, fallback: string, params?: MessageParams): string {
		const said = this.text(key, params)
		return said === key ? fallback : said
	}

	/** What a definition is called in the language: a table's `<kind>.<id>`, else `fallback`, else its definition's `name` */
	name(kind: NameKind, id: string, fallback?: string): string {
		for (const table of this.tables()) {
			const named = table.names?.[`${kind}.${id}`]
			if (named !== undefined) return named
		}
		return fallback ?? definedName(this.options.registry?.(), kind, id)
	}

	/**
	 * What a definition says it is, in the language: a table's `<kind>.<id>.description`, else `fallback` (its
	 * definition's `description`, as the game writes it)
	 */
	description(kind: NameKind, id: string, fallback?: string): string | undefined {
		for (const table of this.tables()) {
			const said = table.names?.[`${kind}.${id}.description`]
			if (said !== undefined) return said
		}
		return fallback
	}

	/** The HUD's words in the language: what its tables say of them (`hud.idle`, `hud.orders.move`) over `words` */
	hudWords(words: HudWords): HudWords {
		const tables = this.tables()
		if (!tables.length) return words
		return hudWords(
			tables.reverse().map((table) => hudWordsIn(table.messages)),
			words
		)
	}
}

/**
 * Puts the language in use on an element: its id (`lang`), which way it is written (`dir`, which the HUD's and the
 * kit's sides follow) and its typefaces (`--vg-language-typeface`, before the theme's)
 *
 * @internal
 */
export function showLanguage(element: HTMLElement, words: Pick<Words, 'language' | 'dir' | 'font'>): void {
	element.lang = words.language()
	element.dir = words.dir()
	const font = words.font()
	if (font) element.style.setProperty('--vg-language-typeface', `${font},`)
	else element.style.removeProperty('--vg-language-typeface')
}
