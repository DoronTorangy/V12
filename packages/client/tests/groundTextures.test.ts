/**
 * The ground drawn with textures: what is made in code repeats without a seam and is its tile's colour on average,
 * the smaller sizes the ground far away is drawn with are made of the larger, and each tile gets its texture
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, defineTile, type Rules, presetTiles } from '@v12-engine/engine'
import { mipLevels } from '#client/client/groundMaterial'
import { adjustColor, adjustPixels, type GroundPattern, groundTexture, mixPixels, seamlessPixels, TEXTURE_SIZE } from '#client/client/groundTextures'
import { GROUND_REPEAT, groundLooks, repeatTexel, TILE_LOOKS, withMapCliff } from '#client/client/groundLooks'
import { tileColors, layMapTiles } from '#client/client/groundColors'
import { Assets } from '#client/client/assets'
import { fixtureGame } from '@v12-engine/engine/testing'

/** The fixture game with the engine's tiles of an RTS (grass, dirt, road, sand...), as melee has them */
const tiled = (): Rules => ({ ...fixtureGame(), tiles: [...presetTiles] })

const PATTERNS: GroundPattern[] = ['grass', 'dirt', 'gravel', 'sand', 'rock', 'snow', 'plain']
const SIZE = 64

describe('textures of the ground made in code', () => {
	it("are their tile's colour on average, whatever the pattern", () => {
		const color = [0.4, 0.5, 0.2] as const
		for (const pattern of PATTERNS) {
			const pixels = groundTexture(pattern, color, 3, SIZE)
			const mean = [0, 1, 2].map((c) => {
				let sum = 0
				for (let i = c; i < pixels.length; i += 4) sum += pixels[i]
				return sum / (SIZE * SIZE) / 255
			})
			mean.forEach((value, c) => expect(value, pattern).toBeCloseTo(color[c], 1))
		}
	})

	it('repeat without a seam: the last column runs on into the first as any two columns do', () => {
		for (const pattern of PATTERNS) {
			const pixels = groundTexture(pattern, [0.5, 0.5, 0.5], 9, SIZE)
			const at = (x: number, y: number) => pixels[(y * SIZE + x) * 4]
			let seam = 0
			let inside = 0
			for (let y = 0; y < SIZE; y++) {
				seam += Math.abs(at(SIZE - 1, y) - at(0, y))
				inside += Math.abs(at(SIZE / 2, y) - at(SIZE / 2 + 1, y))
			}
			// across the seam it changes no more than across any other line of pixels, give or take
			expect(seam, pattern).toBeLessThan(inside * 2.5 + SIZE * 2)
		}
	})

	it('differ from tile to tile of one pattern, by their seed', () => {
		const a = groundTexture('grass', [0.3, 0.5, 0.2], 1, SIZE)
		const b = groundTexture('grass', [0.3, 0.5, 0.2], 2, SIZE)
		expect(a).not.toEqual(b)
		expect(groundTexture('grass', [0.3, 0.5, 0.2], 1, SIZE)).toEqual(a)
	})
})

describe('the smaller sizes of the textures', () => {
	it('go down to a pixel, each the average of the one before, for every layer', () => {
		const count = 2
		const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4 * count)
		// the first layer black and white in stripes, the second all one grey
		for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) {
			const value = (i % TEXTURE_SIZE) % 2 ? 255 : 0
			pixels.set([value, value, value, 255], i * 4)
			pixels.set([100, 100, 100, 255], (TEXTURE_SIZE * TEXTURE_SIZE + i) * 4)
		}
		const levels = mipLevels(pixels, count)
		expect(levels.map((level) => level.length / 4 / count)).toEqual([256, 128, 64, 32, 16, 8, 4, 2, 1].map((side) => side * side))
		const last = levels[levels.length - 1]
		// the stripes are grey far away, not black
		expect([...last.subarray(0, 4)]).toEqual([128, 128, 128, 255])
		expect([...last.subarray(4, 8)]).toEqual([100, 100, 100, 255])
	})
})

