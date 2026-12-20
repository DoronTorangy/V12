/**
 * How the editor's operations end (design review D16): what one made, or why it did not, given back for code to read
 * and said on the status line only where the person asked (`said`)
 */
import { createMap, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorData } from '#editor/editor/data'
import { done, EditorError, refused, whyOf } from '#editor/editor/result'
import { editedGame } from './game'

describe("the editor's results", () => {
	it('are what was made, or why not, in words', () => {
		expect(done()).toEqual({ ok: true, value: undefined })
		expect(done(3)).toEqual({ ok: true, value: 3 })
		expect(refused('There is a prefab gate already')).toEqual({ ok: false, why: 'There is a prefab gate already' })
		expect(whyOf(new Error('No room'))).toBe('No room')
		expect(new EditorError('no such prefab')).toBeInstanceOf(Error)
		expect(new EditorError('no such prefab').name).toBe('EditorError')
	})

	it('are given back by the operations, which say nothing of a refusal themselves', () => {
		const registry = createRegistry(editedGame())
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const data = new EditorData({ registry, changed: () => undefined, game: () => undefined } as never)
		const refusal = data.set('units', 'tower', 'no.such.field', 1)
		expect(refusal.ok).toBe(false)
		if (!refusal.ok) expect(refusal.why).toMatch(/cannot be changed/)
		// a name that is taken: refused by the map's editor with why
		editor.markers.addPoint({ x: 4, z: 4 }, 0, 'gate')
		const point = editor.markers.addPoint({ x: 8, z: 4 }, 0, 'other')!
		expect(editor.names.setName({ point: point.id }, 'gate')).toMatch(/name of something else/)
	})
})
