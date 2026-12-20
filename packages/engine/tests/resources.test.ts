import { messageSent } from '@v12-engine/engine'
import { LocalSession, Terrain, createRegistry, createWorld, harvesterOf, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { run } from '@v12-engine/engine/testing'

/** A game with resources of its own, and neither gold nor lumber */
const drone: UnitTypeDef = {
	id: 'drone',
	name: 'Drone',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 100, moveSpeed: 4 },
	sight: 8,
	cost: { crystals: 50 },
	supply: 1,
	harvester: { capacity: 5, gatherTime: 1 }
}
const nexus: UnitTypeDef = {
	id: 'nexus',
	name: 'Nexus',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1000 },
	sight: 10,
	dropOff: true,
	supplyGiven: 10,
	trains: ['drone', 'golem']
}
const golem: UnitTypeDef = {
	id: 'golem',
	name: 'Golem',
	kind: 'unit',
	radius: 0.6,
	stats: { health: 300, moveSpeed: 3 },
	sight: 8,
	cost: { crystals: 100, souls: 2 },
	supply: 2,
	buildTime: 1
}
const shard: UnitTypeDef = {
	id: 'shard',
	name: 'Crystal Shard',
	kind: 'resource',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	resource: { id: 'crystals', amount: 500, slots: 3 }
}
const wisp: UnitTypeDef = { id: 'wisp', name: 'Wisp', kind: 'unit', radius: 0.3, stats: { health: 10 }, sight: 4, bounty: [7, 7] }

const crystalGame: Rules = {
	id: 'crystals',
	name: 'Crystals',
	units: [drone, nexus, golem, shard, wisp],
	resources: [
		{ id: 'crystals', name: 'Crystals', start: 200, upkeep: true },
		{ id: 'souls', name: 'Souls', start: 1 }
	],
	currency: 'crystals',
	// the smallest army already pays half
	upkeep: [{ above: 0, name: 'Taxed', income: 0.5 }],
	victory: null
}

const world = () =>
	createWorld({
		terrain: new Terrain(48, 48, new Float32Array(49 * 49)),
		rules: crystalGame,
		players: [
			{ id: 0, name: 'Nobody', team: 0, color: [1, 1, 1], neutral: true },
			{ id: 1, name: 'One', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Two', team: 2, color: [1, 0, 0] }
		]
	})

describe('resources a game defines', () => {
	it('start every player with what the game says, and are in the snapshot', async () => {
		const w = await world()
		expect(w.player(1).resources).toEqual({ crystals: 200, souls: 1 })
		expect(w.player(0).resources).toEqual({ crystals: 0, souls: 0 })
		expect(new LocalSession(w, 1).snapshot().players.find((player) => player.id === 1)!.own!.resources).toEqual({ crystals: 200, souls: 1 })
	})

	it('pay for what is made, and say what is missing', async () => {
		const w = await world()
		const said: unknown[] = []
		w.events.on(messageSent, ({ message }) => said.push(message))
		const base = w.spawn('nexus', 1, { x: 10, z: 10 })
		run(w, 0.1)
		w.issue({ type: 'train', player: 1, building: base.id, unitType: 'golem' })
		run(w, 0.1)
		// one soul short of two
		expect(said).toContainEqual({ key: 'notEnough', params: { resource: 'souls' } })
		w.player(1).resources.souls = 2
		w.issue({ type: 'train', player: 1, building: base.id, unitType: 'golem' })
		run(w, 0.1)
		expect(w.player(1).resources).toEqual({ crystals: 100, souls: 0 })
	})

	it('are gathered, with upkeep cutting into the ones that have it', async () => {
		const w = await world()
		w.spawn('nexus', 1, { x: 10, z: 10 })
		const source = w.spawn('shard', 0, { x: 18, z: 10 })
		const worker = w.spawn('drone', 1, { x: 14, z: 10 })
		run(w, 0.1)
		w.issue({ type: 'order', player: 1, entities: [worker.id], order: { type: 'harvest', target: source.id } })
		run(w, 15, () => w.player(1).resources.crystals > 200)
		// five carried, half of it taken by upkeep, rounded
		expect(w.player(1).resources.crystals).toBe(200 + Math.round(5 * 0.5))
		expect(harvesterOf(worker)!.kind).toBe('crystals')
	})

	it('pay bounties in the game money', async () => {
		const w = await world()
		const killer = w.spawn('drone', 1, { x: 10, z: 10 })
		const victim = w.spawn('wisp', 2, { x: 12, z: 10 })
		w.kill(victim, killer)
		expect(w.player(1).resources.crystals).toBe(207)
	})

	it('must be ones the game has: a cost in anything else is a mistake', async () => {
		const typo = { ...crystalGame, units: [...crystalGame.units, { ...golem, id: 'broken', cost: { crystal: 5 } }] }
		expect(() => createRegistry(typo)).toThrow('Unit type "broken" costs "crystal", which is not a resource of the game')
		// supply is taken up, not paid
		const supply = { ...crystalGame, units: [...crystalGame.units, { ...golem, id: 'hungry', cost: { crystals: 5, supply: 1 } }] }
		expect(() => createRegistry(supply)).toThrow(/"supply", which is not a resource/)
		expect(() => createRegistry({ ...crystalGame, currency: 'gold' })).toThrow(/currency "gold"/)
	})
})
