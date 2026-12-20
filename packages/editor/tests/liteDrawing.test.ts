/**
 * What draws the map on the renderer of our own (`lite/LiteEditorDrawing.ts`) kept in line with the map: a stroke of
 * a brush reaches the ground's view as the patch it changed and nothing else is drawn again, an undo likewise, the
 * brush's ring and the selection's are the ground's circles, the overlays its colours of the cells. On a world that
 * draws nothing, in the place of the client's
 */
import { describe, expect, it, vi } from 'vitest'
import { createMap, createRegistry, type GameMap } from '@v12-engine/engine'
import { MapEditor } from '@v12-engine/editor'
import type { BrushOptions } from '#editor/editor/MapEditor'
import { asDrawing, LiteEditorDrawing } from '#editor/lite/LiteEditorDrawing'
import { editedGame } from './game'

const registry = createRegistry(editedGame())
const brush: BrushOptions = { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }

/** Anything asked of it is itself, called or read: a renderer that draws nothing */
const nothing = (): never => {
	const self: never = new Proxy(function () {}, {
		get: (_, key) => (key === 'then' ? undefined : key === Symbol.toPrimitive ? () => 0 : self),
		apply: () => self,
		construct: () => self
	}) as never
	return self
}

function stage(map: GameMap = createMap({ width: 48, depth: 48 })) {
	const doc = new MapEditor(map, registry)
	const rings = { set: vi.fn(() => true) }
	const terrainView = { rings, rebuild: vi.fn(), setOverlay: vi.fn(), setGrid: vi.fn(), setLooks: vi.fn(), paint: {} }
	const world = {
		terrainView,
		terrain: doc.terrain,
		groundChanged: vi.fn(),
		sync: vi.fn(),
		doodads: { set: vi.fn() },
		environment: { apply: vi.fn(), wind: {}, zones: {} },
		daylight: { update: vi.fn() },
		camera: { focus: { x: 24, z: 24 }, lookAt: vi.fn() },
		maths: { viewProjection: new Float32Array(16) },
		lights: {},
		glow: { quality: 'high' as string, look: {} },
		groundLooks: () => ({}),
		dispose: vi.fn()
	}
	const overlays = new Set<string>()
	const selected = new Set<number>()
	const host = {
		doc,
		get map() {
			return doc.map
		},
		registry,
		options: { view: { units: { looks: {} } }, overlay: { getContext: () => nothing() } },
		assets: { modelUrl: (src: string) => src, levelsOf: () => undefined, textureUrl: (path: string) => path },
		runtime: { ground: {} },
		keys: {},
		canvas: {},
		styles: { layers: () => [], version: 0, isFoliage: () => false, selection: { size: 0 } },
		overlays,
		hidden: new Set<string>(),
		editorState: { isHidden: () => false, version: 0 },
		selection: { ids: () => selected, dropMissing: vi.fn(), groupOf: () => 'units' },
		pin: { dropMissing: vi.fn() },
		lines: { named: [], namedThings: () => [] },
		changes: { mark: vi.fn() },
		camera: world.camera,
		tool: { picked: { kind: 'select' }, brush: {} },
		redraw: vi.fn(),
		say: vi.fn()
	}
	const missing: string[] = []
	const asked: { options?: { unitsOptions?: { resources?: boolean } } } = {}
	const drawing = new LiteEditorDrawing(host as never, {
		renderer: nothing(),
		notYet: (what) => void missing.push(what),
		world: (options) => {
			asked.options = options as never
			return world as never
		},
		fx: () => new Promise(() => {})
	})
	return { doc, world, terrainView, rings, overlays, host, drawing, missing, asked }
}

