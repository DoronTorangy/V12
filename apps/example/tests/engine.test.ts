/**
 * The engine's messages in melee's words: the rest of what the engine does with units is tested on the fixture game, in
 * the engine's package (`packages/engine/tests/behaviour.test.ts`)
 */
import { messageSent } from '@v12-engine/engine'
import { productionOf } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { meleeView } from '#example/games/melee/view/index'
import { withRaceWords } from '@v12-engine/client'
import { PLAYER, run, testWorld, words } from './helpers'

describe('melee’s words', () => {
	it('tells a player out of supply to build more farms', async () => {
		const world = await testWorld()
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const messages: string[] = []
		world.events.on(messageSent, (m) => messages.push(words(world, m, meleeView.hud?.messages)))
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'footman' })
		run(world, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(0)
		expect(messages).toEqual(['Not enough food, build more farms'])
		expect(world.player(PLAYER).resources.gold).toBe(1000)
	})

	it('tells an undead player out of supply to build more bone spires, not farms', async () => {
		const world = await testWorld()
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const messages: string[] = []
		// the words as the client gives them: the Restless' own (`meleeView.races.undead`) over the game's
		const said = withRaceWords(meleeView.hud?.messages, meleeView.races)
		world.events.on(messageSent, (m) => messages.push(words(world, m, said, { race: 'undead' })))
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'footman' })
		run(world, 0.1)
		expect(messages).toEqual(['Not enough food, build more bone spires'])
	})
})
