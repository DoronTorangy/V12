/*
 * The terrain a map describes, made from its layers, and its paint brought in line with a game's tiles (design review E8a: `map.ts` in parts)
 */
import { hypot } from '../exactMath'
import { clamp } from '../math'
import { Path } from '../paths'
import { Terrain } from '../terrain'
import { MAX_TILES, tileRemap } from '../tiles'
import { BLOCKS_BUILD, BLOCKS_WALK, BRIDGE, type CellRect, type GameMap, RAMP_REACH } from './types'
import { profiledGround, WATER_DEPTH } from './pathProfile'
/** How far below the banks the water stands */
export const WATER_SURFACE = 0.18

/**
 * The terrain a map describes
 *
 * @beta
 */
export function mapTerrain(map: GameMap): Terrain {
	const terrain = new Terrain(map.width, map.depth, new Float32Array(map.ground.length), new Uint8Array(map.levels.length), {
		water: new Uint8Array(map.water.length),
		tiles: new Uint8Array(map.tiles.length)
	})
	updateMapTerrain(map, terrain)
	return terrain
}

/**
 * What the doodads of a map keep off its cells, and what is kept off them by hand (`GameMap.pathing`), into the
 * terrain (`Terrain.blocked`): the most any of them keeps off. With `area` (cells), there alone: what the layers changed
 * there (a brush's step), the doodads elsewhere as they were; the whole map where a doodad itself changed
 *
 * @beta
 */
export function blockByDoodads(map: Pick<GameMap, 'doodads' | 'width' | 'depth' | 'pathing'>, terrain: Terrain, area?: CellRect): void {
	const { blocked } = terrain
	const x0 = area ? Math.max(Math.floor(area.x), 0) : 0
	const z0 = area ? Math.max(Math.floor(area.z), 0) : 0
	const x1 = area ? Math.min(Math.ceil(area.x + area.width), map.width) : map.width
	const z1 = area ? Math.min(Math.ceil(area.z + area.depth), map.depth) : map.depth
	if (x1 <= x0 || z1 <= z0) return
	// by hand first: a bridge laid over it after is still a bridge, but over a wall painted there nothing walks
	const byHand = map.pathing && map.pathing.length === blocked.length ? map.pathing : undefined
	for (let cz = z0; cz < z1; cz++)
		for (let c = cz * map.width + x0; c < cz * map.width + x1; c++) blocked[c] = byHand ? Math.min(byHand[c], BLOCKS_WALK) : 0
	for (const doodad of map.doodads ?? []) {
		if (!doodad.radius) continue
		// (one whose reach is all outside the area is as it was)
		if (doodad.x + doodad.radius < x0 || doodad.x - doodad.radius > x1 || doodad.z + doodad.radius < z0 || doodad.z - doodad.radius > z1) continue
		// a gate keeps building off; walking it keeps off while the game runs, as it is shut (`setGate`)
		const kind = doodad.bridge ? BRIDGE : doodad.gate ? BLOCKS_BUILD : doodad.blocks === 'walk' ? BLOCKS_WALK : doodad.blocks ? BLOCKS_BUILD : 0
		if (!kind) continue
		const { radius } = doodad
		for (let cz = Math.max(Math.floor(doodad.z - radius), z0); cz < Math.min(Math.ceil(doodad.z + radius), z1); cz++) {
			for (let cx = Math.max(Math.floor(doodad.x - radius), x0); cx < Math.min(Math.ceil(doodad.x + radius), x1); cx++) {
				// a cell whose middle is within reach
				if (hypot(cx + 0.5 - doodad.x, cz + 0.5 - doodad.z) > radius) continue
				const c = cz * map.width + cx
				// a bridge over what blocks is a bridge: it is how one gets over
				blocked[c] = kind === BRIDGE || blocked[c] === BRIDGE ? (blocked[c] === BLOCKS_WALK ? BLOCKS_WALK : BRIDGE) : Math.max(blocked[c], kind)
			}
		}
	}
	// what is walked on a bridge is its deck: the ground under it as high as the water, and its height over that
	const row = map.width + 1
	for (const doodad of map.doodads ?? []) {
		if (!doodad.bridge || !doodad.radius) continue
		if (doodad.x + doodad.radius < x0 || doodad.x - doodad.radius > x1 || doodad.z + doodad.radius < z0 || doodad.z - doodad.radius > z1) continue
		for (let cz = Math.max(Math.floor(doodad.z - doodad.radius), 0); cz < Math.min(Math.ceil(doodad.z + doodad.radius), map.depth); cz++) {
			for (let cx = Math.max(Math.floor(doodad.x - doodad.radius), 0); cx < Math.min(Math.ceil(doodad.x + doodad.radius), map.width); cx++) {
				if (hypot(cx + 0.5 - doodad.x, cz + 0.5 - doodad.z) > doodad.radius) continue
				for (const v of [cz * row + cx, cz * row + cx + 1, (cz + 1) * row + cx, (cz + 1) * row + cx + 1]) {
					const deck = Math.max(terrain.waterHeights[v], terrain.heights[v]) + (doodad.y ?? 0)
					if (terrain.heights[v] < deck) terrain.heights[v] = deck
				}
			}
		}
	}
}

