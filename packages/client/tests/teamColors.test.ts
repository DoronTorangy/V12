/**
 * Colours anyone can tell apart (S14): the players' colours as the player chooses them, by their place among those who
 * play or by side, every colour the client reads of a player following, and the game's own back when asked
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { DISTINCT, SIDES, teamColorFn } from '#client/client/colors'
import { ENEMY, PLAYER, testWorld } from './helpers'

async function state() {
	const world = await testWorld()
	world.spawn('hall', PLAYER, { x: 10, z: 24 })
	world.spawn('hall', ENEMY, { x: 38, z: 24 })
	const session = new LocalSession(world, PLAYER)
	const seen = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	seen.apply(session.snapshot())
	return { world, session, seen }
}

describe('the players’ colours', () => {
	it('are the game’s until the player chooses others, by place or by side, and the game’s again after', async () => {
		const { world, session, seen } = await state()
		const given = [...world.player(ENEMY).color]
		expect(seen.player(ENEMY).color).toEqual(given)

		seen.recolor = teamColorFn('distinct')
		seen.takePlayers()
		const playing = [...world.players.values()].filter((player) => !player.neutral && !player.creeps).map((player) => player.id)
		expect(seen.player(playing[0]).color).toEqual(DISTINCT[0])
		expect(seen.player(playing[1]).color).toEqual(DISTINCT[1])

		seen.recolor = teamColorFn('sides')
		// what comes in next is in them too
		seen.apply(session.snapshot())
		expect(seen.player(PLAYER).color).toEqual(SIDES.self)
		expect(seen.player(ENEMY).color).toEqual(SIDES.enemy)

		seen.recolor = teamColorFn('game')
		seen.takePlayers()
		expect(seen.player(ENEMY).color).toEqual(given)
	})

	it('leave the neutral and the creeps as they are', async () => {
		const { world, seen } = await state()
		seen.recolor = teamColorFn('distinct')
		seen.takePlayers()
		for (const player of world.players.values()) if (player.neutral || player.creeps) expect(seen.player(player.id).color).toEqual([...player.color])
	})
})
