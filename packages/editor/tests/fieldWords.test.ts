import { describe, expect, it } from 'vitest'
import { fieldWords } from '../src/editor/data'

describe('fieldWords', () => {
	it('says the code names in words', () => {
		expect(fieldWords('buildTime')).toBe('Build time')
		expect(fieldWords('attackDamage')).toBe('Attack damage')
		expect(fieldWords('acquisitionRange')).toBe('Acquisition range')
		expect(fieldWords('health')).toBe('Health')
		expect(fieldWords('maxHP')).toBe('Max HP')
		expect(fieldWords('damage_point')).toBe('Damage point')
	})
	it('leaves a name the game said in its own words', () => {
		expect(fieldWords('Gold per trip')).toBe('Gold per trip')
		expect(fieldWords('level 2')).toBe('Level 2')
	})
})