/**
 * How far a change to a cell reaches into the terrain: a ramp's slope is the average of the levels within
 * `RAMP_REACH`, and a ramp cell's level is its corners'
 */
const REACH = RAMP_REACH + 1

/**
 * Brings a terrain of the same size in line with the layers of a map, in place, for editing. With `area`, only what
 * a change to those cells can have changed: the cells and the corners of cells within reach of it. Returns the cells
 * whose terrain was worked out again, for whoever draws it to draw again: their corners are the vertices that changed
 *
 * @beta
 */
export function updateMapTerrain(map: GameMap, terrain: Terrain, area?: CellRect): CellRect {
	const { width, depth, cliffHeight, levels, ramps, water, ground } = map
	if (terrain.width !== width || terrain.depth !== depth) throw new Error('updateMapTerrain: the terrain is not the size of the map')
	terrain.bounds = map.bounds && { ...map.bounds }
	const vx = width + 1
	// the cells, and the vertices at their corners, that can have changed
	const x0 = area ? Math.max(Math.floor(area.x) - REACH, 0) : 0
	const z0 = area ? Math.max(Math.floor(area.z) - REACH, 0) : 0
	const x1 = area ? Math.min(Math.ceil(area.x + area.width) + REACH, width) : width
	const z1 = area ? Math.min(Math.ceil(area.z + area.depth) + REACH, depth) : depth
	const rowLength = x1 - x0 + 1
	// the roads and rivers of the paths with a profile, carved from the land here (`MapPath.profile`)
	const carved = profiledGround(map, x0, z0, x1, z1)
	const cellRow = rowLength + 1
	const waterAt = (c: number, cx: number, cz: number): number =>
		carved?.water ? Math.max(water[c], carved.water[(cz - z0 + 1) * cellRow + (cx - x0 + 1)]) : water[c]
	// the level of each vertex: the highest cell around it, or on a ramp the average of all cells within reach
	const vertexLevels = new Float32Array(rowLength * (z1 - z0 + 1))
	for (let iz = z0; iz <= z1; iz++) {
		for (let ix = x0; ix <= x1; ix++) {
			let top = 0
			let onRamp = false
			let depthSum = 0
			// water lies at the foot of a cliff, never up its face
			let wetLevel = Infinity
			for (let cz = iz - 1; cz <= iz; cz++) {
				for (let cx = ix - 1; cx <= ix; cx++) {
					if (cx < 0 || cz < 0 || cx >= width || cz >= depth) continue
					const c = cz * width + cx
					top = Math.max(top, levels[c])
					if (ramps[c]) onRamp = true
					const wet = waterAt(c, cx, cz)
					depthSum += WATER_DEPTH[wet] ?? 0
					if (wet) wetLevel = Math.min(wetLevel, levels[c])
				}
			}
			const v = iz * vx + ix
			const level = onRamp ? averageLevel(map, ix, iz) : top
			vertexLevels[(iz - z0) * rowLength + (ix - x0)] = level
			const under = carved ? carved.ground[(iz - z0) * rowLength + (ix - x0)] : ground[v]
			const land = under + level * cliffHeight
			terrain.heights[v] = land - depthSum / 4
			terrain.waterHeights[v] = under + Math.min(wetLevel, level) * cliffHeight - WATER_SURFACE
		}
	}
	const levelAt = (ix: number, iz: number) => vertexLevels[(iz - z0) * rowLength + (ix - x0)]
	for (let cz = z0; cz < z1; cz++) {
		for (let cx = x0; cx < x1; cx++) {
			const c = cz * width + cx
			terrain.water[c] = waterAt(c, cx, cz)
			terrain.tiles[c] = map.tiles[c]
			for (const id in map.cells) terrain.cellLayer(id)[c] = map.cells[id][c]
			if (!ramps[c]) {
				terrain.levels[c] = levels[c]
				continue
			}
			// a ramp belongs to the level below until halfway up
			const middle = (levelAt(cx, cz) + levelAt(cx + 1, cz) + levelAt(cx, cz + 1) + levelAt(cx + 1, cz + 1)) / 4
			terrain.levels[c] = Math.floor(middle + 0.5)
		}
	}
	const touched = { x: x0, z: z0, width: x1 - x0, depth: z1 - z0 }
	paintPaths(map, terrain.tiles, touched)
	// last: what doodads block, and the decks of bridges over the heights just worked out, where they were
	blockByDoodads(map, terrain, area && touched)
	return touched
}