describe('the looks of the ground', () => {
	it('give each tile its texture: a file the game names, or one made in code of its pattern and colour', () => {
		const registry = createRegistry({
			...tiled(),
			tiles: [...presetTiles, defineTile({ id: 'lava', name: 'Lava' }), defineTile({ id: 'moss', name: 'Moss' })]
		})
		const assets = new Assets('games/x', '/', async () => ({ ok: false, json: async () => ({}) }))
		const looks = groundLooks(registry, {
			// the client's preset taken, and looks of its own
			looks: { ...TILE_LOOKS, lava: { color: [1, 0.3, 0], texture: 'lava.png' }, moss: { color: [0.2, 0.4, 0.2], pattern: 'grass' } },
			assets,
			ground: { texture: 'meadow.png' }
		})
		// the unpainted ground: the game's file, or grass in grey when it says nothing
		expect(looks.ground).toMatchObject({ file: '/textures/meadow.png' })
		expect(groundLooks(registry).ground).toBeUndefined()
		expect(groundLooks(registry, { ground: { pattern: 'dirt' } }).ground).toEqual({ pattern: 'dirt', color: [0.5, 0.5, 0.5], seed: 29 })
		expect(looks.colors).toHaveLength(registry.tiles.length + 1)
		expect(looks.textures[registry.tile('road') - 1]).toMatchObject({ pattern: 'gravel', color: TILE_LOOKS.road.color })
		expect(looks.textures[registry.tile('lava') - 1]).toEqual({ file: '/textures/lava.png', color: [1, 0.3, 0] })
		expect(looks.textures[registry.tile('moss') - 1]).toMatchObject({ pattern: 'grass', color: [0.2, 0.4, 0.2] })
		// a tile the game does not have, on a map that does: plain, in the colour that says so
		expect(groundLooks(registry, { tileset: ['grass', 'marble'] }).textures[1]).toMatchObject({ pattern: 'plain' })
	})

	it("draws a border of two tiles with its own texture, the map's over the game's, and leaves out what the map has none of", () => {
		const registry = createRegistry(tiled())
		const assets = new Assets('games/x', '/', async () => ({ ok: false, json: async () => ({}) }))
		const index = (id: string) => registry.tile(id)
		const looks = groundLooks(registry, {
			assets,
			transitions: [
				{ between: ['sand', 'grass'], pattern: 'gravel' },
				{ between: ['grass', 'sand'], texture: 'shore.png', width: 0.3 },
				{ between: ['', 'grass'] },
				{ between: ['grass', 'lava'], pattern: 'rock' },
				{ between: ['road', 'road'] },
				{ between: ['sand', '~water'], pattern: 'sand' }
			]
		})
		expect(looks.transitions).toHaveLength(3)
		// water is the one past the last tile, whatever is painted under it
		expect(looks.transitions![2].between).toEqual([index('sand'), registry.tileIds.length + 1])
		const [shore, bare] = looks.transitions!
		// either way round, the later over the earlier
		expect(shore.between).toEqual([index('grass'), index('sand')].sort((a, b) => a - b))
		expect(shore.texture).toMatchObject({ file: '/textures/shore.png' })
		expect(shore.width).toBe(0.3)
		// the unpainted ground is 0, dirt in between the two tiles' colours when nothing is said
		expect(bare.between).toEqual([0, index('grass')])
		expect(bare.texture).toMatchObject({ pattern: 'dirt' })
		expect(bare.width).toBe(0.6)
		expect(groundLooks(registry).transitions).toBeUndefined()
	})
})

