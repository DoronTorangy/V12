/**
 * Computer players set up in the editor (master plan OC4): their difficulty, personality, flags, build order and waves
 * written to `MapPlayer.data.ai` as steps to undo, and read by the computer seated in a world made from the map
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, createWorldFromMap } from '@v12-engine/engine'
import { mapAiOptions, type MapAi } from '@v12-engine/engine/ai'
import { meleeBrain } from '@v12-engine/engine/ai'
import { MapEditor } from '#editor/editor/MapEditor'
import { mapAiPart } from '#editor/editor/map/players'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)

describe('a computer player set up in the editor', () => {
	it('is written to the map as steps, and moved and taken away as steps', () => {
		const editor = new MapEditor(createMap({ width: 48, depth: 48 }), registry)
		editor.players.setPlayerSetup(2, { controller: 'computer' })
		editor.players.setPlayerAi(2, { difficulty: 'hard', personality: 'rusher' })
		editor.players.setPlayerAiPart(2, 'flags', { rebuild: false })
		editor.players.setPlayerAiPart(2, 'order', [
			{ type: 'worker', count: 2 },
			{ type: 'supply', count: 1 },
			{ type: 'barracks', count: 1 }
		])
		editor.players.setPlayerAiPart(2, 'waves', [
			{ group: { soldier: 4 }, after: 120 },
			{ group: { soldier: 6, archer: 2 }, after: 90, repeat: true }
		])
		const ai = () => editor.map.players.find((player) => player.id === 2)!.data?.ai as MapAi | undefined
		const order = () => (ai()!.settings!.plans!.order as { type: string }[]).map((item) => item.type)
		expect(ai()).toMatchObject({ difficulty: 'hard', personality: 'rusher', settings: { flags: { rebuild: false } } })
		editor.players.movePlayerAi(2, 'order', 2, 0)
		expect(order()).toEqual(['barracks', 'worker', 'supply'])
		editor.undo()
		expect(order()).toEqual(['worker', 'supply', 'barracks'])
		editor.players.setPlayerAi(2, { personality: undefined })
		expect(ai()).not.toHaveProperty('personality')
		// a part left empty is taken away, and its section with it
		editor.players.setPlayerAiPart(2, 'order', [])
		expect(ai()!.settings).not.toHaveProperty('plans')
		editor.players.setPlayerAi(2, { difficulty: undefined, settings: undefined })
		expect(editor.map.players.find((player) => player.id === 2)!.data ?? {}).not.toHaveProperty('ai')
	})

	it('keeps a race’s own settings beside those for every race (`MapAi.races`), as steps', () => {
		const editor = new MapEditor(createMap({ width: 48, depth: 48 }), registry)
		editor.players.setPlayerSetup(2, { controller: 'computer' })
		const ai = () => editor.map.players.find((player) => player.id === 2)!.data?.ai as MapAi | undefined
		editor.players.setPlayerAiPart(2, 'flags', { scout: false })
		editor.players.setPlayerAiPart(2, 'order', [{ type: 'worker' }, { type: 'barracks' }], 'undead')
		expect(ai()).toEqual({
			settings: { flags: { scout: false } },
			races: { undead: { plans: { order: [{ type: 'worker' }, { type: 'barracks' }] } } }
		})
		expect(mapAiPart(ai(), 'order', 'undead')).toHaveLength(2)
		expect(mapAiPart(ai(), 'order')).toBeUndefined()
		editor.players.movePlayerAi(2, 'order', 1, 0, 'undead')
		expect((mapAiPart(ai(), 'order', 'undead') as { type: string }[]).map((item) => item.type)).toEqual(['barracks', 'worker'])
		editor.undo()
		expect((mapAiPart(ai(), 'order', 'undead') as { type: string }[]).map((item) => item.type)).toEqual(['worker', 'barracks'])
		// a race left with nothing is taken away, and the races with it
		editor.players.setPlayerAiPart(2, 'order', [], 'undead')
		expect(ai()).toEqual({ settings: { flags: { scout: false } } })
	})

	it('is how the computer seated in the world plays: the map’s fields under the seat’s', async () => {
		const map = createMap({ width: 48, depth: 48 })
		const ai: MapAi = {
			difficulty: 'hard',
			personality: 'turtle',
			settings: {
				flags: { scout: false },
				plans: { order: [{ type: 'worker', count: 3 }] },
				waves: { waves: [{ group: { soldier: 5 }, after: 200 }] }
			}
		}
		map.players[1] = { ...map.players[1], controller: 'computer', data: { ai } }
		// the engine's melee brain seated: the fixture game has none of its own
		const world = await createWorldFromMap({ map, rules: { ...fixture, brains: [meleeBrain] }, seed: 3 })
		expect(mapAiOptions(world, 2, {})).toMatchObject({
			difficulty: 'hard',
			personality: 'turtle',
			settings: {
				plans: { order: [{ type: 'worker', count: 3 }] },
				waves: { waves: [{ group: { soldier: 5 }, after: 200 }] },
				scouting: { scout: false }
			}
		})
		// the lobby's say goes over the map's
		expect(mapAiOptions(world, 2, { difficulty: 'easy' }).difficulty).toBe('easy')
		expect(() => world.computers.seat(2)).not.toThrow()
	})
})
