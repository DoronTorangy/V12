/**
 * Maps made by a generator (world plan G1): a map from a seed and a few sliders, made of passes a game adds to,
 * replaces or leaves out, each a function of a context that holds the map, the seed's numbers, noise that repeats
 * across the map, the symmetry and what the passes before put down. Deterministic: the engine's `Rng`, nothing of
 * the clock. The engine's own passes shape the ground (`terrainPass`), paint it (`tilesPass`), seat the players
 * (`startsPass`), scatter things over it (`scatterPass`: trees now, rocks and houses the same way later), put
 * resources near the starts (`resourcesPass`) and lay roads (`roadsPass`); `generateMap` runs them and checks the map
 * (`checkMap`), trying the next seed where a start is cut off or blocked. A game declares its generator
 * (`Rules.generator`), for the editor and the page to find; `presetGenerator` is the engine's to take whole
 */
import { checkMap } from './mapCheck'
import { Rng } from './rng'
import { layeredNoise, type Noise2 } from './noise'
import {
	createMap,
	type GameMap,
	MAP_CREEPS,
	MAP_NEUTRAL,
	type MapCamp,
	type MapDoodad,
	type MapObject,
	type MapPlayer,
	type MapRegion,
	mapTerrain
} from './map'
import type { MapProblem } from './mapFields'
import type { Vec2 } from './math'
import type { AreaShape } from './areas'
import type { PlayerId } from './entity'
import type { Registry } from './registry'
import { WATER_DEEP, WATER_NONE, WATER_SHALLOW } from './terrain'
import { atan, atan2, cos, hypot, sin } from './exactMath'

/**
 * How a map is mirrored, so that it is fair: not at all, across x, across z, both ways, a half turn about the middle,
 * or quarter turns (a square map, its sides even). As the editor's symmetry says it
 *
 * @beta
 */
export type MapSymmetry = 'none' | 'x' | 'z' | 'both' | 'half' | 'quarter'

/**
 * What a map is made with (`generateMap`): the seed, the size, the players, the symmetry, and the game's own
 * parameters (`MapGenerator.params`), each at its default where not said
 *
 * @beta
 */
export interface GeneratorOptions {
	/** The seed that makes the map: the same seed and options make the same map */
	seed: number
	/** The map's width in cells */
	width: number
	/** The map's depth in cells */
	depth: number
	/** How many players the map has starts for */
	players: number
	/** How the map is mirrored or turned so each player's side is alike: `none` when left out */
	symmetry?: MapSymmetry
	/** The map's name: "Generated <seed>" when left out */
	name?: string
	/** The game's own parameters, by id, as the dialog's sliders and switches set them */
	params?: Record<string, number | string | boolean>
}

/**
 * A parameter of a generator (`MapGenerator.params`): a slider, a switch or a choice in the editor's dialog and the
 * page's form, and a value in code (`GeneratorOptions.params`)
 *
 * @beta
 */
export interface GeneratorParamDef {
	/** The id the pass or parameter is kept by, in `GeneratorOptions.params` for a parameter */
	id: string
	/** The name shown in the editor's dialog and the page's form */
	name: string
	/** A line about it shown beside it in the form */
	description?: string
	/** A number on a slider (the default), a switch, or one of `choices` */
	kind?: 'number' | 'boolean' | 'choice'
	/** The value used when the options do not say: a number, a string for a `choice` or a boolean for a switch */
	default: number | string | boolean
	/** Of a `number`: the least the slider goes to */
	min?: number
	/** Of a `number`: the most the slider goes to */
	max?: number
	/** Of a `number`: the size of one step of the slider */
	step?: number
	/** Of a `choice`: the values it can be, each with the label shown for it */
	choices?: { value: string; label: string }[]
}

/**
 * What was put down by a pass, for the passes after to avoid or use (`GeneratorContext.placed`)
 *
 * @beta
 */
export interface GeneratorMark {
	/** The kind of thing marked, a name the passes agree on (`start`, `camp`), read by `GeneratorContext.free` */
	kind: string
	/** The mark's centre on the map's x axis, in cells */
	x: number
	/** The mark's centre on the map's z axis, in cells */
	z: number
	/** The radius the mark keeps clear, in cells */
	radius: number
}

/**
 * What a pass works with (`GeneratorPass.run`): the map as the passes before left it, the seed's numbers, noise that
 * repeats across the map, the symmetry, and what to put down with
 *
 * @beta
 */
export interface GeneratorContext {
	/** The map as the passes before left it; a pass changes it in place */
	map: GameMap
	/** The seed's numbers: every draw of a pass is one of these, so the same seed makes the same map */
	rng: Rng
	/** The options the map is made with: seed, size, players, symmetry and parameters */
	options: GeneratorOptions
	/** The game's registry, which tells what unit types and doodads exist */
	registry: Registry
	/** A parameter as it is: what the options say, or its default (`MapGenerator.params`), or `fallback` where neither says */
	param<T extends number | string | boolean>(id: string, fallback: T): T
	/**
	 * A place, and the places the symmetry mirrors or turns it to (the first is the place itself): what is put down at
	 * one is put down at the others, so the map is fair
	 */
	symmetric(x: number, z: number): Vec2[]
	/** Whether a cell is the first of its mirrored set: what is done once a set is done at this one, and mirrored from it */
	canonical(cx: number, cz: number): boolean
	/**
	 * What `draw` makes, made once for a place and the places the symmetry mirrors it to: the first call of a set draws
	 * (and spends the seed's numbers), the calls for its mirrors get the same. For a choice put down at every mirror
	 * (a camp's creeps), so the map stays fair
	 */
	once<T>(x: number, z: number, draw: () => T): T
	/**
	 * Noise that repeats across the map, by a name (the same name is the same noise), 0..1 at a point of the map in
	 * cells; `cells` are the sizes of its features, coarsest first (`[32, 16, 8]` for hills). Mirrored as the map is
	 */
	noise(name: string, cells?: readonly number[]): (x: number, z: number) => number
	/** What the passes before put down, by kind */
	placed: GeneratorMark[]
	/** Puts a mark down for the passes after: nothing on the map, only in `placed` */
	mark(kind: string, x: number, z: number, radius: number): void
	/** Whether nothing marked is within `radius` of a place (of `kinds` alone, when said) */
	free(x: number, z: number, radius: number, kinds?: readonly string[]): boolean
	/** The level of the ground at a point: its cell's cliff level */
	levelAt(x: number, z: number): number
	/** Whether a point is on the map and on ground something walks: no deep water, not off the map */
	walkable(x: number, z: number): boolean
	/** Scenery put down, with an id of its own: the model by its path in `models/`, as big as it says, turned as it says */
	addDoodad(doodad: Omit<MapDoodad, 'id' | 'scale' | 'yaw'> & { scale?: number | [number, number, number]; yaw?: number }): MapDoodad
	/** A unit or a building of a type put down, with an id of its own, for a player (`MAP_NEUTRAL`, `MAP_CREEPS`, or one of the map's) */
	addObject(type: string, owner: PlayerId, x: number, z: number, more?: Partial<Omit<MapObject, 'id' | 'type' | 'owner' | 'x' | 'z'>>): MapObject
	/** Creeps that guard a spot, with an id of their own */
	addCamp(x: number, z: number, units: string[], more?: Partial<Omit<MapCamp, 'id' | 'x' | 'z' | 'units'>>): MapCamp
	/** A region the rules watch by name, with an id of its own */
	addRegion(name: string, shape: AreaShape, more?: Partial<Omit<MapRegion, 'id' | 'name' | 'shape'>>): MapRegion
}

