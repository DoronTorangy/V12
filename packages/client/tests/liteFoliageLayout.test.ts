/**
 * The lite twin of `foliageLayout.test.ts`: how grass is laid by its look on the renderer (`lite/foliage` `FoliageView`
 * on the test renderer, which lays with the client's own `foliageLayout.ts`), numbers read back from the copies of its
 * chunks (each copy's matrix, its colour and its own numbers: the `extra` its batch carries). The same seed lays the
 * same field and another another; thicker and thinner by patches keeps the mean; thinner and smaller towards the edge;
 * nothing laid where it keeps off (water, what blocks, buildings, cliffs, roads, tiles, slopes); a grid with no jitter;
 * each way of turning and leaning, upright or square to a slope; styles of one shape drawn by one batch a chunk, a shape
 * of its own one more, two materials and never one a style; a lighter blade further off (a run of the geometry's
 * indices) and fewer copies; the colours, the ground's under it, the light in the style table, shadows where it says; a
 * model as the tuft once loaded, a unit tall; grass kept off a building as it comes and back as it goes, those cells
 * alone (`LiteCellLayers.standing`).
 */
import { BLOCKS_WALK, Terrain, WATER_SHALLOW } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { CellGroundColors } from '#client/client/cellLayerViews'
import type { FoliageLook } from '#client/client/foliageLook'
import type { Rgb } from '#client/client/render/kit'
import type { CellLayerContext, CellLayerFrame } from '#client/lite/foliage/context'
import { FoliageView } from '#client/lite/foliage/index'
import { FOLIAGE_STYLE_ROW } from '#client/lite/foliage/textures'
import { foliage, LiteCellLayers } from '#client/lite/layers/LiteCellLayers'

interface Options {
	cells?: Uint8Array
	size?: number
	flat?: boolean
	slope?: number
	terrain?: (terrain: Terrain) => void
	tileset?: readonly string[]
	ground?: CellGroundColors
	covered?: Uint8Array
	eye?: [number, number, number]
	models?: CellLayerContext['models']
}

/** A lite layer of grass over a map of `size` cells (32), its cells as given (all 1 when none), laid and its textures made */
async function layerOf(look: FoliageLook, options: Options = {}) {
	const size = options.size ?? 32
	const renderer = createTestRenderer({ map: { width: size, depth: size } })
	Object.assign(renderer.camera, { position: options.eye ?? [size / 2, 30, size / 2 - 20], target: [size / 2, 0, size / 2] })
	const heights = new Float32Array((size + 1) * (size + 1))
	for (let z = 0; z <= size; z++)
		for (let x = 0; x <= size; x++)
			heights[z * (size + 1) + x] = options.slope !== undefined ? x * options.slope : options.flat ? 1 : 1 + ((x * 7 + z * 13) % 17) / 34
	const cells = options.cells ?? new Uint8Array(size * size).fill(1)
	const terrain = new Terrain(size, size, heights, undefined, { cells: { bush: cells } })
	options.terrain?.(terrain)
	const view = new FoliageView(
		{
			layer: 'bush',
			renderer,
			terrain,
			cells: () => terrain.cells.bush,
			log: () => undefined,
			tileset: options.tileset && (() => options.tileset!),
			groundColors: options.ground && (() => options.ground!),
			covered: options.covered,
			models: options.models
		},
		look
	)
	view.lay()
	await view.ready
	const frame: CellLayerFrame = {
		dt: 1 / 60,
		focus: { x: size / 2, z: size / 2 },
		wind: { blowing: false, strength: 0, x: 0, z: 0 },
		walkers: () => []
	}
	return { view, renderer, terrain, frame, batches: () => grassBatches(renderer) }
}

/** The grass's batches with copies in them */
const grassBatches = (renderer: TestRenderer) => renderer.live((batch) => batch.count > 0 && batch.extra !== undefined && !!batch.options.box)

interface Tuft {
	matrix: Float32Array
	color: Float32Array
	tuft: Float32Array
	batch: TestBatch
}

