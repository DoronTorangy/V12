/**
 * The lite twin of `foliageChunks.test.ts`: grass laid and drawn by chunks of the map on the renderer (`lite/foliage`
 * `FoliageView` on the test renderer, which lays and keeps its chunks with the client's own `foliageChunks.ts`:
 * `FoliageChunks`, `FoliagePool`, held here as the old file held them). A chunk is a batch of its own with real bounds
 * (`BatchOptions.box`); a change of cells lays again only the chunk it is in, into the arrays and the batch it had, the
 * copies of its other cells as they were; each tuft the one the grass always laid for the same cell and tuft; each style
 * as its look says, a style not drawn laid nowhere, its sway in the style table; the levels nearer at a lower detail; the
 * values the game names read again as a look is taken in place; the state of each cell written into the texture the
 * shader reads; a whole map laid a piece a frame within the budget, what is in view at once; a far chunk drawing the
 * first of its copies only and none past where they fade out; its batches and textures let go of.
 */
import { foliageStateLayer, Terrain } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { FOLIAGE_CHUNK, FOLIAGE_LEVEL, FoliageChunks, FoliagePool, pooledCount } from '#client/client/foliageChunks'
import type { FoliageLook } from '#client/client/foliageLook'
import { FrameBudget } from '#client/client/frameBudget'
import { cellHash } from '#client/lite/foliage/bushes'
import type { CellLayerContext, CellLayerFrame } from '#client/lite/foliage/context'
import { FoliageView } from '#client/lite/foliage/index'
import { FOLIAGE_STATE_CHANNEL, SWAY_STEP } from '#client/lite/foliage/textures'

const SIZE = 64

async function layerOf(
	look: FoliageLook,
	options: {
		cells?: Uint8Array
		budget?: FrameBudget
		size?: number
		eye?: [number, number, number]
		target?: [number, number, number]
		values?: () => readonly number[]
	} = {}
) {
	const size = options.size ?? SIZE
	const renderer = createTestRenderer({ map: { width: size, depth: size } })
	Object.assign(renderer.camera, { position: options.eye ?? [size / 2, 30, size / 2 - 20], target: options.target ?? [size / 2, 0, size / 2] })
	const heights = new Float32Array((size + 1) * (size + 1))
	for (let z = 0; z <= size; z++) for (let x = 0; x <= size; x++) heights[z * (size + 1) + x] = 1 + ((x * 7 + z * 13) % 17) / 34
	const cells = options.cells ?? new Uint8Array(size * size).fill(1)
	const terrain = new Terrain(size, size, heights, undefined, { cells: { bush: cells } })
	const context: CellLayerContext = {
		layer: 'bush',
		renderer,
		terrain,
		cells: () => terrain.cells.bush,
		log: () => undefined,
		budget: options.budget,
		values: options.values
	}
	const view = new FoliageView(context, look)
	const frame: CellLayerFrame = {
		dt: 1 / 60,
		focus: { x: size / 2, z: size / 2 },
		wind: { blowing: false, strength: 0, x: 0, z: 0 },
		walkers: () => []
	}
	view.lay()
	// a frame while its textures are made, as the world's: where the camera is is known when it first lays
	view.frame(frame)
	await view.ready
	const batches = () => renderer.live((batch) => batch.extra !== undefined && !!batch.options.box)
	/** A chunk's batch: the one whose box holds its middle */
	const chunkBatch = (key: number) => {
		const across = Math.ceil(size / FOLIAGE_CHUNK)
		const x = (key % across) * FOLIAGE_CHUNK + FOLIAGE_CHUNK / 2
		const z = Math.floor(key / across) * FOLIAGE_CHUNK + FOLIAGE_CHUNK / 2
		return batches().find(
			(batch) => batch.options.box![0] < x && batch.options.box![3] > x && batch.options.box![2] < z && batch.options.box![5] > z
		)!
	}
	return { view, renderer, terrain, cells, frame, context, batches, chunkBatch }
}