/**
 * A pass of a generator: one thing done to the map, in its turn (`MapGenerator.passes`)
 *
 * @beta
 */
export interface GeneratorPass {
	/** The id the pass is told apart by */
	id: string
	/** The name shown for the pass */
	name: string
	/** Does the pass's work on `ctx.map`, returning nothing */
	run(ctx: GeneratorContext): void
}

/**
 * A game's generator (`Rules.generator`): its parameters, as the dialog and the page show them, and its passes
 * in order. `generateMap` runs it
 *
 * @beta
 */
export interface MapGenerator {
	/** The parameters the generator takes, as the dialog and the page show them */
	params: GeneratorParamDef[]
	/** The passes run in order, each working on the map the passes before made */
	passes: GeneratorPass[]
	/**
	 * How many seeds are tried where the map comes out with a problem that keeps it from being played (an error, a start
	 * cut off from the others or blocked): 4 when left out
	 */
	tries?: number
}

/**
 * How a map was made, kept with it (`GameMap.generated`): the same again from the same
 *
 * @beta
 */
export interface GeneratedWith {
	/** The seed the map came out of */
	seed: number
	/** The options the map was made with, kept so the same map can be made again */
	options: GeneratorOptions
}

/**
 * The map a generator makes of options: its passes run in order on a map of the size and players asked, with the
 * game's tiles; then checked (`checkMap`). A map with a problem that keeps it from being played (a start cut off from
 * the others, or where nothing walks) is thrown away and the next seed tried, `tries` times; the last is given with
 * its problems. The map says how it was made (`GameMap.generated`)
 *
 * @beta
 */
export function generateMap(
	generator: MapGenerator,
	options: GeneratorOptions,
	registry: Registry
): { map: GameMap; problems: MapProblem[]; seed: number } {
	const tries = Math.max(1, generator.tries ?? 4)
	let last: { map: GameMap; problems: MapProblem[]; seed: number } | undefined
	for (let attempt = 0; attempt < tries; attempt++) {
		const seed = options.seed + attempt
		const map = createMap({
			name: options.name ?? `Generated ${seed}`,
			width: options.width,
			depth: options.depth,
			players: options.players,
			game: registry.module?.id,
			tileset: registry.tileIds
		})
		const ctx: GeneratorContext = createContext(map, { ...options, seed }, registry, generator)
		for (const pass of generator.passes) pass.run(ctx)
		map.generated = { seed, options: { ...options, seed } }
		const problems = checkMap(map, registry)
		last = { map, problems, seed }
		if (!problems.some(unplayable)) return last
	}
	return last!
}

/** What keeps a map from being played, so that the next seed is tried: an error, or a start cut off from the others or blocked */
const unplayable = (problem: MapProblem) => problem.error || problem.rule === 'starts-apart' || problem.rule === 'start-blocked'

// ---- the context

const SYMMETRIES: MapSymmetry[] = ['none', 'x', 'z', 'both', 'half', 'quarter']

/**
 * The places a point is mirrored or turned to, the point first (as the editor's `mirrors`)
 *
 * @beta
 */
export function symmetricPlaces(symmetry: MapSymmetry, width: number, depth: number, x: number, z: number): Vec2[] {
	const out: Vec2[] = [{ x, z }]
	const add = (px: number, pz: number) => {
		if (!out.some((other) => Math.abs(other.x - px) < 1e-6 && Math.abs(other.z - pz) < 1e-6)) out.push({ x: px, z: pz })
	}
	switch (symmetry) {
		case 'x':
			add(width - x, z)
			break
		case 'z':
			add(x, depth - z)
			break
		case 'both':
			add(width - x, z)
			add(x, depth - z)
			add(width - x, depth - z)
			break
		case 'half':
			add(width - x, depth - z)
			break
		case 'quarter': {
			const cx = width / 2
			const cz = depth / 2
			for (let k = 1; k < 4; k++) {
				let px = x - cx
				let pz = z - cz
				for (let i = 0; i < k; i++) [px, pz] = [-pz, px]
				add(cx + px, cz + pz)
			}
			break
		}
	}
	return out
}

/** How many places a mirrored set has at most: four, for quarter turns and both ways */
const MIRRORS = 4

/** The first of a point's mirrored set, by row then column: where a noise is read, so the noise is mirrored as the map is */
function firstPlace(symmetry: MapSymmetry, width: number, depth: number, x: number, z: number, out: { x: number; z: number }): void {
	out.x = x
	out.z = z
	const take = (px: number, pz: number) => takeFirst(out, px, pz)
	switch (symmetry) {
		case 'x':
			take(width - x, z)
			break
		case 'z':
			take(x, depth - z)
			break
		case 'both':
			take(width - x, z)
			take(x, depth - z)
			take(width - x, depth - z)
			break
		case 'half':
			take(width - x, depth - z)
			break
		case 'quarter': {
			const cx = width / 2
			const cz = depth / 2
			let px = x - cx
			let pz = z - cz
			for (let k = 1; k < 4; k++) {
				;[px, pz] = [-pz, px]
				take(cx + px, cz + pz)
			}
			break
		}
	}
}

/** The earlier of a place and another, by row then column, kept in `out` */
function takeFirst(out: { x: number; z: number }, px: number, pz: number): void {
	if (pz < out.z - 1e-6 || (Math.abs(pz - out.z) < 1e-6 && px < out.x)) {
		out.x = px
		out.z = pz
	}
}

/** What the engine's passes use of a context beyond what a game's see: the mirror table */
interface GeneratorInternals {
	/** A cell's mirrored set, as cells, itself among them */
	mirrorsOf(c: number): number[]
	/** Sets a value in a cell and its mirrors */
	setCell(array: Uint8Array, c: number, value: number): void
}

