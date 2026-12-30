/**
 * How a ground looks, made from the game's tiles and the map's environment: its layers' patterns and pictures, its
 * cliffs and walls, its water, the sizes of its pictures (`groundLooks`). Pure data and sums: the renderer's ground
 * (`lite/ground`) draws it
 */
import { loadTurn } from './turns'
import { errorFields, type Logger } from '@v12-engine/engine'
import { type MapEnvironment, type Registry, type Terrain } from '@v12-engine/engine'
import { type Assets, isAddress } from './assets'
import { DIRT, GRASS, type GroundColoring, mix, ROCK, type TileLook, tileColors } from './groundColors'
import type { GroundWorks, KeptFile } from './groundWorks'
import { type CliffShape } from './groundCliffShape'
import { type CliffStyleDef } from './cliffStyles'
import { type WaveShading } from './waterMaterial'
import { SHORE_REACH } from './waterField'
import {
	adjustPixels,
	adjusts,
	BLEND_DEPTH,
	type GroundAdjust,
	type GroundPattern,
	type PatternDef,
	type PatternMaker,
	type GroundLayerPixels,
	type GroundMix,
	type GroundRecipe,
	layGround,
	type Seamless,
	seamlessPixels,
	TEXTURE_SIZE,
	TILE_PATTERNS,
	withHeight
} from './groundTextures'
import { UNPAINTED, WATER_WAVES, type MapTransition, type WaterLook } from '#client/client/maps/looks'
import { WATER_EDGE, type MapCliff, type MapCliffLook, type MapGroundLayer } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'

/** The colour a border with water is made in, where it says none */
const SHORE: Rgb = [0.55, 0.5, 0.36]

/**
 * A layer of a ground as the ground makes it: its pattern found (the game's own by id) or its picture's address
 *
 * @beta
 */
export type GroundLayerSource = Omit<MapGroundLayer, 'pattern' | 'texture'> &
	({ pattern: string | PatternDef | PatternMaker; color: Rgb; seed: number; recipe?: GroundRecipe } | { file: string })

/**
 * The look of cliff faces: a map's own (`MapEnvironment.cliff`) over the game's (`GameView.ground.cliff`), in the rock's
 * colour where neither says one. The game's alone where the map says nothing
 *
 * @internal
 */
export function withMapCliff(cliff: TileLook | undefined, environment: MapEnvironment | undefined): TileLook | undefined {
	return cliffOver(cliff, environment?.cliff)
}

/** A map's look of cliff faces (`MapCliff`) over another's, field by field: the other where it says nothing */
function cliffOver(cliff: TileLook | undefined, own: MapCliff | undefined): TileLook | undefined {
	if (!own) return cliff
	return {
		color: own.color ?? cliff?.color ?? [0.5, 0.48, 0.45],
		...(own.texture ? { texture: own.texture } : cliff?.texture && !own.pattern ? { texture: cliff.texture } : {}),
		...(own.pattern ? { pattern: own.pattern } : cliff?.pattern ? { pattern: cliff.pattern } : {}),
		...((own.scale ?? cliff?.scale) !== undefined && { scale: own.scale ?? cliff?.scale }),
		...((own.adjust ?? cliff?.adjust) && { adjust: own.adjust ?? cliff?.adjust }),
		...((own.seamless ?? cliff?.seamless) && { seamless: own.seamless ?? cliff?.seamless })
	}
}

/**
 * How many cells a picture of the ground covers across, where its tile does not say (`TileLook.scale`)
 *
 * @beta
 */
export const GROUND_REPEAT = 4

/**
 * How a tile's picture lies on the ground (`TileLook.scale`, `turn`)
 *
 * @beta
 */
export interface GroundRepeat {
	/** Cells across one picture */
	scale: number
	/** Degrees */
	turn: number
	/** How deep its edge blends by height (`TileLook.blendDepth`): `BLEND_DEPTH` when left out */
	depth?: number
}

/**
 * Where the texture of a tile comes from: a file, or made in code (see `groundTexture`)
 *
 * @beta
 */
export type TileTexture = (
	| {
			file: string
			color: Rgb
			/** The file of its height (`TileLook.height`): how light the file is when there is none */
			height?: string
			/**
			 * The file of its normals (`<texture>_n.png` beside it, where it is known to be there): made from its height when
			 * there is none, where the ground is lit by them (`GroundLooks.relief`)
			 */
			normal?: string
	  }
	| { pattern: string | PatternDef | PatternMaker; color: Rgb; seed: number; recipe?: GroundRecipe }
	/** Mixed of two tiles' textures, by their index in the paint (0 for one there is none of: its colour then) */
	| { mix: GroundMix & { first: number; second: number }; color: Rgb }
) & {
	/** How its pixels are changed as they are drawn (`TileLook.adjust`) */
	adjust?: GroundAdjust
	/** Its picture made to repeat without a seam (`TileLook.seamless`) */
	seamless?: Seamless
	/** Layers laid over its picture, before it is adjusted (`TileLook.layers`) */
	layers?: GroundLayerSource[]
}

