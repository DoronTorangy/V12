import { Vocabulary } from './fuzzy'

/*
 * One way of searching, for every list that is searched by typing: the palette, the Hierarchy, the Place and Content
 * panels, the Data panel, the assets, a panel of a game's own. What is typed is words; each has to be somewhere in
 * what a thing says of itself, or nearly (a typo: `flsh` finds Flash, `greves` Greaves); and what is the words comes
 * before what starts with them, before what has them at the start of its words, before what only has them somewhere,
 * before what nearly has them. The fuzzy library sits behind `fuzzy.ts`, so it can be swapped.
 */

/**
 * The words typed, lower case, with nothing between them
 *
 * @beta
 */
export const wordsOf = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean)

/**
 * Whether every word typed is somewhere in `text` (case does not matter). Nothing typed matches everything. As typed:
 * a typo matches nothing (`fuzzyRank` for that)
 *
 * @beta
 */
export function matchWords(query: string | readonly string[], text: string): boolean {
	const words = typeof query === 'string' ? wordsOf(query) : query
	if (!words.length) return true
	const lower = text.toLowerCase()
	return words.every((word) => lower.includes(word))
}

/**
 * A run of letters of a text that the words typed were found in: from the first (counted in) to after the last
 *
 * @beta
 */
export type MatchRange = readonly [from: number, to: number]

/**
 * What a thing says of itself under one key: a text, a number, several (its tags), or nothing
 *
 * @beta
 */
export type SearchValue = string | number | readonly (string | number)[] | undefined | null

/**
 * One of the things a search reads of each item: a property's name (`name`, `tags`; `stats.crit` goes into the item),
 * or any name with `get` saying what it is
 *
 * @beta
 */
export interface SearchKey<T> {
	/** The key's name: a property of the item (`name`, `tags`, `stats.crit`), or any name when `get` says what it is */
	name: string
	/**
	 * How much the key counts among matches of one kind (exact, prefix, word starts, somewhere, nearly): the heavier
	 * first, the keys' order among equals. 1 when left out. A kind of match always comes before the next kind, whatever
	 * the weights: a tag that is the word typed comes before a name that only starts with it
	 */
	weight?: number
	/** What the key is of an item, when it is not the property named */
	get?: (item: T) => SearchValue
	/**
	 * A bag of words the thing is found by, not what it is called (a description, `words`): the words typed are found
	 * somewhere in it or nearly, never as its name (exact, prefix, word starts)
	 */
	words?: boolean
}

/**
 * What a search is made with: what it reads of each item, how far a typo may go, how many it gives back
 *
 * @beta
 */
export interface SearchOptions<T> {
	/** What the search reads of each item: property names, or keys with weights and getters */
	keys: readonly (string | SearchKey<T>)[]
	/**
	 * How far a word typed may be from a word found, as a share of its letters: 0.4 when left out (one letter wrong of
	 * four, two of five). 0 finds only what is typed. A word of fewer than four letters is always taken as typed
	 */
	threshold?: number
	/** How many hits at most, the best; every one when left out */
	limit?: number
	/** Whether a typo finds (the fuzzy tier): yes when left out */
	fuzzy?: boolean
}

/**
 * Where the words typed were found in one of an item's keys: for a `Highlight`
 *
 * @beta
 */
export interface SearchMatch {
	/** The key's name */
	key: string
	/** The key's text as it was searched (one of several, for a key of several) */
	value: string
	/** The letters of it that matched, in order, none overlapping */
	ranges: MatchRange[]
}

/**
 * An item a search found: how well, and where
 *
 * @beta
 */
export interface SearchHit<T> {
	/** The item found */
	item: T
	/**
	 * How well, the lower the better: 0 a key is the words typed, 1 one starts with them, 2 each word starts a word of
	 * a key, 3 the words are somewhere in its keys, 4 and up a word was found nearly (a typo: the nearer, the lower).
	 * Between the whole numbers, a lighter key's match (`SearchKey.weight`): `Math.floor`, up to 4, is the kind of match
	 */
	rank: number
	/** Where the words were found, by key: the letters that matched */
	matches: SearchMatch[]
}

/**
 * A search over a list, with its index kept between keystrokes (`createSearch`)
 *
 * @beta
 */
