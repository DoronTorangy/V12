/**
 * The colours of a game's ground as a map's picture and the minimap draw it: the ground where nothing is painted, the
 * tiles' looks, water. No Babylon here: a picture of a map is drawn before any game is (the start screen's random map,
 * the editor's lists), and the ground's view (`TerrainView`) takes them from here
 */
import { type MapEnvironment, type Registry, smoothstep, type Terrain, WATER_DEEP } from '@v12-engine/engine'
import type { CliffShape } from './groundCliffShape'
import {
	adjustColor,
	type GroundAdjust,
	type GroundMix,
	type GroundPattern,
	type GroundRecipe,
	type PatternDef,
	type PatternMaker,
	type Seamless
} from './groundTextures'
import type { MapGroundLayer, WaterLook } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'

export const GRASS: Rgb = [0.36, 0.56, 0.24]
const GRASS_DRY: Rgb = [0.52, 0.58, 0.27]
export const DIRT: Rgb = [0.52, 0.41, 0.27]
export const ROCK: Rgb = [0.55, 0.53, 0.5]

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/**
 * How high the ground goes from lush to dry, in world units. Fixed, not the map's own highest: a river dug in or a
 * hill raised changes the colour of the ground there, and nowhere else
 */
export const DRY_HEIGHT = 12
/**
 * The colours of the ground where nothing is painted, by height and slope (`GameView.ground.colors`): lush low down,
 * dry up high, dirt on slopes, rock on the steepest, a bed under water. The client's grass and rock where it says none
 *
 * @beta
 */
export interface GroundColors {
	/** The colour of the grass low down; the client's when left out */
	lush?: Rgb
	/** The colour of dry ground up high; the client's when left out */
	dry?: Rgb
	/** The colour of slopes; the client's when left out */
	dirt?: Rgb
	/** The colour of the steepest ground; the client's when left out */
	rock?: Rgb
	/** Under water: a river's bed */
	bed?: Rgb
	/** How high the ground goes from lush to dry, in world units: 12 when left out */
	dryHeight?: number
}

/**
 * How the ground where nothing is painted is coloured: as `GroundColors` say, or by a function of the slope (in
 * radians) and the height (in world units) of a point
 *
 * @beta
 */
export type GroundColoring = GroundColors | ((slope: number, height: number) => Rgb)

/** The colour of unpainted ground at a slope and a height, as a coloring says, or the client's when none does */
export function groundColorOf(coloring?: GroundColoring): (slope: number, height: number) => Rgb {
	if (typeof coloring === 'function') return coloring
	const lush = coloring?.lush ?? GRASS
	const dry = coloring?.dry ?? GRASS_DRY
	const dirt = coloring?.dirt ?? DIRT
	const rock = coloring?.rock ?? ROCK
	const dryHeight = coloring?.dryHeight ?? DRY_HEIGHT
	return (slope, height) => {
		let color = mix(lush, dry, smoothstep(0.2, 0.7, height / dryHeight))
		color = mix(color, dirt, smoothstep(0.3, 0.55, slope))
		return mix(color, rock, smoothstep(0.55, 0.8, slope))
	}
}

/** Color of the ground for a slope (radians) and a height, in world units: as a coloring says, or the client's */
export function groundColor(slope: number, height: number, coloring?: GroundColoring): Rgb {
	return groundColorOf(coloring)(slope, height)
}

/**
 * What a tile of a game looks like (see `GameView.ground.tiles`)
 *
 * @beta
 */
export interface TileLook {
	/** Its colour: what the minimap draws it with, and its texture is on average */
	color: Rgb
	/**
	 * A picture of it that repeats over the ground, by its path in the `textures/` folder of the game's files (see
	 * `Assets`), or of the shared ones. Made in code, of `pattern` and `color`, when left out
	 */
	texture?: string
	/**
	 * What its texture made in code is a texture of: one of the client's patterns by name, one of the game's own by id
	 * (`GameView.ground.patterns`) or as it is (`PatternDef`), or pixels as the game makes them (`PatternMaker`). Plain noise
	 * when left out
	 */
	pattern?: GroundPattern | (string & {}) | PatternDef | PatternMaker
	/** How many cells its picture covers across, before it repeats: 4 when left out (`GROUND_REPEAT`) */
	scale?: number
	/** How its picture is turned on the ground, in degrees: not at all when left out */
	turn?: number
	/**
	 * How deep its edge with another tile blends by the pictures' heights, 0..1: small, a crisp, ragged edge, the higher
	 * picture over the lower (grass tufts over dirt); 1, a soft fade. `BLEND_DEPTH` (0.2) when left out
	 */
	blendDepth?: number
	/**
	 * A picture of how high its `texture` stands at each point, by its path in `textures/` as `texture` is: light is high
	 * (over its neighbour's), dark low. How light the texture itself is when left out; a pattern's own height
	 * (`PatternDef.height`) for one made in code
	 */
	height?: string
	/** How its picture is changed as it is drawn: tinted, brighter, of more contrast, more colourful (`GroundAdjust`) */
	adjust?: GroundAdjust
	/** Its picture made to repeat without a seam, where its edges do not meet (`Seamless`) */
	seamless?: Seamless
	/** What its texture made in code is made of, besides `pattern` and `color` (`GroundRecipe`): a second colour, specks... */
	recipe?: GroundRecipe
	/**
	 * Mixed of two other tiles, by id (the game's or a map's own), in patches of a noise (`GroundMix`): rocky grass, mud
	 * with puddles. Made of their pictures as they draw (their seams, adjustments), lying as this one does
	 */
	mix?: GroundMix & { first: string; second: string }
	/**
	 * Layers laid over its picture, in order: a pattern (the client's, or the game's own by id) or a picture, blended,
	 * as much as it says, where its mask says (`MapGroundLayer`). Its `adjust` goes over them all
	 */
	layers?: MapGroundLayer[]
	/**
	 * The walls of cliffs whose top is painted with it, where they are not the ground's rock (`GameView.ground.cliff`):
	 * a picture or a pattern in a colour, as large, adjusted and seamless as it says (`texture`, `pattern`, `color`,
	 * `scale`, `adjust`, `seamless`). Snow over ice-grey rock, sand over sandstone. A map's go over it (`MapCliff.tiles`)
	 */
	cliff?: TileLook
	/**
	 * How the walls of cliffs whose top is painted with it are shaped (`CliffShape`), over the game's
	 * (`GameView.ground.cliffShape`), field by field: columns under basalt, strata under sand; `false` smooth there. A
	 * map's go over it (`MapCliff.tiles`), and what a map paints over both (`MapCliff.looks`)
	 */
	cliffShape?: CliffShape | false
}

