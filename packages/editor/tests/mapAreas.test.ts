/**
 * The map editor as a document with its areas (D1): each area a plain class made with the document and the areas it
 * takes, and areas of a game's own added by id (`MapEditorOptions.areas`, `addArea`), found typed (`area(id)`, by
 * declaration merging into `MapEditorAreas`), and taken away
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, MAP_NEUTRAL } from '@v12-engine/engine'
import { type MapAreaDef, MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** A game's own area: the waves of a tower defence, kept in the map's data, each a step of the history */
class WavesArea {
	constructor(private readonly editor: MapEditor) {}

	get count(): number {
		return (this.editor.map.data['td.waves'] as number | undefined) ?? 0
	}

	add(): void {
		this.editor.info.setData('td.waves', this.count + 1)
	}

	/** What stands on the map, through another area: how far a wave has to walk past it */
	blockers(): number {
		return this.editor.map.objects.length
	}
}

declare module '#editor/editor/MapEditor' {
	interface MapEditorAreas {
		'td.waves': WavesArea
	}
}

const registry = createRegistry(editedGame())
const waves: MapAreaDef<WavesArea> = { id: 'td.waves', make: (editor) => new WavesArea(editor) }

describe('the map editor’s areas', () => {
	it('are the editor’s own, each made with what it takes', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), registry, undefined, { ids: 'inRow' })
		const tower = editor.objects.place('tower', MAP_NEUTRAL, { x: 4, z: 4 })!
		expect(tower).toBeDefined()
		// many things at once, prefabs and the brushes are areas as the rest are, over the same map and history
		editor.batch.copy({ objects: [tower.id] })
		expect(editor.prefabs.prefabInstances()).toEqual([])
		expect(editor.brushes.stroking).toBe(false)
		editor.undo()
		expect(editor.map.objects).toHaveLength(0)
	})

	it('of a game’s own are made with the editor, found by their id, typed, and taken away', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), registry, undefined, { areas: [waves] })
		// typed by the game's declaration: no cast
		const area: WavesArea = editor.area('td.waves')
		area.add()
		area.add()
		expect(area.count).toBe(2)
		// its steps are the map's: undone with the rest
		editor.undo()
		expect(editor.area('td.waves').count).toBe(1)
		editor.objects.place('tower', MAP_NEUTRAL, { x: 4, z: 4 })
		expect(area.blockers()).toBe(1)
		expect(editor.hasArea('td.waves')).toBe(true)
		// one of an id there is already is an error, as one there is none of
		expect(() => editor.addArea(waves)).toThrow(/td.waves already/)
		expect(() => editor.area('td.roads')).toThrow(/no area called td.roads/)
		editor.removeArea('td.waves')
		expect(editor.hasArea('td.waves')).toBe(false)
		// added to an editor there is, and taken away by what adding it gave back
		const takeAway = editor.addArea(waves)
		expect(editor.area('td.waves')).toBeInstanceOf(WavesArea)
		takeAway()
		expect(editor.hasArea('td.waves')).toBe(false)
	})

	it('stay when another map is opened in the place of the map: the editor and its terrain are the same, the map another', () => {
		const first = createMap({ width: 16, depth: 16 })
		const editor = new MapEditor(first, registry, undefined, { ids: 'inRow', areas: [waves] })
		const { terrain } = editor
		const heard: string[] = []
		editor.onOperation((operation, how) => heard.push(`${operation.name} ${how}`))
		const tower = editor.objects.place('tower', MAP_NEUTRAL, { x: 4, z: 4 })!
		editor.area('td.waves').add()
		editor.brushes.beginStroke('raise', { x: 8, z: 8 }, { radius: 2, strength: 4, tile: 0, scatter: '', looks: [], variance: 0 })
		const before = editor.area('td.waves')
		editor.historyLimit = 7

		const second = createMap({ width: 24, depth: 20 })
		editor.open(second)
		expect(editor.map).toBe(second)
		expect(editor.terrain).toBe(terrain)
		expect([terrain.width, terrain.depth]).toEqual([24, 20])
		// the map before is left as it was, for whoever kept it (the prefab's stage comes back to it)
		expect(first.objects.map((object) => object.id)).toEqual([tower.id])
		// a history of its own, as long as before, heard as before; the stroke going on let go of
		expect(editor.steps).toEqual({ undo: [], redo: [] })
		expect(editor.historyLimit).toBe(7)
		expect(editor.brushes.stroking).toBe(false)
		// ids from the map's own, and the game's area made again for it
		const placed = editor.objects.place('tower', MAP_NEUTRAL, { x: 4, z: 4 })!
		expect(placed.id).toBe(1)
		expect(editor.area('td.waves')).not.toBe(before)
		expect(editor.area('td.waves').count).toBe(0)
		editor.undo()
		expect(editor.map.objects).toHaveLength(0)
		expect(heard.slice(-2)).toEqual(['Place Tower done', 'Place Tower undone'])
	})
})
