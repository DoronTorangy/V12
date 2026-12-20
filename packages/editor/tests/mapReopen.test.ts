/** A map opened over another (a prefab's stage) and the first back again: its history is the one it had */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '@v12-engine/editor'
import { EditorMapFiles, type MapFilesHost } from '#editor/editor/parts/files'
import { editedGame } from './game'

const registry = createRegistry(editedGame())
const paint = (editor: MapEditor, name: string, tile: number) =>
	editor.run(name, () => {
		editor.history.layer('tiles')
		editor.map.tiles[0] = tile
	})

describe('a map opened back over another', () => {
	it('keeps its steps, and what was done on the other is not among them', () => {
		const first = createMap({ width: 16, depth: 16 })
		const editor = new MapEditor(first, registry)
		paint(editor, 'First', 1)
		paint(editor, 'Second', 2)
		const kept = editor.history
		editor.open(createMap({ width: 16, depth: 16 }))
		expect(editor.canUndo).toBe(false)
		paint(editor, 'Stage', 3)
		editor.open(first, kept)
		expect(editor.steps.undo).toEqual(['Second', 'First'])
		editor.undo()
		expect(first.tiles[0]).toBe(1)
		editor.undo()
		expect(first.tiles[0]).toBe(0)
		editor.redo()
		expect(first.tiles[0]).toBe(1)
	})

	it('is as saved or not as it was, undone back to the save too', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), registry)
		const files = new EditorMapFiles({ doc: editor } as MapFilesHost)
		paint(editor, 'First', 1)
		files.changed()
		files.saved()
		paint(editor, 'Second', 2)
		files.changed()
		expect(files.dirty).toBe(true)
		const mark = files.mark()
		files.opened(false)
		expect(files.dirty).toBe(false)
		files.restore(mark)
		expect(files.dirty).toBe(true)
		editor.undo()
		expect(files.dirty).toBe(false)
	})
})
