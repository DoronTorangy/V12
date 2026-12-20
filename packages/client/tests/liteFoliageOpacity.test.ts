/**
 * The lite twin of `foliageOpacity.test.ts`, beside `liteShaderText` (the pattern of 16 pixels in the see-through's
 * order, by the pixel's place, left out): how much of grass is seen on the renderer (`lite/foliage` `FoliageView` in
 * the lite layers, `LiteCellLayers`, changed through the client's own `foliageHandle` as `client.foliage` is on lite).
 * A look written before opacity draws the same, number for number (whole colours, no opacity in the style table); how
 * much of the foot, tip, tint, crushed, burnt and stops is not seen written into the style table; a change of those lays
 * nothing again, a patch's opacity lays its style's chunks alone, a copy's own laid with it; the reader takes
 * `[r, g, b, a]` and refuses what it should (the client's `readMapBushes`, which lite reads with); a chunk drawn by the
 * shader that leaves no pixel out (`solid`) unless a clearing reaches it, a style is seen through in part or it has copies
 * partly seen; the pattern by the copy's own turn and the pixel, never the clock, the solid variant with no discard, the
 * grass not blended; a clearing over a box by its nearest point.
 *
 * Obsolete on lite: the plugin's code at Babylon's points in GLSL and WGSL (`CUSTOM_FRAGMENT_MAIN_BEGIN`, `#ifndef
 * FOLIAGE_SOLID`, `color.a = 1.0` before the fog) and its defines a mesh (`prepareDefines`): the renderer's grass is one
 * WGSL of its own, its variants by flags (`FOLIAGE_GRASS.view(flags)`), a chunk's by the material its batch is drawn with.
 */
import { Terrain } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { foliageHandle, type FoliageHandleViews } from '#client/client/foliageHandle'
import type { FoliageLook } from '#client/client/foliageLook'
import { readMapBushes } from '#client/client/maps/mapBushes'
import { clearedOver, FOLIAGE_GRASS, FoliageView, seenThroughStyles } from '#client/lite/foliage/index'
import { DITHER } from '#client/lite/foliage/shaders'
import { FOLIAGE_STYLE_ROW, FOLIAGE_STYLE_ROWS } from '#client/lite/foliage/textures'
import { foliage, LiteCellLayers } from '#client/lite/layers/LiteCellLayers'

const SIZE = 64
/** The chunks holding style 2: all of the first, and a cell of the sixth */
const CHUNKS_OF_2 = [0, 5]
const FOOT = [0.2, 0.42, 0.12] as const
const TIP = [0.55, 0.72, 0.28] as const

function grassCells(): Uint8Array {
	const cells = new Uint8Array(SIZE * SIZE).fill(1)
	for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) cells[z * SIZE + x] = 2
	cells[20 * SIZE + 20] = 2
	return cells
}

/** The lite layers over a 64 by 64 map, `grass` drawn with the look given */
async function screen(look: FoliageLook) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: [SIZE / 2, 30, SIZE / 2 - 20], target: [SIZE / 2, 0, SIZE / 2] })
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { grass: grassCells() } })
	const layers = new LiteCellLayers(renderer, terrain, { grass: foliage(look) })
	const part = () => layers.of('grass').find((each) => each instanceof FoliageView) as FoliageView
	await part().ready
	const handle = foliageHandle(layers as unknown as FoliageHandleViews, 'grass')!
	const laid = () => part().chunks!.laidCount
	const chunks = () =>
		(
			part() as unknown as {
				grass: ({ extras: Float32Array; matrices: Float32Array; count: number; batch: TestBatch; solid: boolean } | undefined)[][]
			}
		).grass[0]
	/** Every copy of the layer's own shape, chunk after chunk: its matrix, its colour, its own numbers */
	const buffers = () => {
		const colors: number[] = []
		const tufts: number[] = []
		const matrices: number[] = []
		for (const chunk of chunks()) {
			if (!chunk) continue
			for (let i = 0; i < chunk.count; i++) {
				colors.push(...chunk.extras.subarray(i * 8, i * 8 + 4))
				tufts.push(...chunk.extras.subarray(i * 8 + 4, i * 8 + 8))
			}
			matrices.push(...chunk.matrices.subarray(0, chunk.count * 16))
		}
		return { colors, tufts, matrices }
	}
	const row = (style: number, at: number) => [0, 1, 2, 3].map((channel) => part().styleTable.get(style, at, channel))
	return { renderer, layers, part, handle, laid, buffers, row, chunks }
}

