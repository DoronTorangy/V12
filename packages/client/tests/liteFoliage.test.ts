/**
 * The foliage on the renderer (`lite/foliage`), where its logic can be held without a card: the tufts it lays for
 * a table of cells (pinned, snapshots of their bits, where they were checked equal to the old client's layer on
 * Babylon), laid again where cells changed as a layer laid afresh on them lays them, a chunk far off draws the
 * first of its copies and a lighter tuft, a chunk is drawn by the shader that leaves no pixel out until a clearing
 * reaches it, the state's and the walked grass's textures are sent by the rectangles that changed, and the shaders'
 * `#ifdef`s worked out as Babylon's were
 */
import { Terrain } from '@v12-engine/engine'
import type { DataRegion, Renderer } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import type { CellWalker } from '#client/client/cellLayerViews'
import type { FoliageLook } from '#client/client/foliageLook'
import { presetFoliage } from '#client/client/presetFoliage'
import { drawnAt, FoliageStateTexture, FoliageView, FoliageWalk, foliageSource, PARTS, resolve } from '#client/lite/foliage/index'
import { crossData, madeShape } from '#client/lite/foliage/shapes'

interface FakeBatch {
	material: { flags: string }
	matrices: Float32Array
	count: number
	most: number
	run?: [number, number]
	disposed: boolean
	options: { extra: Float32Array; box: Float32Array }
}

/** A renderer that draws nothing and keeps what it was asked */
function fakeRenderer(eye: [number, number, number]) {
	const batches: FakeBatch[] = []
	const writes: { label: string; region?: DataRegion; bytes: number }[] = []
	const renderer = {
		camera: { position: eye, target: [16, 0, 16] },
		sun: { direction: [0, -1, 0], colour: [1, 1, 1] },
		samplers: { picture: {}, map: {} },
		uniforms: (data: Float32Array) => ({ data, resource: {}, write: () => undefined, dispose: () => undefined }),
		texture: async (options: { label: string }) => ({
			...options,
			resource: {},
			write: (data: Uint8Array, region?: DataRegion) => writes.push({ label: options.label, region, bytes: data.length }),
			dispose: () => undefined
		}),
		geometry: (data: { indices: Uint32Array }) => ({ indexCount: data.indices.length, dispose: () => undefined }),
		kindMaterial: (_kind: unknown, options: { flags: string }) => ({ flags: options.flags }),
		batch: (_geometry: unknown, material: { flags: string }, matrices: Float32Array, count: number, options: FakeBatch['options']) => {
			const batch: FakeBatch & Record<string, unknown> = {
				material,
				matrices,
				count,
				most: Infinity,
				disposed: false,
				options,
				touch: (now?: number) => void (batch.count = now ?? batch.count),
				limit: (most: number) => void (batch.most = most),
				range: (first: number, indices: number) => void (batch.run = [first, indices]),
				use: (next: { flags: string }) => void (batch.material = next),
				dispose: () => void (batch.disposed = true)
			}
			batches.push(batch)
			return batch
		}
	}
	return { renderer: renderer as unknown as Renderer, batches, writes }
}

const SIZE = 32
function terrainOf(cells: Uint8Array): Terrain {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = 1 + ((x * 7 + z * 13) % 17) / 34
	return new Terrain(SIZE, SIZE, heights, undefined, { cells: { bush: cells } })
}

/** What pins numbers to their bits: how many, and a hash of them as 32-bit floats */
function bitsOf(values: ArrayLike<number>): [number, number] {
	const words = new Uint32Array(new Float32Array(values).buffer)
	let hash = 2166136261
	for (let i = 0; i < words.length; i++) hash = Math.imul(hash ^ words[i], 16777619) >>> 0
	return [values.length, hash]
}

async function liteLayer(look: FoliageLook, terrain: Terrain, eye: [number, number, number] = [16, 30, -4]) {
	const made = fakeRenderer(eye)
	const view = new FoliageView({ layer: 'bush', renderer: made.renderer, terrain, cells: () => terrain.cells.bush, log: () => undefined }, look)
	view.lay()
	await view.ready
	return { view, ...made }
}

interface Laid {
	matrices: Float32Array
	colors?: Float32Array
	tufts?: Float32Array
	extras?: Float32Array
	count: number
	starts: Uint32Array
}
const chunksOf = (part: unknown) => (part as { grass: (Laid | undefined)[][] }).grass

const LOOK: FoliageLook = {
	...presetFoliage.meadow,
	styles: { 2: presetFoliage.tallGrass, 3: { ...presetFoliage.reeds, light: { footFade: 0.3 } } },
	levels: { mid: 20, far: 40, cull: 70, farKeeps: 0.25 }
}
function cellsOf(): Uint8Array {
	const cells = new Uint8Array(SIZE * SIZE)
	for (let c = 0; c < cells.length; c++) cells[c] = c % 7 === 0 ? 0 : c % 5 === 0 ? 2 : c % 11 === 0 ? 3 : 1
	return cells
}
const frameOf = (walkers: CellWalker[] = []) => ({
	dt: 1 / 60,
	focus: { x: 16, z: 16 },
	wind: { blowing: false, strength: 0, x: 0, z: 0 },
	walkers: () => walkers
})

