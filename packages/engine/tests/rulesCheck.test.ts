/**
 * A game's rules checked against themselves (master plan OH7, `checkRules`): every id named exists, effects have a
 * handler, requirements do not wait on each other; what nothing makes and abilities nothing has are warned of
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type BuffDef,
	checkRules,
	defineEffect,
	type EffectDef,
	type Rules,
	type ItemDef,
	type UnitTypeDef,
	type UpgradeDef
} from '@v12-engine/engine'

const unit = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 100, moveSpeed: 3 },
	sight: 8,
	...more
})
const building = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef =>
	unit(id, { kind: 'building', footprint: { w: 2, h: 2 }, stats: { health: 500 }, ...more } as Partial<UnitTypeDef>)
const ability = (id: string, more: Partial<AbilityDef> = {}): AbilityDef => ({ id, name: id, target: 'none', effects: [], ...more }) as AbilityDef
const buff = (): BuffDef => ({ id: 'blessed', name: 'Blessed' }) as BuffDef
const item = (): ItemDef => ({ id: 'potion', name: 'Potion', cost: { gold: 50 }, ability: 'drink' }) as ItemDef
const upgrade = (id: string, more: Partial<UpgradeDef> = {}): UpgradeDef => ({
	id,
	name: id,
	cost: { gold: 100 },
	researchTime: 10,
	effects: [],
	...more
})

/** Rules that fit together: a hall trains a worker, which builds a barracks that trains footmen, with an ability on them */
const sound = (): Rules => ({
	id: 'sound',
	name: 'Sound',
	units: [
		building('hall', { trains: ['worker'], researches: ['plating'] }),
		unit('worker', { cost: { gold: 50 }, builds: ['barracks'] }),
		building('barracks', { cost: { gold: 150 }, trains: ['footman'], sells: ['potion'] }),
		unit('footman', { cost: { gold: 100 }, requires: ['barracks'], abilities: ['defend'] })
	],
	abilities: [ability('defend', { effects: [{ type: 'buff', buff: 'blessed' }] }), ability('drink', { effects: [{ type: 'heal', amount: 50 }] })],
	buffs: [buff()],
	items: [item()],
	upgrades: [upgrade('plating', { effects: [{ units: ['footman'], stats: { armor: 2 } }] })]
})

const messages = (rules: Rules, level?: 'error' | 'warning') =>
	checkRules(rules)
		.filter((problem) => !level || problem.level === level)
		.map((problem) => problem.message)

