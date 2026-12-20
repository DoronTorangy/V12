/**
 * The game's data (`gameData.ts`): a value found by its path and set nested by one; the fields of a definition the
 * game lets be changed (all, some, by a function, the lists of ids filled in); a value fitted to its field or refused
 * with why; values laid over a definition without changing it, merged, and cut to the editable ones; a data file over a
 * game, with copies of definitions
 */
import {
	type AbilityDef,
	type BuffDef,
	checkRules,
	defineEffect,
	type Rules,
	type RaceDef,
	type UnitTypeDef,
	type UpgradeDef
} from '@v12-engine/engine'
import { describe, expect, it, vi } from 'vitest'
import {
	type DataField,
	editableFields,
	editableValues,
	effectFields,
	fitValue,
	mergeValues,
	nested,
	REQUIRED_FIELDS,
	valueAt,
	layData,
	layValues
} from '#engine/gameData'
import { rootLogger } from '#engine/log'

const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 100, moveSpeed: 3 },
	sight: 8,
	cost: { gold: 60 },
	abilities: ['guard']
}
const barracks: UnitTypeDef = {
	id: 'barracks',
	name: 'Barracks',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 500 },
	sight: 5
}

const field = (extra: Partial<DataField> & { path: string }): DataField => ({ name: extra.path, kind: 'number', group: '', ...extra })

describe('a value by its path', () => {
	it('is found down the fields, and none where the way is not there', () => {
		expect(valueAt(footman, 'stats.health')).toBe(100)
		expect(valueAt(footman, 'cost.gold')).toBe(60)
		expect(valueAt(footman, 'abilities.0')).toBe('guard')
		expect(valueAt(footman, 'stats.armor')).toBeUndefined()
		expect(valueAt(footman, 'sight.deeper')).toBeUndefined()
		expect(valueAt(null, 'a')).toBeUndefined()
	})

	it('is set nested as its path says', () => {
		expect(nested('stats.health', 420)).toEqual({ stats: { health: 420 } })
		expect(nested('name', 'Knight')).toEqual({ name: 'Knight' })
		expect(nested('hero.learns', ['a', 'b'])).toEqual({ hero: { learns: ['a', 'b'] } })
	})
})

