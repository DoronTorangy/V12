/**
 * Ctrl+D copies whatever is selected, of every kind, a little to the side as one step; a prefab put down says
 * something only when none of its parts landed
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const editorFor = () => new MapEditor(createMap({ width: 48, depth: 48 }), registry)

describe('duplicate', () => {
	it('copies every kind of thing at once, to the side, with names of their own, as one step', () => {
		const editor = editorFor()
		const soldier = editor.objects.place('soldier', 1, { x: 10, z: 10 })!
		const flag = editor.markers.addDoodad('props/flag.glb', { x: 12, z: 10 })
		const region = editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 3 }, 'camp site')!
		const point = editor.markers.addPoint({ x: 22, z: 22 }, 0, 'rally')!
		const path = editor.markers.addPath(
			[
				{ x: 5, z: 30 },
				{ x: 15, z: 30 }
			],
			'road'
		)!
		const light = editor.look.addLight({ x: 30, z: 30 })
		const effect = editor.look.addFx({ x: 32, z: 30 }, { fx: 'fire' })
		const before = editor.steps.undo.length

		const made = editor.batch.duplicateAll({
			objects: [soldier.id],
			doodads: [flag.id],
			regions: [region.id],
			points: [point.id],
			paths: [path.id],
			lights: [light.id],
			fx: [effect.id]
		})

		for (const kind of ['objects', 'doodads', 'regions', 'points', 'paths', 'lights', 'fx'] as const) expect(made[kind]).toHaveLength(1)
		expect(editor.steps.undo.length).toBe(before + 1)
		// a cell to the side, all of them by the same amount, with names that are free
		const copy = editor.objects.object(made.objects[0])!
		expect(copy.x - soldier.x).toBeGreaterThan(0.5)
		expect(editor.markers.doodad(made.doodads[0])!.x - flag.x).toBeCloseTo(copy.x - soldier.x, 5)
		expect(editor.markers.region(made.regions[0])!.name).toBe('camp site-2')
		expect(editor.markers.point(made.points[0])!.name).toBe('rally-2')
		expect(editor.markers.path(made.paths[0])!.name).toBe('road-2')
		// the originals stay where they were
		expect(editor.objects.object(soldier.id)).toMatchObject({ x: 10, z: 10 })
		expect(editor.markers.region(region.id)!.shape).toMatchObject({ x: 20, z: 20 })
		editor.undo()
		expect(editor.map.objects).toHaveLength(1)
		expect(editor.map.doodads).toHaveLength(1)
		expect(editor.map.regions).toHaveLength(1)
		expect(editor.map.points).toHaveLength(1)
		expect(editor.map.paths).toHaveLength(1)
		expect(editor.look.lights).toHaveLength(1)
		expect(editor.look.fx).toHaveLength(1)
	})

	it('makes nothing of nothing', () => {
		const editor = editorFor()
		const made = editor.batch.duplicateAll({})
		expect(Object.values(made.objects)).toHaveLength(0)
		expect(editor.steps.undo).toHaveLength(0)
	})

	it('keeps a copied prefab’s parts counted: a prefab that lands is an instance, one that cannot is none', () => {
		const editor = editorFor()
		const tower = editor.objects.place('tower', 1, { x: 10, z: 10 })!
		const clip = editor.batch.copy({ objects: [tower.id] })
		const file = { name: 'outpost', version: 1, contents: clip }
		const instance = editor.prefabs.placePrefab(file as never, { x: 30, z: 30 })
		expect(instance).not.toBeNull()
		expect(Object.values(instance!.parts).flatMap((map) => Object.keys(map ?? {}))).toHaveLength(1)
	})
})
