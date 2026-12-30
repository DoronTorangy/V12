/**
 * Category A on lite, the ground's: what the old tests pinned of the state the ground's material plugins handed
 * Babylon's shaders (`GroundTilesPlugin`, `groundPaintPlugin`, `WaterDepthPlugin`), held as the same state of the lite
 * ground (`lite/ground/GroundView`) on the test renderer (`@v12-engine/render/testing`): the ground's block of uniforms
 * as the `ground` kind reads it (`GROUND_AT`), the textures it binds (their sizes and layers, as made and written), the
 * layers laid (`layLayers`, on a surface of its own as `GroundTilesPlugin.setLayers` was spied), the paints' masks as a
 * layer's part hands them (`lite/foliage/groundPaint`), and the water's waves (`GroundWater`). Each `describe` names
 * the old file.
 */
import { createMap, createRegistry, defineTile, mapTerrain, Terrain, updateMapTerrain, WATER_DEEP } from '@v12-engine/engine'
import { createTestRenderer, type TestTexture, type TestUniforms } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fake } from '#client/api/testing'
import type { Assets } from '#client/client/assets'
import type { GroundLayout } from '#client/client/groundMaterial'
import { heightNormals, TEXTURE_SIZE } from '#client/client/groundTextures'
import { GroundWorks } from '#client/client/groundWorks'
import { WATER_WAVES } from '#client/client/maps/looks'
import type { GroundLooks, TileTexture } from '#client/client/groundLooks'
import { bakeShoreField, SHORE_REACH } from '#client/client/waterField'
import { LITE_SHARP_GROUND, LITE_TILE_LOOKS } from '#client/lite/client/presets'
import type { CellLayerContext, CellLayerView } from '#client/lite/foliage/context'
import { groundPaint } from '#client/lite/foliage/groundPaint'
import type { GroundPaint, GroundPaintSurface } from '#client/lite/ground/index'
import { GroundView } from '#client/lite/ground/GroundView'
import { layLayers } from '#client/lite/ground/layers'
import { groundLooks, textureSizeOf } from '#client/lite/ground/looks'
import { GROUND_AT, GROUND_FLOATS, GROUND_RINGS_MAX } from '#client/lite/ground/shaders'
import { wavesOf } from '#client/lite/ground/water'

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

/** A ground on the test renderer, drawn once its steps are done; its block of uniforms as last sent */
async function ground(terrain: Terrain, looks?: GroundLooks) {
	const renderer = createTestRenderer({ map: { width: terrain.width, depth: terrain.depth } })
	const view = new GroundView(renderer, terrain, looks, new GroundWorks())
	await view.texturesReady
	const block = renderer.recorded.uniforms.find((each) => each.data.length === GROUND_FLOATS) as TestUniforms
	/** The uniforms as the shader reads them after the next frame */
	const sent = () => {
		renderer.frame()
		return block.data
	}
	const texture = (label: string) =>
		renderer.recorded.textures.filter((each) => each.options.label === label && !each.disposed).at(-1) as TestTexture | undefined
	return { renderer, view, sent, texture }
}

const at = (data: Float32Array, where: number, count = 4) => [...data.subarray(where, where + count)]

describe('groundBeyond.test.ts: beyond the bounds on the ground', () => {
	it('is darkened by the ground, or by nothing of its own where the fog draws it', async () => {
		const map = createMap({ width: 16, depth: 16 })
		map.bounds = { x: 2, z: 3, width: 10, depth: 9 }
		const { view, sent } = await ground(mapTerrain(map), { colors: [[0, 0, 0]], textures: [] })
		expect(view.darkensBeyond).toBe(true)
		expect(at(sent(), GROUND_AT.bounds)).toEqual([2, 3, 12, 12])
		view.darkensBeyond = false
		const [x0, z0, x1, z1] = at(sent(), GROUND_AT.bounds)
		expect(x0).toBeLessThan(0)
		expect(z0).toBeLessThan(0)
		expect(x1).toBeGreaterThan(16)
		expect(z1).toBeGreaterThan(16)
	})
})

