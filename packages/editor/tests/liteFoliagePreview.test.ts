/**
 * The Grass and bushes fold's previews (`EditorFoliagePreview`) over the editor's world, where the layers are the lite
 * client's (`LiteCellLayers`): the patch a preview plays over is the ground's (the Patch tool's selection, else the
 * style's nearest the camera). What the previews show (a fire, a cut and its growing back, a walker's crushing, the
 * levels from afar, put back as they stop) is drawn through lite's `FoliageView` (`EditorFoliagePreview.part`), here
 * the lite layers' own on the test renderer; what each cell is shown is the state handed to it
 */
import { FOLIAGE_STATE, type FoliageStyleDef, Terrain, type Vec2 } from '@v12-engine/engine'
import { type CellWalker, foliage } from '@v12-engine/client'
import type { FoliageWorld } from '#editor/editor/foliagePreview'
import { LiteCellLayers } from '@v12-engine/client/lite-views'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { EditorFoliagePreview } from '#editor/editor/foliagePreview'

const SIZE = 32

/** A field of style 1 over the map's middle, style 2 at its corner, its layers the lite world's (`of` gives lite parts) */
function view(options: { selection?: number[] } = {}) {
	const cells = new Uint8Array(SIZE * SIZE)
	for (let z = 10; z < 22; z++) for (let x = 10; x < 22; x++) cells[z * SIZE + x] = 1
	for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) cells[z * SIZE + x] = 2
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { grass: cells } })
	const nobody = () => [] as readonly CellWalker[]
	const gusts: { at: Vec2; radius: number }[] = []
	// (a lite part of grass as `LiteCellLayers.of` gives it)
	const litePart = { lay() {}, dispose() {}, showState() {}, stateShown: false }
	const world = {
		terrain,
		cellLayers: { of: () => [litePart] },
		walkers: nobody as FoliageWorld['walkers'],
		gust: (at: Vec2, gust: { radius: number }) => gusts.push({ at, radius: gust.radius })
	}
	const frames = new Set<(dt: number) => void>()
	const preview = new EditorFoliagePreview({
		drawing: { world: world as unknown as FoliageWorld },
		camera: { focus: { x: 16, z: 16 } },
		hovered: { x: 12.5, z: 12.5 },
		styles: {
			selection: { layer: options.selection ? 'grass' : undefined, size: options.selection?.length ?? 0, cells: () => options.selection ?? [] }
		},
		onFrame: (run) => {
			frames.add(run)
			return () => frames.delete(run)
		},
		redraw: () => undefined
	})
	return { preview, world, terrain, gusts }
}

const RULES: Record<number, FoliageStyleDef> = { 1: { burns: 2, grows: 3, trample: 'crush' }, 2: { flammable: 0 } }
const rules = (value: number) => RULES[value] ?? {}

describe('the patch a preview plays over (foliagePreview.test.ts, over the lite layers)', () => {
	it('is the cells picked with the Patch tool where any are on the layer, else the style’s nearest where the camera looks', () => {
		const picked = view({ selection: [10 * SIZE + 10, 10 * SIZE + 11, 0] })
		expect(picked.preview.area('grass', 1)!.cells).toEqual([10 * SIZE + 10, 10 * SIZE + 11])
		expect(picked.preview.area('grass')!.cells).toHaveLength(3)
		const { preview } = view()
		const around = preview.area('grass', 1)!
		expect(around.cells.length).toBeGreaterThan(40)
		expect(Math.hypot(around.middle.x - 16, around.middle.z - 16)).toBeLessThan(2)
		const corner = preview.area('grass', 2)!
		expect(corner.cells.length).toBe(16)
		expect(preview.area('grass', 9)).toBeUndefined()
	})

	it('a style that does not burn is left; the rules’ cells are never written', () => {
		const { preview, terrain } = view()
		expect(preview.fire(preview.area('grass', 2)!, rules)).toBe(false)
		expect(preview.now).toBeUndefined()
		expect(terrain.cells['grass.state']).toBeUndefined()
	})

})

