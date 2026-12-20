/**
 * Tags and callings in a game's `data.json` (items-and-spells plan, phase 9): a tag named and given a look over the
 * code's or of its own, a calling renamed or added, over the default set chosen in code and in the data, the heroes
 * pack keeping its own rules; what is wrong in them left out and said
 */
import { describe, expect, it } from 'vitest'
import {
	callingsOf,
	createRegistry,
	dataEntriesProblem,
	defaultCallingSet,
	heroesPack,
	layData,
	type Rules,
	useDefaults,
	withCallings
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

const base: Rules = { ...fixtureGame(), tags: [{ id: 'attack', name: 'Attack', color: '#c04040' }], packs: [heroesPack({ maxHeroes: 2 })] }

describe('tags and callings in data.json', () => {
	it('lays a tag over the code’s and adds one of its own', () => {
		const game = layData(base, { tags: { attack: { filter: true }, burn: { name: 'Burn', icon: 'fire' } } })
		expect(game.tags).toEqual([
			{ id: 'attack', name: 'Attack', color: '#c04040', filter: true },
			{ id: 'burn', name: 'Burn', icon: 'fire' }
		])
		expect(createRegistry(game).tags.find('burn')?.name).toBe('Burn')
	})

	it('renames and adds callings over the default set chosen, the heroes pack’s rules kept', () => {
		const game = layData(useDefaults(base, [defaultCallingSet()]), {
			defaults: { callings: { except: ['roamer'] } },
			callings: { vanguard: { name: 'Bulwark' }, brawler: { color: '#ff8800' } }
		})
		const ids = callingsOf(game).map((each) => each.id)
		expect(ids).not.toContain('roamer')
		expect(ids.at(-1)).toBe('brawler')
		expect(callingsOf(game).find((each) => each.id === 'vanguard')?.name).toBe('Bulwark')
		expect(callingsOf(game).find((each) => each.id === 'brawler')).toEqual({ id: 'brawler', name: 'brawler', color: '#ff8800' })
		const registry = createRegistry(game)
		expect(registry.settings.heroes.callings.map((each) => each.id)).toEqual(ids)
		expect(registry.settings.heroes.maxHeroes).toBe(2)
	})

	it('puts callings in the rules’ hero settings for a game without the heroes pack', () => {
		const game = withCallings({ ...fixtureGame(), packs: [] }, [{ id: 'one', name: 'One' }])
		expect(callingsOf(game)).toEqual([{ id: 'one', name: 'One' }])
	})

	it('leaves out what is wrong and says why', () => {
		expect(dataEntriesProblem('tags', { attack: { colour: 'red' } })).toMatch(/tags\.attack\.colour/)
		expect(dataEntriesProblem('callings', { vanguard: { filter: true } })).toMatch(/callings\.vanguard\.filter/)
		expect(dataEntriesProblem('tags', { attack: { filter: 'yes' } })).toMatch(/yes or no/)
		expect(layData(base, { tags: { attack: { colour: 'red' } } }).tags).toEqual(base.tags)
	})
})
