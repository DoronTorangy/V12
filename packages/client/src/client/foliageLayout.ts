/**
 * How a style of grass is laid, worked out once from its look (`FoliageLayer`'s `styleOf`): every number the layout
 * reads a tuft at a time, filled in where the look says nothing, the defaults those that lay the grass as it always was.
 * And the few small sums the layout does on a colour (hue, saturation). No Babylon here.
 */
import { FOLIAGE_HEIGHT, type FoliageColor, type FoliageLookParts, type FoliageScatter, type FoliageShape } from './foliageLook'
import type { Rgb } from '#client/client/render/kit'

/** The colours of the grass when the look says none: what it always was */
export const FOOT: Readonly<Rgb> = [0.2, 0.42, 0.12]
export const TIP: Readonly<Rgb> = [0.55, 0.72, 0.28]
const WHITE: Readonly<Rgb> = [1, 1, 1]
const SIZES: readonly [number, number] = [0.8, 1.25]
/** How much lighter or darker each tuft is than the next when the look says nothing */
const VARY = 0.12
/** How far tufts are scattered from a grid when the look says nothing: today's 0.1 to 0.9 of a cell */
export const JITTER = 0.8
/** How far across patches of noise are when nothing says, in cells */
const NOISE = 8

const DEGREES = Math.PI / 180

/** Patches of noise as the layout reads them: how far across, how much, and the seed of their own */
export interface LaidNoise {
	scale: number
	amount: number
	seed: number
}

/** An edge as the layout reads it: over how many cells, down to what part */
export interface LaidEdge {
	cells: number
	to: number
}

/**
 * A style of the layer as its copies are laid: from its look over the layer's (`foliageStyleLook`), at the detail asked
 *
 * @internal
 */
export interface LaidStyle {
	/** Tufts a cell, on the whole */
	per: number
	/** Tufts tried a cell: `per`, or more where clumps make it thicker in places */
	tries: number
	/** The part of those tried that is kept where nothing thins or thickens it: `per / tries` */
	keep: number
	/** The shape it is drawn with: which of the layer's (`FoliageLayer`), a mesh a chunk each */
	shape: number
	height: number
	small: number
	big: number
	foot: Readonly<Rgb>
	tip: Readonly<Rgb>
	/** What the layout is drawn from: added to every hash of a tuft (0: the grass as it always was) */
	salt: number
	// where it grows
	jitter: number
	/** Tufts across a cell's grid, for what is not jittered */
	grid: number
	clump?: LaidNoise
	thin?: LaidEdge
	/** The least and greatest slope's tangent: none for every slope */
	slope?: readonly [number, number]
	/** The tiles of the ground it grows on alone, by their index in the terrain's paint (a byte a tile, 1 to grow) */
	tiles?: Uint8Array
	/** The tiles it never grows on, the same */
	notTiles?: Uint8Array
	offWater: boolean
	offCliffs: boolean
	offBuildings: boolean
	offDoodads: boolean
	/** The road's tile (`road`), by its index in the terrain's paint, where it keeps off it: 0 for none */
	road: number
	// sizes
	wide: readonly [number, number]
	sizeNoise?: LaidNoise
	shrink?: LaidEdge
	// turning
	/** Turned each its own way the grass always was: `yaw` none */
	anyYaw: boolean
	yaw: readonly [number, number]
	faceWind: number
	lean: readonly [number, number]
	/** Which way it leans: -1 each its own, -2 downwind, else radians around from north */
	leanTo: number
	upright: boolean
	// colours
	vary: number
	hue: number
	saturation: number
	/** Patches of another colour, its fourth how much of them is seen (`FoliageColor`): a copy's, laid with it */
	patches?: LaidNoise & { to: FoliageColor }
	ground: number
	dry?: { to: FoliageColor; amount: number }
	/** The tint's colour alone, none where it is white: how much of the style is seen is the style table's (`FOLIAGE_STYLE_ROW.opacity`), laid with no copy */
	tint?: Readonly<Rgb>
	/** Colours up its blades (`stops`): the tip's colour on each copy, the rest of the way up the style table's */
	gradient: boolean
	/** How far up from its foot it fades into the ground: the ground's colour is laid with each copy where it does */
	footFade: number
	/** The farthest any edge reaches into it, in cells: how far around a cell is looked at for where it ends */
	reach: number
	/** The flowers mixed into it (`FoliageLook.scatter`), each kind laid as a style of its own shape in the same cells: none when left out */
	scatter?: LaidStyle[]
	/** The colours of the tips, each copy one of them: a scatter's (`FoliageScatter.colors`). The style's `tip` alone when left out */
	tips?: readonly FoliageColor[]
}