export interface Search<T> {
	/** The items the words typed find, the best first, with where they matched; every item, as it came, with nothing typed */
	search(query: string): SearchHit<T>[]
	/** The list searched from now on: the index is made anew for what changed */
	set(items: readonly T[]): void
}

/** The ranks of the kinds of match */
const EXACT = 0
const PREFIX = 1
const WORD_START = 2
const SOMEWHERE = 3
const NEARLY = 4
/** A word typed shorter than this is taken as typed: a typo in three letters is any other word */
const FUZZY_FROM = 4
/** How far a word typed may be from one found, as a share of its letters, when the search does not say */
const THRESHOLD = 0.4
/** A letter or a digit, in any alphabet: what a word is made of (the rest are between words) */
const WORD_CHAR = /[\p{L}\p{N}]/u
/** Whether the character at `at` is a letter or a digit: the Latin ones without the pattern */
const isWordChar = (text: string, at: number): boolean => {
	const code = text.charCodeAt(at)
	if (code < 128) return (code >= 97 && code <= 122) || (code >= 48 && code <= 57) || (code >= 65 && code <= 90)
	return WORD_CHAR.test(text[at]!)
}
const isSpace = (code: number) => code === 32 || (code >= 9 && code <= 13) || code === 160
/**
 * A piece of several words (`models/oak/greaves_12.glb`) longer than this is not a word of the vocabulary itself, only
 * its words are: a long piece has most letters, so it would be asked of the library for every word typed, and no one
 * types it whole with a typo
 */
const PIECE_WHOLE = 16
/**
 * The words of a lower case text, with where each starts: whatever is not space, and inside a piece of several words
 * (`boots_speed`, `models/oak.glb`) each of them too
 */
function tokensOf(lower: string, each: (token: string, at: number) => void): void {
	const length = lower.length
	let at = 0
	while (at < length) {
		while (at < length && isSpace(lower.charCodeAt(at))) at++
		if (at >= length) break
		const from = at
		while (at < length && !isSpace(lower.charCodeAt(at))) at++
		// the runs of letters and digits in it, where there is more than the piece itself
		let runFrom = -1
		let whole = true
		for (let i = from; i <= at; i++) {
			const word = i < at && isWordChar(lower, i)
			if (word && runFrom < 0) runFrom = i
			if (!word && runFrom >= 0) {
				if (runFrom !== from || i !== at) {
					each(lower.slice(runFrom, i), runFrom)
					whole = false
				}
				runFrom = -1
			}
		}
		if (whole || at - from <= PIECE_WHOLE) each(lower.slice(from, at), from)
	}
}

/** A key as the search keeps it: the property's path read, its weight's penalty (0 for the heaviest) */
interface Key<T> {
	name: string
	words: boolean
	weight: number
	get: (item: T) => SearchValue
	/** What a match of this key adds to its rank, within the kind: 0 for the heaviest, under 1 for the rest */
	penalty: number
}

/** One text of an item's: which key, as given and lower case */
interface Value {
	key: number
	text: string
	lower: string
}

/** Where a word of the vocabulary is: an item, one of its values, at a letter */
interface Place {
	item: number
	value: number
	at: number
}

/** The nearest word of an item's to a word typed: how far off, where */
interface Near {
	score: number
	value: number
	ranges: MatchRange[]
}

/** Reads a property of an item by its path (`stats.crit`): nothing where the path breaks off */
const readPath = (path: string) => {
	const parts = path.split('.')
	return (item: unknown): SearchValue => {
		let at: unknown = item
		for (const part of parts) {
			if (at === null || at === undefined) return undefined
			at = (at as Record<string, unknown>)[part]
		}
		return at as SearchValue
	}
}

/** The keys as given, each with its getter and its penalty among matches of one kind (the heaviest 0) */
const keysOf = <T>(keys: readonly (string | SearchKey<T>)[]): Key<T>[] => {
	const given = keys.map((key) => (typeof key === 'string' ? { name: key } : key))
	const heaviest = Math.max(1e-9, ...given.map((key) => key.weight ?? 1))
	return given.map((key) => ({
		name: key.name,
		words: !!key.words,
		weight: key.weight ?? 1,
		get: key.get ?? readPath(key.name),
		penalty: (1 - Math.max(0, key.weight ?? 1) / heaviest) * 0.9
	}))
}

