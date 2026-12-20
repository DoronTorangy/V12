/** The fog drawn as the rules keep what was seen (master plan OH5, `fogBrightnessOf`) */
import { describe, expect, it } from 'vitest'
import { fogBrightnessOf } from '#client/client/FogRenderer'

describe('fogBrightnessOf', () => {
	it('dims explored ground by default, blacks it out where nothing is kept, and dims what was never seen with a dim mask', () => {
		const normal = fogBrightnessOf(undefined)
		expect(normal.explored).toBeGreaterThan(normal.unexplored)
		expect(fogBrightnessOf({ explored: 'nothing' }).explored).toBe(normal.unexplored)
		expect(fogBrightnessOf({ mask: 'dim' }).unexplored).toBe(normal.explored)
	})
})
