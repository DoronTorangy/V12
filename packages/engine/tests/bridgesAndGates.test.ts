/**
 * Bridges and gates: scenery one walks on, over deep water too, and scenery the rules open and shut while the game
 * runs, which what walks then goes through or around
 */
import { describe, expect, it } from 'vitest'
import {
	BRIDGE,
	checkMap,
	createMap,
	createRegistry,
	createWorldFromMap,
	decodeSave,
	encodeSave,
	gateChanged,
	type GameMap,
	isGateOpen,
	loadWorld,
	type MapDoodad,
	mapTerrain,
	saveWorld,
	setGate,
	updateMapTerrain,
	walkBetween
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

const registry = createRegistry(fixtureGame())
const doodad = (id: number, x: number, z: number, extra: Partial<MapDoodad>): MapDoodad => ({
	id,
	model: 'props/rock.glb',
	x,
	z,
	yaw: 0,
	scale: [1, 1, 1],
	...extra
})

/** A map cut in two by a river of deep water across x = 30 */
function riverMap(): GameMap {
	const map = createMap({ width: 60, depth: 40 })
	for (let z = 0; z < 40; z++) for (let x = 28; x < 32; x++) map.water[z * 60 + x] = 2
	return map
}

describe('a bridge', () => {
	it('is walked on over deep water, at its deck, and nothing is built on it', () => {
		const map = riverMap()
		expect(walkBetween(map, registry, { x: 10, z: 20 }, { x: 50, z: 20 })).toBeUndefined()
		map.doodads.push(doodad(1, 30, 20, { bridge: true, radius: 3, y: 0.2, name: 'crossing' }))
		const way = walkBetween(map, registry, { x: 10, z: 20 }, { x: 50, z: 20 })
		expect(way?.length).toBeCloseTo(40, 0)
		const terrain = mapTerrain(map)
		expect(terrain.blocked[20 * 60 + 30]).toBe(BRIDGE)
		// the deck is over the water, not on the river bed
		const v = 20 * 61 + 30
		expect(terrain.heights[v]).toBeGreaterThan(terrain.waterHeights[v])
		expect(checkMap(map, registry).some((problem) => /walk/.test(problem.message))).toBe(false)
	})
})

describe('a gate', () => {
	/** A wall across the map with a gate in it called door */
	function walled(open?: boolean): GameMap {
		const map = createMap({ width: 48, depth: 32 })
		for (let z = 0; z < 32; z++) for (const x of [23, 24]) if (z < 14 || z > 17) map.levels[z * 48 + x] = 1
		map.doodads.push(doodad(1, 24, 16, { gate: true, radius: 2.5, name: 'door', ...(open && { open: true }) }))
		return map
	}

	it('keeps walking out while it is shut, and lets it through once the rules open it', async () => {
		const world = await createWorldFromMap({ map: walled(), rules: fixtureGame(), seed: 1 })
		// the navigation takes in its obstacles as the world steps
		world.step()
		expect(isGateOpen(world, 'door')).toBe(false)
		/** How far across the wall a way from one side gets: all the way, or to where it is stopped */
		const across = () => world.nav.findPath({ x: 10, z: 16 }, { x: 38, z: 16 })?.at(-1)?.x ?? 0
		// shut: the way stops at the wall, as the cliff is no way and the gate is shut
		expect(across()).toBeLessThan(24)
		const heard: unknown[] = []
		world.events.on(gateChanged, (event) => heard.push(event))
		expect(setGate(world, 'door', true)).toBe(true)
		world.step()
		expect(heard).toEqual([{ name: 'door', open: true }])
		// open: all the way across, through it
		expect(across()).toBeCloseTo(38, 0)
		expect(world.map.doodads[0].open).toBe(true)
		expect(setGate(world, 'no-such-gate', true)).toBe(false)
	})

	it('stays as it was through a save, and starts open when the map says', async () => {
		const world = await createWorldFromMap({ map: walled(true), rules: fixtureGame(), seed: 1 })
		expect(isGateOpen(world, 'door')).toBe(true)
		setGate(world, 'door', false)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fixtureGame() })
		expect(isGateOpen(loaded, 'door')).toBe(false)
		setGate(loaded, 'door', true)
		expect(isGateOpen(loaded, 'door')).toBe(true)
	})
})

describe('what doodads keep off cells, worked out where the ground changed', () => {
	it('is as worked out over the whole map: doodads, a bridge and pathing by hand, a brush’s step at a time', () => {
		const map = riverMap()
		map.doodads.push(doodad(1, 30, 20, { bridge: true, radius: 3, y: 0.2 }))
		map.doodads.push(doodad(2, 12, 10, { blocks: 'walk', radius: 2 }))
		map.doodads.push(doodad(3, 40, 30, { blocks: 'build', radius: 1.5 }))
		map.pathing = new Uint8Array(60 * 40)
		const terrain = mapTerrain(map)
		// a step of a brush: pathing painted, water dried and the ground raised under the bridge and a rock
		for (const [x, z] of [
			[29, 19],
			[11, 9],
			[13, 11]
		]) {
			map.pathing[z * 60 + x] = 2
			map.water[z * 60 + x] = 0
			map.ground[z * 61 + x] += 0.5
			updateMapTerrain(map, terrain, { x: x - 1, z: z - 1, width: 3, depth: 3 })
		}
		const whole = mapTerrain(map)
		expect([...terrain.blocked]).toEqual([...whole.blocked])
		expect([...terrain.heights]).toEqual([...whole.heights])
	})
})
