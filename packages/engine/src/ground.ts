import { packArray, packBytes, unpackBytes } from './bytes'
import type { Rules } from './game'
import { type GameMap, mapTerrain, playTileset, tilesFor } from './map'
import { loadTerrain, saveTerrain, type TerrainSave } from './terrainSave'
import { Terrain } from './terrain'

/*
 * The ground not in every save and welcome (S36). A world made from a map the game has (`Rules.maps`) keeps the
 * ground it started on, and a save or a welcome names that map (by its name, and a hash of the ground it makes) and
 * carries only the cells of the ground that changed since: a few bytes, where the whole ground of a map of 1024 cells
 * a side is about 15 MB. A world made from bare terrain, or from a map the game does not have, keeps all of it, as
 * before. Whoever reads it finds the map among the game's own; a player who has not got it is sent the ground once,
 * in parts (`RemoteSession`).
 */

/**
 * The ground of a save or a welcome: all of it, or the map it started as and what changed of it
 *
 * @beta
 */
export type SavedGround = TerrainSave | GroundChanges

/**
 * The ground as a map the game has, and the cells of it that changed: in a save and in a welcome
 *
 * @beta
 */
export interface GroundChanges {
	/** The map it started as, by its name (`GameMap.name`) and a hash of the ground it makes (`groundHash`) */
	map: string
	/** A hash of the ground the map makes, which tells the ground of a save or a welcome is the one it was taken from */
	hash: string
	/** The ground's width in cells */
	width: number
	/** The ground's depth in cells */
	depth: number
	/** For each layer that changed: which cells (packed as 32-bit numbers), and what each holds now */
	changes: Partial<Record<GroundLayer, { count: number; at: string; to: string }>>
	/** The same for the game's layers of cells (`Terrain.cells`), by id */
	cells?: Record<string, { count: number; at: string; to: string }>
	/** The part of the map play happens in, as it is now */
	bounds?: { x: number; z: number; width: number; depth: number }
}

const LAYERS = ['heights', 'levels', 'water', 'waterHeights', 'tiles', 'blocked'] as const
/**
 * A layer of the ground that can change: `heights`, `levels`, `water`, `waterHeights`, `tiles` or `blocked`
 *
 * @beta
 */
export type GroundLayer = (typeof LAYERS)[number]

/**
 * Whether a save's ground is the changes of a map, not the whole of it
 *
 * @beta
 */
export const isGroundChanges = (ground: SavedGround): ground is GroundChanges => typeof (ground as GroundChanges).map === 'string'

/**
 * The ground a world is made on from a map, painted as the game's tiles go, then the map's own (`MapTile`): what
 * `createWorldFromMap` makes
 *
 * @internal
 */
export function startingTerrain(map: GameMap, game: Pick<Rules, 'tiles'>): Terrain {
	const tileIds = playTileset(
		(game.tiles ?? []).map((tile) => tile.id),
		map.environment
	)
	return mapTerrain({ ...map, tiles: tilesFor(map, tileIds), tileset: tileIds })
}

/**
 * A hash of a ground, every layer of it and its size: two grounds of the same hash are the same ground
 *
 * @beta
 */