function tuftsOf(batches: TestBatch[]) {
	const out: { matrix: Float32Array; color: Float32Array; tuft: Float32Array }[] = []
	for (const batch of batches)
		for (let i = 0; i < batch.count; i++)
			out.push({
				matrix: batch.matrices.subarray(i * 16, i * 16 + 16),
				color: batch.extra!.subarray(i * 8, i * 8 + 4),
				tuft: batch.extra!.subarray(i * 8 + 4, i * 8 + 8)
			})
	return out
}

describe('the chunks of the map, as the lite grass keeps them (foliageChunks.test.ts)', () => {
	it('cuts the map into chunks of 16 cells, and says which a cell is in and where each is', () => {
		const chunks = new FoliageChunks(40, 20)
		expect(FOLIAGE_CHUNK).toBe(16)
		expect([chunks.across, chunks.down, chunks.count]).toEqual([3, 2, 6])
		expect(chunks.keyOf(17 * 40 + 33)).toBe(5)
		expect([chunks.x0(5), chunks.x1(5), chunks.z0(5), chunks.z1(5)]).toEqual([32, 40, 16, 20])
	})

	it('marks the chunks cells are in, once each, and lays them the nearest a point first', () => {
		const chunks = new FoliageChunks(64, 64)
		expect(chunks.markCells([0, 1, 2, 63, 64 * 63 + 63])).toBe(3)
		chunks.mark(5)
		const order: [number, boolean][] = []
		chunks.layWaiting(60, 60, undefined, (key, whole) => order.push([key, whole]))
		expect(order).toEqual([
			[15, false],
			[5, true],
			[3, false],
			[0, false]
		])
		expect(chunks.pending).toBe(0)
	})

	it('lays within the frame’s budget for it, and always one where the budget lets it go ahead', () => {
		let now = 0
		const budget = new FrameBudget(undefined, () => now)
		const chunks = new FoliageChunks(64, 64)
		chunks.markAll()
		budget.frame()
		const laid = chunks.layWaiting(0, 0, budget, () => (now += 1.5))
		expect(laid).toBeGreaterThanOrEqual(2)
		expect(laid).toBeLessThanOrEqual(3)
		expect(chunks.layWaiting(0, 0, budget, () => (now += 1.5))).toBe(0)
		budget.frame()
		expect(chunks.layWaiting(0, 0, budget, () => (now += 1.5))).toBeGreaterThan(0)
	})

	it('draws a chunk at a level by its distance, and back at a nearer one only well inside it', () => {
		const chunks = new FoliageChunks(64, 64)
		chunks.bounds.set([0, 0, 0, 16, 2, 16], 0)
		const edges = [40, 80, 120]
		chunks.measure(8, 10, 60, edges)
		expect(chunks.levels[0]).toBe(FOLIAGE_LEVEL.mid)
		chunks.measure(8, 10, 100, edges)
		expect(chunks.levels[0]).toBe(FOLIAGE_LEVEL.far)
		chunks.measure(8, 10, 90, edges)
		expect(chunks.levels[0]).toBe(FOLIAGE_LEVEL.far)
		chunks.measure(8, 10, 75, edges)
		expect(chunks.levels[0]).toBe(FOLIAGE_LEVEL.mid)
		chunks.measure(8, 10, 200, edges)
		expect(chunks.levels[0]).toBe(FOLIAGE_LEVEL.none)
		chunks.empty(0)
		chunks.measure(8, 10, 0, edges)
		expect(chunks.distances[0]).toBe(Infinity)
	})

	it('keeps the arrays it is given back, a size a quarter apart, and gives them again', () => {
		const pool = new FoliagePool()
		expect(pooledCount(1)).toBe(64)
		expect(pooledCount(65)).toBe(80)
		const array = pool.take(70, 16)
		expect(array.length).toBe(80 * 16)
		pool.give(array)
		expect(pool.take(75, 16)).toBe(array)
		expect(pool.take(75, 16)).not.toBe(array)
	})
})

