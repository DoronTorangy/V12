/*
 * Where something on foot can stand on a map, and which of it can get to which: what the checks of walking go by, and
 * what the editor shows (design review E8b)
 */
import { footprintOf } from '../defs'
import { footprintCell } from '../grid'
import { BLOCKS_WALK, BRIDGE, type GameMap, mapTerrain } from '../map'
import type { Vec2 } from '../math'
import type { Registry } from '../registry'
import { type Terrain, WATER_DEEP } from '../terrain'

/** The steepest ground something on foot walks, in radians: as the navigation mesh has it */
const WALKABLE_SLOPE = (38 * Math.PI) / 180

/**
 * Which cells of a map something on foot can stand on (1) and which have a building or a mine on them (`built`): for
 * the checks, and for what the editor shows of where one can walk and build. `steep` counts slopes too steep to walk
 *
 * @beta
 */
export function mapCells(
	map: GameMap,
	registry: Registry,
	terrain: Terrain = mapTerrain(map),
	steep = false
): { open: Uint8Array; built: Uint8Array } {
	const { width, depth } = map
	const open = new Uint8Array(width * depth)
	const built = new Uint8Array(width * depth)
	for (let c = 0; c < open.length; c++) {
		const x = c % width
		const z = (c - x) / width
		open[c] =
			(terrain.water[c] !== WATER_DEEP || terrain.blocked[c] === BRIDGE) &&
			terrain.blocked[c] !== BLOCKS_WALK &&
			terrain.inPlay(x, z) &&
			(!steep || terrain.slopeAt(x + 0.5, z + 0.5) <= WALKABLE_SLOPE)
				? 1
				: 0
	}
	// what is built stands in the way
	for (const object of map.objects) {
		if (!registry.units.has(object.type)) continue
		const def = registry.unit(object.type)
		if (def.kind === 'unit') continue
		const { w, d } = footprintOf(def)
		const corner = footprintCell(object.x, object.z, w, d)
		for (let z = corner.z; z < corner.z + d; z++) {
			for (let x = corner.x; x < corner.x + w; x++) {
				if (x < 0 || z < 0 || x >= width || z >= depth) continue
				open[z * width + x] = 0
				built[z * width + x] = 1
			}
		}
	}
	return { open, built }
}

/** Cells something on foot can stand on, and which of them it can get to from which: a number per cell, 0 for none */
export function walkingAreas(map: GameMap, registry: Registry): { area: Int32Array; at: (point: Vec2) => number } {
	const { width, depth, levels, ramps } = map
	const { open } = mapCells(map, registry)
	// a step between two levels is a cliff, unless one side is a ramp
	const passable = (a: number, b: number) => levels[a] === levels[b] || ramps[a] > 0 || ramps[b] > 0
	const area = new Int32Array(width * depth)
	let next = 0
	const queue = new Int32Array(width * depth)
	for (let start = 0; start < area.length; start++) {
		if (!open[start] || area[start]) continue
		next++
		let head = 0
		let tail = 0
		queue[tail++] = start
		area[start] = next
		while (head < tail) {
			const c = queue[head++]
			const x = c % width
			const z = (c - x) / width
			for (const [nx, nz] of [
				[x - 1, z],
				[x + 1, z],
				[x, z - 1],
				[x, z + 1]
			]) {
				if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
				const n = nz * width + nx
				if (!open[n] || area[n] || !passable(c, n)) continue
				area[n] = next
				queue[tail++] = n
			}
		}
	}
	/** The area a point is in, or the one next to it, for what stands on cells nothing walks on: a mine, a town hall */
	const at = (point: Vec2) => {
		const cx = Math.floor(point.x)
		const cz = Math.floor(point.z)
		for (let r = 0; r <= 4; r++) {
			for (let z = cz - r; z <= cz + r; z++) {
				for (let x = cx - r; x <= cx + r; x++) {
					if (x < 0 || z < 0 || x >= width || z >= depth) continue
					if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue
					const found = area[z * width + x]
					if (found) return found
				}
			}
		}
		return 0
	}
	return { area, at }
}
