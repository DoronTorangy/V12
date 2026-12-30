/**
 * How far one sees: a look goes over water, grass, stones and fallen logs, and stops at what is taller than a man: a trunk, a wall, a
 * cliff, a bank of earth, a building. The rules (`watchers.ts`) and the picture of it on the ground (`look/watchers.ts`) ask the same function, so that who
 * stands in the light that is drawn is seen, and who stands beside it is not.
 *
 * Which scenery is tall is worked out as a map is made (`coverCells` of `scripts/maps/lib/cover.ts`, `cover.ts`) and kept in the map as a layer of cells
 */
import { defineCellLayer, type Terrain, type Vec2 } from '@v12-engine/engine'

export const COVER = 'cover'
export const coverLayer = defineCellLayer({
	id: COVER,
	name: 'Cover',
	description: 'Nobody sees past it: trunks, walls',
	color: [0.35, 0.3, 0.6]
})

/** How much higher than the watcher's feet ground has to be to hide what is behind it */
const BANK = 1.9

/** The ground a building stands on: its middle, and half its sides */
export interface Wall extends Vec2 {
	halfWidth: number
	halfDepth: number
}

/** The cells that buildings stand on, for `reachOf` */
export function wallsOn(terrain: Terrain, buildings: Iterable<Wall>): Set<number> {
	const cells = new Set<number>()
	for (const { x, z, halfWidth, halfDepth } of buildings)
		for (let cz = Math.round(z - halfDepth); cz < Math.round(z + halfDepth); cz++)
			for (let cx = Math.round(x - halfWidth); cx < Math.round(x + halfWidth); cx++) cells.add(cz * terrain.width + cx)
	return cells
}

/**
 * How far a look gets from a place, at most `range`, along a direction of length 1. The cell it starts in never stops it (a lamp stands
 * in its own); a cell of cover does as the look comes to it, and so does a bank, or ground a cliff higher
 */
export function reachOf(terrain: Terrain, walls: ReadonlySet<number>, from: Vec2, along: Vec2, range: number): number {
	const { width, depth, levels } = terrain
	const cover = terrain.cells[COVER]
	let [x, z] = [Math.floor(from.x), Math.floor(from.z)]
	if (x < 0 || z < 0 || x >= width || z >= depth) return range
	const level = levels[z * width + x]
	const top = terrain.heightAt(from.x, from.z) + BANK
	const [stepX, stepZ] = [along.x < 0 ? -1 : 1, along.z < 0 ? -1 : 1]
	// how much further along the look each next line between cells lies, across and up the map
	const [acrossX, acrossZ] = [along.x ? Math.abs(1 / along.x) : Infinity, along.z ? Math.abs(1 / along.z) : Infinity]
	let nextX = along.x ? (stepX > 0 ? x + 1 - from.x : from.x - x) * acrossX : Infinity
	let nextZ = along.z ? (stepZ > 0 ? z + 1 - from.z : from.z - z) * acrossZ : Infinity
	for (;;) {
		const gone = Math.min(nextX, nextZ)
		if (gone >= range) return range
		if (nextX < nextZ) {
			x += stepX
			nextX += acrossX
		} else {
			z += stepZ
			nextZ += acrossZ
		}
		if (x < 0 || z < 0 || x >= width || z >= depth) return range
		const cell = z * width + x
		if (cover?.[cell] || walls.has(cell) || levels[cell] > level || terrain.heightAt(x + 0.5, z + 0.5) > top) return gone
	}
}