/**
 * What the ground is drawn with: the colour of each tile and its texture, by the tile's index in the paint
 *
 * @beta
 */
export interface GroundLooks {
	/** The first, index 0, is no paint */
	colors: Rgb[]
	/** The first is the texture of tile 1 */
	textures: TileTexture[]
	/** How each tile's picture lies on the ground, by the same index as `textures`: as large and as turned as it says */
	repeats?: GroundRepeat[]
	/** The rock of cliff faces. The client's when left out */
	cliff?: TileTexture
	/** How large the rock's picture is on a face, where its look says (`TileLook.scale`) */
	cliffRepeat?: GroundRepeat
	/** The walls of cliffs of their own, by the tile on the top (`TileLook.cliff`, `MapCliff.tiles`): the rock's elsewhere */
	walls?: GroundWall[]
	/**
	 * The pictures of the looks painted on walls (`MapCliffLook.rock`), by the look's id: the first 15, over the walls'
	 * own where they are painted
	 */
	lookWalls?: { id: number; texture: TileTexture; repeat?: GroundRepeat }[]
	/** How deep the unpainted ground's edge blends by height, where its look says (`TileLook.blendDepth`) */
	groundRepeat?: GroundRepeat
	/**
	 * The ground where there is no paint: a file drawn as it is, or a pattern made in grey and laid over the colours of
	 * its slope and height. Grass laid over them when left out
	 */
	ground?: TileTexture
	/** Textures along the borders of two tiles, by their index in the paint (0 is no paint) */
	transitions?: GroundTransition[]
	/** The colours of unpainted ground by height and slope (`GameView.ground.colors`): the client's grass and rock when left out */
	natural?: GroundColoring
	/**
	 * The side of every texture of the ground, in pixels (`GameView.ground.textureSize`): `TEXTURE_SIZE` (256) when left
	 * out. A power of two from 64 to 2048 (another is taken to the nearest)
	 */
	textureSize?: number
	/**
	 * How deep the pictures of the ground stand out as it is lit (`GameView.ground.relief`): each layer's normals, from its
	 * file's normal map (`<texture>_n.png`) or its height (`heightNormals`), tilt the ground's. 0 or left out: flat, and
	 * nothing more is sampled
	 */
	relief?: number
	/** How the borders between two tiles run (`GameView.ground.borders`, `GroundBorders`) */
	borders?: GroundBorders
	/**
	 * How steep a slope that is no cliff is where it begins to be drawn as a wall, and where it is one, in degrees
	 * (`GameView.ground.steep`): 55 and 70 when left out
	 */
	steep?: readonly [from: number, to: number]
	/** A tint over many cells that breaks the pictures' repeats (`GameView.ground.tint`, `GroundTint`): none when left out */
	tint?: GroundTint
	/**
	 * The walls of cliffs drawn shaped (`GameView.ground.cliffShape`, `CliffShape`): finer than the grid, curved, rough and
	 * rounded at their corners. The grid's two triangles a cell when left out
	 */
	cliffShape?: CliffShape
	/** The game's own styles of the walls of cliffs, by id (`GameView.ground.cliffStyles`), over the client's (`CLIFF_STYLES`) */
	cliffStyles?: Readonly<Record<string, CliffStyleDef>>
	/**
	 * Walls of cliffs shaped their own ways, each over `cliffShape` field by field: by the tile on their top, and by
	 * looks painted on the map. The walls are drawn shaped where any is, `cliffShape` or not
	 */
	cliffLooks?: GroundCliffLooks
}

/**
 * Walls of cliffs shaped their own ways (`GroundLooks.cliffLooks`), each over the ground's shape (`cliffShape`): `false`
 * smooth, with no rocks
 *
 * @beta
 */
export interface GroundCliffLooks {
	/** By the tile on their top, by its index in the paint (`TileLook.cliffShape`, `MapCliff.tiles`) */
	tiles?: readonly (CliffShape | false | undefined)[]
	/** By the value painted in the map's layer `CLIFF_LOOKS_LAYER` (`MapCliff.looks`), over a tile's */
	painted?: Readonly<Record<number, CliffShape | false>>
}

