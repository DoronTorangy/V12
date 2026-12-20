/**
 * The map's lights in the editor (L1): put down, changed and taken away, each a step of the history; copied, pasted,
 * moved and turned with the rest, deleted with other markers, named. The lights as drawn are the client's
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

describe("the editor's map lights", () => {
	const editorFor = () =>
		new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry({ id: 'lamps', name: 'Lamps', units: [], abilities: [] } as Rules))

	it('are put down, changed and taken away, each a step of the history', () => {
		const editor = editorFor()
		const lamp = editor.look.addLight({ x: 10, z: 70 }, { name: 'gate', range: 9 })
		expect(lamp).toMatchObject({ id: 1, x: 10, z: 64, name: 'gate' })
		const second = editor.look.addLight({ x: 5, z: 5 })
		expect(second.id).toBe(2)
		editor.look.setLight(1, { color: [0.4, 0.6, 1], range: -3 })
		expect(editor.look.lights[0]).toMatchObject({ color: [0.4, 0.6, 1], range: 0.1 })
		editor.look.removeLights([2])
		expect(editor.look.lights.map((light) => light.id)).toEqual([1])
		editor.undo()
		editor.undo()
		expect(editor.look.lights.map((light) => [light.id, light.color])).toEqual([
			[1, undefined],
			[2, undefined]
		])
	})

	it('are copied and pasted, moved and turned with the rest, deleted with other markers, named', () => {
		const editor = editorFor()
		const spot = editor.look.addLight({ x: 10, z: 10 }, { kind: 'spot', direction: [1, -1, 0], name: 'beam' })
		const point = editor.markers.addPoint({ x: 20, z: 10 }, 0, 'mark')!
		// copied around their middle, pasted with new ids and names of their own
		const clip = editor.batch.copy({ lights: [spot.id], points: [point.id] })
		expect(clip.lights).toHaveLength(1)
		const made = editor.batch.paste(clip, { x: 40, z: 40 })
		expect(made.lights).toHaveLength(1)
		const pasted = editor.look.lights.find((light) => light.id === made.lights[0])!
		expect([pasted.x, pasted.z, pasted.name]).toEqual([35, 40, 'beam-2'])
		// a quarter turn with the point: moved around the pivot, the spot's cone turned with it
		editor.batch.transformMarkers(editor.batch.markersOf({ lights: [spot.id], points: [point.id] }), { x: 10, z: 10 }, { turn: Math.PI / 2 })
		const turned = editor.look.lights.find((light) => light.id === spot.id)!
		expect(turned.direction![0]).toBeCloseTo(0)
		expect(turned.direction![2]).toBeCloseTo(-1)
		// named as the rest are, and found by its name
		expect(editor.names.setName({ light: spot.id }, 'searchlight')).toBeNull()
		expect(editor.names.all().get('searchlight')).toEqual({ light: spot.id })
		editor.batch.removeSelected({ lights: [spot.id, pasted.id], points: [point.id] })
		expect(editor.look.lights).toHaveLength(0)
		editor.undo()
		expect(editor.look.lights).toHaveLength(2)
	})
})