/** Every tuft laid: its matrix, its colour and its own numbers, and the batch it is drawn by */
function tuftsOf(batches: TestBatch[]): Tuft[] {
	const out: Tuft[] = []
	for (const batch of batches)
		for (let i = 0; i < batch.count; i++)
			out.push({
				matrix: batch.matrices.subarray(i * 16, i * 16 + 16),
				color: batch.extra!.subarray(i * 8, i * 8 + 4),
				tuft: batch.extra!.subarray(i * 8 + 4, i * 8 + 8),
				batch
			})
	return out
}

const cellOf = (tuft: Tuft, size = 32) => Math.floor(tuft.matrix[14]) * size + Math.floor(tuft.matrix[12])
const tallOf = (tuft: Tuft) => Math.hypot(tuft.matrix[4], tuft.matrix[5], tuft.matrix[6])
const laidNumbers = (batches: TestBatch[]) => tuftsOf(batches).flatMap((tuft) => [...tuft.matrix, ...tuft.color, ...tuft.tuft])

const BASE: FoliageLook = { height: 1, density: 4, size: [1, 1] }

describe('the same field from the same seed on lite (foliageLayout.test.ts)', () => {
	it('lays the same copies for the same seed, and another field for another', async () => {
		const look: FoliageLook = { ...BASE, seed: 7, sizes: { each: [0.6, 1.4] }, colors: { hue: 0.1, vary: 0.2 }, placing: { clump: { amount: 0.6 } } }
		const a = await layerOf(look)
		const b = await layerOf(look)
		const c = await layerOf({ ...look, seed: 8 })
		const first = laidNumbers(a.batches())
		expect(first.length).toBeGreaterThan(1000)
		expect(laidNumbers(b.batches())).toEqual(first)
		expect(laidNumbers(c.batches())).not.toEqual(first)
		a.view.lay()
		expect(laidNumbers(a.batches())).toEqual(first)
	})
})