describe('how a ground’s picture lies on the ground (features-plan T1)', () => {
	it('is as large and as turned as its tile says, a map’s own grounds too, and as every picture where nothing is said', () => {
		const registry = createRegistry(tiled())
		expect(groundLooks(registry).repeats).toBeUndefined()
		const looks = groundLooks(registry, { looks: { sand: { color: [1, 1, 0], scale: 8, turn: 45 } } })
		expect(looks.repeats![registry.tile('sand') - 1]).toEqual({ scale: 8, turn: 45 })
		expect(looks.repeats![registry.tile('road') - 1]).toEqual({ scale: GROUND_REPEAT, turn: 0 })
		// a map's own: as it says
		const environment = { tiles: [{ id: 'map-slate', name: 'Slate', color: [0.3, 0.3, 0.3] as [number, number, number], scale: 2, turn: 90 }] }
		expect(layMapTiles({}, environment)['map-slate']).toMatchObject({ scale: 2, turn: 90 })
	})

	it('is handed to the shader in a texel a layer: eighths of a cell, a whole turn in 256 steps', () => {
		// blue: how deep its edge blends by height, the client's where nothing says
		expect(repeatTexel(undefined)).toEqual([GROUND_REPEAT * 8, 0, 51, 0])
		expect(repeatTexel({ scale: 0.5, turn: 90 })).toEqual([4, 64, 51, 0])
		expect(repeatTexel({ scale: 100, turn: -90, depth: 1 })).toEqual([255, 192, 255, 0])
		expect(repeatTexel({ scale: 0, turn: 360, depth: -2 })).toEqual([1, 0, 0, 0])
	})
})

describe('a ground’s picture adjusted (features-plan T2)', () => {
	const near = (a: readonly number[], b: readonly number[]) => a.every((channel, i) => Math.abs(channel - b[i]) < 0.002)

	it('is tinted, of another brightness, contrast and saturation, as a page’s CSS filters do it', () => {
		const color = [0.6, 0.4, 0.2] as const
		expect(adjustColor(color, undefined)).toEqual([0.6, 0.4, 0.2])
		expect(adjustColor(color, {})).toEqual([0.6, 0.4, 0.2])
		expect(near(adjustColor(color, { tint: [1, 0.5, 0] }), [0.6, 0.2, 0])).toBe(true)
		expect(near(adjustColor(color, { brightness: 0.5 }), [0.9, 0.6, 0.3])).toBe(true)
		expect(adjustColor(color, { brightness: -1 })).toEqual([0, 0, 0])
		// no contrast: all of it the middle grey; no saturation: its own grey
		expect(near(adjustColor(color, { contrast: -1 }), [0.5, 0.5, 0.5])).toBe(true)
		const grey = adjustColor(color, { saturation: -1 })
		expect(grey[0]).toBeCloseTo(grey[1], 6)
		expect(grey[1]).toBeCloseTo(grey[2], 6)
		// never out of what a colour can be
		for (const channel of adjustColor([1, 1, 1], { brightness: 1, contrast: 1, saturation: 1 })) expect(channel).toBeLessThanOrEqual(1)
	})

	it('changes the pixels as drawn, and its colour with them: what the minimap and the swatches show', () => {
		const pixels = new Uint8Array([200, 100, 50, 255, 0, 0, 0, 128])
		adjustPixels(pixels, { brightness: -0.5 })
		expect([...pixels]).toEqual([100, 50, 25, 255, 0, 0, 0, 128])
		const registry = createRegistry(tiled())
		const environment = { tiles: [{ id: 'map-red', name: 'Red', color: [0.8, 0.2, 0.2] as [number, number, number], adjust: { saturation: -1 } }] }
		const [, ...colors] = tileColors(registry, layMapTiles({}, environment), ['map-red'])
		expect(colors[0][0]).toBeCloseTo(colors[0][1], 6)
	})

	it('changes every pixel as its colour is changed, to the byte', () => {
		const pixels = Uint8Array.from({ length: 4 * 500 }, (_, i) => (i * 37 + (i >> 2) * 11) % 256)
		const adjust = { tint: [1, 0.9, 0.8] as const, saturation: -0.35, brightness: -0.12, contrast: 0.2 }
		const expected = [...pixels].map((value, i) => {
			if (i % 4 === 3) return value
			const at = i - (i % 4)
			return Math.round(adjustColor([pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255], adjust)[i % 4] * 255)
		})
		expect([...adjustPixels(pixels, adjust)]).toEqual(expected)
	})
})

