/**
 * A road carved along a path of the map (`brushes.carvePath`): the land under it smooth along it and level across it,
 * eased into the land around over its bank, left alone beyond; one step of the history; paint where asked
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

/** A map of rough land: bumps every corner, a slope along x */
function rough() {
	const editor = new MapEditor(createMap({ width: 48, depth: 48 }), registry, undefined, { ids: 'inRow' })
	const vx = editor.map.width + 1
	for (let z = 0; z <= editor.map.depth; z++)
		for (let x = 0; x <= editor.map.width; x++) editor.map.ground[z * vx + x] = 1 + x * 0.05 + (((x * 7 + z * 13) % 5) - 2) * 0.4
	return editor
}

const heightAt = (editor: MapEditor, x: number, z: number) => editor.map.ground[z * (editor.map.width + 1) + x]

describe('a road carved along a path', () => {
	it('is level across and smooth along, eased into the land around, and the land beyond as it was', () => {
		const editor = rough()
		const road = editor.markers.addPath([
			{ x: 8, z: 20 },
			{ x: 40, z: 20 }
		])!
		editor.markers.setPath(road.id, { width: 4 })
		const before = Float32Array.from(editor.map.ground)
		expect(editor.brushes.carvePath(road.id, { bank: 2, smooth: 4 })).toBe(true)
		// across the road: one height
		for (const x of [12, 20, 30]) {
			const across = [19, 20, 21].map((z) => heightAt(editor, x, z))
			expect(Math.max(...across) - Math.min(...across)).toBeLessThan(0.05)
		}
		// along it: no bump from corner to corner bigger than the slope gives, the land's bumps gone
		for (let x = 12; x < 36; x++) expect(Math.abs(heightAt(editor, x + 1, 20) - heightAt(editor, x, 20))).toBeLessThan(0.15)
		// beyond the road and its bank: untouched
		expect(heightAt(editor, 20, 10)).toBe(before[10 * 49 + 20])
		expect(heightAt(editor, 20, 30)).toBe(before[30 * 49 + 20])
	})

	it('is one step undone, and paints its cells where a tile is given', () => {
		const editor = rough()
		const road = editor.markers.addPath([
			{ x: 8, z: 8 },
			{ x: 30, z: 30 }
		])!
		const before = Float32Array.from(editor.map.ground)
		const tiles = Uint8Array.from(editor.map.tiles)
		editor.brushes.carvePath(road.id, { tile: 2 })
		expect(editor.map.tiles[19 * 48 + 19]).toBe(2)
		expect(Array.from(editor.map.ground)).not.toEqual(Array.from(before))
		editor.undo()
		expect(Array.from(editor.map.ground)).toEqual(Array.from(before))
		expect(Array.from(editor.map.tiles)).toEqual(Array.from(tiles))
	})

	it('is nothing for a path the map has not', () => {
		expect(rough().brushes.carvePath(999)).toBe(false)
	})
})
