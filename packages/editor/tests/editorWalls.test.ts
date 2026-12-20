/** Walls in the map editor (master plan OH9): a drag lays a piece of the wall type on each cell of its line, as one step */
import { createMap, createRegistry, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

const wall = {
	id: 'wall',
	name: 'Wall',
	kind: 'building',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 300 },
	sight: 1,
	wall: { family: 'stone' }
} as UnitTypeDef
const game: Rules = { id: 'walled', name: 'Walled', units: [wall] }

describe('the editor’s walls', () => {
	it('lays a piece on each cell of the line, the longer way first, as one step back', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32, players: 1 }), createRegistry(game))
		const laid = editor.batch.placeWall('wall', 1, { x: 4, z: 4 }, { x: 8, z: 6 })
		expect(laid.map((object) => [object.x, object.z])).toEqual([
			[4.5, 4.5],
			[5.5, 4.5],
			[6.5, 4.5],
			[7.5, 4.5],
			[8.5, 4.5],
			[8.5, 5.5],
			[8.5, 6.5]
		])
		expect(editor.map.objects.filter((object) => object.type === 'wall')).toHaveLength(7)
		editor.undo()
		expect(editor.map.objects.filter((object) => object.type === 'wall')).toHaveLength(0)
		// a second line over the first leaves out what is taken
		editor.batch.placeWall('wall', 1, { x: 4, z: 4 }, { x: 6, z: 4 })
		expect(editor.batch.placeWall('wall', 1, { x: 4, z: 4 }, { x: 7, z: 4 })).toHaveLength(1)
	})
})
