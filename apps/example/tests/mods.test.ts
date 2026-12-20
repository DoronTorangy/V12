/**
 * Gold Rush, the example's mod on melee (the menu's Gold rush): what it changes, its double bounty and its trickle of
 * gold. What a mod is and does is the engine's (`packages/engine/tests/mods`)
 */
import { describe, expect, it } from 'vitest'
import { composeGame, createRegistry, createWorld, heroTally, type Rules } from '@v12-engine/engine'
import { goldRush } from '#example/games/goldRush/index'
import { melee } from '#example/games/melee/index'
import { flatTerrain, run } from './helpers'

const PLAYER = 1
const CREEPS = 3

const world = (game: Rules) =>
	createWorld({
		terrain: flatTerrain(),
		rules: game,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 0, lumber: 0 } },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

describe('Gold Rush', () => {
	it('changes a game into another, and leaves the game as it was', async () => {
		const game = composeGame(melee, [goldRush])
		expect(game.id).toBe('melee+goldRush')
		expect(game.mods).toEqual([{ id: 'goldRush', version: '1.0.0' }])
		const registry = createRegistry(game)
		expect(registry.settings.supply.max).toBe(150)
		expect(registry.unit('peasant').cost).toEqual({ gold: 50 })
		expect(registry.unit('goldmine').resource!.amount).toBe(25000)
		// melee itself is untouched
		expect(createRegistry(melee).unit('peasant').cost).toEqual({ gold: 75 })
		expect(melee.units.find((unit) => unit.id === 'peasant')!.cost).toEqual({ gold: 75 })
	})

	it('can put a hook in the place of the engine’s, and add a system of its own', async () => {
		// double bounty: the same kill, with the same seed, in melee and in Gold Rush
		const bounty = async (game: Rules) => {
			const w = await world(game)
			w.kill(w.spawn('ogre', CREEPS, { x: 40, z: 40 }), w.spawn('footman', PLAYER, { x: 38, z: 40 }))
			return w.player(PLAYER).resources.gold
		}
		const plain = await bounty(melee)
		expect(plain).toBeGreaterThan(0)
		expect(await bounty(composeGame(melee, [goldRush]))).toBe(plain * 2)

		const w = await world(composeGame(melee, [goldRush]))
		w.spawn('townhall', PLAYER, { x: 20, z: 20 })
		// and the town hall brings in 5 every ten seconds: at the start, and ten seconds in
		run(w, 10.1)
		expect(w.player(PLAYER).resources.gold).toBe(10)
	})

	it('pays twice for a hero’s streak ended, by a listener of its own', async () => {
		const shutdown = async (game: Rules) => {
			const w = await world(game)
			const killer = w.spawn('oathbreaker', PLAYER, { x: 20, z: 20 })
			const victim = w.spawn('gravelord', CREEPS, { x: 22, z: 20 })
			victim.set(heroTally, { kills: 5, deaths: 0, assists: 0, streak: 5 })
			const before = w.player(PLAYER).resources.gold
			w.kill(victim, killer)
			w.step()
			return w.player(PLAYER).resources.gold - before
		}
		const plain = await shutdown(melee)
		// a streak of five's shutdown: 200 by the engine's rule, and the bounty of the kill if any
		expect(plain).toBeGreaterThanOrEqual(200)
		expect((await shutdown(composeGame(melee, [goldRush]))) - plain).toBe(200)
	})
})
