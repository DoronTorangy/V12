/** The ground's shape: raised and hollowed by fields, flat where something stands, cut where a road goes, sunk where water lies */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { ease, type Field, nearestOnLine } from './fields'
import { hashOf } from './noise'

/** Each corner of the grid: `fn(index, x, z)` */
export function eachVertex(map: GameMap, fn: (index: number, x: number, z: number) => void): void {
	for (let z = 0, index = 0; z <= map.depth; z++) for (let x = 0; x <= map.width; x++, index++) fn(index, x, z)
}

/** Each cell, by its middle: `fn(cell, x, z)` */
export function eachCell(map: GameMap, fn: (cell: number, x: number, z: number) => void): void {
	for (let z = 0, cell = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++, cell++) fn(cell, x + 0.5, z + 0.5)
}

/** The ground's height at a place, between the grid's corners */
export function heightAt(map: GameMap, x: number, z: number): number {
	const row = map.width + 1
	const [cx, cz] = [Math.min(Math.max(x, 0), map.width - 0.001), Math.min(Math.max(z, 0), map.depth - 0.001)]
	const [x0, z0] = [Math.floor(cx), Math.floor(cz)]
	const [tx, tz] = [cx - x0, cz - z0]
	const at = (vx: number, vz: number) => map.ground[vz * row + vx]
	const near = at(x0, z0) + (at(x0 + 1, z0) - at(x0, z0)) * tx
	const far = at(x0, z0 + 1) + (at(x0 + 1, z0 + 1) - at(x0, z0 + 1)) * tx
	return near + (far - near) * tz
}

/** How steep the ground is at a place: its rise across a cell. On foot one climbs up to about 0.75 */
export function slopeAt(map: GameMap, x: number, z: number): number {
	const dx = heightAt(map, x + 0.7, z) - heightAt(map, x - 0.7, z)
	const dz = heightAt(map, x, z + 0.7) - heightAt(map, x, z - 0.7)
	return Math.hypot(dx, dz) / 1.4
}

/** The steepest that is walked on, a little under what the engine allows */
export const WALKED = 0.7

/** The ground drawn towards a height where a field is: a number, or worked out of the place and how high it was */
export function sculpt(map: GameMap, field: Field, height: number | ((x: number, z: number, was: number) => number)): void {
	eachVertex(map, (index, x, z) => {
		const share = field(x, z)
		if (share <= 0) return
		const was = map.ground[index]
		map.ground[index] += ((typeof height === 'number' ? height : height(x, z, was)) - was) * share
	})
}

/** The ground raised where a field is (minus: hollowed) */
export const raise = (map: GameMap, field: Field, by: number | ((x: number, z: number) => number)): void =>
	sculpt(map, field, (x, z, was) => was + (typeof by === 'number' ? by : by(x, z)))

/** A flat place, at the height the ground has there on average (or the one given), eased into what is round it */
export function flatten(map: GameMap, at: Vec2, radius: number, options: { edge?: number; height?: number } = {}): number {
	const { edge = 8 } = options
	let [sum, count] = [0, 0]
	eachVertex(map, (index, x, z) => {
		if (Math.hypot(x - at.x, z - at.z) > radius) return
		sum += map.ground[index]
		count++
	})
	const height = options.height ?? sum / count
	sculpt(map, (x, z) => ease(radius + edge, radius, Math.hypot(x - at.x, z - at.z)), height)
	return height
}

/** The ground's sharp steps worn down where a field is, `times` over */
export function wearDown(map: GameMap, field: Field, times = 2): void {
	const row = map.width + 1
	for (let pass = 0; pass < times; pass++) {
		const was = map.ground.slice()
		eachVertex(map, (index, x, z) => {
			const share = field(x, z)
			if (share <= 0 || !x || !z || x === map.width || z === map.depth) return
			const mean = (was[index - 1] + was[index + 1] + was[index - row] + was[index + row]) / 4
			map.ground[index] += (mean - was[index]) * share * 0.8
		})
	}
}

/** The height of a line cell by cell: the ground's own, smoothed, never steeper than `grade`; `falling` never rises */
export function profileOf(map: GameMap, line: readonly Vec2[], grade: number, falling = false): (along: number) => number {
	const heights: number[] = []
	for (let i = 0; i + 1 < line.length; i++) {
		const [a, b] = [line[i], line[i + 1]]
		const length = Math.hypot(b.x - a.x, b.z - a.z)
		const from = i === 0 ? 0 : 1
		const steps = Math.max(1, Math.round(length))
		for (let k = from; k <= steps; k++) heights.push(heightAt(map, a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps))
	}
	const smooth = heights.map((_, i) => {
		const near = heights.slice(Math.max(0, i - 6), i + 7)
		return near.reduce((sum, each) => sum + each, 0) / near.length
	})
	for (let i = 1; i < smooth.length; i++) smooth[i] = Math.min(Math.max(smooth[i], smooth[i - 1] - grade), smooth[i - 1] + (falling ? 0 : grade))
	if (!falling) for (let i = smooth.length - 2; i >= 0; i--) smooth[i] = Math.min(Math.max(smooth[i], smooth[i + 1] - grade), smooth[i + 1] + grade)
	const length = line.reduce((sum, at, i) => (i ? sum + Math.hypot(at.x - line[i - 1].x, at.z - line[i - 1].z) : 0), 0)
	return (along) => {
		const at = Math.min(Math.max((along / length) * (smooth.length - 1), 0), smooth.length - 1.001)
		const i = Math.floor(at)
		return smooth[i] + (smooth[i + 1] - smooth[i]) * (at - i)
	}
}

/** The ground cut to a way along a line, so that it is walked whatever it crosses */
export function carve(map: GameMap, line: readonly Vec2[], options: { width?: number; edge?: number; grade?: number } = {}): void {
	const { width = 4, edge = 5, grade = 0.3 } = options
	const height = profileOf(map, line, grade)
	eachVertex(map, (index, x, z) => {
		const { distance, along } = nearestOnLine(line, { x, z })
		const share = ease(width / 2 + edge, width / 2, distance)
		if (share > 0) map.ground[index] += (height(along) - map.ground[index]) * share
	})
}

/** A cliff of the engine's: the cells of a field raised whole levels, with walls of the map's rock. Nothing walks up it */
export function cliff(map: GameMap, field: Field, levels = 1): void {
	eachCell(map, (cell, x, z) => {
		// a ragged line of cells, not a ruler's
		if (field(x, z) + (hashOf(x / 3, z / 3, 41) - 0.5) * 0.3 > 0.5) map.levels[cell] = levels
	})
}

/** A ramp up a cliff: the cells of a field across its edge */
export function ramp(map: GameMap, field: Field): void {
	eachCell(map, (cell, x, z) => {
		if (field(x, z) > 0.5) map.ramps[cell] = 1
	})
}