describe('the grass laid on the renderer', () => {
	it("lays the client's tufts: the same matrices, colours and numbers, chunk by chunk and shape by shape", async () => {
		const terrain = terrainOf(cellsOf())
		const { view } = await liteLayer(LOOK, terrain)
		const lite = chunksOf(view)
		let copies = 0
		const pins: unknown[] = []
		for (let s = 0; s < lite.length; s++)
			for (let key = 0; key < lite[s].length; key++) {
				const now = lite[s][key]
				if (!now) {
					pins.push([s, key, null])
					continue
				}
				pins.push([
					s,
					key,
					now.count,
					Array.from(now.starts),
					bitsOf(now.matrices.subarray(0, now.count * 16)),
					bitsOf(now.extras!.subarray(0, now.count * 8))
				])
				copies += now.count
			}
		expect(copies).toBeGreaterThan(3000)
		expect(view.drawn).toBe(copies)
		expect(pins).toMatchSnapshot()
	})

	it('lays a chunk again where its cells changed, as a layer laid afresh on them does, into the batch it had', async () => {
		const terrain = terrainOf(cellsOf())
		const { view, batches } = await liteLayer(LOOK, terrain)
		const before = batches.length
		const changed = [5 * SIZE + 5, 5 * SIZE + 6, 6 * SIZE + 5]
		for (const cell of changed) terrain.cells.bush[cell] = 0
		view.lay(changed)
		const client = chunksOf((await liteLayer(LOOK, terrainOf(Uint8Array.from(terrain.cells.bush)))).view)
		const lite = chunksOf(view)
		let compared = 0
		for (let s = 0; s < client.length; s++) {
			const was = client[s][0]
			const now = lite[s][0]
			if (!was || !now) continue
			expect(now.count).toBe(was.count)
			expect(now.matrices.subarray(0, was.count * 16)).toEqual(was.matrices.subarray(0, was.count * 16))
			compared++
		}
		expect(compared).toBeGreaterThan(0)
		// (fewer copies fit the arrays it had: no batch made again)
		expect(batches.length).toBe(before)
		expect(batches.every((batch) => !batch.disposed)).toBe(true)
	})

	it('draws the first copies of a chunk far off, the buckets the shader keeps and one more', () => {
		const starts = Uint32Array.from({ length: PARTS + 1 }, (_, bucket) => bucket * 10)
		const far = [20, 40, 0.25]
		const levels = [1, 4, 0]
		expect(drawnAt(10, 320, starts, far, levels)).toBe(320)
		expect(drawnAt(20, 320, starts, far, levels)).toBe(320)
		// half way from mid to far: 0.625 kept, 20 buckets and one more
		expect(drawnAt(30, 320, starts, far, levels)).toBe(210)
		// past far: a quarter, 8 buckets and one more
		expect(drawnAt(60, 320, starts, far, levels)).toBe(90)
		// a part from mid said (`midKeeps` a half, faded over 4 cells): a half 4 cells past mid
		expect(drawnAt(24, 320, starts, far, [0.5, 4, 1])).toBe(170)
		// no thinning: all of it at any distance
		expect(drawnAt(500, 320, starts, [0, 1, 1], levels)).toBe(320)
	})

	it('gives a chunk its level by its distance: fewer copies, a lighter tuft, none past where it ends', async () => {
		const terrain = terrainOf(new Uint8Array(SIZE * SIZE).fill(1))
		const { view, batches, renderer } = await liteLayer(LOOK, terrain, [16, 6, -30])
		view.frame(frameOf())
		// the row of chunks nearest the camera is past mid (30 cells off), the far row past far: fewer of each drawn
		const near = batches.filter((batch) => batch.options.box[2] < 8)
		const far = batches.filter((batch) => batch.options.box[2] > 8)
		expect(near.length).toBeGreaterThan(0)
		for (const batch of near) expect(batch.most).toBeLessThan(batch.count)
		for (const batch of far) expect(batch.most).toBeLessThanOrEqual(Math.max(...near.map((each) => each.most)))
		// the meadow's blades are lighter further off: a run of the geometry's indices that is not its first
		expect(batches.some((batch) => batch.run && batch.run[0] > 0)).toBe(true)
		// from where nothing is left of it: none drawn
		;(renderer.camera as unknown as { position: number[] }).position = [16, 6, -200]
		view.frame(frameOf())
		expect(batches.every((batch) => batch.most === 0)).toBe(true)
		// and back: all of the nearest again
		;(renderer.camera as unknown as { position: number[] }).position = [16, 6, 16]
		view.frame(frameOf())
		expect(batches.some((batch) => batch.most === batch.count)).toBe(true)
	})

	it('draws a chunk by the shader that leaves no pixel out until a clearing reaches it', async () => {
		const terrain = terrainOf(new Uint8Array(SIZE * SIZE).fill(1))
		const { view, batches } = await liteLayer({ ...presetFoliage.tallGrass }, terrain, [16, 20, 0])
		view.frame(frameOf())
		expect(batches.every((batch) => batch.material.flags.includes('solid'))).toBe(true)
		expect(view.stats.seenThrough).toBe(0)
		// one of the player's own in the grass: the chunks its clearing reaches may leave pixels out, the others not
		const walker: CellWalker = { id: 1, x: 4, z: 4, moving: false, own: true, radius: 0.5 }
		view.frame(frameOf([walker]))
		const seen = batches.filter((batch) => !batch.material.flags.includes('solid'))
		expect(seen.length).toBeGreaterThan(0)
		expect(seen.length).toBeLessThan(batches.length)
		for (const batch of seen) expect(batch.options.box[0]).toBeLessThan(8)
		// gone again: all solid
		view.frame(frameOf())
		expect(batches.every((batch) => batch.material.flags.includes('solid'))).toBe(true)
	})
})

