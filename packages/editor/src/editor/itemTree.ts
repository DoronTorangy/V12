import { type DataKind, type ItemDef, itemTier, type RulesProblem } from '@v12-engine/engine'
import { done, type EditorResult, refused } from './result'

/*
 * The item tree (items-and-spells plan, phase 9): a game's items by tier, a column each, with lines from the parts of
 * each to what they build (`ItemDef.from`), its price, what its parts come to and its problems on it. Worked out here
 * for the Data panel's Item tree, which draws it (`itemTreeLayout`), and for its tests; a part is added and taken out through the
 * editor's data (`EditorData.set` of `from`), so it is a change like any other, kept with Keep.
 */

/**
 * The tiers of the engine's items, in the order of the tree's columns: a game's own tiers come after them, by name,
 * and items of no tier last
 *
 * @beta
 */
export const ITEM_TIER_ORDER: readonly string[] = ['consumable', 'starter', 'basic', 'intermediate', 'legendary', 'relic']

/**
 * The column of items that say no tier
 *
 * @beta
 */
export const NO_TIER = '(no tier)'

/**
 * An item as the tree shows it
 *
 * @beta
 */
export interface ItemNode {
	/** The item's id */
	id: string
	/** What it is called */
	name: string
	/** Its tier, as its column is headed (`epic` is `intermediate`) */
	tier: string
	/** What it costs, in the game's currency */
	price: number
	/** What its parts cost together, one of a part said twice counted twice: 0 for one made of none */
	parts: number
	/** Whether it costs less than its parts together: building it pays the buyer (`checkRules` warns of it) */
	below: boolean
	/** What the rules' check says of it (`RulesProblem.at` in it) */
	problems: RulesProblem[]
	/** Its tags (`ItemDef.tags`) */
	tags: readonly string[]
	/** The callings it suits (`ItemDef.suits`) */
	suits: readonly string[]
}

/**
 * A line of the tree: a part (`from`) of an item (`to`), and how many of it the item is made of
 *
 * @beta
 */
export interface ItemEdge {
	/** The part */
	from: string
	/** What it builds */
	to: string
	/** How many of the part it takes */
	count: number
}

/**
 * The item tree of a game's items: its items, the lines from their parts, and its tiers in the order of their columns
 *
 * @beta
 */
export interface ItemTree {
	/** Its items */
	nodes: ItemNode[]
	/** The lines from parts to what they build */
	edges: ItemEdge[]
	/** The tiers it has, in order: one column each */
	tiers: string[]
}

/**
 * The item tree of some items: each in the column of its tier, a line from each of its parts, its price in `currency`
 * and its parts' together, and the `problems` the rules' check found in it
 *
 * @beta
 */
export function itemTree(items: readonly ItemDef[], options: { currency?: string | null; problems?: readonly RulesProblem[] } = {}): ItemTree {
	const byId = new Map(items.map((item) => [item.id, item]))
	const price = (item: ItemDef | undefined) => (item && options.currency ? (item.cost?.[options.currency] ?? 0) : 0)
	const nodes = items.map((item): ItemNode => {
		const from = (item.from ?? []).filter((part) => byId.has(part))
		const parts = from.reduce((sum, part) => sum + price(byId.get(part)), 0)
		return {
			id: item.id,
			name: item.name ?? item.id,
			tier: itemTier(item) ?? NO_TIER,
			price: price(item),
			parts,
			below: from.length > 0 && price(item) < parts,
			problems: (options.problems ?? []).filter((problem) => problem.at?.kind === 'items' && problem.at.id === item.id),
			tags: item.tags ?? [],
			suits: item.suits ?? []
		}
	})
	const edges: ItemEdge[] = []
	for (const item of items)
		for (const part of new Set(item.from ?? []))
			if (byId.has(part)) edges.push({ from: part, to: item.id, count: (item.from ?? []).filter((each) => each === part).length })
	const said = new Set(nodes.map((node) => node.tier))
	const own = [...said].filter((tier) => !ITEM_TIER_ORDER.includes(tier) && tier !== NO_TIER).sort()
	const tiers = [...ITEM_TIER_ORDER.filter((tier) => said.has(tier)), ...own, ...(said.has(NO_TIER) ? [NO_TIER] : [])]
	return { nodes, edges, tiers }
}

/**
 * Why an item cannot be made a part of another, where it cannot: the same item, one that is not there, or one made of
 * the other already (a loop: neither could be priced). Nothing where it can
 *
 * @beta
 */
export function partRefusal(items: readonly ItemDef[], item: string, part: string): string | undefined {
	const byId = new Map(items.map((each) => [each.id, each]))
	if (!byId.has(item)) return `There is no item "${item}"`
	if (!byId.has(part)) return `There is no item "${part}"`
	if (item === part) return 'An item is not made of itself'
	// the part, or what it is made of, all the way down: made of the item already
	const seen = new Set<string>()
	const walk = (id: string): boolean => {
		if (id === item) return true
		if (seen.has(id)) return false
		seen.add(id)
		return (byId.get(id)?.from ?? []).some(walk)
	}
	if (walk(part)) return `${byId.get(part)!.name} is made of ${byId.get(item)!.name}: the tree would go round`
	return undefined
}

/**
 * What the tree changes through: the editor's data (`EditorData`)
 *
 * @beta
 */
export interface ItemTreeData {
	/** What a field of a definition is now */
	value(kind: DataKind, id: string, path: string): unknown
	/** Changes a field of a definition, or says why not */
	set(kind: DataKind, id: string, path: string, value: unknown): EditorResult
}

/**
 * Makes `part` one more part of `item` (an item dragged onto another): a change of its `from`, as the Data panel makes
 * one. Refused, saying why, where it cannot be (`partRefusal`)
 *
 * @beta
 */
export function addPart(data: ItemTreeData, items: readonly ItemDef[], item: string, part: string): EditorResult {
	const wrong = partRefusal(items, item, part)
	if (wrong) return refused(wrong)
	const from = data.value('items', item, 'from')
	return data.set('items', item, 'from', [...(Array.isArray(from) ? (from as string[]) : []), part])
}

/**
 * Takes one of a part out of an item (the × on a line): a change of its `from`
 *
 * @beta
 */
export function removePart(data: ItemTreeData, item: string, part: string): EditorResult {
	const from = data.value('items', item, 'from')
	const list = Array.isArray(from) ? [...(from as string[])] : []
	const at = list.lastIndexOf(part)
	if (at < 0) return refused(`${item} is not made of ${part}`)
	list.splice(at, 1)
	const result = data.set('items', item, 'from', list)
	return result.ok ? done() : result
}
