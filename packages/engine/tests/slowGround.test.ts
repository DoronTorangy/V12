/**
 * Slow ground changes the way (EN2): a cell's speed is an area of the navigation, each polygon weighed by `1 / speed`,
 * so a road around the mud wins where it is quicker, and a slowing layer painted in play turns the way where it was
 * painted. A build with the paint's speeds is keyed by them and builds the same each time, in a worker as on this thread
 */
import { describe, expect, it } from 'vitest'
import {
	buildNavigationData,
	createWorld,
	type Rules,
	type NavigationBuild,
	navigationKey,
	navigationWorker,
	serveNavigationBuilds,
	Terrain,
	type Vec2
} from '#engine/index'

const knight = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit' as const,
	radius: 0.5,
	stats: { health: 400, moveSpeed: 4 },
	sight: 12
}
const players = [{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] as [number, number, number] }]
const SIZE = 48
/** The mud: across the middle of the map, all but a strip along the north and south edges */
const inMud = (x: number, z: number) => x >= 14 && x < 34 && z >= 10 && z < 38
const FROM: Vec2 = { x: 5, z: 24 }
const TO: Vec2 = { x: 43, z: 24 }

/** A flat map whose mud is painted with the game's second tile */
function muddy(): Terrain {
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)))
	for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (inMud(x, z)) terrain.tiles[z * SIZE + x] = 2
	return terrain
}

const gameWith = (mud: number, layer?: number): Rules => ({
	id: 'mud',
	name: 'Mud',
	units: [knight],
	tiles: [
		{ id: 'grass', name: 'Grass' },
		{ id: 'mud', name: 'Mud', speed: mud }
	],
	...(layer !== undefined && { cellLayers: [{ id: 'swamp', name: 'Swamp', speed: layer }] })
})

/** How far from the straight line the way goes at most */
const farthest = (path: Vec2[] | null) => Math.max(...(path ?? []).map((point) => Math.abs(point.z - FROM.z)))

describe('slow ground', () => {
	it('sends a unit around the mud where that is quicker, and through ground that is only painted', async () => {
		const slow = await createWorld({ terrain: muddy(), rules: gameWith(0.2), players })
		const plain = await createWorld({ terrain: muddy(), rules: gameWith(1), players })
		// through the mud: 38 long, 20 of it at a fifth of the speed. Around it: about 60, all at full speed
		expect(farthest(slow.nav.findPath(FROM, TO))).toBeGreaterThan(13)
		expect(farthest(plain.nav.findPath(FROM, TO))).toBeLessThan(1)
		slow.dispose()
		plain.dispose()
	})

	it('weighs a slowing layer painted in play, where it was painted', async () => {
		const world = await createWorld({ terrain: muddy(), rules: gameWith(1, 0.2), players })
		expect(farthest(world.nav.findPath(FROM, TO))).toBeLessThan(1)
		const cells: number[] = []
		for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (inMud(x, z)) cells.push(z * SIZE + x)
		world.setCells('swamp', cells, 1)
		world.step()
		// all the way round, as round the map's own mud: the tiles painted on are cut again, the polygons parting where the
		// swamp does
		expect(farthest(world.nav.findPath(FROM, TO))).toBeGreaterThan(13)
		world.dispose()
	})

	it('builds the same twice, keyed by the speeds, and in a worker as here', async () => {
		const terrain = muddy()
		const values = new Float32Array(SIZE * SIZE).fill(1)
		for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (inMud(x, z)) values[z * SIZE + x] = 0.2
		const config = {
			cs: 0.25,
			ch: 0.2,
			tileSize: 48,
			walkableSlopeAngle: 38,
			walkableHeight: 10,
			walkableClimb: 3,
			walkableRadius: 2,
			maxSimplificationError: 1.1,
			mergeRegionArea: 20,
			maxVertsPerPoly: 6,
			detailSampleDist: 4,
			detailSampleMaxError: 0.5,
			expectedLayersPerTile: 1,
			maxObstacles: 8192
		}
		const build = (): NavigationBuild => ({ ...terrain.buildMesh(true), config, speeds: { width: SIZE, depth: SIZE, values } })
		const plain = (): NavigationBuild => ({ ...terrain.buildMesh(true), config })
		expect(navigationKey(build())).toBe(navigationKey(build()))
		expect(navigationKey(build())).not.toBe(navigationKey(plain()))
		const here = await buildNavigationData(build())
		expect(await buildNavigationData(build())).toEqual(here)
		const { port1, port2 } = new MessageChannel()
		serveNavigationBuilds(port2 as never)
		try {
			expect(await navigationWorker(port1 as never)(build())).toEqual(here)
		} finally {
			port1.close()
		}
	})
})