export function groundHash(terrain: Terrain): string {
	let a = 0x811c9dc5
	let b = 0x01000193 ^ 0x5bd1e995
	const mix = (word: number) => {
		a = Math.imul(a ^ word, 0x01000193)
		b = Math.imul(b ^ word, 0x5bd1e995)
	}
	mix(terrain.width)
	mix(terrain.depth)
	const layers: (Float32Array | Uint8Array)[] = LAYERS.map((key) => terrain[key])
	// the game's layers of cells, by id, where any cell holds something: an empty layer is no layer
	for (const id of Object.keys(terrain.cells).sort()) {
		const cells = terrain.cells[id]
		if (!cells.some((value) => value !== 0)) continue
		for (let i = 0; i < id.length; i++) mix(id.charCodeAt(i))
		layers.push(cells)
	}
	for (const layer of layers) {
		const bytes = new Uint8Array(layer.buffer, layer.byteOffset, layer.byteLength)
		const words = Math.floor(bytes.length / 4)
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
		for (let i = 0; i < words; i++) mix(view.getUint32(i * 4, true))
		for (let i = words * 4; i < bytes.length; i++) mix(bytes[i])
		mix(0xffffffff)
	}
	return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

/**
 * The ground a world started on, from a map: kept with the world (`World.ground`), not in its save
 *
 * @beta
 */
export interface GroundBase {
	/** The name of the map the ground started as (`GameMap.name`) */
	map: string
	/** A hash of the ground (`groundHash`): worked out the first time it is asked for */
	readonly hash: string
	/** The ground itself, with the changes of play not yet laid on it */
	terrain: Terrain
}

/**
 * A ground a world starts on, as a map made it, with its hash worked out when it is first asked for
 *
 * @internal
 */
export function startedOn(map: string, terrain: Terrain): GroundBase {
	let hash: string | undefined
	return {
		map,
		terrain,
		get hash() {
			return (hash ??= groundHash(terrain))
		}
	}
}

/**
 * The ground a map the game ships makes, and its hash: worked out once for each of those maps, which are not changed
 * once given (a map being edited is, and is not one of them)
 */
const bases = new WeakMap<GameMap, Map<string, GroundBase>>()
/**
 * The ground of a map for a game, worked out once per map and tileset and kept; returns the `GroundBase` with its terrain and hash
 *
 * @internal
 */
export function groundBase(map: GameMap, game: Pick<Rules, 'tiles'>): GroundBase {
	const key = playTileset(
		(game.tiles ?? []).map((tile) => tile.id),
		map.environment
	).join()
	let known = bases.get(map)
	if (!known) bases.set(map, (known = new Map()))
	let base = known.get(key)
	if (!base) {
		const terrain = startingTerrain(map, game)
		known.set(key, (base = startedOn(map.name, terrain)))
	}
	return base
}

/**
 * The map of a name whose ground has a hash, among some maps: the one a save or a welcome names
 *
 * @internal
 */
export function findGround(maps: readonly GameMap[], name: string, hash: string, game: Pick<Rules, 'tiles'>): GroundBase | undefined {
	for (const map of maps) if (map.name === name && groundBase(map, game).hash === hash) return groundBase(map, game)
	return undefined
}

/**
 * The ground of a world as a save keeps it: the changes since the map it started as, where the game has that map as
 * it was (the same name and the same ground), else all of it
 *
 * @internal
 */
export function savedGround(
	terrain: Terrain,
	base: GroundBase | undefined,
	maps: readonly GameMap[] | undefined,
	game: Pick<Rules, 'tiles'>
): SavedGround {
	if (!base || !maps?.length || !findGround(maps, base.map, base.hash, game)) return saveTerrain(terrain)
	const from = base.terrain
	if (from.width !== terrain.width || from.depth !== terrain.depth) return saveTerrain(terrain)
	const changes: GroundChanges['changes'] = {}
	for (const key of LAYERS) {
		const now = terrain[key]
		const was = from[key]
		const at: number[] = []
		for (let i = 0; i < now.length; i++) if (now[i] !== was[i]) at.push(i)
		if (!at.length) continue
		const values = now instanceof Float32Array ? Float32Array.from(at, (i) => now[i]) : Uint8Array.from(at, (i) => now[i])
		changes[key] = {
			count: at.length,
			at: packArray(Int32Array.from(at)),
			to: values instanceof Float32Array ? packArray(values) : packBytes(values)
		}
	}
	const cells: NonNullable<GroundChanges['cells']> = {}
	for (const id of new Set([...Object.keys(terrain.cells), ...Object.keys(from.cells)])) {
		const now = terrain.cells[id]
		const was = from.cells[id]
		const at: number[] = []
		for (let i = 0; i < terrain.width * terrain.depth; i++) if ((now?.[i] ?? 0) !== (was?.[i] ?? 0)) at.push(i)
		if (at.length) cells[id] = { count: at.length, at: packArray(Int32Array.from(at)), to: packBytes(Uint8Array.from(at, (i) => now?.[i] ?? 0)) }
	}
	return {
		map: base.map,
		hash: base.hash,
		width: terrain.width,
		depth: terrain.depth,
		changes,
		...(Object.keys(cells).length && { cells }),
		...(terrain.bounds && { bounds: { ...terrain.bounds } })
	}
}

/**
 * Why the ground of a save or a welcome cannot be read: the map it names is not one of the game's, as it was
 *
 * @internal
 */
export class MissingGround extends Error {
	constructor(
		/** The name of the map the ground was taken from, as the save or welcome gave it */
		readonly map: string,
		/** The hash of that ground, which the game no longer has a map of */
		readonly hash: string
	) {
		super(`The ground is the map "${map}" as it was (${hash}), which this game does not have: it was changed or taken out since`)
	}
}

/**
 * A ground back from a save or a welcome, and what it started as where it names a map: that map among `maps`, with
 * the changes put on it. Throws `MissingGround` where none of them is that map as it was
 *
 * @internal
 */
export function groundOf(
	saved: SavedGround,
	maps: readonly GameMap[] | undefined,
	game: Pick<Rules, 'tiles'>
): { terrain: Terrain; base?: GroundBase } {
	if (!isGroundChanges(saved)) return { terrain: loadTerrain(saved) }
	const base = maps ? findGround(maps, saved.map, saved.hash, game) : undefined
	if (!base) throw new MissingGround(saved.map, saved.hash)
	return { terrain: applyGroundChanges(base.terrain, saved), base }
}

/**
 * A copy of a ground, the changes put on it
 *
 * @internal
 */
export function applyGroundChanges(from: Terrain, ground: GroundChanges): Terrain {
	const terrain = cloneTerrain(from)
	for (const key of LAYERS) {
		const change = ground.changes[key]
		if (!change) continue
		const layer = terrain[key]
		const atBytes = unpackBytes(change.at, change.count * 4)
		const toBytes = unpackBytes(change.to, change.count * (layer instanceof Float32Array ? 4 : 1))
		if (!atBytes || !toBytes) throw new Error(`Save: the changes of the ${key} of the ground are not what they say`)
		const at = new Int32Array(atBytes.buffer)
		const to = layer instanceof Float32Array ? new Float32Array(toBytes.buffer) : toBytes
		for (let i = 0; i < at.length; i++) {
			if (at[i] < 0 || at[i] >= layer.length) throw new Error(`Save: a change of the ${key} is off the ground`)
			layer[at[i]] = to[i]
		}
	}
	for (const [id, change] of Object.entries(ground.cells ?? {})) {
		const layer = terrain.cellLayer(id)
		const atBytes = unpackBytes(change.at, change.count * 4)
		const to = unpackBytes(change.to, change.count)
		if (!atBytes || !to) throw new Error(`Save: the changes of the cells of ${id} are not what they say`)
		const at = new Int32Array(atBytes.buffer)
		for (let i = 0; i < at.length; i++) {
			if (at[i] < 0 || at[i] >= layer.length) throw new Error(`Save: a change of the cells of ${id} is off the ground`)
			layer[at[i]] = to[i]
		}
	}
	terrain.bounds = ground.bounds ? { ...ground.bounds } : undefined
	return terrain
}

/**
 * A copy of a ground, every layer its own
 *
 * @internal
 */
export function cloneTerrain(from: Terrain): Terrain {
	const terrain = new Terrain(from.width, from.depth, from.heights.slice(), from.levels.slice(), {
		water: from.water.slice(),
		waterHeights: from.waterHeights.slice(),
		tiles: from.tiles.slice(),
		blocked: from.blocked.slice(),
		cells: Object.fromEntries(Object.entries(from.cells).map(([id, layer]) => [id, layer.slice()]))
	})
	if (from.bounds) terrain.bounds = { ...from.bounds }
	return terrain
}

/**
 * A part of the ground as it is, to put in another of the same size (`applyTerrainPatch`): a rectangle of cells and
 * every layer of it, the vertices at its corners included. What the editor's Play here sends of the map's ground as it
 * is edited (`debug.ground`, EQ10), and what a session is told of it (`ground`)
 *
 * @beta
 */
export interface TerrainPatch {
	/** The first cell, and how many across and down */
	x: number
	/** The patch's first cell on the z axis, in cells */
	z: number
	/** How many cells across the patch is */
	width: number
	/** How many cells down the patch is */
	depth: number
	/** Per vertex, row by row: `(width + 1) * (depth + 1)` of them */
	heights: number[]
	/** Heights of the water at the patch's vertices, in the order of `heights` */
	waterHeights: number[]
	/** Per cell, row by row: `width * depth` of them */
	levels: number[]
	/** Per cell, the water there (0 for none) */
	water: number[]
	/** Per cell, the tile there (an index into the game's tiles) */
	tiles: number[]
	/** Per cell, whether the cell is blocked for walking (0 for no) */
	blocked: number[]
	/** The game's layers of cells (`Terrain.cells`), by id, per cell: those in either ground */
	cells?: Record<string, number[]>
}

/**
 * The cells of two grounds of one size that are not the same, as the smallest rectangle around them; none where they
 * are the same. Every layer, the game's layers of cells too. Two of other sizes: all of `after`
 *
 * @beta
 */
export function groundDifference(before: Terrain, after: Terrain): { x: number; z: number; width: number; depth: number } | undefined {
	if (before.width !== after.width || before.depth !== after.depth) return { x: 0, z: 0, width: after.width, depth: after.depth }
	let x0 = Infinity
	let z0 = Infinity
	let x1 = -1
	let z1 = -1
	const take = (x: number, z: number) => {
		if (x < x0) x0 = x
		if (z < z0) z0 = z
		if (x > x1) x1 = x
		if (z > z1) z1 = z
	}
	const { width, depth, vertsX } = after
	// a vertex is a corner of the cells about it: the one up and left of it, where there is one, else the one there
	for (const layer of ['heights', 'waterHeights'] as const) {
		const a = before[layer]
		const b = after[layer]
		for (let i = 0; i < b.length; i++) {
			if (a[i] === b[i]) continue
			const vx = i % vertsX
			const vz = Math.floor(i / vertsX)
			take(Math.min(vx, width - 1), Math.min(vz, depth - 1))
			take(Math.max(vx - 1, 0), Math.max(vz - 1, 0))
		}
	}
	const cellLayers = [...(['levels', 'water', 'tiles', 'blocked'] as const).map((layer) => [before[layer], after[layer]] as const)]
	for (const id of new Set([...Object.keys(before.cells), ...Object.keys(after.cells)]))
		cellLayers.push([before.cells[id] ?? new Uint8Array(width * depth), after.cells[id] ?? new Uint8Array(width * depth)])
	for (const [a, b] of cellLayers) {
		for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) take(i % width, Math.floor(i / width))
	}
	return x1 < 0 ? undefined : { x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 }
}

