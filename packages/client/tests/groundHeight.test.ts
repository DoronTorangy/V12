/**
 * Ground textures blended by height (LK8): each picture's height in its alpha (a pattern's written by it, a file's from
 * how light it is or a picture of its own), and two tiles blended by it where they meet, the higher over the lower,
 * within a depth of the highest, as the shader does
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, type Rules, presetTiles } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { BLEND_DEPTH, definePattern, groundTexture, heightBlend, layGround, opaque, PATTERNS, withHeight } from '#client/client/groundTextures'
import { groundLooks, repeatTexel } from '#client/client/groundLooks'
import { layMapTiles } from '#client/client/groundColors'
import { Assets } from '#client/client/assets'

type Rgb = [number, number, number]
const COLOR: Rgb = [0.4, 0.5, 0.3]
const SIZE = 64

/** The alpha of every pixel, 0..255 */
const alphas = (pixels: Uint8Array) => Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4 + 3])
/** How light a pixel is, as `withHeight` takes it */
const light = (pixels: Uint8Array, i: number) => pixels[i * 4] * 0.299 + pixels[i * 4 + 1] * 0.587 + pixels[i * 4 + 2] * 0.114

/** How alike two series are: 1 rising together, 0 not at all, -1 one falling as the other rises */
function correlation(a: number[], b: number[]): number {
	const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length
	const [ma, mb] = [mean(a), mean(b)]
	let ab = 0
	let aa = 0
	let bb = 0
	for (let i = 0; i < a.length; i++) {
		ab += (a[i] - ma) * (b[i] - mb)
		aa += (a[i] - ma) ** 2
		bb += (b[i] - mb) ** 2
	}
	return ab / Math.sqrt(aa * bb)
}

describe('a ground picture’s height', () => {
	it('is written into the alpha of a texture made in code: from its lowest to its highest, as light as it is', () => {
		for (const name of Object.keys(PATTERNS)) {
			const pixels = groundTexture(name, COLOR, 3, SIZE)
			const heights = alphas(pixels)
			expect(Math.min(...heights), name).toBeLessThan(40)
			expect(Math.max(...heights), name).toBeGreaterThan(215)
			if (name === 'grass') continue
			// the pattern's light is its height, where it says no height of its own
			const lights = heights.map((_, i) => light(pixels, i))
			expect(correlation(heights, lights), name).toBeGreaterThan(0.95)
		}
	})

	it('is a pattern’s own where it says one: grass’s blades stand up', () => {
		const flat = definePattern({ name: 'Flat', shade: () => () => 1, height: () => (u) => u })
		const pixels = groundTexture(flat, COLOR, 1, SIZE)
		// across the picture, low to high; its colour as ever
		expect(pixels[3]).toBe(0)
		expect(pixels[(SIZE - 1) * 4 + 3]).toBe(Math.round(((SIZE - 1) / SIZE) * 255))
		expect(pixels[(SIZE - 1) * 4]).toBe(Math.round(COLOR[0] * 255))
		expect(PATTERNS.grass.height).toBeDefined()
	})

	it('is a file’s light, or a picture of its own; and nothing to a picture shown (`opaque`)', () => {
		const pixels = new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])
		withHeight(pixels)
		expect(alphas(pixels)).toEqual([255, 0, 76])
		// a picture of its height: its light, the colours kept
		const height = new Uint8Array([0, 0, 0, 0, 128, 128, 128, 0, 255, 255, 255, 0])
		withHeight(pixels, height)
		expect(alphas(pixels)).toEqual([0, 128, 255])
		expect(Array.from(pixels.slice(8, 11))).toEqual([255, 0, 0])
		expect(alphas(opaque(pixels))).toEqual([255, 255, 255])
	})

	it('of a layer laid over a ground is the layer’s as far as it is laid, over; another blend keeps the ground’s', () => {
		const base = new Uint8Array(4 * 4).fill(100)
		const layer = new Uint8Array(4 * 4).fill(200)
		for (let i = 3; i < 16; i += 4) base[i] = 10
		for (let i = 3; i < 16; i += 4) layer[i] = 250
		expect(alphas(layGround(base, [{ pixels: layer }], 2))).toEqual([250, 250, 250, 250])
		expect(alphas(layGround(base, [{ pixels: layer, amount: 0.5 }], 2))).toEqual([130, 130, 130, 130])
		expect(alphas(layGround(base, [{ pixels: layer, blend: 'multiply' }], 2))).toEqual([10, 10, 10, 10])
	})
})

