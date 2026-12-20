/**
 * The lite twin of `foliageTiles.test.ts`: grass grown from the ground's paint (`FoliageLook.on`), the ready-made
 * looks (`presetFoliage`) and flowers mixed into grass (`scatter`), on the lite `FoliageView` over the test renderer
 * (`@v12-engine/render/testing`). Grass grows on the tiles named with no cell of the layer painted, at the density of
 * its own style; a tile painted lays again only the chunks it is in; a cell painted with the layer by hand is drawn as
 * painted; each ready-made look draws, in code and as a style; flowers are laid in the grass's chunks, a batch a chunk
 * a shape whatever the styles that scatter it. What the old file read off Babylon's thin instances is read off the
 * view's chunks (their matrices, and each copy's colour and tuft: its style first)
 */
import { Terrain } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { FOLIAGE_TILE_STYLE, type FoliageLook, layFoliageLook } from '#client/client/foliageLook'
import { readMapBushes } from '#client/client/maps/mapBushes'
import { PRESET_FOLIAGE_NAMES, presetFoliage, type PresetFoliageName } from '#client/client/presetFoliage'
import { FoliageView } from '#client/lite/foliage/index'

const SIZE = 64
const TILESET = ['grass', 'darkGrass', 'dirt', 'road']
const GRASS = 1
const DIRT = 3

/** A map of `SIZE` cells, its left half grass and its right half dirt, the layer painted as given (nothing when left out) */
async function fieldOf(look: FoliageLook, options: { cells?: Uint8Array; values?: number[] } = {}) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: [SIZE / 2, 30, SIZE / 2 - 20], target: [SIZE / 2, 0, SIZE / 2] })
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1)).fill(1)
	const tiles = new Uint8Array(SIZE * SIZE)
	for (let c = 0; c < tiles.length; c++) tiles[c] = c % SIZE < SIZE / 2 ? GRASS : DIRT
	const terrain = new Terrain(SIZE, SIZE, heights, undefined, { tiles, ...(options.cells && { cells: { bush: options.cells } }) })
	const logged: string[] = []
	const view = new FoliageView(
		{
			layer: 'bush',
			renderer,
			terrain,
			cells: () => terrain.cells.bush,
			log: (message) => void logged.push(message),
			tileset: () => TILESET,
			...(options.values && { values: () => options.values })
		},
		look
	)
	view.lay()
	await view.ready
	return { view, renderer, terrain, logged, dispose: () => view.dispose() }
}

interface Chunk {
	matrices: Float32Array
	extras: Float32Array
	count: number
}
/** The view's chunks of grass, by shape (the layer's first, then the flowers' and the styles' own) and chunk */
const shapesOf = (view: FoliageView) => (view as unknown as { grass: (Chunk | undefined)[][] }).grass

/** Every copy laid of these shapes (all where left out): the cell under its foot, its style, its shape, its tip's colour, its height */
function copiesOf(view: FoliageView, shapes?: (shape: number) => boolean) {
	const out: { cell: number; style: number; shape: number; tip: number[]; height: number }[] = []
	shapesOf(view).forEach((chunks, shape) => {
		if (shapes && !shapes(shape)) return
		for (const chunk of chunks) {
			if (!chunk) continue
			for (let i = 0; i < chunk.count; i++) {
				const x = chunk.matrices[i * 16 + 12]
				const z = chunk.matrices[i * 16 + 14]
				out.push({
					cell: Math.floor(z) * SIZE + Math.floor(x),
					style: chunk.extras[i * 8 + 4],
					shape,
					tip: [...chunk.extras.subarray(i * 8, i * 8 + 3)],
					height: chunk.matrices[i * 16 + 5]
				})
			}
		}
	})
	return out
}
/** The chunks with copies laid: what the old file counted as meshes */
const laidChunks = (view: FoliageView) => shapesOf(view).flatMap((chunks) => chunks.filter((chunk) => chunk && chunk.count > 0)).length

const ON: FoliageLook = { density: 3, on: { tiles: ['grass', 'darkGrass'] } }

