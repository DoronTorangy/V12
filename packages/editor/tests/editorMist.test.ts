/**
 * Mist with a place in the editor (S1, X4): the editor's mist methods, each a step of the history; and the area tool,
 * which draws, picks, moves and resizes mist in places as the region tool does regions, one tool for both
 */
import { createMap, createRegistry, type Rules, type Vec2 } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { RegionTool } from '#editor/editor/tools/region'
import type { ToolHost, ToolPointer } from '#editor/editor/tools/types'

const game: Rules = { id: 'misty', name: 'Misty', units: [], abilities: [] }
const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(game))

describe('the editor’s mist', () => {
	it('lays a ground mist, changes it field by field and takes it away, each a step back', () => {
		const editor = editorFor()
		editor.look.setGroundMist({ density: 0.4 })
		expect(editor.look.mist?.ground).toEqual({ base: 0, top: 3, density: 0.4 })
		editor.look.setGroundMist({ top: 5, color: [0.5, 0.5, 0.6] })
		expect(editor.look.mist?.ground).toEqual({ base: 0, top: 5, density: 0.4, color: [0.5, 0.5, 0.6] })
		editor.undo()
		expect(editor.look.mist?.ground).toEqual({ base: 0, top: 3, density: 0.4 })
		editor.look.setGroundMist(undefined)
		expect(editor.map.environment?.mist).toBeUndefined()
		editor.undo()
		expect(editor.look.mist?.ground?.density).toBe(0.4)
	})

	it('lays mist in places: a shape made to fit on the map, or a region by name; changes and takes each away', () => {
		const editor = editorFor()
		editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 5 }, 'swamp')
		expect(editor.look.add('mistAreas', { shape: { kind: 'rect', x: 70, z: 10, width: 8, depth: 4 }, density: 0.5 }).id).toBe(1)
		expect(editor.look.add('mistAreas', { shape: { region: 'swamp' }, density: 0.7 }).id).toBe(2)
		// the rectangle's middle is brought onto the map
		expect(editor.look.mistAreas[0].shape).toEqual({ kind: 'rect', x: 64, z: 10, width: 8, depth: 4 })
		expect(editor.look.mistAreas[1]).toEqual({ id: 2, shape: { region: 'swamp' }, density: 0.7 })
		editor.look.set('mistAreas', 2, { color: [1, 1, 1], drift: { x: 1, z: 0 } })
		expect(editor.look.mistAreas[1].drift).toEqual({ x: 1, z: 0 })
		editor.look.set('mistAreas', 2, { drift: undefined })
		expect(editor.look.mistAreas[1].drift).toBeUndefined()
		editor.look.remove('mistAreas', [1])
		expect(editor.look.mistAreas).toHaveLength(1)
		expect(editor.look.mistAreas[0].shape).toEqual({ region: 'swamp' })
		editor.look.remove('mistAreas', [2])
		expect(editor.map.environment?.mist).toBeUndefined()
		editor.undo()
		editor.undo()
		expect(editor.look.mistAreas).toHaveLength(2)
		// the ground mist and the areas are parts of one mist
		editor.look.setGroundMist({})
		expect(editor.look.mist).toEqual({ ground: { base: 0, top: 3, density: 0.5 }, areas: editor.look.mistAreas })
	})
})

/** As much of an editor as the area tool asks of it, with the map's editor */
function host(editor: MapEditor) {
	const made = {
		doc: editor,
		tool: {
			picked: { kind: 'area', shape: 'rect', for: 'mist' },
			region: null as number | null,
			area: null as number | null
		},
		drafts: [] as unknown[],
		changes: 0,
		selection: {
			pick(target: Record<string, number> | null) {
				made.tool.region = target?.region ?? null
				made.tool.area = target && target.region === undefined ? Object.values(target)[0] : null
			}
		},
		screen: {
			showRegionDraft(shape: unknown) {
				made.drafts.push(shape)
			}
		},
		changed() {
			made.changes++
		}
	}
	return made
}

const at = (x: number, z: number): ToolPointer => ({ x: 0, y: 0, ground: { x, z } satisfies Vec2, shift: false })

