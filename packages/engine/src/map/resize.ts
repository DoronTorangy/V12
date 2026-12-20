/*
 * A map grown or cut on its sides (design review E8a: `map.ts` in parts)
 */
import type { AreaShape } from '../areas'
import { clamp, type Vec2 } from '../math'
import { cloneMap } from './file'
import { fieldsOf } from './schema'
import type { MapThing } from '../mapFields'
import { type GameMap, type MapRegion, MAX_MAP_SIZE, MIN_MAP_SIZE } from './types'

/**
 * How many cells a map gains on each side, or loses where it is less than 0 (see `resizeMap`)
 *
 * @beta
 */
export interface MapSides {
	/** Towards x 0, and towards x of the width */
	left: number
	/** Cells gained on the right, towards x of the width; less than 0 cuts them */
	right: number
	/** Towards z 0, and towards z of the depth */
	top: number
	/** Cells gained on the bottom, towards z of the depth; less than 0 cuts them */
	bottom: number
}

/**
 * How a map is being grown or cut (`resizeMap`), for what moves along with it: where a place goes, whether it is
 * still on the map, and a shape moved and cut to the map
 *
 * @beta
 */
export interface MapResize {
	/** The sides the map is grown or cut on */
	readonly sides: MapSides
	/** The new size, in cells */
	readonly width: number
	/** The new depth of the map in cells */
	readonly depth: number
	/** A place where it is on the grown map (the old place, moved by the cells gained on the left and the top) */
	moved<P extends Vec2>(place: P): P
	/** Whether a place is on the grown map */
	on(place: Vec2): boolean
	/** A place kept on the grown map: at its edge where it is past it */
	inside<P extends Vec2>(place: P): P
	/** A shape moved: a circle while its middle is on the map, what is left of a rectangle on it; none when it is gone */
	shape<S extends AreaShape>(shape: S): S | undefined
}

/**
 * What moves along with a map grown or cut, of what others than the engine keep with it (`resizeMap`): the client's
 * looks under `map.environment` (`mapLooksResizer` of `@v12-engine/client`), the editor's own. Changes the copy it is
 * given, as `resizeMap` hands it on
 *
 * @beta
 */
export type MapResizer = (map: GameMap, resize: MapResize) => void

/**
 * A map grown or cut on any side: the ground, cliffs, water and paint go on as they were at the old edge where it
 * grows; everything on it moves along, and what is no longer on the map is gone. The map itself is left as it was.
 * What the engine keeps moves (objects, camps, regions, points, paths, doodads, cameras, the players' starts, the bounds,
 * the game's own kinds' things in `data`); what others keep moves with the `resizers` given (the client's looks:
 * `mapLooksResizer`)
 *
 * @beta
 */
