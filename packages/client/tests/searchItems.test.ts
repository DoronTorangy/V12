/**
 * Searching a game's items (items-and-spells plan, phases 1 and 5): by names, stats, tags and callings, typos found,
 * tags typed as `#tag` and `tag:tag`, narrowed by tier, calling and tags, an unknown tag a word like any other
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, defaultItemSet, type ItemDef, useDefaults } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { searchItems, splitTags } from '#client/ui/kit/searchItems'

const game = useDefaults(fixtureGame(), [defaultItemSet])
const registry = createRegistry({
	...game,
	items: [...game.items!, { id: 'oddStone', name: 'Odd Stone', cost: { gold: 1 }, tags: ['curio'], tier: 'epic' } satisfies ItemDef]
})
const names = (query: string, options?: Parameters<typeof searchItems>[2]) => searchItems(registry, query, options).map((hit) => hit.item.id)

describe('searching items', () => {
	it('takes the tags out of what is typed', () => {
		expect(splitTags('#crit  blade tag:Attack')).toEqual({ words: 'blade', tags: ['crit', 'attack'] })
		expect(splitTags('no tags here')).toEqual({ words: 'no tags here', tags: [] })
		expect(splitTags('C#')).toEqual({ words: 'C#', tags: [] })
	})

	it('finds by name first, then by stats, tags and callings', () => {
		expect(names('kingsedge')[0]).toBe('kingsedge')
		// a stat it gives: critChance
		expect(names('crit')).toEqual(expect.arrayContaining(['keenGlass', 'kingsedge', 'galeshot']))
		// a tag's name as well as its id
		expect(names('anti-heal')).toEqual(expect.arrayContaining(['stoneheart', 'embercrown']))
		// a calling it suits
		expect(names('stalker')).toEqual(expect.arrayContaining(['nightfang', 'shadowveil', 'voidglass']))
	})

	it('finds what was nearly typed, after what was typed', () => {
		expect(names('greves')[0]).toBe('greavesOfHaste')
		expect(names('stonhart')).toContain('stoneheart')
		expect(names('greves', { fuzzy: false })).toEqual([])
	})

	it('takes #tag and tag: as tags every item found has, not words', () => {
		const boots = names('#movement')
		expect(boots).toEqual(expect.arrayContaining(['boots', 'greavesOfHaste', 'ironTreads', 'sorcerersSandals', 'wanderersBoots']))
		expect(boots.every((id) => registry.item(id).tags!.includes('movement'))).toBe(true)
		expect(names('tag:jungle wild')).toEqual(['wildheart'])
		// a word that is a tag's, typed as a word, finds by the tag too, and more besides
		expect(names('jungle').length).toBeGreaterThanOrEqual(names('#jungle').length)
	})

	it('narrows by tier (epic as intermediate), by calling and by tags', () => {
		expect(names('', { tier: 'legendary' })).toHaveLength(12)
		expect(names('', { tier: 'relic' })).toEqual(['emberIdol', 'ringOfTheOldKing', 'wolfhideCharm'])
		expect(names('odd', { tier: 'epic' })).toEqual(['oddStone'])
		expect(names('', { calling: 'ranger', tier: 'legendary' })).toEqual(['kingsedge', 'galeshot'])
		expect(names('', { tags: ['anti-heal'] })).toEqual(['stoneheart', 'embercrown'])
		expect(names('#magic', { tags: ['mana'], limit: 1 })).toHaveLength(1)
	})

	it('finds by a tag nothing names, as its word', () => {
		expect(registry.tags.has('curio')).toBe(false)
		expect(names('#curio')).toEqual(['oddStone'])
		expect(names('curio')[0]).toBe('oddStone')
		expect(names('curio', { fuzzy: false })).toEqual(['oddStone'])
	})

	it('gives every item that fits, in the game’s order, with nothing typed', () => {
		expect(names('')).toEqual(registry.items.all().map((item) => item.id))
	})
})
