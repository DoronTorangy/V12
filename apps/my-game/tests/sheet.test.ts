/**
 * The Lowmarch's sheet against the maps made (`design/lowmarch.md`, `book-two.md` §4): every window's features land on
 * its map's own named things, within the cells the atlas allows, and its coast on the map's low water (`shore.md`)
 */
import type { GameMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { distanceTo, feature, SHEET, shoreRow, toSheet, type At } from '../scripts/maps/lowmarch'
import { shoreOf } from '../scripts/maps/lib'
import { maps } from '../src/maps'

/** Where a map's named thing is, in its play area's cells: a unit, a region's middle, a point, a path's first point */
function whereIs(map: GameMap, name: string): At | undefined {
	const corner = { x: map.bounds?.x ?? 0, z: map.bounds?.z ?? 0 }
	const found =
		map.objects.find((each) => each.name === name) ??
		map.regions.find((each) => each.name === name)?.shape ??
		map.points.find((each) => each.name === name) ??
		map.paths.find((each) => each.name === name)?.points[0]
	return found && { x: found.x - corner.x, z: found.z - corner.z }
}

const made = SHEET.windows.filter((window) => maps[window.map])

describe('the sheet', () => {
	it('has a window for every map made, each of its size', () => {
		for (const name of Object.keys(maps)) {
			const window = SHEET.windows.find((each) => each.map === name)
			expect(window, name).toBeDefined()
			const map = maps[name]
			expect([window!.width, window!.depth], name).toEqual([map.bounds?.width ?? map.width, map.bounds?.depth ?? map.depth])
		}
	})

	it.each(made.map((window) => [window.map, window] as const))('%s: its features land on its own named things', (_name, window) => {
		const map = maps[window.map]
		for (const agreement of window.agrees) {
			if (agreement.feature === 'shore') {
				const coast = shoreRow(window.year) - window.z
				expect(Math.abs(coast - shoreOf(window.map).low), `${window.map}: the coast at row ${coast}`).toBeLessThanOrEqual(agreement.cells)
				continue
			}
			const at = whereIs(map, agreement.thing!)
			expect(at, `${window.map} has ${agreement.thing}`).toBeDefined()
			const off = distanceTo(feature(agreement.feature), toSheet(window, at!))
			expect(off, `${window.map}: ${agreement.feature} is ${off.toFixed(1)} cells from ${agreement.thing}`).toBeLessThanOrEqual(agreement.cells)
		}
	})
})
