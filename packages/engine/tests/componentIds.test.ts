/**
 * Ids of components and events (L9, E15): the engine's under `core.`, a game's its own. A game that called a component
 * of its own `camps` once took the place of the engine's; now each world finds what its game lists, by id, in its
 * registry, so two games of one process may each have one of an id
 */
import { describe, expect, it } from 'vitest'
import { camps, createWorld, defineComponent, defineEvent } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, TEST_PLAYERS } from '@v12-engine/engine/testing'

describe('ids of components and events', () => {
	it('the engine keeps its own under core.', () => {
		expect(camps.id).toBe('core.camps')
		// a game's own camps are its own
		expect(() => defineComponent({ id: 'camps', default: () => [] })).not.toThrow()
	})

	it('may be defined again the same way, as a module loaded again is', () => {
		const first = defineComponent<number>({ id: 'test.again', default: () => 0, replicate: 'owner' })
		const again = defineComponent<number>({ id: 'test.again', default: () => 0, replicate: 'owner' })
		expect(again.id).toBe(first.id)
		defineEvent({ id: 'test.again', replicate: 'everyone' })
		expect(() => defineEvent({ id: 'test.again', replicate: 'everyone' })).not.toThrow()
	})

	it('may be two things in two games of one process: each world finds the one its game lists', async () => {
		const ours = defineComponent<number>({ id: 'test.clash', replicate: 'owner' })
		const theirs = defineComponent<number>({ id: 'test.clash', replicate: 'everyone' })
		const of = async (component: typeof ours) =>
			createWorld({
				terrain: flatTerrain(),
				rules: { ...fixtureGame(), components: [component] },
				players: TEST_PLAYERS.map((player) => ({ ...player }))
			})
		const [one, two] = await Promise.all([of(ours), of(theirs)])
		expect(one.registry.component('test.clash')).toBe(ours)
		expect(two.registry.component('test.clash')).toBe(theirs)
		one.dispose()
		two.dispose()
	})
})
