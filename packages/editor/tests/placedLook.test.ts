/**
 * What stands on the map in its look (design review D7): the sounds and the places of the mist, the weather and the
 * cloud layer have ids and are collections, as the lights and the effects are: addressed by id however the others
 * come and go, copied and pasted, moved with the rest, named, and each change one step that undo takes back
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

const editorFor = () =>
	new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry({ id: 'look', name: 'Look', units: [], abilities: [] } as Rules))

describe('what stands on the map in its look', () => {
	it('is found by its id, not by where it is in its list: taking an earlier one away leaves the rest as they are named', () => {
		const editor = editorFor()
		const first = editor.look.add('sounds', { sound: 'river', x: 10, z: 10, reach: 6, volume: 0.8 })
		const second = editor.look.add('sounds', { sound: 'forge', x: 20, z: 10, reach: 6, volume: 0.8 })
		expect([first.id, second.id]).toEqual([1, 2])
		editor.look.remove('sounds', [first.id])
		expect(editor.look.item('sounds', second.id)?.sound).toBe('forge')
		editor.look.set('sounds', second.id, { volume: 0.3 })
		expect(editor.look.items('sounds')).toEqual([{ id: 2, sound: 'forge', x: 20, z: 10, reach: 6, volume: 0.3 }])
		// a step each, taken back one by one, the first back with its own id
		editor.undo()
		editor.undo()
		expect(editor.look.items('sounds').map((sound) => [sound.id, sound.volume])).toEqual([
			[1, 0.8],
			[2, 0.8]
		])
	})

	it('is copied and pasted, moved with the rest and named, as every kind on the map is', () => {
		const editor = editorFor()
		const sound = editor.look.add('sounds', { sound: 'river', x: 10, z: 10, reach: 6, volume: 0.8 })
		const mist = editor.look.add('mistAreas', { shape: { kind: 'circle', x: 14, z: 10, radius: 2 }, density: 0.5 })
		const clip = editor.batch.copy({ sounds: [sound.id], mistAreas: [mist.id] })
		const made = editor.batch.paste(clip, { x: 40, z: 40 })
		expect(made.sounds).toHaveLength(1)
		expect(made.mistAreas).toHaveLength(1)
		const pasted = editor.look.item('mistAreas', made.mistAreas![0])!
		expect(pasted.shape).toMatchObject({ kind: 'circle', x: 42, z: 40, radius: 2 })
		// moved together, as one step
		editor.batch.transformMarkers(editor.batch.markersOf({ sounds: [sound.id], mistAreas: [mist.id] }), { x: 12, z: 10 }, { dx: 5 })
		expect(editor.look.item('sounds', sound.id)).toMatchObject({ x: 15, z: 10 })
		expect(editor.look.item('mistAreas', mist.id)!.shape).toMatchObject({ x: 19, z: 10 })
		// named, and found by its name
		expect(editor.names.setName({ mistArea: mist.id }, 'fen')).toBeNull()
		expect(editor.names.all().get('fen')).toEqual({ mistArea: mist.id })
	})

	it('makes the part of the look it is in where there was none, and the step that did takes that back too', () => {
		const editor = editorFor()
		const place = editor.look.add('weatherAreas', { shape: { kind: 'rect', x: 10, z: 10, width: 4, depth: 4 } })
		expect(editor.map.environment?.weather).toEqual({ kind: 'rain', amount: 0.5, areas: [place] })
		editor.undo()
		expect(editor.map.environment).toBeUndefined()
		editor.redo()
		expect(editor.look.weatherAreas).toHaveLength(1)
		// the cloud layer: one with no patches left is all over the map, and stays
		editor.look.add('cloudPatches', { shape: { kind: 'circle', x: 30, z: 30, radius: 3 } })
		editor.look.remove('cloudPatches', [1])
		expect(editor.map.environment?.cloudLayer).toEqual({})
	})
})
