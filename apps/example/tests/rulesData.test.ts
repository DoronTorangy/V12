/**
 * Rules as data (campaign plan RC7): the supply, the heroes, the resources and the upkeep a data.json says are laid over
 * the rules by `layData`, and what the rules cannot say is refused
 */
import { layData } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { melee } from '#example/games/melee/index'

describe('rules as data', () => {
	it('take the supply, the heroes, the resources and the upkeep too, and refuse what they cannot say', () => {
		const made = layData(melee, { rules: { supply: { max: 150 }, heroes: { maxHeroes: 4 }, upkeep: [{ above: 0, name: 'None', income: 1 }] } })
		expect(made.settings?.supply?.max).toBe(150)
		expect(made.settings?.heroes?.maxHeroes).toBe(4)
		expect(made.upkeep).toEqual([{ above: 0, name: 'None', income: 1 }])
		// rules of the wrong shape are said and left out
		const wrong = layData(melee, { settings: { supply: { max: 'lots' } } } as never)
		expect(wrong.settings?.supply?.max).toBe(melee.settings?.supply?.max)
	})
})
