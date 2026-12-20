/**
 * Regions, points and paths in the selection, with objects and camps: moved together by a drag, turned and resized
 * around their middle by the handles, deleted together, each a step of the history
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { countedAll, MapEditor } from '#editor/editor/MapEditor'
import { distanceToEdge } from '#editor/editor/tools/region'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(fixture))

/** A region, a point and a path, about the middle of the map */
function some(editor: MapEditor) {
	const region = editor.markers.addRegion({ kind: 'rect', x: 20, z: 30, width: 8, depth: 4 }, 'pen')!
	const ring = editor.markers.addRegion({ kind: 'circle', x: 40, z: 30, radius: 3 }, 'ring')!
	const point = editor.markers.addPoint({ x: 30, z: 20 }, 0, 'spawn')!
	const path = editor.markers.addPath(
		[
			{ x: 26, z: 36 },
			{ x: 34, z: 36 }
		],
		'lane'
	)!
	return { region, ring, point, path, ids: { regions: [region.id, ring.id], points: [point.id], paths: [path.id] } }
}

describe('regions, points and paths in the selection', () => {
	it('move together, as one step', () => {
		const editor = editorFor()
		const { region, ring, point, path, ids } = some(editor)
		const from = editor.batch.markersOf(ids)
		// a drag goes on: each step from where they were, not on top of the last
		editor.begin('Move')
		editor.batch.transformMarkers(from, { x: 0, z: 0 }, { dx: 1, dz: 1 })
		editor.batch.transformMarkers(from, { x: 0, z: 0 }, { dx: 5, dz: -2 })
		editor.commit('Move 2 regions, 1 point and 1 path')
		expect(editor.markers.region(region.id)!.shape).toMatchObject({ x: 25, z: 28, width: 8, depth: 4 })
		expect(editor.markers.region(ring.id)!.shape).toMatchObject({ x: 45, z: 28, radius: 3 })
		expect(editor.markers.point(point.id)).toMatchObject({ x: 35, z: 18 })
		expect(editor.markers.path(path.id)!.points).toEqual([
			{ x: 31, z: 34 },
			{ x: 39, z: 34 }
		])
		expect(editor.steps.undo[0]).toBe('Move 2 regions, 1 point and 1 path')
		editor.undo()
		expect(editor.markers.point(point.id)).toMatchObject({ x: 30, z: 20 })
		expect(editor.markers.region(region.id)!.shape.x).toBe(20)
	})

	it('turn around their middle: a point turns with them, a rectangle on its side swaps its width and depth', () => {
		const editor = editorFor()
		const { region, point, path, ids } = some(editor)
		editor.batch.transformMarkers(editor.batch.markersOf(ids), { x: 30, z: 30 }, { turn: Math.PI / 2 })
		// a quarter turn takes what was ahead (+z) to the right (+x)
		expect(editor.markers.region(region.id)!.shape).toMatchObject({ x: 30, z: 40, width: 4, depth: 8 })
		expect(editor.markers.point(point.id)).toMatchObject({ x: 20, z: 30, facing: 1.57 })
		expect(editor.markers.path(path.id)!.points).toEqual([
			{ x: 36, z: 34 },
			{ x: 36, z: 26 }
		])
		expect(editor.steps.undo[0]).toBe('Turn 2 regions, 1 point and 1 path')
	})

	it('grow around their middle, regions with them', () => {
		const editor = editorFor()
		const { region, ring, point, ids } = some(editor)
		editor.batch.transformMarkers(editor.batch.markersOf(ids), { x: 30, z: 30 }, { scale: 2 })
		expect(editor.markers.region(region.id)!.shape).toMatchObject({ x: 10, z: 30, width: 16, depth: 8 })
		expect(editor.markers.region(ring.id)!.shape).toMatchObject({ x: 50, z: 30, radius: 6 })
		expect(editor.markers.point(point.id)).toMatchObject({ x: 30, z: 10 })
		expect(editor.steps.undo[0]).toBe('Resize 2 regions, 1 point and 1 path')
	})

	it('take an object along around their middle, even one alone', () => {
		const editor = editorFor()
		const { ids } = some(editor)
		const soldier = editor.objects.place('soldier', 1, { x: 34, z: 30 })!
		editor.objects.transformAround([{ ...soldier }], { x: 30, z: 30 }, { scale: 2 }, true)
		editor.batch.transformMarkers(editor.batch.markersOf(ids), { x: 30, z: 30 }, { scale: 2 })
		expect(soldier).toMatchObject({ x: 38, z: 30, scale: 2 })
	})

	it('are deleted together, as one step, and come back together', () => {
		const editor = editorFor()
		const { ids } = some(editor)
		editor.batch.removeSelected(ids)
		expect([editor.map.regions, editor.map.points, editor.map.paths].map((list) => list.length)).toEqual([0, 0, 0])
		expect(editor.steps.undo[0]).toBe('Delete 2 regions, 1 point and 1 path')
		editor.undo()
		expect([editor.map.regions, editor.map.points, editor.map.paths].map((list) => list.length)).toEqual([2, 1, 1])
	})

	it('are named in the history by how many of each', () => {
		const object = { one: 'object', many: 'objects' }
		const region = { one: 'region', many: 'regions' }
		expect(countedAll([[object, 3]])).toBe('3 objects')
		expect(
			countedAll([
				[object, 1],
				[region, 2],
				[{ words: { one: 'clearing', many: 'clearings' } }, 0]
			])
		).toBe('1 object and 2 regions')
		expect(
			countedAll([
				[{ one: 'camp', many: 'camps' }, 1],
				[{ one: 'point', many: 'points' }, 1],
				[{ one: 'path', many: 'paths' }, 2]
			])
		).toBe('1 camp, 1 point and 2 paths')
		expect(countedAll([])).toBe('nothing')
	})

	it('are taken by a click near the outline of a region, inside it or out', () => {
		const rect = { kind: 'rect' as const, x: 10, z: 10, width: 8, depth: 4 }
		expect(distanceToEdge(rect, { x: 10, z: 12.3 })).toBeCloseTo(0.3)
		expect(distanceToEdge(rect, { x: 10, z: 11.5 })).toBeCloseTo(0.5)
		expect(distanceToEdge(rect, { x: 17, z: 15 })).toBeCloseTo(Math.hypot(3, 3))
		expect(distanceToEdge({ kind: 'circle', x: 0, z: 0, radius: 3 }, { x: 0, z: 1 })).toBe(2)
	})
})
