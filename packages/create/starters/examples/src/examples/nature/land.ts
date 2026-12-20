/**
 * Land made in code for the nature examples' maps: the ground shaped by a function of where, cliffs raised, water
 * poured, tiles and grass painted, scenery put down, and trees planted as the world starts. The engine alone: a map
 * is data the rules read (`GameMap`), and the same seed lays the same land on every machine
 */
import { exactMath } from '@v12-engine/engine'
import type { GameMap, MapDoodad, World } from '@v12-engine/engine'
import { exampleField } from '../define'
import { DEAD_TREE, GRASS, TREE } from './grass'

/** A point of the map, in cells */
export interface At {
	x: number
	z: number
}

/** A test of a cell (its middle) or a vertex: whether something goes there */
export type Where = (x: number, z: number) => boolean

/** Numbers from a seed, the same each time: what lays scenery out the same on every machine */
export function seeded(seed: number): () => number {
	let s = seed >>> 0
	return () => {
		s = (s + 0x6d2b79f5) >>> 0
		let t = s
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** A hash of a whole point, 0 to 1 */
const hash = (x: number, z: number, seed: number) => {
	const n = exactMath.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453
	return n - Math.floor(n)
}

/** Smooth noise, 0 to 1, about `scale` cells from one hump to the next: what makes edges and hills look grown, not drawn */
export function noise(x: number, z: number, scale: number, seed = 1): number {
	const fx = x / scale
	const fz = z / scale
	const ix = Math.floor(fx)
	const iz = Math.floor(fz)
	const tx = fx - ix
	const tz = fz - iz
	const sx = tx * tx * (3 - 2 * tx)
	const sz = tz * tz * (3 - 2 * tz)
	const a = hash(ix, iz, seed)
	const b = hash(ix + 1, iz, seed)
	const c = hash(ix, iz + 1, seed)
	const d = hash(ix + 1, iz + 1, seed)
	return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz
}

/** 0 below `from`, 1 above `to`, smooth between */
export const smooth = (from: number, to: number, value: number): number => {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
	return t * t * (3 - 2 * t)
}

/** A flat field of `size` cells a side, one player in the middle, painted grass (`exampleField`) */
export const field = (name: string, size: number): GameMap => exampleField({ name, size })

/** The ground's height at every vertex, from a function of where it is (the field's is 1) */
export function sculpt(map: GameMap, height: (x: number, z: number) => number): void {
	const row = map.width + 1
	for (let z = 0; z <= map.depth; z++) for (let x = 0; x <= map.width; x++) map.ground[z * row + x] = height(x, z)
}

/** Every cell `where` says, set to a value: the cell's middle is asked */
function eachCell(map: GameMap, where: Where, set: (cell: number) => void): void {
	for (let z = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++) if (where(x + 0.5, z + 0.5)) set(z * map.width + x)
}

/** Paints a tile of the game's (`grass`, `darkGrass`, `dirt`, `road`, `sand`, `rock`, `snow`) where it says */
export function paint(map: GameMap, tile: string, where: Where): void {
	const value = map.tileset.indexOf(tile) + 1
	if (value > 0) eachCell(map, where, (cell) => (map.tiles[cell] = value))
}

/** Grows a style of the nature grass (`STYLE`) where it says, over what grew there */
export function grow(map: GameMap, style: number, where: Where): void {
	const cells = (map.cells ??= {})
	const layer = (cells[GRASS] ??= new Uint8Array(map.width * map.depth))
	eachCell(map, where, (cell) => (layer[cell] = style))
}

/** Takes the grass away where it says: under water, on a road */
export function mow(map: GameMap, where: Where): void {
	const layer = map.cells?.[GRASS]
	if (layer) eachCell(map, where, (cell) => (layer[cell] = 0))
}

/** Water where it says: deep where `deep` says too (nothing on foot crosses it), shallow (waded through) elsewhere */
export function pour(map: GameMap, where: Where, deep: Where = () => false): void {
	eachCell(map, where, (cell) => {
		const x = (cell % map.width) + 0.5
		const z = Math.floor(cell / map.width) + 0.5
		map.water[cell] = deep(x, z) ? 2 : 1
	})
}

/** Raises the cells it says to a cliff level (each `map.cliffHeight` over the one below) */
export function raise(map: GameMap, level: number, where: Where): void {
	eachCell(map, where, (cell) => (map.levels[cell] = level))
}

/** Whether a cell is dry and on the map's ground level: where a tree, a house or a walker may go */
export const dryAt = (map: GameMap, x: number, z: number): boolean => {
	if (x < 0 || z < 0 || x >= map.width || z >= map.depth) return false
	return map.water[Math.floor(z) * map.width + Math.floor(x)] === 0
}

/** A ring round a middle, `radius` out, with a wobble of `rough` cells so it looks grown */
export const blob =
	(middle: At, radius: number, rough = 2, seed = 1): Where =>
	(x, z) =>
		exactMath.hypot(x - middle.x, z - middle.z) < radius + (noise(x, z, 6, seed) - 0.5) * 2 * rough

/** A band along a line of points, `width` across, wobbling by `rough` */
export function band(points: readonly At[], width: number, rough = 0.6, seed = 2): Where {
	return (x, z) => distanceToLine(points, x, z) < width / 2 + (noise(x, z, 5, seed) - 0.5) * 2 * rough
}

/** How far a point is from a line of points, in cells */
export function distanceToLine(points: readonly At[], x: number, z: number): number {
	let best = Infinity
	for (let i = 0; i + 1 < points.length; i++) {
		const a = points[i]
		const b = points[i + 1]
		const dx = b.x - a.x
		const dz = b.z - a.z
		const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)))
		best = Math.min(best, exactMath.hypot(x - (a.x + dx * t), z - (a.z + dz * t)))
	}
	return best
}

