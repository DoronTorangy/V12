/**
 * A brain per race (campaign plan AR3): a race's profile names the brain its computers play with (`GameAi.races[race]
 * .brain`), taken where the seat names none; the map's over it, the seat's over both, the game's first brain where
 * none says. Kept in a save by id, as any seat's
 */
import { createMap, createWorldFromMap, defineRace, loadWorld, saveWorld, type Rules } from '@v12-engine/engine'
import { defineComputer, meleeBrain, resolveProfile } from '@v12-engine/engine/ai'
import { fixtureGame } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const ENEMY = 2
/** A brain of the undead's own, that does nothing but be told apart */
const restless = defineComputer('test.restless', () => ({ think() {} }))
const game: Rules = {
	...fixtureGame(),
	races: [defineRace({ id: 'human', name: 'Human' }), defineRace({ id: 'undead', name: 'Undead' })],
	brains: [meleeBrain, restless],
	ai: { races: { undead: { brain: 'test.restless', difficulty: 'hard' } } }
}

/** A map whose second player the computer plays, of a race, with what the map says of its computer */
async function worldOf(race: string, ai?: Record<string, unknown>) {
	const map = createMap({ width: 96, depth: 96, players: 2 })
	map.players[0].start = { x: 20, z: 20 }
	map.players[1].start = { x: 70, z: 70 }
	map.players[1].controller = 'computer'
	map.players[1].race = race
	if (ai) map.players[1].data = { ai }
	return createWorldFromMap({ map, rules: game, seed: 5 })
}

/** Which brain thinks in the computer's seat: the melee brain's has goals, the undead's own nothing */
const brainAt = (world: Awaited<ReturnType<typeof worldOf>>) => {
	const computer = world.computers.get(ENEMY)?.computer
	return computer && ('goals' in computer ? meleeBrain.id : restless.id)
}

describe('a brain per race', () => {
	it('is in the race’s profile, resolved with the rest of it', () => {
		expect(resolveProfile({}, { module: game }, undefined, 'undead').profile).toMatchObject({ brain: 'test.restless', difficulty: 'hard' })
		expect(resolveProfile({}, { module: game }, undefined, 'human').profile.brain).toBeUndefined()
	})

	it('seats a computer of the race with it where the seat names none, the game’s first for another race', async () => {
		const undead = await worldOf('undead')
		undead.computers.seat(ENEMY)
		expect(brainAt(undead)).toBe('test.restless')
		const human = await worldOf('human')
		human.computers.seat(ENEMY)
		expect(brainAt(human)).toBe(meleeBrain.id)
		undead.dispose()
		human.dispose()
	})

	it('gives way to the map’s brain for the player, and the seat’s over both', async () => {
		const mapped = await worldOf('undead', { brain: meleeBrain.id })
		mapped.computers.seat(ENEMY)
		expect(brainAt(mapped)).toBe(meleeBrain.id)
		const asked = await worldOf('human', { brain: meleeBrain.id })
		asked.computers.seat(ENEMY, { brain: 'test.restless' })
		expect(brainAt(asked)).toBe('test.restless')
		mapped.dispose()
		asked.dispose()
	})

	it('is seated again with it from a save', async () => {
		const world = await worldOf('undead')
		world.computers.seat(ENEMY)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(brainAt(loaded)).toBe('test.restless')
		world.dispose()
		loaded.dispose()
	})
})
