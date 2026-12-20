import type { MessageParams, Registry } from '@v12-engine/engine'

/*
 * Words with their params put in (campaign plan LO1): a small part of ICU's message format, the plurals by the
 * language's rules (`Intl.PluralRules`), and the names of ids as the language calls them
 */

/**
 * What a name is of, in a language's `names`: `unit.<id>` and the rest
 *
 * @beta
 */
export type NameKind = 'unit' | 'ability' | 'item' | 'upgrade' | 'buff' | 'resource' | 'race' | 'speaker'

const NAME_KINDS: ReadonlySet<string> = new Set<NameKind>(['unit', 'ability', 'item', 'upgrade', 'buff', 'resource', 'race', 'speaker'])

/**
 * What a text is put in words with (`formatWords`): the language, for its plurals, numbers and lists, and the names
 * of ids
 *
 * @beta
 */
export interface FormatContext {
	/** The language's id, for `Intl`: English when left out */
	locale?: string
	/** What an id is called: its definition's name when left out, where the registry has one */
	name?: (kind: NameKind, id: string) => string
	/** The registry names and ids are looked up in; the one the game is made with when left out */
	registry?: Registry
}

/**
 * What a definition is called as the game defines it: its `name`, or the id where the registry has none of it
 *
 * @internal
 */
export function definedName(registry: Registry | undefined, kind: NameKind, id: string): string {
	if (!registry) return id
	switch (kind) {
		case 'unit':
			return registry.units.has(id) ? registry.unit(id).name : id
		case 'ability':
			return registry.abilities.has(id) ? registry.ability(id).name : id
		case 'item':
			return registry.items.has(id) ? registry.item(id).name : id
		case 'upgrade':
			return registry.upgrades.has(id) ? registry.upgrade(id).name : id
		case 'buff':
			return registry.buffs.has(id) ? registry.buff(id).name : id
		case 'race':
			return registry.races.has(id) ? registry.race(id).name : id
		case 'resource':
			return registry.resource(id)?.name ?? id
		case 'speaker':
			return id
	}
}

/** `Intl`'s, made once a language and kind */
const made = new Map<string, unknown>()
const intl = <T>(key: string, make: () => T): T => {
	let found = made.get(key) as T | undefined
	if (found === undefined) made.set(key, (found = make()))
	return found
}
const safeLocale = (locale: string | undefined) => {
	try {
		return Intl.getCanonicalLocales(locale ?? 'en')[0] ?? 'en'
	} catch {
		return 'en'
	}
}
const plurals = (locale: string) => intl(`plural|${locale}`, () => new Intl.PluralRules(locale))
const numbers = (locale: string) => intl(`number|${locale}`, () => new Intl.NumberFormat(locale))
const lists = (locale: string) => intl(`list|${locale}`, () => new Intl.ListFormat(locale, { type: 'conjunction' }))

/** Where the `}` that closes the `{` at `open` is */
function closing(text: string, open: number): number {
	let depth = 0
	for (let i = open; i < text.length; i++) {
		if (text[i] === '{') depth++
		else if (text[i] === '}' && --depth === 0) return i
	}
	return -1
}

/** The options of a plural or a select: `one {...} other {...}`, by what each is for */
function optionsOf(text: string): Map<string, string> {
	const options = new Map<string, string>()
	let i = 0
	while (i < text.length) {
		const open = text.indexOf('{', i)
		if (open < 0) break
		const name = text.slice(i, open).trim()
		const end = closing(text, open)
		if (end < 0) break
		options.set(name, text.slice(open + 1, end))
		i = end + 1
	}
	return options
}

/**
 * A text with its params put in, in a small part of ICU's message format (no library): `{param}`, `{count, plural,
 * =0 {none} one {# unit} other {# units}}` (`#` the number, by the language's plural rules), `{race, select, undead
 * {...} other {...}}`, `{amount, number}`, and `{id, unit}` (and `ability`, `item`, `upgrade`, `buff`, `resource`,
 * `race`, `speaker`): the name of an id, a list of them joined as the language joins one. A blank with no param for
 * it stays as it is written
 *
 * @beta
 */
export function formatWords(text: string, params: MessageParams = {}, context: FormatContext = {}): string {
	if (!text.includes('{')) return text
	const locale = safeLocale(context.locale)
	const nameOf = context.name ?? ((kind: NameKind, id: string) => definedName(context.registry, kind, id))
	const put = (text: string, count?: number): string => {
		let out = ''
		let i = 0
		while (i < text.length) {
			const char = text[i]
			if (char === '#' && count !== undefined) {
				out += numbers(locale).format(count)
				i++
				continue
			}
			if (char !== '{') {
				out += char
				i++
				continue
			}
			const end = closing(text, i)
			if (end < 0) {
				out += text.slice(i)
				break
			}
			const inner = text.slice(i + 1, end)
			const comma = inner.indexOf(',')
			const name = (comma < 0 ? inner : inner.slice(0, comma)).trim()
			const rest = comma < 0 ? '' : inner.slice(comma + 1)
			const second = rest.indexOf(',')
			const kind = (second < 0 ? rest : rest.slice(0, second)).trim()
			const value = params[name]
			i = end + 1
			if (value === undefined || !/^\w+$/.test(name)) {
				out += text.slice(i - inner.length - 2, i)
				continue
			}
			if (kind === 'plural') {
				const number = Number(value)
				const options = optionsOf(rest.slice(second + 1))
				const chosen = options.get(`=${number}`) ?? options.get(plurals(locale).select(number)) ?? options.get('other') ?? ''
				out += put(chosen, number)
			} else if (kind === 'select') {
				const options = optionsOf(rest.slice(second + 1))
				out += put(options.get(String(value)) ?? options.get('other') ?? '', count)
			} else if (kind === 'number') out += numbers(locale).format(Number(value))
			else if (NAME_KINDS.has(kind)) {
				const ids = Array.isArray(value) ? value : [String(value)]
				out += lists(locale).format(ids.map((id) => nameOf(kind as NameKind, id)))
			} else out += Array.isArray(value) ? lists(locale).format(value) : String(value)
		}
		return out
	}
	return put(text)
}
