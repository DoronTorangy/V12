/**
 * The map's objectives in the editor (campaign plan EQ3): added, changed, moved and taken away in the map's data, each
 * a step of the history; their words in the view's, the quest log they make, and whether the game gives them
 */
import { checkMapObjectives, createMap, createRegistry, type Rules, mapObjectives, mapObjectivesOf } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorObjectives, type ObjectivesHost } from '#editor/editor/parts/objectives'

const game: Rules = { id: 'objectives-test', name: 'Objectives', units: [], packs: [mapObjectives()], victory: null }

/** The objectives part over a map's editor, with the view's words for one key */
function objectivesOver(doc: MapEditor, registry = createRegistry(game)) {
	const host = {
		get map() {
			return doc.map
		},
		registry,
		view: { hud: { messages: { 'obj.raze': 'Burn the camp', 'obj.raze.more': 'Its tents, its tower' } } },
		edit: (action: (editor: MapEditor) => void, name?: string) => (name ? doc.run(name, () => action(doc)) : action(doc))
	}
	return new EditorObjectives(host as unknown as ObjectivesHost)
}

describe('the map’s objectives in the editor', () => {
	it('are added, changed, moved and taken away in the map’s data, each a step', () => {
		const doc = new MapEditor(createMap({ width: 32, depth: 32, tileset: [] }), createRegistry(game))
		const objectives = objectivesOver(doc)
		expect(objectives.given()).toBe(true)
		expect(objectives.list()).toEqual([])
		const steps = doc.steps.undo.length
		expect(objectives.add()).toBe(0)
		expect(objectives.add({ id: 'm.hall', text: 'Keep the hall', at: 'rule' })).toBe(1)
		expect(objectives.add()).toBe(2)
		expect(objectives.list().map((objective) => objective.id)).toEqual(['objective.1', 'm.hall', 'objective.3'])
		objectives.set('objective.1', { id: 'm.raze', text: 'obj.raze', detail: 'obj.raze.more', required: false })
		objectives.set(2, { detail: '' })
		objectives.move(0, 2)
		objectives.remove('objective.3')
		expect(doc.steps.undo.length).toBe(steps + 6)
		// as the map keeps them: what is at its default left out
		expect(doc.map.data.objectives).toEqual([
			{ id: 'm.hall', text: 'Keep the hall', at: 'rule' },
			{ id: 'm.raze', text: 'obj.raze', detail: 'obj.raze.more', required: false, at: 'start' }
		])
		expect(mapObjectivesOf(doc.map).map((objective) => objective.id)).toEqual(['m.hall', 'm.raze'])
		expect(checkMapObjectives(doc.map)).toEqual([])
		// in the view's words, as the quest log shows them
		expect(objectives.words('obj.raze')).toBe('Burn the camp')
		expect(objectives.words('Keep the hall')).toBe('Keep the hall')
		expect(objectives.questLog()).toEqual([
			{ id: 'm.hall', text: 'Keep the hall', required: true, status: 'open' },
			{ id: 'm.raze', text: 'Burn the camp', required: false, status: 'open', detail: 'Its tents, its tower' }
		])
		doc.undo()
		expect(objectives.list().map((objective) => objective.id)).toEqual(['m.hall', 'objective.3', 'm.raze'])
		objectives.remove(0)
		objectives.remove(0)
		objectives.remove(0)
		// none left: the key goes
		expect('objectives' in doc.map.data).toBe(false)
	})

	it('keep what a file says that is no objective, for the checks to say and the panel to mend', () => {
		const map = createMap({ width: 32, depth: 32, tileset: [] })
		map.data.objectives = [{ text: 'no id' }, { id: 'm.twice', text: { key: 'obj.wave', params: { wave: 3 } } }, { id: 'm.twice' }]
		const doc = new MapEditor(map, createRegistry(game))
		const objectives = objectivesOver(doc)
		expect(objectives.list()).toEqual([
			{ id: '', text: 'no id', at: 'start' },
			{ id: 'm.twice', text: { key: 'obj.wave', params: { wave: 3 } }, at: 'start' },
			{ id: 'm.twice', text: '', at: 'start' }
		])
		expect(checkMapObjectives(doc.map).map((problem) => problem.rule)).toEqual(['objective-id', 'objective-id', 'objective-text'])
		objectives.set(0, { id: 'm.first' })
		objectives.set(2, { id: 'm.third', text: 'Hold' })
		expect(checkMapObjectives(doc.map)).toEqual([])
		expect(objectives.questLog()[1].text).toBe('obj.wave')
	})

	it('are given by a game with the map objectives pack alone', () => {
		const doc = new MapEditor(createMap({ width: 32, depth: 32, tileset: [] }), createRegistry(game))
		expect(objectivesOver(doc, createRegistry({ ...game, packs: [] })).given()).toBe(false)
	})
})
