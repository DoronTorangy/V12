/**
 * The land the transport examples are played on, made in code: a river across a field to ferry over, and a plateau
 * behind a cliff wall to fly up onto. Each is a map (`GameMap`): its ground, its cliff levels, its water (deep where
 * boats go and nothing walks, shallow where it is waded), its paint and its scenery
 */
import { createMap, exactMath, type GameMap, type MapDoodad, type Vec2, WATER_DEEP, WATER_SHALLOW } from '@v12-engine/engine'
import { tiles } from '../define'

/** A test of a cell, by its middle */
type Where = (x: number, z: number) => boolean

/** A small hash of a whole cell, 0 to 1: the wobble of a bank, where a tree goes. The same on every machine */
export function hash(x: number, z: number, seed = 1): number {
	const n = exactMath.sin(Math.floor(x) * 127.1 + Math.floor(z) * 311.7 + seed * 74.7) * 43758.5453
	return n - Math.floor(n)
}

/** A smooth wobble along a line, -1 to 1: what makes a bank or a cliff's edge look grown, not drawn */
export const wobble = (along: number, seed = 1): number => exactMath.sin(along * 0.31 + seed) * 0.6 + exactMath.sin(along * 0.73 + seed * 2.1) * 0.4

/** A field of grass `width` by `depth`, a player for each start given, starting there */
export function land(name: string, width: number, depth: number, ...starts: Vec2[]): GameMap {
	const map = createMap({ name, width, depth, players: starts.length, game: 'examples', tileset: tiles.map((each) => each.id) })
	map.tiles.fill(map.tileset.indexOf('grass') + 1)
	starts.forEach((start, i) => (map.players[i].start = start))
	return map
}

/** Every cell `where` says, given to `set` by its index */
function eachCell(map: GameMap, where: Where, set: (cell: number) => void): void {
	for (let z = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++) if (where(x + 0.5, z + 0.5)) set(z * map.width + x)
}

/** Paints a tile of the game's (`grass`, `darkGrass`, `dirt`, `road`, `sand`, `rock`, `snow`) where it says */
export function paint(map: GameMap, tile: string, where: Where): void {
	const value = map.tileset.indexOf(tile) + 1
	if (value > 0) eachCell(map, where, (cell) => (map.tiles[cell] = value))
}

/** Water where `where` says: deep where `deep` says too, shallow (waded through) elsewhere */
export function pour(map: GameMap, where: Where, deep: Where): void {
	eachCell(map, where, (cell) => (map.water[cell] = deep((cell % map.width) + 0.5, Math.floor(cell / map.width) + 0.5) ? WATER_DEEP : WATER_SHALLOW))
}

/** Raises the cells it says to a cliff level: the cliffs round them have no ramp, so nothing walks up */
export function raise(map: GameMap, level: number, where: Where): void {
	eachCell(map, where, (cell) => (map.levels[cell] = level))
}

/** The ground's height at every vertex, from a function of where it is */
export function sculpt(map: GameMap, height: (x: number, z: number) => number): void {
	const row = map.width + 1
	for (let z = 0; z <= map.depth; z++) for (let x = 0; x <= map.width; x++) map.ground[z * row + x] = height(x, z)
}

/** Puts a model of the shared art down as scenery, turned `yaw` and scaled; `blocks` keeps walkers off it */
export function place(map: GameMap, model: string, at: Vec2, options: { yaw?: number; scale?: number; blocks?: number } = {}): void {
	const { yaw = 0, scale = 1, blocks } = options
	const doodad: MapDoodad = { id: map.doodads.length + 1, model, x: at.x, z: at.z, yaw, scale: [scale, scale, scale] }
	if (blocks) Object.assign(doodad, { blocks: 'walk', radius: blocks })
	map.doodads.push(doodad)
}

/** The trees of the shared art the woods are made of: pines and columnar trees, an oak now and then */
const TREES = ['trees/pine_1.glb', 'trees/pine_3.glb', 'trees/columnar_1.glb', 'trees/pine_4.glb', 'trees/columnar_2.glb', 'trees/oak_5.glb']