/**
 * How the borders between two tiles run (`GameView.ground.borders`). A map is painted a cell at a time; these keep the
 * cells out of the picture
 *
 * @beta
 */
export interface GroundBorders {
	/** How far a border wanders from the cells it was painted along, in cells, in bends some two cells long: 0.8 when left out */
	wander?: number
	/** How far it breaks up in small tatters on top of that, in cells: 0, none, when left out */
	ragged?: number
	/**
	 * Whether the steps of a slanting border are rounded to a line: each point reads the nine cells around it in place of
	 * four (reads of the map's cells alone: no picture is sampled more often). No when left out
	 */
	round?: boolean
}

/**
 * A tint laid over the ground across many cells (`GameView.ground.tint`): the ground multiplied by `low` where a large,
 * slow noise is low and by `high` where it is high, so a picture repeated over a field is drier here and greener there,
 * as a real field is. Each as the client has it where left out
 *
 * @beta
 */
export interface GroundTint {
	/** How much of it: 0 none, 1 all of it. 1 when left out */
	amount?: number
	/** How many cells a patch of it is across, about: 24 when left out */
	size?: number
	/** What the ground is multiplied by where the noise is low: white leaves it as it is. A drier, darker yellow when left out */
	low?: Rgb
	/** What it is multiplied by where the noise is high. A lighter green when left out */
	high?: Rgb
}

/**
 * The walls of the cliffs whose top is painted with a tile, as the ground is drawn with them (`TileLook.cliff`)
 *
 * @beta
 */
export interface GroundWall {
	/** The tile on the top, by its index in the paint */
	tile: number
	/** Their picture: a file, or a pattern made in code in a colour */
	texture: TileTexture
	/** How large its picture is on a face, where its look says (`TileLook.scale`) */
	repeat?: GroundRepeat
}

/** A texture along the border of two tiles, as the ground is drawn with it (see `MapTransition`) */
export interface GroundTransition {
	between: [number, number]
	texture: TileTexture
	/** 0..1 of the way to the middles of the cells either side */
	width: number
	/** How its picture lies on the ground, where it says (`MapTransition.scale`, `turn`) */
	repeat?: GroundRepeat
}

/** How far a border's texture reaches into the cells, when the transition does not say */
const TRANSITION_WIDTH = 0.6

/** What the ground looks like where there is no paint, in the looks of a game (see `groundLooks`) */
export interface GroundLookOptions {
	/** The looks of the game's tiles, by id (`GameView.ground.tiles`) */
	looks?: Readonly<Record<string, TileLook>>
	/**
	 * The map's tiles, for an editor, whose paint can hold tiles the game does not have. The game's own when left out
	 */
	tileset?: readonly string[]
	/** Where texture files are found: their URLs are kept, and loaded when the ground is drawn */
	assets?: Assets
	/** The rock of cliff faces: the game's (`GameView.ground.cliff`), or the client's */
	cliff?: TileLook
	/**
	 * The map's walls of cliffs by the tile on their top (`MapCliff.tiles`), over the tiles' own (`TileLook.cliff`), or
	 * over `cliff` for a tile with none
	 */
	cliffs?: Readonly<Record<string, MapCliff>>
	/** The colours of unpainted ground (`GameView.ground.colors`), or the client's grass and rock */
	natural?: GroundColoring
	/** The ground where there is no paint: the game's (`GameView.ground.ground`), or grass over the colours of slope and height */
	ground?: Partial<TileLook>
	/**
	 * Textures along the borders of tiles: the game's (`GameView.ground.transitions`), then the map's (`MapEnvironment`). A
	 * later one for the same two tiles goes over an earlier one
	 */
	transitions?: readonly MapTransition[]
	/** The game's own patterns (`GameView.ground.patterns`): what a look's or a map's ground's pattern named by id is */
	patterns?: Readonly<Record<string, PatternDef>>
	/** The side of the ground's textures in pixels (`GameView.ground.textureSize`): `TEXTURE_SIZE` when left out */
	textureSize?: number
	/** How deep the ground's pictures stand out as it is lit (`GameView.ground.relief`): flat when left out */
	relief?: number
	/** How the borders between two tiles run (`GameView.ground.borders`) */
	borders?: GroundBorders
	/** From how steep a slope is drawn as a wall (`GameView.ground.steep`) */
	steep?: readonly [from: number, to: number]
	/** A tint over many cells that breaks the pictures' repeats (`GameView.ground.tint`): none when left out */
	tint?: GroundTint
	/** The walls of cliffs drawn shaped (`GameView.ground.cliffShape`): the grid's when left out */
	cliffShape?: CliffShape
	/** The game's own styles of the walls of cliffs, by id (`GameView.ground.cliffStyles`), over the client's (`CLIFF_STYLES`) */
	cliffStyles?: Readonly<Record<string, CliffStyleDef>>
	/** The map's looks of the walls painted where they are (`MapCliff.looks`) */
	cliffLooks?: readonly MapCliffLook[]
}

