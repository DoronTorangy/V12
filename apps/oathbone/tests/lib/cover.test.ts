import { changeScenery, type MapDoodad } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { COVER, coverOf } from '../../src/game/lib/index'
import { PLAYER } from '../../src/ids'
import { play, worldOf } from './world'

const doodad = (id: number, model: string, x: number, z: number, radius: number, scale = 1): MapDoodad => ({
	id,
	model,
	x,
	z,
	yaw: 0,
	scale: [scale, scale, scale],
	blocks: 'walk',
	radius
})

it('is what is tall and in the way', () => {
	const cells = coverOf(
		[doodad(1, 'moth/oak.glb', 5.9, 5.9, 0.3), doodad(2, 'harrowfell/log_1.glb', 9.5, 5.5, 1), doodad(3, 'harrowfell/rock_1.glb', 12.5, 5.5, 1)],
		32,
		32
	)
	expect([...cells].flatMap((value, i) => (value ? [i] : []))).toEqual([5 * 32 + 5])
})

it('hides what is behind a house, until it is down', async () => {
	const house = doodad(700, 'harrowfell/house.glb', 32, 32, 2)
	const doodads = [house]
	const world = await worldOf({ doodads, cells: { [COVER]: coverOf(doodads, 64, 64) } })
	world.spawn('tidesworn', PLAYER, { x: 32, z: 29 })
	const seen = () => world.fog.isVisible(world.player(PLAYER).team, 32.5, 35.5)
	play(world, 0.5)
	expect(seen()).toBe(false)
	changeScenery(world, { remove: [house.id] })
	play(world, 0.5)
	expect(seen()).toBe(true)
})

it('is after every change what it would be of the scenery as it stands', async () => {
	const doodads = Array.from({ length: 24 }, (_, i) => doodad(i + 1, 'harrowfell/house.glb', 8 + (i % 6) * 5, 8 + Math.floor(i / 6) * 5, 3))
	const world = await worldOf({ doodads, cells: { [COVER]: coverOf(doodads, 64, 64) } })
	const asItStands = () => expect([...world.terrain.cells[COVER]]).toEqual([...coverOf(world.map.doodads, 64, 64)])
	asItStands()
	// (they stand in one another's cells: one that goes leaves its neighbours')
	changeScenery(world, { remove: [3] })
	asItStands()
	changeScenery(world, { remove: [4, 9], put: [doodad(10, 'harrowfell/log_1.glb', 23, 13, 2), doodad(40, 'harrowfell/house.glb', 50, 50, 2)] })
	asItStands()
	changeScenery(world, { put: [doodad(40, 'harrowfell/house.glb', 30, 50, 2), doodad(41, 'moth/oak.glb', 50.9, 50.9, 0.3)] })
	changeScenery(world, { remove: [41, 11] })
	asItStands()
	play(world, 0.5)
	asItStands()
})