describe('groundRings.test.ts: the circles on the ground', () => {
	it('are as many as it draws, by name, a name’s own moved, and room let go of taken again', async () => {
		const { view, sent } = await ground(mapTerrain(createMap({ width: 16, depth: 16 })), { colors: [[0, 0, 0]], textures: [] })
		const drawn = () => sent()[GROUND_AT.shown + 3]
		const ring = (x: number) => ({ x, z: 4, radius: 2, color: [1, 1, 1] as const })
		for (let i = 0; i < GROUND_RINGS_MAX; i++) expect(view.rings.set(`ring:${i}`, ring(i))).toBe(true)
		expect(view.rings.set('one more', ring(1))).toBe(false)
		// one already there moves
		expect(view.rings.set('ring:0', ring(9))).toBe(true)
		expect(drawn()).toBe(GROUND_RINGS_MAX)
		// (its place handed the shader where it moved to: the first slot's x)
		const xs = Array.from({ length: GROUND_RINGS_MAX }, (_, i) => sent()[GROUND_AT.rings + i * 4])
		expect(xs).toContain(9)
		expect(view.rings.set('ring:3', null)).toBe(false)
		expect(drawn()).toBe(GROUND_RINGS_MAX - 1)
		expect(view.rings.set('one more', ring(1))).toBe(true)
		for (let i = 0; i < GROUND_RINGS_MAX; i++) view.rings.set(`ring:${i}`, null)
		view.rings.set('one more', null)
		expect(drawn()).toBe(0)
	})
})

/** The ground's looks of the old tests: a tile of a pattern, and its colour */
const SHARP_LOOKS: GroundLooks = {
	colors: [
		[0, 0, 0],
		[0.4, 0.5, 0.3]
	],
	textures: [{ pattern: 'plain', color: [0.4, 0.5, 0.3], seed: 3 }]
}
const sixteen = () => mapTerrain(createMap({ width: 16, depth: 16, tileset: [] }))

describe('groundSharp.test.ts: the side of the ground’s textures', () => {
	it('is the client’s where a look says none, a power of two from 64 to 2048 where it does', () => {
		expect(textureSizeOf(undefined)).toBe(TEXTURE_SIZE)
		expect(textureSizeOf(1024)).toBe(1024)
		expect(textureSizeOf(700)).toBe(512)
		expect(textureSizeOf(800)).toBe(1024)
		expect(textureSizeOf(8)).toBe(64)
		expect(textureSizeOf(1e6)).toBe(2048)
		expect(textureSizeOf(-1)).toBe(TEXTURE_SIZE)
	})

	it('is what every layer is made at and handed the shader at', async () => {
		const { texture } = await ground(sixteen(), { ...SHARP_LOOKS, textureSize: 512 })
		const layers = texture('ground layers')!
		expect(layers.options).toMatchObject({ width: 512, height: 512, layers: 3 })
		// the rock, the tile, the unpainted ground: each layer written whole
		expect(
			layers.writes
				.filter((write) => write.region?.layer !== undefined)
				.slice(0, 3)
				.map((write) => write.length)
		).toEqual([512 * 512 * 4, 512 * 512 * 4, 512 * 512 * 4])
	})

	it('comes from the game’s look, and the preset is a game’s to take', () => {
		const registry = createRegistry({ id: 'g', name: 'G', units: [], tiles: [defineTile({ id: 'grass', name: 'Grass' })] })
		expect(groundLooks(registry, { looks: LITE_TILE_LOOKS }).textureSize).toBeUndefined()
		expect(groundLooks(registry, { looks: LITE_TILE_LOOKS, ...LITE_SHARP_GROUND }).textureSize).toBe(1024)
	})
})