const clear = (seen: number) => Math.round((1 - seen) * 255)

describe('how much of grass is seen on lite (foliageOpacity.test.ts)', () => {
	const old: FoliageLook = {
		density: 2,
		colors: { foot: [...FOOT], tip: [...TIP], tint: [1, 0.9, 0.8], patches: { amount: 0.5, to: [0.6, 0.5, 0.3] } },
		ruined: { crushed: [0.5, 0.4, 0.2], burnt: [0.1, 0.1, 0.1] },
		styles: { 2: { colors: { tip: [0.9, 0.8, 0.2], stops: [{ at: 0.5, color: [0.4, 0.6, 0.2] }] } } }
	}

	it('draws a look written before it the same, number for number: whole colours, no opacity in the table', async () => {
		const before = await screen(old)
		const whole: FoliageLook = {
			density: 2,
			colors: { foot: [...FOOT, 1], tip: [...TIP, 1], tint: [1, 0.9, 0.8, 1], patches: { amount: 0.5, to: [0.6, 0.5, 0.3, 1] } },
			ruined: { crushed: [0.5, 0.4, 0.2, 1], burnt: [0.1, 0.1, 0.1, 1] },
			styles: { 2: { colors: { tip: [0.9, 0.8, 0.2, 1], stops: [{ at: 0.5, color: [0.4, 0.6, 0.2, 1] }] } } }
		}
		const after = await screen(whole)
		const a = before.buffers()
		const b = after.buffers()
		expect(a.colors.length).toBeGreaterThan(1000)
		expect(b.colors).toEqual(a.colors)
		expect(b.matrices).toEqual(a.matrices)
		for (let i = 3; i < a.colors.length; i += 4) expect(a.colors[i]).toBe(1)
		for (const style of [1, 2]) {
			expect(before.row(style, FOLIAGE_STYLE_ROW.opacity)).toEqual([0, 0, 0, 0])
			expect(before.row(style, FOLIAGE_STYLE_ROW.opacity + 1)).toEqual([0, 0, 0, 0])
			for (let at = 0; at < FOLIAGE_STYLE_ROW.opacity; at++) expect(after.row(style, at)).toEqual(before.row(style, at))
		}
		expect(FOLIAGE_STYLE_ROWS).toBeGreaterThanOrEqual(FOLIAGE_STYLE_ROW.opacity + 2)
	})

	it('writes how much is not seen into the style table: foot, tip, tint, burnt; the stops and the crushed', async () => {
		const { row } = await screen({
			colors: { foot: [...FOOT, 0.8], tip: [...TIP, 0.2], tint: [1, 1, 1, 0.5] },
			ruined: { crushed: [0.5, 0.4, 0.2, 0.6], burnt: [0.1, 0.1, 0.1, 0] },
			styles: { 2: { colors: { stops: [{ at: 0.7, color: [0.4, 0.6, 0.2, 0.4] }] } } }
		})
		expect(row(1, FOLIAGE_STYLE_ROW.opacity)).toEqual([clear(0.8), clear(0.2), clear(0.5), clear(0)])
		expect(row(1, FOLIAGE_STYLE_ROW.opacity + 1)).toEqual([0, 0, clear(0.6), 0])
		expect(row(2, FOLIAGE_STYLE_ROW.opacity + 1).slice(0, 2)).toEqual([clear(0.4), clear(0.4)])
	})

	it('lays nothing again for a change of how much the foot, tip, tint, crushed or burnt is seen: the style table alone', async () => {
		const { handle, laid, row, buffers } = await screen({ density: 2, styles: { 2: { colors: { tip: [0.9, 0.8, 0.2] } } } })
		const before = laid()
		const copies = buffers().colors
		handle.setStyle(2, { colors: { tip: [0.9, 0.8, 0.2, 0.3], foot: [...FOOT, 0.9], tint: [1, 1, 1, 0.6] } })
		handle.setStyle(2, { ruined: { crushed: [0.5, 0.4, 0.2, 0.5], burnt: [0, 0, 0, 0.5] } })
		expect(laid()).toBe(before)
		expect(buffers().colors).toEqual(copies)
		expect(row(2, FOLIAGE_STYLE_ROW.opacity)).toEqual([clear(0.9), clear(0.3), clear(0.6), clear(0.5)])
		expect(row(1, FOLIAGE_STYLE_ROW.opacity)).toEqual([0, 0, 0, 0])
	})

	it('lays only the chunks of the style whose patches’ opacity changes: a copy’s own, laid with it', async () => {
		const { handle, laid, buffers } = await screen({ density: 2, colors: { patches: { amount: 1, scale: 4, to: [0.6, 0.5, 0.3] } } })
		const before = laid()
		handle.setStyle(2, { colors: { patches: { amount: 1, scale: 4, to: [0.6, 0.5, 0.3, 0] } } })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		const { colors, tufts } = buffers()
		const seen = (style: number) => colors.filter((_, i) => i % 4 === 3 && tufts[i - 3] === style)
		// (a copy's fourth carries its turn in the pattern besides how much of it is seen: under 1 where any is not)
		expect(seen(2).some((alpha) => alpha % 2 < 0.9)).toBe(true)
		expect(seen(1).every((alpha) => alpha === 1)).toBe(true)
	})
})