function createContext(map: GameMap, options: GeneratorOptions, registry: Registry, generator: MapGenerator): GeneratorContext & GeneratorInternals {
	const { width, depth } = map
	const symmetry = options.symmetry ?? 'none'
	if (!SYMMETRIES.includes(symmetry)) throw new Error(`generateMap: there is no symmetry "${symmetry}": ${SYMMETRIES.join(', ')}`)
	if (symmetry === 'quarter' && (width !== depth || width % 2)) throw new Error('generateMap: quarter turns need a square map with even sides')
	const rng = new Rng(options.seed)
	const defaults = Object.fromEntries(generator.params.map((param) => [param.id, param.default]))
	const given = options.params ?? {}
	const noises = new Map<string, Noise2>()
	const placed: GeneratorMark[] = []
	let nextId = 1
	// each cell's mirrored set, as cells (-1 past the end), and the first of it: where things are done once, and mirrored from
	const mirrors = new Int32Array(width * depth * MIRRORS).fill(-1)
	const canon = new Int32Array(width * depth)
	for (let c = 0; c < canon.length; c++) {
		const cx = c % width
		const cz = (c - cx) / width
		let first = c
		let n = 0
		for (const place of symmetricPlaces(symmetry, width, depth, cx + 0.5, cz + 0.5)) {
			const mx = Math.floor(place.x)
			const mz = Math.floor(place.z)
			if (mx < 0 || mz < 0 || mx >= width || mz >= depth) continue
			const m = mz * width + mx
			mirrors[c * MIRRORS + n++] = m
			first = Math.min(first, m)
		}
		canon[c] = first
	}
	// the marks in a grid of 8 cells, for what keeps off them to find the near ones alone
	const GRID = 8
	const cols = Math.ceil(width / GRID)
	const rows = Math.ceil(depth / GRID)
	const grid: number[][] = Array.from({ length: cols * rows }, () => [])
	let widest = 0
	const point = { x: 0, z: 0 }
	const drawn = new Map<number, unknown>()
	return {
		map,
		rng,
		options,
		registry,
		param: <T extends number | string | boolean>(id: string, fallback: T): T => (given[id] ?? defaults[id] ?? fallback) as T,
		symmetric: (x, z) => symmetricPlaces(symmetry, width, depth, x, z),
		canonical: (cx, cz) => canon[cz * width + cx] === cz * width + cx,
		once: <T>(x: number, z: number, draw: () => T): T => {
			const cx = Math.min(Math.max(Math.floor(x), 0), width - 1)
			const cz = Math.min(Math.max(Math.floor(z), 0), depth - 1)
			const key = canon[cz * width + cx]
			if (drawn.has(key)) return drawn.get(key) as T
			const value = draw()
			drawn.set(key, value)
			return value
		},
		mirrorsOf: (c) => {
			const out: number[] = []
			for (let i = 0; i < MIRRORS; i++) {
				const m = mirrors[c * MIRRORS + i]
				if (m >= 0) out.push(m)
			}
			return out
		},
		setCell: (array, c, value) => {
			for (let i = 0; i < MIRRORS; i++) {
				const m = mirrors[c * MIRRORS + i]
				if (m >= 0) array[m] = value
			}
		},
		noise(name, cells = [32, 16, 8]) {
			let known = noises.get(name)
			if (!known) {
				// a seed of the name's own, so another name is another noise, and the same name the same
				let salt = 0
				for (const letter of name) salt = (salt * 31 + letter.charCodeAt(0)) >>> 0
				const size = Math.max(width, depth)
				const noise = layeredNoise(
					options.seed + salt,
					cells.map((each) => Math.max(1, Math.round(size / each)))
				)
				// mirrored as the map is: read at the first of a point's mirrored set
				known =
					symmetry === 'none'
						? (x, z) => noise(x / size, z / size)
						: (x, z) => {
								firstPlace(symmetry, width, depth, x, z, point)
								return noise(point.x / size, point.z / size)
							}
				noises.set(name, known)
			}
			return known
		},
		placed,
		mark: (kind, x, z, radius) => {
			placed.push({ kind, x, z, radius })
			widest = Math.max(widest, radius)
			const gx = Math.min(Math.max(Math.floor(x / GRID), 0), cols - 1)
			const gz = Math.min(Math.max(Math.floor(z / GRID), 0), rows - 1)
			grid[gz * cols + gx].push(placed.length - 1)
		},
		free: (x, z, radius, kinds) => {
			const reach = Math.ceil((radius + widest) / GRID)
			const gx = Math.floor(x / GRID)
			const gz = Math.floor(z / GRID)
			for (let dz = -reach; dz <= reach; dz++)
				for (let dx = -reach; dx <= reach; dx++) {
					const gxx = gx + dx
					const gzz = gz + dz
					if (gxx < 0 || gzz < 0 || gxx >= cols || gzz >= rows) continue
					for (const i of grid[gzz * cols + gxx]) {
						const each = placed[i]
						if (kinds && !kinds.includes(each.kind)) continue
						if (hypot(each.x - x, each.z - z) < radius + each.radius) return false
					}
				}
			return true
		},
		levelAt: (x, z) => {
			const cx = Math.min(Math.max(Math.floor(x), 0), width - 1)
			const cz = Math.min(Math.max(Math.floor(z), 0), depth - 1)
			return map.levels[cz * width + cx]
		},
		walkable: (x, z) => {
			if (x < 0 || z < 0 || x >= width || z >= depth) return false
			return map.water[Math.floor(z) * width + Math.floor(x)] !== WATER_DEEP
		},
		addDoodad(doodad) {
			const { scale = 1, yaw = 0, ...rest } = doodad
			const made: MapDoodad = { id: nextId++, yaw, scale: typeof scale === 'number' ? [scale, scale, scale] : scale, ...rest }
			map.doodads.push(made)
			return made
		},
		addObject(type, owner, x, z, more = {}) {
			const made: MapObject = { id: nextId++, type, owner, x, z, facing: 0, scale: 1, ...more }
			map.objects.push(made)
			return made
		},
		addCamp(x, z, units, more = {}) {
			const made: MapCamp = { id: nextId++, x, z, units, ...more }
			map.camps.push(made)
			return made
		},
		addRegion(name, shape, more = {}) {
			const made: MapRegion = { id: nextId++, name, shape, ...more }
			map.regions.push(made)
			return made
		}
	}
}

// ---- the ground

/**
 * What `terrainPass` takes: the parameters of the generator it reads where they are not given here
 *
 * @beta
 */
export interface TerrainPassOptions {
	/** How many cliff levels the ground rises through, 1 (flat) to 4: the parameter `levels`, or 2 */
	levels?: number
	/** How much of the map is under water, 0..1: the parameter `water`, or 0.15 */
	water?: number
	/** How much the ground rolls within a level, 0..1: the parameter `roughness`, or 0.4 */
	roughness?: number
	/** How many cells a hill is across, about: the parameter `hills`, or 24 */
	hills?: number
	/** Whether ramps are cut so that every part of the ground can be walked to: yes when left out */
	ramps?: boolean
	/** How wide a ramp is, in cells: 3 when left out */
	rampWidth?: number
	/**
	 * The lie of the land, where it is not the noise's alone: the ground's value at a point (high is high), made from the
	 * point, the plateau noise there (0..1) and the map; the levels and the water are cut from the values as ever (the
	 * lowest share water). A bay (`basinShape`: the corners high, a sea in the middle, an island in it), a valley, a
	 * ridge: a shape of the game's own
	 */
	shape?: (x: number, z: number, noise: number, map: GameMap) => number
}

/**
 * What `basinShape` takes
 *
 * @beta
 */
export interface BasinShapeOptions {
	/** How big the island in the middle is, 0..1 of the way to the corners: 0.14 when left out, 0 for no island */
	island?: number
	/** How much the noise moves the shore and the island about, 0..1: 0.25 when left out */
	roughness?: number
	/**
	 * How high the island rises, in the shape's values (the corners are at 1, the middle of the sea at 0): 0.4 when
	 * left out, which with `water` at 0.2 and three levels lands it on the lowest dry level, the beach's, so that fords
	 * of shallow water reach it with no cliff between
	 */
	height?: number
}