/** Places for trees in an area: as many as fit, `spacing` apart at least, the same for a seed */
export function scatter(map: GameMap, where: Where, spacing: number, seed: number, most = 2000): At[] {
	const random = seeded(seed)
	const out: At[] = []
	const tries = Math.min(most * 12, map.width * map.depth * 4)
	for (let i = 0; i < tries && out.length < most; i++) {
		const x = 1 + random() * (map.width - 2)
		const z = 1 + random() * (map.depth - 2)
		if (!where(x, z) || !dryAt(map, x, z)) continue
		if (out.some((other) => exactMath.hypot(other.x - x, other.z - z) < spacing)) continue
		out.push({ x, z })
	}
	return out
}

/** Plants trees at places, standing on cells' middles (a tree takes a cell): `dead` of them dead, at random */
export function plant(world: World, places: readonly At[], dead = 0, seed = 5): void {
	const random = seeded(seed)
	const taken = new Set<number>()
	for (const { x, z } of places) {
		const cell = Math.floor(z) * world.terrain.width + Math.floor(x)
		if (taken.has(cell)) continue
		taken.add(cell)
		world.spawn(random() < dead ? DEAD_TREE : TREE, { at: { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5 }, owner: 0 })
	}
}

/** Scenery put down on the map (`MapDoodad`): a house, a rock, a lamp. Drawn by the screen alone; the rules never see it */
export function place(map: GameMap, model: string, at: At, options: { yaw?: number; scale?: number; blocks?: boolean; name?: string } = {}): void {
	const { yaw = 0, scale = 1, blocks = false, name } = options
	const doodad: MapDoodad = { id: map.doodads.length + 1, model, x: at.x, z: at.z, yaw, scale: [scale, scale, scale] }
	if (blocks) Object.assign(doodad, { blocks: 'walk', radius: scale * 1.2 })
	if (name) doodad.name = name
	map.doodads.push(doodad)
}