/** A key's value as texts: one, several, a number as its digits, nothing as none */
const textsOf = (value: SearchValue): string[] => {
	if (value === undefined || value === null || value === '') return []
	if (typeof value === 'number') return [String(value)]
	if (typeof value === 'string') return [value]
	return value.flatMap(textsOf)
}

/** Where `word` starts a word of `lower`: at `from` or after; none when it is only inside words */
function wordStartIn(lower: string, word: string, from: number): number {
	let at = from
	while (at >= 0) {
		if (at === 0 || !isWordChar(lower, at - 1)) return at
		at = lower.indexOf(word, at + 1)
	}
	return -1
}

/**
 * The index: every item's texts, and the vocabulary of their words for a typo to be found in. Found as typed is
 * `indexOf` over the texts; nearly is the library asked once per word typed, of the words of the vocabulary that could
 * be it (long enough, with enough of its letters: `Vocabulary`), and the items looked up by the words found, not the
 * other way round. Five thousand things with three keys search in about a millisecond, the vocabulary made in a few;
 * well under the ten thousand Fuse.js names as where a worker starts to pay
 */
class Index<T> {
	items: readonly T[] = []
	keys: Key<T>[]
	threshold: number
	private values: Value[][] = []
	private places: Map<string, Place[]> | undefined
	private vocabulary: Vocabulary | undefined

	constructor(items: readonly T[], options: SearchOptions<T>) {
		this.keys = keysOf(options.keys)
		this.threshold = options.threshold ?? THRESHOLD
		this.update(items, options)
	}

	/** Reads the items' texts anew; the vocabulary is kept where they are the same */
	update(items: readonly T[], options: SearchOptions<T>): void {
		const keys = keysOf(options.keys)
		const threshold = options.threshold ?? THRESHOLD
		const values = items.map((item) => {
			const own: Value[] = []
			keys.forEach((key, index) => {
				for (const text of textsOf(key.get(item))) own.push({ key: index, text, lower: text.toLowerCase() })
			})
			return own
		})
		const same =
			values.length === this.values.length &&
			values.every((own, index) => {
				const was = this.values[index]!
				return own.length === was.length && own.every((value, at) => value.key === was[at]!.key && value.text === was[at]!.text)
			})
		if (threshold !== this.threshold) this.vocabulary = undefined
		if (!same) {
			this.places = undefined
			this.vocabulary = undefined
		}
		this.items = items
		this.keys = keys
		this.threshold = threshold
		this.values = values
	}

	/** The nearest word of each item to `word`, by item: the vocabulary made the first time a typo is looked for */
	near(word: string): Map<number, Near> {
		if (!this.places) {
			this.places = new Map()
			this.values.forEach((own, item) =>
				own.forEach(({ lower }, value) => tokensOf(lower, (token, at) => this.place(token, { item, value, at })))
			)
		}
		this.vocabulary ??= new Vocabulary([...this.places.keys()], this.threshold)
		const out = new Map<number, Near>()
		for (const [token, found] of this.vocabulary.find(word)) {
			for (const place of this.places.get(token)!) {
				const own = this.values[place.item]![place.value]!
				const score = found.score + this.keys[own.key]!.penalty
				const had = out.get(place.item)
				if (had && had.score <= score) continue
				out.set(place.item, { score, value: place.value, ranges: found.ranges.map(([from, to]): MatchRange => [place.at + from, place.at + to]) })
			}
		}
		return out
	}

	private place(token: string, place: Place): void {
		// (a number is typed as it is: no typo of one is another; a letter alone is no word)
		if (token.length < 2 || /^\d+$/.test(token)) return
		const places = this.places!.get(token)
		if (places) places.push(place)
		else this.places!.set(token, [place])
	}

