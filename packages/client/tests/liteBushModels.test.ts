/**
 * The lite twin of the rest of `bushModels.test.ts` (with `liteFoliageShaders`' part: what a look draws, the grass and
 * bushes side by side, the springs, `leanToward`, `bushNoise`, the shadow on and off, the state in the WGSL): the
 * bushes on the renderer (`lite/foliage/bushes.ts` `BushModels`, in a `FoliageView` on the test renderer, every model a
 * box a unit tall standing on its foot). The old look lays every bush where, as big and as turned as it always was;
 * a change of cells lays again only its chunk, a batch a model and level for the whole layer, not a chunk; a whole map
 * in pieces within the frame's budget; each chunk at its level by its distance, the lighter files further, none past
 * the last, back nearer only with some hysteresis; the detail's levels where the look says none, times its scale; the
 * full model at every distance where none says levels; a tint by `vary`; turned, leaned, sized and placed as the look
 * says; off the water, thinner in patches and on slopes; a look changed in place laying the chunks of the style it
 * changed alone, nothing for what the shader alone reads, made anew for a model not loaded; the tiles, the buildings
 * and the road; the sun's shadow cast by every level, the nearest alone with `near`, none as before.
 *
 * Obsolete on lite: a lighter file drawn with its model's material (`drawWithMaterialsOf`, Babylon's prototypes and
 * materials): each level is a model of the scenery's with its own looks; a mesh a level named, enabled or not: a batch
 * a model's look and level, its count none where nothing is at it.
 */
import { Terrain } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { FoliageLook } from '#client/client/foliageLook'
import { FrameBudget } from '#client/client/frameBudget'
import { BUSH_CHUNK, type BushModels, FoliageView } from '#client/lite/foliage/index'
import { cellHash } from '#client/lite/foliage/bushes'
import type { CellLayerContext, CellLayerFrame } from '#client/lite/foliage/context'

const SIZE = 96

/** A model of the scenery's: a box a unit across and a unit tall standing on its foot */
function boxModel(renderer: TestRenderer, src: string) {
	const positions: number[] = []
	for (const y of [0, 1]) for (const z of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) positions.push(x, y, z)
	const indices = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]
	const geometry = renderer.geometry({ positions: new Float32Array(positions), normals: new Float32Array(24), indices: new Uint32Array(indices) })
	const look = {
		key: `${src}:leaf`,
		plain: true,
		cutout: false,
		twoSided: false,
		colour: [0.3, 0.6, 0.2, 1] as const,
		material: () => renderer.material({})
	}
	return {
		src,
		pieces: [{ look, geometry, positions: new Float32Array(0), normals: new Float32Array(0), indices: new Uint32Array(0) }],
		min: [-0.5, 0, -0.5],
		max: [0.5, 1, 0.5],
		size: [1, 1, 1],
		triangles: 12,
		byName: new Map(),
		sways: new Map()
	}
}

interface Options {
	cells?: Uint8Array
	budget?: FrameBudget
	eye?: [number, number, number]
	levels?: Record<string, { src: string; ratio?: number }[]>
	detail?: CellLayerContext['detail']
	tileset?: readonly string[]
	covered?: Uint8Array
	tiles?: Uint8Array
	/** No frame before its models come: nothing known of where the camera looks */
	blind?: boolean
}