describe('the area tool, for mist', () => {
	it('drags mist out in the shape picked, with a draft on the way, and picks what it made', () => {
		const editor = editorFor()
		const made = host(editor)
		const tool = new RegionTool(made as unknown as ToolHost)
		tool.pointerDown(at(10, 10))
		tool.pointerMove(at(18, 14))
		expect(made.drafts.at(-1)).toEqual({ kind: 'rect', x: 14, z: 12, width: 8, depth: 4 })
		tool.pointerUp(at(18, 14))
		expect(made.drafts.at(-1)).toBeNull()
		expect(editor.look.mistAreas).toEqual([{ id: 1, shape: { kind: 'rect', x: 14, z: 12, width: 8, depth: 4 }, density: 0.5 }])
		expect(made.tool.area).toBe(1)
		// no region was made: the tool was for mist
		expect(editor.map.regions).toHaveLength(0)
		expect(made.tool.region).toBeNull()
		// a click lays one of a size to start from
		made.tool.picked = { kind: 'area', shape: 'circle', for: 'mist' }
		tool.pointerDown(at(40, 40))
		tool.pointerUp(at(40, 40))
		expect(editor.look.mistAreas[1].shape).toEqual({ kind: 'circle', x: 40, z: 40, radius: 2 })
		expect(made.tool.area).toBe(2)
	})

	it('picks mist by a press inside it, moves it by a drag and resizes it by its edge, a step each; not one over a region', () => {
		const editor = editorFor()
		editor.markers.addRegion({ kind: 'circle', x: 50, z: 50, radius: 5 }, 'swamp')
		editor.look.add('mistAreas', { shape: { kind: 'rect', x: 20, z: 20, width: 10, depth: 10 }, density: 0.5 })
		editor.look.add('mistAreas', { shape: { region: 'swamp' }, density: 0.5 })
		const made = host(editor)
		const tool = new RegionTool(made as unknown as ToolHost)
		// pressed inside, dragged: moved
		tool.pointerDown(at(20, 20))
		expect(made.tool.area).toBe(1)
		tool.pointerMove(at(25, 22))
		tool.pointerUp(at(25, 22))
		expect(editor.look.mistAreas[0].shape).toEqual({ kind: 'rect', x: 25, z: 22, width: 10, depth: 10 })
		// dragged by its right edge: wider
		tool.pointerDown(at(30, 22))
		tool.pointerMove(at(34, 22))
		tool.pointerUp(at(34, 22))
		expect(editor.look.mistAreas[0].shape).toEqual({ kind: 'rect', x: 27, z: 22, width: 14, depth: 10 })
		editor.undo()
		expect(editor.look.mistAreas[0].shape).toEqual({ kind: 'rect', x: 25, z: 22, width: 10, depth: 10 })
		editor.undo()
		expect(editor.look.mistAreas[0].shape).toEqual({ kind: 'rect', x: 20, z: 20, width: 10, depth: 10 })
		// the one over the region is picked where the region is, but a drag does not move it: it is the region's
		tool.pointerDown(at(50, 50))
		expect(made.tool.area).toBe(2)
		tool.pointerMove(at(55, 55))
		tool.pointerUp(at(55, 55))
		expect(editor.look.mistAreas[1].shape).toEqual({ region: 'swamp' })
		expect(editor.map.regions[0].shape.x).toBe(50)
		// Escape lets go of what is picked
		expect(tool.escape()).toBe(true)
		expect(made.tool.area).toBeNull()
		expect(tool.escape()).toBe(false)
	})

	it('is the region tool too, which marks out regions the same way', () => {
		const editor = editorFor()
		const made = host(editor)
		made.tool.picked = { kind: 'region', shape: 'rect' } as typeof made.tool.picked
		const tool = new RegionTool(made as unknown as ToolHost)
		tool.pointerDown(at(10, 10))
		tool.pointerUp(at(18, 14))
		expect(editor.map.regions).toHaveLength(1)
		expect(editor.look.mistAreas).toHaveLength(0)
		expect(made.tool.region).toBe(editor.map.regions[0].id)
	})
})

describe('weather in places, in the editor', () => {
	it('lays places for the weather (rain where there is none yet), changes and takes them away: none left is all over', () => {
		const editor = editorFor()
		editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 5 }, 'swamp')
		expect(editor.look.add('weatherAreas', { shape: { region: 'swamp' } }).id).toBe(1)
		expect(editor.map.environment?.weather).toEqual({ kind: 'rain', amount: 0.5, areas: [{ id: 1, shape: { region: 'swamp' } }] })
		expect(editor.look.add('weatherAreas', { shape: { kind: 'circle', x: 70, z: 5, radius: 3 }, amount: 0.4 }).id).toBe(2)
		expect(editor.look.weatherAreas[1].shape).toEqual({ kind: 'circle', x: 64, z: 5, radius: 3 })
		editor.look.set('weatherAreas', 2, { amount: 0.8 })
		expect(editor.look.weatherAreas[1].amount).toBe(0.8)
		editor.look.remove('weatherAreas', [1])
		editor.look.remove('weatherAreas', [2])
		expect(editor.map.environment?.weather).toEqual({ kind: 'rain', amount: 0.5 })
		editor.undo()
		expect(editor.look.weatherAreas).toHaveLength(1)
	})

	it('is drawn, picked, moved and taken with the area tool, as mist is', () => {
		const editor = editorFor()
		editor.look.setEnvironment({ weather: { kind: 'snow', amount: 1 } })
		const made = host(editor)
		made.tool.picked = { kind: 'area', shape: 'rect', for: 'weather' } as typeof made.tool.picked
		const tool = new RegionTool(made as unknown as ToolHost)
		tool.pointerDown(at(10, 10))
		tool.pointerMove(at(20, 16))
		tool.pointerUp(at(20, 16))
		expect(editor.look.weatherAreas).toEqual([{ id: 1, shape: { kind: 'rect', x: 15, z: 13, width: 10, depth: 6 } }])
		expect(editor.map.environment?.weather?.kind).toBe('snow')
		expect(editor.look.mistAreas).toHaveLength(0)
		tool.pointerDown(at(15, 13))
		tool.pointerMove(at(18, 13))
		tool.pointerUp(at(18, 13))
		expect(editor.look.weatherAreas[0].shape).toEqual({ kind: 'rect', x: 18, z: 13, width: 10, depth: 6 })
	})
})
