/** The maps of the game, tested with no page: each is right by the rules (`checkMap`), and has every name its mission reads */
import { checkMap, createRegistry, type GameMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MISSION_NAMES, MISSIONS } from '../src/game/missions'
import { mapNamed, maps } from '../src/maps'
import { rules } from '../src/rules'
import { flatRuns, LIVED_IN } from '../scripts/maps/lib'
import { tiles } from '../src/game/tiles'

const registry = createRegistry(rules)

/** Every name a map has: its named units and buildings, regions, points, paths and cameras */
function namesOf(name: string): Set<string> {
	const map = mapNamed(name)
	return new Set([
		...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
		...map.regions.map((each) => each.name),
		...map.points.map((each) => each.name),
		...map.paths.map((each) => each.name),
		...map.cameras.map((each) => each.name)
	])
}

describe('the maps', () => {
	it.skipIf(!Object.keys(maps).length).each(Object.keys(maps))('%s has nothing wrong with it', (name) => {
		expect(checkMap(mapNamed(name), registry).filter((problem) => problem.error)).toEqual([])
	})

	it.skipIf(!Object.keys(maps).length).each(Object.keys(maps))('%s is a mission’s, with every name it reads', (name) => {
		expect(MISSIONS[name]).toBeTypeOf('function')
		const have = namesOf(name)
		expect((MISSION_NAMES[name] ?? []).filter((each) => !have.has(each))).toEqual([])
	})

	it.skipIf(!Object.keys(maps).length).each(Object.keys(maps))('%s is framed: its play area in bounds, nothing of anyone’s in the margin', (name) => {
		const map = mapNamed(name)
		// Book I's maps are framed by T06 (`book-two.md` §9): until then, a map with no bounds is all play area
		if (!map.bounds) return
		const { x, z, width, depth } = map.bounds
		const inside = (at: { x: number; z: number }) => at.x >= x && at.z >= z && at.x <= x + width && at.z <= z + depth
		for (const each of map.objects) expect(inside(each), `${each.type} ${each.name ?? each.id} at ${each.x}, ${each.z}`).toBe(true)
		for (const each of map.players) if (each.start) expect(inside(each.start), `player ${each.id}'s start`).toBe(true)
		for (const each of [...map.points, ...map.regions.map((region) => ({ name: region.name, ...region.shape }))])
			expect(inside(each), `${each.name} at ${each.x}, ${each.z}`).toBe(true)
		for (const each of map.paths) for (const at of each.points) expect(inside(at), `${each.name}`).toBe(true)
		for (const each of map.camps) expect(inside(each), `a camp at ${each.x}, ${each.z}`).toBe(true)
	})

	it('are every mission’s that has a map made', () => {
		// Book II's maps come one by one with their tasks (`book-two.md` §9, Part C): until T41 only Book I's must all be there
		for (const name of Object.keys(MISSION_NAMES).filter((each) => each.startsWith('b1-'))) expect(maps[name], name).toBeDefined()
	})
})

/** A map's tile at a cell, by name */
const tileOf = (map: GameMap, cell: number) => tiles[map.tiles[cell] - 1]?.id
/** The footprints of the game's buildings */
const footprintOf = (type: string) => rules.units.find((def) => def.id === type)?.footprint

