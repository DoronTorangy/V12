/**
 * The editor's right-click menu by what is clicked (master plan OC1, `editor.contextMenus`), and the Inspector's
 * buttons a game adds for a kind (`editor.inspector.addActions`)
 */
import { describe, expect, it } from 'vitest'
import { ContextMenus, kindOfTarget } from '#editor/editor/contextMenus'
import { EditorInspector, type EditorSelected, selectedKinds } from '#editor/editor/inspector'

const nothing: EditorSelected = { objects: [], camps: [], regions: [], points: [], paths: [], doodads: [], lights: [], effects: [], decals: [] }

describe('the right-click menu by kind', () => {
	it('asks the providers of the kind clicked and of every kind, in their order, a line between each one’s', () => {
		const menus = new ContextMenus()
		menus.for('object', () => [{ label: 'Look at it' }, { label: 'Delete' }])
		menus.for('*', () => [{ label: 'Everyone’s' }], { order: 100 })
		const stop = menus.for(['object', 'doodad'], () => [{ label: 'Hide' }])
		menus.for('ground', () => [{ label: 'Paste here' }])
		menus.for('object', () => [], { order: -1 })
		const object = menus.itemsFor({ target: { object: 4 }, kind: kindOfTarget({ object: 4 }), ground: null })
		expect(object.map((item) => item.label)).toEqual(['Look at it', 'Delete', 'Hide', 'Everyone’s'])
		expect(object.map((item) => !!item.separator)).toEqual([false, false, true, true])
		expect(menus.itemsFor({ target: null, kind: kindOfTarget(null), ground: { x: 1, z: 1 } }).map((item) => item.label)).toEqual([
			'Paste here',
			'Everyone’s'
		])
		// a thing of a game's own kind goes by its kind's id
		expect(kindOfTarget({ thing: 2, kind: 'clearing' })).toBe('clearing')
		stop()
		expect(menus.itemsFor({ target: { doodad: 1 }, kind: 'doodad', ground: null }).map((item) => item.label)).toEqual(['Everyone’s'])
	})
})

describe('the Inspector’s buttons of a game’s', () => {
	it('are those of every kind something is selected of, each once, as they say when', () => {
		const inspector = new EditorInspector()
		const ran: string[] = []
		const stop = inspector.addActions(['object', 'doodad'], ['group', { label: 'Count', run: (selected) => ran.push(`${selected.objects.length}`) }])
		inspector.addActions('camp', [{ label: 'Wake', run: () => ran.push('wake'), when: (selected) => selected.camps.length === 1 }])
		const objects = { ...nothing, objects: [{ id: 1 }] as EditorSelected['objects'] }
		expect(selectedKinds(objects)).toEqual(new Set(['object']))
		const shown = inspector.actionsFor(objects)
		expect(shown.map((action) => (typeof action === 'string' ? action : action.label))).toEqual(['group', 'Count'])
		;(shown[1] as { run: (selected: EditorSelected) => void }).run(objects)
		expect(ran).toEqual(['1'])
		expect(inspector.actionsFor({ ...nothing, camps: [{ id: 1 }, { id: 2 }] as EditorSelected['camps'] })).toEqual([])
		expect(inspector.actionsFor({ ...nothing, camps: [{ id: 1 }] as EditorSelected['camps'] })).toHaveLength(1)
		stop()
		expect(inspector.actionsFor(objects)).toEqual([])
	})
})