/**
 * The colour of a tile that has no look: the game names it, and neither it nor the client says what it looks like
 *
 * @internal
 */
export const UNKNOWN_TILE: Rgb = [0.75, 0.3, 0.7]

/**
 * The colour of each tile of a game, by its index in the paint (0, no paint, has none): the game's own look, the
 * client's for that id, or one that says there is none. `tileset` is the map's, for an editor, whose paint can hold
 * tiles the game does not have; the game's own list when left out
 *
 * @beta
 */
export function tileColors(registry: Registry, looks: Readonly<Record<string, TileLook>> = {}, tileset: readonly string[] = registry.tileIds): Rgb[] {
	return [
		GRASS,
		...tileset.map((id) => {
			const look = looks[id]
			// as it is drawn: adjusted
			return look ? adjustColor(look.color, look.adjust) : UNKNOWN_TILE
		})
	]
}

/**
 * The looks of a game's tiles with those of a map's own grounds (`MapEnvironment.tiles`): what the ground, the minimap
 * and the editor's palette draw the map's paint with
 *
 * @beta
 */
export function layMapTiles(looks: Readonly<Record<string, TileLook>> = {}, environment: MapEnvironment | undefined): Record<string, TileLook> {
	const own = environment?.tiles ?? []
	if (!own.length) return { ...looks }
	return {
		...looks,
		...Object.fromEntries(
			own.map((tile): [string, TileLook] => [
				tile.id,
				{
					color: tile.color,
					...(tile.texture && { texture: tile.texture }),
					...(tile.scale !== undefined && { scale: tile.scale }),
					...(tile.adjust && { adjust: tile.adjust }),
					...(tile.seamless && { seamless: tile.seamless }),
					...(tile.mix && { mix: tile.mix }),
					...(tile.layers?.length && { layers: tile.layers }),
					// made in code: its pattern, and what else it is made of
					...(tile.pattern && {
						pattern: tile.pattern.kind,
						recipe: {
							seed: tile.pattern.seed,
							second: tile.pattern.second,
							strength: tile.pattern.strength,
							speckles: tile.pattern.speckles,
							fineness: tile.pattern.fineness,
							params: tile.pattern.params
						}
					}),
					...(tile.turn !== undefined && { turn: tile.turn }),
					...(tile.blendDepth !== undefined && { blendDepth: tile.blendDepth }),
					...(tile.height && { height: tile.height })
				}
			])
		)
	}
}

export const WATER_SHALLOW_COLOR: Rgb = [0.28, 0.55, 0.62]
export const WATER_DEEP_COLOR: Rgb = [0.1, 0.24, 0.42]

/**
 * Color of a cell seen from high above, for maps: water (in the map's colours of it, where it says), paint, or what
 * the slope and height make of it (as the game colours its unpainted ground, where it says)
 */
export function cellColor(
	terrain: Terrain,
	cx: number,
	cz: number,
	height: number,
	colors: readonly Rgb[],
	looks: { ground?: GroundColoring; water?: WaterLook } = {}
): Rgb {
	const c = cz * terrain.width + cx
	const water = terrain.water[c]
	if (water) {
		const own = water === WATER_DEEP ? looks.water?.deep : looks.water?.shallow
		if (own) return [...own]
		return [...(water === WATER_DEEP ? WATER_DEEP_COLOR : WATER_SHALLOW_COLOR)]
	}
	const tile = terrain.tiles[c]
	return tile ? (colors[tile] ?? UNKNOWN_TILE) : groundColor(terrain.slopeAt(cx + 0.5, cz + 0.5), height, looks.ground)
}
