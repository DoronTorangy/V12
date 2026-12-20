/**
 * The erode brush: what is steeper than the slope the land holds (`talus`) slides down to its foot, as scree, as fast
 * as the strength says; the land kept, as much of it; the same strokes make the same land; one step of the history
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

/** A map with a sharp spire in the middle, its steps 2 high a cell */
function spire() {
	const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry, undefined, { ids: 'inRow' })
	const vx = editor.map.width + 1
	for (let z = 0; z <= 32; z++)
		for (let x = 0; x <= 32; x++) editor.map.ground[z * vx + x] = 1 + Math.max(0, 8 - (Math.abs(x - 16) + Math.abs(z - 16)) * 2)
	return editor
}

const total = (ground: ArrayLike<number>) => Array.from(ground).reduce((sum, h) => sum + h, 0)
/** The steepest drop from a corner to one of its four neighbours, near the middle */
function steepest(editor: MapEditor): number {
	const vx = editor.map.width + 1
	let most = 0
	for (let z = 8; z <= 24; z++)
		for (let x = 8; x <= 24; x++)
			for (const [dx, dz] of [
				[1, 0],
				[0, 1]
			])
				most = Math.max(most, Math.abs(editor.map.ground[z * vx + x] - editor.map.ground[(z + dz) * vx + x + dx]))
	return most
}

/** A stroke held over the middle for so many steps */
function erode(editor: MapEditor, steps: number) {
	const options = { radius: 8, strength: 20, tile: 1, scatter: '', looks: [], variance: 0, softness: 0, talus: 0.5 }
	editor.brushes.beginStroke('erode', { x: 16, z: 16 }, options)
	for (let i = 0; i < steps; i++) editor.brushes.continueStroke({ x: 16, z: 16 }, 1 / 30)
	editor.brushes.endStroke()
}

describe('the erode brush', () => {
	it('brings what is steeper than the talus down toward it, the land kept', () => {
		const editor = spire()
		const before = total(editor.map.ground)
		expect(steepest(editor)).toBe(2)
		erode(editor, 300)
		expect(steepest(editor)).toBeLessThan(0.75)
		expect(Math.abs(total(editor.map.ground) - before)).toBeLessThan(1e-3)
		// the top came down, its foot came up
		expect(editor.map.ground[16 * 33 + 16]).toBeLessThan(9)
	})

	it('makes the same land of the same strokes, and is one step undone', () => {
		const a = spire()
		const b = spire()
		erode(a, 40)
		erode(b, 40)
		expect(Array.from(a.map.ground)).toEqual(Array.from(b.map.ground))
		a.undo()
		expect(Array.from(a.map.ground)).toEqual(Array.from(spire().map.ground))
	})
})
