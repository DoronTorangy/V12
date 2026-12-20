/**
 * The Data panel's scope "This map" (campaign plan RC8): Keep keeps the changes in the map's own definitions, over
 * what it had, a step of its history, in place of the game's data.json
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, type GameData, type Rules } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { type DataHost, EditorData } from '#editor/editor/data'

const game: Rules = { ...fixtureGame(), editable: 'all' }

describe('the Data panel’s scope This map', () => {
	it('keeps the changes in the map’s definitions over what it had, and none in data.json', async () => {
		let definitions: GameData | undefined = { units: { archer: { name: 'Bowman' } } }
		const saved: unknown[] = []
		const project = {
			has: () => true,
			saveData: async (...args: unknown[]) => (saved.push(args), { file: 'data.json', values: {} }),
			removeData: async () => ({ file: 'data.json' }),
			saveRaceAi: async () => ({ file: 'data.json' }),
			saveRules: async () => ({ file: 'data.json' })
		}
		const host: DataHost = {
			registry: createRegistry(game),
			game: 'test',
			project,
			say: () => {},
			mapData: { definitions: () => definitions, setDefinitions: (next) => void (definitions = next) }
		}
		const data = new EditorData(host)
		expect(data.scope).toBe('game')
		data.scope = 'map'
		expect(data.set('units', 'soldier', 'stats.health', 250).ok).toBe(true)
		await data.keep()
		expect(definitions).toEqual({ units: { archer: { name: 'Bowman' }, soldier: { stats: { health: 250 } } } })
		expect(saved).toEqual([])
		expect(data.list({ unkept: true })).toHaveLength(0)
		// with no map, there is no such scope
		expect(() => (new EditorData({ ...host, mapData: undefined }).scope = 'map')).toThrow('no map')
	})
})
