/** Painting by height and slope (MF6): bands applied once or kept live as the ground is shaped, one step of the history each */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '@v12-engine/editor'
import type { BrushOptions } from '#editor/editor/MapEditor'
import { editedGame } from './game'

const registry = createRegistry(editedGame())
const brush: BrushOptions = { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }
const editorFor = (size = 32) => new MapEditor(createMap({ width: size, depth: size }), registry)
const indexOf = (editor: MapEditor, id: string) => editor.map.tileset.indexOf(id) + 1
const tileAt = (editor: MapEditor, x: number, z: number) => editor.map.tiles[z * editor.map.width + x]

/** A stroke of paint of the brush, held at one place */
function hold(editor: MapEditor, tool: 'paint', at: { x: number; z: number }, tile: number): void {
	editor.brushes.beginStroke(tool, at, { ...brush, tile })
	for (let t = 0; t < 30; t++) editor.brushes.continueStroke(at, 1 / 30)
	editor.brushes.endStroke()
}

/** A hill in the middle of a flat map: low at the edge, high and steep between */
function hill(editor: MapEditor): void {
	editor.brushes.beginStroke('raise', { x: 16, z: 16 }, { ...brush, radius: 7, strength: 6 })
	for (let t = 0; t < 90; t++) editor.brushes.continueStroke({ x: 16, z: 16 }, 1 / 30)
	editor.brushes.endStroke()
}

describe('the terrain rule', () => {
	it('has no bands, and is not live, on a map that has none', () => {
		expect(editorFor().terrainRules.rules()).toEqual({ bands: [] })
	})

	it('paints the cells by their height and slope, the first band that holds first, and leaves the others', () => {
		const editor = editorFor()
		hill(editor)
		const height = (x: number, z: number) => editor.terrain.heightAt(x + 0.5, z + 0.5)
		const slope = (x: number, z: number) => (editor.terrain.slopeAt(x + 0.5, z + 0.5) * 180) / Math.PI
		expect(height(16, 16)).toBeGreaterThan(1)
		expect(slope(12, 16)).toBeGreaterThan(10)
		// painted by hand first: a cell no band holds of must keep it
		editor.map.tiles[0] = indexOf(editor, 'dirt') || 2
		const before = editor.map.tiles[0]
		editor.terrainRules.set({
			bands: [
				{ tile: 'snow', heightFrom: height(16, 16) - 0.2 },
				{ tile: 'rock', slopeFrom: 10 },
				{ tile: 'grass', heightTo: height(30, 30) + 0.1, slopeTo: 3 }
			]
		})
		const changed = editor.terrainRules.apply()
		expect(changed).toBeGreaterThan(0)
		expect(tileAt(editor, 16, 16)).toBe(indexOf(editor, 'snow'))
		expect(tileAt(editor, 12, 16)).toBe(indexOf(editor, 'rock'))
		expect(tileAt(editor, 30, 30)).toBe(indexOf(editor, 'grass'))
		// (the corner is flat and low: grass held there, over what was painted by hand)
		expect(editor.map.tiles[0]).not.toBe(before)
		// a band of a tile the map has not leaves its cells alone
		const none = editor.terrainRules.apply('x', [{ tile: 'no-such-tile' }])
		expect(none).toBe(0)
	})

	it('is one step of the history, taken back whole', () => {
		const editor = editorFor()
		hill(editor)
		const painted = Array.from(editor.map.tiles)
		editor.terrainRules.set({ bands: [{ tile: 'rock', slopeFrom: 10 }] })
		editor.terrainRules.apply()
		expect(editor.steps.undo[0]).toBe('Paint by height and slope')
		expect(Array.from(editor.map.tiles)).not.toEqual(painted)
		editor.undo()
		expect(Array.from(editor.map.tiles)).toEqual(painted)
		// and the same paint again changes nothing, so leaves no step
		editor.terrainRules.apply()
		const steps = editor.steps.undo.length
		expect(editor.terrainRules.apply()).toBe(0)
		expect(editor.steps.undo.length).toBe(steps)
	})

	it('is kept with the map, and not a step of the history', () => {
		const editor = editorFor()
		const steps = editor.steps.undo.length
		editor.terrainRules.set({ bands: [{ tile: 'rock', slopeFrom: 10, heightFrom: Number.NaN }], live: true })
		expect(editor.steps.undo.length).toBe(steps)
		// (a limit that is no number is no limit)
		expect(editor.terrainRules.rules()).toEqual({ bands: [{ tile: 'rock', slopeFrom: 10 }], live: true })
		expect(JSON.parse(JSON.stringify(editor.map.editor)).terrainRules.live).toBe(true)
		editor.terrainRules.set({ bands: [] })
		expect(editor.map.editor).toBeUndefined()
	})

	it('kept live, repaints after the ground is shaped, and only then', () => {
		const editor = editorFor()
		editor.terrainRules.set({
			bands: [
				{ tile: 'rock', slopeFrom: 10 },
				{ tile: 'grass', slopeTo: 3 }
			],
			live: true
		})
		// flat: all grass at once
		expect(tileAt(editor, 16, 16)).toBe(indexOf(editor, 'grass'))
		const base = editor.steps.undo.length
		const flat = editor.terrain.heightAt(16.5, 16.5)
		hill(editor)
		expect(tileAt(editor, 16, 16)).toBe(indexOf(editor, 'grass'))
		expect(tileAt(editor, 12, 16)).toBe(indexOf(editor, 'rock'))
		// the stroke and then the repaint after it
		expect(editor.steps.undo.slice(0, 2)[0]).toBe('Repaint by the rules')
		expect(editor.steps.undo.length).toBe(base + 2)
		// painting by hand does not repaint: it is one step, and the rule is not run after it
		hold(editor, 'paint', { x: 28, z: 28 }, indexOf(editor, 'snow'))
		expect(tileAt(editor, 28, 28)).toBe(indexOf(editor, 'snow'))
		expect(editor.steps.undo.length).toBe(base + 3)
		editor.undo()
		// undone, the repaint goes and then the hill, and the ground and the paint are as they were
		editor.undo()
		editor.undo()
		expect(editor.terrain.heightAt(16.5, 16.5)).toBeCloseTo(flat)
		expect(tileAt(editor, 12, 16)).toBe(indexOf(editor, 'grass'))
	})

	it('stops repainting once it is not kept live', () => {
		const editor = editorFor()
		editor.terrainRules.set({ bands: [{ tile: 'rock', slopeFrom: 10 }], live: true })
		editor.terrainRules.set({ bands: [{ tile: 'rock', slopeFrom: 10 }] })
		hill(editor)
		expect(tileAt(editor, 12, 16)).toBe(0)
	})
})
