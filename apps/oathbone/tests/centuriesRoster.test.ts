/** The heroes of The Red Centuries together: twenty-five of them, and no id that two of them mean different things by */
import { expect, it } from 'vitest'
import { HEROES, PLACES } from '../src/centuries/heroes/index'
import { rules } from '../src/centuries/rules'

it('has twenty-five heroes, five for each place', () => {
	expect(HEROES).toHaveLength(25)
	for (const [place, parts] of Object.entries(PLACES)) expect(parts, place).toHaveLength(5)
})

it('gives no id to two things of one kind: the later would take the place of the earlier without a word', () => {
	const twice = (ids: readonly string[]) => ids.filter((id, i) => ids.indexOf(id) !== i)
	expect(twice(HEROES.flatMap(({ unit, units = [] }) => [unit, ...units].map(({ id }) => id)))).toEqual([])
	expect(twice(HEROES.flatMap(({ abilities }) => abilities.map(({ id }) => id)))).toEqual([])
	// (two may share one buff, the very same)
	const buffs = [...new Set(HEROES.flatMap((part) => part.buffs))]
	expect(twice(buffs.map(({ id }) => id))).toEqual([])
	expect(twice([...new Set(HEROES.flatMap(({ components = [] }) => components))].map(({ id }) => id))).toEqual([])
	for (const key of ['hooks', 'listeners'] as const)
		expect(twice(HEROES.flatMap((part) => (part[key] ?? []).map(({ id }) => id as string)))).toEqual([])
	expect(twice(HEROES.flatMap(({ systems = [] }) => systems.map(({ name }) => name)))).toEqual([])
	const mode = rules.toRules()
	expect(twice((mode.buffs ?? []).map(({ id }) => id))).toEqual([])
})
