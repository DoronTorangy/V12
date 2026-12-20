/** Allied command, tested with no page: Clan Harrow's units take the player's orders; Tarin's abilities stay his */
import { learn, setHeroLevel, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { underTheHand } from '../../src/game/systems/allied'
import { ALLY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

const players = [
	{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: 2, name: 'Redhand', team: 2, color: [1, 0, 0] as [number, number, number] },
	{ id: ALLY, name: 'Clan Harrow', team: 3, color: [0.6, 0.3, 0.2] as [number, number, number] }
]

describe('allied command', () => {
	it('lets the player order the ally’s herders and riders, the owner kept', async () => {
		world = await testWorld(rules, { players })
		const herder = world.spawn(UNIT.herder, ALLY, { x: 10, z: 10 })
		order(world, [herder], { type: 'move', point: { x: 20, z: 10 } })
		// not the player's to order yet: the command is refused
		world.issue({ type: 'order', player: PLAYER, entities: [herder.id], order: { type: 'move', point: { x: 20, z: 30 } } })
		run(world, 6)
		expect(herder.pos.z).toBeLessThan(12)
		underTheHand(world, ALLY, PLAYER)
		expect(world.areAllies(PLAYER, ALLY)).toBe(true)
		world.issue({ type: 'order', player: PLAYER, entities: [herder.id], order: { type: 'move', point: { x: 20, z: 30 } } })
		run(world, 8)
		expect(herder.pos.z).toBeGreaterThan(25)
		expect(herder.owner).toBe(ALLY)
	})

	it('moves Tarin on the player’s word, but his abilities are his own', async () => {
		world = await testWorld(rules, { players })
		const tarin = world.spawn(UNIT.tarin, ALLY, { x: 10, z: 10 })
		setHeroLevel(world, tarin, 6)
		learn(world, tarin, 'oathFire')
		tarin.mana = 500
		underTheHand(world, ALLY, PLAYER)
		world.issue({ type: 'order', player: PLAYER, entities: [tarin.id], order: { type: 'move', point: { x: 20, z: 10 } } })
		run(world, 5)
		expect(tarin.pos.x).toBeGreaterThan(18)
		const mana = tarin.mana
		world.issue({ type: 'order', player: PLAYER, entities: [tarin.id], order: { type: 'cast', ability: 'oathFire', point: { x: 24, z: 10 } } })
		run(world, 2)
		expect(tarin.mana).toBe(mana)
	})
})
