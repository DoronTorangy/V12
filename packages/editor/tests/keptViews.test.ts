/**
 * The views kept on the keys 1 to 9 (ED2): Ctrl and a key keeps the view there, the key goes back to it; kept with
 * the map (`GameMap.editor.views`), listed in View › Views kept on keys, forgotten one by one or all at once
 */
import { createMap } from '@v12-engine/engine'
import type { CameraPose } from '@v12-engine/client'
import { Actions } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { editorActionsOf } from '#editor/editor/actions'
import type { EditorClient } from '#editor/editor/EditorClient'
import { EditorState } from '#editor/editor/map/editorData'
import { defaultMenus, entriesOf, EditorMenus, labelOf } from '#editor/editor/menus'
import { EditorFraming, type FramingHost } from '#editor/editor/parts/look'

/** The look part over a map, with a camera that is where it is told */
function lookOver() {
	const map = createMap({ width: 16, depth: 16, tileset: [] })
	let changes = 0
	const editorState = new EditorState({ map: () => map, changed: () => changes++, redraw: () => undefined })
	let pose: CameraPose = { x: 1, z: 2, distance: 30, yaw: 0, pitch: 0.9 }
	const said: string[] = []
	const camera = { pose: () => ({ ...pose }), setPose: (next: CameraPose) => (pose = { ...next }) }
	const look = new EditorFraming({ editorState, camera, say: (text: string) => void said.push(text) } as unknown as FramingHost)
	return { map, look, said, at: () => pose, moveTo: (next: Partial<CameraPose>) => (pose = { ...pose, ...next }), changes: () => changes }
}

describe('the views kept on keys', () => {
	it('keeps the view on a key with the map, goes back to it, and lists the keys in order', () => {
		const { map, look, at, moveTo, changes } = lookOver()
		expect(look.goToView(3)).toBe(false)
		look.keepView(3)
		moveTo({ x: 9, z: 9 })
		look.keepView(1)
		expect(changes()).toBe(2)
		expect(look.keptViews()).toEqual([1, 3])
		expect(look.goToView(3)).toBe(true)
		expect(at()).toMatchObject({ x: 1, z: 2 })
		// with the map, in its editor table: saved with it
		expect(Object.keys((map.editor as { views: object }).views).sort()).toEqual(['1', '3'])
	})

	it('forgets one, or all; none left, the map has no views', () => {
		const { map, look, said } = lookOver()
		look.keepView(2)
		look.keepView(5)
		look.forgetViews(2)
		expect(look.keptViews()).toEqual([5])
		expect(said.at(-1)).toBe('The view kept on 2 is forgotten')
		look.forgetViews()
		expect(look.keptViews()).toEqual([])
		expect(map.editor).toBeUndefined()
	})

	it('are listed in View: each going back to it on its key, and a line to forget them', () => {
		const views = [1, 4]
		const keys = new Actions<EditorClient>(editorActionsOf({}))
		const client = { keys, framing: { keptViews: () => views } } as unknown as EditorClient
		const view = new EditorMenus(defaultMenus()).list().find((menu) => menu.id === 'view')!
		const line = (typeof view.items === 'function' ? view.items(client) : view.items).find((each) => each.id === 'kept-views')!
		const lines = entriesOf(line, client)
		expect(lines.map((each) => [each.id, labelOf(each, client)])).toEqual([
			['view.go.1', 'The view on 1'],
			['view.go.4', 'The view on 4'],
			['forget-views', 'Forget the views kept on keys']
		])
		expect(lines.at(-1)!.disabled?.(client)).toBe(false)
		views.length = 0
		const none = entriesOf(line, client)
		expect(none[0]!.label).toMatch(/^None: (Ctrl|⌘) \+ 1 to 9 keeps one$/)
		expect(none.at(-1)!.disabled?.(client)).toBe(true)
	})
})
