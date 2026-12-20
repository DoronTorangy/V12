/** The peoples' units, tested with no page: what each is, and that they fit the rules */
import { checkRules, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { rules, UNIT } from '../src/rules'

const registry = createRegistry(rules)

describe('the Aldaren', () => {
	it('fit the rules: nothing they name is missing (checkRules)', () => {
		expect(checkRules(rules)).toEqual([])
	})

	it('are of a small war: a Kinsman 60, a Shieldward 120', () => {
		expect(registry.unit(UNIT.kinsman).stats.health).toBe(60)
		expect(registry.unit(UNIT.shieldward).stats.health).toBe(120)
	})

	it('farm, cut and quarry: a Kinsman gathers, and builds the settlement and the dyke', () => {
		const kinsman = registry.unit(UNIT.kinsman)
		expect(kinsman.harvester).toBeDefined()
		for (const each of [UNIT.tent, UNIT.house, UNIT.granary, UNIT.dyke, UNIT.pump, UNIT.watchPost]) expect(kinsman.builds).toContain(each)
		expect(registry.unit(UNIT.field).resource?.id).toBe('grain')
		expect(registry.unit(UNIT.reeds).resource?.id).toBe('timber')
		expect(registry.unit(UNIT.rubble).resource?.id).toBe('stone')
	})

	it('cost what book-one.md §10 says: a tent 20 Timber, a house 40/20, a granary 60/30, a dyke 10 Stone, a pump 40/40, a watch-post 30 Timber', () => {
		expect(registry.unit(UNIT.tent).cost).toEqual({ timber: 20 })
		expect(registry.unit(UNIT.house).cost).toEqual({ timber: 40, stone: 20 })
		expect(registry.unit(UNIT.granary).cost).toEqual({ timber: 60, stone: 30 })
		expect(registry.unit(UNIT.dyke).cost).toEqual({ stone: 10 })
		expect(registry.unit(UNIT.pump).cost).toEqual({ timber: 40, stone: 40 })
		expect(registry.unit(UNIT.watchPost).cost).toEqual({ timber: 30 })
	})
})

describe('the Varrek', () => {
	it('are the clans of horse and herd: their people, their kraal, their beacon, and three of them by name', () => {
		for (const each of [UNIT.herder, UNIT.spearman, UNIT.horseArcher, UNIT.oathRider, UNIT.pony, UNIT.cow, UNIT.wiseWoman, UNIT.beaconKeeper])
			expect(registry.unit(each).kind).toBe('unit')
		for (const each of [UNIT.kraalWall, UNIT.kraalGate, UNIT.hut, UNIT.chiefHut, UNIT.kraalFire, UNIT.beacon, UNIT.cattlePen])
			expect(registry.unit(each).kind).toBe('building')
		expect(registry.unit(UNIT.kraalWall).wall).toEqual({ family: 'kraal' })
		expect(registry.unit(UNIT.kraalGate).wall).toEqual({ family: 'kraal', gate: true })
		expect(registry.unit(UNIT.tarin).hero?.learns).toEqual(['harrowsWord', 'oathFire', 'spearOfTheTor'])
		expect(registry.unit(UNIT.brannoc).hero?.learns).toEqual(['redhand', 'burn'])
		expect(registry.unit(UNIT.ysolt).attacks ?? []).toEqual([])
	})
})

describe('Corvane and Cassandrel', () => {
	it('are the Protectorate’s clerk, legion and Kesh, and the city’s envoy, agents, guards and galley', () => {
		for (const each of [UNIT.clerk, UNIT.legionary, UNIT.prefect, UNIT.kesh, UNIT.agent, UNIT.envoy, UNIT.guildGuard, UNIT.galley])
			expect(registry.unit(each).kind).toBe('unit')
		for (const each of [UNIT.awning, UNIT.pavilion]) expect(registry.unit(each).kind).toBe('building')
		expect(registry.unit(UNIT.kesh).invulnerable).toBe(true)
		expect(registry.unit(UNIT.galley).naval).toBe(true)
	})

	it('stand in a square round a point when the legion forms one', async () => {
		const { testWorld, run } = await import('@v12-engine/engine/testing')
		const { formSquare } = await import('../src/game/units/corvane')
		const world = await testWorld(rules)
		const legion = Array.from({ length: 8 }, (_, i) => world.spawn(UNIT.legionary, 2, { x: 10 + i, z: 10 }))
		formSquare(world, legion, { x: 24, z: 24 }, 4)
		run(world, 12)
		for (const legionary of legion) expect(Math.max(Math.abs(legionary.pos.x - 24), Math.abs(legionary.pos.z - 24))).toBeLessThan(3.2)
		world.dispose()
	})
})

describe('the drowned things of I.4', () => {
	it('are creeps of the water, a table, and jars and a book a Kinsman carries one at a time', () => {
		expect(registry.unit(UNIT.eel).level).toBe(1)
		expect(registry.unit(UNIT.crab).stats.armor).toBeGreaterThan(registry.unit(UNIT.eel).stats.armor ?? 0)
		expect(registry.unit(UNIT.drownedTable).invulnerable).toBe(true)
		expect(registry.item('jar').name).toBeTruthy()
		expect(registry.item('book').name).toBeTruthy()
		expect(registry.unit(UNIT.kinsman).inventory).toBe(1)
	})
})

describe('Book II’s others', () => {
	it('has the Moot’s chiefs and Tallow’s champion as heroes, the trader’s wagons and barrels to inspect, Vey on a galley', () => {
		for (const each of [UNIT.chiefMoss, UNIT.chiefTallow, UNIT.chiefVesk, UNIT.rook]) expect(registry.unit(each).hero, each).toBeDefined()
		for (const each of [UNIT.wagon, UNIT.barrel]) expect(registry.unit(each).undying, each).toBe(true)
		expect(registry.unit(UNIT.vey).naval).toBe(true)
	})

	it('has riders whose picks do nothing to a man and break the dyke', async () => {
		const { run, testWorld } = await import('@v12-engine/engine/testing')
		const world = await testWorld(rules, { size: 48 })
		const rider = world.spawn(UNIT.pickRider, 2, { x: 20, z: 20 })
		const man = world.spawn(UNIT.kinsman, 1, { x: 21, z: 20 })
		const dyke = world.spawn(UNIT.dyke, 1, { x: 20.5, z: 22.5 })
		run(world, 0.5)
		world.issue({ type: 'order', player: 2, entities: [rider.id], order: { type: 'attack', target: man.id } } as never)
		run(world, 4)
		expect(man.health).toBe(man.maxHealth)
		world.issue({ type: 'order', player: 2, entities: [rider.id], order: { type: 'attack', target: dyke.id } } as never)
		run(world, 4)
		expect(dyke.health).toBeLessThan(dyke.maxHealth)
		world.dispose()
	})
})
