/**
 * Creep camps that come back (rts-features F4): the same creeps where they stood, a while after the camp was cleared,
 * when the camp or the game's rules say so, and not on top of whoever stands there
 */
import { campCleared, campReturned } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { campsOf, createWorld, LocalSession, spawnCamp, heroesPack, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1

async function campWorld(respawn?: number) {
	const world = await testWorld(fixtureGame())
	const camp = spawnCamp(world, 0, { x: 30, z: 30 }, ['creep', 'creep', 'creep'])
	camp.respawn = respawn
	return { world, camp }
}

const clear = (world: World, members: number[]) => {
	for (const id of members) {
		const creep = world.get(id)
		if (creep) world.kill(creep)
	}
}

const alive = (world: World, members: number[]) => members.filter((id) => world.get(id)?.alive).length

describe('camps that come back', () => {
	it('come back the same, where they stood, once their time is up', async () => {
		const { world, camp } = await campWorld(30)
		const told: string[] = []
		world.events.on(campCleared, () => told.push('cleared'))
		world.events.on(campReturned, () => told.push('returned'))
		const before = camp.members.map((id) => world.get(id)!.def.id)
		clear(world, camp.members)
		run(world, 20)
		expect(alive(world, camp.members)).toBe(0)
		run(world, 12)
		expect(told).toEqual(['cleared', 'returned'])
		expect(camp.members.map((id) => world.get(id)!.def.id)).toEqual(before)
		expect(alive(world, camp.members)).toBe(3)
	})

	it('take their time from the game’s rules, where the camp has none of its own', async () => {
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: { ...fixtureGame(), settings: { camps: { respawn: 45 } }, packs: [heroesPack()] },
			seed: 1,
			players: [{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true }]
		})
		expect(spawnCamp(world, 0, { x: 30, z: 30 }, ['creep']).respawn).toBe(45)
	})

	it('never come back without a time, as in classic RTS games', async () => {
		const { world, camp } = await campWorld()
		clear(world, camp.members)
		run(world, 120)
		expect(alive(world, camp.members)).toBe(0)
		expect(campsOf(world)[0].clearedAt).toBeDefined()
	})

	it('wait for whoever stands in the camp to go', async () => {
		const { world, camp } = await campWorld(10)
		clear(world, camp.members)
		const hero = world.spawn('hero', PLAYER, { x: 30, z: 30 })
		run(world, 15)
		expect(alive(world, camp.members)).toBe(0)
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'move', point: { x: 10, z: 10 } } })
		run(world, 8)
		expect(alive(world, camp.members)).toBe(3)
	})

	it('show as cleared to the player until they look again', async () => {
		const { world, camp } = await campWorld(10)
		const session = new LocalSession(world, PLAYER)
		world.fog.setRevealed(world.player(PLAYER).team, true)
		clear(world, camp.members)
		run(world, 2)
		expect(session.camps()[0].cleared).toBe(true)
		run(world, 10)
		expect(session.camps()[0].cleared).toBe(false)
	})
})