/**
 * A rectangle of cells of a ground as it is (`TerrainPatch`): to be put in another
 *
 * @beta
 */
export function terrainPatch(terrain: Terrain, rect: { x: number; z: number; width: number; depth: number }): TerrainPatch {
	const { x, z, width, depth } = rect
	const vertices = (values: Float32Array) => {
		const out: number[] = []
		for (let vz = z; vz <= z + depth; vz++) for (let vx = x; vx <= x + width; vx++) out.push(values[vz * terrain.vertsX + vx])
		return out
	}
	const cells = (values: Uint8Array) => {
		const out: number[] = []
		for (let cz = z; cz < z + depth; cz++) for (let cx = x; cx < x + width; cx++) out.push(values[cz * terrain.width + cx])
		return out
	}
	const layers = Object.entries(terrain.cells)
	return {
		x,
		z,
		width,
		depth,
		heights: vertices(terrain.heights),
		waterHeights: vertices(terrain.waterHeights),
		levels: cells(terrain.levels),
		water: cells(terrain.water),
		tiles: cells(terrain.tiles),
		blocked: cells(terrain.blocked),
		...(layers.length > 0 && { cells: Object.fromEntries(layers.map(([id, values]) => [id, cells(values)])) })
	}
}

/**
 * What is wrong with a patch for a ground (`TerrainPatch`): out of it, or of layers of other lengths. Nothing when it fits
 *
 * @beta
 */