/** A box of the terrain's vertices: its first corner, and how many across. What a list by vertex of a part is indexed by */
interface VertexBox {
	x0: number
	z0: number
	width: number
}

/** The rock of cliff faces, when the game says nothing of it */
const CLIFF: TileTexture = { pattern: 'rock', color: [0.5, 0.48, 0.45], seed: 17 }

/** A number of a tile's id, for its texture made in code: two tiles of one pattern look apart */
/**
 * The seed a tile's pattern is made with: its id's, so a tile looks the same wherever it is drawn (the editor's swatch too)
 *
 * @beta
 */
export const seedOf = (id: string) => [...id].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7)

/**
 * The looks of the ground of a game: its tiles' colours and textures, by their index in the paint (see `GroundLookOptions`)
 *
 * @beta
 */
export function groundLooks(registry: Registry, options: GroundLookOptions = {}): GroundLooks {
	const { looks = {}, tileset = registry.tileIds, assets, cliff: cliffLook, ground: groundLook, patterns = {} } = options
	const colors = tileColors(registry, looks, tileset)
	// a picture's normal map, where it is known to be beside it (`<texture>_n.png`)
	const normalOf = (texture: string): { normal?: string } => {
		const path = texture.replace(/(\.[^./]+)?$/, '_n.png')
		return assets && !isAddress(texture) && assets.hasTexture(path) ? { normal: assets.textureUrl(path) } : {}
	}
	// a pattern named by id is the game's own where it has one, the client's otherwise
	const named = (pattern: string | PatternDef | PatternMaker | undefined, fallback: GroundPattern) =>
		pattern === undefined ? fallback : typeof pattern === 'string' ? (patterns[pattern] ?? pattern) : pattern
	// a look's layers as the ground makes them: a pattern found, a picture's address; a picture with nowhere to be found is left out
	const layersOf = (look: TileLook | undefined): { layers?: GroundLayerSource[] } => {
		const layers = (look?.layers ?? []).flatMap((layer): GroundLayerSource[] => {
			const { pattern, texture, ...how } = layer
			if (texture) return assets ? [{ ...how, file: assets.textureUrl(texture) }] : []
			if (!pattern) return []
			const params = pattern.params && Object.keys(pattern.params).length ? { recipe: { params: pattern.params } } : {}
			return [{ ...how, pattern: named(pattern.kind, 'plain'), color: pattern.color, seed: pattern.seed ?? 1, ...params }]
		})
		return layers.length ? { layers } : {}
	}
	const textures = tileset.map((id, i): TileTexture => ({ ...textureOf(id, i), ...layersOf(looks[id]) }))
	function textureOf(id: string, i: number): TileTexture {
		const look = looks[id]
		const color = colors[i + 1]
		// the colour is the adjusted one already (`tileColors`): a pattern is made in the colour as it was
		const adjust = adjusts(look?.adjust) ? { adjust: look.adjust } : {}
		if (look?.mix) {
			const { first, second, ...mix } = look.mix
			return { mix: { ...mix, first: tileset.indexOf(first) + 1, second: tileset.indexOf(second) + 1 }, color, ...adjust }
		}
		if (look?.texture && assets)
			return {
				file: assets.textureUrl(look.texture),
				color,
				...(look.height && { height: assets.textureUrl(look.height) }),
				...normalOf(look.texture),
				...adjust,
				...(look.seamless && { seamless: look.seamless })
			}
		return {
			pattern: named(look?.pattern, 'plain'),
			color: look?.color ?? color,
			seed: seedOf(id),
			...(look?.recipe && { recipe: look.recipe }),
			...adjust
		}
	}
	const repeats = tileset.map((id): GroundRepeat => {
		const look = looks[id]
		return { scale: look?.scale ?? GROUND_REPEAT, turn: look?.turn ?? 0, ...(look?.blendDepth !== undefined && { depth: look.blendDepth }) }
	})
	// what a look says of its picture beyond where it is: adjusted, seamless
	const finish = (look: { adjust?: GroundAdjust; seamless?: Seamless }) => ({
		...(adjusts(look.adjust) && { adjust: look.adjust }),
		...(look.seamless && { seamless: look.seamless })
	})
	const rockOf = (look: TileLook): TileTexture =>
		look.texture && assets
			? { file: assets.textureUrl(look.texture), color: look.color, ...normalOf(look.texture), ...finish(look) }
			: { pattern: named(look.pattern, 'rock'), color: look.color, seed: 17, ...finish(look) }
	const cliff = cliffLook && rockOf(cliffLook)
	// the walls of the tiles that have their own: the map's over the tile's, or over the ground's rock
	const walls = tileset.flatMap((id, i): GroundWall[] => {
		const own = looks[id]?.cliff
		const map = options.cliffs?.[id]
		const look = own || map ? cliffOver(own ?? cliffLook ?? { color: CLIFF.color }, map) : undefined
		if (!look) return []
		return [{ tile: i + 1, texture: rockOf(look), ...(look.scale !== undefined && { repeat: { scale: look.scale, turn: 0 } }) }]
	})
	const ground: TileTexture | undefined = groundLook
		? groundLook.texture && assets
			? {
					file: assets.textureUrl(groundLook.texture),
					color: groundLook.color ?? GRASS,
					...(groundLook.height && { height: assets.textureUrl(groundLook.height) }),
					...normalOf(groundLook.texture)
				}
			: { pattern: named(groundLook.pattern, 'grass'), color: [0.5, 0.5, 0.5], seed: 29 }
		: undefined
	// the borders, by the tiles' index in the paint; one between tiles the map has none of is left out
	// water is the one past the last tile
	const index = (id: string) => (id === UNPAINTED ? 0 : id === WATER_EDGE ? tileset.length + 1 : tileset.indexOf(id) + 1 || -1)
	const pairs = new Map<string, GroundTransition>()
	for (const transition of options.transitions ?? []) {
		const [a, b] = transition.between.map(index)
		if (a < 0 || b < 0 || a === b) continue
		const between = [a, b].sort((x, y) => x - y) as [number, number]
		const color = transition.color ?? mix(colors[a] ?? SHORE, colors[b] ?? SHORE, 0.5)
		const texture: TileTexture =
			transition.texture && assets
				? { file: assets.textureUrl(transition.texture), color, ...finish(transition) }
				: {
						pattern: named(transition.pattern, 'dirt'),
						color,
						seed: seedOf(transition.between.join('|')),
						...finish(transition)
					}
		const repeat =
			transition.scale !== undefined || transition.turn ? { scale: transition.scale ?? GROUND_REPEAT, turn: transition.turn ?? 0 } : undefined
		pairs.set(between.join(), { between, texture, width: transition.width ?? TRANSITION_WIDTH, ...(repeat && { repeat }) })
	}
	const transitions = [...pairs.values()]
	// the pictures of the looks painted on walls with their own: over the map's rock
	const lookWalls = (options.cliffLooks ?? [])
		.filter((look) => look.rock && (look.rock.texture || look.rock.pattern || look.rock.color))
		.slice(0, 15)
		.map((look) => {
			const rock = cliffOver(cliffLook ?? { color: CLIFF.color }, look.rock)!
			return { id: look.id, texture: rockOf(rock), ...(rock.scale !== undefined && { repeat: { scale: rock.scale, turn: 0 } }) }
		})
	// the walls' own shapes: by the tile on the top, the map's over the tile's; and those painted
	const tileShapes = tileset.map((id) => {
		const map = options.cliffs?.[id]?.shape
		return map !== undefined ? map : looks[id]?.cliffShape
	})
	const painted = options.cliffLooks?.length ? Object.fromEntries(options.cliffLooks.map((look) => [look.id, look.shape])) : undefined
	const cliffLooks: GroundCliffLooks | undefined =
		tileShapes.some((shape) => shape !== undefined) || painted
			? { ...(tileShapes.some((shape) => shape !== undefined) && { tiles: [undefined, ...tileShapes] }), ...(painted && { painted }) }
			: undefined
	return {
		colors,
		textures,
		...(repeats.some((repeat) => repeat.scale !== GROUND_REPEAT || repeat.turn || repeat.depth !== undefined) && { repeats }),
		...(cliff && { cliff }),
		...(cliffLook?.scale !== undefined && { cliffRepeat: { scale: cliffLook.scale, turn: 0 } }),
		...(walls.length && { walls }),
		...(groundLook?.blendDepth !== undefined && { groundRepeat: { scale: GROUND_REPEAT, turn: 0, depth: groundLook.blendDepth } }),
		...(ground && { ground }),
		...(transitions.length && { transitions }),
		...(options.natural && { natural: options.natural }),
		...(options.textureSize !== undefined && { textureSize: options.textureSize }),
		...(options.relief !== undefined && { relief: options.relief }),
		...(options.borders && { borders: options.borders }),
		...(options.steep && { steep: options.steep }),
		...(options.tint && { tint: options.tint }),
		...(options.cliffShape && { cliffShape: options.cliffShape }),
		...(options.cliffStyles && { cliffStyles: options.cliffStyles }),
		...(cliffLooks && { cliffLooks }),
		...(lookWalls.length && { lookWalls })
	}
}