	search(query: string, options: { limit?: number; fuzzy?: boolean }): SearchHit<T>[] {
		const words = wordsOf(query)
		const limit = options.limit ?? Infinity
		if (!words.length) return this.items.slice(0, limit).map((item) => ({ item, rank: SOMEWHERE, matches: [] }))
		const phrase = words.join(' ')
		const fuzzy = options.fuzzy ?? true
		/** The nearest words to each word typed, by item: asked of the vocabulary the first time a word is not found as typed */
		const near: (Map<number, Near> | undefined)[] = words.map(() => undefined)
		const nearOf = (index: number) => (near[index] ??= this.near(words[index]!))
		const hits: SearchHit<T>[] = []
		this.values.forEach((values, index) => {
			let rank = -1
			// (made as the first word is found: most items are out at their first word)
			let ranges: Map<number, MatchRange[]> | undefined
			const found = (value: number, range: MatchRange) => {
				ranges ??= new Map()
				const own = ranges.get(value)
				if (own) own.push(range)
				else ranges.set(value, [range])
			}
			for (let w = 0; w < words.length; w++) {
				const word = words[w]!
				let best: number | undefined
				let bestValue = -1
				let bestRange: MatchRange | undefined
				for (let v = 0; v < values.length; v++) {
					const value = values[v]!
					const key = this.keys[value.key]!
					const at = value.lower.indexOf(word)
					if (at < 0) continue
					const start = key.words ? -1 : wordStartIn(value.lower, word, at)
					const from = start >= 0 ? start : at
					const candidate = (start >= 0 ? WORD_START : SOMEWHERE) + key.penalty
					if (best === undefined || candidate < best) {
						best = candidate
						bestValue = v
						bestRange = [from, from + word.length]
					}
				}
				if (best !== undefined) {
					found(bestValue, bestRange!)
				} else {
					if (!fuzzy || word.length < FUZZY_FROM) return
					const nearly = nearOf(w).get(index)
					if (!nearly) return
					best = NEARLY + nearly.score
					for (const range of nearly.ranges) found(nearly.value, range)
				}
				if (best > rank) rank = best
			}
			// the whole of what was typed, as one key's name: before a word by word match of it
			for (let v = 0; v < values.length; v++) {
				const value = values[v]!
				const key = this.keys[value.key]!
				if (key.words) continue
				const whole = value.lower === phrase ? EXACT : value.lower.startsWith(phrase) ? PREFIX : undefined
				if (whole !== undefined && whole + key.penalty < rank) rank = whole + key.penalty
			}
			const matches: SearchMatch[] = []
			for (const [v, own] of ranges ?? []) {
				const value = values[v]!
				matches.push({ key: this.keys[value.key]!.name, value: value.text, ranges: mergeRanges(own) })
			}
			hits.push({ item: this.items[index]!, rank, matches })
		})
		hits.sort((a, b) => a.rank - b.rank)
		return hits.length > limit ? hits.slice(0, limit) : hits
	}
}

/**
 * The ranges in order, those that touch or overlap made one
 *
 * @beta
 */
export function mergeRanges(ranges: readonly MatchRange[]): MatchRange[] {
	const sorted = [...ranges].sort((a, b) => a[0] - b[0])
	const out: [number, number][] = []
	for (const [from, to] of sorted) {
		const last = out[out.length - 1]
		if (last && from <= last[1]) last[1] = Math.max(last[1], to)
		else out.push([from, to])
	}
	return out
}

/**
 * A search over a list, for a panel, a shop, a tool: `search(query)` gives the items the words typed find, the best
 * first (`SearchHit.rank`), each with the letters that matched (`matches`, for a `Highlight`). Reads what `keys` say
 * of each item, name over id over description over tags by their weights; a typo finds (`flsh` is Flash) after
 * everything found as typed. Keeps an index between keystrokes: `set(items)` when the list changes (what is the same
 * is kept). Five thousand items search in a few milliseconds
 *
 * @beta
 */
export function createSearch<T>(items: readonly T[], options: SearchOptions<T>): Search<T> {
	const index = new Index(items, options)
	return {
		search: (query) => index.search(query, options),
		set: (next) => index.update(next, options)
	}
}

/** The index a list was last searched with (`fuzzyBy`, `rankBy`), by the list: the same list typed into again costs its words no second reading */
const INDEXES = new WeakMap<object, Index<unknown>>()

/**
 * The items the words typed find, the best first, with where they matched (`SearchHit`): `createSearch` for one
 * search, its index kept while the same list is searched again. For a list of a few thousand that changes every
 * keystroke, `createSearch` is the faster
 *
 * @beta
 */