describe('where it grows on lite (foliageLayout.test.ts)', () => {
	it('thicker and thinner in patches, the field as thick on the whole', async () => {
		const size = 64
		const plain = await layerOf({ ...BASE, density: 8 }, { size })
		const clumped = await layerOf({ ...BASE, density: 8, placing: { clump: { scale: 6, amount: 0.8 } } }, { size })
		const all = tuftsOf(plain.batches()).length
		const some = tuftsOf(clumped.batches())
		expect(all).toBe(size * size * 8)
		expect(Math.abs(some.length / all - 1)).toBeLessThan(0.05)
		const per = new Uint16Array(size * size)
		for (const tuft of some) per[cellOf(tuft, size)]++
		const sorted = [...per].sort((x, y) => x - y)
		expect(sorted[Math.floor(sorted.length * 0.9)]).toBeGreaterThan(sorted[Math.floor(sorted.length * 0.1)] * 2)
	})

	it('thinner and smaller towards the edge of where it grows', async () => {
		const cells = new Uint8Array(32 * 32)
		for (let z = 8; z < 24; z++) for (let x = 8; x < 24; x++) cells[z * 32 + x] = 1
		const { batches } = await layerOf(
			{ ...BASE, density: 8, placing: { edge: { cells: 3, to: 0 } }, sizes: { each: [1, 1], edge: { cells: 3, to: 0.3 } } },
			{ cells }
		)
		const laid = tuftsOf(batches())
		const ring = (tuft: Tuft) => Math.min(tuft.matrix[12] - 8, 24 - tuft.matrix[12], tuft.matrix[14] - 8, 24 - tuft.matrix[14])
		const outer = laid.filter((tuft) => ring(tuft) < 1)
		const inner = laid.filter((tuft) => ring(tuft) >= 3)
		expect(outer.length).toBeLessThan(480 * 0.35)
		expect(inner.length).toBe(100 * 8)
		expect(Math.max(...outer.map(tallOf))).toBeLessThan(0.62)
		expect(Math.min(...inner.map(tallOf))).toBeCloseTo(1, 5)
	})

	it('keeps off water, what blocks, the ground under buildings, cliffs, roads, and tiles it is told to', async () => {
		const size = 32
		const covered = new Uint8Array(size * size)
		covered[5 * size + 5] = 1
		const terrain = (t: Terrain) => {
			t.water[1 * size + 1] = WATER_SHALLOW
			t.blocked[2 * size + 2] = BLOCKS_WALK
			t.tiles[3 * size + 3] = 1
			t.tiles[4 * size + 4] = 2
			for (let z = 0; z < size; z++) for (let x = 20; x < size; x++) t.levels[z * size + x] = 1
			for (let z = 0; z <= size; z++) for (let x = 20; x <= size; x++) t.heights[z * (size + 1) + x] += 3
		}
		const tileset = ['road', 'sand']
		const kept = async (look: FoliageLook) => {
			const made = await layerOf({ ...BASE, ...look }, { size, terrain, tileset, covered, flat: true })
			const per = new Uint16Array(size * size)
			for (const tuft of tuftsOf(made.batches())) per[cellOf(tuft, size)]++
			return per
		}
		const off = await kept({})
		for (const cell of [1 * size + 1, 2 * size + 2, 5 * size + 5, 10 * size + 19]) expect(off[cell], `cell ${cell}`).toBe(0)
		expect(off[3 * size + 3]).toBe(4)
		expect((await kept({ placing: { keepOff: { roads: true } } }))[3 * size + 3]).toBe(0)
		expect(off[4 * size + 4]).toBe(4)
		expect(off[10 * size + 10]).toBe(4)
		const through = await kept({ placing: { keepOff: { water: false, doodads: false, buildings: false, cliffs: false, roads: false } } })
		for (const cell of [1 * size + 1, 2 * size + 2, 3 * size + 3, 5 * size + 5, 10 * size + 19]) expect(through[cell], `cell ${cell}`).toBe(4)
		const sand = await kept({ placing: { tiles: ['sand'] } })
		expect(sand[4 * size + 4]).toBe(4)
		expect(sand[10 * size + 10]).toBe(0)
		const notSand = await kept({ placing: { notTiles: ['sand'] } })
		expect(notSand[4 * size + 4]).toBe(0)
		expect(notSand[10 * size + 10]).toBe(4)
		expect(tuftsOf((await layerOf({ ...BASE, placing: { slope: [0, 20] } }, { size, slope: 0.6 })).batches())).toHaveLength(0)
		expect(tuftsOf((await layerOf({ ...BASE, placing: { slope: [0, 40] } }, { size, slope: 0.6 })).batches())).toHaveLength(size * size * 4)
	})

	it('lays a grid with no jitter', async () => {
		const { batches } = await layerOf({ ...BASE, placing: { jitter: 0 } }, { flat: true })
		const feet = tuftsOf(batches()).map((tuft) => [tuft.matrix[12] % 1, tuft.matrix[14] % 1].map((v) => Math.round(v * 100) / 100).join())
		expect(new Set(feet)).toEqual(new Set(['0.25,0.25', '0.75,0.25', '0.25,0.75', '0.75,0.75']))
	})
})