/** Trees, as scenery, on the cells `where` says, about one in `every` of them, each kind and size and turn its own */
export function wood(map: GameMap, where: Where, every: number, seed: number): void {
	eachCell(map, where, (cell) => {
		const x = (cell % map.width) + 0.5
		const z = Math.floor(cell / map.width) + 0.5
		if (hash(x, z, seed) * every >= 1) return
		const kind = TREES[Math.floor(hash(z, x, seed + 1) * TREES.length)]
		const scale = (kind.includes('oak') ? 0.6 : 1) * (0.8 + hash(x, z, seed + 2) * 0.45)
		place(
			map,
			kind,
			{ x: x + (hash(x, z, seed + 3) - 0.5) * 0.6, z: z + (hash(x, z, seed + 4) - 0.5) * 0.6 },
			{ yaw: hash(x, z, seed + 5) * 6.28, scale }
		)
	})
}

/** Rocks of the shared art scattered on the cells `where` says, about one in `every` */
export function rocks(map: GameMap, where: Where, every: number, seed: number): void {
	eachCell(map, where, (cell) => {
		const x = (cell % map.width) + 0.5
		const z = Math.floor(cell / map.width) + 0.5
		if (hash(x, z, seed) * every >= 1) return
		const kind = `forest/rock_medium_${1 + Math.floor(hash(z, x, seed) * 3)}.glb`
		place(map, kind, { x, z }, { yaw: hash(x, z, seed + 1) * 6.28, scale: 0.6 + hash(x, z, seed + 2) * 0.6 })
	})
}

// ---- a river to ferry over

/** The river's middle runs north to south along this x, its deep water `RIVER_DEEP` either side of it */
export const RIVER_X = 24
const RIVER_DEEP = 5.5
const RIVER_BANK = 7

/** The river's middle at a row: it bends a little as it goes */
export const riverAt = (z: number): number => RIVER_X + wobble(z, 3) * 1.6

/**
 * A field of 48 by 40 cells cut north to south by a river eleven cells of deep water across, a fringe of shallows and
 * sand on either bank, woods along the far edges. Nothing that walks crosses it
 */
export function riverMap(): GameMap {
	const map = land('River crossing', 48, 40, { x: 12, z: 20 })
	sculpt(map, (x, z) => 1 + wobble(x * 0.7 + z * 0.4, 5) * 0.25)
	const from = (x: number, z: number) => Math.abs(x - riverAt(z))
	pour(
		map,
		(x, z) => from(x, z) < RIVER_BANK + wobble(z, 7) * 0.5,
		(x, z) => from(x, z) < RIVER_DEEP
	)
	paint(map, 'sand', (x, z) => from(x, z) < RIVER_BANK + 1.4 + wobble(z, 9) * 0.6)
	paint(map, 'darkGrass', (x, z) => from(x, z) > RIVER_BANK + 6 && hash(x, z, 4) > 0.45)
	paint(map, 'dirt', (x, z) => Math.abs(z - 20) < 1.2 + wobble(x, 2) * 0.3 && from(x, z) > RIVER_BANK + 1 && from(x, z) < RIVER_BANK + 12)
	wood(map, (x, z) => (x < 4 || x > 44 || z < 4 || z > 36) && from(x, z) > RIVER_BANK + 2, 2.2, 11)
	rocks(map, (x, z) => from(x, z) > RIVER_BANK + 1.5 && from(x, z) < RIVER_BANK + 2.5 && Math.abs(z - 20) > 4, 9, 12)
	// a jetty on each bank, out over the shallows where the ship comes in
	place(map, 'rts/dock_2.glb', { x: riverAt(20) - RIVER_BANK + 0.4, z: 20 }, { yaw: Math.PI / 2, scale: 1.2 })
	place(map, 'rts/dock_2.glb', { x: riverAt(20) + RIVER_BANK - 0.4, z: 20 }, { yaw: -Math.PI / 2, scale: 1.2 })
	// the harbour the west bank sails from, and crates and barrels by the far jetty
	place(map, 'rts/port.glb', { x: riverAt(28) - RIVER_BANK - 4, z: 28 }, { yaw: Math.PI / 2, scale: 1, blocks: 2.6 })
	place(map, 'props/barrel.glb', { x: riverAt(22) + RIVER_BANK + 2, z: 23 }, { scale: 1.2 })
	place(map, 'props/crate_wooden.glb', { x: riverAt(22) + RIVER_BANK + 2.8, z: 23.6 }, { yaw: 0.4, scale: 1.2 })
	place(map, 'props/crate_wooden.glb', { x: riverAt(22) + RIVER_BANK + 2.4, z: 24.6 }, { yaw: 1.1, scale: 1 })
	return map
}

