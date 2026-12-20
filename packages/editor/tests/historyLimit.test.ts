/**
 * How many steps the history keeps is a setting (S22): 200 when nobody says, the oldest going first, and fewer than are
 * kept now lets go of those at once. Beside the steps, about how many bytes (RV53): steps that keep whole layers or
 * maps go first past it, the last one always kept
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const editorWith = (steps: number) => {
	const editor = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture), undefined, { ids: 'inRow' })
	for (let i = 0; i < steps; i++) editor.objects.place('soldier', 1, { x: 4 + i, z: 4 })
	return editor
}

describe('the history of a map', () => {
	it('keeps 200 steps when nobody says', () => {
		expect(editorWith(1).historyLimit).toBe(200)
	})

	it('keeps as many as it is set to, the oldest going first', () => {
		const editor = editorWith(0)
		editor.historyLimit = 3
		for (let i = 0; i < 5; i++) editor.objects.place('soldier', 1, { x: 4 + i, z: 4 })
		expect(editor.steps.undo).toHaveLength(3)
		// the three last are undone, the two before them stay
		for (let i = 0; i < 5; i++) editor.undo()
		expect(editor.map.objects).toHaveLength(2)
	})

	it('lets go of the steps past a limit set lower, at once', () => {
		const editor = editorWith(6)
		editor.historyLimit = 2
		expect(editor.steps.undo).toHaveLength(2)
		expect(editor.historyLimit).toBe(2)
	})

	it('keeps about 64 MB when nobody says, the oldest going first past it, the last always kept (RV53)', () => {
		const editor = new MapEditor(createMap({ width: 128, depth: 128 }), createRegistry(fixture), undefined, { ids: 'inRow' })
		expect(editor.historyBytes).toBe(64 * 1024 * 1024)
		// a step that changes all of the ground keeps its heights twice: 129 × 129 corners of 4 bytes, before and after
		const wholeGround = () => {
			editor.history.begin('Make new land')
			editor.history.layer('ground')
			editor.map.ground.fill(Math.random())
			editor.history.commit()
		}
		wholeGround()
		const one = 129 * 129 * 4 * 2
		expect(editor.history.bytes).toBe(one)
		editor.historyBytes = one * 3
		for (let i = 0; i < 5; i++) wholeGround()
		expect(editor.steps.undo).toHaveLength(3)
		expect(editor.history.bytes).toBe(one * 3)
		// lower than one step: the last is kept all the same
		editor.historyBytes = 0
		expect(editor.steps.undo).toHaveLength(1)
		// a step undone is still kept, for a redo; a new step lets go of it
		editor.undo()
		expect(editor.history.bytes).toBe(one)
		editor.objects.place('soldier', 1, { x: 4, z: 4 })
		expect(editor.history.bytes).toBeLessThan(2000)
	})
})