describe('the map drawn on the renderer of our own, kept in line with the map', () => {
	it('draws all of the ground once, and what stands on the map', () => {
		const { drawing, world } = stage()
		drawing.refresh()
		expect(world.groundChanged).toHaveBeenCalledTimes(1)
		expect(world.groundChanged).toHaveBeenCalledWith(undefined)
		expect(world.sync).toHaveBeenCalledTimes(1)
		// nothing changed: nothing drawn again
		drawing.refresh()
		expect(world.groundChanged).toHaveBeenCalledTimes(1)
		expect(world.sync).toHaveBeenCalledTimes(1)
	})

	it('draws the trees and the mines with the units, as the game does: what the scatter brush puts down is seen', () => {
		// no view of statics is on the renderer's path: a resource the units leave out is drawn by nothing (the scatter
		// brush's reeds and trees were placed and never shown)
		const { asked } = stage()
		expect(asked.options?.unitsOptions?.resources).toBe(true)
	})

	it('hands a stroke of a brush to the ground’s view as the patch it changed, and draws nothing else again', () => {
		const { drawing, world, doc } = stage()
		drawing.refresh()
		world.groundChanged.mockClear()
		world.sync.mockClear()
		const at = { x: 20, z: 24 }
		const flat = doc.terrain.heightAt(at.x, at.z)
		doc.brushes.beginStroke('raise', at, brush)
		for (let step = 0; step < 10; step++) {
			doc.brushes.continueStroke(at, 1 / 30)
			drawing.refresh({ point: at, radius: brush.radius })
		}
		expect(world.groundChanged).toHaveBeenCalled()
		for (const [patch] of world.groundChanged.mock.calls as unknown as [{ x: number; z: number; width: number; depth: number } | undefined][]) {
			// the cells about the stroke (with the margin the map's editor gives its changes), never the whole map of 48
			expect(patch).toBeDefined()
			expect(patch!.width).toBeLessThan(24)
			expect(patch!.depth).toBeLessThan(24)
			expect(patch!.x).toBeLessThanOrEqual(at.x)
			expect(patch!.x + patch!.width).toBeGreaterThanOrEqual(at.x)
			expect(patch!.z).toBeLessThanOrEqual(at.z)
			expect(patch!.z + patch!.depth).toBeGreaterThanOrEqual(at.z)
		}
		// what stands on the map is not worked out again for a stroke on the ground
		expect(world.sync).not.toHaveBeenCalled()
		doc.brushes.endStroke()
		expect(doc.terrain.heightAt(at.x, at.z)).toBeGreaterThan(flat)

		// undone: the ground drawn again where the stroke was
		world.groundChanged.mockClear()
		doc.undo()
		drawing.refresh()
		expect(world.groundChanged).toHaveBeenCalledTimes(1)
		expect(doc.terrain.heightAt(at.x, at.z)).toBe(flat)
	})

	it('makes the ground again for a map of another size', () => {
		const { drawing, terrainView, doc } = stage()
		drawing.refresh()
		doc.open(createMap({ width: 64, depth: 32 }))
		drawing.invalidate('ground')
		drawing.refresh()
		expect(terrainView.rebuild).toHaveBeenCalledTimes(1)
	})

	it('shows the brush as a circle of the ground, and takes it away', () => {
		const { drawing, rings } = stage()
		const { renderer } = asDrawing(drawing)
		renderer.setBrush({ x: 5, z: 6 }, 3)
		expect(rings.set).toHaveBeenLastCalledWith('brush', expect.objectContaining({ x: 5, z: 6, radius: 3 }))
		renderer.setBrush(null, 3)
		expect(rings.set).toHaveBeenLastCalledWith('brush', null)
	})

	it('lays the overlays as the colours of the cells, and takes them off', () => {
		const { drawing, terrainView, overlays } = stage()
		overlays.add('levels')
		overlays.add('grid')
		drawing.layOverlay()
		expect(terrainView.setGrid).toHaveBeenLastCalledWith(true)
		const pixels = terrainView.setOverlay.mock.calls.at(-1)![0] as Uint8Array
		expect(pixels.length).toBe(48 * 48 * 4)
		// every cell of the flat map at the lowest level's colour, see-through
		expect([...pixels.subarray(0, 4)]).toEqual([40, 90, 200, 102])
		overlays.clear()
		drawing.layOverlay()
		expect(terrainView.setOverlay).toHaveBeenLastCalledWith(null)
		expect(terrainView.setGrid).toHaveBeenLastCalledWith(false)
	})

	it('glow.spec.ts: the editor’s graphics’ glow reaches the renderer’s glow layer (off, low, high), and reads back', () => {
		const { drawing, world, missing } = stage()
		const graphics = { shadows: 'off', picture: 'on', antialias: 'taa', occlusion: 'off', renderScale: 1, lights: 'high', glow: 'low' } as const
		drawing.applyGraphics(graphics as never)
		expect(world.glow.quality).toBe('low')
		expect(asDrawing(drawing).glow.quality).toBe('low')
		drawing.applyGraphics({ ...graphics, glow: 'off' } as never)
		expect(world.glow.quality).toBe('off')
		// set through the drawing as the editor's parts do: the world's glow
		asDrawing(drawing).glow.quality = 'high'
		expect(world.glow.quality).toBe('high')
		expect(missing.filter((what) => what.includes('glow'))).toEqual([])
	})

	it('says what it does not draw, and reaches for nothing that throws', () => {
		const { drawing, missing } = stage()
		const held = asDrawing(drawing)
		// what the editor's parts read of the entity renderer and its kit that is not on this path: nothing, not a throw
		expect(() => held.renderer.kit.hover(1, undefined)).not.toThrow()
		expect(held.renderer.kit.outline(1, { color: [1, 1, 1], width: 1 })).toBeDefined()
		expect(held.cellLayers.of('grass')).toEqual([])
		expect(missing.some((what) => what.includes("units' looks"))).toBe(true)
	})
})
