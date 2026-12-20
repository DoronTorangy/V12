/**
 * The faces of a map's cliffs set in code (LK9), as the Look panel's Cliffs and the Ground editor set them: every
 * cliff's, or the walls of the cliffs topped by a tile, field by field, each a step of the history
 */
import { createMap, createRegistry } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

describe('the cliffs of a map, in code', () => {
	function editor() {
		const map = createMap({ width: 16, depth: 16 })
		return { map, editor: new MapEditor(map, createRegistry(fixtureGame())) }
	}

	it('are every cliff’s, or a tile’s walls, field by field', () => {
		const { map, editor: doc } = editor()
		doc.look.setCliff({ pattern: 'rock', color: [0.4, 0.4, 0.4] })
		doc.look.setCliff({ pattern: 'cobbles' }, 'grass')
		doc.look.setCliff({ scale: 6 }, 'grass')
		expect(map.environment?.cliff).toEqual({ pattern: 'rock', color: [0.4, 0.4, 0.4], tiles: { grass: { pattern: 'cobbles', scale: 6 } } })
		doc.look.setCliff({ scale: undefined }, 'grass')
		expect(map.environment?.cliff?.tiles).toEqual({ grass: { pattern: 'cobbles' } })
		doc.undo()
		expect(map.environment?.cliff?.tiles?.grass.scale).toBe(6)
	})

	it('go back to the game’s: every cliff’s keeps the tiles’ walls, a tile’s goes', () => {
		const { map, editor: doc } = editor()
		doc.look.setCliff({ color: [0.4, 0.4, 0.4] })
		doc.look.setCliff({ pattern: 'ice' }, 'snow')
		doc.look.setCliff(undefined)
		expect(map.environment?.cliff).toEqual({ tiles: { snow: { pattern: 'ice' } } })
		doc.look.setCliff(undefined, 'snow')
		expect(map.environment).toBeUndefined()
	})
})