describe('two tiles blended by height (`heightBlend`, the shader’s)', () => {
	it('shares by the weights where the heights are level and the depth is deep', () => {
		const shares = heightBlend([0.5, 0.5], [0.3, 0.7], 1)
		expect(shares[0]).toBeCloseTo(0.6 / 1.6)
		expect(shares[0] + shares[1]).toBeCloseTo(1)
	})

	it('is crisp: past the depth, the higher alone shows; within it, the higher the more', () => {
		// halfway between two cells: the taller tuft wins outright
		expect(heightBlend([0.9, 0.2], [0.5, 0.5], 0.2)).toEqual([1, 0])
		// near the dirt's cell, the dirt
		expect(heightBlend([0.6, 0.2], [0.1, 0.9], 0.2)).toEqual([0, 1])
		// within the depth of each other: both, the higher more
		const [a, b] = heightBlend([0.55, 0.5], [0.5, 0.5], 0.2)
		expect(a).toBeGreaterThan(b)
		expect(b).toBeGreaterThan(0)
		expect(a + b).toBeCloseTo(1)
	})

	it('makes a ragged edge: along a line between two cells, the share of one jumps with the pictures’ heights', () => {
		const grass = alphas(groundTexture('grass', COLOR, 3, SIZE))
			.slice(0, SIZE)
			.map((h) => h / 255)
		const dirt = alphas(groundTexture('dirt', COLOR, 5, SIZE))
			.slice(0, SIZE)
			.map((h) => h / 255)
		// at the border itself (weights alike), linear blending gives half everywhere: by height, mostly one or the other
		const shares = grass.map((h, i) => heightBlend([h, dirt[i]], [0.5, 0.5])[0])
		const decided = shares.filter((share) => share < 0.1 || share > 0.9).length
		expect(decided / shares.length).toBeGreaterThan(0.4)
		expect(shares.some((share) => share > 0.9)).toBe(true)
		expect(shares.some((share) => share < 0.1)).toBe(true)
	})

	it('never divides by nothing: a depth of 0 is a little', () => {
		expect(heightBlend([0.5, 0.5], [0.5, 0.5], 0)).toEqual([0.5, 0.5])
	})
})

describe('a tile’s blend depth and height picture, as its look says', () => {
	const tiled = (): Rules => ({ ...fixtureGame(), tiles: [...presetTiles] })

	it('reach the shader: the depth in the repeat’s blue, the height picture by its address', () => {
		const registry = createRegistry(tiled())
		const assets = new Assets('games/x', '/', async () => ({ ok: false, json: async () => ({}) }))
		const looks = groundLooks(registry, {
			assets,
			looks: { sand: { color: [1, 1, 0], blendDepth: 0.6 }, dirt: { color: [0.5, 0.4, 0.3], texture: 'dirt.png', height: 'dirt_h.png' } },
			ground: { blendDepth: 0.05 }
		})
		const sand = looks.repeats![registry.tile('sand') - 1]
		expect(sand.depth).toBe(0.6)
		expect(repeatTexel(sand)[2]).toBe(153)
		expect(repeatTexel(looks.repeats![registry.tile('road') - 1])[2]).toBe(Math.round(BLEND_DEPTH * 255))
		expect(looks.textures[registry.tile('dirt') - 1]).toMatchObject({ file: assets.textureUrl('dirt.png'), height: assets.textureUrl('dirt_h.png') })
		expect(looks.groundRepeat?.depth).toBe(0.05)
	})

	it('of a map’s own ground are its look’s', () => {
		const environment = {
			tiles: [{ id: 'map-moss', name: 'Moss', color: [0.3, 0.5, 0.2] as Rgb, texture: 'moss.png', blendDepth: 0.4, height: 'moss_h.png' }]
		}
		expect(layMapTiles({}, environment)['map-moss']).toMatchObject({ blendDepth: 0.4, height: 'moss_h.png' })
	})
})