/**
 * The lie of a bay, for `terrainPass`'s `shape`: the corners high, the ground falling to a sea in the middle, an
 * island in it. With `water` at 0.25–0.35 the sea takes the middle and the shore runs round it; the starts in the
 * corners (`startsPass` with a spread of 0.4), the way between them along the shore
 *
 * @beta
 */
export function basinShape(options: BasinShapeOptions = {}): NonNullable<TerrainPassOptions['shape']> {
	const island = Math.min(Math.max(options.island ?? 0.14, 0), 0.5)
	const roughness = Math.min(Math.max(options.roughness ?? 0.25, 0), 1)
	const height = Math.min(Math.max(options.height ?? 0.4, 0), 1)
	return (x, z, noise, map) => {
		// how far from the middle, 0 there and 1 at a corner
		const d = hypot((x / map.width - 0.5) * 2, (z / map.depth - 0.5) * 2) / Math.SQRT2
		// the island a plateau to its rim, not a peak: high until near its edge, then down into the sea
		const r = island > 0 ? d / island : 1
		const rise = r < 1 ? (1 - r * r * r * r) * height : 0
		return d + rise + (noise - 0.5) * roughness
	}
}

/** Whether a cell is on the map */
const on = (map: GameMap, cx: number, cz: number) => cx >= 0 && cz >= 0 && cx < map.width && cz < map.depth

/** The four cells next to one */
const NEIGHBOURS: readonly (readonly [number, number])[] = [
	[-1, 0],
	[1, 0],
	[0, -1],
	[0, 1]
]

/** How steep a cell is, in radians, from the heights at its corners: as `Terrain.slopeAt` has it, read straight off the terrain */
function cellSlope(terrain: { heights: Float32Array; vertsX: number }, cx: number, cz: number): number {
	const { heights, vertsX } = terrain
	const v = cz * vertsX + cx
	const dx = (heights[v + 1] + heights[v + vertsX + 1] - heights[v] - heights[v + vertsX]) / 2
	const dz = (heights[v + vertsX] + heights[v + vertsX + 1] - heights[v] - heights[v + 1]) / 2
	return atan(hypot(dx, dz))
}

/** The engine's passes reach the mirror table of the context they are given; a context of a game's own has none, and mirrors by `symmetric` */
function internals(ctx: GeneratorContext): GeneratorInternals {
	const own = ctx as Partial<GeneratorInternals>
	if (own.mirrorsOf && own.setCell) return own as GeneratorInternals
	const { width } = ctx.map
	const mirrorsOf = (c: number) => {
		const cx = c % width
		const cz = (c - cx) / width
		return ctx.symmetric(cx + 0.5, cz + 0.5).flatMap((place) => {
			const mx = Math.floor(place.x)
			const mz = Math.floor(place.z)
			return on(ctx.map, mx, mz) ? [mz * width + mx] : []
		})
	}
	return { mirrorsOf, setCell: (array, c, value) => mirrorsOf(c).forEach((m) => (array[m] = value)) }
}

/**
 * The ground: a height field of noise, mirrored as the map is, quantised into cliff levels with the ground rolling
 * within each, water in the low ground, and ramps cut between the levels so that every part can be walked to
 *
 * @beta
 */
export function terrainPass(options: TerrainPassOptions = {}): GeneratorPass {
	return {
		id: 'terrain',
		name: 'The ground',
		run(ctx) {
			const { map } = ctx
			const { width, depth } = map
			const levels = Math.min(Math.max(Math.round(options.levels ?? ctx.param('levels', 2)), 1), 4)
			const waterShare = Math.min(Math.max(options.water ?? ctx.param('water', 0.15), 0), 0.6)
			const roughness = Math.min(Math.max(options.roughness ?? ctx.param('roughness', 0.4), 0), 1)
			const hills = Math.max(4, options.hills ?? ctx.param('hills', 24))
			const plateau = ctx.noise('plateau', [hills * 2, hills])
			const roll = ctx.noise('roll', [hills / 2, hills / 4, hills / 8])
			// the levels: the plateau noise spread evenly, so each level has about its share of the map; the lowest share is water
			const values = new Float32Array(width * depth)
			for (let c = 0; c < values.length; c++) {
				const x = (c % width) + 0.5
				const z = Math.floor(c / width) + 0.5
				values[c] = options.shape ? options.shape(x, z, plateau(x, z), map) : plateau(x, z)
			}
			// where the levels and the water begin, from how the noise is spread: read off a sample of it, enough to be exact to a cell or so
			const stride = Math.max(1, Math.floor(values.length / 16384))
			const sorted = Float32Array.from({ length: Math.floor(values.length / stride) }, (_, i) => values[i * stride]).sort()
			const quantile = (q: number) => sorted[Math.min(Math.max(Math.round(q * (sorted.length - 1)), 0), sorted.length - 1)]
			const waterAt = quantile(waterShare)
			const steps = Array.from({ length: levels - 1 }, (_, i) => quantile(waterShare + ((1 - waterShare) * (i + 1)) / levels))
			for (let c = 0; c < values.length; c++) {
				let level = 0
				for (const step of steps) if (values[c] >= step) level++
				map.levels[c] = level
				map.water[c] = values[c] < waterAt ? WATER_DEEP : WATER_NONE
			}
			// no cells alone of their level: a cliff of one cell is a spike. Each cell takes the level most of its neighbours have, twice over
			const { setCell } = internals(ctx)
			const counts = new Int32Array(5)
			for (let round = 0; round < 2; round++) {
				const before = map.levels.slice()
				for (let c = 0; c < before.length; c++) {
					const cx = c % width
					const cz = (c - cx) / width
					if (!ctx.canonical(cx, cz)) continue
					counts.fill(0)
					for (let dz = -1; dz <= 1; dz++)
						for (let dx = -1; dx <= 1; dx++) if (on(map, cx + dx, cz + dz)) counts[before[(cz + dz) * width + cx + dx]]++
					let best = before[c]
					let most = counts[best]
					for (let level = 0; level < counts.length; level++) if (counts[level] > most) [best, most] = [level, counts[level]]
					if (best !== before[c]) setCell(map.levels, c, best)
				}
			}
			// water lies in the low ground alone, shallow at its rim
			for (let c = 0; c < values.length; c++) if (map.levels[c] > 0) map.water[c] = WATER_NONE
			const deep = map.water.slice()
			for (let c = 0; c < deep.length; c++) {
				if (deep[c] !== WATER_DEEP) continue
				const cx = c % width
				const cz = (c - cx) / width
				let rim = false
				for (const [dx, dz] of NEIGHBOURS) if (on(map, cx + dx, cz + dz) && deep[(cz + dz) * width + cx + dx] !== WATER_DEEP) rim = true
				if (rim) map.water[c] = WATER_SHALLOW
			}
			// the ground rolls within a level, lower under the water
			const vx = width + 1
			for (let iz = 0; iz <= depth; iz++)
				for (let ix = 0; ix <= width; ix++) {
					const v = iz * vx + ix
					map.ground[v] = 1 + (roll(ix, iz) - 0.5) * roughness * 1.5
				}
			if (options.ramps !== false) cutRamps(ctx, Math.max(2, Math.round(options.rampWidth ?? 3)))
		}
	}
}

