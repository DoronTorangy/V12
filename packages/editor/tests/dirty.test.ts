/**
 * Whether the map has changes to save (`mapFiles.dirty`): read from where the history stands against where it stood at
 * the last save, and from the changes no step records. An edit is a change; undone back to the save it is none, redone
 * it is again; a save, or another map opened, is none; a game's own step counts as the map's do; a draft taken up, or
 * the files the map brings, are changes until the map is saved
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { pageRuntime } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorMapFiles } from '#editor/editor/parts/files'

const game: Rules = {
	id: 'dirty-test',
	name: 'Dirty',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)

/** The map's files over a map editor, told of every change as the editor tells them (`editor.changed()`) */
function filesOver() {
	const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
	const files = new EditorMapFiles({ doc: editor, runtime: pageRuntime } as never)
	files.saved()
	const place = (x: number) => {
		const made = editor.objects.place('footman', 1, { x, z: 2 })!
		files.changed()
		return made
	}
	const undo = () => {
		editor.undo()
		files.changed()
	}
	const redo = () => {
		editor.redo()
		files.changed()
	}
	return { editor, files, place, undo, redo }
}

describe('whether the map has changes to save', () => {
	it('is so after an edit, not once it is undone back to the save, and so again when it is redone', () => {
		const { files, place, undo, redo } = filesOver()
		expect(files.dirty).toBe(false)
		place(2)
		expect(files.dirty).toBe(true)
		undo()
		expect(files.dirty).toBe(false)
		redo()
		expect(files.dirty).toBe(true)
	})

	it('is not after a save, and so after undoing past it as after an edit since', () => {
		const { files, place, undo } = filesOver()
		place(2)
		place(4)
		files.saved()
		expect(files.dirty).toBe(false)
		undo()
		expect(files.dirty).toBe(true)
		place(6)
		expect(files.dirty).toBe(true)
		// the step saved at is gone for good: no undo comes back to it
		undo()
		expect(files.dirty).toBe(true)
	})

	it('is not for a map opened from a file or the browser, and is for a new one of neither', () => {
		const { files, place } = filesOver()
		place(2)
		files.opened(false)
		expect(files.dirty).toBe(false)
		files.opened(true)
		expect(files.dirty).toBe(true)
	})

	it('counts a step of the game’s own (a wave, a tuned effect) as one of the map’s, undone back to the save as well', () => {
		const { editor, files, undo } = filesOver()
		let waves = 1
		editor.step({ name: 'Set waves', do: () => (waves = 2), undo: () => (waves = 1) })
		files.changed()
		expect(waves).toBe(2)
		expect(files.dirty).toBe(true)
		undo()
		expect(waves).toBe(1)
		expect(files.dirty).toBe(false)
	})

	it('counts a step merged into the last (a slider dragged) as a change, though the history has no step more', () => {
		const { editor, files } = filesOver()
		let value = 0
		editor.step({ name: 'Set speed', do: () => (value = 1), undo: () => (value = 0), merge: 'speed' })
		files.changed()
		files.saved()
		editor.step({ name: 'Set speed', do: () => (value = 2), undo: () => (value = 0), merge: 'speed' })
		files.changed()
		expect(value).toBe(2)
		expect(files.dirty).toBe(true)
	})

	it('keeps a change no step records (a draft taken up, a file the map brings) until the map is saved, whatever is undone', () => {
		const { files, place, undo } = filesOver()
		files.changedUnrecorded()
		expect(files.dirty).toBe(true)
		place(2)
		undo()
		expect(files.dirty).toBe(true)
		files.saved()
		expect(files.dirty).toBe(false)
	})

	it('takes a change told with no step made since (a stroke in the middle, a field of no step) as one no step records', () => {
		const { files } = filesOver()
		files.changed()
		expect(files.dirty).toBe(true)
	})
})

describe('the drafts of a map (RV101)', () => {
	it('are kept by which map it is: its file, its place in the browser, or a key of its own for a new one', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const host = { doc: editor, runtime: pageRuntime, file: undefined as string | undefined, mapId: undefined as string | undefined }
		const files = new EditorMapFiles(host as never)
		const fresh = files.draftKey
		expect(fresh).toMatch(/^new:/)
		// another new map: another key, so that two tabs of new maps keep a draft each
		files.opened(true)
		expect(files.draftKey).toMatch(/^new:/)
		expect(files.draftKey).not.toBe(fresh)
		// kept as it was while a prefab's stage is open in its place, and back
		const mark = files.mark()
		files.opened(false)
		files.restore(mark)
		expect(files.draftKey).toBe(`new:${mark.fresh}`)
		host.mapId = 'abc'
		expect(files.draftKey).toBe('kept:abc')
		host.file = 'north'
		expect(files.draftKey).toBe('file:north')
	})

	it('are taken up or thrown away one at a time, the others still offered', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const north = { key: 'file:north', name: 'North', map: {}, at: 2 }
		const south = { key: 'file:south', name: 'South', map: {}, at: 1 }
		const host = { doc: editor, runtime: pageRuntime, game: 'dirty-test', drafts: [north, south], changes: { mark: () => undefined } }
		const files = new EditorMapFiles(host as never)
		files.takeDraft(north, false)
		expect(host.drafts).toEqual([south])
	})
})