export function terrainPatchProblem(terrain: Terrain, patch: TerrainPatch): string | undefined {
	const { x, z, width, depth } = patch
	if (![x, z, width, depth].every(Number.isInteger) || x < 0 || z < 0 || width < 1 || depth < 1) return 'the patch is no rectangle of cells'
	if (x + width > terrain.width || z + depth > terrain.depth) return `the patch goes past the ground, ${terrain.width} by ${terrain.depth} cells`
	const vertices = (width + 1) * (depth + 1)
	const cells = width * depth
	if (patch.heights.length !== vertices || patch.waterHeights.length !== vertices) return `the patch has not ${vertices} heights`
	for (const layer of [patch.levels, patch.water, patch.tiles, patch.blocked, ...Object.values(patch.cells ?? {})])
		if (layer.length !== cells) return `a layer of the patch has not ${cells} cells`
	return undefined
}

/**
 * Whether a patch (`TerrainPatch`) does nothing to a ground but paint it: its heights, cliffs, water, what is kept off it
 * and its layers of cells are the ground's own already. Where one can walk is then as it was
 *
 * @internal
 */
export function onlyPaints(terrain: Terrain, patch: TerrainPatch): boolean {
	const { x, z, width } = patch
	const same = (ground: ArrayLike<number> | undefined, across: number, layer: number[], columns: number) =>
		layer.every((value, i) => value === (ground?.[(z + Math.floor(i / columns)) * across + x + (i % columns)] ?? 0))
	return (
		same(terrain.levels, terrain.width, patch.levels, width) &&
		same(terrain.water, terrain.width, patch.water, width) &&
		same(terrain.blocked, terrain.width, patch.blocked, width) &&
		same(terrain.heights, terrain.vertsX, patch.heights, width + 1) &&
		same(terrain.waterHeights, terrain.vertsX, patch.waterHeights, width + 1) &&
		Object.entries(patch.cells ?? {}).every(([id, values]) => same(terrain.cells[id], terrain.width, values, width))
	)
}