async function layerOf(look: FoliageLook, options: Options = {}) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: options.eye ?? [SIZE / 2, 30, SIZE / 2 - 20], target: [SIZE / 2, 0, SIZE / 2] })
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = 1 + ((x * 7 + z * 13) % 17) / 34
	const cells = options.cells ?? new Uint8Array(SIZE * SIZE).fill(1)
	const terrain = new Terrain(SIZE, SIZE, heights, undefined, { cells: { bush: cells }, ...(options.tiles && { tiles: options.tiles }) })
	const made = new Map<string, ReturnType<typeof boxModel>>()
	const context: CellLayerContext = {
		layer: 'bush',
		renderer,
		terrain,
		cells: () => terrain.cells.bush,
		log: () => undefined,
		models: { load: async (src: string) => made.get(src) ?? (made.set(src, boxModel(renderer, src)), made.get(src)!) } as never,
		modelLevels: (src) => options.levels?.[src],
		budget: options.budget,
		detail: options.detail,
		tileset: options.tileset && (() => options.tileset!),
		covered: options.covered
	}
	const part = new FoliageView(context, look)
	const frame: CellLayerFrame = {
		dt: 1 / 60,
		focus: { x: SIZE / 2, z: SIZE / 2 },
		wind: { blowing: false, strength: 0, x: 0, z: 0 },
		walkers: () => []
	}
	part.lay()
	if (!options.blind) part.frame(frame)
	await part.ready
	await (part.models as unknown as { ready: Promise<void> } | undefined)?.ready
	const bushes = () => renderer.live((batch) => batch.material.kind.name.startsWith('foliage model') && batch.count > 0)
	return { part, models: part.models as BushModels, renderer, terrain, cells, frame, bushes, made }
}

/** Every bush drawn: its matrix and the colour its copy carries */
function bushesOf(batches: TestBatch[]) {
	const out: { matrix: Float32Array; color: Float32Array; batch: TestBatch }[] = []
	for (const batch of batches)
		for (let i = 0; i < batch.count; i++)
			out.push({ matrix: batch.matrices.subarray(i * 16, i * 16 + 16), color: batch.extra!.subarray(i * 4, i * 4 + 4), batch })
	return out
}

function cellsWhere(at: (x: number, z: number) => number): Uint8Array {
	const cells = new Uint8Array(SIZE * SIZE)
	for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) cells[z * SIZE + x] = at(x, z)
	return cells
}

/** A matrix of a size, a turn by yaw, pitch and roll and a place, composed as the client's (Babylon's Matrix.Compose) */
function composed(size: number, yaw: number, pitch: number, roll: number, at: [number, number, number]): number[] {
	const [hy, hp, hr] = [yaw / 2, pitch / 2, roll / 2]
	const [sy, cy, sp, cp, sr, cr] = [Math.sin(hy), Math.cos(hy), Math.sin(hp), Math.cos(hp), Math.sin(hr), Math.cos(hr)]
	const x = cy * sp * cr + sy * cp * sr
	const y = sy * cp * cr - cy * sp * sr
	const z = cy * cp * sr - sy * sp * cr
	const w = cy * cp * cr + sy * sp * sr
	return [
		(1 - 2 * (y * y + z * z)) * size,
		2 * (x * y + z * w) * size,
		2 * (x * z - y * w) * size,
		0,
		2 * (x * y - z * w) * size,
		(1 - 2 * (x * x + z * z)) * size,
		2 * (y * z + x * w) * size,
		0,
		2 * (x * z + y * w) * size,
		2 * (y * z - x * w) * size,
		(1 - 2 * (x * x + y * y)) * size,
		0,
		...at,
		1
	]
}

const BUSHES: FoliageLook = { models: [{ src: 'a.glb' }, { src: 'b.glb', weight: 0.5 }], density: 0.7, height: 1.6 }