describe('the fields a game lets be changed', () => {
	it('are none for a game that says nothing, and every number, word and yes or no for `all`, but what the definition is known by', () => {
		expect(editableFields(undefined, 'units', footman)).toEqual([])
		expect(editableFields({}, 'units', footman)).toEqual([])
		const paths = editableFields({ editable: 'all' }, 'units', footman).map((each) => each.path)
		expect(paths).toEqual(expect.arrayContaining(['name', 'radius', 'stats.health', 'stats.moveSpeed', 'sight', 'cost.gold']))
		expect(paths).not.toContain('id')
		expect(paths).not.toContain('kind')
	})

	it('make lists of ids of what a definition lists, and fill in those a building always has, saying what they are ids of', () => {
		const fields = editableFields({ editable: 'all' }, 'units', barracks)
		expect(fields.find((each) => each.path === 'trains')).toMatchObject({ kind: 'list', of: 'units', group: 'lists' })
		expect(fields.find((each) => each.path === 'researches')).toMatchObject({ kind: 'list', of: 'upgrades' })
		expect(editableFields({ editable: 'all' }, 'units', footman).find((each) => each.path === 'abilities')).toMatchObject({
			kind: 'list',
			of: 'abilities'
		})
	})

	it('make a hero’s forms fields under a heading each: what it learns there and keeps as lists, whose level as ids; an ultimate offered (LB6)', () => {
		const druid: UnitTypeDef = {
			...footman,
			id: 'druid',
			hero: {
				growth: {},
				learns: ['bolt', 'shift'],
				forms: { bear: { learns: ['maul', 'rend'], levels: { maul: 'bolt', rend: 1 } }, crow: {} }
			}
		}
		const fields = editableFields({ editable: 'all' }, 'units', druid)
		const field = (path: string) => fields.find((each) => each.path === path)
		expect(field('hero.forms.bear.learns')).toMatchObject({ kind: 'list', of: 'abilities', group: 'form bear', name: 'learns' })
		expect(field('hero.forms.bear.levels.maul')).toMatchObject({ kind: 'id', of: 'abilities', group: 'form bear', name: 'levels maul' })
		expect(field('hero.forms.bear.levels.rend')).toMatchObject({ kind: 'number' })
		// offered though a form says nothing of them yet
		expect(field('hero.forms.bear.keeps')).toMatchObject({ kind: 'list', of: 'abilities' })
		expect(field('hero.forms.crow.learns')).toMatchObject({ kind: 'list', of: 'abilities', group: 'form crow' })
		expect(field('hero.forms.crow.keeps')).toMatchObject({ kind: 'list', of: 'abilities' })
		// and what it does with cooldowns, a choice of its three words, offered for each form (LB10)
		expect(field('hero.forms.bear.cooldowns')).toMatchObject({ kind: 'choice', options: ['keep', 'reset', 'shared'], group: 'form bear', name: 'cooldowns' })
		expect(field('hero.forms.crow.cooldowns')).toMatchObject({ kind: 'choice', group: 'form crow' })
		const said = editableFields({ editable: 'all' }, 'units', { ...druid, hero: { ...druid.hero!, forms: { bear: { cooldowns: 'keep' } } } })
		expect(said.find((each) => each.path === 'hero.forms.bear.cooldowns')).toMatchObject({ kind: 'choice', options: ['keep', 'reset', 'shared'] })
		expect(fitValue(field('hero.forms.bear.cooldowns')!, 'reset')).toEqual({ value: 'reset' })
		expect(fitValue(field('hero.forms.bear.cooldowns')!, 'freeze')).toHaveProperty('error')
		// none for one with no forms
		expect(editableFields({ editable: 'all' }, 'units', footman).some((each) => each.path.startsWith('hero.forms'))).toBe(false)
		const ultimate = editableFields({ editable: 'all' }, 'abilities', { id: 'x', name: 'X', target: 'none', effects: [] }).find(
			(each) => each.path === 'ultimate'
		)
		expect(ultimate).toMatchObject({ kind: 'boolean' })
	})

	it('offer the abilities that alone may target a unit as a list of abilities (LB7)', () => {
		const fields = editableFields({ editable: 'all' }, 'units', { ...footman, targetableBy: ['possess'] })
		expect(fields.find((each) => each.path === 'targetableBy')).toMatchObject({ kind: 'list', of: 'abilities' })
		expect(editableFields({ editable: 'all' }, 'units', footman).find((each) => each.path === 'targetableBy')).toMatchObject({ kind: 'list' })
	})

	it('make what a building upgrades into a list that may be one id: shown as a list, a list of one kept as the id (GP6)', () => {
		const hall = { ...barracks, id: 'hall', upgradesTo: 'keep' }
		const one = editableFields({ editable: 'all' }, 'units', hall).find((each) => each.path === 'upgradesTo')!
		expect(one).toMatchObject({ kind: 'list', of: 'units', one: true, group: 'lists' })
		const several = { ...hall, upgradesTo: ['keep', 'tower'] }
		expect(editableFields({ editable: 'all' }, 'units', several).find((each) => each.path === 'upgradesTo')).toMatchObject({
			kind: 'list',
			one: true
		})
		expect(fitValue(one, ['keep', 'tower'])).toEqual({ value: ['keep', 'tower'] })
		expect(fitValue(one, ['keep'])).toEqual({ value: 'keep' })
		expect(fitValue(one, 'keep')).toEqual({ value: 'keep' })
		expect(fitValue(one, [])).toEqual({ value: [] })
	})

	it('are those named, by their paths or said in full, each with what it holds and its heading', () => {
		const game = { editable: { units: ['stats.health', { path: 'name', hint: 'What it is called' }, { path: 'stance', options: ['a', 'b'] }] } }
		const fields = editableFields(game, 'units', footman)
		expect(fields[0]).toMatchObject({ path: 'stats.health', name: 'health', kind: 'number', group: 'stats' })
		expect(fields[1]).toMatchObject({ path: 'name', kind: 'text', hint: 'What it is called', group: '' })
		expect(fields[2]).toMatchObject({ kind: 'choice', options: ['a', 'b'] })
		// a kind it says nothing of has none
		expect(editableFields(game, 'abilities', { id: 'x', name: 'X', target: 'none', effects: [] })).toEqual([])
	})

	it('make an id field of what is one id of a kind (a race’s start as data), and offer a copy what it keeps of the original (campaign plan RC1)', () => {
		const race: RaceDef = {
			id: 'orc',
			name: 'Orc',
			startingBase: { hall: 'hall', workers: { type: 'peon', count: 5 }, units: [{ type: 'grunt', count: 1 }] }
		}
		const fields = editableFields({ editable: 'all' }, 'races', race)
		const field = (path: string) => fields.find((each) => each.path === path)
		expect(field('startingBase.hall')).toMatchObject({ kind: 'id', of: 'units', group: 'startingBase', name: 'hall' })
		expect(field('startingBase.workers.type')).toMatchObject({ kind: 'id', of: 'units' })
		expect(field('startingBase.workers.count')).toMatchObject({ kind: 'number' })
		expect(field('startingBase.units.0.type')).toMatchObject({ kind: 'id', of: 'units', name: 'type', group: 'startingBase units 1' })
		expect(fields.map((each) => each.path)).not.toContain('inherits.hooks')
		// a copy, though it says nothing of it yet
		const copied = editableFields({ editable: 'all' }, 'races', { ...race, id: 'troll', basedOn: 'orc' })
		expect(copied.find((each) => each.path === 'inherits.hooks')).toMatchObject({ kind: 'boolean', group: 'inherits' })
		expect(copied.find((each) => each.path === 'inherits.onStart')).toMatchObject({ kind: 'boolean' })
		// a start in code is not a field
		expect(
			editableFields({ editable: 'all' }, 'races', { id: 'elf', name: 'Elf', startingBase: { spawn() {} } }).some((each) => each.path.startsWith('startingBase'))
		).toBe(false)
	})

	it('are worked out for each definition by a function, none for the ones it says null for', () => {
		const game: Pick<Rules, 'editable'> = { editable: { units: (def) => (def.kind === 'building' ? null : ['stats.health']) } }
		expect(editableFields(game, 'units', barracks)).toEqual([])
		expect(editableFields(game, 'units', footman).map((each) => each.path)).toEqual(['stats.health'])
	})
})

