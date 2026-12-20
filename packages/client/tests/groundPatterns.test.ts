/**
 * Patterns a ground's texture is made of in code (world plan T1): the client's seven as definitions with parameters,
 * a game's own among them, and a texture made the same of the same recipe
 */
import { createMap, createRegistry, defineTile } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	definePattern,
	groundTexture,
	keptParams,
	opaque,
	type PatternDef,
	patternDefs,
	patternNamed,
	patternNoise,
	patternParams,
	PATTERNS
} from '#client/client/groundTextures'
import { groundLooks } from '#client/client/groundLooks'
import { type TileLook, layMapTiles } from '#client/client/groundColors'

type Rgb = [number, number, number]
const COLOR: Rgb = [0.4, 0.5, 0.3]

/** A number of a texture's pixels, to tell one from another */
const sum = (pixels: Uint8Array) => {
	let s = 0
	for (let i = 0; i < pixels.length; i += 7) s = (s * 31 + pixels[i]) % 1000000007
	return s
}

/**
 * What each of the client's patterns made before it had parameters (commit 5e56305): at its defaults it is to make the
 * same pixels, so that every map and look drawn with it looks as it did. Seed 7, 64 across, `COLOR`; the second with a
 * recipe (a second colour, strength 1.3, specks 0.4, fineness 1.5)
 */
const BEFORE: Record<string, [number, number]> = {
	grass: [226088937, 857769869],
	dirt: [631857924, 307449926],
	gravel: [576978678, 785039647],
	sand: [21135579, 112298373],
	rock: [609412087, 20360539],
	snow: [561581496, 31712076],
	plain: [708713420, 482585246]
}

/** A pattern of a game's own: stripes, as wide as its parameter says, of a noise */
const stripes: PatternDef = definePattern({
	name: 'Stripes',
	description: 'Stripes across the ground',
	params: { width: { name: 'Width', min: 1, max: 16, step: 1, default: 4 } },
	shade: ({ width }, noise) => {
		const grain = noise.layered([32])
		return (u, v) => 0.8 + (Math.floor(v * width) % 2) * 0.3 + (grain(u, v) - 0.5) * 0.2
	}
})

describe('the client’s patterns', () => {
	it('make the same pixels as they did before they had parameters, at their defaults', () => {
		for (const [name, [plain, withRecipe]] of Object.entries(BEFORE)) {
			// their colours: the alpha is their height since (LK8), 255 before
			expect(sum(opaque(groundTexture(name, COLOR, 7, 64))), name).toBe(plain)
			expect(sum(opaque(groundTexture(name, COLOR, 7, 64, { second: [0.2, 0.2, 0.2], strength: 1.3, speckles: 0.4, fineness: 1.5 }))), name).toBe(
				withRecipe
			)
		}
	})

	it('each have parameters, every one within its bounds at its default', () => {
		for (const [name, def] of Object.entries(PATTERNS)) {
			expect(Object.keys(def.params ?? {}).length, name).toBeGreaterThan(0)
			for (const [id, param] of Object.entries(def.params!)) {
				expect(param.default, `${name}.${id}`).toBeGreaterThanOrEqual(param.min)
				expect(param.default, `${name}.${id}`).toBeLessThanOrEqual(param.max)
			}
		}
	})

	it('change with their parameters, and are the same of the same ones', () => {
		const plain = groundTexture('gravel', COLOR, 7, 64)
		const changed = groundTexture('gravel', COLOR, 7, 64, { params: { seams: 1.4 } })
		expect(sum(changed)).not.toBe(sum(plain))
		expect(sum(groundTexture('gravel', COLOR, 7, 64, { params: { seams: 1.4 } }))).toBe(sum(changed))
		// a parameter at its default changes nothing
		expect(sum(groundTexture('gravel', COLOR, 7, 64, { params: { seams: 0.7 } }))).toBe(sum(plain))
	})

	it('stay the tile’s colour on average, whatever the parameters', () => {
		const pixels = groundTexture('rock', COLOR, 3, 64, { params: { slabs: 1, cracks: 0.15 } })
		const mean = [0, 1, 2].map((c) => {
			let total = 0
			for (let i = c; i < pixels.length; i += 4) total += pixels[i]
			return total / (pixels.length / 4) / 255
		})
		// clamping at 0 and 255 moves it a little
		for (let c = 0; c < 3; c++) expect(Math.abs(mean[c] - COLOR[c])).toBeLessThan(0.03)
	})

	it('keep only the parameters that are not at their default', () => {
		expect(keptParams(PATTERNS.gravel, { seams: 0.7, stone: 40 })).toBeUndefined()
		expect(keptParams(PATTERNS.gravel, { seams: 1.2, stone: 40, other: 3 })).toEqual({ seams: 1.2 })
		expect(keptParams(PATTERNS.gravel)).toBeUndefined()
	})

	it('are made of a name there is not as plain noise', () => {
		expect(sum(groundTexture('marble', COLOR, 7, 64))).toBe(sum(groundTexture('plain', COLOR, 7, 64)))
		expect(patternNamed('marble')).toBe(PATTERNS.plain)
	})
})