describe('the old look of models on lite (bushModels.test.ts)', () => {
	it('lays every bush where, as big and as turned as it always was, white and whole', async () => {
		const cells = cellsWhere((x, z) => ((x * 31 + z * 17) % 7 < 2 ? 1 : 0))
		const { bushes, terrain } = await layerOf(BUSHES, { cells })
		const laid = bushesOf(bushes())
		const expected: number[][] = []
		for (let c = 0; c < cells.length; c++) {
			if (!cells[c]) continue
			const cx = c % SIZE
			const cz = (c - cx) / SIZE
			if (!(cellHash(c, 7) < 0.7)) continue
			const k = 0
			const x = cx + 0.15 + cellHash(c, k * 13 + 5) * 0.7
			const z = cz + 0.15 + cellHash(c, k * 13 + 6) * 0.7
			const size = 1.6 * (0.8 + cellHash(c, k * 13 + 8) * 0.45)
			const tilt = (6 * Math.PI) / 180
			expected.push(
				composed(
					size,
					cellHash(c, k * 13 + 9) * Math.PI * 2,
					(cellHash(c, k * 13 + 10) - 0.5) * 2 * tilt,
					(cellHash(c, k * 13 + 11) - 0.5) * 2 * tilt,
					[x, terrain.heightAt(x, z) - 0.04, z]
				)
			)
		}
		expect(laid.length).toBe(expected.length)
		// (by its place, to a thousandth: the copies' matrices are floats of 32 bits)
		const key = (m: ArrayLike<number>) => `${Math.round(m[12] * 100)},${Math.round(m[14] * 100)}`
		const byPlace = new Map(laid.map((each) => [key(each.matrix), each.matrix]))
		for (const want of expected) {
			const got =
				byPlace.get(key(want)) ??
				laid.find((each) => Math.abs(each.matrix[12] - want[12]) < 1e-3 && Math.abs(each.matrix[14] - want[14]) < 1e-3)?.matrix
			expect(got, key(want)).toBeDefined()
			for (let i = 0; i < 16; i++) expect(got![i]).toBeCloseTo(want[i], 4)
		}
		expect(laid.every((each) => Array.from(each.color).every((value) => value === 1))).toBe(true)
	})
})

describe('the bushes by chunks on lite (bushModels.test.ts)', () => {
	it('lays again only the chunks of the cells that changed, and draws a batch a model and level, not a chunk', async () => {
		const { models, bushes, cells } = await layerOf(BUSHES)
		const chunks = (models as unknown as { chunks: { size: number; laidCount: number } }).chunks
		expect(chunks.size).toBe(BUSH_CHUNK)
		expect(models.meshes).toBe(2)
		expect(bushes()).toHaveLength(2)
		const before = chunks.laidCount
		const all = models.drawn
		const changed = [0, 1, SIZE, SIZE + 1]
		for (const c of changed) cells[c] = 0
		models.lay(changed)
		expect(chunks.laidCount - before).toBe(1)
		const gone = changed.reduce((n, c) => n + (cellHash(c, 7) < 0.7 ? 1 : 0), 0)
		expect(models.drawn).toBe(all - gone)
		expect(bushesOf(bushes()).length).toBe(all - gone)
	})

	it('lays a whole map in pieces within the frame budget', async () => {
		let now = 0
		const budget = new FrameBudget(undefined, () => (now += 0.5))
		const { part, models, frame } = await layerOf({ ...BUSHES, density: 2 }, { budget })
		budget.frame()
		models.lay()
		expect(models.pending).toBeGreaterThan(0)
		let frames = 0
		while (models.pending && frames < 200) {
			budget.frame()
			part.frame(frame)
			frames++
		}
		expect(models.pending).toBe(0)
		expect(frames).toBeGreaterThan(1)
		expect(models.drawn).toBe(SIZE * SIZE * 2)
	})

	it('draws each chunk at its level by its distance, the lighter files further, none past the last, back nearer only with some hysteresis', async () => {
		const levels = {
			'a.glb': [
				{ src: 'a.lod1.glb', ratio: 0.4 },
				{ src: 'a.lod2.glb', ratio: 0.15 }
			]
		}
		const look: FoliageLook = { models: [{ src: 'a.glb' }], density: 1, levels: { mid: 16, far: 40, cull: 70 } }
		const { part, models, frame, renderer, bushes } = await layerOf(look, { levels, eye: [SIZE / 2, 10, -10] })
		part.frame(frame)
		const counts = models.levelCounts()
		expect(counts.every((n) => n > 0)).toBe(true)
		expect(counts.reduce((a, b) => a + b, 0)).toBe(SIZE * SIZE)
		// a batch a level, of its file, as many copies as the level holds
		expect(models.meshes).toBe(3)
		expect(
			bushes()
				.map((batch) => batch.count)
				.sort((a, b) => a - b)
		).toEqual(counts.slice(0, 3).sort((a, b) => a - b))
		expect(new Set(bushes().map((batch) => batch.geometry)).size).toBe(3)
		const was = models.levelCounts()
		const nearer = (by: number) =>
			Object.assign(renderer.camera, { position: [renderer.camera.position[0], renderer.camera.position[1], renderer.camera.position[2] + by] })
		nearer(3)
		part.frame(frame)
		expect(models.levelCounts()).toEqual(was)
		nearer(40)
		part.frame(frame)
		expect(models.levelCounts()[0]).toBeGreaterThan(was[0])
	})

	it("takes the detail's levels of a model where the look says none, times the detail's scale", async () => {
		const levels = {
			'a.glb': [
				{ src: 'a.lod1.glb', ratio: 0.4 },
				{ src: 'a.lod2.glb', ratio: 0.15 }
			]
		}
		const detail = {
			scale: 1,
			levelsOf: () => [
				{ ratio: 0.4, from: 16 },
				{ ratio: 0.15, from: 40 },
				{ none: true, from: 70 }
			]
		}
		const { part, models, frame } = await layerOf({ models: [{ src: 'a.glb' }], density: 1 }, { levels, detail, eye: [SIZE / 2, 10, -10] })
		part.frame(frame)
		const at1 = models.levelCounts()
		expect(at1.every((n) => n > 0)).toBe(true)
		detail.scale = 0.5
		part.frame(frame)
		const at05 = models.levelCounts()
		expect(at05[0]).toBeLessThan(at1[0])
		expect(at05[3]).toBeGreaterThan(at1[3])
	})

	it('draws the full model at every distance where neither the look nor the detail say levels', async () => {
		const { part, models, frame } = await layerOf(BUSHES, { eye: [SIZE / 2, 200, -400] })
		part.frame(frame)
		expect(models.levelCounts().slice(1)).toEqual([0, 0, 0])
	})
})

