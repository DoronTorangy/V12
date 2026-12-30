/** The scenery changed while the game runs: what is told, what is kept off the ground after, what a save keeps */
import { expect, it } from 'vitest'
import {
	changeScenery,
	createMap,
	createWorldFromMap,
	loadWorld,
	type MapDoodad,
	mapTerrain,
	saveWorld,
	type SceneryChange,
	sceneryChanged
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

const doodad = (id: number, x: number, z: number, extra: Partial<MapDoodad>): MapDoodad => ({
	id,
	model: 'town/house',
	x,
	z,
	yaw: 0,
	scale: [1, 1, 1],
	...extra
})

async function town(...doodads: MapDoodad[]) {
	const map = createMap({ width: 40, depth: 30 })
	for (let z = 0; z < 30; z++) for (let x = 28; x < 32; x++) map.water[z * 40 + x] = 2
	map.doodads.push(...doodads)
	const world = await createWorldFromMap({ map, rules: fixtureGame() })
	const told: SceneryChange[] = []
	world.events.on(sceneryChanged, (change) => told.push(change))
	return { map, world, told }
}

it('puts a ruin in the place of a house, and tells it', async () => {
	const house = doodad(1, 10, 10, { blocks: 'walk', radius: 2 })
	const { world, told } = await town(house, doodad(2, 20, 10, {}))
	expect(world.terrain.blocked[10 * 40 + 11]).toBe(2)
	const change: SceneryChange = { put: [{ ...house, model: 'town/house_ruin', radius: 1 }], falls: { how: 'crumble' } }
	changeScenery(world, change)
	expect(told).toEqual([change])
	expect(world.map.doodads.map((each) => each.model)).toEqual(['town/house_ruin', 'town/house'])
	expect(world.terrain.blocked[10 * 40 + 10]).toBe(2)
	expect(world.terrain.blocked[10 * 40 + 11]).toBe(0)
})

it('keeps off what another thing there still keeps off', async () => {
	const { world } = await town(doodad(1, 10, 10, { blocks: 'walk', radius: 2 }), doodad(2, 12, 10, { blocks: 'build', radius: 2 }))
	changeScenery(world, { remove: [1] })
	expect(world.map.doodads.map((each) => each.id)).toEqual([2])
	expect(world.terrain.blocked[10 * 40 + 9]).toBe(0)
	expect(world.terrain.blocked[10 * 40 + 11]).toBe(1)
})

it('says nothing of what is not there', async () => {
	const { world, told } = await town(doodad(1, 10, 10, {}))
	changeScenery(world, { remove: [7] })
	expect(told).toEqual([])
})

it('leaves the river as it was where a bridge falls', async () => {
	const { map, world } = await town(doodad(1, 30, 15, { bridge: true, radius: 3, y: 0.2 }))
	changeScenery(world, { remove: [1] })
	map.doodads.length = 0
	const bare = mapTerrain(map)
	expect(Array.from(world.terrain.blocked)).toEqual(Array.from(bare.blocked))
	bare.heights.forEach((height, v) => expect(world.terrain.heights[v]).toBeCloseTo(height, 4))
})

it('is in a save, with the ground as it was left', async () => {
	const house = doodad(1, 10, 10, { blocks: 'walk', radius: 2 })
	const { world } = await town(house)
	changeScenery(world, { put: [{ ...house, model: 'town/house_ruin', blocks: undefined, radius: undefined }] })
	const loaded = await loadWorld(saveWorld(world), { rules: fixtureGame() })
	expect(loaded.map.doodads[0].model).toBe('town/house_ruin')
	expect(loaded.terrain.blocked[10 * 40 + 10]).toBe(0)
})
