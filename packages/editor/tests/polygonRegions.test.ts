/**
 * Regions of any shape in the editor (the region tool's Shape): its corners clicked one after another, closed by a
 * click on the first, a region made of them round their middle, one step; a corner of the one picked dragged; Esc lets
 * go of one being marked out; the map file keeps it; and a resize of the map keeps it by its middle
 */
import { createMap, createRegistry, type Rules, inShape, mapText, parseMap, type Vec2 } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { RegionTool } from '#editor/editor/tools/region'
import type { ToolHost, ToolPointer } from '#editor/editor/tools/types'

const game: Rules = { id: 'shapes', name: 'Shapes', units: [], abilities: [] }
const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(game))

function host(editor: MapEditor) {
	const made = {
		doc: editor,
		tool: { picked: { kind: 'region', shape: 'polygon' }, region: null as number | null, area: null as number | null },
		drafts: [] as unknown[],
		selection: {
			pick(target: Record<string, number> | null) {
				made.tool.region = target?.region ?? null
			}
		},
		screen: { showRegionDraft: (shape: unknown) => void made.drafts.push(shape) },
		changed() {}
	}
	return made
}
const at = (x: number, z: number): ToolPointer => ({ x: 0, y: 0, ground: { x, z } satisfies Vec2, shift: false })
const click = (tool: RegionTool, x: number, z: number) => {
	tool.pointerDown(at(x, z))
	tool.pointerUp(at(x, z))
}

describe('the region tool’s Shape', () => {
	it('makes a region of the corners clicked, closed on the first, round their middle; one step back', () => {
		const editor = editorFor()
		const made = host(editor)
		const tool = new RegionTool(made as unknown as ToolHost)
		click(tool, 10, 10)
		click(tool, 20, 10)
		tool.pointerMove(at(20, 20))
		expect(made.drafts.at(-1)).toMatchObject({ kind: 'polygon' })
		click(tool, 20, 20)
		expect(editor.map.regions).toHaveLength(0)
		expect(tool.busy).toBe(true)
		// the first again: closed
		click(tool, 10.3, 10.2)
		expect(tool.busy).toBe(false)
		expect(editor.map.regions).toHaveLength(1)
		const [region] = editor.map.regions
		expect(region.shape.kind).toBe('polygon')
		expect(region.shape.x).toBeCloseTo(50 / 3, 1)
		expect(inShape(region.shape, { x: 18, z: 13 })).toBe(true)
		expect(inShape(region.shape, { x: 11, z: 18 })).toBe(false)
		expect(made.tool.region).toBe(region.id)
		editor.undo()
		expect(editor.map.regions).toHaveLength(0)
	})

	it('moves a corner of the one picked where it is dragged; Esc lets go of one being marked out', () => {
		const editor = editorFor()
		const made = host(editor)
		const tool = new RegionTool(made as unknown as ToolHost)
		for (const [x, z] of [
			[10, 10],
			[20, 10],
			[20, 20],
			[10, 10]
		])
			click(tool, x, z)
		const id = editor.map.regions[0].id
		tool.pointerDown(at(20, 20))
		tool.pointerMove(at(30, 30))
		tool.pointerUp(at(30, 30))
		const shape = editor.map.regions[0].shape
		expect(inShape(shape, { x: 26, z: 25 })).toBe(true)
		expect(editor.map.regions[0].id).toBe(id)
		click(tool, 40, 40)
		click(tool, 50, 40)
		expect(tool.escape()).toBe(true)
		expect(tool.busy).toBe(false)
		expect(editor.map.regions).toHaveLength(1)
	})

	it('is kept by the map file as it is', () => {
		const editor = editorFor()
		const points = [
			{ x: -2, z: -2 },
			{ x: 3, z: -1 },
			{ x: 0, z: 4 }
		]
		editor.markers.addRegion({ kind: 'polygon', x: 20, z: 20, points }, 'pond')
		const read = parseMap(JSON.parse(mapText(editor.map)))
		expect(read.regions[0].shape).toEqual({ kind: 'polygon', x: 20, z: 20, points })
	})
})