describe('the client’s patterns, every one of them', () => {
	/** How far apart two columns (or rows) are, on average over the picture's channels */
	const apart = (pixels: Uint8Array, size: number, a: number, b: number, rows: boolean) => {
		let total = 0
		for (let i = 0; i < size; i++)
			for (let c = 0; c < 3; c++) {
				const at = (k: number) => pixels[((rows ? k : i) * size + (rows ? i : k)) * 4 + c]
				total += Math.abs(at(a) - at(b))
			}
		return total / (size * 3)
	}

	it('repeat without a seam: the picture’s last column runs into its first as one column does into the next', () => {
		const size = 64
		for (const name of Object.keys(PATTERNS)) {
			const pixels = groundTexture(name, COLOR, 7, size)
			for (const rows of [false, true]) {
				// the step across the wrap, against the steps inside the picture
				const wrap = apart(pixels, size, size - 1, 0, rows)
				const inside = [8, 20, 31, 44, 56].map((k) => apart(pixels, size, k, k + 1, rows))
				const most = Math.max(...inside)
				expect(
					wrap,
					`${name} ${rows ? 'rows' : 'columns'}: ${wrap.toFixed(1)} across the wrap, at most ${most.toFixed(1)} inside`
				).toBeLessThanOrEqual(most * 1.5 + 2)
			}
		}
	})

	it('are fifteen, each with a name, a description and parameters at their defaults within their bounds', () => {
		expect(Object.keys(PATTERNS)).toEqual([
			'grass',
			'dirt',
			'gravel',
			'sand',
			'rock',
			'snow',
			'plain',
			'cobbles',
			'cracked',
			'mud',
			'moss',
			'ice',
			'lava',
			'planks',
			'flagstones'
		])
		for (const [name, def] of Object.entries(PATTERNS)) {
			expect(def.name, name).toBeTruthy()
			expect(def.description, name).toBeTruthy()
			for (const [id, param] of Object.entries(def.params ?? {}))
				expect(param.default >= param.min && param.default <= param.max, `${name}.${id}`).toBe(true)
		}
	})

	it('make each new one apart from the others', () => {
		const sums = Object.keys(PATTERNS).map((name) => sum(groundTexture(name, COLOR, 7, 64)))
		expect(new Set(sums).size).toBe(sums.length)
	})
})

describe('the noise a pattern is written with', () => {
	it('has cells that repeat across the picture, each the same number over the whole cell', () => {
		const cells = patternNoise(3).worley(5)
		const at = (u: number, v: number) => ({ ...cells(u, v) })
		expect(at(0, 0.37)).toEqual(at(1, 0.37))
		expect(at(0.42, 0)).toEqual(at(0.42, 1))
		// near a cell's point, far from its seams; the same cell a little way off
		const middle = at(0.5, 0.5)
		const close = at(0.5 + 0.001, 0.5)
		expect(close.cell).toBe(middle.cell)
		expect(middle.near).toBeGreaterThanOrEqual(0)
		expect(middle.edge).toBeGreaterThanOrEqual(0)
	})

	it('has ridges between 0 and 1 that repeat, and a number of its own for each index', () => {
		const ridged = patternNoise(3).ridged([4, 8])
		for (const [u, v] of [
			[0.1, 0.2],
			[0.7, 0.9]
		]) {
			expect(ridged(u, v)).toBeGreaterThanOrEqual(0)
			expect(ridged(u, v)).toBeLessThanOrEqual(1)
		}
		expect(ridged(0, 0.3)).toBeCloseTo(ridged(1, 0.3), 6)
		const noise = patternNoise(3)
		expect(noise.random(4)).toBe(patternNoise(3).random(4))
		expect(noise.random(4)).not.toBe(noise.random(5))
		expect(noise.random(4)).not.toBe(patternNoise(4).random(4))
		expect(noise.random(4, 1)).not.toBe(noise.random(4))
	})
})

