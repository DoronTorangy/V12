/**
 * The selection's power tools (EQ4): a search by fields (`owner:2 type:footman tag:x kind:building name:gate`, each
 * held), what it finds on a map; inverting what is selected; a lasso's inside; selections kept with the map by a name
 * and a key, pruned of what is deleted (and put back with it on an undo), and given to no game
 */
import { createMap, createRegistry, type Rules, mapText, parseMap, withoutEditor } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { editorDataOf, EditorState } from '#editor/editor/map/editorData'
import { MapEditor } from '#editor/editor/MapEditor'
import { insideArea } from '#editor/editor/parts/picking'
import { parseSelectionQuery, queriedThing, selectionQueryMatches, thingsWhere } from '#editor/editor/selectionQuery'

const game: Rules = {
	id: 'query-test',
	name: 'Query',
	units: [
		{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8, ai: { tags: ['infantry'] } },
		{
			id: 'archer',
			name: 'Archer',
			kind: 'unit',
			radius: 0.5,
			stats: { health: 80, moveSpeed: 4 },
			sight: 8,
			attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 20 }]
		},
		{ id: 'tower', name: 'Tower', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 400 }, sight: 8 }
	],
	victory: null
}
const registry = createRegistry(game)

/** A map with two players' footmen and archers, a tower, a named region and a doodad */
function mapOf() {
	const editor = new MapEditor(createMap({ width: 32, depth: 32, tileset: [], players: 2 }), registry)
	const footman = editor.objects.place('footman', 1, { x: 4, z: 4 })!.id
	const theirs = editor.objects.place('footman', 2, { x: 8, z: 4 })!.id
	const archer = editor.objects.place('archer', 2, { x: 12, z: 4 })!.id
	const tower = editor.objects.place('tower', 2, { x: 20, z: 20 })!.id
	editor.names.setName({ object: tower }, 'Gate tower')
	const gate = editor.markers.addRegion({ kind: 'circle', x: 26, z: 6, radius: 2 }, 'gate')!.id
	const oak = editor.markers.addDoodad('trees/oak.glb', { x: 28, z: 28 })!.id
	return { editor, footman, theirs, archer, tower, gate, oak }
}

describe('a search by fields', () => {
	it('is read word by word: the fields it names, the rest words; nothing for words alone', () => {
		expect(parseSelectionQuery('footman')).toBeUndefined()
		expect(parseSelectionQuery('uses:footman')).toBeUndefined()
		expect(parseSelectionQuery('owner:2 Type:Footman tag:ranged big')).toEqual({
			owner: ['2'],
			type: ['footman'],
			kind: [],
			tag: ['ranged'],
			name: [],
			words: 'big'
		})
		// a field with nothing after it is a word
		expect(parseSelectionQuery('owner: kind:region')).toMatchObject({ kind: ['region'], words: 'owner:' })
	})

	it('finds what holds every field it says', () => {
		const { editor, footman, theirs, archer, tower, gate, oak } = mapOf()
		const find = (text: string) => thingsWhere(editor, registry, parseSelectionQuery(text)!)
		expect(find('type:footman')).toEqual([{ object: footman }, { object: theirs }])
		expect(find('owner:2 type:footman')).toEqual([{ object: theirs }])
		// a player by name too
		expect(find(`owner:${editor.map.players[1].name.replace(/\s+/g, '')} kind:unit`)).toEqual([{ object: theirs }, { object: archer }])
		// the game's tags and the kit's
		expect(find('tag:infantry')).toEqual([{ object: footman }, { object: theirs }])
		expect(find('tag:ranged')).toEqual([{ object: archer }])
		// a kind by its row of the Hierarchy, or its kind
		expect(find('kind:building')).toEqual([{ object: tower }])
		expect(find('kind:region')).toEqual([{ region: gate }])
		expect(find('kind:doodad')).toEqual([{ doodad: oak }])
		// words in a name: the tower's and the region's
		expect(find('name:gate')).toEqual([{ object: tower }, { region: gate }])
		expect(find('name:gate kind:region')).toEqual([{ region: gate }])
		// what has no owner is none of a player's
		expect(find('owner:2 kind:region')).toEqual([])
		// and what may not be picked is left out where asked
		expect(
			thingsWhere(editor, registry, parseSelectionQuery('type:footman')!, (target) => !('object' in target && target.object === footman))
		).toEqual([{ object: theirs }])
	})

	it('matches words of no field against what the Hierarchy calls a thing', () => {
		const { editor, archer } = mapOf()
		const thing = queriedThing(editor, registry, { object: archer })!
		expect(thing.types).toEqual(['archer', 'Archer'])
		expect(selectionQueryMatches(parseSelectionQuery('kind:unit archer')!, thing)).toBe(true)
		expect(selectionQueryMatches(parseSelectionQuery('kind:unit footman')!, thing)).toBe(false)
	})
})