/**
 * Ramps between the levels, so that every part of the ground joins the rest: the parts of a level (a flood fill on the
 * level map, water left out) joined by a ramp each across the straightest stretch of cliff between two of them, the
 * nearest the middle of both first, until all are one; mirrored as the map is
 */
function cutRamps(ctx: GeneratorContext, rampWidth: number): void {
	const { map } = ctx
	const { width, depth, levels, water, ramps } = map
	const { setCell } = internals(ctx)
	// the parts: cells of one level, joined, with no water
	const part = new Int32Array(width * depth).fill(-1)
	const parts: { cells: number; x: number; z: number }[] = []
	const queue = new Int32Array(width * depth)
	for (let start = 0; start < part.length; start++) {
		if (part[start] >= 0 || water[start] === WATER_DEEP) continue
		const id = parts.length
		const sum = { cells: 0, x: 0, z: 0 }
		parts.push(sum)
		let head = 0
		let tail = 0
		queue[tail++] = start
		part[start] = id
		while (head < tail) {
			const c = queue[head++]
			const cx = c % width
			const cz = (c - cx) / width
			sum.cells++
			sum.x += cx + 0.5
			sum.z += cz + 0.5
			for (const [dx, dz] of NEIGHBOURS) {
				const nx = cx + dx
				const nz = cz + dz
				if (!on(map, nx, nz)) continue
				const n = nz * width + nx
				if (part[n] >= 0 || water[n] === WATER_DEEP || levels[n] !== levels[c]) continue
				part[n] = id
				queue[tail++] = n
			}
		}
	}
	for (const each of parts) {
		each.x /= each.cells
		each.z /= each.cells
	}
	if (parts.length < 2) return
	// a ramp can go where a stretch of cliff is straight: `rampWidth` cells along the edge, two deep either side, all of
	// one level a side, none of it water. Each a candidate between the two parts, with how far from their middles it is
	const half = Math.floor(rampWidth / 2)
	const candidates: { a: number; b: number; cells: number[]; cost: number }[] = []
	const straight = (cx: number, cz: number, dx: number, dz: number): number[] | undefined => {
		// the edge between (cx, cz) and (cx + dx, cz + dz): along it is (dz, dx)
		const low = cz * width + cx
		const high = (cz + dz) * width + cx + dx
		if (Math.abs(levels[low] - levels[high]) !== 1) return undefined
		const cells: number[] = []
		for (let along = -half; along < rampWidth - half; along++) {
			for (let deep = -1; deep <= 2; deep++) {
				const x = cx + dz * along + dx * deep
				const z = cz + dx * along + dz * deep
				if (!on(map, x, z)) return undefined
				const c = z * width + x
				if (water[c] !== WATER_NONE) return undefined
				if (levels[c] !== (deep <= 0 ? levels[low] : levels[high])) return undefined
				if (deep >= 0 && deep <= 1) cells.push(c)
			}
		}
		return cells
	}
	for (let cz = 0; cz < depth; cz++)
		for (let cx = 0; cx < width; cx++) {
			if (!ctx.canonical(cx, cz)) continue
			for (const [dx, dz] of [
				[1, 0],
				[0, 1]
			]) {
				if (!on(map, cx + dx, cz + dz)) continue
				const cells = straight(cx, cz, dx, dz)
				if (!cells) continue
				const a = part[cz * width + cx]
				const b = part[(cz + dz) * width + cx + dx]
				if (a < 0 || b < 0 || a === b) continue
				const mx = (parts[a].x + parts[b].x) / 2
				const mz = (parts[a].z + parts[b].z) / 2
				candidates.push({ a, b, cells, cost: hypot(cx + 0.5 - mx, cz + 0.5 - mz) })
			}
		}
	candidates.sort((p, q) => p.cost - q.cost)
	// joined as a spanning tree: the nearest the middle first, never two between the same two parts
	const root = parts.map((_, i) => i)
	const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
	for (const candidate of candidates) {
		const a = find(candidate.a)
		const b = find(candidate.b)
		if (a === b) continue
		root[a] = b
		for (const c of candidate.cells) setCell(ramps, c, 1)
	}
}

// ---- the paint

/**
 * What `tilesPass` takes: how a cell is painted, from what the ground is there
 *
 * @beta
 */
export interface TilesPassOptions {
	/**
	 * The tile a cell is painted with, by id, or nothing for none (the ground's own colours): from its level, the slope
	 * there (radians), how wet it is (a noise, 0..1) and whether it is by the water. The engine's own rule when left
	 * out: `sand` by the water, `rock` on steep ground (the cliffs), `snow` on the top of four levels or more, `dirt`
	 * where it is dry, each where the game has such a tile
	 */
	by?: (
		cell: { x: number; z: number; level: number; slope: number; moisture: number; shore: boolean },
		tiles: readonly string[]
	) => string | undefined
}

/**
 * The paint: each cell a tile by what the ground is there, through the game's tiles by name
 *
 * @beta
 */
export function tilesPass(options: TilesPassOptions = {}): GeneratorPass {
	return {
		id: 'tiles',
		name: 'The paint',
		run(ctx) {
			const { map, registry } = ctx
			const { width, depth } = map
			const tiles = registry.tileIds
			if (!tiles.length) return
			const terrain = mapTerrain(map)
			const moisture = ctx.noise('moisture', [20, 10])
			let top = 0
			for (const level of map.levels) top = Math.max(top, level)
			const by =
				options.by ??
				((cell, ids) => {
					const has = (id: string) => (ids.includes(id) ? id : undefined)
					if (cell.shore) return has('sand')
					if (cell.slope > 0.5) return has('rock')
					if (cell.level === top && top >= 3) return has('snow') ?? has('rock')
					if (cell.moisture < 0.35) return has('dirt')
					return undefined
				})
			for (let cz = 0; cz < depth; cz++)
				for (let cx = 0; cx < width; cx++) {
					const c = cz * width + cx
					if (map.water[c] === WATER_DEEP) continue
					let shore = map.water[c] === WATER_SHALLOW
					if (!shore)
						for (const [dx, dz] of NEIGHBOURS) if (on(map, cx + dx, cz + dz) && map.water[(cz + dz) * width + cx + dx] !== WATER_NONE) shore = true
					const id = by(
						{ x: cx, z: cz, level: map.levels[c], slope: cellSlope(terrain, cx, cz), moisture: moisture(cx + 0.5, cz + 0.5), shore },
						tiles
					)
					map.tiles[c] = id ? registry.tile(id) : 0
				}
		}
	}
}

// ---- the starts

/**
 * What `startsPass` takes
 *
 * @beta
 */
export interface StartsPassOptions {
	/** How many cells around a start are flattened and dried: 6 when left out */
	clearing?: number
	/** How far from the map's middle the starts stand, 0..0.5 of its size: 0.36 when left out */
	spread?: number
	/** What a game puts at a start: its town hall and workers. Nothing when left out */
	from?: (player: MapPlayer, at: Vec2, ctx: GeneratorContext) => void
}

/**
 * The starts: as far apart as the symmetry allows (mirrored from one, or around the middle), each on flat, dry ground
 * (a clearing made for it), the player's `start` set, and what the game puts there
 *
 * @beta
 */