/**
 * A colour's red, green and blue alone: how much of it is seen (`FoliageColor`'s fourth) goes to the style table, so
 * that a change of it alone lays no copy again
 *
 * @internal
 */
export const rgbOf = (color: FoliageColor): Readonly<Rgb> => (color.length === 3 ? color : [color[0], color[1], color[2]])

/** The shape of flowers mixed into grass where their scatter says none: a short tuft of three wide blades, their tips the flower */
export const SCATTER_SHAPE: FoliageShape = { kind: 'tuft', blades: 3, width: 0.22, curve: 0.12 }

/**
 * A kind of flowers mixed into a style of grass (`FoliageScatter`) as it is laid: a style of its own shape (`shapeOf`
 * gives the layer's index of it), in the style's cells, kept off where the style is, its feet the style's colour and
 * its tips one of its colours. A part of one a cell is a chance of one. None where none are drawn at the detail asked
 *
 * @internal
 */
export function laidScatterOf(
	style: Omit<FoliageLookParts, 'styles'>,
	entry: FoliageScatter,
	index: number,
	amount: number,
	tileset: readonly string[] | undefined,
	shapeOf: (shape: FoliageShape) => number
): LaidStyle | undefined {
	const density = Math.max(0, entry.density || 0) * amount
	if (!(density > 0)) return undefined
	const shape: FoliageShape = entry.shape ?? (entry.src ? { kind: 'mesh', src: entry.src } : SCATTER_SHAPE)
	const per = Math.max(1, Math.round(density))
	const look: Omit<FoliageLookParts, 'styles'> = {
		...style,
		shape,
		height: entry.height ?? (style.height ?? FOLIAGE_HEIGHT) * 0.5,
		sizes: { each: entry.sizes ?? [0.8, 1.2] },
		placing: { ...style.placing, clump: undefined, edge: undefined },
		colors: { foot: style.colors?.foot ?? FOOT, tip: entry.colors?.[0] ?? WHITE, vary: 0.08, tint: style.colors?.tint }
	}
	const laid = laidStyleOf(look, per, shapeOf(shape), tileset)
	// a part of one a cell: one tried, kept by that chance
	if (density < 1) laid.keep = density
	// elsewhere in the cell than the grass's tufts and the other kinds'
	laid.salt += 37.17 * (index + 1)
	laid.tips = entry.colors?.length ? entry.colors : [WHITE]
	return laid
}

const range = (
	value: number | readonly [number, number] | undefined,
	fallback: readonly [number, number],
	single: (n: number) => readonly [number, number]
) =>
	value === undefined ? fallback : typeof value === 'number' ? single(value) : ([Math.min(value[0], value[1]), Math.max(value[0], value[1])] as const)

/** A byte a tile of the terrain's paint (its index: 1 the tileset's first), 1 for those named; none for no list */
function tileMask(ids: readonly string[] | undefined, tileset: readonly string[] | undefined): Uint8Array | undefined {
	if (!ids) return undefined
	const mask = new Uint8Array(256)
	if (tileset) for (let i = 0; i < tileset.length && i < 255; i++) if (ids.includes(tileset[i])) mask[i + 1] = 1
	return mask
}

/**
 * A style as it is laid, from its look by groups: `per` tufts a cell (its density at the detail asked), drawn with the
 * layer's shape `shape`, the tiles named read against `tileset` (the terrain's paint, `CellLayerContext.tileset`)
 *
 * @internal
 */
