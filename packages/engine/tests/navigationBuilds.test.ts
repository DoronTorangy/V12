/**
 * The navigation built off the thread that runs the game, and kept (S37): what a build makes is data, kept by a hash
 * of what it was built from; a world made again on the same ground reads it and builds nothing; a worker builds the
 * same as this thread does; a builder that fails is built for here; and a world made from kept data plays as one
 * built just now
 */
import { MessageChannel } from 'node:worker_threads'
import { describe, expect, it } from 'vitest'
import {
	buildNavigationData,
	createWorld,
	encodeSave,
	type Rules,
	memoryNavigationCache,
	type NavigationBuild,
	type NavigationBuilds,
	navigationKey,
	navigationWorker,
	saveWorld,
	serveNavigationBuilds,
	Terrain
} from '#engine/index'
import { navigationData } from '#engine/navigation/builds'
import { generateTerrain } from '#engine/terrain'

const knight = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit' as const,
	radius: 0.5,
	stats: { health: 400, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
}
const game: Rules = { id: 'knights', name: 'Knights', units: [knight] }
const players = [
	{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] as [number, number, number] },
	{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1] as [number, number, number] }
]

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
const buildOf = (terrain: Terrain, change: Partial<typeof config> = {}): NavigationBuild => ({
	...terrain.buildMesh(true),
	config: { ...config, ...change }
})

/** A builder that counts its builds, building here */
function counting() {
	const built: string[] = []
	return {
		built,
		builder: (build: NavigationBuild) => {
			built.push(navigationKey(build))
			return buildNavigationData(build)
		}
	}
}

/** Two knights a side on rolling ground, fought for a while: the save at the end */
async function fight(terrain: Terrain, builds: NavigationBuilds): Promise<string> {
	const world = await createWorld({ terrain, rules: game, players, seed: 7, navigation: { builds } })
	for (let i = 0; i < 4; i++) {
		world.spawn('knight', 1, { x: 10 + i, z: 20 })
		world.spawn('knight', 2, { x: 30 + i, z: 26 })
	}
	for (let i = 0; i < 20 * 15; i++) world.step()
	const save = encodeSave(saveWorld(world))
	world.dispose()
	return save
}

