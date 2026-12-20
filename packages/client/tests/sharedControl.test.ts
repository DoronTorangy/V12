/**
 * Shared control on the screen (master plan FI3): what the state of a game may command is the player's own and what
 * another shares control of with them, as the snapshot says (`own.shared`), and nothing else
 */
import { describe, expect, it } from 'vitest'
import { createMap, createWorldFromMap, type Rules, LocalSession, type UnitTypeDef } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 10 }
const game: Rules = { id: 'shared', name: 'Shared', units: [scout] }

describe('the state of a game with shared control', () => {
	it('may command its own and what is shared with it, and not the rest', async () => {
		const map = createMap({ name: 'Shared', width: 48, depth: 48, players: 3, game: 'shared' })
		map.players[0].team = 1
		map.players[1].team = 1
		map.players[2].team = 2
		for (const [i, player] of map.players.entries()) player.start = { x: 10 + i * 12, z: 24 }
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		const mine = world.spawn('scout', 1, { x: 12, z: 20 })
		const shared = world.spawn('scout', 2, { x: 20, z: 20 })
		const allys = world.spawn('scout', 2, { x: 22, z: 20 })
		const foes = world.spawn('scout', 3, { x: 14, z: 20 })
		world.sides.share(2, 1, { control: true })
		world.step()
		const session = new LocalSession(world, 1)
		const state = new GameState(world.registry, 1, world.player(1).team)
		state.apply(session.snapshot())
		const view = (id: number) => state.entities.get(id)!
		expect(state.isMine(view(mine.id))).toBe(true)
		expect(state.mayCommand(view(mine.id))).toBe(true)
		expect(state.isMine(view(shared.id))).toBe(false)
		expect(state.mayCommand(view(shared.id))).toBe(true)
		expect(state.mayCommand(view(allys.id))).toBe(true)
		expect(state.mayCommand(view(foes.id))).toBe(false)
		// taken back: the next snapshot says so
		world.sides.share(2, 1, { control: false })
		world.step()
		state.apply(session.snapshot())
		expect(state.mayCommand(view(shared.id))).toBe(false)
		world.dispose()
	})
})
