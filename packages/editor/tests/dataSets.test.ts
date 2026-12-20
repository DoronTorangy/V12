/**
 * The default sets, tags and callings in the editor's Data (items-and-spells plan, phase 9): a set chosen again (all
 * but some, none) taking its definitions out of the editor and back, changes made on top of what it takes, tags named
 * and given to several items at once, callings renamed, added and left out; the round trip: a game made of the code
 * and what the editor would keep is the game the editor has, and Keep writes each part where data.json keeps it
 */
import { describe, expect, it } from 'vitest'
import {
	callingsOf,
	createRegistry,
	defaultCallingSet,
	defaultHeroSpellSet,
	defaultItemSet,
	layData,
	type Rules,
	useDefaults
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { type DataHost, EditorData } from '#editor/editor/data'
import { dataChoiceOf, hasTags, setRows } from '#editor/editor/dataSets'

const game: Rules = useDefaults({ ...fixtureGame(), editable: 'all' }, [defaultItemSet, defaultHeroSpellSet(), defaultCallingSet()])

function dataOf(rules: Rules = game) {
	const kept: unknown[][] = []
	const project = {
		has: () => true,
		saveData: async (...args: unknown[]) => (kept.push(['data', ...args.slice(1)]), { file: 'data.json', values: {} }),
		removeData: async () => ({ file: 'data.json' }),
		saveRaceAi: async () => ({ file: 'data.json' }),
		saveRules: async () => ({ file: 'data.json' }),
		saveSection: async (...args: unknown[]) => (kept.push(['section', ...args.slice(1)]), { file: 'data.json' })
	}
	const registry = createRegistry(rules)
	const host: DataHost = { registry, game: 'test', project, say: () => {} }
	return { data: new EditorData(host), registry, kept }
}

const ids = (list: readonly { id: string }[] | undefined) => (list ?? []).map((each) => each.id).sort()

describe('the default sets in Data', () => {
	it('lists the sets the game took, each all taken', () => {
		const { data } = dataOf()
		expect(data.sets().map((set) => [set.id, set.kind, set.choice])).toEqual([
			['items', 'items', 'all'],
			['heroSpells', 'abilities', 'all'],
			['callings', 'callings', 'all']
		])
		expect(data.sets()[0].taken).toContain('sightWard')
	})

	it('chooses again, changes on top, and makes the same game from the data as the editor has', async () => {
		const { data, registry, kept } = dataOf()
		expect(data.setChoice('items', { except: ['sightWard', 'boots'] }).ok).toBe(true)
		expect(registry.items.has('sightWard')).toBe(false)
		expect(registry.items.has('greavesOfHaste')).toBe(true)
		expect(data.set('items', 'ironSword', 'cost.gold', 375).ok).toBe(true)
		expect(data.setChoice('heroSpells', 'none').ok).toBe(true)
		expect(registry.abilities.has('flash')).toBe(false)
		expect(data.setTag('attack', { name: 'Strike', color: '#ff0000', filter: true }).ok).toBe(true)
		expect(data.setTag('burn', { name: 'Burn' }).ok).toBe(true)
		expect(data.tag('items', ['ironSword', 'quickDagger'], '#early').ok).toBe(true)
		expect(data.setCalling('vanguard', { name: 'Bulwark' }).ok).toBe(true)
		expect(data.setCalling('brawler', { name: 'Brawler', color: '#ff8800' }).ok).toBe(true)
		expect(data.removeCalling('roamer').ok).toBe(true)
		expect(data.removeCalling('brawler').ok).toBe(true)
		expect(data.setCalling('duelist', { name: 'Duelist' }).ok).toBe(true)
		expect(data.sets().find((set) => set.id === 'callings')?.choice).toEqual({ except: ['roamer'] })

		// the editor has it
		expect(registry.tags.find('attack')?.name).toBe('Strike')
		expect(registry.item('ironSword').tags).toContain('early')
		expect(data.callings().map((each) => each.id)).not.toContain('roamer')
		expect(data.callings().find((each) => each.id === 'vanguard')?.name).toBe('Bulwark')
		expect(data.callings().at(-1)?.id).toBe('duelist')

		// a game made of the code and the data is the same
		const made = layData(game, data.asData())
		expect(ids(made.items)).toEqual(ids(registry.items.all()))
		expect(made.items?.find((each) => each.id === 'ironSword')?.cost.gold).toBe(375)
		expect(made.items?.find((each) => each.id === 'quickDagger')?.tags).toContain('early')
		expect(ids(made.abilities)).toEqual(ids(registry.abilities.all()))
		expect(made.tags?.find((each) => each.id === 'attack')).toMatchObject({ name: 'Strike', filter: true })
		expect(made.tags?.find((each) => each.id === 'burn')?.name).toBe('Burn')
		expect(callingsOf(made)).toEqual(data.callings())

		// kept where data.json keeps each
		await data.keep()
		expect(kept).toContainEqual(['section', 'defaults', 'items', { except: ['sightWard', 'boots'] }])
		expect(kept).toContainEqual(['section', 'defaults', 'heroSpells', 'none'])
		expect(kept).toContainEqual(['section', 'tags', 'burn', { name: 'Burn' }])
		expect(kept).toContainEqual(['section', 'callings', 'vanguard', { name: 'Bulwark' }])
		expect(kept).toContainEqual(['section', 'callings', 'duelist', { name: 'Duelist' }])
		expect(kept).toContainEqual(['data', 'items', 'ironSword', expect.objectContaining({ cost: { gold: 375 } })])
		// brawler was made and taken out before it was kept: nothing of it
		expect(kept.some((each) => each[2] === 'brawler')).toBe(false)
	})

	it('takes everything back with Undo all', () => {
		const { data, registry } = dataOf()
		data.setChoice('items', 'none')
		data.setChoice('callings', { only: ['vanguard'] })
		data.setTag('attack', undefined)
		expect(ids(registry.items.all())).toEqual(['potion', 'sword'])
		expect(registry.tags.has('attack')).toBe(false)
		expect(data.callings().map((each) => each.id)).toEqual(['vanguard'])
		data.reset()
		expect(registry.items.has('sightWard')).toBe(true)
		expect(registry.tags.find('attack')?.name).toBe('Attack')
		expect(data.callings()).toHaveLength(8)
		expect(data.list()).toEqual([])
	})

	it('refuses what data.json cannot say', () => {
		const { data } = dataOf()
		expect(data.setChoice('weapons', 'all').ok).toBe(false)
		expect(data.setChoice('items', { only: [3] } as never).ok).toBe(false)
		expect(data.setTag('attack', { colour: 'red' } as never).ok).toBe(false)
		expect(data.tag('items', ['ironSword'], 'two words').ok).toBe(false)
		const plain = dataOf({ ...fixtureGame(), editable: 'all' }).data
		expect(plain.sets()).toEqual([])
		expect(plain.setChoice('items', 'none').ok).toBe(false)
	})
})

describe('the sets and tags worked out', () => {
	it('says a code’s choice as data.json would', () => {
		expect(dataChoiceOf(undefined)).toBe('all')
		expect(dataChoiceOf({ only: [] })).toBe('none')
		expect(dataChoiceOf({ except: ['a'], with: [{ id: 'b' }] })).toEqual({ except: ['a'] })
		expect(dataChoiceOf({ change: {} })).toBe('all')
		expect(setRows(undefined)).toEqual([])
	})

	it('finds definitions by every tag typed', () => {
		expect(hasTags({ tags: ['Attack', 'early'] }, ['attack'])).toBe(true)
		expect(hasTags({ tags: ['attack'] }, ['attack', 'early'])).toBe(false)
		expect(hasTags({}, [])).toBe(true)
	})
})
