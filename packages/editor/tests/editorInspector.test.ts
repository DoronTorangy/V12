/**
 * The Inspector is the game's to add to (S33d), as far as it is data: sections of a game's own go after the game's
 * fields, or before the part or the section they name; one with the id of a part of the editor's own stands in for
 * it; a part is left out, and brought back
 */
import { describe, expect, it } from 'vitest'
import { EditorInspector, INSPECTOR_SECTIONS, type InspectorSectionDef, selectedCount } from '#editor/editor/inspector'

const section = (id: string, more: Partial<InspectorSectionDef> = {}): InspectorSectionDef => ({ id, title: id, ...more })
const ids = (list: readonly InspectorSectionDef[]) => list.map((each) => each.id)
/** Where every section of the game's is drawn, by the part of the editor's own it goes before */
const places = (inspector: EditorInspector) =>
	Object.fromEntries(INSPECTOR_SECTIONS.map((part) => [part, ids(inspector.before(part))]).filter(([, list]) => list.length))

describe('the Inspector’s sections of a game’s own', () => {
	it('go after the game’s fields when they do not say, in the order they were added', () => {
		const inspector = new EditorInspector()
		inspector.add(section('td.road'))
		inspector.add(section('td.tower'))
		expect(places(inspector)).toEqual({ same: ['td.road', 'td.tower'] })
	})

	it('go before the part of the editor’s they name, or the section of the game’s, declared or as they are added', () => {
		const inspector = new EditorInspector()
		inspector.add(section('td.road'))
		inspector.add(section('td.cost', { before: 'starts' }))
		inspector.add(section('td.note'), { before: 'td.cost' })
		inspector.add(section('td.first', { before: 'object' }))
		expect(places(inspector)).toEqual({ object: ['td.first'], starts: ['td.note', 'td.cost'], same: ['td.road'] })
		// one that names what is not there goes where they go when nothing is said
		inspector.add(section('td.lost', { before: 'nothing' }))
		expect(places(inspector).same).toEqual(['td.road', 'td.lost'])
	})

	it('stand in for a part of the editor’s own by its id, which is then not drawn', () => {
		const inspector = new EditorInspector()
		expect(inspector.shows('buttons')).toBe(true)
		const takeOut = inspector.add(section('buttons'))
		expect(inspector.shows('buttons')).toBe(false)
		expect(inspector.inPlaceOf('buttons')?.id).toBe('buttons')
		// it is no section that goes before a part
		expect(places(inspector)).toEqual({})
		takeOut()
		expect(inspector.shows('buttons')).toBe(true)
		expect(inspector.inPlaceOf('buttons')).toBeUndefined()
	})

	it('are taken out; a part of the editor’s own is left out, and brought back', () => {
		let changes = 0
		const inspector = new EditorInspector(() => changes++)
		inspector.add(section('td.road'))
		inspector.add(section('td.road', { title: 'The road, again' }))
		expect(inspector.list()).toHaveLength(1)
		expect(inspector.list()[0].title).toBe('The road, again')
		inspector.remove('td.road')
		expect(inspector.list()).toEqual([])
		inspector.remove('prefab')
		expect(inspector.shows('prefab')).toBe(false)
		inspector.restore('prefab')
		expect(inspector.shows('prefab')).toBe(true)
		// what is neither a section nor a part changes nothing
		const before = changes
		inspector.remove('nothing')
		expect(changes).toBe(before)
		expect(changes).toBe(5)
	})

	it('are shown for what is selected: counted over every kind', () => {
		const none = { objects: [], camps: [], regions: [], points: [], paths: [], doodads: [], lights: [], effects: [], decals: [] }
		expect(selectedCount(none)).toBe(0)
		expect(selectedCount({ ...none, paths: [{ id: 1, name: 'road', points: [], width: 3 }] })).toBe(1)
		// things of the game's own kinds, of every kind
		expect(
			selectedCount({
				...none,
				'kind:td.clearings': [
					{ id: 1, x: 0, z: 0 },
					{ id: 2, x: 4, z: 4 }
				],
				'kind:lanes': [{ id: 1, x: 2, z: 2 }]
			})
		).toBe(3)
	})
})