describe('grass from the ground’s paint (foliageTiles.test.ts)', () => {
	it('grows on the tiles named with no cell of the layer painted, as its own style, a tuft a cell', async () => {
		const field = await fieldOf(ON)
		const copies = copiesOf(field.view)
		expect(field.terrain.cells.bush).toBeUndefined()
		expect(copies.length).toBe((SIZE * SIZE) / 2)
		for (const copy of copies) {
			expect(field.terrain.tiles[copy.cell]).toBe(GRASS)
			expect(copy.style).toBe(FOLIAGE_TILE_STYLE)
		}
		expect(field.view.tileCells!.cells.filter((value) => value === FOLIAGE_TILE_STYLE).length).toBe((SIZE * SIZE) / 2)
		field.dispose()
	})

	it('grows nowhere without it, and nowhere where the game names no tiles', async () => {
		const none = await fieldOf({ density: 3 })
		expect(none.view.drawn).toBe(0)
		expect(none.view.tileCells).toBeUndefined()
		none.dispose()
	})

	it('a tile painted lays again only the chunks it is in, and the grass follows it both ways', async () => {
		const field = await fieldOf(ON)
		const chunks = field.view.chunks!
		const before = field.view.drawn
		const square: number[] = []
		for (let z = 2; z < 12; z++) for (let x = 2; x < 12; x++) square.push(z * SIZE + x)
		for (const c of square) field.terrain.tiles[c] = DIRT
		const laid = chunks.laidCount
		field.view.lay(square)
		expect(chunks.laidCount - laid).toBe(1)
		expect(field.view.drawn).toBe(before - 100)
		expect(copiesOf(field.view).some((copy) => square.includes(copy.cell))).toBe(false)
		const right: number[] = []
		for (let z = 2; z < 12; z++) for (let x = 34; x < 44; x++) right.push(z * SIZE + x)
		for (const c of right) field.terrain.tiles[c] = GRASS
		field.view.lay(right)
		expect(chunks.laidCount - laid).toBe(2)
		expect(field.view.drawn).toBe(before)
		expect(copiesOf(field.view).filter((copy) => right.includes(copy.cell)).length).toBe(100)
		field.dispose()
	})

	it('a cell painted with the layer is drawn as painted: its style, on any tile, and a style drawn as nothing keeps it bare', async () => {
		const cells = new Uint8Array(SIZE * SIZE)
		cells[5 * SIZE + 5] = 2
		cells[5 * SIZE + 50] = 2
		cells[6 * SIZE + 6] = 3
		const field = await fieldOf({ ...ON, styles: { 2: { density: 2 }, 3: false } }, { cells })
		const copies = copiesOf(field.view)
		expect(copies.filter((copy) => copy.cell === 5 * SIZE + 5).map((copy) => copy.style)).toEqual([2, 2])
		expect(copies.filter((copy) => copy.cell === 5 * SIZE + 50).map((copy) => copy.style)).toEqual([2, 2])
		expect(copies.filter((copy) => copy.cell === 6 * SIZE + 6)).toEqual([])
		field.terrain.cells.bush![6 * SIZE + 6] = 0
		field.view.lay([6 * SIZE + 6])
		expect(
			copiesOf(field.view)
				.filter((copy) => copy.cell === 6 * SIZE + 6)
				.map((copy) => copy.style)
		).toEqual([FOLIAGE_TILE_STYLE])
		field.dispose()
	})

	it('grows as a style the game names where it says one, that style’s look and density, unnamed values or not', async () => {
		const field = await fieldOf({ density: 1, styles: { 4: { density: 2 } }, on: { tiles: ['grass'], style: 4 } }, { values: [1, 4] })
		const copies = copiesOf(field.view)
		expect(copies.length).toBe(SIZE * SIZE)
		expect(new Set(copies.map((copy) => copy.style))).toEqual(new Set([4]))
		expect(field.logged).toEqual([])
		field.dispose()
	})

	it('is shorter than the layer where it says no style, and takes what styles[255] says', async () => {
		const field = await fieldOf({ height: 2, density: 3, on: { tiles: ['grass'] }, styles: { [FOLIAGE_TILE_STYLE]: { density: 2 } } })
		const heights = copiesOf(field.view).map((copy) => copy.height)
		expect(heights.length).toBe(SIZE * SIZE)
		expect(Math.max(...heights)).toBeLessThanOrEqual(1.4 * 1.25 + 1e-4)
		expect(Math.min(...heights)).toBeGreaterThanOrEqual(1.4 * 0.8 - 1e-4)
		field.dispose()
	})

	it('a look whose tiles change is made anew; one that changes the rest of the look is taken in place', async () => {
		const field = await fieldOf(ON)
		expect(field.view.relook({ ...ON, height: 2 })).toBe(true)
		expect(field.view.relook({ ...ON, on: { tiles: ['dirt'] } })).toBe(false)
		field.dispose()
	})

	it('reads as data, the layer’s alone: a style that says it is refused, and the files lay it whole', () => {
		expect(readMapBushes({ on: { tiles: ['grass'], density: 1, height: 0.5, style: 3 } }, 'look')).toEqual({
			on: { tiles: ['grass'], density: 1, height: 0.5, style: 3 }
		})
		expect(() => readMapBushes({ on: { tiles: 'grass' } }, 'look')).toThrow(/look.on.tiles is a list/)
		expect(() => readMapBushes({ on: { tiles: ['grass'], style: 0 } }, 'look')).toThrow(/look.on.style/)
		expect(() => readMapBushes({ styles: { 2: { on: { tiles: ['grass'] } } } }, 'look')).toThrow(/look.styles.2.on: not a field/)
		expect(layFoliageLook({ on: { tiles: ['grass'], density: 2 } }, { on: { tiles: ['snow'] } })).toEqual({ on: { tiles: ['snow'] } })
	})
})

