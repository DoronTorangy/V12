/** The examples, tested with no page: each one's world made and stepped here as it is in a page (`@v12-engine/engine/testing`) */
import { createWorldFromMap } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { examples, game } from '../src/game'
import { CATEGORIES, exampleField } from '../src/examples/define'

describe('the examples', () => {
	it('fits together: every id it names is its own, every effect has a handler (check)', async () => {
		expect((await game.check()).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('has an id of its own for each example, starting with its category', () => {
		const ids = examples.map((each) => each.id)
		expect(new Set(ids).size).toBe(ids.length)
		for (const each of examples) {
			expect(CATEGORIES.some((category) => category.id === each.category)).toBe(true)
			expect(each.id.startsWith(`${each.category}-`), each.id).toBe(true)
		}
	})

	for (const example of examples)
		it(`plays ${example.id}: its world made from its map, started and run for five seconds`, async () => {
			const map = await (example.map?.() ?? exampleField())
			const world = await createWorldFromMap({ map, rules: game.toRules(), seed: 1 })
			await example.start?.(world, { map, player: map.players[0]?.id })
			run(world, 5)
			world.dispose()
		})
})