describe('a value fitted to its field', () => {
	it('is a number clamped to its least and most, and rounded for an integer', () => {
		expect(fitValue(field({ path: 'a', min: 1, max: 10 }), 50)).toEqual({ value: 10 })
		expect(fitValue(field({ path: 'a', min: 1, max: 10 }), -3)).toEqual({ value: 1 })
		expect(fitValue(field({ path: 'a', kind: 'integer' }), 2.6)).toEqual({ value: 3 })
		expect(fitValue(field({ path: 'a' }), 'five')).toEqual({ error: 'a is a number' })
		expect(fitValue(field({ path: 'a' }), Infinity)).toEqual({ error: 'a is a number' })
	})

	it('is an id as words, of what the field says', () => {
		expect(fitValue(field({ path: 'startingBase.hall', kind: 'id', of: 'units' }), 'hall')).toEqual({ value: 'hall' })
		expect(fitValue(field({ path: 'startingBase.hall', kind: 'id', of: 'units' }), 3)).toEqual({ error: 'startingBase.hall is an id of the units' })
	})

	it('is words, yes or no, one of the choices, or a list of words of a length it takes', () => {
		expect(fitValue(field({ path: 't', kind: 'text' }), 'hi')).toEqual({ value: 'hi' })
		expect(fitValue(field({ path: 't', kind: 'text' }), 5)).toEqual({ error: 't is words' })
		expect(fitValue(field({ path: 'b', kind: 'boolean' }), false)).toEqual({ value: false })
		expect(fitValue(field({ path: 'b', kind: 'boolean' }), 'yes')).toEqual({ error: 'b is yes or no' })
		expect(fitValue(field({ path: 'c', kind: 'choice', options: ['a', 'b'] }), 'b')).toEqual({ value: 'b' })
		expect(fitValue(field({ path: 'c', kind: 'choice', options: ['a', 'b'] }), 'z')).toEqual({ error: 'c is one of a, b' })
		expect(fitValue(field({ path: 'l', kind: 'list' }), ['x', 'y'])).toEqual({ value: ['x', 'y'] })
		expect(fitValue(field({ path: 'l', kind: 'list' }), ['x', 1])).toEqual({ error: 'l is a list of words' })
		expect(
			fitValue(
				field({ path: 'l', kind: 'list' }),
				Array.from({ length: 65 }, () => 'w')
			)
		).toEqual({ error: 'l is a list of words' })
	})
})