describe('turned and leaning on lite (foliageLayout.test.ts)', () => {
	it('turns each its own way between two, or all one way', async () => {
		for (const tuft of tuftsOf((await layerOf({ ...BASE, rotation: { yaw: 90 } })).batches())) {
			expect(tuft.matrix[0]).toBeCloseTo(0, 5)
			expect(tuft.matrix[2]).toBeCloseTo(-1.4, 5)
		}
		for (const tuft of tuftsOf((await layerOf({ ...BASE, rotation: { yaw: [10, 30] } })).batches())) {
			const yaw = (Math.atan2(-tuft.matrix[2], tuft.matrix[0]) * 180) / Math.PI
			expect(yaw).toBeGreaterThanOrEqual(10 - 1e-3)
			expect(yaw).toBeLessThanOrEqual(30 + 1e-3)
		}
	})

	it('leans as far as it says, towards a way, or each its own', async () => {
		const lean = (tuft: Tuft) => ({
			angle: (Math.atan2(Math.hypot(tuft.matrix[4], tuft.matrix[6]), tuft.matrix[5]) * 180) / Math.PI,
			x: tuft.matrix[4],
			z: tuft.matrix[6]
		})
		for (const tuft of tuftsOf((await layerOf({ ...BASE, rotation: { lean: [30, 30], leanTo: 90 } })).batches())) {
			const { angle, x, z } = lean(tuft)
			expect(angle).toBeCloseTo(30, 3)
			expect(x).toBeGreaterThan(0)
			expect(Math.abs(z)).toBeLessThan(1e-5)
		}
		const angles = tuftsOf((await layerOf({ ...BASE, rotation: { lean: 20 } })).batches()).map(lean)
		expect(Math.max(...angles.map((each) => each.angle))).toBeLessThanOrEqual(20 + 1e-3)
		expect(Math.max(...angles.map((each) => each.angle))).toBeGreaterThan(15)
		expect(angles.some((each) => each.x < 0) && angles.some((each) => each.x > 0)).toBe(true)
	})

	it('stands upright on a slope, or at right angles to it', async () => {
		for (const tuft of tuftsOf((await layerOf(BASE, { slope: 0.5 })).batches())) expect(tuft.matrix[4]).toBe(0)
		for (const tuft of tuftsOf((await layerOf({ ...BASE, rotation: { upright: false } }, { slope: 0.5 })).batches())) {
			expect(tuft.matrix[4] / tuft.matrix[5]).toBeCloseTo(-0.5, 4)
			expect(tuft.matrix[6]).toBeCloseTo(0, 5)
		}
	})
})

describe('shapes, styles and draws on lite (foliageLayout.test.ts)', () => {
	it('draws six styles of one shape with one batch a chunk, a style of another shape with one more, never a material a style', async () => {
		const cells = new Uint8Array(32 * 32)
		for (let c = 0; c < cells.length; c++) cells[c] = 1 + (c % 7)
		const look: FoliageLook = {
			...BASE,
			styles: {
				2: { height: 2, colors: { tip: [1, 0, 0] } },
				3: { density: 6, sizes: { each: [0.5, 2] } },
				4: { rotation: { lean: 25 }, colors: { vary: 0.4, hue: 0.2 } },
				5: { placing: { clump: { amount: 0.5 } }, light: { translucency: 0.5 } },
				6: { colors: { stops: [{ at: 0.5, color: [0.9, 0.9, 0.1] }] } },
				7: { shape: { kind: 'blade', blades: 3 } }
			}
		}
		const { batches } = await layerOf(look, { cells })
		const drawn = batches()
		const chunks = 4
		expect(drawn).toHaveLength(chunks * 2)
		const geometries = new Set(drawn.map((batch) => batch.geometry))
		expect(geometries.size).toBe(2)
		// two shapes, a material each (by the shader that leaves no pixel out, or not): never one a style
		expect(new Set(drawn.map((batch) => batch.material)).size).toBe(2)
		const blade = [...geometries].find((geometry) =>
			tuftsOf(drawn.filter((batch) => batch.geometry === geometry)).every((tuft) => tuft.tuft[0] === 7)
		)
		expect(blade).toBeDefined()
		const laid = tuftsOf(drawn)
		expect(laid.filter((tuft) => tuft.tuft[0] === 7).every((tuft) => tuft.batch.geometry === blade)).toBe(true)
		expect(laid.filter((tuft) => tuft.tuft[0] !== 7).every((tuft) => tuft.batch.geometry !== blade)).toBe(true)
	})

	it('draws a blade lighter further off: a lighter run of its geometry and fewer copies at mid and far, all near', async () => {
		const look: FoliageLook = {
			...BASE,
			shape: { kind: 'blade', blades: 4, segments: [4, 2, 1] },
			levels: { mid: 20, far: 40, midKeeps: 0.5, farKeeps: 0.2 }
		}
		const { view, renderer, frame, batches } = await layerOf(look, { size: 128, eye: [8, 20, 8] })
		view.frame(frame)
		const ranges = new Set(batches().map((batch) => batch.rangeCount))
		expect(ranges.size).toBe(3)
		const full = Math.max(...ranges)
		const near = batches().filter((batch) => batch.rangeCount === full)
		const lighter = [...ranges].filter((count) => count !== full).sort((a, b) => b - a)
		const mid = batches().filter((batch) => batch.rangeCount === lighter[0])
		const far = batches().filter((batch) => batch.rangeCount === lighter[1])
		expect(near.every((batch) => batch.count === 1024 && batch.most >= 1024)).toBe(true)
		expect(Math.min(...mid.map((batch) => batch.most))).toBeLessThan(1024 * 0.6)
		expect(Math.min(...far.map((batch) => batch.most))).toBeLessThan(1024 * 0.3)
		// and near again as the camera comes: its own run back, all of its copies
		Object.assign(renderer.camera, { position: [70, 8, 70] })
		view.frame(frame)
		const middle = batches().find(
			(batch) => batch.options.box![0] < 72 && batch.options.box![3] > 72 && batch.options.box![2] < 72 && batch.options.box![5] > 72
		)!
		expect(middle.rangeCount).toBe(full)
		expect(middle.most).toBeGreaterThanOrEqual(1024)
	})
})