/**
 * Puts a patch (`TerrainPatch`) in a ground, in place: its heights, water, paint and levels, and the game's layers of
 * cells (a layer the patch has that the ground has not is made). Nothing else: what the rules make of the ground is
 * `World.reshapeGround`'s. Throws where it does not fit (`terrainPatchProblem`)
 *
 * @beta
 */
export function applyTerrainPatch(terrain: Terrain, patch: TerrainPatch): void {
	const problem = terrainPatchProblem(terrain, patch)
	if (problem) throw new Error(`applyTerrainPatch: ${problem}`)
	const { x, z, width, depth } = patch
	let i = 0
	for (let vz = z; vz <= z + depth; vz++) {
		for (let vx = x; vx <= x + width; vx++, i++) {
			const at = vz * terrain.vertsX + vx
			terrain.heights[at] = patch.heights[i]
			terrain.waterHeights[at] = patch.waterHeights[i]
		}
	}
	const layers: [Uint8Array, number[]][] = [
		[terrain.levels, patch.levels],
		[terrain.water, patch.water],
		[terrain.tiles, patch.tiles],
		[terrain.blocked, patch.blocked],
		...Object.entries(patch.cells ?? {}).map(([id, values]): [Uint8Array, number[]] => [terrain.cellLayer(id), values])
	]
	for (const [into, values] of layers) {
		let j = 0
		for (let cz = z; cz < z + depth; cz++) for (let cx = x; cx < x + width; cx++, j++) into[cz * terrain.width + cx] = values[j]
	}
}
