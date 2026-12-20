/** The editor history's small holes: changes to save read right after the oldest steps are let go of, and after a stroke that did nothing */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '@v12-engine/editor'
import { EditorMapFiles, type MapFilesHost } from '#editor/editor/parts/files'
import { editedGame } from './game'

const registry = createRegistry(editedGame())
const paint = (editor: MapEditor, tile: number) =>
	editor.run('Paint', () => {
		editor.history.layer('tiles')
		editor.map.tiles[0] = tile
	})
const filesOf = (editor: MapEditor) => new EditorMapFiles({ doc: editor } as MapFilesHost)

describe('whether the map has changes to save', () => {
	it('is so after the oldest steps are let go of and the rest undone', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), registry)
		editor.historyLimit = 3
		const files = filesOf(editor)
		files.saved()
		for (let i = 1; i <= 5; i++) paint(editor, i)
		files.changed()
		while (editor.canUndo) editor.undo()
		expect(editor.map.tiles[0]).toBe(2)
		expect(files.dirty).toBe(true)
		// and redone to the end, and back to nothing: still so
		while (editor.canRedo) editor.redo()
		expect(files.dirty).toBe(true)
	})

	it('is not so after a stroke that did nothing, but is after a change no step records', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), registry)
		const files = filesOf(editor)
		files.saved()
		editor.brushes.beginStroke('paint', { x: 4, z: 4 }, { radius: 3, strength: 4, tile: 0, scatter: 'tree', looks: [], variance: 0 })
		editor.brushes.endStroke()
		files.changed(true)
		expect(files.dirty).toBe(false)
		files.changed()
		expect(files.dirty).toBe(true)
	})
})
