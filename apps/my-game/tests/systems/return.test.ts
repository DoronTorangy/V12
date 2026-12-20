/** The Return, tested with no page (`book-two.md` §6, T13): the ship's clock, the split, the blockade */
import { createMap, createWorldFromMap, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { aboard, moreOf, returnOf, returnSplit, sendShip, setBlockade, startReturn, takeAboard } from '../../src/game/systems/return'
import { returnActions, returnStatus } from '../../src/look/returnPanel'
import { PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Land to the north, the sea from z = 40, the quay's end at the water and the landing behind it, the ship's offing far out */
async function harbour(): Promise<World> {
	const map = createMap({ width: 80, depth: 96, game: 'warden', name: 'Return test' })
	for (let z = 40; z < 96; z++) for (let x = 0; x < 80; x++) map.water[z * 80 + x] = 2
	map.points.push({ id: 900, name: 'quay', x: 40, z: 44, facing: 0 }, { id: 901, name: 'quayLanding', x: 40, z: 34, facing: 0 })
	map.points.push({ id: 902, name: 'ship', x: 40, z: 70, facing: 0 })
	world = await createWorldFromMap({ map, rules, seed: 5 })
	return world
}

const count = (type: string) => [...world.units.values()].filter((each) => each.alive && each.def.id === type && each.owner === PLAYER).length

describe('the Return', () => {
	it('sends a ship at its time, and lands its people at the quay as the split says', async () => {
		await harbour()
		startReturn(world, { every: 5, ships: 1, people: 200 })
		run(world, 5.6)
		const ship = [...world.units.values()].find((each) => each.def.id === UNIT.ship)!
		expect(ship.get(aboard)).toBe(200)
		run(world, 60, () => returnOf(world).landed > 0)
		expect(returnOf(world)).toMatchObject({ landed: 200, ships: 1 })
		// six tenths farmers, two wardens, two dredgers: a unit to ten
		expect([count(UNIT.kinsman), count(UNIT.warden), count(UNIT.dredger)]).toEqual([12, 4, 4])
	})

	it('puts the rest of an odd ship in the crowd, so the Hearth counts every one', async () => {
		await harbour()
		const ship = sendShip(world, 75, { x: 40, z: 50 })
		run(world, 20, () => returnOf(world).landed > 0)
		expect(ship.get(aboard)).toBe(0)
		expect(count(UNIT.kinsman) + count(UNIT.warden) + count(UNIT.dredger)).toBe(6)
		expect(count(UNIT.civilian)).toBe(1)
	})

	it('sends no ship while the sea is blockaded', async () => {
		await harbour()
		setBlockade(world, true)
		startReturn(world, { every: 4, ships: 2, people: 100 })
		run(world, 9)
		expect(count(UNIT.ship)).toBe(0)
		expect(returnOf(world).stopped).toBe(2)
		setBlockade(world, false)
		run(world, 4.5)
		expect(count(UNIT.ship)).toBe(1)
	})

	it('loses to what boards it the people taken off', async () => {
		await harbour()
		const ship = sendShip(world, 200, { x: 40, z: 80 })
		expect(takeAboard(ship, 30)).toBe(170)
		expect(ship.get(aboard)).toBe(170)
	})

	it('is split by the player a tenth at a time, from the kind that has most', async () => {
		expect(moreOf({ farmers: 6, wardens: 2, dredgers: 2 }, 'wardens')).toEqual({ farmers: 5, wardens: 3, dredgers: 2 })
		expect(moreOf({ farmers: 0, wardens: 10, dredgers: 0 }, 'wardens')).toEqual({ farmers: 0, wardens: 10, dredgers: 0 })
		await harbour()
		world.issue({ ...(returnSplit.make({ more: 'dredgers' }) as object), player: PLAYER } as never)
		run(world, 0.1)
		expect(returnOf(world).split).toEqual({ farmers: 5, wardens: 2, dredgers: 3 })
	})

	it('is on the HUD where it runs: the next ship, the split, and the buttons; not elsewhere', async () => {
		await harbour()
		const report = () => rules.report!(world, PLAYER)
		expect(returnStatus(report())).toEqual([])
		expect(returnActions.every((action) => !action.visible!(report()))).toBe(true)
		startReturn(world, { every: 90, ships: 2, people: 200 })
		const lines = returnStatus(report())
		expect(lines[0].text).toBe('Next ship 1:30 · 200 aboard')
		expect(lines[1].text).toBe('Farmers 60% · Wardens 20% · Dredgers 20%')
		expect(returnActions.every((action) => action.visible!(report()))).toBe(true)
		setBlockade(world, true)
		expect(returnStatus(report())[0]).toMatchObject({ alarm: true })
	})
})
