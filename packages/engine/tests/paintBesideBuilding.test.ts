/**
 * A tile cut again alone (a slowing layer painted in play, `World.setCells`, or the ground reshaped, `reshapeGround`)
 * beside a building is the tile a fresh world of the same ground and the same buildings has, polygon for polygon, and
 * never gone: whether Detour carves the building into it or not. Buildings on either side of a tile line, at 0.5, 1.5
 * and 2.5 from it, put down before the paint and after, several at once, one taken down after, a cell painted back; on
 * each unit size's navigation, the water's and each side's
 */
import { describe, expect, it } from 'vitest'
import {
	createWorld,
	decodeSave,
	encodeSave,
	loadWorld,
	type Rules,
	saveWorld,
	Terrain,
	terrainPatch,
	type UnitTypeDef,
	type World,
	WATER_DEEP
} from '#engine/index'

const SIZE = 96
/** A tile is 12 cells: the line between the fourth and fifth column (and row) of tiles */
const LINE = 48
const knight = { id: 'knight', name: 'Knight', kind: 'unit' as const, radius: 0.5, stats: { health: 400, moveSpeed: 4 }, sight: 12 }
const giant = { id: 'giant', name: 'Giant', kind: 'unit' as const, radius: 1.2, stats: { health: 900, moveSpeed: 3 }, sight: 12 }
const boat = { id: 'boat', name: 'Boat', kind: 'unit' as const, naval: true, radius: 0.8, stats: { health: 300, moveSpeed: 3 }, sight: 12 } as UnitTypeDef
const hut = { id: 'hut', name: 'Hut', kind: 'building', radius: 0.5, footprint: { w: 1, d: 1 }, stats: { health: 300 }, sight: 2 } as UnitTypeDef
const hall = { id: 'hall', name: 'Hall', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 2 } as UnitTypeDef
const players = [
	{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] as [number, number, number] },
	{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1] as [number, number, number] }
]

const rules = (seen = false): Rules => ({
	id: 'beside',
	name: 'Beside',
	units: [knight, giant, boat, hut, hall],
	tiles: [{ id: 'grass', name: 'Grass' }],
	cellLayers: [{ id: 'swamp', name: 'Swamp', speed: 0.5 }],
	...(seen && { paths: 'seen' as const })
})

/**
 * Flat ground with a lake in the south-east corner, an island in it, and a mound in the south-west (so that a bump
 * raised elsewhere keeps the ground's bounds, and the grid it is cut on): a map of 8 by 8 tiles, and a water navigation
 */
function ground(): Terrain {
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)))
	terrain.heights[90 * (SIZE + 1) + 6] = 2
	for (let z = 66; z < SIZE; z++) {
		for (let x = 66; x < SIZE; x++) {
			if (x >= 74 && x < 80 && z >= 76 && z < 82) continue
			terrain.water[z * SIZE + x] = WATER_DEEP
			for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) terrain.waterHeights[(z + dz) * (SIZE + 1) + x + dx] = 1
		}
	}
	return terrain
}

/** The ground as a world has it now, cells and all: what a fresh world is made of */
function copy(terrain: Terrain): Terrain {
	const out = ground()
	out.heights.set(terrain.heights)
	out.water.set(terrain.water)
	out.waterHeights.set(terrain.waterHeights)
	out.tiles.set(terrain.tiles)
	for (const [id, values] of Object.entries(terrain.cells)) out.cellLayer(id).set(values)
	return out
}

/** Every Recast navigation of a world, in the order they are found: the ground's sizes, the water's, each side's */
function recastNavigations(world: World): object[] {
	const found: object[] = []
	const seen = new Set<unknown>()
	const look = (value: unknown, depth: number) => {
		if (!value || typeof value !== 'object' || seen.has(value) || depth > 5) return
		seen.add(value)
		if (value.constructor?.name === 'RecastNavigation') {
			found.push(value)
			return
		}
		for (const each of value instanceof Map ? [...value.values()] : Object.values(value)) look(each, depth + 1)
	}
	look(world.nav, 0)
	look(world.sidePaths, 0)
	return found
}

interface Tile {
	header(): { x(): number; y(): number; layer(): number; polyCount(): number } | null
	polys(index: number): { verts(index: number): number; vertCount(): number; areaAndType(): number }
	verts(index: number): number
}

