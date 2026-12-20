/**
 * Looks of the walls of cliffs painted on a map (LK17), in code as the Look panel's Cliffs and the brush set them: a
 * look made, painted on an area, renamed and reshaped, taken away with its paint, a tile's walls shaped; each a step
 */
import { createMap, createRegistry, parseMap, serializeMap } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { CLIFF_LOOKS_LAYER } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

describe('the looks of the walls of a map’s cliffs, in code', () => {
	function editor() {
		const map = createMap({ width: 16, depth: 16 })
		return { map, editor: new MapEditor(map, createRegistry(fixtureGame())) }
	}

	it('are made with ids of their own, painted on the cells of an area, and kept with the map', () => {
		const { map, editor: doc } = editor()
		const north = doc.look.addCliffLook({ name: 'North face', shape: { style: 'columns', rocks: {} } })
		const canyon = doc.look.addCliffLook()
		expect([north, canyon]).toEqual([1, 2])
		expect(doc.look.cliffLooks).toEqual([
			{ id: 1, name: 'North face', shape: { style: 'columns', rocks: {} } },
			{ id: 2, name: 'Look 2', shape: { style: 'strata' } }
		])
		expect(doc.look.paintCliffLook(north, { kind: 'rect', x: 4, z: 4, width: 4, depth: 2 })).toBe(8)
		const layer = map.cells![CLIFF_LOOKS_LAYER]
		expect(layer[4 * 16 + 4]).toBe(1)
		expect(layer[6 * 16 + 4]).toBe(0)
		// the terrain has it too, for the ground to draw by (a rect by its middle: cells 2 to 5, 3 and 4)
		expect(doc.terrain.cells[CLIFF_LOOKS_LAYER][3 * 16 + 2]).toBe(1)
		// one step each
		doc.undo()
		expect(map.cells![CLIFF_LOOKS_LAYER][4 * 16 + 4]).toBe(0)
		doc.redo()
		// saved and read again
		const again = parseMap(JSON.parse(JSON.stringify(serializeMap(map))))
		expect(again.cells?.[CLIFF_LOOKS_LAYER]?.[4 * 16 + 4]).toBe(1)
		expect(again.environment?.cliff?.looks).toHaveLength(2)
	})

	it('change field by field, and go with their paint; an id is not taken again while a cell holds it', () => {
		const { map, editor: doc } = editor()
		const id = doc.look.addCliffLook({ shape: false })
		doc.look.paintCliffLook(id, { kind: 'circle', x: 8, z: 8, radius: 2 })
		doc.look.setCliffLook(id, { name: 'Basalt', shape: { style: 'columns' } })
		expect(doc.look.cliffLooks[0]).toEqual({ id, name: 'Basalt', shape: { style: 'columns' } })
		doc.look.removeCliffLook(id)
		expect(doc.look.cliffLooks).toEqual([])
		expect(map.cells![CLIFF_LOOKS_LAYER].some((value) => value === id)).toBe(false)
		expect(map.environment).toBeUndefined()
		// both back in one step
		doc.undo()
		expect(doc.look.cliffLooks).toHaveLength(1)
		expect(map.cells![CLIFF_LOOKS_LAYER][8 * 16 + 8]).toBe(id)
		doc.look.setCliff({ looks: undefined })
		expect(doc.look.addCliffLook()).toBe(id + 1)
	})

	it('keep their own rock, changed and taken back to the walls’', () => {
		const { editor: doc } = editor()
		const id = doc.look.addCliffLook({ name: 'Red', shape: {}, rock: { pattern: 'rock', color: [0.6, 0.3, 0.2] } })
		expect(doc.look.cliffLooks[0].rock).toEqual({ pattern: 'rock', color: [0.6, 0.3, 0.2] })
		doc.look.setCliffLook(id, { rock: undefined })
		expect(doc.look.cliffLooks[0].rock).toBeUndefined()
	})

	it('and a tile’s walls shaped, with its picture kept', () => {
		const { map, editor: doc } = editor()
		doc.look.setCliff({ pattern: 'ice' }, 'snow')
		doc.look.setCliff({ shape: { style: 'eroded' } }, 'snow')
		expect(map.environment?.cliff?.tiles?.snow).toEqual({ pattern: 'ice', shape: { style: 'eroded' } })
		doc.look.setCliff({ shape: undefined }, 'snow')
		expect(map.environment?.cliff?.tiles?.snow).toEqual({ pattern: 'ice' })
	})
})
