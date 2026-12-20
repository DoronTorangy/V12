/**
 * A scenario saved from a running world has only what is the game's: a component of the app's (`portable: false`, like
 * where the screen is played from) is kept in the world but left out of the scenario, which a test with only the game
 * loads
 */
import { describe, expect, it } from 'vitest'
import { createWorld, decodeSave, defineComponent, type Rules, scenarioOfWorld, Terrain } from '@v12-engine/engine'

describe('scenarioOfWorld', () => {
	it('leaves out what is the app’s, keeps what is the game’s', async () => {
		const appOwn = defineComponent<{ player?: number }>({ id: 'test.appSeat', default: () => ({}), portable: false })
		const gameOwn = defineComponent<{ count?: number }>({ id: 'test.gameCount', default: () => ({}) })
		const world = await createWorld({
			terrain: new Terrain(48, 48, new Float32Array(49 * 49)),
			rules: { id: 'scenario-test', name: 'Scenario test', units: [], abilities: [], components: [gameOwn] } as unknown as Rules,
			components: [appOwn],
			players: [
				{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] },
				{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1] }
			]
		})
		world.setState(appOwn, { player: 2 })
		world.setState(gameOwn, { count: 3 })
		const scenario = scenarioOfWorld(world, 'kept')
		if (scenario.kind !== 'save') throw new Error('a save')
		const save = decodeSave(scenario.save)
		expect(save.state['test.appSeat']).toBeUndefined()
		expect(save.state['test.gameCount']).toEqual({ count: 3 })
		// the world itself still has it
		expect(world.state(appOwn).player).toBe(2)
	})
})
