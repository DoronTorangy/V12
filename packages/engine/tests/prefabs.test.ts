/**
 * Prefabs in code (master plan FA4): a group of things a game spawns as one, at a place, for a player, turned; the
 * files a designer made in the editor read as prefabs of the game's
 */
import { describe, expect, it } from 'vitest'
import { definePrefab, type Rules, MAP_CREEPS, MAP_NEUTRAL, nestedPartId, prefabsFrom, type UnitTypeDef } from '@v12-engine/engine'
import { TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'

/** The players of a test world, with the creeps seated: a prefab's camps are theirs */
const players = () => [
	...TEST_PLAYERS.map((player) => ({ ...player })),
	{ id: MAP_CREEPS, name: 'Creeps', team: 1000, color: [0.42, 0.36, 0.3] as [number, number, number], creeps: true }
]

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }]
}
const tower: UnitTypeDef = { id: 'tower', name: 'Tower', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 600 }, sight: 8 }
const gnoll: UnitTypeDef = { ...knight, id: 'gnoll', name: 'Gnoll' }

const outpost = definePrefab({
	id: 'test.outpost',
	contents: {
		objects: [
			{ type: 'tower', x: -3, z: 0, name: 'the left tower' },
			{ type: 'tower', x: 3, z: 0, name: 'the right tower' },
			{ type: 'knight', x: 0, z: 2, facing: Math.PI / 2, owner: 'owner' },
			{ type: 'knight', x: 0, z: -4, owner: 'neutral', health: 0.5 }
		],
		camps: [{ x: 0, z: 8, units: ['gnoll', 'gnoll'], name: 'the outpost guard' }],
		areas: [{ id: 'test.yard', shape: { kind: 'circle', x: 0, z: 0, radius: 6 } }]
	}
})
/** A camp the stronger the farther from the middle of the map */
const camp = definePrefab({
	id: 'test.camp',
	contents: (at, world) => ({
		camps: [
			{ x: 0, z: 0, units: Math.hypot(at.x - world.terrain.width / 2, at.z - world.terrain.depth / 2) > 10 ? ['gnoll', 'gnoll', 'gnoll'] : ['gnoll'] }
		]
	})
})
const game: Rules = { id: 'prefabs-test', name: 'Prefabs', units: [knight, tower, gnoll], prefabs: [outpost, camp], victory: null }