export function startsPass(options: StartsPassOptions = {}): GeneratorPass {
	return {
		id: 'starts',
		name: 'The starts',
		run(ctx) {
			const { map, rng } = ctx
			const { width, depth } = map
			const players = map.players.filter((player) => player.id !== MAP_NEUTRAL && player.id !== MAP_CREEPS)
			if (!players.length) return
			const clearing = Math.max(2, options.clearing ?? 6)
			const spread = Math.min(Math.max(options.spread ?? 0.36, 0.1), 0.48)
			const symmetry = ctx.options.symmetry ?? 'none'
			// how many a mirrored set gives: that many starts from one place
			const setSize = ctx.symmetric(width * 0.3, depth * 0.2).length
			const seeds = Math.ceil(players.length / setSize)
			const places: Vec2[] = []
			const angle0 = symmetry === 'none' ? rng.next() * Math.PI * 2 : symmetry === 'x' ? Math.PI : symmetry === 'z' ? Math.PI / 2 : Math.PI * 1.25
			// a set can give fewer places than `setSize` (a start on a mirror axis is its own mirror): go on round the ring until each player has one
			for (let i = 0; i < seeds + players.length && places.length < players.length; i++) {
				const angle = angle0 + (i * Math.PI * 2) / Math.max(seeds * setSize, 1)
				const x = width / 2 + cos(angle) * width * spread
				const z = depth / 2 + sin(angle) * depth * spread
				for (const place of ctx.symmetric(x, z)) if (places.length < players.length) places.push(place)
			}
			players.forEach((player, i) => {
				const at = dryGround(ctx, places[i], clearing)
				clear(ctx, at, clearing)
				player.start = { x: at.x, z: at.z }
				ctx.mark('start', at.x, at.z, clearing)
				options.from?.(player, at, ctx)
			})
		}
	}
}

/**
 * The nearest place to one that is not in the water, at a cell's middle: for a pass of a game's own that puts something
 * down where the ground may be wet
 *
 * @beta
 */
export const nearestDryGround = (ctx: GeneratorContext, at: Vec2, reach: number): Vec2 => dryGround(ctx, at, reach)

/**
 * The ground around a place made flat and dry: one level (the one there, or `level`), no water, no ramps, the ground at
 * one height eased into what is around; mirrored as the map is, unless `alone`. What a start's clearing and a mine's
 * are made with, for a pass of a game's own
 *
 * @beta
 */
export const clearGround = (ctx: GeneratorContext, at: Vec2, radius: number, alone = false, level?: number): void =>
	clear(ctx, at, radius, alone, level ?? ctx.levelAt(at.x, at.z))

/** The nearest place to one that is not in the water, at a cell's middle */
function dryGround(ctx: GeneratorContext, at: Vec2, reach: number): Vec2 {
	const { map } = ctx
	const { width, depth } = map
	const cx = Math.min(Math.max(Math.floor(at.x), 1), width - 2)
	const cz = Math.min(Math.max(Math.floor(at.z), 1), depth - 2)
	for (let r = 0; r <= reach * 3; r++)
		for (let dz = -r; dz <= r; dz++)
			for (let dx = -r; dx <= r; dx++) {
				if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
				const x = cx + dx
				const z = cz + dz
				if (x < 1 || z < 1 || x >= width - 1 || z >= depth - 1) continue
				if (map.water[z * width + x] === WATER_NONE) return { x: x + 0.5, z: z + 0.5 }
			}
	return { x: cx + 0.5, z: cz + 0.5 }
}

/** The ground around a place made flat and dry: one level, no water, no ramps, the ground at one height. Mirrored, unless `alone` */
function clear(ctx: GeneratorContext, at: Vec2, radius: number, alone = false, level = ctx.levelAt(at.x, at.z)): void {
	const { map } = ctx
	const { width, depth } = map
	const vx = width + 1
	let height = 0
	let count = 0
	for (let iz = Math.max(Math.floor(at.z - radius), 0); iz <= Math.min(Math.ceil(at.z + radius), depth); iz++)
		for (let ix = Math.max(Math.floor(at.x - radius), 0); ix <= Math.min(Math.ceil(at.x + radius), width); ix++) {
			height += map.ground[iz * vx + ix]
			count++
		}
	height /= Math.max(count, 1)
	for (const place of alone ? [at] : ctx.symmetric(at.x, at.z)) {
		for (let cz = Math.max(Math.floor(place.z - radius), 0); cz < Math.min(Math.ceil(place.z + radius), depth); cz++)
			for (let cx = Math.max(Math.floor(place.x - radius), 0); cx < Math.min(Math.ceil(place.x + radius), width); cx++) {
				if (hypot(cx + 0.5 - place.x, cz + 0.5 - place.z) > radius) continue
				const c = cz * width + cx
				map.levels[c] = level
				map.water[c] = WATER_NONE
				map.ramps[c] = 0
			}
		for (let iz = Math.max(Math.floor(place.z - radius), 0); iz <= Math.min(Math.ceil(place.z + radius), depth); iz++)
			for (let ix = Math.max(Math.floor(place.x - radius), 0); ix <= Math.min(Math.ceil(place.x + radius), width); ix++) {
				const d = hypot(ix - place.x, iz - place.z)
				if (d > radius) continue
				// flat in the middle, eased into the ground around at the rim
				const t = Math.min(Math.max((d - radius * 0.6) / (radius * 0.4), 0), 1)
				const v = iz * vx + ix
				map.ground[v] = height + (map.ground[v] - height) * t * t * (3 - 2 * t)
			}
	}
}

// ---- things scattered

/**
 * What `scatterPass` takes: how much of what, where
 *
 * @beta
 */
export interface ScatterPassOptions {
	/** What the things are, for the passes after (`placed`): `trees`, `rocks` */
	kind: string
	/** Puts one down at a place: a doodad, a unit, a camp, a region */
	what: (ctx: GeneratorContext, at: Vec2) => void
	/** How much of the map they cover, 0..1: the parameter `<kind>` where the generator has one, or 0.12 */
	density?: number
	/** How far apart they are at least, in cells: 1.5 when left out */
	spacing?: number
	/** How big each is, for what comes after to keep off: half the spacing when left out */
	radius?: number
	/** How far from a start they keep, in cells: 10 when left out */
	avoid?: number
	/** What else they keep off, by kind (`placed`), with how far: the starts always */
	avoidKinds?: Record<string, number>
	/** Where they may go: a cell's level, slope, water and the noise of the kind (0..1, patches). On any dry ground when left out */
	where?: (cell: { x: number; z: number; level: number; slope: number; noise: number; shore: boolean }) => boolean
	/** In patches of a noise (how much the noise decides, 0 even, 1 all in patches): 0.6 when left out */
	patches?: number
}

/**
 * Things scattered over the map: as many as the density says, in patches of a noise, at least `spacing` apart, off
 * the starts and what else they avoid, where they may go; each put down by `what`, mirrored as the map is. Trees now;
 * rocks, houses, ruins and the rest the same way, with another `what`
 *
 * @beta
 */
