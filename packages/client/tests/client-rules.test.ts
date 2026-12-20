/**
 * The simulation and a player's screen come to the same answers on whether a unit can be made: requirements, heroes,
 * supply, cost. Both go by the engine's shared rules; what this checks is that the facts the screen gives them, from
 * its snapshot, are the facts the world gives them. The rest of the agreement (abilities, attack times) is checked over
 * the whole of melee's content, in the example
 */
import { describe, expect, it } from 'vitest'
import { createWorld, LocalSession, playerFacts as worldPlayerFacts, trainRefusal, type World } from '@v12-engine/engine'
import { playerFacts } from '#client/client/facts'
import { GameState } from '#client/client/GameState'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain, run } from './helpers'

const NEUTRAL = 0
const PLAYER = 1
const ALLY = 2
const ENEMY = 3

async function world(): Promise<World> {
	return createWorld({
		terrain: flatTerrain(64),
		rules: fixtureGame(),
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

/** What the player's screen knows right now */
function screen(w: World): GameState {
	const state = new GameState(w.registry, PLAYER, w.player(PLAYER).team)
	state.apply(new LocalSession(w, PLAYER).snapshot())
	return state
}

const key = (message: { key: string } | undefined) => message?.key ?? 'ok'

describe('the simulation and the screen agree', () => {
	it('on whether a unit can be made: requirements, heroes, supply, cost', async () => {
		const w = await world()
		w.spawn('hall', PLAYER, { x: 20, z: 20 })
		const altar = w.spawn('altar', PLAYER, { x: 34, z: 20 })
		w.spawn('barracks', PLAYER, { x: 20, z: 36 })
		w.spawn('supply', PLAYER, { x: 40, z: 40 })
		run(w, 0.2)
		const trainable = [...new Set(w.registry.units.all().flatMap((def) => def.trains ?? []))].map((id) => w.registry.unit(id))
		const cases: [string, () => void][] = [
			['as it is', () => {}],
			['a hero in the queue', () => w.issue({ type: 'train', player: PLAYER, building: altar.id, unitType: 'hero' })],
			['poor', () => (w.player(PLAYER).resources.gold = 10)],
			[
				'out of supply',
				() => {
					w.player(PLAYER).resources.gold = 5000
					for (let i = 0; i < 12; i++) w.spawn('soldier', PLAYER, { x: 50, z: 10 + i * 1.5 })
				}
			]
		]
		for (const [what, set] of cases) {
			set()
			run(w, 0.2)
			const state = screen(w)
			for (const def of trainable) {
				const sim = trainRefusal(w.registry, def, worldPlayerFacts(w, PLAYER))
				const client = trainRefusal(w.registry, def, playerFacts(state))
				expect([what, def.id, key(client)]).toEqual([what, def.id, key(sim)])
			}
		}
	})
})
