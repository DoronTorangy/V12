/**
 * Control groups hold what the player may command: a unit of a group taken by another player (a charm, a possession:
 * `World.setOwner`) leaves the group, and a recall does not select it among the player's own
 */
import { describe, expect, it } from 'vitest'
import { createWorld, LocalSession } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { flatTerrain } from './helpers'

const PLAYER = 1
const ENEMY = 2

async function setup() {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: fixtureGame(),
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 1000, lumber: 1000 } }
		]
	})
	const soldier = world.registry.units.all().find((def) => def.attacks?.length && !def.hero && !def.harvester && !def.footprint)!
	const a = world.spawn(soldier.id, PLAYER, { x: 20, z: 20 })
	const b = world.spawn(soldier.id, PLAYER, { x: 22, z: 20 })
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const hands = new Hands(session, state, createUi(), { units: { looks: {} } })
	const tick = () => {
		for (const snapshot of session.update(world.dt)) state.apply(snapshot)
		hands.prune()
	}
	return { world, hands, tick, a, b }
}

describe('a control group', () => {
	it('lets go of a unit another player took', async () => {
		const { world, hands, tick, a, b } = await setup()
		hands.select([a.id, b.id])
		hands.assignGroup(1)
		hands.select([])

		world.setOwner(b, ENEMY)
		tick()
		// still seen, as the enemy's now
		expect(hands.state.get(b.id)?.owner).toBe(ENEMY)

		expect(hands.recallGroup(1)).toBe(true)
		expect(hands.selection).toEqual([a.id])
		expect(hands.groups.describe()).toMatchObject([{ number: 1, count: 1 }])
	})

	it('is gone once every unit of it was taken', async () => {
		const { world, hands, tick, a } = await setup()
		hands.select([a.id])
		hands.assignGroup(2)
		hands.select([])

		world.setOwner(a, ENEMY)
		tick()
		expect(hands.recallGroup(2)).toBe(false)
		expect(hands.selection).toEqual([])
		expect(hands.groups.describe()).toEqual([])
	})
})