/**
 * A preset of the ground drawn sharper (`GameView.ground`): its textures 1024 pixels across (`textureSize`), lit by their
 * normals (`relief`), a tint over many cells that breaks their repeats (`tint`, the client's), the walls of cliffs
 * shaped as the client shapes them (`cliffShape`). Nothing the
 * client lays on a game by itself: a game takes it where it wants it (`ground: { ...SHARP_GROUND, tiles }`), and any
 * part of it over
 *
 * @beta
 */
export const SHARP_GROUND: Readonly<Pick<GroundLooks, 'textureSize' | 'relief' | 'tint' | 'cliffShape'>> = {
	textureSize: 1024,
	relief: 1,
	tint: { amount: 1 },
	cliffShape: {}
}

/**
 * A preset of looks for tiles named so: grass, dark grass, dirt, road, sand, rock, snow, each a texture made in code.
 * Nothing the client lays on a game by itself: a game takes it where it wants it (`tiles: { ...TILE_LOOKS, ...own }`)
 *
 * @beta
 */
export const TILE_LOOKS: Readonly<Record<string, TileLook>> = {
	grass: { color: [0.33, 0.55, 0.22], pattern: TILE_PATTERNS.grass },
	darkGrass: { color: [0.22, 0.4, 0.17], pattern: TILE_PATTERNS.darkGrass },
	dirt: { color: DIRT, pattern: TILE_PATTERNS.dirt },
	road: { color: [0.62, 0.55, 0.43], pattern: TILE_PATTERNS.road },
	sand: { color: [0.8, 0.72, 0.5], pattern: TILE_PATTERNS.sand },
	rock: { color: ROCK, pattern: TILE_PATTERNS.rock },
	snow: { color: [0.9, 0.92, 0.95], pattern: TILE_PATTERNS.snow }
}

