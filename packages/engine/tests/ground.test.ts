/**
 * The ground not in every save and welcome (S36): a world made from a map the game ships keeps, in its save and in
 * the welcome a host sends, only the map's name, a hash of its ground and the cells that changed since; whoever reads
 * it finds the map among the game's own, and a player who has not got it is sent the ground once, in parts. A world on
 * bare ground, or on a map the game does not ship as it is, keeps all of it, as before
 */
import { describe, expect, it } from 'vitest'
import {
	connect,
	createMap,
	createWorldFromMap,
	decodeSave,
	encodeSave,
	type GameMap,
	type Rules,
	isGroundChanges,
	loadWorld,
	loopback,
	SaveError,
	saveTerrain,
	saveWorld,
	SessionHost,
	type Terrain
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

/** The fixture game, which ships no maps of its own */
const fixture = fixtureGame()

const LAYERS = ['heights', 'levels', 'water', 'waterHeights', 'tiles', 'blocked'] as const
const same = (a: Terrain, b: Terrain) => {
	expect([a.width, a.depth]).toEqual([b.width, b.depth])
	for (const key of LAYERS) expect([...a[key]], key).toEqual([...b[key]])
}

/** A large map of rolling ground, which a whole save of is large */
function hills(size: number): GameMap {
	const map = createMap({ width: size, depth: size, game: 'fixture', name: `Hills ${size}` })
	for (let i = 0; i < map.ground.length; i++) map.ground[i] = Math.sin(i * 0.37) * 2 + Math.cos(i * 0.011) * 3
	return map
}

/** A map the game ships, and the game with it */
const road = hills(64)
const shipping: Rules = { ...fixture, maps: [road] }
const PLAYER = 1

describe('the ground of a save', () => {
	it('is the map it started as and what changed of it, where the game ships the map, and comes back the same', async () => {
		const world = await createWorldFromMap({ map: structuredClone(road), rules: shipping })
		// a cell painted, a hill raised
		world.terrain.tiles[5] = 2
		world.terrain.heights[40] += 1.5
		const save = saveWorld(world)
		const ground = save.terrain
		expect(isGroundChanges(ground)).toBe(true)
		if (!isGroundChanges(ground)) return
		expect(ground.map).toBe(road.name)
		expect(Object.keys(ground.changes).sort()).toEqual(['heights', 'tiles'])
		expect(ground.changes.tiles?.count).toBe(1)

		const loaded = await loadWorld(decodeSave(encodeSave(save)), { rules: shipping })
		same(loaded.terrain, world.terrain)
		// and its next save keeps only the changes again
		expect(isGroundChanges(saveWorld(loaded).terrain)).toBe(true)
		world.dispose()
		loaded.dispose()
	})

	it('is all of it on a map the game does not ship, or ships otherwise now, as before', async () => {
		const map = structuredClone(road)
		const world = await createWorldFromMap({ map, rules: { ...fixture, maps: [] } })
		expect(isGroundChanges(saveWorld(world).terrain)).toBe(false)
		// the shipped map changed since: its name is not enough
		map.ground[0] += 1
		const other = await createWorldFromMap({ map, rules: { ...fixture, maps: [map] } })
		const changed = { ...fixture, maps: [{ ...map, ground: map.ground.map((height) => height + 0.5) }] }
		const saved = saveWorld(other)
		expect(isGroundChanges(saved.terrain)).toBe(true)
		await expect(loadWorld(saved, { rules: changed })).rejects.toThrow(SaveError)
		await expect(loadWorld(saved, { rules: changed })).rejects.toMatchObject({ reason: 'ground' })
		// the map handed in, in code, is found
		const back = await loadWorld(saved, { rules: changed, maps: [map] })
		same(back.terrain, other.terrain)
		for (const each of [world, other, back]) each.dispose()
	})

	it('of a large map is a few bytes, where all of it is hundreds of thousands', async () => {
		const map = hills(256)
		const game: Rules = { ...fixture, maps: [map] }
		const world = await createWorldFromMap({ map, rules: game })
		const whole = JSON.stringify(saveTerrain(world.terrain)).length
		const changes = JSON.stringify(saveWorld(world).terrain).length
		expect(whole).toBeGreaterThan(200_000)
		expect(changes).toBeLessThan(200)
		world.dispose()
	})
})

describe('the ground of a welcome', () => {
	async function joined(game: Rules, map: GameMap) {
		const world = await createWorldFromMap({ map, rules: { ...fixture, maps: [map] } })
		world.terrain.tiles[3] = 1
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		// what the player asks for of the ground
		const asked: unknown[] = []
		const send = client.send.bind(client)
		client.send = (text: string) => {
			const message = JSON.parse(text) as { type: string; part?: number }
			if (message.type === 'ground') asked.push(message.part)
			send(text)
		}
		// what the host sends of the ground
		const sent: number[] = []
		const post = server.send.bind(server)
		server.send = (text: string) => {
			if (text.startsWith('{"type":"ground"')) sent.push((JSON.parse(text) as { part: number }).part)
			post(text)
		}
		const session = await connect(client, { rules: game })
		return { world, host, session, asked, sent, client }
	}

	it('is the changes, for a player who has the map', async () => {
		const map = hills(128)
		const { world, host, session, asked } = await joined({ ...fixture, maps: [map] }, map)
		same(session.terrain, world.terrain)
		// no ground asked for
		expect(asked).toEqual([])
		host.dispose()
		session.dispose()
		world.dispose()
	})

	it('is sent in parts, once, to a player who has not got the map, as the same game', async () => {
		const map = hills(256)
		const { world, host, session, asked } = await joined({ ...fixture, maps: [] }, map)
		same(session.terrain, world.terrain)
		// asked for a part at a time, each once: a large ground is several
		expect(asked.length).toBeGreaterThan(1)
		expect(asked).toEqual(asked.map((_, i) => i))
		host.dispose()
		session.dispose()
		world.dispose()
	})

	it('sends each part once, however often it is asked for: a request of a few bytes is not answered with hundreds of thousands again and again (RV37)', async () => {
		const map = hills(256)
		const { world, host, session, sent, client } = await joined({ ...fixture, maps: [] }, map)
		const once = [...sent]
		expect(once.length).toBeGreaterThan(1)
		for (let i = 0; i < 20; i++) client.send(JSON.stringify({ type: 'ground', part: i % once.length }))
		await new Promise((resolve) => setTimeout(resolve, 20))
		expect(sent).toEqual(once)
		host.dispose()
		session.dispose()
		world.dispose()
	})
})