describe('values over a definition', () => {
	it('are laid on a copy, the parts they go into copied too, the original left as it is', () => {
		const changed = layValues(footman, { stats: { health: 140 }, name: 'Knight' })
		expect(changed.stats.health).toBe(140)
		expect(changed.stats.moveSpeed).toBe(3)
		expect(changed.name).toBe('Knight')
		expect(footman.stats.health).toBe(100)
		expect(footman.name).toBe('Footman')
		// what is not said is shared, not copied
		expect(changed.cost).toBe(footman.cost)
	})

	it('go by place into a list, written as a list or as places, and make a list where there is none', () => {
		const archer: UnitTypeDef = { ...footman, id: 'archer', attacks: [{ acquisitionRange: 8, damagePoint: 0.4 }] }
		const fields = editableFields({ editable: 'all' }, 'units', archer)
		// a file writes the list as a list; what is taken of it is by place
		expect(editableValues(fields, { attacks: [{ damagePoint: 0.5 }] })).toEqual({ attacks: { '0': { damagePoint: 0.5 } } })
		expect(layValues(archer, { attacks: { '0': { damagePoint: 0.5 } } }).attacks).toEqual([{ acquisitionRange: 8, damagePoint: 0.5 }])
		const made = layValues(footman, { attacks: { '0': { damagePoint: 0.5 } } }).attacks
		expect(Array.isArray(made)).toBe(true)
		expect(made).toEqual([{ damagePoint: 0.5 }])
	})

	it('are merged, the later over the earlier at any depth', () => {
		expect(mergeValues({ stats: { health: 1, armor: 2 }, a: 1 }, { stats: { health: 5 }, b: 2 })).toEqual({
			stats: { health: 5, armor: 2 },
			a: 1,
			b: 2
		})
	})

	it('are cut to the editable ones, each as its field takes it, and the rest said', () => {
		const fields = [field({ path: 'stats.health', min: 1, max: 500 }), field({ path: 'name', kind: 'text' })]
		const said: string[] = []
		const values = editableValues(fields, { stats: { health: 9999, armor: 3 }, name: 5 }, (why) => said.push(why))
		expect(values).toEqual({ stats: { health: 500 } })
		expect(said.sort()).toEqual(['name is words', 'stats.armor cannot be changed from the data'])
	})
})

