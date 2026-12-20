/**
 * A ground built of layers (world plan T3): each laid over what is under it as it says, as much as it says, where its
 * mask says, as many times finer as it repeats; resolved from a look or a map's ground; kept by the map's file
 */
import { createMap, createRegistry, defineTile, parseMap, serializeMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { definePattern, groundTexture, layGround, patchMask } from '#client/client/groundTextures'
import { groundLooks, layeredPixels } from '#client/client/groundLooks'
import { type TileLook, layMapTiles } from '#client/client/groundColors'
import { GroundWorks } from '#client/client/groundWorks'

const SIZE = 32
/** A picture of one colour, RGBA */
const plain = (r: number, g: number, b: number) => {
	const pixels = new Uint8Array(SIZE * SIZE * 4)
	for (let i = 0; i < pixels.length; i += 4) pixels.set([r, g, b, 255], i)
	return pixels
}
const at = (pixels: Uint8Array, x: number, y: number) => [...pixels.subarray((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3)]

describe('a layer laid over a ground', () => {
	it('is laid as it says, as much as it says', () => {
		const under = plain(100, 100, 100)
		const over = plain(200, 50, 0)
		expect(at(layGround(under, [{ pixels: over }], SIZE), 3, 3)).toEqual([200, 50, 0])
		expect(at(layGround(under, [{ pixels: over, amount: 0.5 }], SIZE), 3, 3)).toEqual([150, 75, 50])
		expect(at(layGround(under, [{ pixels: over, blend: 'multiply' }], SIZE), 3, 3)).toEqual([78, 20, 0])
		expect(at(layGround(under, [{ pixels: over, blend: 'add' }], SIZE), 3, 3)).toEqual([255, 150, 100])
		expect(at(layGround(under, [{ pixels: over, blend: 'lighten' }], SIZE), 3, 3)).toEqual([200, 100, 100])
		expect(at(layGround(under, [{ pixels: over, blend: 'darken' }], SIZE), 3, 3)).toEqual([100, 50, 0])
		expect(at(layGround(under, [{ pixels: over, amount: 0 }], SIZE), 3, 3)).toEqual([100, 100, 100])
		// the ground under it is left as it was
		expect(at(under, 3, 3)).toEqual([100, 100, 100])
	})

	it('in order: a later one over the earlier', () => {
		const laid = layGround(plain(0, 0, 0), [{ pixels: plain(255, 0, 0) }, { pixels: plain(0, 0, 255), amount: 0.5 }], SIZE)
		expect(at(laid, 1, 1)).toEqual([128, 0, 128])
	})

	it('in patches covers about as much of the ground as it says, and repeats as the ground does', () => {
		for (const balance of [0.25, 0.6]) {
			const mask = patchMask({ balance, seed: 4, softness: 0 }, 64)
			const covered = mask.reduce((sum, value) => sum + value, 0) / mask.length
			expect(Math.abs(covered - balance)).toBeLessThan(0.08)
		}
		const laid = layGround(plain(0, 0, 0), [{ pixels: plain(255, 255, 255), mask: { kind: 'patches', balance: 0.5, seed: 2 } }], SIZE)
		const lit = [...Array(SIZE * SIZE).keys()].filter((i) => laid[i * 4] > 128).length / (SIZE * SIZE)
		expect(lit).toBeGreaterThan(0.25)
		expect(lit).toBeLessThan(0.75)
	})

	it('by lightness is laid only where what is under it is between the two', () => {
		// a ground dark on its left half, light on its right
		const under = plain(30, 30, 30)
		for (let y = 0; y < SIZE; y++) for (let x = SIZE / 2; x < SIZE; x++) under.set([220, 220, 220], (y * SIZE + x) * 4)
		const laid = layGround(under, [{ pixels: plain(0, 200, 0), mask: { kind: 'shade', from: 0, to: 0.4 } }], SIZE)
		expect(at(laid, 2, 5)).toEqual([0, 200, 0])
		expect(at(laid, SIZE - 2, 5)).toEqual([220, 220, 220])
	})

	it('finer repeats its picture as many times across, and the ground still repeats without a seam', () => {
		const stripes = new Uint8Array(SIZE * SIZE * 4)
		for (let y = 0; y < SIZE; y++)
			for (let x = 0; x < SIZE; x++) stripes.set(x < SIZE / 2 ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * SIZE + x) * 4)
		const laid = layGround(plain(9, 9, 9), [{ pixels: stripes, repeat: 2 }], SIZE)
		// twice across: white, black, white, black by quarters
		expect([0, SIZE / 4, SIZE / 2, (SIZE * 3) / 4].map((x) => at(laid, x, 0)[0])).toEqual([255, 0, 255, 0])
		const ground = layGround(
			groundTexture('rock', [0.5, 0.5, 0.5], 3, 64),
			[{ pixels: groundTexture('moss', [0.3, 0.45, 0.2], 5, 64), mask: { kind: 'patches', balance: 0.4, seed: 7 }, repeat: 2 }],
			64
		)
		const step = (a: number, b: number) => {
			let total = 0
			for (let y = 0; y < 64; y++) for (let c = 0; c < 3; c++) total += Math.abs(ground[(y * 64 + a) * 4 + c] - ground[(y * 64 + b) * 4 + c])
			return total / (64 * 3)
		}
		expect(step(63, 0)).toBeLessThanOrEqual(Math.max(...[10, 31, 50].map((k) => step(k, k + 1))) * 1.5 + 2)
	})
})

describe('a ground’s layers', () => {
	const registry = createRegistry({ id: 'g', name: 'G', units: [], tiles: [defineTile({ id: 'rock', name: 'Rock' })] })
	const stripes = definePattern({ name: 'Stripes', shade: () => (_u, v) => 0.8 + (Math.floor(v * 4) % 2) * 0.3 })

	it('are found as the ground makes them: a pattern of the game’s own by id, a picture by its address, one with nowhere to be found left out', () => {
		const looks: Record<string, TileLook> = {
			rock: {
				color: [0.5, 0.5, 0.5],
				pattern: 'rock',
				layers: [
					{ pattern: { kind: 'stripes', color: [0.2, 0.3, 0.1], params: { width: 2 } }, blend: 'multiply' },
					{ pattern: { kind: 'moss', color: [0.2, 0.4, 0.1], seed: 9 }, mask: { kind: 'patches', balance: 0.3 } },
					{ texture: 'ground/mud.png', amount: 0.5 }
				]
			}
		}
		const assets = { textureUrl: (path: string) => `/textures/${path}` } as never
		const [rock] = groundLooks(registry, { looks, patterns: { stripes }, assets }).textures
		expect(rock.layers).toEqual([
			{ pattern: stripes, color: [0.2, 0.3, 0.1], seed: 1, recipe: { params: { width: 2 } }, blend: 'multiply' },
			{ pattern: 'moss', color: [0.2, 0.4, 0.1], seed: 9, mask: { kind: 'patches', balance: 0.3 } },
			{ file: '/textures/ground/mud.png', amount: 0.5 }
		])
		const [without] = groundLooks(registry, { looks }).textures
		expect(without.layers).toHaveLength(2)
	})

	it('of a map’s own ground are its look’s, and the ground is made with them', async () => {
		const environment = {
			tiles: [
				{
					id: 'map-1',
					name: 'Mossy',
					color: [0.5, 0.5, 0.5] as [number, number, number],
					pattern: { kind: 'rock' },
					layers: [{ pattern: { kind: 'moss', color: [0.2, 0.4, 0.1] as [number, number, number] } }]
				}
			]
		}
		expect(layMapTiles({}, environment)['map-1'].layers).toEqual(environment.tiles[0].layers)
		const base = groundTexture('rock', [0.5, 0.5, 0.5], 1, 64)
		const laid = await layeredPixels(base, [{ pattern: 'moss', color: [0.2, 0.4, 0.1], seed: 1 }], new GroundWorks(), 64)
		expect(laid).toEqual(groundTexture('moss', [0.2, 0.4, 0.1], 1, 64))
	})

	it('are kept by the map’s file', () => {
		const map = createMap({ width: 8, depth: 8 })
		map.environment = {
			tiles: [
				{
					id: 'map-1',
					name: 'Mossy',
					color: [0.5, 0.5, 0.5],
					pattern: { kind: 'rock' },
					layers: [{ pattern: { kind: 'moss', color: [0.2, 0.4, 0.1], seed: 3 }, mask: { kind: 'shade', from: 0, to: 0.4 }, repeat: 2 }]
				}
			]
		}
		const back = parseMap(JSON.parse(JSON.stringify(serializeMap(map))))
		expect(back.environment?.tiles?.[0].layers).toEqual(map.environment.tiles![0].layers)
	})
})