describe('a ground’s picture made to repeat without a seam (features-plan T3)', () => {
	/** A picture dark on the left and light on the right: repeated, a hard edge where one meets the next */
	const size = 64
	const gradient = () => {
		const pixels = new Uint8Array(size * size * 4)
		for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) pixels.set([Math.round((x / (size - 1)) * 255), 0, 0, 255], (y * size + x) * 4)
		return pixels
	}
	/** How far apart the two sides of the picture are, where one copy meets the next: red, on average over a row */
	const seam = (pixels: Uint8Array) => {
		let sum = 0
		for (let y = 0; y < size; y++) sum += Math.abs(pixels[(y * size + size - 1) * 4] - pixels[y * size * 4])
		return sum / size
	}
	/** And the most two pixels side by side differ anywhere inside it */
	const step = (pixels: Uint8Array) => {
		let most = 0
		for (let x = 1; x < size; x++) most = Math.max(most, Math.abs(pixels[(20 * size + x) * 4] - pixels[(20 * size + x - 1) * 4]))
		return most
	}

	it('is as it was, asked for nothing', () => {
		const pixels = gradient()
		expect(seamlessPixels(pixels, size, undefined)).toBe(pixels)
		expect(seam(pixels)).toBe(255)
	})

	it('blends its edges into itself shifted by half: no seam where it repeats, none made inside', () => {
		const blended = seamlessPixels(gradient(), size, 'blend')
		expect(seam(blended)).toBeLessThan(12)
		expect(step(blended)).toBeLessThan(40)
	})

	it('mirrors it into four, half as large: the same either way across, so it always meets', () => {
		const mirrored = seamlessPixels(gradient(), size, 'mirror')
		for (let x = 0; x < size; x++) expect(mirrored[(10 * size + x) * 4]).toBe(mirrored[(10 * size + size - 1 - x) * 4])
		expect(seam(mirrored)).toBeLessThan(10)
	})
})

