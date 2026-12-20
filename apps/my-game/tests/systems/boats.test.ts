/** Boats, tested with no page: on a small sea with a shoal and a shore, boats drift, hole, take up, land, and Edrin swims */
import { board, cargo, createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { BOAT_CAPACITY, boats, hole, loadBoat, loadOf, setBoats, SWIM_SAVES } from '../../src/game/systems/boats'
import { ledgerOf } from '../../src/game/systems/ledger'
import { addTideRegion, setTide } from '../../src/game/systems/tide'
import { PLAYER, rules, UNIT } from '../../src/rules'

const SIZE = 64

/** Deep sea south of z 40, the shore north of it (the `flats` the boats land on), a shoal of the sea at x 20–30, z 10–20 */
function seaMap(): GameMap {
	const map = createMap({ width: SIZE, depth: SIZE, game: 'warden', name: 'Boats test' })
	for (let z = 0; z < 40; z++) for (let x = 0; x < SIZE; x++) map.water[z * SIZE + x] = 2
	map.regions.push(
		{ id: 1, name: 'flats', shape: { kind: 'rect', x: 32, z: 42, width: 64, depth: 6 } },
		{ id: 2, name: 'shoalA', shape: { kind: 'rect', x: 25, z: 15, width: 10, depth: 10 } }
	)
	return map
}

let world: World
afterEach(() => world?.dispose())

async function seaWorld(): Promise<World> {
	world = await createWorldFromMap({ map: seaMap(), rules, seed: 1 })
	addTideRegion(world, 'shoalA', 'shoal')
	return world
}

const rowboat = (x: number, z: number, people = 20) => {
	const each = world.spawn(UNIT.rowboat, PLAYER, { x, z })
	loadBoat(each, people)
	return each
}

describe('the boats', () => {
	it('are pushed by the storm onto a shoal when nobody rows, and holed on its rock at low water', async () => {
		await seaWorld()
		setBoats(world, { drift: 0.6 })
		setTide(world, 'shoalA', false)
		const adrift = rowboat(25, 26)
		run(world, 40, () => !adrift.alive)
		expect(
			adrift.alive,
			JSON.stringify({ pos: adrift.pos, water: world.terrain.water[Math.floor(adrift.pos.z) * 64 + Math.floor(adrift.pos.x)] })
		).toBe(false)
		expect(world.state(boats).holed).toBe(1)
		expect(world.state(boats).water[0].count).toBe(20)
	})

	it('take up the people of a holed boat beside them, thirty to a boat, and the Hearth-pot', async () => {
		await seaWorld()
		const holed = rowboat(40, 20, 20)
		loadBoat(holed, 20, true)
		const beside = rowboat(42, 20, 20)
		hole(world, holed)
		run(world, 1)
		expect(loadOf(beside)).toEqual({ people: BOAT_CAPACITY, pot: true })
		expect(world.state(boats).water[0].count).toBe(10)
		expect(world.state(boats).potLost).toBe(false)
	})

	it('lose the pot to the sea when no boat is beside the one holed', async () => {
		await seaWorld()
		const alone = rowboat(40, 20, 20)
		loadBoat(alone, 20, true)
		hole(world, alone)
		run(world, 1)
		expect(world.state(boats).potLost).toBe(true)
	})

	it('lose those left in the water too long, and the Ledger writes them', async () => {
		await seaWorld()
		setBoats(world, { holdOn: 10 })
		hole(world, rowboat(40, 20, 20))
		run(world, 12)
		expect(world.state(boats).drowned).toBe(20)
		expect(ledgerOf(world).named).toBe(20)
	})

	it('let their people out in a landing region, and their heroes on the shore', async () => {
		await seaWorld()
		setBoats(world, { landings: ['flats'] })
		const boat = rowboat(32, 30, 20)
		const edrin = world.spawn(UNIT.edrin, PLAYER, { x: 32, z: 50 })
		board(world, edrin, boat)
		world.place(boat, { x: 32, z: 39.5 })
		run(world, 1)
		expect(world.state(boats).landed).toBe(20)
		expect(edrin.hidden).toBe(false)
		expect(edrin.pos.z).toBeGreaterThan(39)
	})

	it('hand their people to a boat beside them', async () => {
		await seaWorld()
		const from = rowboat(40, 20, 20)
		const to = rowboat(41.5, 20, 15)
		order(world, [from], { type: 'cast', ability: 'transfer', target: to.id, point: to.pos })
		run(world, 2)
		expect(loadOf(to).people).toBe(BOAT_CAPACITY)
		expect(loadOf(from).people).toBe(5)
	})

	it('carry Edrin, who swims for those in the water: ten seconds, twenty brought back', async () => {
		await seaWorld()
		const edrinsBoat = rowboat(40, 22, 0)
		const edrin = world.spawn(UNIT.edrin, PLAYER, { x: 32, z: 50 })
		board(world, edrin, edrinsBoat)
		expect(edrinsBoat.get(cargo)?.passengers).toEqual([edrin.id])
		hole(world, rowboat(46, 22, 25))
		run(world, 0.2)
		order(world, [edrinsBoat], { type: 'cast', ability: 'swim', point: { x: 46, z: 22 } })
		run(world, 6)
		expect(loadOf(edrinsBoat).people).toBe(0)
		run(world, 6)
		expect(loadOf(edrinsBoat).people).toBe(SWIM_SAVES)
		expect(world.state(boats).water[0].count).toBe(5)
	})
})
