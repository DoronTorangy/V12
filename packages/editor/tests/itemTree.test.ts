/**
 * The item tree (items-and-spells plan, phase 9): a column per tier in the engine's order and a game's own after, lines
 * from parts to what they build (a part said twice one line of two), prices and a price under the parts', problems on
 * the item they are in; a part added by a drop and taken out by the ×, refused where the tree would go round, changes
 * of the editor's data kept with Keep; the default tree laid out with every part left of what it builds
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, defaultItemSet, type ItemDef, type Rules, useDefaults } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { type DataHost, EditorData } from '#editor/editor/data'
import { addPart, ITEM_TIER_ORDER, itemTree, NO_TIER, partRefusal, removePart } from '#editor/editor/itemTree'
import { itemTreeLayout, NODE } from '#editor/ui/techLayout'

const item = (id: string, tier: string | undefined, gold: number, from?: string[], more: Partial<ItemDef> = {}): ItemDef =>
	({ id, name: id, tier, cost: { gold }, ...(from && { from }), ...more }) as ItemDef

const items = [
	item('sword', 'basic', 300),
	item('dagger', 'basic', 250),
	item('axe', 'intermediate', 500, ['sword', 'sword']),
	item('cheap', 'legendary', 900, ['axe', 'dagger']),
	item('odd', 'mythic', 50),
	item('plain', undefined, 10),
	item('old', 'epic', 400, ['dagger'])
]

describe('the item tree', () => {
	it('puts each tier in a column, the engine’s first, a game’s own after, none last', () => {
		const tree = itemTree(items, { currency: 'gold' })
		expect(tree.tiers).toEqual(['basic', 'intermediate', 'legendary', 'mythic', NO_TIER])
		expect(tree.nodes.find((node) => node.id === 'old')?.tier).toBe('intermediate')
		const laid = itemTreeLayout(tree)
		expect(laid.columns.map((column) => column.tier)).toEqual(tree.tiers)
		expect(laid.at.get('sword')!.x).toBe(NODE.pad)
		expect(laid.at.get('axe')!.x).toBe(NODE.pad + NODE.width + NODE.gapX)
		expect(laid.columns[1].x).toBe(laid.at.get('axe')!.x)
		expect(ITEM_TIER_ORDER[0]).toBe('consumable')
	})

	it('draws a line from each part, a part said twice once with its count, and prices each', () => {
		const tree = itemTree(items, { currency: 'gold' })
		expect(tree.edges).toContainEqual({ from: 'sword', to: 'axe', count: 2 })
		expect(tree.edges).toContainEqual({ from: 'dagger', to: 'cheap', count: 1 })
		const cheap = tree.nodes.find((node) => node.id === 'cheap')!
		expect([cheap.price, cheap.parts, cheap.below]).toEqual([900, 750, false])
		const axe = tree.nodes.find((node) => node.id === 'axe')!
		expect([axe.price, axe.parts, axe.below]).toEqual([500, 600, true])
		expect(itemTree(items).nodes[0].price).toBe(0)
	})

	it('shows the rules’ problems on the item they are in', () => {
		const problem = { level: 'warning' as const, where: 'items.axe.cost', id: 'axe', message: 'under its parts', at: { kind: 'items' as const, id: 'axe', path: 'cost' } }
		const tree = itemTree(items, { currency: 'gold', problems: [problem] })
		expect(tree.nodes.find((node) => node.id === 'axe')!.problems).toEqual([problem])
		expect(tree.nodes.find((node) => node.id === 'sword')!.problems).toEqual([])
	})

	it('refuses a part that would make the tree go round, or the item itself', () => {
		expect(partRefusal(items, 'sword', 'axe')).toMatch(/go round/)
		expect(partRefusal(items, 'sword', 'cheap')).toMatch(/go round/)
		expect(partRefusal(items, 'sword', 'sword')).toMatch(/itself/)
		expect(partRefusal(items, 'sword', 'nothing')).toMatch(/no item/)
		expect(partRefusal(items, 'cheap', 'sword')).toBeUndefined()
	})

	it('adds a part and takes one out as changes of the editor’s data', () => {
		const game: Rules = { ...fixtureGame(), items, editable: 'all' }
		const project = {
			has: () => true,
			saveData: async () => ({ file: 'data.json', values: {} }),
			removeData: async () => ({ file: 'data.json' }),
			saveRaceAi: async () => ({ file: 'data.json' }),
			saveRules: async () => ({ file: 'data.json' })
		}
		const registry = createRegistry(game)
		const data = new EditorData({ registry, game: 'test', project, say: () => {} } as DataHost)
		expect(addPart(data, registry.items.all(), 'cheap', 'sword').ok).toBe(true)
		expect(registry.item('cheap').from).toEqual(['axe', 'dagger', 'sword'])
		expect(addPart(data, registry.items.all(), 'sword', 'cheap').ok).toBe(false)
		expect(removePart(data, 'axe', 'sword').ok).toBe(true)
		expect(registry.item('axe').from).toEqual(['sword'])
		expect(removePart(data, 'axe', 'dagger').ok).toBe(false)
		expect(data.list({ unkept: true }).map((change) => `${change.id}.${change.path}`)).toEqual(['cheap.from', 'axe.from'])
	})

	it('lays out the default tree with every part left of what it builds', () => {
		const registry = createRegistry(useDefaults(fixtureGame(), [defaultItemSet]))
		const tree = itemTree(registry.items.all(), { currency: registry.currency })
		const laid = itemTreeLayout(tree)
		expect(tree.tiers).toEqual(['consumable', 'starter', 'basic', 'intermediate', 'legendary', 'relic'])
		for (const edge of tree.edges) expect(laid.at.get(edge.from)!.x).toBeLessThan(laid.at.get(edge.to)!.x)
		expect(new Set([...laid.at.values()].map((place) => `${place.x},${place.y}`)).size).toBe(tree.nodes.length)
	})
})
