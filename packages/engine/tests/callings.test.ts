/**
 * Callings (items-and-spells plan, phase 4): what a hero is good at, several of them each from 1 to 3
 * (`HeroDef.callings`), the engine's or a game's own (`heroesPack({ callings })`); checked by the rules' check, offered
 * in the Data panel
 */
import { describe, expect, it } from 'vitest'
import {
	callingsOf,
	callingStrength,
	checkRules,
	createRegistry,
	defaultCallings,
	defaultCallingSet,
	defaultHeroSpellSet,
	type HeroesPack,
	editableFields,
	heroCallings,
	heroesPack,
	type Rules,
	type UnitTypeDef
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

const IDS = ['vanguard', 'keeper', 'binder', 'reaver', 'stalker', 'ranger', 'arcanist', 'roamer']

function rules(callings?: Record<string, number>, packs = [heroesPack()]): Rules {
	const game = fixtureGame()
	const hero = game.units.find((def) => def.id === 'hero')!
	if (callings) hero.hero = { ...hero.hero!, callings: callings as Record<string, 1 | 2 | 3> }
	return { ...game, packs, editable: 'all' }
}

const heroOf = (game: Rules): UnitTypeDef => game.units.find((def) => def.id === 'hero')!

describe('callings', () => {
	it('the engine brings eight, each named, described, drawn and coloured; a new list each time', () => {
		const callings = defaultCallings()
		expect(callings.map((calling) => calling.id)).toEqual(IDS)
		for (const calling of callings) {
			expect(calling.name).toBeTruthy()
			expect(calling.description).toBeTruthy()
			expect(calling.icon).toBeTruthy()
			expect(calling.color).toMatch(/^#/)
		}
		callings[0].name = 'Bulwark'
		expect(defaultCallings()[0].name).toBe('Vanguard')
	})

	it('a hero has several, strongest first; a game with no word of its own has the engine’s', () => {
		const game = rules({ roamer: 2, stalker: 3 })
		const registry = createRegistry(game)
		expect(callingsOf(registry).map((calling) => calling.id)).toEqual(IDS)
		expect(heroCallings(registry, heroOf(game)).map(({ calling, strength }) => [calling.name, strength])).toEqual([
			['Stalker', 3],
			['Roamer', 2]
		])
		expect(callingStrength(heroOf(game), 'stalker')).toBe(3)
		expect(callingStrength(heroOf(game), 'keeper')).toBe(0)
		expect(heroCallings(registry, { hero: undefined })).toEqual([])
	})

	it('a game gives its own (heroesPack({ callings })): renamed, some left out, one added', () => {
		const own = [...defaultCallings().filter((calling) => calling.id !== 'roamer'), { id: 'siege', name: 'Siege' }]
		own[0] = { ...own[0], name: 'Bulwark' }
		const game = rules({ vanguard: 3, siege: 1 }, [heroesPack({ callings: own })])
		const registry = createRegistry(game)
		expect(callingsOf(registry).map((calling) => calling.id)).toContain('siege')
		expect(callingsOf(game).map((calling) => calling.id)).not.toContain('roamer')
		expect(heroCallings(registry, heroOf(game)).map(({ calling }) => calling.name)).toEqual(['Bulwark', 'Siege'])
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('the rules’ check names a calling the game has not got, and a strength that is not 1 to 3', () => {
		const problems = checkRules(rules({ stalkr: 3, roamer: 5 }))
		expect(problems.find((problem) => problem.where === 'units.hero.hero.callings')?.message).toMatch(/"stalkr".*Did you mean "stalker"/)
		expect(problems.find((problem) => problem.where === 'units.hero.hero.callings.roamer')?.level).toBe('warning')
		// a calling a game took out is unknown there
		const own = rules({ roamer: 2 }, [heroesPack({ callings: defaultCallings().filter((calling) => calling.id !== 'roamer') })])
		expect(checkRules(own).some((problem) => problem.where === 'units.hero.hero.callings' && problem.id === 'roamer')).toBe(true)
	})

	it('the Data panel offers a strength for each calling of the game on a hero, in a game with the heroes pack', () => {
		const game = rules({ ranger: 3 })
		const paths = editableFields(game, 'units', heroOf(game)).map((field) => field.path)
		for (const id of IDS) expect(paths, id).toContain(`hero.callings.${id}`)
		const field = editableFields(game, 'units', heroOf(game)).find((each) => each.path === 'hero.callings.keeper')!
		expect([field.min, field.max]).toEqual([1, 3])
		// not on a unit that is no hero, nor in a game without the pack
		expect(editableFields(game, 'units', game.units.find((def) => def.id === 'soldier')!).some((each) => each.path.startsWith('hero.callings'))).toBe(false)
		const without = rules({ ranger: 3 }, [])
		expect(editableFields(without, 'units', heroOf(without)).filter((each) => each.path.startsWith('hero.callings.')).map((each) => each.path)).toEqual([
			'hero.callings.ranger'
		])
	})

	it('are a set to choose from: what is chosen is laid as the heroes pack’s, in place of what was before, the pack carrying them', () => {
		const set = defaultCallingSet()
		expect(set.kind).toBe('callings')
		expect(set.defs.map((calling) => calling.id)).toEqual(IDS)
		const game = rules({ stalker: 3 }, [heroesPack({ maxHeroes: 5 })])
		const laid = set.lay(set.lay(game, [{ id: 'siege', name: 'Siege' }]), set.defs.slice(0, 2))
		const pack = laid.packs!.filter((each) => each.id === 'core.heroes')
		expect(pack).toHaveLength(1)
		expect((pack[0] as HeroesPack).options.maxHeroes).toBe(5)
		expect((pack[0] as HeroesPack).callings.map((calling) => calling.id)).toEqual(['vanguard', 'keeper'])
		expect(callingsOf(createRegistry(laid)).map((calling) => calling.id)).toEqual(['vanguard', 'keeper'])
		// a game with no heroes pack is given one
		expect(set.lay(rules(undefined, []), set.defs).packs!.map((each) => each.id)).toEqual(['core.heroes'])
		const spells = defaultHeroSpellSet()
		expect([spells.id, spells.kind]).toEqual(['heroSpells', 'abilities'])
		expect(spells.uses.buffs.map((buff) => buff.id)).toContain('brand')
	})
})