describe('a data file over a game', () => {
	const game: Rules = { id: 'data', name: 'Data', units: [footman, barracks], editable: { units: ['stats.health', 'name'] } }

	it('changes the definitions it names, as the game lets, and leaves the game given as it was', () => {
		const made = layData(game, { units: { footman: { stats: { health: 150 } } } })
		expect(made.units?.find((def) => def.id === 'footman')?.stats.health).toBe(150)
		expect(made.units?.find((def) => def.id === 'barracks')).toBe(barracks)
		expect(game.units?.[0]).toBe(footman)
	})

	it('makes a copy of a definition by another name, knowing what it is a copy of, and copies of copies', () => {
		const made = layData(game, {
			units: { champion: { copyOf: 'footman', name: 'Champion', stats: { health: 300 } }, captain: { copyOf: 'champion', name: 'Captain' } }
		})
		const champion = made.units?.find((def) => def.id === 'champion')
		expect(champion).toMatchObject({ id: 'champion', name: 'Champion', basedOn: 'footman' })
		expect(champion?.stats.health).toBe(300)
		const captain = made.units?.find((def) => def.id === 'captain')
		expect(captain).toMatchObject({ name: 'Captain', basedOn: 'champion' })
		expect(captain?.stats.health).toBe(300)
	})

	it('says what it leaves out in the log, and takes a file that is no data as none', () => {
		const warn = vi.spyOn(rootLogger, 'warn').mockImplementation(() => undefined as never)
		const made = layData(game, { units: { footman: { sight: 99 } }, upgrades: { x: {} } })
		expect(made.units?.find((def) => def.id === 'footman')?.sight).toBe(8)
		expect(warn).toHaveBeenCalled()
		warn.mockRestore()
		expect(layData(game, 'nonsense')).toBe(game)
	})
})