describe('the ready-made looks (foliageTiles.test.ts)', () => {
	it('are the eight, each named for the editor', () => {
		expect(Object.keys(presetFoliage).sort()).toEqual(['dryGrass', 'hedge', 'meadow', 'reeds', 'snowGrass', 'tallGrass', 'thicket', 'wheat'])
		expect(Object.keys(PRESET_FOLIAGE_NAMES).sort()).toEqual(Object.keys(presetFoliage).sort())
	})

	for (const name of Object.keys(presetFoliage) as PresetFoliageName[])
		it(`${name} reads as data and draws, in code and as a style`, async () => {
			const look = presetFoliage[name]
			expect(readMapBushes(structuredClone(look), name)).toEqual(look)
			const own = await fieldOf(look, { cells: new Uint8Array(SIZE * SIZE).fill(1) })
			expect(own.view.drawn).toBeGreaterThan(SIZE * SIZE)
			own.dispose()
			const styled = await fieldOf({ styles: { 2: look } }, { cells: new Uint8Array(SIZE * SIZE).fill(2) })
			expect(styled.view.drawn).toBeGreaterThan(SIZE * SIZE)
			styled.dispose()
		})
})

describe('flowers mixed into grass (foliageTiles.test.ts)', () => {
	const FLOWERS: FoliageLook = {
		density: 3,
		scatter: [
			{
				density: 0.5,
				colors: [
					[1, 0, 0],
					[0, 0, 1]
				]
			}
		]
	}
	const grass = (shape: number) => shape === 0
	const flowers = (shape: number) => shape > 0

	it('are laid in the grass’s chunks, a batch a chunk of their own shape, about their density a cell, their tips their colours', async () => {
		const field = await fieldOf(FLOWERS, { cells: new Uint8Array(SIZE * SIZE).fill(1) })
		const tufts = copiesOf(field.view, grass)
		const laid = copiesOf(field.view, flowers)
		expect(tufts.length).toBe(SIZE * SIZE * 3)
		expect(laid.length).toBeGreaterThan(SIZE * SIZE * 0.4)
		expect(laid.length).toBeLessThan(SIZE * SIZE * 0.6)
		for (const { tip } of laid) expect(tip[1]).toBeLessThan(0.2)
		expect(laid.some(({ tip }) => tip[0] > 0.5)).toBe(true)
		expect(laid.some(({ tip }) => tip[2] > 0.5)).toBe(true)
		const chunks = (SIZE / 16) ** 2
		expect(laidChunks(field.view)).toBe(chunks * 2)
		field.dispose()
	})

	it('of one shape in two styles share their batch a chunk: no draw call more for the second', async () => {
		const cells = new Uint8Array(SIZE * SIZE)
		for (let c = 0; c < cells.length; c++) cells[c] = c % 2 ? 1 : 2
		const two: FoliageLook = { ...FLOWERS, styles: { 2: { colors: { tip: [0.8, 0.7, 0.3] }, scatter: [{ density: 1, colors: [[1, 1, 0]] }] } } }
		const field = await fieldOf(two, { cells, values: [1, 2] })
		const chunks = (SIZE / 16) ** 2
		expect(laidChunks(field.view)).toBe(chunks * 2)
		const laid = copiesOf(field.view, flowers)
		expect(new Set(laid.map((copy) => copy.style))).toEqual(new Set([1, 2]))
		expect(laid.filter((copy) => copy.style === 2).length).toBe((SIZE * SIZE) / 2)
		field.dispose()
	})

	it('grow with the grass from the ground’s paint, and go where it goes', async () => {
		const field = await fieldOf({ ...FLOWERS, on: { tiles: ['grass'], density: 2 } })
		const laid = copiesOf(field.view, flowers)
		expect(laid.length).toBeGreaterThan(0)
		for (const copy of laid) expect(field.terrain.tiles[copy.cell]).toBe(GRASS)
		field.dispose()
	})

	it('read as data, and a wrong one is refused naming it', () => {
		const scatter = [{ density: 0.2, height: 0.5, colors: [[1, 1, 1]], sizes: [0.8, 1.2], shape: { kind: 'tuft', blades: 3 } }]
		expect(readMapBushes({ scatter }, 'look')).toEqual({ scatter })
		expect(() => readMapBushes({ scatter: [{ height: 1 }] }, 'look')).toThrow(/look.scatter\[0\].density is wanted/)
		expect(() => readMapBushes({ scatter: [{ density: 1, colors: [[2, 0, 0]] }] }, 'look')).toThrow(/look.scatter\[0\].colors\[0\]/)
	})
})
