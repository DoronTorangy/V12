/**
 * Races on a map in the editor (features-plan C3): a player's race and the races the map offers, set as steps, and a
 * palette that has what a fixed race may have. The races themselves, in a world and a lobby, are tested with a game
 * that has them, in the example's `races.test.ts`
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, defineRace, type Rules, type MapPaletteGroup } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { placeableFor } from '#editor/editor/palette'
import { editedGame } from './game'

/** The fixture game with two races: its soldier human, a ghoul (a soldier by another name) undead, the rest everyone's */
const twoRaces: Rules = (() => {
	const game = editedGame()
	const soldier = game.units.find((def) => def.id === 'soldier')!
	return {
		...game,
		races: [defineRace({ id: 'human', name: 'Human' }), defineRace({ id: 'undead', name: 'Undead' })],
		units: [
			...game.units.map((def) => (def === soldier ? { ...def, race: 'human' } : def)),
			{ ...soldier, id: 'ghoul', name: 'Ghoul', race: 'undead' }
		]
	}
})()

describe('races on a map', () => {
	it('are set in the editor as steps, and the palette has what a fixed race may have', () => {
		const registry = createRegistry(twoRaces)
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		editor.players.setPlayerSetup(1, { race: 'undead' })
		editor.info.setMapInfo({ races: ['human', 'undead'] })
		expect(editor.map.players[0].race).toBe('undead')
		expect(editor.map.races).toEqual(['human', 'undead'])
		editor.info.setMapInfo({ races: [] })
		expect(editor.map).not.toHaveProperty('races')
		editor.undo()
		expect(editor.map.races).toEqual(['human', 'undead'])
		editor.players.setPlayerSetup(1, { race: undefined })
		expect(editor.map.players[0]).not.toHaveProperty('race')
		const units: MapPaletteGroup = { name: 'Units', types: [registry.unit('soldier'), registry.unit('ghoul'), registry.unit('mine')] }
		const ids = (race: string | undefined, group = units) => placeableFor(group, race).map((def) => def.id)
		expect(ids('undead')).toEqual(['ghoul', 'mine'])
		expect(ids('human')).toEqual(['soldier', 'mine'])
		expect(ids(undefined)).toEqual(['soldier', 'ghoul', 'mine'])
		expect(ids('random')).toEqual(['soldier', 'ghoul', 'mine'])
		// a group of someone else's is all theirs
		expect(ids('human', { ...units, owner: 0 })).toEqual(['soldier', 'ghoul', 'mine'])
	})
})
