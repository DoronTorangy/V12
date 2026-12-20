/**
 * The rules as data in the editor (campaign plan RC7): the supply as the game has it until set, set whole and
 * checked, kept in data.json's `rules`, taken back with Undo all, and what a game played here is made of
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, type Rules, layData } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { type DataHost, EditorData } from '#editor/editor/data'

const supply = { max: 100 }
const game: Rules = { ...fixtureGame(), settings: { ...fixtureGame().settings, supply } }

function dataOf() {
	const kept: unknown[] = []
	const project = {
		has: () => true,
		saveData: async () => ({ file: 'data.json', values: {} }),
		removeData: async () => ({ file: 'data.json' }),
		saveRaceAi: async () => ({ file: 'data.json' }),
		saveRules: async (...args: unknown[]) => (kept.push(args.slice(1)), { file: 'data.json' })
	}
	const host: DataHost = { registry: createRegistry(game), game: 'test', project, say: () => {} }
	return { data: new EditorData(host), kept }
}

describe('the rules as data in the editor', () => {
	it('are the game’s table until set, set whole and checked, kept in rules, and taken back', async () => {
		const { data, kept } = dataOf()
		expect(data.rule('supply')).toEqual(supply)
		const more = { max: 150 }
		expect(data.setRule('supply', { max: 'lots' }).ok).toBe(false)
		expect(data.setRule('supply', more).ok).toBe(true)
		expect(data.rule('supply')).toEqual(more)
		expect(data.isChanged('rules' as never, 'rules', 'supply')).toBe(true)
		// a game played here is made of it
		expect(layData(game, data.asData()).settings?.supply).toMatchObject(more)
		await data.keep()
		expect(kept).toEqual([['supply', more]])
		data.setRule('heroes', { maxHeroes: 2 })
		data.reset()
		expect(data.rule('heroes')).toEqual(game.settings?.heroes)
		expect(data.rule('supply')).toEqual(more)
	})
})
