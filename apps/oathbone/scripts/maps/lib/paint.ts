/** The ground's paint, laid by fields: a tile frays into its neighbour where a field is soft, and patches of others lie in it */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import type { LandTile } from '../../../src/game/tiles'
import { GRASS } from '../../../src/game/plants'
import { along, both, ease, type Field, wander } from './fields'
import { keep } from './keep'
import { carve, eachCell, slopeAt } from './land'
import { path, tileIndex } from './map'
import { noise } from './noise'

/** Another tile in patches of the first: about `share` of it, `size` cells across */
export type Patches = [tile: LandTile, share: number, size?: number]

/** Where a soft field turns to yes or no for a cell: in tatters some cells across; the ground's own borders (`look/ground.ts`) do what is finer */
export function frayed(seed: number): (share: number, x: number, z: number) => boolean {
	const tatters = noise(seed, 3.5)
	return (share, x, z) => share > 0.02 && share >= 0.2 + tatters(x, z) * 0.6
}

/** Paints a tile where a field is, with patches of others in it */
export function paint(map: GameMap, field: Field, tile: LandTile, ...others: Patches[]): void {
	const seed = 100 + tileIndex(tile)
	const yes = frayed(seed)
	const spots = others.map(([other, share, size = 7], i) => {
		const spot = noise(seed + 7 + i * 13, size)
		return { index: tileIndex(other), in: (x: number, z: number) => spot(x, z) > 1 - share * 0.75 - 0.12 }
	})
	eachCell(map, (cell, x, z) => {
		if (!yes(field(x, z), x, z)) return
		map.tiles[cell] = spots.find((spot) => spot.in(x, z))?.index ?? tileIndex(tile)
	})
}

/** Paints by how steep the ground is: from `from` (its rise across a cell) on */
export function paintSteep(map: GameMap, field: Field, from: number, tile: LandTile, ...others: Patches[]): void {
	paint(
		map,
		both(field, (x, z) => ease(from - 0.12, from + 0.12, slopeAt(map, x, z))),
		tile,
		...others
	)
}

/** Grass, or another layer of small plants by its style (`GRASS`, `STYLE`), where a field is; none on water, steep rock or paths */
export function sow(map: GameMap, field: Field, style: number, options: { bare?: readonly LandTile[] } = {}): void {
	const values = ((map.cells ??= {})[GRASS] ??= new Uint8Array(map.width * map.depth))
	const bare = new Set((options.bare ?? ['path', 'saltFlags', 'planks', 'wetSand', 'ice', 'warmBasalt']).map(tileIndex))
	const yes = frayed(300 + style)
	eachCell(map, (cell, x, z) => {
		if (map.water[cell] || bare.has(map.tiles[cell]) || slopeAt(map, x, z) > 0.9) return
		if (yes(field(x, z), x, z)) values[cell] = style
	})
}

/** No small plants where a field is: a courtyard, a mine's mouth */
export function mow(map: GameMap, field: Field): void {
	const values = map.cells?.[GRASS]
	if (values)
		eachCell(map, (cell, x, z) => {
			if (field(x, z) > 0.4) values[cell] = 0
		})
}

export interface RoadOptions {
	/** The mission reads it by this name (`world.map.path`) */
	name?: string
	width?: number
	/** What it is worn to, with patches of others in it. A trodden path when left out */
	tile?: LandTile
	others?: Patches[]
	/** How far it wanders either side of its points, in cells */
	wander?: number
	/** The steepest it climbs */
	grade?: number
	seed?: number
}

/**
 * A road through the points: it wanders between them, is cut so that it can be walked, worn into the ground with
 * frayed sides, and nothing solid grows on it. Gives back its line, for what stands beside it (`placesAlong`)
 */
export function road(map: GameMap, points: readonly Vec2[], options: RoadOptions = {}): Vec2[] {
	const { width = 3.5, tile = 'path', others = [], grade = 0.32 } = options
	const line = wander(points, options.wander ?? 2.5, options.seed ?? 5)
	carve(map, line, { width: width + 1.5, grade })
	paint(map, along(line, width - 1.2, 2.2), tile, ...others)
	keep(map, along(line, width + 0.5, 0.5), 'open')
	if (options.name) path(map, options.name, line, width)
	return line
}