describe('grass by chunks on lite (foliageChunks.test.ts)', () => {
	it('lays a chunk a batch, with real bounds', async () => {
		const { view, batches } = await layerOf({ density: 2 })
		expect(batches()).toHaveLength(16)
		expect(view.drawn).toBe(SIZE * SIZE * 2)
		const box = batches()[0].options.box!
		expect(box[0]).toBeLessThan(0)
		expect(box[3]).toBeGreaterThan(16)
		expect(box[3]).toBeLessThan(24)
		expect(view.stats).toMatchObject({ chunks: 16, instances: SIZE * SIZE * 2 })
	})

	it('lays a changed cell again in its chunk alone, the copies of its other cells as they were, into the batch and arrays it had', async () => {
		const { view, cells, batches, chunkBatch } = await layerOf({ density: 3 })
		const chunks = view.chunks!
		const before = chunks.laidCount
		const batch = chunkBatch(5)
		const matrices = batch.matrices
		const others = batches()
			.filter((each) => each !== batch)
			.map((each) => [each, each.matrices.slice(0, each.count * 16)] as const)
		const cell = 20 * SIZE + 20
		cells[cell] = 0
		view.lay([cell])
		expect(chunks.laidCount).toBe(before + 1)
		expect(view.drawn).toBe(SIZE * SIZE * 3 - 3)
		expect(chunkBatch(5)).toBe(batch)
		expect(batch.count).toBe(16 * 16 * 3 - 3)
		expect(batch.matrices).toBe(matrices)
		for (const [each, was] of others) expect(each.matrices.slice(0, each.count * 16)).toEqual(was)
		const feet = () => tuftsOf([batch]).map((t) => `${t.matrix[12].toFixed(4)},${t.matrix[14].toFixed(4)}`)
		const now = feet()
		cells[cell] = 1
		view.lay([cell])
		const again = feet()
		expect(again).toHaveLength(16 * 16 * 3)
		expect(new Set(again).size).toBe(again.length)
		expect(again.filter((foot) => !now.includes(foot))).toHaveLength(3)
	})

	it('lays each tuft as the grass always did: the same place, size, turn and colour for the same cell and tuft', async () => {
		const look: FoliageLook = { color: [0.16, 0.36, 0.1], tip: [0.5, 0.68, 0.24], height: 2.9, density: 8, size: [1.2, 1.6] }
		const { terrain, batches } = await layerOf(look, { size: 32 })
		const laid = tuftsOf(batches())
		for (const [c, k] of [
			[0, 0],
			[33, 5],
			[700, 7],
			[1023, 2]
		]) {
			const cx = c % 32
			const cz = Math.floor(c / 32)
			const x = cx + 0.1 + cellHash(c, k) * 0.8
			const z = cz + 0.1 + cellHash(c, k + 17) * 0.8
			const size = 1.2 + cellHash(c, k + 31) * 0.4
			const yaw = cellHash(c, k + 53) * Math.PI * 2
			const [sx, sy, sz] = [size * 1.4, size * 2.9, size * 1.4]
			// its size, its yaw about the up axis and its foot, composed as the client's did (Babylon's Matrix.Compose)
			const matrix = [
				sx * Math.cos(yaw),
				0,
				-sx * Math.sin(yaw),
				0,
				0,
				sy,
				0,
				0,
				sz * Math.sin(yaw),
				0,
				sz * Math.cos(yaw),
				0,
				x,
				terrain.heightAt(x, z) - 0.03,
				z,
				1
			]
			const tuft = laid.find((each) => Math.abs(each.matrix[12] - x) < 1e-4 && Math.abs(each.matrix[14] - z) < 1e-4)!
			expect(tuft).toBeDefined()
			for (let i = 0; i < 16; i++) expect(tuft.matrix[i]).toBeCloseTo(matrix[i], 4)
			const shade = 0.88 + cellHash(c, k + 71) * 0.24
			const mix = cellHash(c, k + 89) * 0.35
			for (let i = 0; i < 3; i++) expect(tuft.color[i]).toBeCloseTo((look.tip![i] * (1 - mix) + look.color![i] * mix) * shade, 5)
			expect(tuft.tuft[0]).toBe(1)
			expect(tuft.tuft[1]).toBeGreaterThanOrEqual(k / 8)
			expect(tuft.tuft[1]).toBeLessThan((k + 1) / 8)
		}
	})

	it('lays each style as its look says: its height, its density, its colours, and nothing of a style not drawn', async () => {
		const cells = new Uint8Array(32 * 32)
		for (let c = 0; c < cells.length; c++) cells[c] = 1 + (c % 4)
		const look: FoliageLook = {
			height: 1,
			density: 2,
			size: [1, 1],
			styles: { 2: { height: 3, colors: { tip: [1, 0, 0], foot: [1, 0, 0] }, wind: { sway: 2.5 } }, 3: false, 4: { density: 5 } }
		}
		const { view, batches } = await layerOf(look, { cells, size: 32 })
		const laid = tuftsOf(batches())
		const of = (style: number) => laid.filter((each) => each.tuft[0] === style)
		expect(of(1)).toHaveLength(256 * 2)
		expect(of(2)).toHaveLength(256 * 2)
		expect(of(3)).toHaveLength(0)
		expect(of(4)).toHaveLength(256 * 5)
		expect(of(1).every((each) => Math.abs(each.matrix[5] - 1) < 1e-6)).toBe(true)
		expect(of(2).every((each) => Math.abs(each.matrix[5] - 3) < 1e-6)).toBe(true)
		expect(of(2).every((each) => each.color[1] === 0 && each.color[0] > 0.8)).toBe(true)
		expect(view.styleTable.get(1, 0, 0)).toBe(SWAY_STEP)
		expect(view.styleTable.get(2, 0, 0)).toBe(2.5 * SWAY_STEP)
	})

	it('puts its levels nearer at a lower level of detail (WorldDetail.scale)', async () => {
		const { view, frame, context } = await layerOf({ density: 2, levels: { mid: 40, far: 80, cull: 120, fade: 4 } }, { size: 32 })
		const detail = { scale: 1 }
		;(context as { detail?: unknown }).detail = detail
		view.frame(frame)
		expect([...view.frameState.far.subarray(0, 2), view.frameState.cull[1]]).toEqual([40, 80, 120])
		detail.scale = 0.5
		view.frame(frame)
		expect([...view.frameState.far.subarray(0, 2), view.frameState.cull[1]]).toEqual([20, 40, 60])
	})

	it('reads the values the game names again as it takes its look in place: a style made or taken away laid in place', async () => {
		const size = 32
		const cells = new Uint8Array(size * size)
		for (let c = 0; c < cells.length; c++) cells[c] = c % size < 16 ? 1 : 2
		const look: FoliageLook = { height: 1, density: 2, size: [1, 1], styles: { 2: { height: 3 } } }
		let values = [1]
		const { view, batches } = await layerOf(look, { cells, size, values: () => values })
		const heights = () => new Set(tuftsOf(batches()).map((each) => Math.round(each.matrix[5])))
		expect(heights()).toEqual(new Set([1]))
		values = [1, 2]
		expect(view.relook(look)).toBe(true)
		expect(heights()).toEqual(new Set([1, 3]))
		values = [1]
		expect(view.relook(look)).toBe(true)
		expect(heights()).toEqual(new Set([1]))
	})

	it('writes what happened to each cell into the texture the shader reads: all of it, or the cells told', async () => {
		const { view, terrain } = await layerOf({ density: 1 }, { size: 32 })
		const state = new Uint8Array(32 * 32)
		state[5] = 2
		state[700] = 4
		terrain.cells[foliageStateLayer('bush')] = state
		view.layState()
		expect(view.state.get(5, FOLIAGE_STATE_CHANNEL.state)).toBe(2)
		expect(view.state.get(700, FOLIAGE_STATE_CHANNEL.state)).toBe(4)
		state[5] = 3
		state[700] = 0
		view.layState([5])
		expect(view.state.get(5, FOLIAGE_STATE_CHANNEL.state)).toBe(3)
		expect(view.state.get(700, FOLIAGE_STATE_CHANNEL.state)).toBe(4)
		expect(view.state.set(5, FOLIAGE_STATE_CHANNEL.flat, 255)).toBe(true)
		expect(view.state.data[5 * 4 + 2]).toBe(255)
		expect(view.state.pending).toBe(true)
	})

	it('lays a whole map a piece a frame within the budget, what is in view the first time at once, the rest the nearest first', async () => {
		let now = 0
		const budget = new FrameBudget(undefined, () => (now += 0.5))
		budget.frame()
		const size = 128
		const { view, frame, chunkBatch } = await layerOf({ density: 8 }, { budget, size })
		const chunks = view.chunks!
		const run = async () => {
			let frames = 0
			let most = 0
			while (chunks.pending && frames < 1000) {
				budget.frame()
				const was = chunks.pending
				view.frame(frame)
				most = Math.max(most, was - chunks.pending)
				frames++
			}
			return { frames, most }
		}
		expect(chunks.count - chunks.pending).toBeGreaterThan(0)
		expect(chunks.pending).toBeGreaterThan(0)
		expect(chunkBatch(chunks.keyOf(64 * size + 64))).toBeDefined()
		const first = await run()
		expect(first.most).toBeLessThanOrEqual(9)
		expect(chunks.pending).toBe(0)
		expect(view.drawn).toBe(size * size * 8)
		expect(first.frames).toBeGreaterThan(1)
		// laid again whole (another look, the detail): in pieces too, the nearest first
		budget.frame()
		view.lay()
		expect(chunks.pending).toBeGreaterThan(0)
		const again = await run()
		expect(again.most).toBeLessThanOrEqual(9)
		expect(chunks.pending).toBe(0)
		expect(view.drawn).toBe(size * size * 8)
	})

	it('draws the first of a far chunk’s copies only, and none past where they fade out', async () => {
		const look: FoliageLook = { density: 8, far: { from: 10, to: 40, keep: 0.25 } }
		const { view, frame, chunkBatch } = await layerOf(look, { size: 128, eye: [8, 6, 8], target: [64, 0, 64] })
		view.frame(frame)
		const near = chunkBatch(0)
		const far = chunkBatch(63)
		expect(near.count).toBe(16 * 16 * 8)
		expect(Math.min(near.most, near.count)).toBe(16 * 16 * 8)
		expect(far.most).toBeLessThan(16 * 16 * 8 * 0.35)
		expect(far.most).toBeGreaterThanOrEqual(16 * 16 * 2)
		// faded out to none from 60: the far chunks not drawn, a look taken in place laying nothing again
		const laid = view.chunks!.laidCount
		expect(view.relook({ density: 8, levels: { cull: 60, fade: 4 } })).toBe(true)
		expect(view.chunks!.laidCount).toBe(laid)
		view.frame(frame)
		expect(far.most).toBe(0)
		expect(Math.min(near.most, near.count)).toBe(16 * 16 * 8)
	})

	it('lets go of its batches and textures', async () => {
		const { view, renderer, batches } = await layerOf({ density: 1 })
		const made = batches()
		view.dispose()
		expect(made.every((batch) => batch.disposed)).toBe(true)
		expect(renderer.recorded.textures.filter((texture) => !texture.disposed && /foliage/i.test(texture.options.label ?? ''))).toHaveLength(0)
	})
})
