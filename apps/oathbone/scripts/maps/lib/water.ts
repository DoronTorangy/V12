/** Seas, rivers and ponds. The engine's water stands a little under the ground it is given, and its bed under that (`GameMap.water`) */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { distanceToLine, ease, type Field, nearestOnLine } from './fields'
import { eachCell, eachVertex, profileOf } from './land'

/** How far the water's face lies under the ground of its cells */
const UNDER = 0.18
const WADED = 1
const DEEP = 2

/**
 * A sea at a height where a field is over a half: the field's own soft edge is its beach, so a wide one (12 cells and
 * more) gives a wide beach and shallows. The land falls to it, and it is deep from three quarters of the field on
 */
export function sea(map: GameMap, field: Field, height: number, options: { deepFrom?: number } = {}): void {
	const { deepFrom = 0.8 } = options
	eachVertex(map, (index, x, z) => {
		const share = field(x, z)
		if (share <= 0) return
		const was = map.ground[index]
		map.ground[index] = share >= 0.5 ? height + UNDER : was + (height + UNDER + 0.1 - was) * ease(0, 0.5, share)
	})
	eachCell(map, (cell, x, z) => {
		const share = field(x, z)
		if (share > 0.5) map.water[cell] = share > deepFrom ? DEEP : WADED
	})
}

/** A river down a line, from its first point to its last: `deep` in its middle where it is wide enough, else waded */
export function river(map: GameMap, line: readonly Vec2[], options: { width?: number; banks?: number; deep?: boolean; sunk?: number } = {}): Field {
	const { width = 5, banks = 5, deep = false, sunk = 0.8 } = options
	const height = profileOf(map, line, 0.6, true)
	eachVertex(map, (index, x, z) => {
		const { distance, along } = nearestOnLine(line, { x, z })
		const share = ease(width / 2 + banks, width / 2 + 0.8, distance)
		if (share > 0) map.ground[index] += (height(along) - sunk - map.ground[index]) * share
	})
	eachCell(map, (cell, x, z) => {
		const distance = distanceToLine(line, { x, z })
		if (distance < width / 2) map.water[cell] = deep && distance < width / 2 - 1.5 ? DEEP : WADED
	})
	return (x, z) => ease(width / 2 + banks, width / 2, distanceToLine(line, { x, z }))
}

/** A ford: a river's bed waded over where a field is */
export function ford(map: GameMap, field: Field): void {
	eachCell(map, (cell, x, z) => {
		if (map.water[cell] && field(x, z) > 0.5) map.water[cell] = WADED
	})
}

/** A pond or a lake where a field is over a half, as high as the lowest of its rim */
export function pond(map: GameMap, field: Field, options: { deep?: boolean } = {}): number {
	let lowest = Infinity
	eachVertex(map, (index, x, z) => {
		const share = field(x, z)
		if (share > 0 && share < 0.4) lowest = Math.min(lowest, map.ground[index])
	})
	const height = lowest - 0.35
	sea(map, field, height, { deepFrom: options.deep ? 0.95 : 2 })
	return height
}

/** How far each cell is from water, in cells, up to `most` */
export function fromWater(map: GameMap, most = 12): (x: number, z: number) => number {
	const far = new Float32Array(map.width * map.depth).fill(most)
	const relax = (cell: number, other: number, step: number) => {
		if (far[other] + step < far[cell]) far[cell] = far[other] + step
	}
	for (let cell = 0; cell < far.length; cell++) if (map.water[cell]) far[cell] = 0
	const { width, depth } = map
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			const cell = z * width + x
			if (x) relax(cell, cell - 1, 1)
			if (z) relax(cell, cell - width, 1)
			if (x && z) relax(cell, cell - width - 1, 1.4)
			if (z && x + 1 < width) relax(cell, cell - width + 1, 1.4)
		}
	for (let z = depth - 1; z >= 0; z--)
		for (let x = width - 1; x >= 0; x--) {
			const cell = z * width + x
			if (x + 1 < width) relax(cell, cell + 1, 1)
			if (z + 1 < depth) relax(cell, cell + width, 1)
			if (x + 1 < width && z + 1 < depth) relax(cell, cell + width + 1, 1.4)
			if (x && z + 1 < depth) relax(cell, cell + width - 1, 1.4)
		}
	return (x, z) => far[Math.min(depth - 1, Math.max(0, Math.floor(z))) * width + Math.min(width - 1, Math.max(0, Math.floor(x)))]
}