/** A kept texture adjusted as a look says: a copy, as the kept one is another's too */
const adjusted = (pixels: Uint8Array, adjust: GroundAdjust | undefined): Uint8Array =>
	adjusts(adjust) ? adjustPixels(pixels.slice(), adjust) : pixels

/**
 * A layer's repeat as the shader reads it: red, eighths of a cell across a picture (an eighth to 31); green, its turn
 * from 0 to 255 for a whole turn; blue, how deep its edge blends by height, 0..1 as 0..255; alpha, a tile's, the layer
 * of the walls of the cliffs it is on the top of (`wall`, `GroundWall`): 0, the cliffs' rock
 *
 * @internal
 */
export function repeatTexel(repeat: GroundRepeat | undefined, wall = 0): [number, number, number, number] {
	const scale = repeat?.scale ?? GROUND_REPEAT
	const turn = (((repeat?.turn ?? 0) % 360) + 360) % 360
	const depth = Math.min(Math.max(repeat?.depth ?? BLEND_DEPTH, 0), 1)
	return [Math.min(Math.max(Math.round(scale * 8), 1), 255), Math.round((turn / 360) * 256) % 256, Math.round(depth * 255), wall]
}

/** A patch of the ground, in cells: its corners are vertices */
export interface GroundPatch {
	x: number
	z: number
	width: number
	depth: number
}

/** The waves as the shader takes them, from the look's (`WaterWaves`) over the client's (`WATER_WAVES`): none when off */
export function wavesOf(look: WaterLook): WaveShading | undefined {
	const waves = { ...WATER_WAVES, ...look.waves }
	if (!waves.on || !(waves.strength > 0)) return undefined
	return {
		strength: Math.min(waves.strength, 1),
		length: Math.max(waves.length, 0.5),
		speed: waves.speed,
		reach: Math.min(Math.max(waves.reach, 1), SHORE_REACH),
		foam: waves.foam
	}
}

/** How many times the heights of the water are blurred for its normals, a cell each way each time */
const WATER_SMOOTHING = 2

/**
 * Which way the water faces at each of its vertices: from its heights blurred a little, so that water over raised or
 * uneven ground catches the light as one surface, not as a grid of flat cells. Only the light: the water stays as high
 * as it is. `vertexOf` is the water's vertex at each vertex of the terrain, -1 where there is none
 */