describe('checkRules', () => {
	it('finds nothing wrong with rules that fit together', () => {
		expect(checkRules(sound())).toEqual([])
	})

	it('says each id that names nothing, where it is, and what was likely meant', () => {
		const rules = sound()
		rules.units[0].trains = ['workr']
		rules.units[3].abilities = ['defnd']
		rules.units[3].requires = ['barracs']
		rules.abilities![0].effects = [{ type: 'buff', buff: 'blesed' }]
		rules.items![0].ability = 'nothing-at-all'
		rules.upgrades![0].requires = [['castle']]
		const found = checkRules(rules)
		expect(found.every((problem) => problem.level === 'error' || problem.where.startsWith('units.') || problem.where.startsWith('abilities.'))).toBe(
			true
		)
		const errors = found.filter((problem) => problem.level === 'error')
		expect(errors.map((problem) => [problem.where, problem.id])).toEqual([
			['units.hall.trains[0]', 'workr'],
			['units.footman.requires[0]', 'barracs'],
			['units.footman.abilities[0]', 'defnd'],
			['abilities.defend.effects[0].buff', 'blesed'],
			['items.potion.ability', 'nothing-at-all'],
			['upgrades.plating.requires[0][0]', 'castle']
		])
		expect(errors[0].message).toContain('Did you mean "worker"?')
		expect(errors[4].message).not.toContain('Did you mean')
	})

	it('says each of what a building turns into that names nothing, and counts each as made (GP6)', () => {
		const rules = sound()
		rules.units[0].upgradesTo = ['keep', 'kep']
		rules.units.push(building('keep', { cost: { gold: 300 } }))
		expect(messages(rules)).toEqual(['units.hall.upgradesTo[1] names "kep", which is no unit type of the rules. Did you mean "keep"?'])
		rules.units[0].upgradesTo = 'kep'
		expect(messages(rules, 'error')).toEqual(['units.hall.upgradesTo names "kep", which is no unit type of the rules. Did you mean "keep"?'])
	})

	it('says an effect of a type nothing handles, and a hero’s abilities and meter', () => {
		const rules = sound()
		// a misspelt type, as a game's data from a file may have it
		rules.abilities![1].effects = [{ type: 'heall' as 'heal' }]
		rules.units.push(unit('paladin', { cost: { gold: 300 }, hero: { growth: {}, learns: ['holy-light'], meter: 'zeal' } }))
		rules.units[0].trains!.push('paladin')
		expect(messages(rules, 'error')).toEqual([
			'units.paladin.hero.learns[0] names "holy-light", which is no ability of the rules',
			'units.paladin.hero.meter names "zeal", which is no buff of the rules',
			'abilities.drink.effects[0] is of the type "heall", which nothing handles (Rules.effects)'
		])
	})

	it('says what a hero’s form keeps or takes a level from that names nothing or is not the hero’s own (LB6)', () => {
		const rules = sound()
		rules.abilities!.push(ability('bolt'), ability('maul'), ability('rend'))
		rules.units.push(
			unit('druid', {
				hero: {
					growth: {},
					learns: ['bolt'],
					forms: { bear: { learns: ['maul'], levels: { maul: 'blot', rend: 'bolt' }, keeps: ['rend', 'stnad'] } }
				}
			}),
			unit('bear', { hero: { growth: {}, learns: [] } })
		)
		expect(messages(rules, 'error')).toEqual([
			'units.druid.hero.forms.bear.keeps[1] names "stnad", which is no ability of the rules',
			'units.druid.hero.forms.bear.levels.maul names "blot", which is no ability of the rules. Did you mean "bolt"?'
		])
		expect(messages(rules, 'warning')).toEqual(
			expect.arrayContaining(['rend is not druid\'s own: the form keeps nothing of it', 'rend is not one the form learns (its learns)'])
		)
	})

	it('says an ability named in targetableBy that is none of the rules, and an empty list (LB7)', () => {
		const rules = sound()
		rules.units.push(unit('soul', { targetableBy: ['posses'] }), unit('husk', { targetableBy: [] }))
		rules.abilities!.push(ability('possess'))
		expect(messages(rules, 'error')).toEqual(['units.soul.targetableBy[0] names "posses", which is no ability of the rules. Did you mean "possess"?'])
		expect(messages(rules, 'warning')).toEqual(expect.arrayContaining([expect.stringContaining('an empty list: nothing may target it')]))
	})

	it('says what a hero’s form does with cooldowns that is no mode, or shares a cooldown with nothing (LB10)', () => {
		const rules = sound()
		rules.abilities!.push(ability('bolt'), ability('maul'))
		const druid = (cooldowns: string, levels?: Record<string, string | number>) =>
			unit('druid', { hero: { growth: {}, learns: ['bolt'], forms: { bear: { learns: ['maul'], ...(levels && { levels }), cooldowns: cooldowns as 'keep' } } } })
		rules.units.push(unit('bear', { hero: { growth: {}, learns: [] } }), druid('freeze'))
		expect(messages(rules, 'warning')).toEqual(expect.arrayContaining([expect.stringContaining('keep, reset or shared: freeze is none')]))
		// shared with nothing to share it with: levels that are numbers
		rules.units.pop()
		rules.units.push(druid('shared', { maul: 2 }))
		expect(messages(rules, 'warning')).toEqual(expect.arrayContaining([expect.stringContaining('shared needs an ability of the form')]))
		// all three modes, said right, are fine
		for (const mode of ['keep', 'reset', 'shared']) {
			rules.units.pop()
			rules.units.push(druid(mode, { maul: 'bolt' }))
			expect(messages(rules, 'warning').filter((each) => each.includes('cooldowns'))).toEqual([])
		}
	})

	it('counts the effects a pack brings as handled (`GamePack.effects`)', () => {
		const rules = sound()
		rules.abilities![1].effects = [{ type: 'swap' as 'heal' }]
		expect(messages(rules, 'error')).toHaveLength(1)
		rules.packs = [{ id: 'swaps', effects: [defineEffect({ type: 'swap' as 'heal', run: () => {} })] }]
		expect(messages(rules, 'error')).toEqual([])
	})

	it('says requirements that wait on each other, once', () => {
		const rules = sound()
		rules.units[2].requires = ['plating']
		rules.upgrades![0].requires = [['barracks']]
		const loops = messages(rules, 'error')
		expect(loops).toHaveLength(1)
		expect(loops[0]).toMatch(/waits on itself: (barracks → plating → barracks|plating → barracks → plating)/)
	})

	it('warns of what has a cost and nothing makes, an upgrade researched nowhere, and an ability nothing has', () => {
		const rules = sound()
		rules.units.push(unit('knight', { cost: { gold: 200 } }))
		rules.upgrades!.push(upgrade('forged-swords'))
		rules.abilities!.push(ability('storm'))
		expect(messages(rules, 'warning')).toEqual([
			'units.knight has a cost, and nothing trains, builds or hires it',
			'upgrades.forged-swords is researched nowhere (UnitTypeDef.researches)',
			'abilities.storm is on no unit, hero or item'
		])
		// a unit placed by the map, with no cost, is not one to make
		rules.units.push(unit('creep'))
		expect(messages(rules, 'warning')).toHaveLength(3)
		// a hero's innate has its ability
		rules.units.push(unit('stormlord', { hero: { growth: {}, learns: [], innate: 'storm' } }))
		expect(messages(rules, 'warning')).toHaveLength(2)
		// and so has a trap that goes off with it
		rules.units[rules.units.length - 1] = unit('snare', { trigger: { ability: 'storm', radius: 1 } })
		expect(messages(rules, 'warning')).not.toContain('abilities.storm is on no unit, hero or item')
		// one a default set put in is there to choose from (`useDefaults`)
		rules.units.pop()
		expect(messages({ ...rules, defaults: { sets: [], chosen: {}, added: { abilities: ['storm'] } } }, 'warning')).toHaveLength(2)
	})

	it('warns of a missile’s arc and bounce, and an ability’s charges, that do not do what they are there for (GP5)', () => {
		const rules = sound()
		rules.abilities![0].effects = [
			{ type: 'buff', buff: 'blessed', arc: { height: 2 } } as EffectDef,
			{ type: 'missile', speed: 10, arc: { height: 0, time: -1 }, bounce: { count: [2, 0], range: 0 } }
		]
		rules.abilities![1].charges = { count: 0, refill: [10, 0] }
		expect(messages(rules, 'warning')).toEqual([
			'abilities.defend.effects[0].arc is read of a missile alone, not of buff',
			'abilities.defend.effects[1].arc.height is not above 0: it is thrown flat',
			'abilities.defend.effects[1].arc.time is not above 0: it flies at its speed',
			'abilities.defend.effects[1].bounce.count is under 1 at a level: it does not spring on there',
			'abilities.defend.effects[1].bounce.range is not above 0: it finds nothing to spring to',
			'abilities.drink.charges.count is under 1 at a level: it holds 1 there',
			'abilities.drink.charges.refill is not above 0 at a level: a use comes back at once there'
		])
		expect(checkRules(rules).find((problem) => problem.where === 'abilities.drink.charges.refill')?.at).toEqual({
			kind: 'abilities',
			id: 'drink',
			path: 'charges.refill'
		})
	})
})