describe('colours and light on lite (foliageLayout.test.ts)', () => {
	it('varies each tuft as it says, takes the ground’s colour, patches, dries and tints', async () => {
		for (const tuft of tuftsOf((await layerOf({ ...BASE, colors: { foot: [0.5, 0.5, 0.5], tip: [0.5, 0.5, 0.5], vary: 0 } })).batches()))
			for (let i = 0; i < 3; i++) expect(tuft.color[i]).toBeCloseTo(0.5, 6)
		const ground = {
			tiles: [
				[0, 0, 0],
				[1, 0.9, 0.5]
			] as Rgb[],
			natural: () => [0, 0, 1] as Rgb
		}
		const painted = await layerOf({ ...BASE, colors: { ground: 1, vary: 0 } }, { tileset: ['sand'], ground, terrain: (t) => t.tiles.fill(1, 0, 32) })
		for (const tuft of tuftsOf(painted.batches())) {
			const expected = cellOf(tuft) < 32 ? [1, 0.9, 0.5] : [0, 0, 1]
			for (let i = 0; i < 3; i++) expect(tuft.color[i]).toBeCloseTo(expected[i], 5)
		}
		for (const tuft of tuftsOf(
			(await layerOf({ ...BASE, colors: { vary: 0, dry: { to: [0.8, 0.6, 0.2], amount: 1 }, tint: [0.5, 0.5, 0.5] } })).batches()
		))
			expect([...tuft.color.subarray(0, 3)].map((v) => Math.round(v * 100) / 100)).toEqual([0.4, 0.3, 0.1])
		const reds = tuftsOf(
			(await layerOf({ ...BASE, colors: { vary: 0, foot: [0, 1, 0], tip: [0, 1, 0], patches: { scale: 4, amount: 1, to: [1, 0, 0] } } })).batches()
		).map((tuft) => tuft.color[0])
		expect(Math.max(...reds)).toBeGreaterThan(0.95)
		expect(Math.min(...reds)).toBeLessThan(0.05)
		const colors = tuftsOf((await layerOf({ ...BASE, colors: { vary: 0, hue: 0.3, saturation: 0.5 } })).batches()).map((tuft) =>
			[...tuft.color.subarray(0, 3)].join()
		)
		expect(new Set(colors).size).toBeGreaterThan(100)
	})

	it('writes its colours up the blade and its light into the style table, and has shadows fall on it where it says', async () => {
		const look: FoliageLook = {
			...BASE,
			colors: { foot: [0.2, 0.4, 0.1], tip: [0.4, 0.8, 0.2], stops: [{ at: 0.5, color: [0.4, 0.4, 0.4] }] },
			light: { translucency: 0.6, specular: 0.4, footFade: 0.3, shadows: true }
		}
		const { view, batches } = await layerOf(look)
		const table = view.styleTable
		expect(table.get(1, FOLIAGE_STYLE_ROW.colors, 3)).toBe(255)
		expect(table.get(1, FOLIAGE_STYLE_ROW.colors, 0)).toBe(Math.round(0.5 * 127.5))
		expect(table.get(1, FOLIAGE_STYLE_ROW.stops, 3)).toBe(Math.round(0.5 * 255))
		expect(table.get(1, FOLIAGE_STYLE_ROW.stops, 1)).toBe(Math.round(0.5 * 127.5))
		expect([0, 1, 2].map((i) => table.get(1, FOLIAGE_STYLE_ROW.light, i))).toEqual([153, 102, 77])
		// shadows fall on it: drawn by the kind's variant that reads them
		expect(batches().every((batch) => (batch.material as unknown as { flags: string }).flags.includes('shadows'))).toBe(true)
		const plain = await layerOf(BASE)
		expect(plain.view.styleTable.get(1, FOLIAGE_STYLE_ROW.colors, 3)).toBe(0)
		expect(plain.batches().some((batch) => (batch.material as unknown as { flags: string }).flags.includes('shadows'))).toBe(false)
	})
})

