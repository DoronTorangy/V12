/**
 * What the editor's Play here pushes into the world played as the map is edited (EQ10): what the map put down kept
 * by its object (`World.fromMap`), an object put down, moved and taken away, and the ground reshaped, the ways
 * cut again of it; each a debug command, and so the same wherever the world runs
 */
import { describe, expect, it } from 'vitest'
import {
	corpses,
	createMap,
	createWorldFromMap,
	type GameMap,
	groundDifference,
	LocalSession,
	loadWorld,
	saveWorld,
	type SessionEvent,
	startingTerrain,
	terrainPatch,
	WATER_DEEP
} from '@v12-engine/engine'
import { groundCommand, mapObjectCommand, placeCommand, unplaceCommand } from '@v12-engine/engine/debug'
import { fixtureGame, run } from '@v12-engine/engine/testing'

const game = fixtureGame()
const ME = 1

function mapWithASoldier(): GameMap {
	const map = createMap({ width: 48, depth: 48, players: 2 })
	map.objects.push({ id: 7, type: 'soldier', owner: ME, x: 10, z: 10, facing: 0, scale: 1 })
	return map
}

async function played(map = mapWithASoldier()) {
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	const session = new LocalSession(world, ME, { debug: true })
	return { world, session }
}

describe('a map edited while it is played', () => {
	it('keeps what each object of the map became, by its id', async () => {
		const { world } = await played()
		const soldier = world.get(world.fromMap.get(7))
		expect(soldier?.def.id).toBe('soldier')
		expect(soldier?.pos).toMatchObject({ x: 10, z: 10 })
		// and so does a save of it, a test point's
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.fromMap.get(7)).toBe(soldier?.id)
	})

	it('puts down an object placed, as the map has it, moves it and takes it away without a corpse', async () => {
		const { world, session } = await played()
		session.send(mapObjectCommand.make({ object: { id: 9, type: 'soldier', owner: ME, x: 20, z: 20, facing: 1, scale: 1, health: 0.5 } }))
		run(world, 0.1)
		const placed = world.get(world.fromMap.get(9))!
		expect(placed.def.id).toBe('soldier')
		expect(placed.health).toBe(Math.round(placed.maxHealth / 2))
		session.send(placeCommand.make({ object: 9, point: { x: 30, z: 24 }, facing: 2 }))
		run(world, 0.1)
		expect(placed.pos.x).toBeCloseTo(30, 0)
		expect(placed.pos.z).toBeCloseTo(24, 0)
		expect(placed.facing).toBe(2)
		session.send(unplaceCommand.make({ objects: [9, 7] }))
		run(world, 0.1)
		expect(placed.alive).toBe(false)
		expect(world.find({ type: 'soldier' })).toHaveLength(0)
		expect(world.fromMap.size).toBe(0)
		expect(world.state(corpses)).toHaveLength(0)
	})

	it('refuses an object the game has no type of, and a building where there is no room', async () => {
		const { world, session } = await played()
		session.send(mapObjectCommand.make({ object: { id: 9, type: 'dragon', owner: ME, x: 20, z: 20, facing: 0, scale: 1 } }))
		session.send(mapObjectCommand.make({ object: { id: 10, type: 'barracks', owner: ME, x: 20, z: 20, facing: 0, scale: 1 } }))
		session.send(mapObjectCommand.make({ object: { id: 11, type: 'barracks', owner: ME, x: 20, z: 20, facing: 0, scale: 1 } }))
		run(world, 0.1)
		expect(world.fromMap.has(9)).toBe(false)
		expect(world.fromMap.has(10)).toBe(true)
		expect(world.fromMap.has(11)).toBe(false)
		expect(session.snapshot().events.some((event) => event.type === 'message' && event.message.key === 'noRoomHere')).toBe(true)
	})

	it('reshapes the ground as the map has it now: the heights, the water and the ways, told to the player', async () => {
		const map = mapWithASoldier()
		const { world, session } = await played(map)
		const before = startingTerrain(map, game)
		const from = { x: 5, z: 24 }
		const to = { x: 43, z: 24 }
		expect(world.nav.findPath(from, to)?.at(-1)?.x).toBeCloseTo(43, 0)
		// a hill, and a river of deep water across the map (its surface on the vertices about it: a cell more)
		map.ground[30 * 49 + 30] = 4
		for (let z = 0; z < 48; z++) for (let x = 22; x < 26; x++) map.water[z * 48 + x] = WATER_DEEP
		const after = startingTerrain(map, game)
		const rect = groundDifference(before, after)!
		expect(rect).toMatchObject({ x: 21, z: 0, width: 10, depth: 48 })
		session.snapshot()
		session.send(groundCommand.make({ patch: terrainPatch(after, rect) }))
		run(world, 0.1)
		expect(world.terrain.vertexHeight(30, 30)).toBe(after.vertexHeight(30, 30))
		expect(world.terrain.waterAt(23, 10)).toBe(WATER_DEEP)
		expect(world.grid.isBuildable(23, 10)).toBe(false)
		// no way across the river on foot: the path ends on this side of it
		expect(world.nav.findPath(from, to)?.at(-1)?.x ?? 0).toBeLessThan(23)
		const told = session.snapshot().events.filter((event): event is Extract<SessionEvent, { type: 'ground' }> => event.type === 'ground')
		expect(told.map((event) => event.patch)).toMatchObject([{ x: 21, z: 0, width: 10, depth: 48 }])
		// the soldier stands where it stood, and walks on
		expect(world.get(world.fromMap.get(7))?.pos).toMatchObject({ x: 10, z: 10 })
	})

	it('refuses a patch that does not fit the ground', async () => {
		const { world, session } = await played()
		const patch = terrainPatch(world.terrain, { x: 40, z: 40, width: 8, depth: 8 })
		session.send(groundCommand.make({ patch: { ...patch, x: 44 } }))
		run(world, 0.1)
		expect(session.snapshot().events.some((event) => event.type === 'message' && event.message.key === 'dataRefused')).toBe(true)
	})
})