describe('groundSharp.test.ts: the pictures’ normals', () => {
	it('are made from the layers’ heights as the client makes them (the ground’s works: `heightNormals`)', () => {
		const size = 8
		const pixels = new Uint8Array(size * size * 4 * 2)
		for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) pixels[(size * size + y * size + x) * 4 + 3] = x * 30
		const made = new GroundWorks().normals(pixels, 2, size, [false, false])
		expect(made).toBeInstanceOf(Uint8Array)
		expect([...(made as Uint8Array)]).toEqual([...heightNormals(pixels, 2, size)])
	})

	it('of a file are its `<texture>_n.png` where the assets know it is there', () => {
		const registry = createRegistry({
			id: 'g',
			name: 'G',
			units: [],
			tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'mud', name: 'Mud' })]
		})
		const assets = { textureUrl: (path: string) => `/textures/${path}`, hasTexture: (path: string) => path === 'ground/grass_n.png' }
		const looks = groundLooks(registry, {
			assets: assets as unknown as Assets,
			looks: { grass: { color: [0, 1, 0], texture: 'ground/grass.jpg' }, mud: { color: [0.4, 0.3, 0.2], texture: 'ground/mud.jpg' } }
		})
		expect(looks.textures[0]).toMatchObject({ file: '/textures/ground/grass.jpg', normal: '/textures/ground/grass_n.png' })
		expect(looks.textures[1]).not.toHaveProperty('normal')
	})

	it('are handed the shader beside the colours where the look lights the ground by them, and not made where it does not', async () => {
		const lit = await ground(sixteen(), { ...SHARP_LOOKS, relief: 0.8 })
		const normals = lit.texture('ground normals')!
		expect(normals.options).toMatchObject({ width: TEXTURE_SIZE, layers: 3 })
		expect(lit.sent()[GROUND_AT.shown + 2]).toBeCloseTo(0.8)
		const flat = await ground(sixteen(), SHARP_LOOKS)
		expect(flat.texture('ground normals')).toBeUndefined()
		expect(flat.sent()[GROUND_AT.shown + 2]).toBe(0)
	})
})

describe('groundSharp.test.ts: the tint over many cells', () => {
	it('comes from the game’s look and is handed the shader as the look lays it, none taking it away', async () => {
		const { view, sent } = await ground(sixteen(), { ...SHARP_LOOKS, tint: { amount: 0.5, size: 32 } })
		expect(at(sent(), GROUND_AT.tint, 2)).toEqual([0.5, 1 / 32])
		view.setLooks({ colors: [[0, 0, 0]], textures: [] })
		await view.texturesReady
		expect(at(sent(), GROUND_AT.tint, 2)).toEqual([0, 0])
		const registry = createRegistry({ id: 'g', name: 'G', units: [], tiles: [defineTile({ id: 'grass', name: 'Grass' })] })
		expect(groundLooks(registry, { ...LITE_SHARP_GROUND }).tint).toEqual({ amount: 1 })
		expect(groundLooks(registry, {}).tint).toBeUndefined()
	})
})

describe('the borders between tiles', () => {
	it('are handed the shader as the look says them, and run as ever where it says nothing', async () => {
		const { view, sent } = await ground(sixteen(), { ...SHARP_LOOKS, borders: { wander: 0.5, ragged: 0.25, round: true } })
		expect(at(sent(), GROUND_AT.info, 4)[3]).toBe(0.5)
		expect(at(sent(), GROUND_AT.tint, 4).slice(2)).toEqual([0.25, 1])
		view.setLooks({ colors: [[0, 0, 0]], textures: [] })
		await view.texturesReady
		expect(at(sent(), GROUND_AT.info, 4)[3]).toBeCloseTo(0.8)
		expect(at(sent(), GROUND_AT.tint, 4).slice(2)).toEqual([0, 0])
	})
})

describe('a slope as steep as a wall', () => {
	it('is one from the angles the look says, and from the ones it ever was where it says nothing', async () => {
		const degrees = (sent: Float32Array) =>
			at(sent, GROUND_AT.cliffLooks, 3)
				.slice(1)
				.map((angle) => Math.round((angle * 180) / Math.PI))
		const { view, sent } = await ground(sixteen(), { ...SHARP_LOOKS, steep: [40, 52] })
		expect(degrees(sent())).toEqual([40, 52])
		view.setLooks({ colors: [[0, 0, 0]], textures: [] })
		await view.texturesReady
		expect(degrees(sent())).toEqual([55, 70])
	})
})

const FILES = 8