export function waterNormals(
	terrain: Terrain,
	vertexOf: Int32Array,
	count: number,
	into?: { normals: Float32Array; x0: number; z0: number; x1: number; z1: number },
	box: VertexBox = { x0: 0, z0: 0, width: terrain.vertsX }
): Float32Array {
	const { vertsX, vertsZ, waterHeights } = terrain
	const region = into ?? { x0: box.x0, z0: box.z0, x1: box.x0 + box.width - 1, z1: box.z0 + vertexOf.length / box.width - 1 }
	// the heights blurred in a box round the region, as far out as the blur reaches it: the same as all of them blurred
	const margin = WATER_SMOOTHING + 1
	const bx0 = Math.max(region.x0 - margin, 0)
	const bz0 = Math.max(region.z0 - margin, 0)
	const bx1 = Math.min(region.x1 + margin, vertsX - 1)
	const bz1 = Math.min(region.z1 + margin, vertsZ - 1)
	const bw = bx1 - bx0 + 1
	const bd = bz1 - bz0 + 1
	let heights = new Float32Array(bw * bd)
	for (let iz = 0; iz < bd; iz++) for (let ix = 0; ix < bw; ix++) heights[iz * bw + ix] = waterHeights[(iz + bz0) * vertsX + ix + bx0]
	for (let pass = 0; pass < WATER_SMOOTHING; pass++) {
		const blurred = new Float32Array(heights.length)
		for (let iz = 0; iz < bd; iz++) {
			for (let ix = 0; ix < bw; ix++) {
				let sum = 0
				let n = 0
				for (let z = Math.max(iz - 1, 0); z <= Math.min(iz + 1, bd - 1); z++)
					for (let x = Math.max(ix - 1, 0); x <= Math.min(ix + 1, bw - 1); x++) {
						sum += heights[z * bw + x]
						n++
					}
				blurred[iz * bw + ix] = sum / n
			}
		}
		heights = blurred
	}
	const normals = into?.normals ?? new Float32Array(count * 3)
	const at = (ix: number, iz: number) => heights[(Math.min(Math.max(iz, bz0), bz1) - bz0) * bw + Math.min(Math.max(ix, bx0), bx1) - bx0]
	for (let iz = region.z0; iz <= region.z1; iz++) {
		for (let ix = region.x0; ix <= region.x1; ix++) {
			const i = vertexOf[(iz - box.z0) * box.width + ix - box.x0]
			if (i < 0) continue
			const nx = -(at(ix + 1, iz) - at(ix - 1, iz)) / 2
			const nz = -(at(ix, iz + 1) - at(ix, iz - 1)) / 2
			const length = Math.hypot(nx, 1, nz)
			normals[i * 3] = nx / length
			normals[i * 3 + 1] = 1 / length
			normals[i * 3 + 2] = nz / length
		}
	}
	return normals
}

function flat(color: Rgb, size = TEXTURE_SIZE): Uint8Array {
	const pixels = new Uint8Array(size * size * 4)
	for (let i = 0; i < pixels.length; i += 4) {
		pixels[i] = Math.round(color[0] * 255)
		pixels[i + 1] = Math.round(color[1] * 255)
		pixels[i + 2] = Math.round(color[2] * 255)
		pixels[i + 3] = 255
	}
	return pixels
}

/** The pixels of a picture, at the size of a texture of the ground */
/**
 * A tile's texture as the ground draws it, by itself: made in code, or its file loaded, its seams and adjustments
 * done, by the app's ground works (`ClientRuntime.ground`). A mix is its colour here: what it is mixed of is the
 * ground's to find (`mixPixels`)
 *
 * @beta
 */
export async function texturePixels(texture: TileTexture, ground: GroundWorks, size = TEXTURE_SIZE): Promise<Uint8Array> {
	const base =
		'pattern' in texture
			? await ground.pixels(texture.pattern, texture.color, texture.seed, size, texture.recipe)
			: 'file' in texture
				? seamlessPixels(await loadWithHeight(texture.file, texture.height, undefined, size), size, texture.seamless)
				: flat(texture.color, size)
	return adjusted(texture.layers ? await layeredPixels(base, texture.layers, ground, size) : base, texture.adjust)
}

/**
 * A ground's picture with its layers laid over it (`TileLook.layers`, `MapGroundLayer`), as a new array: each layer's
 * own picture made (kept, or in the ground worker: `ground`, the app's) or loaded, then laid. A layer whose picture
 * does not load is left out
 *
 * @beta
 */