describe('a prefab in code', () => {
	it('is spawned as one: its objects for the owner or as each says, its camp, its area; turned around its middle', async () => {
		const world = await testWorld(game, { size: 64, players: players() })
		const made = world.spawnPrefab('test.outpost', { at: { x: 30, z: 30 }, owner: 1, facing: Math.PI / 2 })
		expect(made.entities).toHaveLength(4)
		const [left, right, knightOf, wounded] = made.entities
		// a quarter turn takes what was along x to along -z: the left tower (x -3) to z +3, the right to z -3
		expect(left.pos.z).toBeCloseTo(33, 0)
		expect(right.pos.z).toBeCloseTo(27, 0)
		expect(left.owner).toBe(1)
		expect(knightOf.owner).toBe(1)
		expect(knightOf.facing).toBeCloseTo(Math.PI, 2)
		expect(wounded.owner).toBe(MAP_NEUTRAL)
		expect(wounded.health).toBe(200)
		expect(world.named('the left tower')).toBe(left)
		expect(made.camps).toHaveLength(1)
		expect(made.camps[0].name).toBe('the outpost guard')
		expect([...world.index.ownedBy(MAP_CREEPS)].length).toBe(2)
		expect(made.areas).toEqual([expect.stringMatching(/^test\.yard#\d+$/)])
		expect(world.areas.has(made.areas[0])).toBe(true)
		// a second one: its names made free, its area its own
		const again = world.spawnPrefab(outpost, { at: { x: 10, z: 10 }, owner: 2 })
		expect(world.named('the left tower 2')).toBe(again.entities[0])
		expect(again.areas).toEqual([expect.stringMatching(/^test\.yard#\d+$/)])
		expect(again.areas[0]).not.toBe(made.areas[0])
		world.dispose()
	})

	it('names its areas the same in every world played the same way, whatever other worlds of the process spawned', async () => {
		const spawn = async () => {
			const world = await testWorld(game, { size: 64, players: players() })
			const areas = [
				world.spawnPrefab('test.outpost', { at: { x: 30, z: 30 }, owner: 1 }),
				world.spawnPrefab(outpost, { at: { x: 10, z: 10 }, owner: 2 })
			].flatMap((made) => made.areas)
			world.dispose()
			return areas
		}
		const first = await spawn()
		// a server's second room, a restarted game, determinism's pair of worlds
		expect(await spawn()).toEqual(first)
	})

	it('is made for the place, leaves parts out when asked, and refuses a name it has not', async () => {
		const world = await testWorld(game, { size: 64, players: players() })
		expect(world.spawnPrefab('test.camp', { at: { x: 32, z: 32 } }).camps[0].members).toHaveLength(1)
		expect(world.spawnPrefab('test.camp', { at: { x: 5, z: 5 } }).camps[0].members).toHaveLength(3)
		const partial = world.spawnPrefab('test.outpost', { at: { x: 30, z: 30 }, owner: 1, without: { objects: [0, 1], camps: [0] } })
		expect(partial.entities.map((e) => e.def.id)).toEqual(['knight', 'knight'])
		expect(partial.camps).toEqual([])
		expect(() => world.spawnPrefab('test.nothing', { at: { x: 1, z: 1 } })).toThrow(/No prefab is called "test.nothing"/)
		world.dispose()
	})

	it('reads the files a designer made in the editor: a player’s objects become the owner’s, regions areas, scenery left out', () => {
		const clip = {
			kind: 'v12-clip',
			objects: [
				{ id: 1, type: 'tower', owner: 1, x: -2, z: 0, facing: 0, scale: 1 },
				{ id: 2, type: 'knight', owner: MAP_NEUTRAL, x: 0, z: 0, facing: 0, scale: 1, name: 'a stranger' }
			],
			camps: [{ id: 3, x: 0, z: 5, units: ['gnoll'] }],
			regions: [{ id: 4, name: 'gate', shape: { kind: 'rect', x: 0, z: 0, width: 4, depth: 2 } }],
			points: [{ id: 5, name: 'spot', x: 1, z: 1, facing: 0 }],
			paths: [],
			doodads: [{ id: 6, model: 'props/flag.glb', x: 1, z: 2, yaw: 0, scale: [1, 1, 1] }]
		}
		const [fromBare, fromFile] = prefabsFrom(
			{ './prefabs/gate.prefab.json': { contents: clip }, './prefabs/other.prefab.json': { name: 'keep', version: 3, contents: clip } },
			{ prefix: 'td.' }
		)
		expect(fromBare.id).toBe('td.gate')
		expect(fromFile.id).toBe('td.keep')
		const contents = fromBare.contents as { objects: { owner: unknown }[]; camps: unknown[]; areas: { id: string }[] }
		expect(contents.objects.map((o) => o.owner)).toEqual(['owner', 'neutral'])
		expect(contents.camps).toHaveLength(1)
		expect(contents.areas[0].id).toBe('gate')
		expect(prefabsFrom({ 'x.json': { kind: 'map' } })).toEqual([])
	})

	it('spawns the prefabs inside it with it, turned with it; one inside itself is spawned once', async () => {
		const pair = definePrefab({
			id: 'test.pair',
			contents: {
				objects: [{ type: 'knight', x: 0, z: 0 }],
				prefabs: [
					{ prefab: 'test.outpost', x: 10, z: 0 },
					{ prefab: 'test.pair', x: -10, z: 0 }
				]
			}
		})
		const world = await testWorld({ ...game, prefabs: [outpost, camp, pair] }, { size: 96, players: players() })
		const made = world.spawnPrefab('test.pair', { at: { x: 40, z: 40 }, owner: 1, facing: Math.PI / 2 })
		// its knight and the outpost's four, not a second pair
		expect(made.entities).toHaveLength(5)
		expect(made.camps).toHaveLength(1)
		expect(made.areas).toHaveLength(1)
		// the outpost turned a quarter with it: its middle from x +10 to z -10
		expect(world.named('the left tower')!.pos.z).toBeCloseTo(30 + 3, 0)
		expect(world.spawnPrefab('test.pair', { at: { x: 40, z: 70 }, without: { prefabs: [0] } }).entities).toHaveLength(1)
		world.dispose()
	})

	it('reads a variant through its source, and a prefab with prefabs inside through those, as the editor places them', () => {
		const tower = {
			name: 'tower',
			version: 2,
			contents: {
				kind: 'v12-clip',
				objects: [{ id: 1, type: 'tower', owner: 1, x: 0, z: 0, facing: 0, scale: 1 }],
				camps: [{ id: 2, x: 0, z: 3, units: ['gnoll'] }],
				regions: [],
				points: [],
				paths: [],
				doodads: []
			}
		}
		const empty = { kind: 'v12-clip', objects: [], camps: [], regions: [], points: [], paths: [], doodads: [] }
		const files = {
			'./prefabs/tower.prefab.json': tower,
			'./prefabs/strong.prefab.json': {
				name: 'strong',
				version: 1,
				contents: empty,
				variant: { of: 'tower', over: { objects: { 1: { type: 'knight' } } }, without: { camps: [2] } }
			},
			'./prefabs/wall.prefab.json': {
				name: 'wall',
				version: 1,
				contents: empty,
				prefabs: [
					{ id: 1, prefab: 'tower', x: -4, z: 0 },
					{ id: 2, prefab: 'strong', x: 4, z: 0, turn: Math.PI }
				]
			},
			'./prefabs/loop.prefab.json': { name: 'loop', version: 1, contents: empty, prefabs: [{ id: 1, prefab: 'loop', x: 1, z: 0 }] }
		}
		const read = new Map(prefabsFrom(files).map((def) => [def.id, def.contents as { objects: { type: string; x: number }[]; camps: unknown[] }]))
		expect(read.get('strong')!.objects.map((o) => o.type)).toEqual(['knight'])
		expect(read.get('strong')!.camps).toEqual([])
		const wall = read.get('wall')!
		expect(wall.objects.map((o) => [o.type, Math.round(o.x)])).toEqual([
			['tower', -4],
			['knight', 4]
		])
		expect(wall.camps).toHaveLength(1)
		// a prefab inside itself: left out
		expect(read.get('loop')!.objects).toEqual([])
		expect(nestedPartId(1, 1)).not.toBe(nestedPartId(2, 1))
	})
})