describe('a pattern of a game’s own', () => {
	it('is made of its shade with its parameters, from the recipe’s seed, as fine as the recipe says', () => {
		const wide = groundTexture(stripes, COLOR, 7, 64, { params: { width: 8 } })
		const narrow = groundTexture(stripes, COLOR, 7, 64)
		expect(sum(wide)).not.toBe(sum(narrow))
		expect(sum(groundTexture(stripes, COLOR, 7, 64))).toBe(sum(narrow))
		expect(sum(groundTexture(stripes, COLOR, 7, 64, { seed: 8 }))).not.toBe(sum(narrow))
		expect(sum(groundTexture(stripes, COLOR, 7, 64, { fineness: 2 }))).not.toBe(sum(narrow))
	})

	it('is found by id among the game’s, before the client’s of the same name', () => {
		const own = { stripes, grass: definePattern({ name: 'My grass', shade: () => () => 1 }) }
		expect(patternNamed('stripes', own)).toBe(stripes)
		expect(patternNamed('grass', own)).toBe(own.grass)
		expect(patternNamed('grass')).toBe(PATTERNS.grass)
		expect(patternDefs(own).map(({ id }) => id)).toEqual(['stripes', 'grass', ...Object.keys(PATTERNS).filter((id) => id !== 'grass')])
		expect(sum(groundTexture('stripes', COLOR, 7, 64, {}, own))).toBe(sum(groundTexture(stripes, COLOR, 7, 64)))
	})

	it('may be pixels alone, given the colour, the seed and its parameters', () => {
		const given: unknown[] = []
		const flat = definePattern({
			name: 'Flat',
			params: { level: { name: 'Level', min: 0, max: 1, default: 0.5 } },
			pixels: (size, color, seed, params) => {
				given.push([size, color, seed, params])
				return new Uint8Array(size * size * 4).fill(Math.round(params.level * 255))
			}
		})
		const pixels = groundTexture(flat, COLOR, 11, 8, { params: { level: 1 } })
		expect(pixels[0]).toBe(255)
		expect(given).toEqual([[8, COLOR, 11, { level: 1 }]])
		expect(patternParams(flat)).toEqual({ level: 0.5 })
	})

	it('gives its shade a noise that repeats across the picture, and finer as asked', () => {
		const noise = patternNoise(5)
		const tiling = noise.tiling(4)
		expect(tiling(0, 0)).toBeCloseTo(tiling(1, 0), 6)
		expect(tiling(0.3, 0)).toBeCloseTo(tiling(0.3, 1), 6)
		expect(patternNoise(5).layered([4, 8])(0.2, 0.7)).toBe(patternNoise(5).layered([4, 8])(0.2, 0.7))
		expect(patternNoise(5, 2).layered([4, 8])(0.2, 0.7)).not.toBe(noise.layered([4, 8])(0.2, 0.7))
	})

	it('is what a look or a map’s ground names, through the game’s looks', () => {
		const registry = createRegistry({
			id: 'g',
			name: 'G',
			units: [],
			tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'lane', name: 'Lane' })]
		})
		const looks: Record<string, TileLook> = {
			grass: { color: COLOR, pattern: 'grass' },
			lane: { color: COLOR, pattern: 'stripes', recipe: { params: { width: 2 } } }
		}
		const map = createMap({ width: 4, depth: 4, tileset: ['grass', 'lane'] })
		map.environment = { tiles: [{ id: 'map-mud', name: 'Mud', color: COLOR, pattern: { kind: 'stripes', seed: 3, params: { width: 6 } } }] }
		const withOwn = layMapTiles(looks, map.environment)
		expect(withOwn['map-mud']).toMatchObject({ pattern: 'stripes', recipe: { seed: 3, params: { width: 6 } } })
		const { textures } = groundLooks(registry, { looks: withOwn, tileset: ['grass', 'lane', 'map-mud'], patterns: { stripes } })
		expect(textures[0]).toMatchObject({ pattern: 'grass' })
		expect(textures[1]).toMatchObject({ pattern: stripes, recipe: { params: { width: 2 } } })
		expect(textures[2]).toMatchObject({ pattern: stripes, seed: expect.any(Number), recipe: { seed: 3, params: { width: 6 } } })
		// without the game's patterns, a name of the game's is nothing the client knows: plain noise, and no error
		const { textures: without } = groundLooks(registry, { looks: withOwn, tileset: ['lane'] })
		expect(without[0]).toMatchObject({ pattern: 'stripes' })
		expect(() => groundTexture((without[0] as { pattern: string }).pattern, COLOR, 1, 8)).not.toThrow()
	})
})