describe('lists of things changed whole: effects, an upgrade’s changes, a start’s units (campaign plan RC2)', () => {
	const bolt: AbilityDef = {
		id: 'bolt',
		name: 'Bolt',
		target: 'unit',
		effects: [
			{ type: 'damage', amount: 40, damageType: 'physical' },
			{ type: 'missile', speed: 12, effects: [{ type: 'buff', buff: 'stun' }] }
		]
	}
	const all: Rules = { id: 'rows', name: 'Rows', units: [footman], abilities: [bolt], editable: 'all' }
	const fieldsOf = (def: AbilityDef = bolt) => editableFields(all, 'abilities', def)
	const at = (fields: DataField[], path: string) => fields.find((each) => each.path === path)

	it('are a field of things, each with its type and the fields its type reads under a heading of its own, the lists inside it too', () => {
		const fields = fieldsOf()
		expect(at(fields, 'effects')).toMatchObject({ kind: 'rows', group: 'effects' })
		expect(at(fields, 'effects')?.types).toEqual(expect.arrayContaining(['damage', 'heal', 'missile', 'buff']))
		expect(at(fields, 'effects.0.type')).toMatchObject({ kind: 'text', group: 'effects 1' })
		expect(at(fields, 'effects.0.amount')).toMatchObject({ kind: 'number', name: 'amount', group: 'effects 1' })
		expect(at(fields, 'effects.0.damageType')).toMatchObject({ kind: 'choice', options: ['physical', 'magic', 'true'] })
		// what its type reads though it has nothing there, and what every effect may have
		expect(at(fields, 'effects.0.how')).toMatchObject({ kind: 'text' })
		expect(at(fields, 'effects.0.radius')).toMatchObject({ kind: 'number' })
		expect(at(fields, 'effects.0.ifBuff')).toMatchObject({ kind: 'id', of: 'buffs' })
		// a missile's own effects, a list of their own
		expect(at(fields, 'effects.1.speed')).toMatchObject({ kind: 'number', group: 'effects 2' })
		expect(at(fields, 'effects.1.effects')).toMatchObject({ kind: 'rows', group: 'effects 2 effects' })
		expect(at(fields, 'effects.1.effects.0.buff')).toMatchObject({ kind: 'id', of: 'buffs', group: 'effects 2 effects 1' })
		expect(at(fields, 'effects.1.onEnd')).toMatchObject({ kind: 'rows' })
		// a damage has no speed
		expect(at(fields, 'effects.0.speed')).toBeUndefined()
	})

	it('take what a game’s own type of effect says it reads', () => {
		const pull = defineEffect({ type: 'blink', run: () => {}, fields: ['distance', { path: 'pull', kind: 'number', min: 0 }] })
		const game: Rules = { ...all, effects: [pull] }
		expect(effectFields(game, 'blink').map((each) => each.path)).toEqual(expect.arrayContaining(['distance', 'pull', 'radius']))
		const fields = editableFields(game, 'abilities', { ...bolt, effects: [{ type: 'blink' }] })
		expect(at(fields, 'effects.0.pull')).toMatchObject({ kind: 'number', min: 0 })
	})

	it('are taken whole from a file written as a list, by place written as places; a list taken whole is a list of things', () => {
		const made = (effects: unknown) => layData(all, { abilities: { bolt: { effects } } }).abilities!.find((def) => def.id === 'bolt')!.effects
		expect(made({ 0: { amount: 50 } })).toEqual([{ ...bolt.effects![0], amount: 50 }, bolt.effects![1]])
		expect(made([{ type: 'heal', amount: 5 }])).toEqual([{ type: 'heal', amount: 5 }])
		expect(fitValue(at(fieldsOf(), 'effects')!, [{ amount: 5 }])).toEqual({ error: 'effects is a list of things, each of a type' })
		expect(fitValue(at(fieldsOf(), 'effects')!, 'heal')).toHaveProperty('error')
		// places over a list merge into it; a list over places is the list
		expect(mergeValues({ effects: [{ type: 'heal', amount: 5 }] }, { effects: { 0: { amount: 9 } } })).toEqual({
			effects: [{ type: 'heal', amount: 9 }]
		})
		expect(mergeValues({ effects: { 0: { amount: 9 } } }, { effects: [{ type: 'heal' }] })).toEqual({ effects: [{ type: 'heal' }] })
	})

	it('keep an effect of a type the game has not, for the rules’ check to say, and still leave out a path that is no field', () => {
		const warn = vi.spyOn(rootLogger, 'warn').mockImplementation(() => undefined as never)
		const game = layData(all, { abilities: { bolt: { effects: [{ type: 'fireworks', amount: 5 }], cooldownn: 3 } } })
		expect(game.abilities![0].effects).toEqual([{ type: 'fireworks', amount: 5 }])
		expect(warn.mock.calls.map((call) => String(call[1]))).toEqual([expect.stringContaining('cooldownn cannot be changed')])
		warn.mockRestore()
		expect(checkRules(game).find((problem) => problem.where === 'abilities.bolt.effects[0].type')).toMatchObject({ level: 'error', id: 'fireworks' })
	})

	it('are a buff’s effects, an upgrade’s changes with its requirements by level, and the units of a start as data', () => {
		const stun: BuffDef = { id: 'stun', name: 'Stun', duration: 2, onTick: { every: 1, effects: [{ type: 'damage', amount: 3 }] } }
		const buffs = editableFields(all, 'buffs', stun)
		expect(at(buffs, 'onApply')).toMatchObject({ kind: 'rows' })
		expect(at(buffs, 'onTick.effects.0.amount')).toMatchObject({ kind: 'number', group: 'onTick effects 1' })
		// code is no list of things
		expect(at(editableFields(all, 'buffs', { ...stun, onApply: () => {} }), 'onApply')).toBeUndefined()

		const armor: UpgradeDef = {
			id: 'armor',
			name: 'Armor',
			cost: { gold: 100 },
			researchTime: 30,
			maxLevel: 2,
			requires: [['barracks']],
			effects: [{ stats: { armor: 1 }, units: ['footman'] }]
		}
		const upgrades = editableFields(all, 'upgrades', armor)
		expect(at(upgrades, 'effects')).toMatchObject({ kind: 'rows' })
		expect(at(upgrades, 'effects')?.types).toBeUndefined()
		expect(at(upgrades, 'effects.0.stats.armor')).toMatchObject({ kind: 'number', group: 'effects 1' })
		expect(at(upgrades, 'effects.0.units')).toMatchObject({ kind: 'list', of: 'units' })
		expect(at(upgrades, 'effects.0.stats.health')).toMatchObject({ kind: 'number' })
		expect(at(upgrades, 'requires.0')).toMatchObject({ kind: 'list', of: 'units', group: 'requires', name: 'level 1' })
		expect(at(upgrades, 'requires.1')).toMatchObject({ kind: 'list' })
		expect(layValues(armor, { requires: { 1: ['blacksmith'] } }).requires).toEqual([['barracks'], ['blacksmith']])
		// an upgrade whose units are a function of the type is not changed whole
		expect(at(editableFields(all, 'upgrades', { ...armor, effects: [{ units: () => true }] }), 'effects')).toBeUndefined()

		const race: RaceDef = { id: 'orc', name: 'Orc', startingBase: { hall: 'hall', workers: { type: 'peon', count: 5 } } }
		const races = editableFields(all, 'races', race)
		expect(at(races, 'startingBase.units')).toMatchObject({ kind: 'rows', group: 'startingBase units' })
		const withUnits = editableFields(all, 'races', layValues(race, { startingBase: { units: [{ type: 'grunt', count: 2 }] } }))
		expect(at(withUnits, 'startingBase.units.0.count')).toMatchObject({ kind: 'integer', min: 1 })
	})
})

