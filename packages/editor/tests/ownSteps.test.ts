/**
 * Steps of a game's own in the history (editor-panels E1): done now, undone and redone with the map's, joining a change
 * being made (one Ctrl+Z takes back both), folded with the step before by a merge key (a drag), cancelled with the
 * change, and said to whoever watches; one that throws on undo is said and the rest still are
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorHistory, type Operation, type OperationHow } from '#editor/editor/history'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const editorFor = () => new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture), undefined, { ids: 'inRow' })

/** A value a game keeps outside the map, and a step that sets it */
function counter(editor: MapEditor) {
	const own = { value: 0 }
	const set = (to: number, merge?: string) => {
		const was = own.value
		editor.step({ name: `Set to ${to}`, do: () => (own.value = to), undo: () => (own.value = was), merge })
	}
	return { own, set }
}

describe('steps of the game’s own', () => {
	it('are done now, undone and redone with the map’s, in order', () => {
		const editor = editorFor()
		const { own, set } = counter(editor)
		editor.objects.place('soldier', 1, { x: 4, z: 4 })
		set(1)
		set(2)
		expect(own.value).toBe(2)
		expect(editor.steps.undo).toEqual(['Set to 2', 'Set to 1', 'Place Soldier'])
		editor.undo()
		expect(own.value).toBe(1)
		editor.undo()
		expect(own.value).toBe(0)
		editor.undo()
		expect(editor.map.objects).toHaveLength(0)
		expect(editor.canUndo).toBe(false)
		editor.redo()
		editor.redo()
		expect(own.value).toBe(1)
		expect(editor.map.objects).toHaveLength(1)
		editor.redo()
		expect(own.value).toBe(2)
	})

	it('join the change being made: one step undoes the map’s change and the game’s', () => {
		const editor = editorFor()
		const { own, set } = counter(editor)
		editor.run('A wave and its spot', () => {
			editor.objects.place('soldier', 1, { x: 4, z: 4 })
			set(5)
			editor.objects.place('soldier', 1, { x: 6, z: 4 })
		})
		expect(editor.steps.undo).toEqual(['A wave and its spot'])
		editor.undo()
		expect(own.value).toBe(0)
		expect(editor.map.objects).toHaveLength(0)
		editor.redo()
		expect(own.value).toBe(5)
		expect(editor.map.objects).toHaveLength(2)
		// a change of nothing of the map, with a step of the game's: still a step
		editor.run('Only the game’s', () => set(6))
		expect(editor.steps.undo[0]).toBe('Only the game’s')
		editor.undo()
		expect(own.value).toBe(5)
	})

	it('are folded with the step before by a merge key: the first’s undo, the last’s do', () => {
		const editor = editorFor()
		const { own, set } = counter(editor)
		set(1, 'drag')
		set(2, 'drag')
		set(3, 'drag')
		expect(own.value).toBe(3)
		expect(editor.steps.undo).toEqual(['Set to 3'])
		editor.undo()
		expect(own.value).toBe(0)
		editor.redo()
		expect(own.value).toBe(3)
		// another key, or none, is a step of its own; and so is one after an undo
		set(4, 'other')
		set(5)
		expect(editor.steps.undo).toEqual(['Set to 5', 'Set to 4', 'Set to 3'])
		editor.undo()
		set(6, 'other')
		expect(editor.steps.undo).toEqual(['Set to 6', 'Set to 4', 'Set to 3'])
		editor.undo()
		expect(own.value).toBe(4)
	})

	it('are cancelled with the change being made, and said to whoever watches', () => {
		const editor = editorFor()
		const { own, set } = counter(editor)
		const heard: [string, OperationHow][] = []
		editor.onOperation((operation: Operation, how) => heard.push([operation.name, how]))
		editor.begin('Dropped')
		set(9)
		expect(own.value).toBe(9)
		editor.cancel()
		expect(own.value).toBe(0)
		expect(editor.steps.undo).toEqual([])
		set(1)
		editor.undo()
		editor.redo()
		expect(heard).toEqual([
			['Dropped', 'cancelled'],
			['Set to 1', 'done'],
			['Set to 1', 'undone'],
			['Set to 1', 'redone']
		])
	})

	it('one that throws on undo is said, and the rest are still taken back', () => {
		const editor = editorFor()
		const { own, set } = counter(editor)
		editor.run('Two', () => {
			set(1)
			editor.step({
				name: 'Bad',
				do: () => {},
				undo: () => {
					throw new Error('a mistake of the game')
				}
			})
			set(2)
		})
		expect(() => editor.undo()).not.toThrow()
		expect(own.value).toBe(0)
	})

	it('the editor’s history follows the map’s editor, and tells the editor of a change', () => {
		let editor = editorFor()
		let changes = 0
		const history = new EditorHistory(() => editor, {
			undo: (steps = 1) => void Array.from({ length: steps }, () => editor.undo()),
			redo: () => void editor.redo(),
			changed: () => changes++
		})
		const { own } = counter(editor)
		history.step({ name: 'One', do: () => (own.value = 1), undo: () => (own.value = 0) })
		expect(changes).toBe(1)
		expect(history.names.undo).toEqual(['One'])
		history.undo()
		expect(own.value).toBe(0)
		// another map opened: its editor is another, with a history of its own
		editor = editorFor()
		expect(history.canUndo).toBe(false)
		expect(history.canRedo).toBe(false)
		counter(editor).set(2)
		expect(history.names.undo).toEqual(['Set to 2'])
	})
})
