/**
 * How the computers play a race, in the editor's data (campaign plan AR4): the race's profile as the code has it, set
 * whole, kept in `data.json`'s `ai.races` with the rest, taken back with them, and what a game played here is made of
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, defineRace, type Rules, layData } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { type DataHost, EditorData } from '#editor/editor/data'

const game: Rules = {
	...fixtureGame(),
	races: [defineRace({ id: 'orc', name: 'Orc' }), defineRace({ id: 'elf', name: 'Elf' })],
	ai: { races: { orc: { difficulty: 'hard', economy: { workers: 5 } } } }
}

function dataOf() {
	const kept: unknown[] = []
	const project = {
		has: () => true,
		saveData: async () => ({ file: 'data.json', values: {} }),
		removeData: async () => ({ file: 'data.json' }),
		saveRaceAi: async (...args: unknown[]) => (kept.push(args.slice(1)), { file: 'data.json' }),
		saveRules: async (...args: unknown[]) => (kept.push(['rules', ...args.slice(1)]), { file: 'data.json' })
	}
	const host: DataHost = { registry: createRegistry(game), game: 'test', project, say: () => {} }
	return { data: new EditorData(host), kept }
}

describe('a race’s computer in the editor’s data', () => {
	it('is the code’s profile until set, set whole, kept in ai.races, and back to the code’s with Undo all', async () => {
		const { data, kept } = dataOf()
		expect(data.raceAi('orc')).toEqual({ difficulty: 'hard', economy: { workers: 5 } })
		expect(data.raceAi('elf')).toEqual({})
		expect(data.setRaceAi('troll', {}).ok).toBe(false)
		expect(data.setRaceAi('orc', { ...data.raceAi('orc'), personality: 'rusher', flags: { scout: false } }).ok).toBe(true)
		expect(data.raceAi('orc')).toMatchObject({ personality: 'rusher', flags: { scout: false } })
		expect(data.list({ unkept: true })).toHaveLength(1)
		// what a game played here is made of, over the code
		const played = layData(game, data.asData())
		expect(played.ai?.races?.orc).toEqual({ difficulty: 'hard', economy: { workers: 5 }, personality: 'rusher', flags: { scout: false } })
		await data.keep()
		expect(kept).toEqual([['orc', { difficulty: 'hard', economy: { workers: 5 }, personality: 'rusher', flags: { scout: false } }]])
		expect(data.list({ unkept: true })).toHaveLength(0)
		// set again and taken back: to what was kept
		data.setRaceAi('orc', { personality: 'turtle' })
		data.reset()
		expect(data.raceAi('orc')).toMatchObject({ personality: 'rusher' })
		// back to the code's, not kept: no change at all
		const fresh = dataOf().data
		fresh.setRaceAi('elf', { every: 2 })
		fresh.setRaceAi('elf', {})
		expect(fresh.list()).toHaveLength(0)
	})

	it('is read from data.json over the code, the file’s profile in the place of the code’s', () => {
		const made = layData(game, { ai: { races: { elf: { brain: 'core.melee' }, orc: { every: 3 } } } })
		expect(made.ai?.races).toEqual({ elf: { brain: 'core.melee' }, orc: { every: 3 } })
		expect(layData(game, {}).ai).toBe(game.ai)
	})
})
