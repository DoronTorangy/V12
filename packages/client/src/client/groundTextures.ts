import type { Rgb } from '#client/client/render/kit'
/**
 * The engine's seeded numbers (mulberry32, `Rng` of `@v12-engine/engine`), the same numbers from the same seed: here so
 * that what makes textures needs nothing of the engine, and a worker that makes them loads nothing more
 */
class Rng {
	private state: number
	constructor(seed: number) {
		this.state = seed >>> 0
	}
	next(): number {
		this.state = (this.state + 0x6d2b79f5) >>> 0
		let t = this.state
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/**
 * Textures of the ground made in code: a texture for each of the client's tiles (grass, dirt, road...), and one for
 * any tile that has a colour and nothing else. They repeat without a seam, and on average they are the tile's own
 * colour, so that the minimap, which draws tiles by their colour, still agrees with the ground. A game with art of
 * its own gives files instead (`TileLook.texture`)
 */

/**
 * The client's own patterns, by name (`PATTERNS`): what a tile's texture made in code is a texture of, where a game names none of its own
 *
 * @beta
 */
export type GroundPattern =
	'grass' | 'dirt' | 'gravel' | 'sand' | 'rock' | 'snow' | 'plain' | 'cobbles' | 'cracked' | 'mud' | 'moss' | 'ice' | 'lava' | 'planks' | 'flagstones'

/**
 * A pattern of a game's own as pixels alone (`TileLook.pattern`, `PatternDef.pixels`): the pixels of its texture, RGBA,
 * `size` by `size`, in a colour, from a seed, its alpha its height (`PatternDef.height`). Cracked earth, hexagonal tiles,
 * a painted sea
 *
 * @beta
 */
export type PatternMaker = (size: number, color: Readonly<Rgb>, seed: number, params: Readonly<Record<string, number>>) => Uint8Array

/**
 * A parameter of a pattern (`PatternDef.params`): a slider of the Ground editor, and a number in code
 * (`GroundRecipe.params`, `MapTile.pattern.params`)
 *
 * @beta
 */
export interface PatternParamDef {
	/** What the slider is called */
	name: string
	/** What it does, for the slider's tooltip */
	description?: string
	/** The smallest value the slider allows */
	min: number
	/** The largest value the slider allows */
	max: number
	/** What the slider steps by: a hundredth of the way from min to max when left out */
	step?: number
	/** Its value where nothing is said: what the pattern is at */
	default: number
}

/**
 * Noise to write a pattern with (`PatternDef.shade`): it repeats across the picture, so the texture has no seam; it is
 * seeded from the pattern's seed, so two tiles of one pattern look apart (`salt` tells two noises of one pattern
 * apart); and it is as fine or coarse as the recipe says (`GroundRecipe.fineness`)
 *
 * @beta
 */
export interface PatternNoise {
	/** The seed the texture is made with */
	readonly seed: number
	/** A value noise that repeats every `period` cells of the picture: between 0 and 1, smooth */
	tiling(period: number, salt?: number): (u: number, v: number) => number
	/** Several noises, each finer and fainter than the one before: what looks like ground and not like a pattern. 0..1 */
	layered(periods: readonly number[], salt?: number): (u: number, v: number) => number
	/**
	 * Several noises as `layered`, each folded about its middle: sharp ridges where it was half way, the lines of cracks
	 * and veins. 0..1, 1 on a ridge
	 */
	ridged(periods: readonly number[], salt?: number): (u: number, v: number) => number
	/**
	 * Cells about points scattered over the picture, `period` of them across (Worley noise), repeating: stones, plates,
	 * scales. Gives, for a point, how far it is from its cell's middle (`near`, 0 there), how far from the border with the
	 * next cell (`edge`, 0 on it: the seams) and a number of its cell (`cell`, 0..1, the same over the whole cell). The
	 * same object each call: read it before the next
	 */
	worley(period: number, salt?: number): (u: number, v: number) => WorleyPoint
	/** A number of its own for each whole number (`index`): the same for the same seed, 0..1. A plank's shade, a stone's */
	random(index: number, salt?: number): number
}

/**
 * What a cellular noise says of a point (`PatternNoise.worley`)
 *
 * @beta
 */
export interface WorleyPoint {
	/** How far it is from the point its cell is about, in cells */
	near: number
	/** How much nearer it is to its own cell's point than to the next one's, in cells: 0 on the seam between them */
	edge: number
	/** A number of its cell, 0..1 */
	cell: number
}

/**
 * A pattern a ground's texture is made of in code (`GameView.ground.patterns` for a game's own, `PATTERNS` for the client's):
 * what the Ground editor offers by name, with a slider for each of its parameters, and what `groundTexture` makes a
 * texture of. Written as a shade, lighter or darker than the tile's colour at each point of the picture (about 1 on
 * average: the texture is made the tile's colour exactly, whatever the shade does), from the parameters and a noise
 * that repeats; or as every pixel, where a shade is not enough (several colours, a drawing)
 *
 * @beta
 */
export interface PatternDef {
	/** What the Ground editor calls it */
	name: string
	/** What it is, for the Ground editor's tooltip */
	description?: string
	/** Its parameters, by id: each a slider of the Ground editor, and a field of `params` in code */
	params?: Record<string, PatternParamDef>
	/**
	 * Lighter or darker than the tile's colour at a point `(u, v)` of the picture, 0..1 across it, about 1 on average:
	 * the whole of what makes it look like something, from its parameters (each at its default where not said) and a
	 * noise to make it of
	 */
	shade?: (params: Readonly<Record<string, number>>, noise: PatternNoise) => (u: number, v: number) => number
	/**
	 * How high the picture stands at a point `(u, v)`, 0 (low: covered first) to 1 (high: over its neighbour), where the
	 * shade alone does not say it: what the ground blends two tiles by (`heightBlend`). How light the shade is when left
	 * out. Grass's blades stand over dirt, a cobble over its seams
	 */
	height?: (params: Readonly<Record<string, number>>, noise: PatternNoise) => (u: number, v: number) => number
	/**
	 * Or every pixel, where a shade is not enough: RGBA, `size` by `size`, in the colour, from the seed and the parameters.
	 * Its alpha is its height (see `height`): 255 everywhere stands it level
	 */
	pixels?: PatternMaker
}

/**
 * Typed help for writing a pattern
 *
 * @beta
 */
export const definePattern = (def: PatternDef): PatternDef => def

/**
 * The pattern of each of the tiles of the client's preset (`TILE_LOOKS`), by id
 *
 * @beta
 */
export const TILE_PATTERNS: Readonly<Record<string, GroundPattern>> = {
	grass: 'grass',
	darkGrass: 'grass',
	dirt: 'dirt',
	road: 'gravel',
	sand: 'sand',
	rock: 'rock',
	snow: 'snow'
}

/**
 * The side of a texture, in pixels
 *
 * @beta
 */
export const TEXTURE_SIZE = 256

/**
 * Noise that repeats every `period` cells of its lattice, so that a texture made of it repeats without a seam: the
 * lattice wraps around
 */
class BaseNoise {
	private readonly values: Float32Array

	constructor(
		private readonly period: number,
		seed: number
	) {
		const rng = new Rng(seed)
		this.values = Float32Array.from({ length: period * period }, () => rng.next())
	}

	/** At a point of the texture, 0..1 across it: between 0 and 1 */
	at(u: number, v: number): number {
		const { period, values } = this
		const x = u * period
		const z = v * period
		const x0 = Math.floor(x)
		const z0 = Math.floor(z)
		const fx = x - x0
		const fz = z - z0
		const sx = fx * fx * (3 - 2 * fx)
		const sz = fz * fz * (3 - 2 * fz)
		const value = (i: number, j: number) => values[(((j % period) + period) % period) * period + (((i % period) + period) % period)]
		const top = value(x0, z0) + (value(x0 + 1, z0) - value(x0, z0)) * sx
		const bottom = value(x0, z0 + 1) + (value(x0 + 1, z0 + 1) - value(x0, z0 + 1)) * sx
		return top + (bottom - top) * sz
	}
}

/** A number of its own for a whole number and a seed, 0..1: a hash, the same everywhere */
function hash01(index: number, seed: number): number {
	let h = (Math.imul(index | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca77)) >>> 0
	h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
	h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Cells about points scattered over a lattice that wraps (see `PatternNoise.worley`) */
function worleyNoise(period: number, seed: number): (u: number, v: number) => WorleyPoint {
	const rng = new Rng(seed)
	// each point kept off its cell's sides: two points close together make a seam that smears across both cells
	const jitter = Float32Array.from({ length: period * period * 2 }, () => 0.15 + rng.next() * 0.7)
	const ids = Float32Array.from({ length: period * period }, () => rng.next())
	const wrap = (i: number) => ((i % period) + period) % period
	const out: WorleyPoint = { near: 0, edge: 0, cell: 0 }
	return (u, v) => {
		const x = u * period
		const z = v * period
		const cx = Math.floor(x)
		const cz = Math.floor(z)
		let first = Infinity
		let second = Infinity
		let nearest = 0
		// two cells around: the second nearest point can be past the first ring
		for (let dz = -2; dz <= 2; dz++) {
			for (let dx = -2; dx <= 2; dx++) {
				const i = wrap(cz + dz) * period + wrap(cx + dx)
				// the cell's point, in the cell next to this one as it lies (not wrapped), so distances are as on the picture
				const px = cx + dx + jitter[i * 2]
				const pz = cz + dz + jitter[i * 2 + 1]
				const distance = Math.hypot(px - x, pz - z)
				if (distance < first) {
					second = first
					first = distance
					nearest = i
				} else if (distance < second) second = distance
			}
		}
		out.near = first
		out.edge = (second - first) / 2
		out.cell = ids[nearest]
		return out
	}
}

/**
 * Several noises, each finer and fainter than the one before: what looks like ground and not like a pattern. 0..1
 *
 * @beta
 */
export const layered = (seed: number, periods: number[]) => layeredNoise(seed, periods)
function layeredNoise(seed: number, periods: number[]): (u: number, v: number) => number {
	const noises = periods.map((period, i) => new BaseNoise(period, seed + i * 101))
	const total = periods.reduce((sum, _, i) => sum + 0.5 ** i, 0)
	return (u, v) => noises.reduce((sum, noise, i) => sum + noise.at(u, v) * 0.5 ** i, 0) / total
}

/**
 * What a ground made in code is made of besides its pattern and colour (`TileLook.recipe`, `MapTile.pattern`): each as
 * the pattern has it when left out
 *
 * @beta
 */
export interface GroundRecipe {
	/** Another way of the same pattern: two grounds of one pattern look apart */
	seed?: number
	/** A second colour, mixed with the first in patches */
	second?: Readonly<Rgb>
	/** How far its light and dark are apart: 0 flat, 1 as the pattern has it, 2 twice that */
	strength?: number
	/** How much of it is specks: 0 none, 1 many */
	speckles?: number
	/** How fine its noise is: 0.5 coarser, 1 as the pattern has it, 2 finer */
	fineness?: number
	/** The pattern's own parameters (`PatternDef.params`), by id: each at its default where not said */
	params?: Readonly<Record<string, number>>
}

/**
 * The noise a pattern is written with (`PatternNoise`), for a seed and a fineness: what `groundTexture` gives a
 * pattern's shade, and what a game's `pixels` maker may take for itself
 *
 * @beta
 */
export function patternNoise(seed: number, fineness = 1): PatternNoise {
	// the noises' periods, finer or coarser: whole numbers, so that each still repeats across the picture
	const period = (each: number) => Math.max(1, Math.round(each * fineness))
	return {
		seed,
		tiling: (each, salt = 0) => {
			const noise = new BaseNoise(period(each), seed + salt)
			return (u, v) => noise.at(u, v)
		},
		layered: (periods, salt = 0) => layeredNoise(seed + salt, periods.map(period)),
		ridged: (periods, salt = 0) => {
			const noises = periods.map((each, i) => new BaseNoise(period(each), seed + salt + i * 101))
			const total = periods.reduce((sum, _, i) => sum + 0.5 ** i, 0)
			return (u, v) => noises.reduce((sum, noise, i) => sum + (1 - Math.abs(noise.at(u, v) * 2 - 1)) * 0.5 ** i, 0) / total
		},
		worley: (each, salt = 0) => worleyNoise(period(each), seed + salt),
		random: (index, salt = 0) => hash01(index, seed + salt)
	}
}

/** From 0 below `from` to 1 above `to`, smoothly between */
const smooth = (from: number, to: number, x: number) => {
	const t = Math.min(Math.max((x - from) / (to - from), 0), 1)
	return t * t * (3 - 2 * t)
}
/** What is left after the whole part: 0..1 */
const fraction = (x: number) => x - Math.floor(x)

const param = (name: string, min: number, max: number, step: number, fallback: number, description?: string): PatternParamDef => ({
	name,
	min,
	max,
	step,
	default: fallback,
	...(description && { description })
})

/**
 * The client's patterns, by name (`GroundPattern`): grass, dirt, gravel, sand, rock, snow, plain, cobbles, cracked
 * (cracked earth), mud, moss, ice, lava, planks and flagstones, each with the parameters its formula has. A game's own (`GameView.ground.patterns`) are offered before them; a game names one of these in
 * a look (`pattern: 'gravel'`) or a map's ground does (`MapTile.pattern.kind`)
 *
 * @beta
 */
export const PATTERNS: Readonly<Record<GroundPattern, PatternDef>> = {
	grass: {
		name: 'Grass',
		description: 'Patches of lighter and darker grass, and blades',
		params: {
			patch: param('Patches', 2, 16, 1, 4, 'How many cells a patch is across'),
			blades: param('Blades', 0, 1, 0.05, 0.5, 'How much the blades show')
		},
		shade: ({ patch, blades: amount }, noise) => {
			const patches = noise.layered([patch, patch * 2])
			const blades = noise.layered([64, 128], 7)
			return (u, v) => 0.8 + patches(u, v) * 0.25 + (blades(u, v) - 0.5) * amount
		},
		// tufts: clumps a third of a cell or so stand up, their blades ragged at the edges, so grass reaches over what is
		// next to it in clumps
		height: ({ patch }, noise) => {
			const patches = noise.layered([patch, patch * 2])
			const tufts = noise.layered([12, 24], 11)
			const blades = noise.layered([64, 128], 7)
			return (u, v) => smooth(0.35, 0.65, tufts(u, v)) * 0.6 + blades(u, v) * 0.25 + patches(u, v) * 0.15
		}
	},
	dirt: {
		name: 'Dirt',
		description: 'Clods of earth, and pebbles',
		params: {
			clods: param('Clods', 0, 1, 0.05, 0.45, 'How far the clods stand out'),
			pebbles: param('Pebbles', 0, 3, 0.1, 1.6, 'How bright the pebbles are')
		},
		shade: ({ clods: amount, pebbles: bright }, noise) => {
			const clods = noise.layered([6, 16, 32])
			const pebbles = noise.tiling(48, 3)
			return (u, v) => 0.75 + clods(u, v) * amount + Math.max(pebbles(u, v) - 0.78, 0) * bright
		}
	},
	gravel: {
		name: 'Gravel',
		description: 'Stones with dark seams between',
		params: {
			stone: param('Stones', 16, 96, 4, 40, 'How many stones across a picture'),
			seams: param('Seams', 0, 1.5, 0.05, 0.7, 'How dark the seams are')
		},
		shade: ({ stone, seams }, noise) => {
			const stones = noise.tiling(stone)
			const fine = noise.layered([64, 128], 5)
			// stones: bright where the noise peaks, dark seams between
			return (u, v) => 0.72 + Math.abs(stones(u, v) - 0.5) * seams + (fine(u, v) - 0.5) * 0.25
		}
	},
	sand: {
		name: 'Sand',
		description: 'Ripples, and grain',
		params: {
			ripples: param('Ripples', 1, 16, 1, 6, 'How many ripples across a picture'),
			depth: param('Depth', 0, 0.2, 0.01, 0.06, 'How deep the ripples are')
		},
		shade: ({ ripples: count, depth }, noise) => {
			const ripples = noise.layered([8, 16])
			const grain = noise.layered([128], 2)
			return (u, v) => 0.9 + Math.sin((v + ripples(u, v) * 0.6) * Math.PI * 2 * count) * depth + (grain(u, v) - 0.5) * 0.18
		}
	},
	rock: {
		name: 'Rock',
		description: 'Slabs of stone, and cracks between',
		params: {
			slabs: param('Slabs', 0, 1, 0.05, 0.4, 'How far the slabs stand apart'),
			cracks: param('Cracks', 0, 0.15, 0.01, 0.06, 'How wide the cracks are')
		},
		shade: ({ slabs: amount, cracks: width }, noise) => {
			const slabs = noise.layered([4, 8, 16])
			const cracks = noise.tiling(24, 9)
			return (u, v) => 0.75 + slabs(u, v) * amount - Math.max(width - Math.abs(cracks(u, v) - 0.5), 0) * 4
		}
	},
	snow: {
		name: 'Snow',
		description: 'Drifts, and a sparkle',
		params: {
			drifts: param('Drifts', 0, 0.3, 0.01, 0.08, 'How much the drifts show'),
			sparkle: param('Sparkle', 0, 3, 0.1, 1.2, 'How bright the sparkle is')
		},
		shade: ({ drifts: amount, sparkle: bright }, noise) => {
			const drifts = noise.layered([4, 8])
			const sparkle = noise.tiling(128, 4)
			return (u, v) => 0.94 + drifts(u, v) * amount + Math.max(sparkle(u, v) - 0.93, 0) * bright
		}
	},
	plain: {
		name: 'Plain',
		description: 'Noise alone',
		params: { grain: param('Grain', 0, 1, 0.05, 0.3, 'How far its light and dark are apart') },
		shade: ({ grain }, noise) => {
			const layered = noise.layered([8, 32, 64])
			return (u, v) => 0.85 + layered(u, v) * grain
		}
	},
	cobbles: {
		name: 'Cobbles',
		description: 'Rounded stones set close, dark seams between',
		params: {
			stones: param('Stones', 3, 24, 1, 8, 'How many stones across a picture'),
			seams: param('Seams', 0, 0.4, 0.01, 0.12, 'How wide the seams are'),
			round: param('Rounded', 0, 1, 0.05, 0.5, 'How much each stone is lit as a dome')
		},
		shade: ({ stones, seams, round }, noise) => {
			const cells = noise.worley(stones)
			const grain = noise.layered([64, 128], 3)
			return (u, v) => {
				const { near, edge, cell } = cells(u, v)
				const stone = 0.85 + cell * 0.3 - near * round * 0.45 + (grain(u, v) - 0.5) * 0.15
				return stone * (0.35 + 0.65 * smooth(seams * 0.5, seams, edge))
			}
		}
	},
	cracked: {
		name: 'Cracked earth',
		description: 'Dry plates of earth, cracks between them and fine cracks across them',
		params: {
			plates: param('Plates', 2, 16, 1, 5, 'How many plates across a picture'),
			cracks: param('Cracks', 0.01, 0.2, 0.01, 0.05, 'How wide the cracks between plates are'),
			depth: param('Depth', 0, 1, 0.05, 0.6, 'How dark the cracks are')
		},
		shade: ({ plates, cracks, depth }, noise) => {
			const cells = noise.worley(plates)
			const fine = noise.ridged([plates * 3], 4)
			const surface = noise.layered([plates * 2, 64], 5)
			return (u, v) => {
				const { edge, cell } = cells(u, v)
				const plate = 0.95 + (cell - 0.5) * 0.12 + (surface(u, v) - 0.5) * 0.2 - smooth(0.9, 0.98, fine(u, v)) * depth * 0.35
				return plate * (1 - (1 - smooth(cracks * 0.4, cracks, edge)) * depth)
			}
		}
	},
	mud: {
		name: 'Mud',
		description: 'Soft earth, wet in patches',
		params: {
			wet: param('Wet', 0, 1, 0.05, 0.45, 'How much of it is puddles'),
			lumps: param('Lumps', 0, 0.5, 0.01, 0.2, 'How lumpy the earth is')
		},
		shade: ({ wet, lumps }, noise) => {
			const earth = noise.layered([4, 8, 16])
			const puddles = noise.layered([3, 6], 9)
			const sheen = noise.tiling(32, 13)
			return (u, v) => {
				const water = smooth(1 - wet - 0.08, 1 - wet + 0.08, puddles(u, v))
				const ground = 0.9 + (earth(u, v) - 0.5) * lumps * 2
				// a puddle is darker and smooth, with a little light on it
				return ground * (1 - water) + (0.62 + sheen(u, v) * 0.18) * water
			}
		}
	},
	moss: {
		name: 'Moss',
		description: 'Soft clumps of moss, finer than grass',
		params: {
			clumps: param('Clumps', 0, 1, 0.05, 0.5, 'How much the clumps stand out'),
			fuzz: param('Fuzz', 0, 1, 0.05, 0.4, 'How much the fine fuzz shows')
		},
		shade: ({ clumps, fuzz }, noise) => {
			const clump = noise.layered([10, 20])
			const fine = noise.layered([96, 192], 4)
			return (u, v) => 0.85 + clump(u, v) * clumps * 0.5 + (fine(u, v) - 0.5) * fuzz * 0.5
		}
	},
	ice: {
		name: 'Ice',
		description: 'Smooth ice, a sheen across it, and the fine white lines of its cracks',
		params: {
			cracks: param('Cracks', 0, 0.1, 0.005, 0.03, 'How wide the white cracks are'),
			plates: param('Plates', 2, 12, 1, 4, 'How many plates the cracks part it into'),
			sheen: param('Sheen', 0, 0.3, 0.01, 0.1, 'How much light lies across it')
		},
		shade: ({ cracks, plates, sheen }, noise) => {
			const cells = noise.worley(plates, 2)
			const cloud = noise.layered([4, 8], 6)
			// a band of light across it, on the diagonal: a whole wave, so it repeats
			return (u, v) => {
				const { edge } = cells(u, v)
				const crack = cracks > 0 ? 1 - smooth(cracks * 0.3, cracks, edge) : 0
				return 0.95 + (cloud(u, v) - 0.5) * 0.1 + Math.sin((u + v) * Math.PI * 2) * sheen + crack * 0.3
			}
		}
	},
	lava: {
		name: 'Lava',
		description: 'Dark crust, and the glow in its cracks: its colour is the crust’s, and the glow is it many times over',
		params: {
			crust: param('Crust', 3, 16, 1, 6, 'How many plates of crust across a picture'),
			cracks: param('Cracks', 0.02, 0.3, 0.01, 0.1, 'How wide the glowing cracks are'),
			glow: param('Glow', 1, 5, 0.1, 2.6, 'How bright the glow is')
		},
		shade: ({ crust, cracks, glow }, noise) => {
			const cells = noise.worley(crust)
			const surface = noise.layered([16, 48], 7)
			return (u, v) => {
				const { edge } = cells(u, v)
				const lit = 1 - smooth(cracks * 0.3, cracks, edge)
				return (0.55 + surface(u, v) * 0.3) * (1 - lit) + glow * lit
			}
		}
	},
	planks: {
		name: 'Planks',
		description: 'Boards side by side, with the grain along them',
		params: {
			planks: param('Planks', 2, 16, 1, 6, 'How many boards across a picture'),
			seams: param('Seams', 0, 0.15, 0.005, 0.04, 'How wide the gaps between boards are'),
			grain: param('Grain', 0, 1, 0.05, 0.5, 'How much the grain of the wood shows')
		},
		shade: ({ planks, seams, grain }, noise) => {
			const count = Math.max(1, Math.round(planks))
			const fibres = noise.layered([4, 8], 2)
			return (u, v) => {
				const across = v * count
				const board = Math.floor(across)
				const within = fraction(across)
				// each board its own shade, its ends somewhere of its own
				const shade = 0.85 + noise.random(board) * 0.25
				const end = fraction(u + noise.random(board, 1))
				const gap = Math.min(within, 1 - within) < seams || end < seams * 0.5 ? 0.45 : 1
				// the grain runs along the board: the noise squeezed across it, a whole number of times so it still repeats
				return gap * (shade + (fibres(u, v * 12) - 0.5) * grain * 0.6)
			}
		}
	},
	flagstones: {
		name: 'Flagstones',
		description: 'Large flat stones of many shades, mortar between',
		params: {
			stones: param('Stones', 2, 10, 1, 4, 'How many stones across a picture'),
			seams: param('Seams', 0, 0.3, 0.01, 0.08, 'How wide the mortar is'),
			variety: param('Variety', 0, 0.6, 0.02, 0.25, 'How far the stones’ shades are apart')
		},
		shade: ({ stones, seams, variety }, noise) => {
			const cells = noise.worley(stones)
			const face = noise.layered([16, 32, 64], 11)
			return (u, v) => {
				const { edge, cell } = cells(u, v)
				const stone = 1 + (cell - 0.5) * variety * 2 + (face(u, v) - 0.5) * 0.2
				return stone * (0.55 + 0.45 * smooth(seams * 0.6, seams, edge))
			}
		}
	}
}

/**
 * The patterns there are to make a ground of, in the order they are offered: a game's own (`GameView.ground.patterns`)
 * first, then the client's (`PATTERNS`), each by its id
 *
 * @beta
 */
export function patternDefs(own: Readonly<Record<string, PatternDef>> = {}): { id: string; def: PatternDef }[] {
	return [...Object.entries(own), ...Object.entries(PATTERNS).filter(([id]) => !(id in own))].map(([id, def]) => ({ id, def }))
}

/**
 * A pattern by what names it: a definition as it is, one of the game's own by id (`own`), one of the client's by name,
 * or the client's plain noise for a name there is not
 *
 * @beta
 */
export function patternNamed(pattern: string | PatternDef, own: Readonly<Record<string, PatternDef>> = {}): PatternDef {
	if (typeof pattern !== 'string') return pattern
	return own[pattern] ?? PATTERNS[pattern as GroundPattern] ?? PATTERNS.plain
}

/**
 * A pattern's parameters as they are kept (`MapTile.pattern.params`): those the pattern has that are not at their
 * default, or nothing where none is
 *
 * @beta
 */
export function keptParams(def: PatternDef, given: Readonly<Record<string, number>> = {}): Record<string, number> | undefined {
	const kept = Object.fromEntries(Object.entries(given).filter(([id, each]) => def.params?.[id] && each !== def.params[id].default))
	return Object.keys(kept).length ? kept : undefined
}

/**
 * A pattern's parameters as they are: each at its default where nothing is said
 *
 * @beta
 */
export function patternParams(def: PatternDef, given: Readonly<Record<string, number>> = {}): Record<string, number> {
	const params: Record<string, number> = {}
	for (const [id, each] of Object.entries(def.params ?? {})) params[id] = given[id] ?? each.default
	return params
}

/**
 * A texture of the ground, as RGBA bytes of `size` by `size` pixels, that repeats without a seam and is `color` on
 * average. `seed` makes two tiles of the same pattern look apart (grass and dark grass). The pattern is one of the
 * client's by name, a game's own by id (among `patterns`) or as it is (`PatternDef`), or pixels as a game makes them
 * (`PatternMaker`); `recipe` is what else it is made of, its parameters among it
 *
 * @beta
 */
export function groundTexture(
	pattern: string | PatternDef | PatternMaker,
	color: Readonly<Rgb>,
	seed: number,
	size = TEXTURE_SIZE,
	recipe: GroundRecipe = {},
	patterns?: Readonly<Record<string, PatternDef>>
): Uint8Array {
	const base = recipe.seed ?? seed
	// a game's own as pixels alone: as it makes them
	if (typeof pattern === 'function') return pattern(size, color, base, recipe.params ?? {})
	const def = patternNamed(pattern, patterns)
	const params = patternParams(def, recipe.params)
	if (def.pixels) return def.pixels(size, color, base, params)
	const shade = (def.shade ?? PATTERNS.plain.shade!)(params, patternNoise(base, recipe.fineness))
	const values = new Float32Array(size * size)
	let sum = 0
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const value = shade(x / size, y / size)
			values[y * size + x] = value
			sum += value
		}
	}
	// on average the tile's colour exactly, whatever the pattern made of it
	const mean = sum / values.length
	const strength = recipe.strength ?? 1
	// the second colour in soft patches, half of the ground or so
	const patches = recipe.second ? layeredNoise(base + 31, [3, 6]) : undefined
	// specks: the noise's few highest peaks, lighter
	const specks = recipe.speckles ? new BaseNoise(96, base + 57) : undefined
	const speckAbove = 1 - (recipe.speckles ?? 0) * 0.18
	const pixels = new Uint8Array(size * size * 4)
	// how high each pixel stands: the pattern's own height, or how light it is, from its lowest to its highest
	const height = def.height?.(params, patternNoise(base, recipe.fineness))
	const lights = new Float32Array(values.length)
	let lowest = Infinity
	let highest = -Infinity
	for (let i = 0; i < values.length; i++) {
		let light = 1 + (values[i] / mean - 1) * strength
		const u = (i % size) / size
		const v = Math.floor(i / size) / size
		if (specks) light += Math.max(specks.at(u, v) - speckAbove, 0) * 6
		lights[i] = light
		lowest = Math.min(lowest, light)
		highest = Math.max(highest, light)
		let tone: Readonly<Rgb> = color
		if (patches && recipe.second) {
			const t = Math.min(Math.max((patches(u, v) - 0.4) / 0.2, 0), 1)
			const k = t * t * (3 - 2 * t)
			tone = [
				color[0] + (recipe.second[0] - color[0]) * k,
				color[1] + (recipe.second[1] - color[1]) * k,
				color[2] + (recipe.second[2] - color[2]) * k
			]
		}
		pixels[i * 4] = Math.min(255, Math.max(0, Math.round(tone[0] * light * 255)))
		pixels[i * 4 + 1] = Math.min(255, Math.max(0, Math.round(tone[1] * light * 255)))
		pixels[i * 4 + 2] = Math.min(255, Math.max(0, Math.round(tone[2] * light * 255)))
	}
	const range = highest - lowest
	for (let i = 0; i < values.length; i++) {
		const high = height ? height((i % size) / size, Math.floor(i / size) / size) : range > 1e-6 ? (lights[i] - lowest) / range : 1
		pixels[i * 4 + 3] = Math.round(Math.min(Math.max(high, 0), 1) * 255)
	}
	return pixels
}

/**
 * How deep two tiles' heights blend into each other where they meet (`TileLook.blendDepth`), when a tile does not say:
 * a crisp, ragged edge, the higher picture over the lower (grass tufts over dirt)
 *
 * @beta
 */
export const BLEND_DEPTH = 0.2

/**
 * A picture's height written into its alpha, in place (RGBA, 0..255): how light `from` is at each pixel (a height
 * picture of its own, `TileLook.height`, the same size), or the picture itself. What a file's height is: its light
 * stones and tufts stand over its dark seams
 *
 * @beta
 */
export function withHeight(pixels: Uint8Array, from: Uint8Array = pixels): Uint8Array {
	for (let i = 0; i < pixels.length; i += 4) pixels[i + 3] = Math.round(from[i] * 0.299 + from[i + 1] * 0.587 + from[i + 2] * 0.114)
	return pixels
}

/**
 * How steep a picture's height (its alpha, 0..1) is drawn as, across the picture: a slope of 1 is a rise of the whole
 * height over a 32nd of the picture (an eighth of a cell, at four cells a picture). What `heightNormals` scales by
 *
 * @beta
 */
export const RELIEF_SCALE = 1 / 32

/**
 * The normals of pictures by their heights (their alpha, as the ground blends by: `withHeight`, `PatternDef.height`), as a
 * normal map of each (RGBA, `size` across, `count` of them one after another as the ground's array has them): x along the
 * picture's width, y down its rows and z out of it in red, green and blue (0..255 for -1..1, as normal maps are), alpha 255. Its slopes
 * wrap round the edges, as the picture repeats. Into `out` where given (a layer's own map is kept where `keep` says)
 *
 * @beta
 */
export function heightNormals(
	pixels: Uint8Array,
	count: number,
	size: number,
	out: Uint8Array = new Uint8Array(pixels.length),
	keep?: (layer: number) => boolean
): Uint8Array {
	const layer = size * size * 4
	// the slope across as much of the picture at every size (two pixels of 256: a larger picture's is no sharper, its
	// pixels' steps no rougher); a step of 1/255 of the height over it is this much slope
	const span = Math.max(1, Math.round(size / 256))
	const scale = (RELIEF_SCALE * size) / 255 / (2 * span)
	const mask = size - 1
	const wrap = (size & mask) === 0
	const at = (v: number) => (wrap ? v & mask : ((v % size) + size) % size)
	for (let l = 0; l < count; l++) {
		if (keep?.(l)) continue
		const base = l * layer
		// a picture all of one height (a tile in its colour while its file comes) faces straight out, as worked out below
		if (level(pixels, base, layer)) {
			for (let i = base; i < base + layer; i += 4) {
				out[i] = out[i + 1] = 128
				out[i + 2] = out[i + 3] = 255
			}
			continue
		}
		for (let y = 0; y < size; y++) {
			const up = base + at(y - span) * size * 4 + 3
			const row = base + y * size * 4 + 3
			const down = base + at(y + span) * size * 4 + 3
			for (let x = 0; x < size; x++) {
				const left = at(x - span) * 4
				const right = at(x + span) * 4
				const dx = (pixels[row + right] - pixels[row + left]) * scale
				const dy = (pixels[down + x * 4] - pixels[up + x * 4]) * scale
				const length = Math.sqrt(dx * dx + dy * dy + 1)
				const i = base + (y * size + x) * 4
				out[i] = Math.round((-dx / length) * 127.5 + 127.5)
				out[i + 1] = Math.round((-dy / length) * 127.5 + 127.5)
				out[i + 2] = Math.round((1 / length) * 127.5 + 127.5)
				out[i + 3] = 255
			}
		}
	}
	return out
}

/** Whether a picture of `length` bytes from `base` is all of one height (its alpha) */
function level(pixels: Uint8Array, base: number, length: number): boolean {
	const first = pixels[base + 3]
	for (let i = base + 7; i < base + length; i += 4) if (pixels[i] !== first) return false
	return true
}

/**
 * A normal map of a file (`<texture>_n.png`: x right, y up the picture, as most are drawn) made as `heightNormals`
 * makes them, y down its rows, in place
 *
 * @beta
 */
export function fileNormals(pixels: Uint8Array): Uint8Array {
	for (let i = 0; i < pixels.length; i += 4) {
		pixels[i + 1] = 255 - pixels[i + 1]
		pixels[i + 3] = 255
	}
	return pixels
}

/**
 * A picture with no height and nothing see-through, in place: its alpha all 255. What a picture to show is made of a
 * ground's pixels (their alpha is their height)
 *
 * @beta
 */
export function opaque(pixels: Uint8Array): Uint8Array {
	for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255
	return pixels
}

/**
 * How much of each of the tiles around a point shows, blended by height as the ground's shader does (`GroundTilesPlugin`):
 * each tile's height there (0..1, its picture's alpha) raised by how near it is (`weights`, summing to 1); what is within
 * `depth` of the highest shows, in proportion to how far over that line it is. Sums to 1. A small depth gives a crisp,
 * ragged edge along the pictures' heights; a large one fades as the weights do
 *
 * @beta
 */
export function heightBlend(heights: readonly number[], weights: readonly number[], depth = BLEND_DEPTH): number[] {
	const raised = heights.map((height, k) => height + weights[k])
	const line = Math.max(...raised) - Math.max(depth, 0.01)
	const over = raised.map((each) => Math.max(each - line, 0))
	const total = over.reduce((sum, each) => sum + each, 0)
	return over.map((each) => each / total)
}

/**
 * How a ground's picture is changed as it is drawn (`TileLook.adjust`, `MapTile.adjust`): the file stays as it was.
 * Each is nothing when left out
 *
 * @beta
 */
export interface GroundAdjust {
	/** A colour it is multiplied by: white leaves it as it is */
	tint?: Readonly<Rgb>
	/** -1 (black) to 1 (twice as bright), 0 as it is */
	brightness?: number
	/** -1 (flat grey) to 1 (twice the contrast), 0 as it is */
	contrast?: number
	/** -1 (grey) to 1 (twice as colourful), 0 as it is */
	saturation?: number
}

/**
 * Whether an adjustment changes anything
 *
 * @beta
 */
export const adjusts = (adjust: GroundAdjust | undefined): adjust is GroundAdjust =>
	!!adjust && (!!adjust.brightness || !!adjust.contrast || !!adjust.saturation || (!!adjust.tint && adjust.tint.some((channel) => channel !== 1)))

/**
 * A colour as an adjustment makes it, 0..1 a channel: tinted, then its saturation, contrast and brightness, in the order
 * a page's CSS filters `saturate`, `contrast` and `brightness` take them (the editor's preview is made of those)
 *
 * @beta
 */
export function adjustColor(color: Readonly<Rgb>, adjust: GroundAdjust | undefined): [number, number, number] {
	if (!adjusts(adjust)) return [color[0], color[1], color[2]]
	const tint = adjust.tint ?? [1, 1, 1]
	let [r, g, b] = [color[0] * tint[0], color[1] * tint[1], color[2] * tint[2]]
	const saturation = 1 + (adjust.saturation ?? 0)
	if (saturation !== 1) {
		// as CSS's saturate does: towards or away from the colour's own grey
		const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b
		r = grey + (r - grey) * saturation
		g = grey + (g - grey) * saturation
		b = grey + (b - grey) * saturation
	}
	const contrast = 1 + (adjust.contrast ?? 0)
	const brightness = 1 + (adjust.brightness ?? 0)
	const finish = (channel: number) => Math.min(Math.max(((channel - 0.5) * contrast + 0.5) * brightness, 0), 1)
	return [finish(r), finish(g), finish(b)]
}

/**
 * The pixels of a picture (RGBA, 0..255) as an adjustment makes them, in place. Nothing is done for none
 *
 * @beta
 */
export function adjustPixels(pixels: Uint8Array, adjust: GroundAdjust | undefined): Uint8Array {
	if (!adjusts(adjust)) return pixels
	// `adjustColor`'s sums, a pixel at a time, with nothing made for each (an array a pixel was most of 35 ms for the
	// Well's four adjusted files)
	const tint = adjust.tint ?? [1, 1, 1]
	const saturation = 1 + (adjust.saturation ?? 0)
	const contrast = 1 + (adjust.contrast ?? 0)
	const brightness = 1 + (adjust.brightness ?? 0)
	const finish = (channel: number) => Math.round(Math.min(Math.max(((channel - 0.5) * contrast + 0.5) * brightness, 0), 1) * 255)
	for (let i = 0; i < pixels.length; i += 4) {
		let r = (pixels[i] / 255) * tint[0]
		let g = (pixels[i + 1] / 255) * tint[1]
		let b = (pixels[i + 2] / 255) * tint[2]
		if (saturation !== 1) {
			const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b
			r = grey + (r - grey) * saturation
			g = grey + (g - grey) * saturation
			b = grey + (b - grey) * saturation
		}
		pixels[i] = finish(r)
		pixels[i + 1] = finish(g)
		pixels[i + 2] = finish(b)
	}
	return pixels
}

/**
 * How a picture whose edges do not meet is made to repeat without a seam (`TileLook.seamless`): `blend` lays it
 * shifted by half (where its edges meet) over its own edges, fading into it towards its middle, across and then down; `mirror` makes it half
 * as large and mirrors it into four, which always meets and shows its symmetry
 *
 * @beta
 */
export type Seamless = 'blend' | 'mirror'

/** How far in from an edge `blend` reaches, as a part of the picture */
const BLEND_BAND = 0.25

/**
 * A square picture's pixels (RGBA, `size` across) made to repeat without a seam, as a new array. As it was for none
 *
 * @beta
 */
export function seamlessPixels(pixels: Uint8Array, size: number, seamless: Seamless | undefined): Uint8Array {
	if (!seamless) return pixels
	const out = new Uint8Array(pixels.length)
	const at = (x: number, y: number) => (y * size + x) * 4
	if (seamless === 'mirror') {
		const half = size / 2
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				// a pixel of the half-size picture, mirrored back in the right and bottom halves
				const hx = x < half ? x : size - 1 - x
				const hy = y < half ? y : size - 1 - y
				const from = [at(hx * 2, hy * 2), at(hx * 2 + 1, hy * 2), at(hx * 2, hy * 2 + 1), at(hx * 2 + 1, hy * 2 + 1)]
				for (let c = 0; c < 4; c++)
					out[at(x, y) + c] = (pixels[from[0] + c] + pixels[from[1] + c] + pixels[from[2] + c] + pixels[from[3] + c] + 2) >> 2
			}
		}
		return out
	}
	const band = size * BLEND_BAND
	// how much of the shifted picture: all of it at an edge, none from the band in
	const near = (v: number) => Math.max(0, 1 - Math.min(v, size - 1 - v) / band)
	// across, then down: each against itself shifted by half that way alone. Both at once crosses at the corners in
	// an X, where the two bands meet
	const across = new Uint8Array(pixels.length)
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const w = near(x)
			const shifted = at((x + size / 2) % size, y)
			for (let c = 0; c < 4; c++) across[at(x, y) + c] = Math.round(pixels[at(x, y) + c] * (1 - w) + pixels[shifted + c] * w)
		}
	}
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const w = near(y)
			const shifted = at(x, (y + size / 2) % size)
			for (let c = 0; c < 4; c++) out[at(x, y) + c] = Math.round(across[at(x, y) + c] * (1 - w) + across[shifted + c] * w)
		}
	}
	return out
}