describe('a model as the tuft on lite (foliageLayout.test.ts)', () => {
	it('draws as a tuft until the model has loaded, then every chunk with its vertices, a unit tall', async () => {
		let loaded: () => void = () => undefined
		const ready = new Promise<void>((done) => (loaded = done))
		// a box half wide and two tall, its middle at (3, 1, 3), as the old file's fern
		const box: number[] = []
		for (const x of [2.75, 3.25]) for (const y of [0, 2]) for (const z of [2.75, 3.25]) box.push(x, y, z)
		const indices = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]
		const models = {
			load: async () => {
				await ready
				return { pieces: [{ positions: new Float32Array(box), indices: new Uint32Array(indices), look: {} }] }
			}
		} as unknown as CellLayerContext['models']
		const { renderer, batches } = await layerOf({ ...BASE, shape: { kind: 'mesh', src: 'forest/fern.glb' } }, { models })
		const tuftVertices = (batches()[0].geometry as unknown as { data: { positions: Float32Array } }).data.positions.length / 3
		loaded()
		for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0))
		renderer.frame()
		const drawn = batches()
		expect(drawn.length).toBeGreaterThan(0)
		for (const batch of drawn) {
			const positions = (batch.geometry as unknown as { data: { positions: Float32Array } }).data.positions
			expect(positions.length / 3).toBe(8)
			expect(positions.length / 3).not.toBe(tuftVertices)
			const ys = Array.from({ length: 8 }, (_, i) => positions[i * 3 + 1])
			expect(Math.min(...ys)).toBeCloseTo(0, 5)
			expect(Math.max(...ys)).toBeCloseTo(1, 5)
			expect(Math.max(...Array.from({ length: 8 }, (_, i) => positions[i * 3]))).toBeCloseTo(0.125, 5)
		}
	})
})

describe('kept off what comes and goes on lite (foliageLayout.test.ts)', () => {
	it('lays the grass again under a building as it comes, and back as it goes, those cells alone', async () => {
		const size = 32
		const renderer = createTestRenderer({ map: { width: size, depth: size } })
		const terrain = new Terrain(size, size, new Float32Array((size + 1) * (size + 1)).fill(1), undefined, {
			cells: { bush: new Uint8Array(size * size).fill(1) }
		})
		const layers = new LiteCellLayers(renderer, terrain, { bush: foliage(BASE) })
		const part = layers.of('bush')[0] as FoliageView
		expect(part).toBeInstanceOf(FoliageView)
		await part.ready
		const under = () =>
			tuftsOf(grassBatches(renderer)).filter((tuft) => tuft.matrix[12] >= 8 && tuft.matrix[12] < 12 && tuft.matrix[14] >= 8 && tuft.matrix[14] < 12)
				.length
		expect(under()).toBe(16 * 4)
		const laid = part.chunks!.laidCount
		const hall = { id: 7, isBuilding: true, rect: { x: 10, z: 10, hw: 2, hd: 2 } }
		layers.standing([hall, { id: 8, isBuilding: false, rect: { x: 20, z: 20, hw: 2, hd: 2 } }], [])
		expect(under()).toBe(0)
		expect(part.drawn).toBe(size * size * 4 - 16 * 4)
		expect(part.chunks!.laidCount - laid).toBe(1)
		layers.standing([], [hall])
		expect(under()).toBe(16 * 4)
		expect(part.drawn).toBe(size * size * 4)
		layers.dispose()
	})
})