describe('what the reader takes of opacity on lite (foliageOpacity.test.ts: readMapBushes)', () => {
	it('takes [r, g, b, a] where a colour of grass is, and [r, g, b] as ever; refuses an alpha out of range, a colour of five, an alpha on light', () => {
		const look = {
			color: [0.1, 0.2, 0.3, 0.5],
			tip: [0.4, 0.5, 0.6],
			colors: { foot: [0.1, 0.2, 0.3, 0.4], tip: [0.4, 0.5, 0.6, 0], tint: [1, 1, 1, 0.5] },
			ruined: { crushed: [0.5, 0.4, 0.2, 0.5], burnt: [0, 0, 0, 0.3] }
		}
		expect(readMapBushes(look, 'bush')).toEqual(look)
		expect(() => readMapBushes({ colors: { tip: [0.4, 0.5, 0.6, 1.5] } }, 'bush')).toThrow(/tip\[3\]/)
		expect(() => readMapBushes({ colors: { foot: [0.4, 0.5, 0.6, 1, 1] } }, 'bush')).toThrow(/\[r, g, b, a\]/)
		expect(() => readMapBushes({ fire: { color: [1, 0.5, 0.1, 0.5] } }, 'bush')).toThrow(/\[r, g, b\]/)
	})
})

describe('the pattern opacity is drawn by, on lite (foliageOpacity.test.ts)', () => {
	it('keeps as many pixels of 16 as is seen, by the copy’s own turn and the pixel, never the clock; the solid variant leaves none out', () => {
		for (const seen of [0, 0.25, 0.5, 0.8, 1]) {
			const kept = DITHER.filter((order) => !(1 - seen > (order + 0.5) / 16)).length
			expect(Math.abs(kept - seen * 16)).toBeLessThanOrEqual(1)
		}
		const seenThrough = FOLIAGE_GRASS.view('')
		expect(seenThrough).toMatch(/foliageTurn/)
		expect(seenThrough).toMatch(/position\.xy/)
		expect(seenThrough).toMatch(/discard/)
		// the copy's place in the pattern only where any of it is partly seen, or seen through
		expect(seenThrough).toMatch(/see > 0\.0 \|\| foliageSeen < 0\.999/)
		// no clock in it: the pattern stands still (what decides a pixel, from how much is seen to the discard)
		const pattern = seenThrough.slice(seenThrough.indexOf('var foliageSeen'), seenThrough.indexOf('discard', seenThrough.indexOf('var foliageSeen')))
		expect(pattern).toMatch(/foliageTurn/)
		expect(pattern).not.toMatch(/time|foliageRuin\.x/)
		expect(FOLIAGE_GRASS.view('solid')).not.toMatch(/discard/)
	})

	it('is drawn by a grass that is not blended: what is left is whole', async () => {
		const { renderer } = await screen({ density: 2 })
		const batches = renderer.live((batch) => !!batch.options.box && batch.count > 0)
		expect(batches.length).toBeGreaterThan(0)
		expect(batches.every((batch) => !batch.material.blend)).toBe(true)
	})
})