/**
 * How a ground mixed of two others is mixed (`TileLook.mix`, `MapTile.mix`): by a noise of its own, the second where
 * the noise is high. Each as it is when left out
 *
 * @beta
 */
export interface GroundMix {
	/** Another way of the same mix */
	seed?: number
	/** How much of the second: 0 none, 1 all of it. Half when left out */
	balance?: number
	/** How soft the edges of its patches are: 0 sharp, 1 soft. 0.3 when left out */
	softness?: number
	/** How many patches across a picture, about: 4 when left out */
	patches?: number
}

/**
 * Two grounds' pixels (RGBA, `size` across) mixed into one, as a new array: the second in patches of a noise that
 * repeats across the picture as they do, so the mix repeats without a seam too
 *
 * @beta
 */
export function mixPixels(first: Uint8Array, second: Uint8Array, mix: GroundMix, size = TEXTURE_SIZE): Uint8Array {
	const balance = Math.min(Math.max(mix.balance ?? 0.5, 0), 1)
	if (balance === 0) return first.slice()
	if (balance === 1) return second.slice()
	const mask = patchMask(mix, size)
	const out = new Uint8Array(size * size * 4)
	for (let i = 0; i < size * size; i++) {
		const k = mask[i]
		const at = i * 4
		for (let c = 0; c < 4; c++) out[at + c] = Math.round(first[at + c] * (1 - k) + second[at + c] * k)
	}
	return out
}