// ---- a plateau behind a cliff wall

/** The plateau: from this x east, one level up behind a cliff with no ramp, to the map's east edge */
export const PLATEAU_X = 26
/** The plateau's cliff edge at a row: it wanders a little */
export const edgeAt = (z: number): number => PLATEAU_X + wobble(z, 6) * 1.5

/**
 * A field of 48 by 40 cells, its east half a plateau two cliff levels up: a wall of rock all along it with no ramp, so
 * nothing that walks gets up. A pond and woods below, rocks and pines up top
 */
export function plateauMap(): GameMap {
	const map = land('Cliff wall', 48, 40, { x: 12, z: 20 })
	sculpt(map, (x, z) => 1 + wobble(x * 0.6 + z * 0.5, 2) * 0.3)
	const up = (x: number, z: number) => x > edgeAt(z)
	raise(map, 2, up)
	paint(map, 'rock', (x, z) => up(x, z) && x < edgeAt(z) + 1.5)
	paint(map, 'darkGrass', (x, z) => up(x, z) && hash(x, z, 8) > 0.5)
	paint(map, 'dirt', (x, z) => !up(x, z) && x > edgeAt(z) - 2.5)
	paint(map, 'dirt', (x, z) => up(x, z) && exactMath.hypot(x - 36, z - 20) < 3.5 + wobble(x + z, 4) * 0.6)
	// a pond below the wall, to the south
	const pond = (x: number, z: number) => exactMath.hypot(x - 10, z - 7) < 4 + wobble(x - z, 3) * 0.8
	pour(map, pond, () => false)
	paint(map, 'sand', (x, z) => exactMath.hypot(x - 10, z - 7) < 5.2 + wobble(x - z, 3) * 0.8)
	wood(map, (x, z) => !up(x, z) && (x < 3 || z > 35) && !pond(x, z), 2.2, 21)
	wood(map, (x, z) => up(x, z) && x > edgeAt(z) + 3 && (z < 8 || z > 31 || x > 43), 2.4, 22)
	rocks(map, (x, z) => up(x, z) && x > edgeAt(z) + 1.5 && x < edgeAt(z) + 3 && Math.abs(z - 20) > 5, 5, 23)
	rocks(map, (x, z) => !up(x, z) && x > edgeAt(z) - 2 && hash(x, z, 30) > 0.5 && Math.abs(z - 20) > 6, 6, 24)
	return map
}

// ---- a watch post on a road

/** The road's middle at a row: it winds down from the north to the hall */
export const roadAt = (z: number): number => 24 + wobble(z * 0.5, 1) * 2

/**
 * A field of 48 cells a side for two players, a dirt road winding down it from the north to the hall in the south,
 * woods either side of the road and rocks along it: the way the gnolls come
 */
export function outpostMap(): GameMap {
	const map = land('Watch post', 48, 48, { x: 24, z: 13 }, { x: 24, z: 42 })
	sculpt(map, (x, z) => 1 + wobble(x * 0.5 + z * 0.3, 4) * 0.3)
	const from = (x: number, z: number) => Math.abs(x - roadAt(z))
	paint(map, 'darkGrass', (x, z) => from(x, z) > 6 && hash(x, z, 3) > 0.4)
	paint(map, 'dirt', (x, z) => z > 9 && from(x, z) < 1.6 + wobble(z, 5) * 0.3)
	paint(map, 'road', (x, z) => z > 9 && z < 17 && from(x, z) < 3.5 && hash(x, z, 6) > 0.5)
	wood(map, (x, z) => z > 26 && from(x, z) > 7 + wobble(z, 8) * 1.5, 1.6, 31)
	wood(map, (x, z) => z <= 26 && (x < 6 || x > 42), 2, 32)
	rocks(map, (x, z) => z > 24 && from(x, z) > 3 && from(x, z) < 5, 8, 33)
	return map
}
