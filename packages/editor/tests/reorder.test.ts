/**
 * Lists put in another order (master plan OC2): the map's regions, points and paths, and players moved to another seat
 * with all of theirs; each one step to undo
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { moved } from '@v12-engine/client/kit'

const game: Rules = {
	id: 'reorder-test',
	name: 'Reorder',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)
const fresh = () => new MapEditor(createMap({ width: 40, depth: 40, tileset: [], players: 3 }), registry)

describe('reordering', () => {
	it('moves an item of a list', () => {
		expect(moved(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
		expect(moved(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
	})

	it('moves a region among the regions, one step to undo and redo', () => {
		const editor = fresh()
		for (const name of ['North', 'East', 'South']) editor.markers.addRegion({ kind: 'rect', x: 5, z: 5, width: 2, depth: 2 }, name)
		const names = () => editor.map.regions.map((region) => region.name)
		editor.markers.moveMarker('regions', 2, 0)
		expect(names()).toEqual(['South', 'North', 'East'])
		editor.undo()
		expect(names()).toEqual(['North', 'East', 'South'])
		editor.redo()
		expect(names()).toEqual(['South', 'North', 'East'])
	})

	it('puts the order back with the things as they are now: a change made after the move, undone, stays undone', () => {
		const editor = fresh()
		const north = editor.markers.addRegion({ kind: 'rect', x: 5, z: 5, width: 2, depth: 2 }, 'North')!
		editor.markers.addRegion({ kind: 'rect', x: 20, z: 20, width: 2, depth: 2 }, 'East')
		const road = editor.markers.addPath([{ x: 5, z: 30 }], 'road')!
		editor.markers.addPath([{ x: 30, z: 30 }], 'lane')
		const widths = () => editor.map.regions.map((region) => `${region.name}:${region.shape.kind === 'rect' && region.shape.width}`)
		editor.markers.moveMarker('regions', 0, 1)
		editor.markers.setRegionShape(north.id, { kind: 'rect', x: 5, z: 5, width: 6, depth: 6 })
		editor.markers.moveMarker('paths', 0, 1)
		editor.markers.setPath(road.id, { width: 5 })
		expect(widths()).toEqual(['East:2', 'North:6'])
		// the path's width, then its move, then the region's size, then its move: each taken back
		editor.undo()
		editor.undo()
		expect(editor.map.paths.map((path) => `${path.name}:${path.width}`)).toEqual(['road:2', 'lane:2'])
		editor.undo()
		expect(widths()).toEqual(['East:2', 'North:2'])
		editor.undo()
		expect(widths()).toEqual(['North:2', 'East:2'])
		// and done again, as they were
		for (let i = 0; i < 4; i++) editor.redo()
		expect(widths()).toEqual(['East:2', 'North:6'])
		expect(editor.map.paths.map((path) => `${path.name}:${path.width}`)).toEqual(['lane:2', 'road:5'])
	})

	it('moves a player to another seat with their objects; the seats keep their numbers', () => {
		const editor = fresh()
		editor.players.updatePlayer(1, { name: 'Red' })
		editor.players.updatePlayer(2, { name: 'Blue' })
		editor.players.updatePlayer(3, { name: 'Teal' })
		const footman = editor.objects.place('footman', 1, { x: 10, z: 10 })!
		const seats = () => editor.map.players.filter((player) => player.id >= 1 && player.id <= 3).map((player) => `${player.id}:${player.name}`)
		editor.players.movePlayer(0, 2)
		expect(seats()).toEqual(['1:Blue', '2:Teal', '3:Red'])
		expect(editor.map.objects.find((object) => object.id === footman.id)!.owner).toBe(3)
		editor.undo()
		expect(seats()).toEqual(['1:Red', '2:Blue', '3:Teal'])
		expect(editor.map.objects.find((object) => object.id === footman.id)!.owner).toBe(1)
	})
})