/** Each navigation's tiles (x,y,layer) and its polygons, each its tile, its corners rounded and its area, in an order of their own */
function navmeshes(world: World): { tiles: string[]; polygons: string[] }[] {
	for (let i = 0; i < 4; i++) world.step()
	return recastNavigations(world).map((navigation) => {
		const nav = navigation as { drain(): void; navMesh: { getMaxTiles(): number; getTile(i: number): Tile } }
		nav.drain()
		const tiles: string[] = []
		const polygons: string[] = []
		for (let t = 0; t < nav.navMesh.getMaxTiles(); t++) {
			const tile = nav.navMesh.getTile(t)
			const header = tile.header()
			if (!header) continue
			const at = `${header.x()},${header.y()},${header.layer()}`
			tiles.push(at)
			for (let p = 0; p < header.polyCount(); p++) {
				const poly = tile.polys(p)
				const corners: string[] = []
				for (let k = 0; k < poly.vertCount(); k++) {
					const v = poly.verts(k) * 3
					corners.push([tile.verts(v), tile.verts(v + 1), tile.verts(v + 2)].map((n) => n.toFixed(2)).join(','))
				}
				polygons.push(`${at} ${corners.sort().join(' ')} area ${poly.areaAndType() & 0x3f}`)
			}
		}
		return { tiles: tiles.sort(), polygons: polygons.sort() }
	})
}

/** The tiles of each navigation the fresh world has and this one has not, and the polygons that differ */
function against(ours: ReturnType<typeof navmeshes>, theirs: ReturnType<typeof navmeshes>) {
	return theirs.map((fresh, i) => {
		const mine = new Set(ours[i].tiles)
		const kept = new Set(ours[i].polygons)
		const wanted = new Set(fresh.polygons)
		return {
			missingTiles: fresh.tiles.filter((tile) => !mine.has(tile)),
			missing: fresh.polygons.filter((each) => !kept.has(each)).length,
			only: ours[i].polygons.filter((each) => !wanted.has(each)).length
		}
	})
}

const none = (count: number) => Array.from({ length: count }, () => ({ missingTiles: [], missing: 0, only: 0 }))

/** The buildings standing in a world, as put down: what a fresh world puts down too */
const standing = (world: World) =>
	[...world.entities.values()].filter((entity) => entity.isStructure && entity.alive).map((entity) => ({ type: entity.def.id, at: { x: entity.pos.x, z: entity.pos.z }, owner: entity.owner }))

/** A world of the ground as `world` has it now, with its buildings put down: cut whole */
async function fresh(world: World, game: Rules): Promise<World> {
	const made = await createWorld({ terrain: copy(world.terrain), rules: game, players, seed: 3 })
	for (const each of standing(world)) made.spawn(each.type, { at: each.at, owner: each.owner })
	return made
}

/** Each navigation of `world` is the fresh world's (or the loaded one's, where the sides plan on what they saw) */
async function expectFresh(world: World, game: Rules, seen = false) {
	const other = seen ? await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game }) : await fresh(world, game)
	const ours = navmeshes(world)
	const theirs = navmeshes(other)
	expect(ours.length).toBe(theirs.length)
	expect(against(ours, theirs)).toEqual(none(theirs.length))
	expect(ours).toEqual(theirs)
	other.dispose()
}

type Side = 'west' | 'east' | 'north' | 'south'

/**
 * A hut `distance` from a tile line (`line`, on x for west and east, on z for north and south) on `side` of it, `along`
 * the line in the middle of a tile; a cell in the tile across the line, and one in its own
 */
function placed(side: Side, distance: number, line = LINE, along = LINE - 6): { at: { x: number; z: number }; across: number; own: number } {
	const cell = (x: number, z: number) => z * SIZE + x
	switch (side) {
		case 'west':
			return { at: { x: line - distance, z: along + 0.5 }, across: cell(line + 3, along), own: cell(line - 6, along) }
		case 'east':
			return { at: { x: line + distance, z: along + 0.5 }, across: cell(line - 4, along), own: cell(line + 5, along) }
		case 'north':
			return { at: { x: along + 0.5, z: line - distance }, across: cell(along, line + 3), own: cell(along, line - 6) }
		case 'south':
			return { at: { x: along + 0.5, z: line + distance }, across: cell(along, line - 4), own: cell(along, line + 5) }
	}
}

/**
 * Huts that Detour carves into their own tiles and not into those across the line, though they are within the reach the
 * navigation looked for obstacles in (1.5 of a half side, Detour's 1.41): 1.5 from a line for the small units' navigation,
 * 2.5 for the giants'. Each on a line of its own, no other building's tiles touching the tile across
 */