/**
 * Paints the ground under the paths that say so, over the paint of the map: the tiles are those of the map's tileset.
 * Within `area` only, when it is given
 */
function paintPaths(map: GameMap, tiles: Uint8Array, area: CellRect = { x: 0, z: 0, width: map.width, depth: map.depth }): void {
	const width = area.x + area.width
	const depth = area.z + area.depth
	for (const def of map.paths) {
		// a profile's ground over the path's paint, as wide as its bed
		const bed = def.profile?.ground !== undefined
		const paint = bed ? def.profile!.ground : def.paint
		const wide = bed ? (def.profile!.width ?? def.width) : def.width
		const tile = paint === undefined ? 0 : map.tileset.indexOf(paint) + 1
		if (!tile || !def.points.length) continue
		const path = new Path(def.points, wide)
		// only the cells within reach of its points, not the whole map
		const reach = wide / 2 + 1
		const xs = def.points.map((point) => point.x)
		const zs = def.points.map((point) => point.z)
		for (let cz = Math.max(Math.floor(Math.min(...zs) - reach), area.z); cz < Math.min(Math.ceil(Math.max(...zs) + reach), depth); cz++) {
			for (let cx = Math.max(Math.floor(Math.min(...xs) - reach), area.x); cx < Math.min(Math.ceil(Math.max(...xs) + reach), width); cx++) {
				if (path.containsCell(cx, cz)) tiles[cz * map.width + cx] = tile
			}
		}
	}
}

/** Average level of the cells within ramp reach of a vertex */
function averageLevel(map: GameMap, ix: number, iz: number): number {
	const { width, depth, levels } = map
	let sum = 0
	let count = 0
	for (let cz = Math.max(iz - RAMP_REACH, 0); cz < Math.min(iz + RAMP_REACH, depth); cz++) {
		for (let cx = Math.max(ix - RAMP_REACH, 0); cx < Math.min(ix + RAMP_REACH, width); cx++) {
			sum += levels[cz * width + cx]
			count++
		}
	}
	return count ? sum / count : 0
}

/**
 * Cell of a map a point is in
 *
 * @internal
 */
export const mapCell = (map: GameMap, x: number, z: number): number =>
	clamp(Math.floor(z), 0, map.depth - 1) * map.width + clamp(Math.floor(x), 0, map.width - 1)

// ---- tiles

/**
 * Brings the paint of a map in line with a game's tiles, in place: afterwards index 1 is the game's first tile, and
 * so on. What was painted with a tile the game does not have keeps it, under an index after the game's: the map
 * loses nothing, and the file has it still. Returns the names of those, which no world is given
 *
 * @beta
 */
export function adoptTileset(map: GameMap, tiles: readonly string[]): string[] {
	const used = new Set(map.tiles)
	const strangers = map.tileset.filter((id, i) => !tiles.includes(id) && used.has(i + 1))
	const tileset = [...tiles, ...strangers]
	if (tileset.length > MAX_TILES) throw new Error(`Map: ${tileset.length} tiles are more than a map can hold`)
	if (tileset.length !== map.tileset.length || tileset.some((id, i) => id !== map.tileset[i])) {
		const remap = tileRemap(map.tileset, tileset)
		for (let c = 0; c < map.tiles.length; c++) map.tiles[c] = remap[map.tiles[c]] ?? 0
		map.tileset = tileset
	}
	return strangers
}

/**
 * The paint of a map as a game's tiles have it: what is painted with a tile the game does not have is no paint
 *
 * @internal
 */
export function tilesFor(map: GameMap, tiles: readonly string[]): Uint8Array {
	const remap = tileRemap(map.tileset, tiles)
	return map.tiles.map((tile) => remap[tile] ?? 0)
}