/** The same field drawn by the lite client's layers on the test renderer: its part of grass lite's `FoliageView` */
function drawn() {
	const renderer = createTestRenderer({ card: true, map: { width: SIZE, depth: SIZE } })
	const cells = new Uint8Array(SIZE * SIZE)
	for (let z = 10; z < 22; z++) for (let x = 10; x < 22; x++) cells[z * SIZE + x] = 1
	for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) cells[z * SIZE + x] = 2
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { grass: cells } })
	const layers = new LiteCellLayers(renderer, terrain, { grass: foliage({ density: 1 }) as never }, {})
	const nobody = () => [] as readonly CellWalker[]
	const world = { terrain, cellLayers: layers, walkers: nobody as FoliageWorld['walkers'], gust: () => {} }
	const frames = new Set<(dt: number) => void>()
	const preview = new EditorFoliagePreview({
		drawing: { world: world as unknown as FoliageWorld },
		camera: { focus: { x: 16, z: 16 } },
		hovered: { x: 12.5, z: 12.5 },
		styles: { selection: { layer: undefined, size: 0, cells: () => [] } },
		onFrame: (run) => {
			frames.add(run)
			return () => frames.delete(run)
		},
		redraw: () => undefined
	})
	const [part] = layers.of('grass') as unknown as [{ stateShown: boolean; showState: (cells: Uint8Array | undefined) => void; showAway: (away: number | undefined) => void }]
	// what the part is shown of a cell's state: the cells last handed to it
	let shownCells: Uint8Array | undefined
	const showState = part.showState.bind(part)
	part.showState = (cells, ...rest: unknown[]) => {
		shownCells = cells
		;(showState as (...args: unknown[]) => void)(cells, ...rest)
	}
	const shown = (cell: number) => shownCells?.[cell] ?? FOLIAGE_STATE.whole
	const run = (seconds: number) => {
		for (let t = 0; t < seconds; t += 0.1) for (const each of [...frames]) each(0.1)
	}
	return { preview, part, world, terrain, run, shown, nobody, layers }
}

describe('the previews shown in the lite grass (foliagePreview.test.ts: through lite’s FoliageView)', () => {
	it('finds the lite part of grass', () => {
		const { preview, part, layers } = drawn()
		expect(preview.part('grass')).toBe(part)
		expect(preview.part('nothing')).toBeUndefined()
		layers.dispose()
	})

	it('light the patch: it catches from the middle, burns for its style’s time, is burnt, and all is put back; the rules’ cells never written', () => {
		const { preview, part, terrain, run, shown, layers } = drawn()
		const area = preview.area('grass', 1)!
		const middle = Math.floor(area.middle.z) * SIZE + Math.floor(area.middle.x)
		expect(preview.fire(area, rules)).toBe(true)
		run(1)
		expect(part.stateShown).toBe(true)
		expect(shown(middle)).toBe(FOLIAGE_STATE.burning)
		run(2)
		expect(shown(middle)).toBe(FOLIAGE_STATE.burnt)
		expect(terrain.cells['grass.state']).toBeUndefined()
		run(12)
		expect(preview.now).toBeUndefined()
		expect(part.stateShown).toBe(false)
		layers.dispose()
	})

	it('cut the patch, then grow it back over its style’s time, whole once grown; Restore puts all back', () => {
		const { preview, part, run, shown, layers } = drawn()
		const area = preview.area('grass', 1)!
		const cell = area.cells[0]
		preview.ruin(area, 'cut', rules)
		expect(shown(cell)).toBe(FOLIAGE_STATE.cut)
		preview.ruin(area, 'grow', rules)
		expect(shown(cell)).toBe(FOLIAGE_STATE.growing)
		run(3.5)
		expect(shown(cell)).toBe(FOLIAGE_STATE.whole)
		preview.ruin(area, 'scorch', rules)
		expect(shown(cell)).toBe(FOLIAGE_STATE.burnt)
		preview.stop()
		expect(part.stateShown).toBe(false)
		layers.dispose()
	})

	it('walk a walker across the patch, crushing where the style’s rules crush, and take it away; the levels from afar', () => {
		const { preview, world, run, nobody, part, shown, layers } = drawn()
		const area = preview.area('grass', 1)!
		preview.walk(area, rules)
		run(1)
		const walkers = world.walkers(1)
		expect(walkers).toHaveLength(1)
		const under = Math.floor(walkers[0].z) * SIZE + Math.floor(walkers[0].x)
		if (world.terrain.cells.grass![under]) expect(shown(under)).toBe(FOLIAGE_STATE.flattened)
		preview.stop()
		expect(world.walkers).toBe(nobody)
		expect(part.stateShown).toBe(false)
		// drawn as from far off, and back as it stops
		const away: (number | undefined)[] = []
		const showAway = part.showAway.bind(part)
		part.showAway = (distance) => (away.push(distance), showAway(distance))
		preview.away('grass', 'far')
		expect(away[0]).toBeGreaterThan(0)
		preview.stop()
		expect(away.at(-1)).toBeUndefined()
		layers.dispose()
	})
})
