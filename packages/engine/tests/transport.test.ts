/**
 * Transports: units get into a boat from the shore, are carried across the water out of the world, and get out on the
 * land on the other side; the boat takes no more than it has room for, and what it carries goes down with it
 */
import { describe, expect, it } from 'vitest'
import {
	cargo,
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
import { smartOrder } from '#engine/smart'
import { fixtureGame, order, run } from '@v12-engine/engine/testing'

const fixture = fixtureGame()

const boat: UnitTypeDef = {
	id: 'boat',
	name: 'Boat',
	kind: 'unit',
	radius: 0.9,
	naval: true,
	transport: { capacity: 3 },
	stats: { health: 300, moveSpeed: 6 },
	sight: 8
}
/** A transport that goes on land */
const wagon: UnitTypeDef = {
	id: 'wagon',
	name: 'Wagon',
	kind: 'unit',
	radius: 0.9,
	transport: { capacity: 2 },
	stats: { health: 300, moveSpeed: 6 },
	sight: 8
}
const game: Rules = { ...fixture, units: [...fixture.units, boat, wagon] }

/** A river across the map: x 24..40 is deep water, land either side */
async function river() {
	const map = createMap({ width: 64, depth: 48, players: 1 })
	for (let z = 0; z < 48; z++) for (let x = 24; x < 40; x++) map.water[z * 64 + x] = WATER_DEEP
	return createWorldFromMap({ map, rules: game, seed: 1 })
}

describe('a transport', () => {
	it('takes units in from the shore up to its room, carries them across, and lets them out on the other side', async () => {
		const world = await river()
		const ship = world.spawn('boat', 1, { x: 25.5, z: 24 })
		const soldiers = [0, 1, 2, 3].map((i) => world.spawn('soldier', 1, { x: 18, z: 20 + i * 2 }))
		// a right-click on it
		expect(smartOrder(world, soldiers[0], ship.pos, ship)).toEqual({ type: 'board', target: ship.id })
		for (const soldier of soldiers) order(world, [soldier], { type: 'board', target: ship.id })
		run(world, 8)
		const aboard = ship.get(cargo)!.passengers
		expect(aboard).toHaveLength(3)
		expect(soldiers.filter((soldier) => soldier.hidden)).toHaveLength(3)
		// no room for the fourth
		expect(
			smartOrder(
				world,
				soldiers.find((soldier) => !soldier.hidden)!,
				ship.pos,
				ship
			)?.type
		).not.toBe('board')

		// out on the open water: nobody gets out
		order(world, [ship], { type: 'move', point: { x: 32, z: 24 } })
		run(world, 3)
		order(world, [ship], { type: 'unload' })
		run(world, 0.2)
		expect(ship.get(cargo)!.passengers).toHaveLength(3)

		// across, and out on the far bank
		order(world, [ship], { type: 'unload', point: { x: 44, z: 24 } })
		run(world, 8)
		expect(ship.get(cargo)!.passengers).toHaveLength(0)
		const landed = soldiers.filter((soldier) => aboard.includes(soldier.id))
		for (const soldier of landed) {
			expect(soldier.hidden).toBe(false)
			expect(soldier.pos.x).toBeGreaterThan(39.5)
		}
	})

	it('keeps what it carries through a save, and takes it down when it sinks', async () => {
		const world = await river()
		const ship = world.spawn('boat', 1, { x: 25.5, z: 24 })
		const soldier = world.spawn('soldier', 1, { x: 22, z: 24 })
		order(world, [soldier], { type: 'board', target: ship.id })
		run(world, 5)
		expect(soldier.hidden).toBe(true)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const again = loaded.entities.get(ship.id)!
		expect(again.get(cargo)!.passengers).toEqual([soldier.id])
		loaded.kill(again)
		run(loaded, 0.5)
		expect(loaded.entities.get(soldier.id)?.alive ?? false).toBe(false)
	})

	it('goes to a unit of its side it was right-clicked onto, and takes it in', async () => {
		const world = await river()
		const cart = world.spawn('wagon', 1, { x: 8, z: 10 })
		const soldier = world.spawn('soldier', 1, { x: 16, z: 30 })
		expect(smartOrder(world, cart, soldier.pos, soldier)).toEqual({ type: 'load', target: soldier.id })
		order(world, [cart], { type: 'load', target: soldier.id })
		run(world, 8)
		expect(cart.get(cargo)!.passengers).toEqual([soldier.id])
		expect(soldier.hidden).toBe(true)
		// a full one takes no more: the next is followed
		const other = world.spawn('soldier', 1, { x: 12, z: 10 })
		const third = world.spawn('soldier', 1, { x: 12, z: 14 })
		order(world, [cart], { type: 'load', target: other.id })
		run(world, 3)
		expect(smartOrder(world, cart, third.pos, third)?.type).toBe('follow')
	})

	it('sails as near as the water goes, and calls its own unit aboard from there', async () => {
		const world = await river()
		const ship = world.spawn('boat', 1, { x: 32, z: 24 })
		const soldier = world.spawn('soldier', 1, { x: 14, z: 24 })
		order(world, [ship], { type: 'load', target: soldier.id })
		run(world, 12)
		expect(ship.get(cargo)!.passengers).toEqual([soldier.id])
	})
})