export function scatterPass(options: ScatterPassOptions): GeneratorPass {
	return {
		id: `scatter:${options.kind}`,
		name: `Scattered: ${options.kind}`,
		run(ctx) {
			const { map, rng } = ctx
			const { width, depth } = map
			const density = Math.min(Math.max(options.density ?? ctx.param(options.kind, 0.12), 0), 1)
			if (density <= 0) return
			const spacing = Math.max(0.5, options.spacing ?? 1.5)
			const radius = options.radius ?? spacing / 2
			const avoid = options.avoid ?? 10
			const patches = Math.min(Math.max(options.patches ?? 0.6, 0), 1)
			const noise = ctx.noise(`scatter:${options.kind}`, [24, 12, 6])
			// the slopes, for a `where` that asks: the terrain made once, only then
			let made: ReturnType<typeof mapTerrain> | undefined
			const terrain = () => (made ??= mapTerrain(map))
			// what is put down, in a grid of the spacing, so that nothing comes too close
			const cell = spacing
			const cols = Math.ceil(width / cell)
			const rows = Math.ceil(depth / cell)
			const grid: Vec2[][] = Array.from({ length: cols * rows }, () => [])
			const tooClose = (x: number, z: number) => {
				const gx = Math.floor(x / cell)
				const gz = Math.floor(z / cell)
				for (let dz = -1; dz <= 1; dz++)
					for (let dx = -1; dx <= 1; dx++) {
						const gxx = gx + dx
						const gzz = gz + dz
						if (gxx < 0 || gzz < 0 || gxx >= cols || gzz >= rows) continue
						for (const other of grid[gzz * cols + gxx]) if (hypot(other.x - x, other.z - z) < spacing) return true
					}
				return false
			}
			const put = (x: number, z: number) => {
				grid[Math.floor(z / cell) * cols + Math.floor(x / cell)].push({ x, z })
				ctx.mark(options.kind, x, z, radius)
				options.what(ctx, { x, z })
			}
			// each cell tries once, the first of its mirrored set for all of them: a draw against the density, in patches
			for (let cz = 0; cz < depth; cz++)
				for (let cx = 0; cx < width; cx++) {
					if (!ctx.canonical(cx, cz)) continue
					const c = cz * width + cx
					const x = cx + rng.next()
					const z = cz + rng.next()
					const n = noise(x, z)
					const chance = density * (1 - patches + patches * Math.min(Math.max((n - 0.35) / 0.3, 0), 1) * 2)
					if (rng.next() >= chance) continue
					if (map.water[c] !== WATER_NONE) continue
					if (options.where) {
						const shore = NEIGHBOURS.some(([dx, dz]) => on(map, cx + dx, cz + dz) && map.water[(cz + dz) * width + cx + dx] !== WATER_NONE)
						if (!options.where({ x, z, level: map.levels[c], slope: cellSlope(terrain(), cx, cz), noise: n, shore })) continue
					}
					if (map.ramps[c]) continue
					if (!ctx.free(x, z, avoid, ['start'])) continue
					if (options.avoidKinds && Object.entries(options.avoidKinds).some(([kind, far]) => !ctx.free(x, z, far, [kind]))) continue
					const places = ctx.symmetric(x, z).filter((place) => place.x >= 0 && place.z >= 0 && place.x < width && place.z < depth)
					if (places.some((place) => tooClose(place.x, place.z))) continue
					for (const place of places) put(place.x, place.z)
				}
		}
	}
}

// ---- resources

/**
 * What `resourcesPass` takes: where the game's mines go, and what the game puts there
 *
 * @beta
 */
export interface ResourcesPassOptions {
	/** How far from each start its own stands, in cells: 8 when left out; `false` for none at the starts (a game puts those down itself) */
	main?: number | false
	/** How many more there are besides the starts', spread over the map and mirrored: 2 when left out */
	extra?: number
	/** How far apart the extra ones keep from each other and from the starts, in cells: 20 when left out */
	spacing?: number
	/**
	 * How many cells around each are made flat and dry for it, as a start's clearing is: 3 when left out, enough for a
	 * mine of 4 by 4; 0 for none
	 */
	clearing?: number
	/** Puts the resource down: the game's mine, a camp guarding it. Told the start it is for, where it is one's */
	from: (ctx: GeneratorContext, at: Vec2, start?: MapPlayer) => void
}

/**
 * Resources: one near each start (towards the map's middle, as far as `main` says), and more spread over the map,
 * mirrored as the map is, each put down by the game
 *
 * @beta
 */
export function resourcesPass(options: ResourcesPassOptions): GeneratorPass {
	return {
		id: 'resources',
		name: 'The resources',
		run(ctx) {
			const { map, rng } = ctx
			const { width, depth } = map
			const main = options.main ?? 8
			const spacing = options.spacing ?? 20
			const clearing = options.clearing ?? 3
			for (const player of map.players) {
				if (!player.start || main === false) continue
				const toward = atan2(depth / 2 - player.start.z, width / 2 - player.start.x) + (rng.next() - 0.5) * 0.8
				const at = dryGround(ctx, { x: player.start.x + cos(toward) * main, z: player.start.z + sin(toward) * main }, 4)
				// on the start's level, its clearing reaching the start's: its workers walk to it
				if (clearing > 0) clear(ctx, at, clearing, true, ctx.levelAt(player.start.x, player.start.z))
				ctx.mark('resource', at.x, at.z, 3)
				options.from(ctx, at, player)
			}
			const extra = Math.max(0, Math.round(options.extra ?? 2))
			let placed = 0
			for (let attempt = 0; attempt < extra * 40 && placed < extra; attempt++) {
				const x = 4 + rng.next() * (width - 8)
				const z = 4 + rng.next() * (depth - 8)
				if (!ctx.canonical(Math.floor(x), Math.floor(z))) continue
				const places = ctx.symmetric(x, z)
				if (!places.every((place) => ctx.walkable(place.x, place.z) && ctx.free(place.x, place.z, spacing, ['start', 'resource']))) continue
				for (const place of places) {
					const at = dryGround(ctx, place, 4)
					if (clearing > 0) clear(ctx, at, clearing, true)
					ctx.mark('resource', at.x, at.z, 3)
					options.from(ctx, at)
				}
				placed++
			}
		}
	}
}

// ---- roads

/**
 * What `roadsPass` takes
 *
 * @beta
 */
export interface RoadsPassOptions {
	/** The tile the road is painted with, by id */
	tile: string
	/** How wide, in cells: 2 when left out */
	width?: number
	/** Between what: every two starts when left out, or places of the map's own */
	between?: Vec2[]
}

/**
 * Roads between the starts (or places given), the way something on foot would go (over the level map, by ramps, around
 * water; the gentlest ground preferred), painted with a tile
 *
 * @beta
 */