/**
 * Patches of a noise that repeats across the picture, as a mix has them (`GroundMix`): how much of each pixel is in a
 * patch, 0..1, as much of the picture as `balance` says, its edges as soft as `softness`. Kept once made: not to be
 * changed
 *
 * @beta
 */
export function patchMask(mix: GroundMix, size = TEXTURE_SIZE): Float32Array {
	const key = JSON.stringify([mix.balance, mix.seed, mix.softness, mix.patches, size])
	const known = masks.get(key)
	if (known) return known
	const made = makePatchMask(mix, size)
	if (masks.size >= KEPT_MASKS) masks.delete(masks.keys().next().value!)
	masks.set(key, made)
	return made
}

/** The masks made, by what they are made of: the same patches are made once (a slider dragged back, a ground laid again) */
const masks = new Map<string, Float32Array>()
/** About 8 MB of them at 256 across */
const KEPT_MASKS = 32

function makePatchMask(mix: GroundMix, size: number): Float32Array {
	const balance = Math.min(Math.max(mix.balance ?? 0.5, 0), 1)
	const mask = new Float32Array(size * size)
	if (balance === 0) return mask
	if (balance === 1) return mask.fill(1)
	const patches = Math.max(1, Math.round(mix.patches ?? 4))
	const noise = layeredNoise(mix.seed ?? 1, [patches, patches * 2, patches * 4])
	const values = new Float32Array(size * size)
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) values[y * size + x] = noise(x / size, y / size)
	// where a patch begins, from how the noise is spread: as much of the picture past it as the balance says
	const sorted = values.slice().sort()
	const quantile = (q: number) => sorted[Math.min(Math.max(Math.round(q * (sorted.length - 1)), 0), sorted.length - 1)]
	const soft = Math.min(Math.max(mix.softness ?? 0.3, 0), 1) * 0.2
	const low = quantile(1 - balance - soft / 2)
	const high = Math.max(quantile(1 - balance + soft / 2), low + 1e-6)
	for (let i = 0; i < mask.length; i++) {
		const t = Math.min(Math.max((values[i] - low) / (high - low), 0), 1)
		mask[i] = t * t * (3 - 2 * t)
	}
	return mask
}