describe('definitions made of nothing and taken out (campaign plan RC3)', () => {
	const game: Rules = {
		id: 'made',
		name: 'Made',
		units: [footman, { ...barracks, trains: ['footman'] }],
		abilities: [{ id: 'guard', name: 'Guard', target: 'none', effects: [] }],
		editable: 'all'
	}
	const unit = (made: Rules, id: string) => made.units?.find((def) => def.id === id)

	it('make one of a kind from what it must have, its name its id until it says, its kind a unit’s unless it says', () => {
		expect(Object.keys(REQUIRED_FIELDS)).toEqual(['units', 'abilities', 'buffs', 'items', 'upgrades', 'races'])
		const made = layData(game, {
			units: { peon: { new: true, name: 'Peon', stats: { health: 220 } }, wall: { new: true, kind: 'building' } },
			abilities: { roar: { new: true } }
		})
		expect(unit(made, 'peon')).toEqual({ id: 'peon', name: 'Peon', kind: 'unit', radius: 0.5, stats: { health: 220 }, sight: 8 })
		expect(unit(made, 'wall')).toMatchObject({ name: 'wall', kind: 'building' })
		expect(made.abilities?.find((def) => def.id === 'roar')).toEqual({ id: 'roar', name: 'roar', target: 'none', effects: [] })
		// REQUIRED_FIELDS is not changed by what is made of it
		expect(REQUIRED_FIELDS.units.stats).toEqual({ health: 100 })
	})

	it('take out what the file says, what still names it a problem of the rules', () => {
		const warn = vi.spyOn(rootLogger, 'warn').mockImplementation(() => undefined as never)
		const made = layData(game, { removed: { units: ['footman', 'knight'] } })
		expect(unit(made, 'footman')).toBeUndefined()
		expect(warn.mock.calls.map((call) => String(call[1]))).toEqual([expect.stringContaining('no units "knight"')])
		warn.mockRestore()
		const problem = checkRules(made).find((each) => each.id === 'footman')
		expect(problem).toMatchObject({ level: 'error', where: 'units.barracks.trains[0]', at: { kind: 'units', id: 'barracks', path: 'trains.0' } })
	})

	it('are located by kind, id and path, an id with dots in it too', () => {
		const dotted: Rules = {
			...game,
			abilities: [{ id: 'holy.light', name: 'Holy Light', target: 'unit', effects: [{ type: 'buff', buff: 'nothing' }] }]
		}
		expect(checkRules(dotted).find((each) => each.id === 'nothing')?.at).toEqual({ kind: 'abilities', id: 'holy.light', path: 'effects.0.buff' })
		const race: RaceDef = { id: 'orc', name: 'Orc', startingBase: { hall: 'hal', workers: { type: 'footman', count: 1 } } }
		expect(checkRules({ ...game, races: [race] }).find((each) => each.id === 'hal')?.at).toEqual({ kind: 'races', id: 'orc', path: 'startingBase.hall' })
	})
})