describe('a lasso', () => {
	it('takes what is inside its corners, a box what is inside it', () => {
		// an L: the corner of it cut away is outside
		const lasso = [
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 4 },
			{ x: 4, y: 4 },
			{ x: 4, y: 10 },
			{ x: 0, y: 10 }
		]
		expect(insideArea(lasso, 2, 2)).toBe(true)
		expect(insideArea(lasso, 8, 2)).toBe(true)
		expect(insideArea(lasso, 2, 8)).toBe(true)
		expect(insideArea(lasso, 8, 8)).toBe(false)
		expect(insideArea(lasso, 12, 2)).toBe(false)
		expect(insideArea({ x: 0, y: 0, width: 10, height: 10 }, 8, 8)).toBe(true)
	})
})

describe('selections kept with the map', () => {
	it('are kept by a name and a key, in the place of one on that key, and forgotten', () => {
		const { editor, footman, theirs, archer } = mapOf()
		const state = new EditorState({ map: () => editor.map, changed: () => editor.changed(), redraw: () => undefined })
		const steps = editor.steps.undo.length
		const first = state.keepSelectionSet([{ object: footman }], { key: 1 })
		expect(first).toEqual({ name: 'Selection 1', key: 1, ids: [{ object: footman }] })
		state.keepSelectionSet([{ object: archer }], { name: 'Archers' })
		// kept on 1 again: the same name, what is selected now
		state.keepSelectionSet([{ object: theirs }], { key: 1 })
		expect(state.selectionSets()).toEqual([
			{ name: 'Selection 1', key: 1, ids: [{ object: theirs }] },
			{ name: 'Archers', ids: [{ object: archer }] }
		])
		// a key taken by another: it moves there, and the other keeps its name
		state.keepSelectionSet([{ object: archer }], { name: 'Archers', key: 1 })
		expect(state.selectionSet(1)!.name).toBe('Archers')
		expect(state.selectionSet('Selection 1')!.key).toBeUndefined()
		state.renameSelectionSet('Archers', 'Bows')
		expect(state.selectionSet(1)!.name).toBe('Bows')
		// not to the name of another
		state.renameSelectionSet('Bows', 'Selection 1')
		expect(state.selectionSet(1)!.name).toBe('Bows')
		// no step of the history, as the views
		expect(editor.steps.undo.length).toBe(steps)
		// saved with the map, and given to no game
		expect(editorDataOf(parseMap(JSON.parse(mapText(editor.map)))).selections).toEqual(state.selectionSets())
		expect(withoutEditor(editor.map).editor).toBeUndefined()
		state.forgetSelectionSet('Bows')
		state.forgetSelectionSet('Selection 1')
		expect(editor.map.editor).toBeUndefined()
	})

	it('let go of what is deleted, as part of the step: an undo puts it back in them', () => {
		const { editor, footman, theirs } = mapOf()
		const state = new EditorState({ map: () => editor.map, changed: () => editor.changed(), redraw: () => undefined })
		state.keepSelectionSet([{ object: footman }, { object: theirs }], { key: 2 })
		editor.objects.removeObjects([footman])
		expect(state.selectionSet(2)!.ids).toEqual([{ object: theirs }])
		editor.undo()
		expect(state.selectionSet(2)!.ids).toEqual([{ object: footman }, { object: theirs }])
	})
})