/**
 * A layer of a ground as pixels (`MapGroundLayer`, made): its picture, `size` across, and how it is laid
 *
 * @beta
 */
export interface GroundLayerPixels {
	/** The layer's picture as RGBA bytes, `size` across */
	pixels: Uint8Array
	/** How the layer is laid on those under it: `over` when left out */
	blend?: 'over' | 'multiply' | 'add' | 'lighten' | 'darken'
	/** How much of it shows, 0..1: 1 when left out */
	amount?: number
	/** Where on the ground it is laid: everywhere, in patches (`GroundMix`) or by shade between two values */
	mask?: { kind: 'everywhere' } | ({ kind: 'patches' } & GroundMix) | { kind: 'shade'; from: number; to: number }
	/** How many times the picture repeats across the ground: once when left out */
	repeat?: number
}

/** How soft the edges of a shade mask are, in lightness */
const SHADE_EDGE = 0.05

/**
 * A ground's picture with its layers laid over it, in order, as a new array (`MapGroundLayer`): each blended as it
 * says, as much as it says, where its mask says. A layer that repeats more than once is sampled so (a whole number of
 * times, so the ground still repeats without a seam)
 *
 * @beta
 */
export function layGround(base: Uint8Array, layers: readonly GroundLayerPixels[], size = TEXTURE_SIZE): Uint8Array {
	const out = base.slice()
	for (const layer of layers) {
		const amount = Math.min(Math.max(layer.amount ?? 1, 0), 1)
		if (amount === 0) continue
		const repeat = Math.max(1, Math.round(layer.repeat ?? 1))
		const mask = layer.mask?.kind === 'patches' ? patchMask(layer.mask, size) : undefined
		const shade = layer.mask?.kind === 'shade' ? layer.mask : undefined
		const blend = layer.blend ?? 'over'
		const { pixels } = layer
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				const i = y * size + x
				const at = i * 4
				let k = amount * (mask ? mask[i] : 1)
				if (shade) {
					// how light what is under it is, 0..1: laid where that is between the two, softly at their edges
					const light = (out[at] * 0.299 + out[at + 1] * 0.587 + out[at + 2] * 0.114) / 255
					const low = Math.min(shade.from, shade.to)
					const high = Math.max(shade.from, shade.to)
					k *= smooth(low - SHADE_EDGE, low, light) * (1 - smooth(high, high + SHADE_EDGE, light))
				}
				if (k <= 0) continue
				const from = (((y * repeat) % size) * size + ((x * repeat) % size)) * 4
				for (let c = 0; c < 3; c++) {
					const under = out[at + c]
					const over = pixels[from + c]
					const blended =
						blend === 'multiply'
							? (under * over) / 255
							: blend === 'add'
								? Math.min(under + over, 255)
								: blend === 'lighten'
									? Math.max(under, over)
									: blend === 'darken'
										? Math.min(under, over)
										: over
					out[at + c] = Math.round(under + (blended - under) * k)
				}
				// a layer laid over it stands as high as it does, as far as it is laid
				if (blend === 'over') out[at + 3] = Math.round(out[at + 3] + (pixels[from + 3] - out[at + 3]) * k)
			}
		}
	}
	return out
}

/**
 * The engine's `smoothstep` again, the one sum this file and the sky's clouds (`skyClouds.ts`) need: both run in the
 * ground worker, which loads nothing of the engine (the lint's `layers` rule allows this file its own)
 *
 * @internal
 */
export const smoothstep = (from: number, to: number, x: number): number => {
	const t = Math.min(Math.max((x - from) / (to - from), 0), 1)
	return t * t * (3 - 2 * t)
}
