/**
 * The looks of the ground of a game worked out (`TerrainView.ts`' `groundLooks` and what it stands on, as they were):
 * its tiles' colours and textures by their index in the paint, the rock of its cliffs, its borders. Nothing here draws.
 */
import type { MapEnvironment, Registry } from '@v12-engine/engine'
import { isAddress } from '#client/client/assets'
import { GRASS, mix, type TileLook, tileColors } from '#client/client/groundColors'
import {
	adjusts,
	BLEND_DEPTH,
	type GroundAdjust,
	type GroundPattern,
	type PatternDef,
	type PatternMaker,
	type Seamless,
	TEXTURE_SIZE
} from '#client/client/groundTextures'
import { UNPAINTED, WATER_EDGE, type MapCliff } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'
import type {
	GroundCliffLooks,
	GroundLayerSource,
	GroundLookOptions,
	GroundLooks,
	GroundRepeat,
	GroundTransition,
	GroundWall,
	TileTexture
} from '#client/client/groundLooks'

/** The colour a border with water is made in, where it says none */
const SHORE: Rgb = [0.55, 0.5, 0.36]

/**
 * The look of cliff faces: a map's own (`MapEnvironment.cliff`) over the game's (`GameView.ground.cliff`), in the rock's
 * colour where neither says one. The game's alone where the map says nothing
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

/** How many cells a picture of the ground covers across, where its tile does not say (`TileLook.scale`) */
export const GROUND_REPEAT = 4

/** How far a border's texture reaches into the cells, when the transition does not say */
const TRANSITION_WIDTH = 0.6

/** The rock of cliff faces, when the game says nothing of it */
export const CLIFF: TileTexture = { pattern: 'rock', color: [0.5, 0.48, 0.45], seed: 17 }
/**
 * The unpainted ground, when the game says nothing of it: grass in grey, laid over the colours of slope and height.
 * Grey is half of white, so that the shader doubles it into light and shade about 1
 */
export const GROUND: TileTexture = { pattern: 'grass', color: [0.5, 0.5, 0.5], seed: 29 }

/** The seed a tile's pattern is made with: its id's, so a tile looks the same wherever it is drawn */
export const seedOf = (id: string) => [...id].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7)

/**
 * The looks of the ground of a game: its tiles' colours and textures, by their index in the paint (see `GroundLookOptions`)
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
 * A layer's repeat as the shader reads it: red, eighths of a cell across a picture (an eighth to 31); green, its turn
 * from 0 to 255 for a whole turn; blue, how deep its edge blends by height, 0..1 as 0..255; alpha, a tile's, the layer
 * of the walls of the cliffs it is on the top of (`wall`, `GroundWall`): 0, the cliffs' rock
 */
export function repeatTexel(repeat: GroundRepeat | undefined, wall = 0): [number, number, number, number] {
	const scale = repeat?.scale ?? GROUND_REPEAT
	const turn = (((repeat?.turn ?? 0) % 360) + 360) % 360
	const depth = Math.min(Math.max(repeat?.depth ?? BLEND_DEPTH, 0), 1)
	return [Math.min(Math.max(Math.round(scale * 8), 1), 255), Math.round((turn / 360) * 256) % 256, Math.round(depth * 255), wall]
}

/**
 * The side of the ground's textures a look asks for (`GroundLooks.textureSize`), as one there can be: a power of two
 * from 64 to 2048, the nearest; `TEXTURE_SIZE` when it says none
 */
export function textureSizeOf(asked: number | undefined): number {
	if (asked === undefined || !Number.isFinite(asked) || asked <= 0) return TEXTURE_SIZE
	return 2 ** Math.min(Math.max(Math.round(Math.log2(asked)), 6), 11)
}