/**
 * A page's way of reading a picture, stood in for: every file a grey square, `wait` its own promise to let go of. Its
 * bytes are `bytes()`'s as it is fetched; what is decoded is counted
 */
function stubFiles(bytes = () => Uint8Array.of(1, 2, 3)) {
	const waiting: (() => void)[] = []
	vi.stubGlobal('fetch', () => new Promise((resolve) => waiting.push(() => resolve({ ok: true, arrayBuffer: async () => bytes().buffer }))))
	const decoded = vi.fn(async () => ({}))
	vi.stubGlobal('createImageBitmap', decoded)
	vi.stubGlobal(
		'OffscreenCanvas',
		class {
			getContext() {
				return { drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(TEXTURE_SIZE * TEXTURE_SIZE * 4).fill(128) }) }
			}
		}
	)
	return Object.assign(waiting, { decoded })
}

/** The layers laid on a surface that keeps what it is handed (what `GroundTilesPlugin.setLayers` was spied for), its frames by hand */
function layersOf(works = new GroundWorks()) {
	const textures: TileTexture[] = Array.from({ length: FILES }, (_, i) => ({ file: `tile-${i}.png`, color: [0.4, 0.5, 0.3] }))
	const colors = [[0, 0, 0], ...textures.map((texture) => texture.color)] as [number, number, number][]
	const laid: { pixels: Uint8Array; count: number; layout: GroundLayout; size: number }[] = []
	const before = new Set<() => void>()
	const result = layLayers(
		{ colors, textures, ground: { color: [0.3, 0.5, 0.2], file: 'ground.png' }, cliff: { color: [0.5, 0.5, 0.5], file: 'rock.png' } },
		works,
		{ warn: () => undefined, error: () => undefined, info: () => undefined } as never,
		{
			setLayers: (pixels, count, layout, size) => void laid.push({ pixels: pixels.slice(), count, layout, size }),
			setNormals: () => undefined,
			current: () => true,
			beforeFrame: (run) => (before.add(run), () => before.delete(run))
		}
	)
	/** What is done before a frame is drawn */
	const frame = () => {
		const waiting = [...before]
		before.clear()
		for (const each of waiting) each()
	}
	return { laid, frame, ready: result.ready }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('groundLayersOnce.test.ts: the ground’s textures as their files come in', () => {
	it('are laid once as the last is in, where no frame came between', async () => {
		const waiting = stubFiles()
		const { laid, ready } = layersOf()
		expect(laid).toHaveLength(1)
		await settle()
		for (const release of waiting) release()
		await ready
		expect(laid).toHaveLength(2)
	})

	it('are laid once a frame at most, as they come', async () => {
		const waiting = stubFiles()
		const { laid, frame, ready } = layersOf()
		await settle()
		const half = Math.floor(waiting.length / 2)
		for (const release of waiting.slice(0, half)) release()
		await settle()
		await settle()
		expect(laid).toHaveLength(1)
		frame()
		expect(laid).toHaveLength(2)
		frame()
		expect(laid).toHaveLength(2)
		for (const release of waiting.slice(half)) release()
		await ready
		expect(laid).toHaveLength(3)
		frame()
		expect(laid).toHaveLength(3)
	})

	it('of a ground of the app’s before (the menu’s scene, then a mission’s) are laid at once, and once: fetched again, the same files', async () => {
		const works = new GroundWorks()
		const first = stubFiles()
		const before = layersOf(works)
		await settle()
		for (const release of first) release()
		await before.ready
		const again = stubFiles()
		const { laid, ready } = layersOf(works)
		await settle()
		for (const release of again) release()
		await ready
		expect(laid).toHaveLength(1)
		expect(again.decoded).not.toHaveBeenCalled()
		expect([...laid[0].pixels.subarray(0, 4)]).toEqual([128, 128, 128, 128])
	})

	it('of a ground of the app’s before are laid again where a file is another now (the editor wrote it)', async () => {
		const works = new GroundWorks()
		const first = stubFiles()
		const before = layersOf(works)
		await settle()
		for (const release of first) release()
		await before.ready
		const again = stubFiles(() => Uint8Array.of(4, 5, 6))
		const { laid, ready } = layersOf(works)
		await settle()
		for (const release of again) release()
		await ready
		expect(laid).toHaveLength(2)
		expect(again.decoded).toHaveBeenCalled()
	})

	it('reach the card as the layers’ texture written once a lay, a layer at a time (the ground on the test renderer)', async () => {
		const waiting = stubFiles()
		const terrain = mapTerrain(createMap({ width: 32, depth: 32, tileset: [] }))
		const renderer = createTestRenderer({ map: { width: 32, depth: 32 } })
		const textures: TileTexture[] = Array.from({ length: FILES }, (_, i) => ({ file: `tile-${i}.png`, color: [0.4, 0.5, 0.3] }))
		const view = new GroundView(renderer, terrain, { colors: [[0, 0, 0], ...textures.map((each) => each.color)], textures }, new GroundWorks())
		await settle()
		for (const release of waiting) release()
		await view.texturesReady
		const layers = renderer.recorded.textures.find((each) => each.options.label === 'ground layers')!
		// the rock, the eight tiles, the unpainted ground: laid as the looks are and once more as the last file is in
		expect(layers.options.layers).toBe(FILES + 2)
		expect(layers.writes.length).toBe(2 * (FILES + 2))
	})
})

const W = 40
const D = 24

/** A layer of paint into a ground that keeps what it is handed: the masks, and the rectangles said written */
function paintLayer(cells: Uint8Array) {
	const laid: GroundPaint[] = []
	const squares: ({ x: number; y: number; width: number; height: number } | undefined)[] = []
	const surface: GroundPaintSurface = {
		resolution: 4,
		add: (paint) => (laid.push(paint), { change() {}, wrote: (rectangle) => void squares.push(rectangle), remove() {} })
	}
	const context = fake<CellLayerContext>({
		layer: 'blight',
		terrain: { width: W, depth: D } as Terrain,
		cells: () => cells,
		asset: (path: string) => path,
		ground: surface
	})
	const part = groundPaint({ color: [0.4, 0.2, 0.4], fade: 0 })(context) as CellLayerView
	return { part, laid, squares, picture: () => laid[0].mask.pixels }
}

describe('groundPaint.test.ts: ground paint by squares', () => {
	it('ends with the picture worked out at once, a channel a pixel', () => {
		const cells = new Uint8Array(W * D)
		const spreading = paintLayer(cells)
		spreading.part.lay?.()
		const changed: number[] = []
		for (const [x, z] of [
			[3, 3],
			[4, 3],
			[20, 12],
			[38, 22],
			[39, 23]
		]) {
			cells[z * W + x] = 1
			changed.push(z * W + x)
		}
		spreading.part.lay?.(changed)
		// (laid into the ground as the first of it shows, its mask worked out then)
		expect(spreading.laid).toHaveLength(1)
		cells[10 * W + 30] = 1
		spreading.part.lay?.([10 * W + 30])
		// written by the squares that changed, not the whole
		expect(spreading.squares.length).toBeGreaterThan(0)
		expect(spreading.squares.every((square) => square !== undefined)).toBe(true)

		const atOnce = paintLayer(cells)
		atOnce.part.lay?.()
		// all of it at once: handed whole as it is laid into the ground, no square said
		expect(atOnce.squares.filter(Boolean)).toEqual([])
		// four pixels a cell on a map this small, one byte each
		expect(atOnce.picture()).toHaveLength(W * 4 * D * 4)
		expect(atOnce.laid[0].mask).toMatchObject({ width: W * 4, height: D * 4 })
		expect(Array.from(spreading.picture())).toEqual(Array.from(atOnce.picture()))
		expect(atOnce.picture().some((pixel) => pixel > 200)).toBe(true)
	})

	it('is a channel of the ground’s masks a paint, the first the red (the ground on the test renderer)', async () => {
		const terrain = mapTerrain(createMap({ width: W, depth: D }))
		const { view, renderer } = await ground(terrain, { colors: [[0, 0, 0]], textures: [] })
		const cells = new Uint8Array(W * D).fill(1)
		const part = groundPaint({ color: [0.4, 0.2, 0.4], fade: 0 })(
			fake<CellLayerContext>({ layer: 'blight', terrain, cells: () => cells, ground: view.paint, renderer })
		) as CellLayerView
		part.lay?.()
		await view.texturesReady
		renderer.frame()
		const masks = renderer.recorded.textures.filter((each) => each.options.label === 'ground paint masks' && !each.disposed).at(-1)!
		expect(masks.options).toMatchObject({ format: 'rgba8unorm' })
		const texels = masks.last as Uint8Array
		// the red channel painted, the other three none
		let red = 0
		let others = 0
		for (let i = 0; i < texels.length; i += 4) {
			red += texels[i]
			others += texels[i + 1] + texels[i + 2] + texels[i + 3]
		}
		expect(red).toBeGreaterThan(0)
		expect(others).toBe(0)
	})
})

describe('waterWaves.dom.test.ts: the water’s waves', () => {
	function lake() {
		const map = createMap({ width: 48, depth: 48, tileset: [] })
		for (let z = 12; z < 36; z++) for (let x = 12; x < 36; x++) map.water[z * 48 + x] = WATER_DEEP
		return { map, terrain: mapTerrain(map) }
	}

	it('are on where the map says nothing, as the client has them, and off when it says so', () => {
		expect(wavesOf({})).toEqual({ strength: 0.6, length: 3, speed: 1.2, reach: 10, foam: WATER_WAVES.foam })
		expect(wavesOf({ waves: { on: false } })).toBeUndefined()
		expect(wavesOf({ waves: { strength: 0 } })).toBeUndefined()
		expect(wavesOf({ waves: { reach: 100, strength: 3, length: 0.1 } })).toMatchObject({ reach: SHORE_REACH, strength: 1, length: 0.5 })
	})

	it('work out the shore’s field once drawn, and none while the quality leaves them out; drawn by the water’s variant with waves', async () => {
		const { terrain } = lake()
		const { view, renderer } = await ground(terrain)
		expect(view.wavesDrawn).toBe(false)
		view.setWaveDetail(false)
		view.setWater({})
		await view.texturesReady
		expect(view.wavesDrawn).toBe(false)
		expect(view.shoreField).toBeUndefined()
		view.setWaveDetail(true)
		await view.texturesReady
		expect(view.wavesDrawn).toBe(true)
		expect(view.shoreField).toBeDefined()
		const water = () => renderer.live((batch) => batch.material.kind.name.startsWith('water'))
		expect(water().length).toBeGreaterThan(0)
		expect(water().every((batch) => batch.material.flags.includes('waves'))).toBe(true)
		view.setWater({ waves: { on: false } })
		await view.texturesReady
		expect(view.wavesDrawn).toBe(false)
		expect(water().some((batch) => batch.material.flags.includes('waves'))).toBe(false)
	})

	it('keep their field up with the ground: as all of it worked out again', async () => {
		const { map, terrain } = lake()
		const { view } = await ground(terrain)
		view.setWater({})
		await view.texturesReady
		for (let z = 12; z < 18; z++) for (let x = 12; x < 18; x++) map.water[z * 48 + x] = 0
		updateMapTerrain(map, terrain, { x: 12, z: 12, width: 6, depth: 6 })
		view.update({ x: 12, z: 12, width: 6, depth: 6 })
		await view.texturesReady
		const whole = bakeShoreField(terrain).field
		expect(Array.from(view.shoreField!.distance)).toEqual(Array.from(whole.distance))
	})

	it('are worked out when they come back on after the ground changed without them', async () => {
		const { map, terrain } = lake()
		const { view } = await ground(terrain)
		view.setWater({})
		view.setWaveDetail(false)
		await view.texturesReady
		for (let z = 20; z < 24; z++) for (let x = 20; x < 24; x++) map.water[z * 48 + x] = 0
		updateMapTerrain(map, terrain, { x: 20, z: 20, width: 4, depth: 4 })
		view.update({ x: 20, z: 20, width: 4, depth: 4 })
		view.setWaveDetail(true)
		await view.texturesReady
		expect(view.shoreField!.distance[22 * terrain.vertsX + 22]).toBeLessThan(0)
	})
})
