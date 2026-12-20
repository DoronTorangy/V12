/**
 * Many games at once, for balance (S43): games of the fixture played by the computer (the melee brain) from seeds, each ending in plain data
 * (who won, how long, what the game counted), the same seed giving the same game. Played in this thread here: the
 * worker threads load the built engine, which the install test plays them with
 */
import { describe, expect, it } from 'vitest'
import { createMap, type GameMap, type Rules } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { type Simulation, fixtureGame, simulate } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The fixture game, with the melee brain at every seat */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain] }

/** A small map of the fixture for two, each with a start, which the game puts a town on */
function duel(): GameMap {
	const map = createMap({ width: 48, depth: 48, game: fixture.id })
	map.name = 'Duel'
	map.players = [
		{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1], start: { x: 10, z: 24 } },
		{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0], start: { x: 38, z: 24 } }
	]
	return map
}

const duelOfComputers: Simulation = {
	rules: fixture,
	map: duel(),
	seconds: 45,
	measure: (world) => ({
		units: [...world.units.values()].filter((entity) => entity.alive && entity.isUnit && !world.player(entity.owner).neutral).length,
		gold: world.player(PLAYER).resources.gold ?? 0
	})
}

describe('many games at once', () => {
	it('plays a game from each seed, the computer in every seat, and says how each ended', async () => {
		const ended: number[] = []
		const games = await simulate(duelOfComputers, { seeds: [1, 2], onGame: (game) => void ended.push(game.seed) })
		expect(games.map((game) => game.seed)).toEqual([1, 2])
		expect(ended).toEqual([1, 2])
		for (const game of games) {
			expect(game.seconds).toBe(45)
			expect(game.winner).toBeNull()
			expect(game.failed).toBeUndefined()
			// the computers worked: more units than the towns started with
			expect(game.measured.units).toBeGreaterThan(0)
			expect(JSON.parse(JSON.stringify(game))).toEqual(game)
		}
	}, 60_000)

	it('plays the same game from the same seed', async () => {
		const [first, again] = await simulate(duelOfComputers, { seeds: [3, 3] })
		expect({ ...again, took: 0 }).toEqual({ ...first, took: 0 })
	}, 60_000)
})