describe('the navigation, built and kept', () => {
	it('is known by what it is built from: the same ground and the same cut, the same key', () => {
		const ground = generateTerrain({ width: 32, depth: 32, seed: 1 })
		const other = generateTerrain({ width: 32, depth: 32, seed: 2 })
		expect(navigationKey(buildOf(ground))).toBe(navigationKey(buildOf(generateTerrain({ width: 32, depth: 32, seed: 1 }))))
		expect(navigationKey(buildOf(ground))).not.toBe(navigationKey(buildOf(other)))
		expect(navigationKey(buildOf(ground))).not.toBe(navigationKey(buildOf(ground, { walkableRadius: 3 })))
	})

	it('builds the same every time: what was kept is what a build makes now', async () => {
		const build = buildOf(generateTerrain({ width: 48, depth: 48, seed: 3 }))
		expect(await buildNavigationData(build)).toEqual(await buildNavigationData(build))
	})

	it('is not built again for a world made on the same ground, and is built for other ground, or with nowhere to keep it', async () => {
		const { built, builder } = counting()
		const builds = { builder, cache: memoryNavigationCache() }
		const terrain = () => generateTerrain({ width: 48, depth: 48, seed: 4 })
		;(await createWorld({ terrain: terrain(), rules: game, players, navigation: { builds } })).dispose()
		;(await createWorld({ terrain: terrain(), rules: game, players, navigation: { builds } })).dispose()
		expect(built).toHaveLength(1)
		;(await createWorld({ terrain: new Terrain(48, 48, new Float32Array(49 * 49)), rules: game, players, navigation: { builds } })).dispose()
		expect(built).toHaveLength(2)
		;(await createWorld({ terrain: terrain(), rules: game, players, navigation: { builds: { builder, cache: null } } })).dispose()
		expect(built).toHaveLength(3)
	})

	it('keeps the last used in memory, up to what it is given', () => {
		const cache = memoryNavigationCache(10)
		cache.set('a', new Uint8Array(4))
		cache.set('b', new Uint8Array(4))
		cache.get('a')
		cache.set('c', new Uint8Array(4))
		expect(cache.get('b')).toBeUndefined()
		expect(cache.get('a')).toHaveLength(4)
		expect(cache.get('c')).toHaveLength(4)
	})

	it('is built by a worker as it is here, what the worker is sent and what it answers being plain data', async () => {
		const { port1, port2 } = new MessageChannel()
		serveNavigationBuilds(port2 as never)
		const builder = navigationWorker(port1 as never)
		const build = buildOf(generateTerrain({ width: 48, depth: 48, seed: 5 }))
		try {
			expect(await builder(build)).toEqual(await buildNavigationData(build))
		} finally {
			port1.close()
		}
	})

	it('is built by a worker made at the first build, when given what makes it', async () => {
		const { port1, port2 } = new MessageChannel()
		serveNavigationBuilds(port2 as never)
		let made = 0
		const builder = navigationWorker(() => {
			made++
			return port1 as never
		}, 1)
		expect(made).toBe(0)
		const build = buildOf(generateTerrain({ width: 32, depth: 32, seed: 6 }))
		try {
			const [first, second] = await Promise.all([builder(build), builder(build)])
			expect(first).toEqual(await buildNavigationData(build))
			expect(second).toEqual(first)
			expect(made).toBe(1)
		} finally {
			port1.close()
		}
	})

	it('is built side by side by as many workers as it may make, each made as the others are busy', async () => {
		const channels: MessageChannel[] = []
		const builder = navigationWorker(() => {
			const channel = new MessageChannel()
			serveNavigationBuilds(channel.port2 as never)
			channels.push(channel)
			return channel.port1 as never
		}, 2)
		const builds = [6, 7, 8].map((seed) => buildOf(generateTerrain({ width: 32, depth: 32, seed })))
		try {
			const made = await Promise.all(builds.map((build) => builder(build)))
			for (const [i, build] of builds.entries()) expect(made[i]).toEqual(await buildNavigationData(build))
			expect(channels).toHaveLength(2)
			// one at a time: the first, idle again, builds the next
			await builder(builds[0])
			expect(channels).toHaveLength(2)
		} finally {
			for (const channel of channels) channel.port1.close()
		}
	})

	it('is built once for the same ground asked again while it is built, and kept', async () => {
		let asked = 0
		const build = buildOf(generateTerrain({ width: 32, depth: 32, seed: 9 }))
		const builds = {
			builder: (each: typeof build) => {
				asked++
				return buildNavigationData(each)
			},
			cache: memoryNavigationCache()
		}
		const [a, b] = await Promise.all([navigationData(build, builds), navigationData(build, builds)])
		expect(a).toBe(b)
		expect(asked).toBe(1)
	})

	it('is built here when the builder fails', async () => {
		const world = await createWorld({
			terrain: generateTerrain({ width: 32, depth: 32, seed: 6 }),
			rules: game,
			players,
			navigation: { builds: { builder: () => Promise.reject(new Error('no worker')), cache: null } }
		})
		expect(world.nav.findPath({ x: 4, z: 4 }, { x: 28, z: 28 })).not.toBeNull()
		world.dispose()
	})

	it('makes a world that plays as one built just now, from what was kept', async () => {
		const terrain = () => generateTerrain({ width: 48, depth: 48, seed: 8 })
		const built = await fight(terrain(), { cache: null })
		const cache = memoryNavigationCache()
		await fight(terrain(), { cache })
		const kept = await fight(terrain(), { cache })
		expect(kept).toBe(built)
	})
})
