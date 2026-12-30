/** Where the player looks once a film is over (`src/look/afterFilms.ts`) */
import { describe, expect, it } from 'vitest'
import { besideThem } from '../src/look/afterFilms'

const crowd = (x: number, z: number, many: number) => Array.from({ length: many }, (_, i) => ({ x: x + i, z }))

describe('after a film', () => {
	it('leaves the view where it is while somebody of the player is near', () => {
		expect(besideThem({ x: 10, z: 10 }, [...crowd(18, 10, 1), ...crowd(100, 100, 9)])).toBeUndefined()
	})

	it('goes to where the most of them are, from a place with nobody', () => {
		const there = besideThem({ x: 120, z: 8 }, [...crowd(10, 40, 2), ...crowd(60, 100, 6)])
		expect(there?.z).toBe(100)
	})

	it('stays where there is nobody at all', () => {
		expect(besideThem({ x: 0, z: 0 }, [])).toBeUndefined()
	})
})