describe('grass that leaves no pixel out on lite (foliageOpacity.test.ts)', () => {
	const plain: FoliageLook = { density: 2, colors: { foot: [...FOOT], tip: [...TIP] } }
	/** Whether each chunk of the layer's own shape is drawn leaving no pixel out now, by its key */
	const solidity = (made: Awaited<ReturnType<typeof screen>>) => {
		;(made.part() as unknown as { solidify(): void }).solidify()
		const out = new Map<number, boolean>()
		made.chunks().forEach((chunk, key) => chunk && out.set(key, (chunk.batch.material as unknown as { flags: string }).flags.includes('solid')))
		return out
	}

	it('leaves the pattern out of every chunk where nothing is partly seen and nobody clears it, and puts it back where one does', async () => {
		const made = await screen(plain)
		const all = solidity(made)
		expect(all.size).toBeGreaterThan(2)
		expect([...all.values()].every(Boolean)).toBe(true)
		const { clearings } = made.part().frameState
		clearings.set([8, 8, 1.9, 1])
		const cleared = solidity(made)
		expect(cleared.get(0)).toBe(false)
		expect([...cleared.values()].filter(Boolean).length).toBe(all.size - 1)
		clearings.fill(0)
		expect([...solidity(made).values()].every(Boolean)).toBe(true)
	})

	it('keeps the pattern where a style is seen through in part, or a chunk has copies partly seen', async () => {
		const through = await screen({ ...plain, colors: { foot: [...FOOT], tip: [...TIP, 0.5] } })
		expect(seenThroughStyles(through.part().styleTable)).toBe(true)
		expect([...solidity(through).values()].some(Boolean)).toBe(false)
		const patches = await screen({ ...plain, colors: { foot: [...FOOT], tip: [...TIP], patches: { amount: 1, to: [0.6, 0.5, 0.3, 0.5] } } })
		expect(seenThroughStyles(patches.part().styleTable)).toBe(false)
		expect([...solidity(patches).values()].some(Boolean)).toBe(false)
		expect(seenThroughStyles((await screen(plain)).part().styleTable)).toBe(false)
	})

	it('finds a clearing over a box by the nearest point of it, a cell more than its reach', () => {
		const box = new Float32Array([10, 0, 10, 20, 1, 20])
		const at = (x: number, z: number, reach = 1.9, on = 1) => clearedOver(box, new Float32Array([x, z, reach, on, 0, 0, 0, 0]))
		expect(at(15, 15)).toBe(true)
		expect(at(7.2, 15)).toBe(true)
		expect(at(7, 15)).toBe(false)
		expect(at(15, 22.8)).toBe(true)
		expect(at(15, 23)).toBe(false)
		expect(at(8.1, 8.1)).toBe(true)
		expect(at(7.9, 7.9)).toBe(false)
		expect(at(15, 15, 1.9, 0)).toBe(false)
	})
})
