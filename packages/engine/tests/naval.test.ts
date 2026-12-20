/**
 * Units on water: a boat goes on deep water and nowhere else, on a navigation of its own, and what walks does not go
 * where it sails
 */
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createWorldFromMap,
	decodeSave,
	encodeSave,
	type Rules,
	loadWorld,
	saveWorld,
	type UnitTypeDef,
	WATER_DEEP
} from '@v12-engine/engine'
import { fixtureGame, order, run } from '@v12-engine/engine/testing'

const fixture = fixtureGame()

const boat: UnitTypeDef = { id: 'boat', name: 'Boat', kind: 'unit', radius: 0.8, naval: true, stats: { health: 300, moveSpeed: 5 }, sight: 8 }
const game: Rules = { ...fixture, units: [...fixture.units, boat] }

/** A lake in the middle of a field: x 20..44, z 20..44 */
async function lake() {
	const map = createMap({ width: 64, depth: 64, players: 1 })
	for (let z = 20; z < 44; z++) for (let x = 20; x < 44; x++) map.water[z * 64 + x] = WATER_DEEP
	return createWorldFromMap({ map, rules: game, seed: 1 })
}

const onWater = (world: Awaited<ReturnType<typeof lake>>, p: { x: number; z: number }) =>
	world.terrain.water[Math.floor(p.z) * 64 + Math.floor(p.x)] === WATER_DEEP

describe('a boat', () => {
	it('is put on the water nearest where it is made, and sails there', async () => {
		const world = await lake()
		const ship = world.spawn('boat', 1, { x: 18, z: 30 })
		expect(onWater(world, ship.pos)).toBe(true)
		order(world, [ship], { type: 'move', point: { x: 40, z: 40 } })
		run(world, 8)
		expect(Math.hypot(ship.pos.x - 40, ship.pos.z - 40)).toBeLessThan(1.5)
	})

	it('sent onto land goes to the shore nearest it, and never leaves the water', async () => {
		const world = await lake()
		const ship = world.spawn('boat', 1, { x: 30, z: 30 })
		order(world, [ship], { type: 'move', point: { x: 55, z: 30 } })
		let dry = 0
		run(world, 10, () => {
			if (!onWater(world, ship.pos)) dry++
			return false
		})
		expect(dry).toBe(0)
		expect(ship.pos.x).toBeGreaterThan(41)
	})

	it('is no way across for what walks, and stays a boat through a save', async () => {
		const world = await lake()
		const soldier = world.spawn('soldier', 1, { x: 10, z: 32 })
		order(world, [soldier], { type: 'move', point: { x: 54, z: 32 } })
		let wet = 0
		run(world, 15, () => {
			if (onWater(world, soldier.pos)) wet++
			return false
		})
		expect(wet).toBe(0)
		const ship = world.spawn('boat', 1, { x: 25, z: 25 })
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const again = loaded.entities.get(ship.id)!
		order(loaded, [again], { type: 'move', point: { x: 38, z: 25 } })
		run(loaded, 6)
		expect(Math.hypot(again.pos.x - 38, again.pos.z - 25)).toBeLessThan(1.5)
	})
})