describe('a ground made in code, of a recipe (features-plan T4)', () => {
	const size = 32
	const average = (pixels: Uint8Array) => {
		const sum = [0, 0, 0]
		for (let i = 0; i < pixels.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += pixels[i + c]
		return sum.map((channel) => channel / (pixels.length / 4) / 255)
	}
	const spread = (pixels: Uint8Array) => {
		let least = 255
		let most = 0
		for (let i = 0; i < pixels.length; i += 4) {
			least = Math.min(least, pixels[i + 1])
			most = Math.max(most, pixels[i + 1])
		}
		return most - least
	}

	it('is the pattern as it was with nothing more said', () => {
		expect(groundTexture('dirt', [0.5, 0.4, 0.3], 9, size, {})).toEqual(groundTexture('dirt', [0.5, 0.4, 0.3], 9, size))
	})

	it('has its light and dark as far apart as its strength, another seed of its own, and a finer noise', () => {
		const color = [0.4, 0.6, 0.3] as const
		expect(spread(groundTexture('grass', color, 3, size, { strength: 0 }))).toBeLessThanOrEqual(1)
		expect(spread(groundTexture('grass', color, 3, size, { strength: 2 }))).toBeGreaterThan(spread(groundTexture('grass', color, 3, size)))
		expect(groundTexture('grass', color, 3, size, { seed: 77 })).not.toEqual(groundTexture('grass', color, 3, size))
		expect(groundTexture('grass', color, 3, size, { fineness: 2 })).not.toEqual(groundTexture('grass', color, 3, size))
	})

	it('mixes in a second colour in patches, and specks lighter than it', () => {
		const plain = average(groundTexture('plain', [0.2, 0.2, 0.8], 5, size))
		const mixed = average(groundTexture('plain', [0.2, 0.2, 0.8], 5, size, { second: [0.8, 0.2, 0.2] }))
		expect(mixed[0]).toBeGreaterThan(plain[0] + 0.05)
		const specked = average(groundTexture('plain', [0.3, 0.3, 0.3], 5, size, { speckles: 1 }))
		expect(specked[1]).toBeGreaterThan(average(groundTexture('plain', [0.3, 0.3, 0.3], 5, size))[1])
	})
})

describe('a ground mixed of two others (features-plan T5)', () => {
	const size = 32
	const filled = (rgb: number[]) => {
		const pixels = new Uint8Array(size * size * 4)
		for (let i = 0; i < pixels.length; i += 4) pixels.set([...rgb, 255], i)
		return pixels
	}
	const share = (pixels: Uint8Array) => {
		let of = 0
		for (let i = 0; i < pixels.length; i += 4) of += pixels[i] / 255
		return of / (pixels.length / 4)
	}
	const black = filled([0, 0, 0])
	const white = filled([255, 255, 255])

	it('is as much of the second as its balance says: none, about half, all of it', () => {
		expect(share(mixPixels(black, white, { balance: 0 }, size))).toBeLessThan(0.05)
		expect(share(mixPixels(black, white, { balance: 0.5 }, size))).toBeGreaterThan(0.25)
		expect(share(mixPixels(black, white, { balance: 0.5 }, size))).toBeLessThan(0.75)
		expect(share(mixPixels(black, white, { balance: 1 }, size))).toBeGreaterThan(0.95)
	})

	it('repeats without a seam, and is other patches of another seed', () => {
		const mixed = mixPixels(black, white, { softness: 1, patches: 2 }, size)
		let seam = 0
		for (let y = 0; y < size; y++) seam = Math.max(seam, Math.abs(mixed[(y * size + size - 1) * 4] - mixed[y * size * 4]))
		expect(seam).toBeLessThan(80)
		expect(mixPixels(black, white, { seed: 2 }, size)).not.toEqual(mixPixels(black, white, { seed: 3 }, size))
	})

	it('is found by the ids of the two, in the order the ground is painted with', () => {
		const registry = createRegistry(tiled())
		const looks = groundLooks(registry, {
			looks: { mud: { color: [0.4, 0.3, 0.2], mix: { first: 'dirt', second: 'grass', balance: 0.3 } } },
			tileset: [...registry.tileIds, 'mud']
		})
		expect(looks.textures.at(-1)).toMatchObject({ mix: { first: registry.tile('dirt'), second: registry.tile('grass'), balance: 0.3 } })
	})
})

describe('borders and cliffs, as large, seamless and adjusted as a ground (features-plan T7)', () => {
	it('lay a border’s picture as it says, adjusted and seamless', () => {
		const registry = createRegistry(tiled())
		const assets = new Assets('games/x', '/', async () => ({ ok: false, json: async () => ({}) }))
		const looks = groundLooks(registry, {
			assets,
			transitions: [{ between: ['sand', 'grass'], texture: 'shore.png', scale: 2, turn: 30, seamless: 'mirror', adjust: { brightness: 0.2 } }]
		})
		expect(looks.transitions![0]).toMatchObject({ repeat: { scale: 2, turn: 30 }, texture: { seamless: 'mirror', adjust: { brightness: 0.2 } } })
		expect(groundLooks(registry, { transitions: [{ between: ['sand', 'grass'] }] }).transitions![0].repeat).toBeUndefined()
	})

	it('give the map’s cliffs over the game’s rock, the game’s where the map says nothing', () => {
		const game = { color: [0.4, 0.4, 0.4] as [number, number, number], texture: 'granite.png' }
		expect(withMapCliff(game, undefined)).toBe(game)
		expect(withMapCliff(game, { cliff: { pattern: 'snow', scale: 8 } })).toEqual({ color: [0.4, 0.4, 0.4], pattern: 'snow', scale: 8 })
		expect(withMapCliff(undefined, { cliff: { texture: 'basalt.png', adjust: { contrast: 0.5 } } })).toMatchObject({
			texture: 'basalt.png',
			adjust: { contrast: 0.5 }
		})
		const registry = createRegistry(tiled())
		expect(groundLooks(registry, { cliff: withMapCliff(undefined, { cliff: { scale: 8 } }) }).cliffRepeat).toEqual({ scale: 8, turn: 0 })
	})
})