export function roadsPass(options: RoadsPassOptions): GeneratorPass {
	return {
		id: 'roads',
		name: 'The roads',
		run(ctx) {
			const { map, registry } = ctx
			if (!registry.tileIds.includes(options.tile)) return
			const tile = registry.tile(options.tile)
			const wide = Math.max(1, Math.round(options.width ?? 2))
			const places = options.between ?? map.players.flatMap((player) => (player.start ? [player.start] : []))
			const terrain = mapTerrain(map)
			for (let i = 0; i < places.length; i++)
				for (let j = i + 1; j < places.length; j++) {
					const path = findPath(map, terrain, places[i], places[j])
					for (const c of path) {
						const cx = c % map.width
						const cz = (c - cx) / map.width
						for (let dz = 0; dz < wide; dz++)
							for (let dx = 0; dx < wide; dx++) {
								const x = cx + dx - Math.floor(wide / 2)
								const z = cz + dz - Math.floor(wide / 2)
								if (on(map, x, z) && map.water[z * map.width + x] === WATER_NONE) map.tiles[z * map.width + x] = tile
							}
					}
				}
		}
	}
}

/** The cells of the way from one place to another over the level map: A* with the gentlest ground preferred; nothing where there is none */
function findPath(map: GameMap, terrain: ReturnType<typeof mapTerrain>, from: Vec2, to: Vec2): number[] {
	const { width, depth, levels, ramps, water } = map
	const start = Math.floor(from.z) * width + Math.floor(from.x)
	const goal = Math.floor(to.z) * width + Math.floor(to.x)
	const passable = (a: number, b: number) => levels[a] === levels[b] || ramps[a] > 0 || ramps[b] > 0
	const cost = new Float32Array(width * depth).fill(Infinity)
	const came = new Int32Array(width * depth).fill(-1)
	const closed = new Uint8Array(width * depth)
	// a heap of what is to be looked at, the nearest estimate first
	const heapCells: number[] = []
	const heapCosts: number[] = []
	const push = (estimate: number, c: number) => {
		heapCells.push(c)
		heapCosts.push(estimate)
		let i = heapCells.length - 1
		while (i > 0) {
			const parent = (i - 1) >> 1
			if (heapCosts[parent] <= heapCosts[i]) break
			;[heapCosts[parent], heapCosts[i]] = [heapCosts[i], heapCosts[parent]]
			;[heapCells[parent], heapCells[i]] = [heapCells[i], heapCells[parent]]
			i = parent
		}
	}
	const pop = (): number => {
		const top = heapCells[0]
		const lastCell = heapCells.pop()!
		const lastCost = heapCosts.pop()!
		if (heapCells.length) {
			heapCells[0] = lastCell
			heapCosts[0] = lastCost
			let i = 0
			for (;;) {
				const l = i * 2 + 1
				const r = l + 1
				let best = i
				if (l < heapCells.length && heapCosts[l] < heapCosts[best]) best = l
				if (r < heapCells.length && heapCosts[r] < heapCosts[best]) best = r
				if (best === i) break
				;[heapCosts[best], heapCosts[i]] = [heapCosts[i], heapCosts[best]]
				;[heapCells[best], heapCells[i]] = [heapCells[i], heapCells[best]]
				i = best
			}
		}
		return top
	}
	const h = (c: number) => hypot((c % width) - (goal % width), Math.floor(c / width) - Math.floor(goal / width))
	cost[start] = 0
	push(h(start), start)
	while (heapCells.length) {
		const c = pop()
		if (closed[c]) continue
		closed[c] = 1
		if (c === goal) break
		const cx = c % width
		const cz = (c - cx) / width
		for (const [dx, dz] of NEIGHBOURS) {
			const nx = cx + dx
			const nz = cz + dz
			if (!on(map, nx, nz)) continue
			const n = nz * width + nx
			if (closed[n] || water[n] === WATER_DEEP || !passable(c, n)) continue
			const step = 1 + terrain.slopeAt(nx + 0.5, nz + 0.5) * 4 + (water[n] ? 2 : 0)
			const next = cost[c] + step
			if (next >= cost[n]) continue
			cost[n] = next
			came[n] = c
			push(next + h(n), n)
		}
	}
	if (came[goal] < 0 && goal !== start) return []
	const path: number[] = []
	for (let c = goal; c >= 0; c = came[c]) {
		path.push(c)
		if (c === start) break
	}
	return path.reverse()
}

// ---- a preset

/**
 * What the engine's preset takes from a game: what its scenery is
 *
 * @beta
 */
export interface PresetGeneratorOptions {
	/** The models of trees, by their paths in `models/`: one picked for each. No trees when left out */
	trees?: string[]
	/** How big a tree is drawn, and how much that varies: 1, by a fifth, when left out */
	treeScale?: { scale?: number; vary?: number }
	/** The models of rocks, the same way. None when left out */
	rocks?: string[]
	/** What a game puts at a start (`startsPass`): its hall and workers */
	start?: StartsPassOptions['from']
}

/**
 * A generator to take whole: hills and water, the paint, the starts, trees in patches and rocks about, with the
 * parameters `levels`, `water`, `roughness`, `hills`, `trees` and `rocks`; what the trees and rocks are is the game's
 * to say
 *
 * @beta
 */
export function presetGenerator(options: PresetGeneratorOptions = {}): MapGenerator {
	const { trees = [], rocks = [], treeScale = {} } = options
	const scale = treeScale.scale ?? 1
	const vary = treeScale.vary ?? 0.2
	return {
		params: [
			{ id: 'levels', name: 'Cliff levels', description: 'How many levels the ground rises through', default: 2, min: 1, max: 4, step: 1 },
			{ id: 'water', name: 'Water', description: 'How much of the map is under water', default: 0.15, min: 0, max: 0.5, step: 0.05 },
			{ id: 'roughness', name: 'Roughness', description: 'How much the ground rolls', default: 0.4, min: 0, max: 1, step: 0.05 },
			{ id: 'hills', name: 'Hills', description: 'How many cells a hill is across', default: 24, min: 8, max: 64, step: 4 },
			{ id: 'trees', name: 'Trees', description: 'How much of the map is woods', default: trees.length ? 0.12 : 0, min: 0, max: 0.5, step: 0.02 },
			{ id: 'rocks', name: 'Rocks', description: 'How many rocks lie about', default: rocks.length ? 0.02 : 0, min: 0, max: 0.2, step: 0.01 }
		],
		passes: [
			terrainPass(),
			tilesPass(),
			startsPass({ from: options.start }),
			...(trees.length
				? [
						scatterPass({
							kind: 'trees',
							spacing: 1.6,
							what: (ctx, at) => {
								const size = scale * (1 + (ctx.rng.next() - 0.5) * 2 * vary)
								ctx.addDoodad({
									model: trees[ctx.rng.int(0, trees.length - 1)],
									x: at.x,
									z: at.z,
									yaw: ctx.rng.next() * Math.PI * 2,
									scale: size,
									blocks: 'walk',
									radius: 0.5
								})
							}
						})
					]
				: []),
			...(rocks.length
				? [
						scatterPass({
							kind: 'rocks',
							spacing: 3,
							patches: 0.3,
							avoidKinds: { trees: 1 },
							what: (ctx, at) => {
								const size = scale * (0.8 + ctx.rng.next() * 0.6)
								ctx.addDoodad({
									model: rocks[ctx.rng.int(0, rocks.length - 1)],
									x: at.x,
									z: at.z,
									yaw: ctx.rng.next() * Math.PI * 2,
									scale: size,
									blocks: 'walk',
									radius: 0.6
								})
							}
						})
					]
				: [])
		]
	}
}
