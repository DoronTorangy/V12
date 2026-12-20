/** The ids of a game written from its files (CG1): what they name, and that the text compiles as a game's ids */
import { describe, expect, it } from 'vitest'
import { gameIds, gameIdsSource } from '../src'

const sources = {
	data: {
		units: { footman: { cost: { gold: 90 } }, gone: {}, 'mill-2': { name: 'Mill' } },
		abilities: { smite: { cost: { mana: 10 } } },
		items: { ring: {} },
		upgrades: { forge: { cost: { lumber: 5 } } },
		removed: { units: ['gone'] },
		rules: { resources: [{ id: 'gold' }, { id: 'food' }] }
	},
	looks: { footman: {}, archer: {} },
	fx: { burst: {}, ring: {} },
	sounds: { clang: {} },
	cinematics: [
		{
			file: 'intro',
			data: { id: 'warden.intro', lanes: [{ kind: 'dialog', items: [{ speaker: 'kesh', text: 'x' }, { speaker: 'edrin' }, { at: 1 }] }] }
		},
		{ file: 'outro', data: { lanes: [] } },
		{ file: 'broken', data: 'nonsense' }
	]
}

describe('the ids of a game from its files', () => {
	it('are what the files name, by kind, sorted, without what the data removed', () => {
		expect(gameIds(sources)).toEqual({
			unit: ['archer', 'footman', 'mill-2'],
			ability: ['smite'],
			item: ['ring'],
			upgrade: ['forge'],
			resource: ['food', 'gold', 'lumber', 'mana'],
			speaker: ['edrin', 'kesh'],
			cinematic: ['broken', 'outro', 'warden.intro'],
			fx: ['burst', 'ring'],
			sound: ['clang']
		})
	})

	it('are nothing for files that are not there or are not what they should be', () => {
		expect(Object.values(gameIds({ data: [], looks: 3, fx: 'x', cinematics: [{ file: 'a', data: null }] })).flat()).toEqual(['a'])
		expect(gameIdsSource('empty', {})).toContain('export const UNIT = defineIds<never>()')
	})

	it('are written as lists of defineIds and the types of them, named by the game, the same text for the same files', () => {
		const text = gameIdsSource('my-game', sources)
		expect(text).toBe(gameIdsSource('my-game', sources))
		expect(text).toContain("export const UNIT = defineIds(\n\t'archer',\n\t'footman',\n\t'mill-2'\n)")
		expect(text).toContain('export type MyGameUnit = IdOf<typeof UNIT>')
		expect(text).toContain('export type MyGameCinematic = IdOf<typeof CINEMATIC>')
		expect(text.startsWith('// Written by the editor')).toBe(true)
	})

	it('stay inside their quotes whatever the name', () => {
		const text = gameIdsSource('g', { fx: { "it's\n": {} } })
		expect(text).toContain(`'it\\'s\\n'`)
	})
})