export function resizeMap(map: GameMap, sides: MapSides, resizers: readonly MapResizer[] = []): GameMap {
	const { left, right, top, bottom } = sides
	const width = map.width + left + right
	const depth = map.depth + top + bottom
	if (width < MIN_MAP_SIZE || depth < MIN_MAP_SIZE || width > MAX_MAP_SIZE || depth > MAX_MAP_SIZE)
		throw new Error(`A map is between ${MIN_MAP_SIZE} and ${MAX_MAP_SIZE} cells each way, not ${width} × ${depth}`)
	const copy = cloneMap(map)
	// each new cell, or corner of the ground, takes what is nearest to it on the old map
	const layer = <T extends Float32Array | Uint8Array>(old: T, oldRow: number, oldColumn: number, row: number, column: number): T => {
		const out = new (old.constructor as new (length: number) => T)(row * column)
		for (let z = 0; z < column; z++) {
			const from = clamp(z - top, 0, oldColumn - 1) * oldRow
			for (let x = 0; x < row; x++) out[z * row + x] = old[from + clamp(x - left, 0, oldRow - 1)]
		}
		return out
	}
	copy.width = width
	copy.depth = depth
	// every layer the map's table has (`MAP_FIELDS`): by corner for the heights, by cell for the rest
	const grown = <T extends Float32Array | Uint8Array>(old: T, perVertex = false): T =>
		perVertex ? layer(old, map.width + 1, map.depth + 1, width + 1, depth + 1) : layer(old, map.width, map.depth, width, depth)
	const into = copy as unknown as Record<string, unknown>
	for (const field of fieldsOf('layer', 'mask', 'layers')) {
		const value = map[field.key] as Float32Array | Uint8Array | Record<string, Uint8Array> | undefined
		if (!value) continue
		into[field.key] =
			field.kind === 'layers'
				? Object.fromEntries(Object.entries(value as Record<string, Uint8Array>).map(([id, cells]) => [id, grown(cells)]))
				: grown(value as Float32Array | Uint8Array, field.perVertex)
	}
	const on = (p: Vec2) => p.x >= 0 && p.z >= 0 && p.x <= width && p.z <= depth
	const moved = <P extends Vec2>(p: P): P => ({ ...p, x: p.x + left, z: p.z + top })
	const inside = <P extends Vec2>(p: P): P => ({ ...p, x: clamp(p.x, 0, width), z: clamp(p.z, 0, depth) })
	const shape = <S extends AreaShape>(shape: S): S | undefined => {
		// a circle, and a polygon (by its corners round its middle): where its middle is
		if (shape.kind !== 'rect') {
			const center = moved(shape)
			return on(center) ? center : undefined
		}
		// a rectangle is by its middle: what is left of it on the map, and its middle again
		const x0 = Math.max(shape.x - shape.width / 2 + left, 0)
		const z0 = Math.max(shape.z - shape.depth / 2 + top, 0)
		const x1 = Math.min(shape.x + shape.width / 2 + left, width)
		const z1 = Math.min(shape.z + shape.depth / 2 + top, depth)
		return x1 > x0 && z1 > z0 ? { ...shape, x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0 } : undefined
	}
	copy.objects = copy.objects.map((object) => ({ ...object, ...moved(object) })).filter(on)
	copy.camps = copy.camps.map((camp) => ({ ...camp, ...moved(camp) })).filter(on)
	copy.points = copy.points.map((point) => ({ ...point, ...moved(point) })).filter(on)
	copy.doodads = copy.doodads.map((doodad) => ({ ...doodad, ...moved(doodad) })).filter(on)
	copy.cameras = copy.cameras.map((camera) => ({ ...camera, ...inside(moved(camera)) }))
	copy.paths = copy.paths.map((path) => ({ ...path, points: path.points.map((p) => inside(moved(p))) }))
	copy.players = copy.players.map((player) => {
		if (!player.start) return player
		const start = moved(player.start)
		const { start: _, ...rest } = player
		return on(start) ? { ...player, start } : rest
	})
	copy.regions = copy.regions.flatMap((region): MapRegion[] => {
		const moved = shape(region.shape)
		return moved ? [{ ...region, shape: moved }] : []
	})
	// the game's own kinds' things (`MapThing`, kept in `data` under each kind): a list of them moves as the engine's do
	for (const [kind, kept] of Object.entries(copy.data)) {
		if (Array.isArray(kept) && kept.length && kept.every(isThing)) copy.data[kind] = kept.map((thing) => moved(thing)).filter(on)
	}
	if (map.bounds) {
		const x = Math.max(map.bounds.x + left, 0)
		const z = Math.max(map.bounds.z + top, 0)
		const bounds = {
			x,
			z,
			width: Math.min(map.bounds.x + left + map.bounds.width, width) - x,
			depth: Math.min(map.bounds.z + top + map.bounds.depth, depth) - z
		}
		if (bounds.width > 0 && bounds.depth > 0) copy.bounds = bounds
		else delete copy.bounds
	}
	const resize: MapResize = { sides, width, depth, moved, on, inside, shape }
	for (const resizer of resizers) resizer(copy, resize)
	return copy
}

/** A thing of a game's own kind, as `mapThings` reads one: an id, and a place */
const isThing = (thing: unknown): thing is MapThing =>
	typeof thing === 'object' &&
	thing !== null &&
	Number.isInteger((thing as MapThing).id) &&
	Number.isFinite((thing as MapThing).x) &&
	Number.isFinite((thing as MapThing).z)