describe('the maps, as places people live in (book-two.md §4 "Detail")', () => {
	const dressed = Object.keys(maps).filter((name) => maps[name].bounds)

	it.skipIf(!dressed.length).each(dressed)('%s has no flat run of one tile twenty cells square', (name) => {
		const map = mapNamed(name)
		expect(flatRuns(map, 20, map.bounds)).toEqual([])
	})

	it.skipIf(!dressed.length).each(dressed)('%s has scenery: four in a hundred cells of its ground, one in a hundred of its fields', (name) => {
		const map = mapNamed(name)
		const { x: x0, z: z0, width, depth } = map.bounds!
		const built = new Set<number>()
		for (const each of map.objects) {
			const fp = footprintOf(each.type)
			if (!fp) continue
			for (let dz = -fp.d / 2; dz < fp.d / 2; dz++)
				for (let dx = -fp.w / 2; dx < fp.w / 2; dx++) built.add(Math.floor(each.z + dz) * map.width + Math.floor(each.x + dx))
		}
		const kind = (cell: number) => {
			if (map.water[cell] || map.levels[cell] > 0 || built.has(cell)) return 'none'
			return tileOf(map, cell) === 'field' || tileOf(map, cell) === 'stubble' ? 'field' : 'ground'
		}
		const count = { ground: 0, field: 0, none: 0 }
		for (let z = z0; z < z0 + depth; z++) for (let x = x0; x < x0 + width; x++) count[kind(z * map.width + x)]++
		const have = { ground: 0, field: 0, none: 0 }
		for (const each of map.doodads) {
			if (each.x < x0 || each.z < z0 || each.x >= x0 + width || each.z >= z0 + depth) continue
			have[kind(Math.floor(each.z) * map.width + Math.floor(each.x))]++
		}
		if (count.ground > 400) expect(have.ground / count.ground, `${have.ground} on ${count.ground} cells of ground`).toBeGreaterThanOrEqual(0.04)
		if (count.field > 400) expect(have.field / count.field, `${have.field} on ${count.field} cells of field`).toBeGreaterThanOrEqual(0.01)
	})

	it.skipIf(!dressed.length).each(dressed)('%s has reeds, sand or rock within three cells of every water’s edge', (name) => {
		const map = mapNamed(name)
		const { x: x0, z: z0, width, depth } = map.bounds!
		const rocky = new Set(['sand', 'scree', 'torStone', 'dykeStone'])
		const edge = new Set<number>()
		for (const each of map.doodads)
			if (/reedClump|rockSalt|rockHill|weedRock|drownedWall|driftwood|(wilds\/grass_dry|nature\/river_rock)/.test(each.model))
				edge.add(Math.floor(each.z) * map.width + Math.floor(each.x))
		for (const each of map.objects) if (each.type === 'reeds' || each.type === 'rubble') edge.add(Math.floor(each.z) * map.width + Math.floor(each.x))
		// a wall at the water (a dyke's piece) is its own edge
		const built = new Set<number>()
		for (const each of map.objects) {
			const fp = footprintOf(each.type)
			if (!fp) continue
			for (let dz = -fp.d / 2; dz < fp.d / 2; dz++)
				for (let dx = -fp.w / 2; dx < fp.w / 2; dx++) built.add(Math.floor(each.z + dz) * map.width + Math.floor(each.x + dx))
		}
		const bare: string[] = []
		for (let z = z0; z < z0 + depth; z++)
			for (let x = x0; x < x0 + width; x++) {
				const cell = z * map.width + x
				if (map.water[cell] || map.levels[cell] > 0 || built.has(cell)) continue
				if (![cell - 1, cell + 1, cell - map.width, cell + map.width].some((next) => map.water[next] > 0)) continue
				let near = false
				for (let dz = -3; dz <= 3 && !near; dz++)
					for (let dx = -3; dx <= 3; dx++) {
						const other = (z + dz) * map.width + x + dx
						if (edge.has(other) || rocky.has(tileOf(map, other) ?? '')) {
							near = true
							break
						}
					}
				if (!near) bare.push(`${x - x0},${z - z0}`)
			}
		expect(bare.slice(0, 10), `${bare.length} bare cells of the water's edge`).toEqual([])
	})

	it.skipIf(!dressed.length).each(dressed)('%s has smoke from every roof lived in, and a worn way from every settlement', (name) => {
		const map = mapNamed(name)
		const effects = (map.environment as { fx?: { fx: string; x: number; z: number }[] } | undefined)?.fx ?? []
		for (const each of map.objects.filter((object) => LIVED_IN.has(object.type)))
			expect(
				effects.some((effect) => effect.fx === 'chimney' && Math.hypot(effect.x - each.x, effect.z - each.z) <= 3),
				`${each.type} ${each.name ?? each.id}'s smoke`
			).toBe(true)
		const ways = new Set(['track', 'corvaneRoad', 'cobble', 'dirtRoad', 'oldCobbles'])
		for (const each of map.objects.filter((object) => ['hall', 'tentHall', 'chiefHut', 'kraalGate'].includes(object.type))) {
			let near = false
			for (let dz = -8; dz <= 8 && !near; dz++)
				for (let dx = -8; dx <= 8; dx++)
					if (ways.has(tileOf(map, Math.floor(each.z + dz) * map.width + Math.floor(each.x + dx)) ?? '')) {
						near = true
						break
					}
			expect(near, `a worn way from ${each.type} ${each.name ?? each.id}`).toBe(true)
		}
	})
})