describe("the look's parameters, for models on lite (bushModels.test.ts)", () => {
	it('tints each copy where the look says colours: the tint, lighter and darker by `vary`', async () => {
		const { bushes } = await layerOf({ ...BUSHES, colors: { tint: [0.5, 1, 0.25], vary: 0.2 } })
		for (const { color } of bushesOf(bushes()).slice(0, 50)) {
			const shade = color[1]
			expect(shade).toBeGreaterThanOrEqual(0.8 - 1e-6)
			expect(shade).toBeLessThanOrEqual(1.2 + 1e-6)
			expect(color[0]).toBeCloseTo(0.5 * shade, 5)
			expect(color[2]).toBeCloseTo(0.25 * shade, 5)
			expect(color[3]).toBe(1)
		}
	})

	it('turns, leans, sizes and places as the look says', async () => {
		const look: FoliageLook = {
			models: [{ src: 'a.glb' }],
			density: 1,
			height: 1,
			sizes: { each: [1, 1], width: [2, 2] },
			rotation: { yaw: 0, lean: [20, 20], leanTo: 90 },
			placing: { jitter: 0 }
		}
		const { bushes } = await layerOf(look)
		for (const { matrix } of bushesOf(bushes()).slice(0, 20)) {
			expect(matrix[12] % 1).toBeCloseTo(0.5, 5)
			expect(matrix[14] % 1).toBeCloseTo(0.5, 5)
			const up = [matrix[4], matrix[5], matrix[6]]
			expect(Math.hypot(...up)).toBeCloseTo(1, 5)
			expect(Math.atan2(up[0], up[1])).toBeCloseTo((20 * Math.PI) / 180, 4)
			expect(up[2]).toBeCloseTo(0, 5)
			expect(Math.hypot(matrix[0], matrix[1], matrix[2])).toBeCloseTo(2, 4)
		}
	})

	it('keeps off the water where it says, grows thinner in patches and on the slopes it says', async () => {
		const { part, models, terrain } = await layerOf({ ...BUSHES, density: 1, placing: { keepOff: { cliffs: false } } })
		const all = models.drawn
		terrain.water.fill(1, 0, SIZE * 10)
		part.lay()
		expect(models.drawn).toBe(all - SIZE * 10)
		const clumped = (await layerOf({ ...BUSHES, density: 1, placing: { clump: { amount: 1, scale: 6 } } })).models.drawn
		expect(clumped).toBeLessThan(SIZE * SIZE * 1.3)
		expect(clumped).toBeGreaterThan(SIZE * SIZE * 0.7)
		expect((await layerOf({ ...BUSHES, placing: { slope: [30, 90] } })).models.drawn).toBe(0)
	})
})

