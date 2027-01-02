import { describe, expect, test } from 'vitest'
import { fxOf } from '../src/centuries/look/fx/index'
import { rules } from '../src/centuries/rules'

const { abilities = [], buffs = [] } = rules.toRules()
const fx = fxOf(abilities, buffs)
/** What names an effect, in the options of a look */
const NAMES = [
	'winds',
	'stirs',
	'omen',
	'hands',
	'cast',
	'strike',
	'flies',
	'line',
	'tie',
	'leaps',
	'hits',
	'rushes',
	'lands',
	'zone',
	'turns',
	'over',
	'waits',
	'worn',
	'gone',
	'bond'
]

describe('the effects of The Red Centuries', () => {
	test('every ability that is cast has a look', () => {
		expect(abilities.length).toBeGreaterThan(100)
		const bare = abilities.filter(({ id, target }) => target !== 'passive' && !fx.abilities.looks[id]).map(({ id }) => id)
		expect(bare).toEqual([])
	})
	test('no ability goes by the name of a state: they would share one look', () => {
		const states = new Set(buffs.map(({ id }) => id))
		// (the Nightglass: its look says both, how it is used and how it is worn)
		expect(abilities.filter(({ id }) => id !== 'rc.unseen' && states.has(id)).map(({ id }) => id)).toEqual([])
	})
	test('every effect that a look names is there', () => {
		const lost = Object.entries(fx.abilities.looks).flatMap(([id, look]) => {
			const options = (look?.options ?? {}) as Record<string, unknown>
			return NAMES.flatMap((key) => {
				const name = options[key]
				return typeof name === 'string' && !(name in fx.defs) ? [`${id}: ${key} ${name}`] : []
			})
		})
		expect(lost).toEqual([])
	})
})