const APART = [placed('west', 1.5, 48, 42), placed('north', 1.5, 48, 30), placed('east', 2.5, 24, 66), placed('south', 2.5, 24, 66)]

describe('a tile cut again alone beside a building', () => {
	it('is not lost: the reviewer’s case, a hut 1.5 west of a tile line and a cell painted across it', async () => {
		const game = rules()
		const world = await createWorld({ terrain: ground(), rules: game, players, seed: 3 })
		world.spawn('hut', { at: { x: 10.5, z: 6.5 }, owner: 1 })
		world.step()
		world.setCells('swamp', [6 * SIZE + 15], 1)
		world.step()
		expect(world.nav.closestPoint({ x: 18, z: 6 })).not.toBeNull()
		expect(world.nav.findPath({ x: 14, z: 6 }, { x: 20, z: 8 })).not.toBeNull()
		await expectFresh(world, game)
		world.dispose()
	})

	for (const when of ['before', 'after'] as const) {
		for (const side of ['west', 'east', 'north', 'south'] as const) {
			for (const distance of [0.5, 1.5, 2.5]) {
				it(`is a fresh world's: a hut ${distance} ${side} of a tile line, put down ${when} the paint`, async () => {
					const game = rules()
					const world = await createWorld({ terrain: ground(), rules: game, players, seed: 3 })
					const { at, across } = placed(side, distance)
					if (when === 'before') world.spawn('hut', { at, owner: 1 })
					world.step()
					world.setCells('swamp', [across], 1)
					world.step()
					if (when === 'after') world.spawn('hut', { at, owner: 1 })
					await expectFresh(world, game)
					world.dispose()
				})
			}
		}
	}

	it('is a fresh world’s with several buildings about the lines, one taken down after, and cells painted back', async () => {
		const game = rules()
		const world = await createWorld({ terrain: ground(), rules: game, players, seed: 3 })
		const spawned = APART.slice(0, 2).map(({ at }) => world.spawn('hut', { at, owner: 1 }))
		world.spawn('hall', { at: { x: 70.5, z: 30.5 }, owner: 2 })
		world.step()
		world.setCells('swamp', [...APART.flatMap(({ across, own }) => [across, own]), 30 * SIZE + 73], 1)
		world.step()
		for (const { at } of APART.slice(2)) world.spawn('hut', { at, owner: 2 })
		await expectFresh(world, game)
		world.kill(spawned[1], undefined, false, 'removed')
		world.setCells('swamp', [APART[0].across, APART[2].own], 0)
		await expectFresh(world, game)
		world.setCells('swamp', APART.flatMap(({ across, own }) => [across, own]), 0)
		await expectFresh(world, game)
		world.dispose()
	})

	it('is a fresh world’s on each side’s navigation, of what each side knows', async () => {
		const game = rules(true)
		const world = await createWorld({ terrain: ground(), rules: game, players, seed: 3 })
		for (const [i, { at }] of APART.entries()) if (i !== 1) world.spawn('hut', { at, owner: i % 2 ? 2 : 1 })
		world.step()
		world.setCells('swamp', APART.map(({ across }) => across), 1)
		world.step()
		world.spawn('hut', { at: APART[1].at, owner: 2 })
		await expectFresh(world, game, true)
		world.dispose()
	})

	for (const [i, hut] of APART.entries()) {
		it(`is a fresh world’s through reshapeGround alone (${['west', 'north', 'east', 'south'][i]}), on the ground and on the water`, async () => {
			const game = rules()
			const world = await createWorld({ terrain: ground(), rules: game, players, seed: 3 })
			world.spawn('hut', { at: hut.at, owner: 1 })
			world.step()
			// a bump in the tile across the line from the hut, and the lake made smaller (the water's navigation has no
			// buildings: it is cut again alone all the same)
			const after = copy(world.terrain)
			const x = hut.across % SIZE
			const z = (hut.across - x) / SIZE
			after.heights[z * (SIZE + 1) + x] += 0.3
			for (let wz = 84; wz < 90; wz++) for (let wx = 80; wx < 84; wx++) after.water[wz * SIZE + wx] = 0
			world.reshapeGround(terrainPatch(after, { x: x - 1, z: z - 1, width: 2, depth: 2 }))
			world.reshapeGround(terrainPatch(after, { x: 80, z: 84, width: 4, depth: 6 }))
			world.step()
			// cut again alone, each navigation: not whole
			for (const navigation of recastNavigations(world)) expect((navigation as { overridden?: unknown }).overridden).toBeDefined()
			await expectFresh(world, game)
			world.dispose()
		})
	}
})
