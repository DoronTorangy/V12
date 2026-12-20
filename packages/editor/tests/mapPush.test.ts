import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, createWorldFromMap, type GameMap, LocalSession, startingTerrain, WATER_DEEP } from '@v12-engine/engine'
import { fixtureGame, run } from '@v12-engine/engine/testing'
import { EditorPlaying, type PlayingHost } from '#editor/editor/parts/playing'
import { mapPushCommands, objectsById } from '#editor/editor/mapPush'

const PLAYER = 1
const game = fixtureGame()
const registry = createRegistry(game)

function mapWithASoldier(): GameMap {
	const map = createMap({ width: 48, depth: 48, players: 2 })
	map.objects.push({ id: 7, type: 'soldier', owner: PLAYER, x: 10, z: 10, facing: 0, scale: 1 })
	map.objects.push({ id: 8, type: 'barracks', owner: PLAYER, x: 30, z: 30, facing: 0, scale: 1 })
	return map
}

/** As much of an editor as pushing asks: the map, its history and ground's versions, the game played here */
function host(map: GameMap, session?: LocalSession) {
	const said: string[] = []
	const made = {
		map,
		played: session && { session },
		registry,
		options: { rules: game },
		doc: { terrainVersion: 0, history: { open: false } },
		say: (text: string) => void said.push(text),
		changes: { mark: () => {} }
	}
	return { made, said, plays: new EditorPlaying(made as unknown as PlayingHost) }
}

describe('map edits pushed into the game played here (EQ10)', () => {
	it('are the debug commands that make the world the map: placed, moved, put down again, taken away, the ground', () => {
		const before = mapWithASoldier()
		const after = structuredClone(before)
		after.objects[0] = { ...after.objects[0], x: 12, facing: 1 }
		after.objects[1] = { ...after.objects[1], x: 34 }
		after.objects.push({ id: 9, type: 'archer', owner: PLAYER, x: 5, z: 5, facing: 0, scale: 1 })
		after.ground[10 * 49 + 10] = 3
		const push = mapPushCommands(
			{ objects: objectsById(before.objects), ground: startingTerrain(before, game) },
			{ objects: objectsById(after.objects), ground: startingTerrain(after, game) },
			registry
		)
		expect(push.commands.map((command) => command.type)).toEqual([
			'debug.unplace',
			'debug.place',
			'debug.mapObject',
			'debug.mapObject',
			'debug.ground'
		])
		// the barracks, a structure, taken away and put down again where it is now; the soldier moved
		expect(push.commands[0]).toMatchObject({ objects: [8] })
		expect(push.commands[1]).toMatchObject({ object: 7, point: { x: 12, z: 10 }, facing: 1 })
		expect(push.commands[2]).toMatchObject({ object: { id: 8, x: 34 } })
		expect(push).toMatchObject({ placed: 1, changed: 2, removed: 0, ground: true, resized: false })
		expect(push.commands[4]).toMatchObject({ patch: { x: 9, z: 9, width: 2, depth: 2 } })
		// one changed in more than where it stands: taken away and put down again; nothing changed, nothing sent
		const owned = structuredClone(before)
		owned.objects[0] = { ...owned.objects[0], owner: 2 }
		const same = { objects: objectsById(before.objects), ground: startingTerrain(before, game) }
		expect(mapPushCommands(same, { ...same, objects: objectsById(owned.objects) }, registry).commands.map((command) => command.type)).toEqual([
			'debug.unplace',
			'debug.mapObject'
		])
		expect(mapPushCommands(same, same, registry).commands).toEqual([])
		// another size: not pushed, and said
		const bigger = createMap({ width: 64, depth: 64, players: 2 })
		expect(mapPushCommands(same, { ...same, ground: startingTerrain(bigger, game) }, registry)).toMatchObject({ resized: true, ground: false })
	})

	it('goes into the world as each step is made, through the simulation, and not when turned off', async () => {
		const map = mapWithASoldier()
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		const session = new LocalSession(world, PLAYER, { debug: true })
		const { made, plays } = host(map, session)
		plays.followEdits()
		// placed, moved, and a river painted across
		map.objects.push({ id: 9, type: 'archer', owner: PLAYER, x: 20, z: 20, facing: 0, scale: 1 })
		map.objects[0] = { ...map.objects[0], x: 14 }
		for (let z = 0; z < 48; z++) map.water[z * 48 + 40] = WATER_DEEP
		made.doc.terrainVersion++
		// in the middle of a step: nothing yet
		made.doc.history.open = true
		expect(plays.pushEdits()).toBe(0)
		made.doc.history.open = false
		expect(plays.pushEdits()).toBe(3)
		expect(plays.pushEdits()).toBe(0)
		run(world, 0.1)
		expect(world.get(world.fromMap.get(9))?.def.id).toBe('archer')
		expect(world.get(world.fromMap.get(7))?.pos.x).toBeCloseTo(14, 0)
		expect(world.terrain.waterAt(40, 5)).toBe(WATER_DEEP)
		// taken off the map: out of the world
		map.objects.splice(2, 1)
		expect(plays.pushEdits()).toBe(1)
		run(world, 0.1)
		expect(world.find({ type: 'archer' })).toHaveLength(0)
		// turned off: kept until it is on again, then all of it
		plays.pushingEdits = false
		map.objects.splice(0, 1)
		expect(plays.pushEdits()).toBe(0)
		plays.pushingEdits = true
		expect(plays.pushEdits()).toBe(1)
		run(world, 0.1)
		expect(world.find({ type: 'soldier' })).toHaveLength(0)
	})

	it('is not for a game that may not use the debug tools, nor with nothing played', async () => {
		const map = mapWithASoldier()
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		const { plays } = host(map, new LocalSession(world, PLAYER))
		plays.followEdits()
		map.objects.push({ id: 9, type: 'archer', owner: PLAYER, x: 20, z: 20, facing: 0, scale: 1 })
		expect(plays.pushEdits()).toBe(0)
		const alone = host(map)
		alone.plays.followEdits()
		expect(alone.plays.pushEdits()).toBe(0)
		expect(alone.plays.showMap()).toBe(false)
	})
})