describe('a look changed in place on lite, and what the screen knows of the ground (bushModels.test.ts)', () => {
	it('lays again only the chunks holding a style whose bushes changed, the rest kept as they were', async () => {
		const cells = cellsWhere((x) => (x < 32 ? 1 : 2))
		const look: FoliageLook = { models: [{ src: 'a.glb' }], density: 1, styles: { 2: { density: 0.5 } } }
		const { part, models, bushes } = await layerOf(look, { cells })
		const chunks = (models as unknown as { chunks: { laidCount: number } }).chunks
		const before = chunks.laidCount
		const left = () =>
			bushesOf(bushes())
				.filter(({ matrix }) => matrix[12] < 32)
				.map(({ matrix }) => Array.from(matrix).join())
		const was = left()
		expect(part.relook({ ...look, styles: { 1: { height: 3 }, 2: { density: 0.5 } } })).toBe(true)
		expect(part.models).toBe(models)
		expect(chunks.laidCount - before).toBe(3)
		expect(left().length).toBe(was.length)
		expect(left()).not.toEqual(was)
		const laid = chunks.laidCount
		expect(part.relook({ ...look, ruined: { stubble: 0.3 }, styles: { 1: { height: 3 }, 2: { density: 0.5 } } })).toBe(true)
		expect(chunks.laidCount).toBe(laid)
		expect(part.drawn).toBe(models.drawn)
		expect(part.relook({ models: [{ src: 'c.glb' }] })).toBe(false)
	})

	it('grows on the tiles it says, off those it says not, off the buildings the screen knows and the road', async () => {
		const tiles = new Uint8Array(SIZE * SIZE).map((_, c) => (c % SIZE < SIZE / 2 ? 1 : 2))
		tiles.fill(3, 0, SIZE)
		const covered = new Uint8Array(SIZE * SIZE)
		covered.fill(1, SIZE * 10, SIZE * 12)
		const tileset = ['grass', 'dirt', 'road']
		const at = async (placing: FoliageLook['placing']) =>
			(await layerOf({ models: [{ src: 'a.glb' }], density: 1, placing }, { tiles, tileset, covered })).models.drawn
		const all = SIZE * SIZE
		expect(await at(undefined)).toBe(all)
		expect(await at({ tiles: ['grass'] })).toBe((all - SIZE) / 2)
		expect(await at({ notTiles: ['grass'] })).toBe((all - SIZE) / 2 + SIZE)
		expect(await at({ keepOff: { water: false, cliffs: false, doodads: false } })).toBe(all - SIZE * 2)
		expect(await at({ keepOff: { water: false, cliffs: false, doodads: false, roads: true } })).toBe(all - SIZE * 3)
		expect(await at({ keepOff: { buildings: false } })).toBe(all)
	})
})

describe('the shadows on lite (bushModels.test.ts)', () => {
	it('casts no shadow as before, all levels with `shadow: true`, the nearest alone with `near`', async () => {
		const levels = { 'a.glb': [{ src: 'a.lod1.glb', ratio: 0.4 }] }
		const look: FoliageLook = { models: [{ src: 'a.glb' }], density: 1, levels: { mid: 30 } }
		for (const [shadow, casting] of [
			[undefined, 0],
			[false, 0],
			[true, 2],
			['near', 1]
		] as const) {
			const { part, frame, bushes, made } = await layerOf({ ...look, shadow }, { levels, eye: [SIZE / 2, 10, -10] })
			part.frame(frame)
			expect(bushes()).toHaveLength(2)
			const casters = bushes().filter((batch) => batch.options.castsShadows)
			expect(casters).toHaveLength(casting)
			// the nearest's is the model's own file, not its lighter one's
			if (shadow === 'near') expect(casters[0].geometry).toBe(made.get('a.glb')!.pieces[0].geometry)
		}
	})
})
