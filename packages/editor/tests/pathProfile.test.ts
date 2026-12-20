/**
 * Splines for roads and rivers (EQ19): a path given a profile in the editor has its bed carved and painted as it is
 * laid out, again around a point as it is dragged (one step to undo), and a re-carve of a dragged point on a 256 map
 * stays within a frame
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, mapTerrain, mergeMaps, WATER_DEEP } from '@v12-engine/engine'
import { mapChanges } from '#editor/editor/mapChanges'
import { MapEditor } from '#editor/editor/MapEditor'
import { pathChangeArea } from '#editor/editor/map/helpers'
import { mapPushCommands } from '#editor/editor/mapPush'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

/** A map with a ridge along z = 30 for a road to go over */
function ridged(size: number): MapEditor {
	const map = createMap({ width: size, depth: size })
	const row = size + 1
	for (let z = 0; z <= size; z++) for (let x = 0; x <= size; x++) map.ground[z * row + x] = 2 * Math.sin(x / 6) + Math.cos(z / 9)
	return new MapEditor(map, registry)
}

const height = (editor: MapEditor, x: number, z: number) => editor.terrain.heights[z * (editor.map.width + 1) + x]

describe('a path that carves its bed', () => {
	it('is carved as it is given its profile, and again as a point of it is dragged, one step to undo', () => {
		const editor = ridged(64)
		const path = editor.markers.addPath([
			{ x: 8, z: 20 },
			{ x: 30, z: 20 },
			{ x: 56, z: 20 }
		])!
		const before = height(editor, 30, 20)
		editor.markers.setPath(path.id, { profile: { width: 4, depth: 1.5, water: true, banks: 2 } })
		expect(editor.map.paths[0].profile).toEqual({ width: 4, depth: 1.5, water: true, banks: 2 })
		expect(height(editor, 30, 20)).toBeLessThan(before - 1)
		expect(editor.terrain.water[20 * 64 + 30]).toBe(WATER_DEEP)
		// a point dragged south over three moves, as the tool does it: one step
		const steps = editor.history.names.undo.length
		editor.begin('Move a point of path-1')
		for (const z of [24, 28, 34]) editor.markers.setPath(path.id, { points: [path.points[0], { x: 30, z }, path.points[2]] })
		editor.commit('Move a point of path-1')
		expect(editor.history.names.undo.length).toBe(steps + 1)
		// the bed went with it, the land where it was is the land again, as a terrain made anew has it
		const fresh = mapTerrain(editor.map)
		for (let i = 0; i < fresh.heights.length; i++) expect(editor.terrain.heights[i]).toBeCloseTo(fresh.heights[i], 6)
		expect(editor.terrain.water[34 * 64 + 30]).toBe(WATER_DEEP)
		expect(editor.terrain.water[20 * 64 + 30]).toBe(0)
		// undone, the bed is back where it was
		editor.undo()
		expect(editor.map.paths[0].points[1]).toEqual({ x: 30, z: 20 })
		expect(editor.terrain.water[20 * 64 + 30]).toBe(WATER_DEEP)
		const undone = mapTerrain(editor.map)
		for (let i = 0; i < undone.heights.length; i++) expect(editor.terrain.heights[i]).toBeCloseTo(undone.heights[i], 6)
		// the profile taken away, the land is the land
		editor.markers.setPath(path.id, { profile: undefined })
		expect(height(editor, 30, 20)).toBeCloseTo(mapTerrain(editor.map).heights[20 * 65 + 30], 6)
		expect(editor.terrain.water[20 * 64 + 30]).toBe(0)
	})

	it('is fitted: a depth not below nothing, banks within reach', () => {
		const editor = ridged(32)
		const path = editor.markers.addPath([
			{ x: 4, z: 4 },
			{ x: 20, z: 4 }
		])!
		editor.markers.setPath(path.id, { profile: { depth: -3, banks: 99, ground: 'dirt' } })
		expect(editor.map.paths[0].profile).toEqual({ depth: 0, banks: 16, ground: 'dirt' })
	})

	it('works out again only around a dragged point: a re-carve on a 256 map within a frame', () => {
		const editor = ridged(256)
		// a road across the map, a point every 20 cells
		const points = Array.from({ length: 12 }, (_, i) => ({ x: 10 + i * 21, z: 128 + (i % 2) * 10 }))
		const path = editor.markers.addPath(points)!
		editor.markers.setPath(path.id, { profile: { width: 5, depth: 1, banks: 3, water: true } })
		const moved = editor.map.paths[0]
		const next = structuredClone(moved)
		next.points[6] = { x: next.points[6].x, z: next.points[6].z + 6 }
		// the area worked out again: the segments either side of the point, not the whole road
		const area = pathChangeArea(moved, next)!
		expect(area.width).toBeLessThan(80)
		expect(area.depth).toBeLessThan(50)
		const times: number[] = []
		editor.begin('Move a point')
		for (let i = 0; i < 10; i++) {
			const dragged = structuredClone(editor.map.paths[0].points)
			dragged[6] = { x: dragged[6].x, z: 134 + i }
			const start = performance.now()
			editor.markers.setPath(path.id, { points: dragged })
			times.push(performance.now() - start)
		}
		editor.commit('Move a point')
		const whole = performance.now()
		editor.groundChanged()
		const all = performance.now() - whole
		times.sort((a, b) => a - b)
		const median = times[times.length >> 1]
		console.log(`a re-carve of a dragged point on 256 × 256: ${median.toFixed(2)} ms (the median of 10), the whole map ${all.toFixed(1)} ms`)
		// within a frame of 60 a second, with room for the drawing
		expect(median).toBeLessThan(16)
	})

	it('is a field of the path to the diff and the merge', () => {
		const editor = ridged(32)
		editor.markers.addPath([
			{ x: 4, z: 4 },
			{ x: 20, z: 4 }
		])
		const base = structuredClone(editor.map)
		const ours = structuredClone(base)
		ours.paths[0].profile = { depth: 1 }
		const theirs = structuredClone(base)
		theirs.paths.push({ ...structuredClone(base.paths[0]), id: 9, name: 'path-9' })
		const merged = mergeMaps(base, ours, theirs)
		expect(merged.conflicts).toEqual([])
		expect(merged.map.paths.find((path) => path.id === base.paths[0].id)!.profile).toEqual({ depth: 1 })
		expect(merged.map.paths.find((path) => path.id === 9)!.profile).toBeUndefined()
		expect(mapChanges(base, ours).join('\n')).toMatch(/path-1/)
	})

	it('is pushed into a game played here as the ground it carves, as the ground is', () => {
		const editor = ridged(32)
		const path = editor.markers.addPath([
			{ x: 4, z: 10 },
			{ x: 28, z: 12 }
		])!
		const before = { objects: new Map(), ground: mapTerrain(editor.map) }
		editor.markers.setPath(path.id, { profile: { depth: 1, water: true } })
		const pushed = mapPushCommands(before, { objects: new Map(), ground: mapTerrain(editor.map) }, registry)
		expect(pushed.ground).toBe(true)
		expect(pushed.commands).toHaveLength(1)
	})
})