export function laidStyleOf(style: Omit<FoliageLookParts, 'styles'>, per: number, shape: number, tileset: readonly string[] | undefined): LaidStyle {
	const { sizes, rotation, colors, placing, light } = style
	const seed = style.seed ?? 0
	const scale = style.noise ?? NOISE
	const noiseOf = (noise: { scale?: number; amount: number } | undefined, salt: number): LaidNoise | undefined =>
		noise && noise.amount > 0
			? { scale: Math.max(noise.scale ?? scale, 0.1), amount: Math.min(Math.max(noise.amount, 0), 1), seed: (seed * 7 + salt) | 0 }
			: undefined
	const edgeOf = (edge: { cells: number; to: number } | undefined): LaidEdge | undefined =>
		edge && edge.cells > 0 && edge.to < 1 ? { cells: edge.cells, to: Math.min(Math.max(edge.to, 0), 1) } : undefined
	const clump = noiseOf(placing?.clump, 2)
	const tries = clump ? Math.ceil(per * (1 + clump.amount)) : per
	const [small, big] = sizes?.each ?? SIZES
	const thin = edgeOf(placing?.edge)
	const shrink = edgeOf(sizes?.edge)
	const slope = placing?.slope
	const keepOff = placing?.keepOff
	const lean = rotation?.lean
	const leanTo = rotation?.leanTo
	const patches = colors?.patches
	return {
		per,
		tries,
		keep: tries > 0 ? per / tries : 1,
		shape,
		height: style.height ?? FOLIAGE_HEIGHT,
		small,
		big,
		foot: rgbOf(colors?.foot ?? FOOT),
		tip: rgbOf(colors?.tip ?? TIP),
		salt: seed * 0.6180339887,
		jitter: Math.min(Math.max(placing?.jitter ?? JITTER, 0), 1),
		grid: Math.max(1, Math.ceil(Math.sqrt(tries))),
		clump,
		thin,
		slope: slope && [Math.tan(Math.max(0, slope[0]) * DEGREES), slope[1] >= 90 ? Infinity : Math.tan(slope[1] * DEGREES)],
		tiles: tileMask(placing?.tiles, tileset),
		notTiles: tileMask(placing?.notTiles, tileset),
		offWater: keepOff?.water !== false,
		offCliffs: keepOff?.cliffs !== false,
		offBuildings: keepOff?.buildings !== false,
		offDoodads: keepOff?.doodads !== false,
		road: keepOff?.roads !== true || !tileset ? 0 : tileset.indexOf('road') + 1,
		wide: range(sizes?.width, [1, 1], (n) => [n, n]),
		sizeNoise: noiseOf(sizes?.noise, 1),
		shrink,
		anyYaw: rotation?.yaw === undefined,
		yaw: range(rotation?.yaw, [0, 360], (n) => [n, n]).map((d) => d * DEGREES) as unknown as readonly [number, number],
		faceWind: Math.min(Math.max(rotation?.faceWind ?? 0, 0), 1),
		lean: range(lean, [0, 0], (n) => [0, n]).map((d) => Math.min(Math.max(d, 0), 89) * DEGREES) as unknown as readonly [number, number],
		leanTo: leanTo === undefined || leanTo === 'random' ? -1 : leanTo === 'wind' ? -2 : (((leanTo % 360) + 360) % 360) * DEGREES,
		upright: rotation?.upright !== false,
		vary: Math.min(Math.max(colors?.vary ?? VARY, 0), 1),
		hue: Math.min(Math.max(colors?.hue ?? 0, 0), 1),
		saturation: Math.min(Math.max(colors?.saturation ?? 0, 0), 1),
		patches: patches && patches.amount > 0 ? { ...noiseOf(patches, 3)!, to: patches.to } : undefined,
		ground: Math.min(Math.max(colors?.ground ?? 0, 0), 1),
		dry: colors?.dry && colors.dry.amount > 0 ? { to: colors.dry.to, amount: Math.min(colors.dry.amount, 1) } : undefined,
		tint: colors?.tint && !(colors.tint[0] === 1 && colors.tint[1] === 1 && colors.tint[2] === 1) ? rgbOf(colors.tint) : undefined,
		gradient: !!colors?.stops?.length,
		footFade: Math.min(Math.max(light?.footFade ?? 0, 0), 1),
		reach: Math.ceil(Math.max(thin?.cells ?? 0, shrink?.cells ?? 0))
	}
}

/**
 * A colour turned around the wheel of hues by `turn` (a whole turn 1) and made more or less colourful by `strength` (1 as
 * it is), its brightness kept: in YIQ, a turn of the colour's I and Q about its brightness. Into `out`
 *
 * @internal
 */
export function shiftColor(out: Float32Array, at: number, turn: number, strength: number): void {
	const r = out[at]
	const g = out[at + 1]
	const b = out[at + 2]
	const y = 0.299 * r + 0.587 * g + 0.114 * b
	let i = 0.596 * r - 0.274 * g - 0.322 * b
	let q = 0.211 * r - 0.523 * g + 0.312 * b
	if (turn !== 0) {
		const cos = Math.cos(turn * Math.PI * 2)
		const sin = Math.sin(turn * Math.PI * 2)
		const ti = i * cos - q * sin
		q = i * sin + q * cos
		i = ti
	}
	i *= strength
	q *= strength
	out[at] = Math.max(0, y + 0.956 * i + 0.621 * q)
	out[at + 1] = Math.max(0, y - 0.272 * i - 0.647 * q)
	out[at + 2] = Math.max(0, y - 1.106 * i + 1.703 * q)
}
