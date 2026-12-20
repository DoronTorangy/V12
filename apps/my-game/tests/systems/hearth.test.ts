/** The Hearth, tested with no page: its light from Kin and the named, building in it, healing in it, and going dark */
import { canPlaceStructure, objectiveVictory, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { CROWD, hearthLight, hearthRadius, hearthStaysLit, inHearthLight, keepHearth, kinOf, lightHearth } from '../../src/game/systems/hearth'
import { ledger } from '../../src/game/systems/ledger'
import { PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

const def = (id: string) => world.registry.unit(id)

describe('the Hearth', () => {
	it('reaches 10 + 0.02 a Kin + 0.05 a name, between 12 and 40', () => {
		expect(hearthRadius(0, 0)).toBe(12)
		expect(hearthRadius(400, 0)).toBeCloseTo(18)
		expect(hearthRadius(400, 100)).toBeCloseTo(23)
		expect(hearthRadius(100000, 0)).toBe(40)
	})

	it('counts its Kin, a crowd as the people in it, and grows its light as they come', async () => {
		world = await testWorld(rules, { size: 96 })
		const hearth = lightHearth(world, PLAYER, { x: 48, z: 48 })
		expect(hearth.get(hearthLight)?.radius).toBe(12)
		for (let i = 0; i < 20; i++) world.spawn(UNIT.civilian, PLAYER, { x: 40 + (i % 5), z: 40 + Math.floor(i / 5) })
		world.spawn(UNIT.kinsman, PLAYER, { x: 50, z: 50 })
		expect(kinOf(world, PLAYER)).toBe(20 * CROWD + 1)
		world.setState(ledger, { named: 40, spared: 0, sparedIds: [], sheet: [] })
		run(world, 1.1)
		expect(hearth.get(hearthLight)?.radius).toBeCloseTo(10 + 0.02 * 401 + 0.05 * 40)
	})

	it('lets an Aldaren building stand only in its light: a tent beside it, not one far off', async () => {
		world = await testWorld(rules, { size: 96 })
		const near = { x: 52, z: 48 }
		const far = { x: 80, z: 80 }
		// no Hearth yet: nothing stands anywhere
		expect(canPlaceStructure(world, def(UNIT.tent), near, PLAYER)).toBe(false)
		lightHearth(world, PLAYER, { x: 48, z: 48 })
		expect(inHearthLight(world, PLAYER, near)).toBe(true)
		expect(canPlaceStructure(world, def(UNIT.tent), near, PLAYER)).toBe(true)
		expect(canPlaceStructure(world, def(UNIT.tent), far, PLAYER)).toBe(false)
		// the works out on the mud stand anywhere: the dyke, the pump
		expect(canPlaceStructure(world, def(UNIT.dyke), far, PLAYER)).toBe(true)
		expect(canPlaceStructure(world, def(UNIT.pump), far, PLAYER)).toBe(true)
		// a Kinsman ordered to build out of the light does not
		world.player(PLAYER).resources.timber = 100
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 70, z: 70 })
		order(world, [kinsman], { type: 'build', unitType: UNIT.tent, point: far })
		run(world, 6)
		expect([...world.units.values()].filter((each) => each.def.id === UNIT.tent)).toHaveLength(0)
	})

	it('heals the Aldaren in its light, a point a second', async () => {
		world = await testWorld(rules, { size: 96 })
		lightHearth(world, PLAYER, { x: 48, z: 48 })
		const hurt = world.spawn(UNIT.kinsman, PLAYER, { x: 52, z: 48 })
		const out = world.spawn(UNIT.kinsman, PLAYER, { x: 80, z: 80 })
		hurt.health = out.health = 20
		run(world, 5.05)
		expect(hurt.health).toBeGreaterThanOrEqual(24)
		expect(out.health).toBe(20)
	})

	it('going dark loses the mission that gave its objective', async () => {
		world = await testWorld({ ...rules, victory: objectiveVictory }, { size: 96 })
		const hearth = lightHearth(world, PLAYER, { x: 48, z: 48 })
		keepHearth(world, PLAYER)
		world.kill(hearth)
		run(world, 0.5)
		expect(world.objectives.get(PLAYER, hearthStaysLit.id).status).toBe('failed')
		expect(world.winner).not.toBe(world.player(PLAYER).team)
	})
})