export async function layeredPixels(
	base: Uint8Array,
	layers: readonly GroundLayerSource[],
	ground: GroundWorks,
	size = TEXTURE_SIZE
): Promise<Uint8Array> {
	const made = await Promise.all(
		layers.map(async (layer): Promise<GroundLayerPixels | undefined> => {
			const { blend, amount, mask, repeat } = layer
			try {
				const pixels =
					'file' in layer
						? withHeight(seamlessPixels(await loadPixels(layer.file, size), size, undefined))
						: await ground.pixels(layer.pattern, layer.color, layer.seed, size, layer.recipe)
				return { pixels, blend, amount, mask, repeat }
			} catch {
				return undefined
			}
		})
	)
	return layGround(
		base,
		made.filter((layer): layer is GroundLayerPixels => !!layer),
		size
	)
}

/**
 * A tile's picture with its height in its alpha (`withHeight`): how light its own picture of it is (`height`), or how
 * light it is where it has none or that does not load
 */
async function loadWithHeight(url: string, height: string | undefined, log?: Logger, size = TEXTURE_SIZE): Promise<Uint8Array> {
	return (await loadFile(url, height, size, undefined, log)).pixels
}

/**
 * A ground's file loaded: a tile's picture with its height in its alpha (`loadWithHeight`: its `height` picture's, or
 * its own lightness), a border's as it is (`height` false). Where the files fetched are the ones `kept` was made of,
 * `kept` itself, nothing decoded again
 */
async function loadFile(url: string, height: string | undefined | false, size: number, kept?: KeptFile, log?: Logger): Promise<KeptFile> {
	const sources = await Promise.all([
		fetchBytes(url),
		height
			? fetchBytes(height).catch((error) => {
					log?.warn('assets', `the height ${height} did not load: its tile stands as light as its picture is`, {
						texture: height,
						error: errorFields(error)
					})
					return undefined
				})
			: undefined
	])
	if (kept && kept.sources.length === sources.length && kept.sources.every((source, i) => sameBytes(source, sources[i]))) return kept
	const [pixels, heights] = await Promise.all([
		decodePixels(sources[0], size),
		sources[1] &&
			decodePixels(sources[1], size).catch((error) => {
				log?.warn('assets', `the height ${height} did not load: its tile stands as light as its picture is`, {
					texture: height,
					error: errorFields(error)
				})
				return undefined
			})
	])
	return { pixels: height === false ? pixels : withHeight(pixels, heights), sources }
}

/** Whether two files fetched are the same bytes (or both none) */
function sameBytes(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
	if (!a || !b) return a === b
	if (a.length !== b.length) return false
	// (a fetch's bytes start on a word: four at a time)
	let from = 0
	if (a.byteOffset % 4 === 0 && b.byteOffset % 4 === 0) {
		const words = a.length >> 2
		const x = new Uint32Array(a.buffer, a.byteOffset, words)
		const y = new Uint32Array(b.buffer, b.byteOffset, words)
		for (let i = 0; i < words; i++) if (x[i] !== y[i]) return false
		from = words << 2
	}
	for (let i = from; i < a.length; i++) if (a[i] !== b[i]) return false
	return true
}

async function loadPixels(url: string, size = TEXTURE_SIZE): Promise<Uint8Array> {
	return decodePixels(await fetchBytes(url), size)
}

/** A file's bytes, as fetched */
async function fetchBytes(url: string): Promise<Uint8Array> {
	const response = await fetch(url)
	if (!response.ok) throw new Error(`${url} is not there`)
	return new Uint8Array(await response.arrayBuffer())
}

/** A picture's pixels from its file's bytes, `size` across */
async function decodePixels(bytes: Uint8Array, size: number): Promise<Uint8Array> {
	const image = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]), {
		resizeWidth: size,
		resizeHeight: size,
		resizeQuality: 'high'
	})
	await loadTurn()
	const canvas = new OffscreenCanvas(size, size)
	// (read back at once: painted in the page's memory, not on the card)
	const context = canvas.getContext('2d', { willReadFrequently: true })!
	context.drawImage(image, 0, 0)
	image.close?.()
	return new Uint8Array(context.getImageData(0, 0, size, size).data.buffer)
}

/**
 * The side of the ground's textures a look asks for (`GroundLooks.textureSize`), as one there can be: a power of two
 * from 64 to 2048, the nearest; `TEXTURE_SIZE` when it says none
 *
 * @beta
 */
export function textureSizeOf(asked: number | undefined): number {
	if (asked === undefined || !Number.isFinite(asked) || asked <= 0) return TEXTURE_SIZE
	return 2 ** Math.min(Math.max(Math.round(Math.log2(asked)), 6), 11)
}
