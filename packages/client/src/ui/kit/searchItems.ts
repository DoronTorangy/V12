/**
 * Searching a game's items (items-and-spells plan, phases 1 and 5): by their names, ids, descriptions, the stats they
 * give, their tags and the callings they suit, with a typo found too (`createSearch`'s fuzzy tier), for a game's own
 * shop, panel or tool, the shop window and the editor's Data. `#lifesteal` and `tag:lifesteal` in what is typed are
 * tags the items must have, not words to find. The engine knows the items and their tags (`itemsTagged`); the ranking
 * and the typo are the kit's, which is why this is here and not in the engine, which has no search of its own
 */
import type { ItemDef, Registry } from '@v12-engine/engine'
import { createSearch, type Search, type SearchHit, type SearchKey } from './search'

/**
 * What is typed into a search, its tags apart (`#tag`, `tag:tag`) from its words. A tag is lower case; the words keep
 * their order
 *
 * @beta
 */
export interface TaggedQuery {
	/** The words typed, the tags taken out */
	words: string
	/** The tags typed, lower case, without their `#` or `tag:` */
	tags: string[]
}

/** A tag in what is typed: `#lifesteal` or `tag:lifesteal`, at the start or after a space */
const TAG = /(^|\s)(?:#|tag:)([^\s#]+)/gi

/**
 * Takes the tags out of what is typed (`#attack`, `tag:attack`): what a search of things with tags (`searchItems`, the
 * editor's Data) finds them by, the words left to search with. `'#crit blade'` is the tag `crit` and the word `blade`
 *
 * @beta
 */
export function splitTags(query: string): TaggedQuery {
	const tags: string[] = []
	const words = query
		.replace(TAG, (_whole, before: string, tag: string) => {
			tags.push(tag.toLowerCase())
			return before
		})
		.replace(/\s+/g, ' ')
		.trim()
	return { words, tags }
}

/**
 * What a search of items is narrowed to (`searchItems`): a tier, a calling they suit, tags they all have
 *
 * @beta
 */
export interface ItemSearchOptions {
	/** Only items of this tier, or of one of these (`epic` is `intermediate`) */
	tier?: string | readonly string[]
	/** Only items that suit this calling (`ItemDef.suits`) */
	calling?: string
	/** Only items with every one of these tags (`ItemDef.tags`), besides those typed (`#tag`) */
	tags?: readonly string[]
	/** How many at most, the best: all of them when left out */
	limit?: number
	/** Whether a typo finds (the fuzzy tier): yes when left out */
	fuzzy?: boolean
}

/**
 * What of the game a search of items reads: its items, and its tags' names (`Rules.tags`): its registry
 *
 * @beta
 */
export type ItemsSource = Pick<Registry, 'items'> & Partial<Pick<Registry, 'tags'>>

/** The keys an item is found by: its name first, its id, its tags and their names, the stats it gives, its callings, its description */
function itemKeys(source: ItemsSource): SearchKey<ItemDef>[] {
	const tagNames = (item: ItemDef) =>
		(item.tags ?? []).flatMap((tag) => {
			const def = source.tags?.find(tag)
			return def?.name && def.name.toLowerCase() !== tag.toLowerCase() ? [tag, def.name] : [tag]
		})
	return [
		{ name: 'name', weight: 3 },
		{ name: 'id', weight: 2 },
		{ name: 'tags', weight: 1.5, get: tagNames },
		{ name: 'stats', get: (item) => [...Object.keys(item.bonus?.stats ?? {}), ...Object.keys(item.bonus?.percent ?? {})] },
		{ name: 'suits', get: (item) => item.suits },
		{ name: 'description', words: true }
	]
}

/** The search kept for each game's items, with the list it was made of: made again only when the items change */
const SEARCHES = new WeakMap<object, { items: ItemDef[]; search: Search<ItemDef> }>()

const sameList = (a: readonly ItemDef[], b: readonly ItemDef[]) => a.length === b.length && a.every((item, i) => item === b[i])

/** Whether an item is of a tier, `epic` read as `intermediate` */
const ofTier = (item: ItemDef, tiers: readonly string[]) => {
	const tier = item.tier === 'epic' ? 'intermediate' : item.tier
	return tiers.some((each) => (each === 'epic' ? 'intermediate' : each) === tier)
}

/**
 * Searches a game's items (`registry.items`) by what is typed: their names (first), ids, tags and the tags' names, the
 * stats they give (`crit` finds what gives `critChance`), the callings they suit, their descriptions, with a typo
 * found after what is found as typed (`greves` is Greaves). Tags typed (`#lifesteal`, `tag:lifesteal`) and `tags` are
 * what every item found has; `tier` and `calling` narrow it further. Nothing typed gives every item that fits, in the
 * game's order. Keeps its index between keystrokes, made again when the items change
 *
 * ```ts
 * searchItems(client.registry, '#boots spe', { calling: 'ranger' }).map((hit) => hit.item.name)
 * ```
 *
 * @beta
 */
export function searchItems(source: ItemsSource, query: string, options: ItemSearchOptions = {}): SearchHit<ItemDef>[] {
	const { words, tags: typed } = splitTags(query)
	const tags = [...typed, ...(options.tags ?? []).map((tag) => tag.toLowerCase())]
	const tiers = options.tier === undefined ? undefined : typeof options.tier === 'string' ? [options.tier] : options.tier
	const fits = (item: ItemDef) =>
		(!tiers || ofTier(item, tiers)) &&
		(options.calling === undefined || !!item.suits?.includes(options.calling)) &&
		tags.every((tag) => item.tags?.some((each) => each.toLowerCase() === tag))
	const items = source.items.all()
	let kept = SEARCHES.get(source.items)
	if (!kept) SEARCHES.set(source.items, (kept = { items, search: createSearch(items, { keys: itemKeys(source) }) }))
	else if (!sameList(kept.items, items)) {
		kept.items = items
		kept.search.set(items)
	}
	// a typo's hits rank 4 and up (`SearchHit.rank`): what `fuzzy: false` leaves out
	const hits = kept.search.search(words).filter((hit) => fits(hit.item) && (options.fuzzy !== false || hit.rank < 4))
	return options.limit === undefined ? hits : hits.slice(0, options.limit)
}
