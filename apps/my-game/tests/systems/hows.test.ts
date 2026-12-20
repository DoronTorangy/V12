/** How things die (`systems/hows.ts`): by the hand that kills them, or as a cinematic playing gives its unit */
import { directing, entityDied, type World } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { killAs } from '../../src/game/systems/hows'
import { PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** What each death was, as the screens are told */
function deaths(world: World): { id: number; how?: string }[] {
	const told: { id: number; how?: string }[] = []
	world.events.on(entityDied, (event) => told.push({ id: event.entity.id, how: event.how }))
	return told
}

describe('how things die', () => {
	it('dies as the hand that kills it says: a Granary burnt', async () => {
		world = await testWorld(rules, { size: 48 })
		const told = deaths(world)
		const granary = world.spawn(UNIT.granary, PLAYER, { x: 20, z: 20 })
		killAs(world, granary, 'burnt')
		expect(told).toEqual([{ id: granary.id, how: 'burnt' }])
	})

	it('dies as the cinematic playing gives a unit of its name, and as nothing says otherwise', async () => {
		world = await testWorld(rules, { size: 48 })
		const told = deaths(world)
		const barn = world.spawn(UNIT.byre, PLAYER, { x: 20, z: 20 }, { name: 'byre' })
		const hut = world.spawn(UNIT.hut, PLAYER, { x: 30, z: 20 })
		// as I.5's outro does: its id playing on the player's screen, the Wick barn of the name its beats burn
		world.setState(directing, { [PLAYER]: 'b1.fire.outro' })
		world.kill(barn)
		world.kill(hut)
		expect(told.map((each) => each.how)).toEqual(['burnt', undefined])
	})
})