describe("the foliage's textures", () => {
	it('sends the state by the squares of 16 cells that changed, the whole where more than half did', () => {
		const state = new FoliageStateTexture(64, 48)
		const sent: (DataRegion | undefined)[] = []
		state.attach({ write: (_data, region) => sent.push(region) })
		expect(sent).toEqual([undefined])
		sent.length = 0
		state.set(5 * 64 + 5, 0, 3)
		state.set(6 * 64 + 5, 3, 9)
		state.set(40 * 64 + 60, 0, 2)
		state.upload()
		expect(sent).toEqual([
			{ x: 0, y: 0, width: 16, height: 16 },
			{ x: 48, y: 32, width: 16, height: 16 }
		])
		// nothing changed: nothing sent; the same byte again is no change
		sent.length = 0
		expect(state.set(5 * 64 + 5, 0, 3)).toBe(false)
		state.upload()
		expect(sent).toEqual([])
		// more than half of the squares: all of it at once
		for (let z = 0; z < 48; z += 16) for (let x = 0; x < 64; x += 16) if ((x + z) % 32 === 0 || z === 16) state.set(z * 64 + x, 2, 200)
		state.upload()
		expect(sent).toEqual([undefined])
	})

	it('sends the walked grass by the bands of rows that changed, as far across as they did, two texels a cell', () => {
		const walk = new FoliageWalk(64, 64)
		const sent: { region?: DataRegion; bytes: number }[] = []
		walk.attach({ write: (data, region) => sent.push({ region, bytes: data.length }) })
		sent.length = 0
		const cells = new Uint8Array(64 * 64).fill(1)
		walk.setLook({ flatten: 0.5 }, () => ({ flatten: 0.5 }))
		walk.advance(1)
		walk.push(20.5, 10.5, 1, cells)
		walk.upload()
		// cells 18 to 22 across (its reach of 1.6 each way), in the band of rows 8 to 15
		expect(sent).toEqual([{ region: { x: 36, y: 8, width: 10, height: 8 }, bytes: 10 * 8 * 4 }])
		sent.length = 0
		walk.upload()
		expect(sent).toEqual([])
	})
})

describe("the foliage's shaders", () => {
	it("works out the conditions Babylon's shaders were written with", () => {
		const source = [
			'a',
			'#ifdef X',
			'b',
			'#else',
			'c',
			'#endif',
			'#if defined(X) || defined(Y) && defined(Z)',
			'd',
			'#endif',
			'#ifndef Y',
			'e',
			'#endif'
		].join('\n')
		expect(resolve(source, new Set(['X']))).toBe('a\nb\nd\ne')
		expect(resolve(source, new Set(['Y']))).toBe('a\nc')
		expect(resolve(source, new Set(['Y', 'Z']))).toBe('a\nc\nd')
	})

	it('leaves a pixel out only in the variants that must', () => {
		expect(foliageSource('grass', 'solid')).not.toContain('discard')
		expect(foliageSource('grass', '')).toContain('discard')
		expect(foliageSource('grass', 'solid picture cutout:0.5')).toContain('discard')
		expect(foliageSource('plain', 'solid')).not.toContain('discard')
		expect(foliageSource('plain', '')).toContain('discard')
		// no condition of Babylon's is left in what the card is handed
		for (const source of [foliageSource('grass', ''), foliageSource('model', 'cutout'), foliageSource('plain', 'solid')])
			expect(source).not.toMatch(/^\s*#/m)
	})
})

describe('the cards of a cross', () => {
	it('stand their picture upright: its top, the first row of it, at the top of the card', () => {
		const { positions, uvs } = crossData(madeShape({ kind: 'cross', cards: 2 }, undefined))
		for (let i = 0; i < positions.length / 3; i++) expect(uvs![i * 2 + 1]).toBe(1 - positions[i * 3 + 1])
	})
})