export function fuzzyBy<T>(items: readonly T[], query: string, keys: SearchOptions<T>['keys'], options: Omit<SearchOptions<T>, 'keys'> = {}): SearchHit<T>[] {
	const all = { ...options, keys }
	let index = INDEXES.get(items) as Index<T> | undefined
	if (index) index.update(items, all)
	else INDEXES.set(items, (index = new Index(items, all)) as Index<unknown>)
	return index.search(query, all)
}

/**
 * How well a text matches the words typed, with the letters that matched: the rank is `SearchHit.rank`'s (0 the words,
 * 1 starts with them, 2 each word starts a word of it, 3 somewhere in it or in `all`, 4 and up nearly); none when a
 * word is nowhere near. For one text at a time (a row's highlight); `fuzzyBy` for a list
 *
 * @beta
 */
export function fuzzyRank(label: string, query: string | readonly string[], options: { all?: string; threshold?: number; fuzzy?: boolean } = {}): { rank: number; ranges: MatchRange[] } | undefined {
	const typed = typeof query === 'string' ? query : query.join(' ')
	const keys: SearchKey<string>[] = [{ name: 'label', get: (text) => text }]
	if (options.all !== undefined) keys.push({ name: 'all', words: true, get: () => options.all })
	const hit = new Index([label], { keys, threshold: options.threshold }).search(typed, { fuzzy: options.fuzzy })[0]
	if (!hit) return undefined
	return { rank: hit.rank, ranges: hit.matches.find((match) => match.key === 'label')?.ranges ?? [] }
}

/**
 * The items every word typed is found in, by what each says of itself (`textOf`), in the order they came. Every item,
 * with nothing typed. When no item has the words as typed, those that nearly have them (a typo), still in their order:
 * a filter keeps the list's order, so what was nearly typed can be told from what was only when nothing else would
 * show. `fuzzy: false` finds only what is typed
 *
 * @beta
 */
export function filterBy<T>(items: readonly T[], query: string, textOf: (item: T) => string, options: { fuzzy?: boolean; threshold?: number } = {}): T[] {
	const words = wordsOf(query)
	if (!words.length) return [...items]
	const found = items.filter((item) => matchWords(words, textOf(item)))
	if (found.length || options.fuzzy === false) return found
	const nearly = new Set(fuzzyBy(items, query, [{ name: 'text', words: true, get: textOf }], { threshold: options.threshold }).map((hit) => hit.item))
	return items.filter((item) => nearly.has(item))
}

/**
 * How well a thing matches the words typed, the lower the better: 0 its label is the words, 1 it starts with them, 2
 * each word starts a word of its label, 3 the words are only somewhere in what it says of itself (`all`: its label
 * and the rest), 4 and up a word is only nearly there (a typo: the nearer the lower); none when a word is nowhere
 * near. `rankBy` for a list (faster, by far, for thousands: it keeps the words it read), `fuzzyRank` for the letters
 * that matched
 *
 * @beta
 */
export function rankWords(query: string | readonly string[], label: string, all = label): number | undefined {
	const words = typeof query === 'string' ? wordsOf(query) : query
	if (!words.length) return SOMEWHERE
	const lower = all.toLowerCase()
	if (!words.every((word) => lower.includes(word))) return fuzzyRank(label, words, { all })?.rank
	const name = label.toLowerCase()
	const phrase = words.join(' ')
	if (name === phrase) return EXACT
	if (name.startsWith(phrase)) return PREFIX
	return words.every((word) => wordStartIn(name, word, name.indexOf(word)) >= 0) ? WORD_START : SOMEWHERE
}

/**
 * The items the words typed are found in, the best first (`rankWords`), those that rank the same in the order they
 * came; those a typo nearly finds last. Every item, as they came, with nothing typed
 *
 * @beta
 */
export function rankBy<T>(
	items: readonly T[],
	query: string,
	textOf: (item: T) => { label: string; all?: string },
	options: { fuzzy?: boolean; threshold?: number; limit?: number } = {}
): T[] {
	if (!wordsOf(query).length) return [...items]
	return fuzzyBy(
		items,
		query,
		[
			{ name: 'label', get: (item) => textOf(item).label },
			{ name: 'all', words: true, get: (item) => textOf(item).all }
		],
		options
	).map((hit) => hit.item)
}
