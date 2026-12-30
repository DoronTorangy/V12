/** A mission lost: a player whose required objective failed is told so, whoever else the map seats on their team */
import { expect, it } from 'vitest'
import { createMap, createWorldFromMap, LocalSession, type MapPlayer, objectiveVictory } from '#engine/index'
import { fixtureGame } from '#engine/testing'

const PLAYER = 1
const FRIEND = 2
const ENEMY = 3
const game = { ...fixtureGame(), id: 'test-mission-defeat', victory: objectiveVictory }

/** How the game stands for the player once their one objective failed, with a friend's seat on their team */
async function outcomeOf(friend: MapPlayer['controller']) {
	const map = createMap({ width: 64, depth: 64, players: 3 })
	const seat = (id: number) => map.players.find((player) => player.id === id)!
	Object.assign(seat(PLAYER), { team: 1, controller: 'person' })
	Object.assign(seat(FRIEND), { team: 1, controller: friend })
	Object.assign(seat(ENEMY), { team: 2, controller: 'nobody' })
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	world.objectives.add(PLAYER, { id: 'hold', text: 'Hold', required: true })
	world.step()
	expect(new LocalSession(world, PLAYER).snapshot().outcome).toBe('playing')
	world.objectives.fail(PLAYER, 'hold')
	for (let i = 0; i < 3; i++) world.step()
	return new LocalSession(world, PLAYER).snapshot().outcome
}

it('is lost with a seat on their team nobody plays', async () => {
	expect(await outcomeOf('nobody')).toBe('defeat')
})

it('is not over while a friend plays on', async () => {
	expect(await outcomeOf('person')).toBe('playing')
})
