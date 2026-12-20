/** Agents in the settlement and leads, tested with no page (`book-two.md` §6, T14) */
import { createMap, createWorldFromMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { act, agentSurrendered, agentUnmasked, disguise, disguised } from '../../src/game/systems/agents'
import { accuse, addLead, clue, leadEntered, leadsOf, setTrail, wrongAccused } from '../../src/game/systems/leads'
import { LAYER, MSG } from '../../src/ids'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** The Cross: dry ground, a pond from the well east toward the trader's camp, the camp a region */
async function cross(): Promise<World> {
	const map = createMap({ width: 80, depth: 80, game: 'warden', name: 'Leads test' })
	for (let z = 38; z < 43; z++) for (let x = 20; x < 60; x++) map.water[z * 80 + x] = 1
	map.points.push({ id: 900, name: 'well', x: 20, z: 40, facing: 0 }, { id: 901, name: 'traderCamp', x: 60, z: 40, facing: 0 })
	map.regions.push({ id: 902, name: 'wagons', shape: { kind: 'circle', x: 60, z: 60, radius: 6 } })
	world = await createWorldFromMap({ map, rules, seed: 6 })
	return world
}

function heard<T>(event: { id: string }, seconds: number): T[] {
	const got: T[] = []
	world.events.on(event as never, (payload: T) => got.push(payload))
	run(world, seconds)
	return got
}

const MERCHANT = 0

describe('agents in the settlement', () => {
	it('look like the trader’s carters until they act where the Reach sees it', async () => {
		await cross()
		const agent = disguised(world, { x: 30, z: 20 }, ENEMY, MERCHANT)
		expect(agent.def.id).toBe(UNIT.carter)
		expect(agent.owner).toBe(MERCHANT)
		// unseen: the act is done and he stays a carter
		expect(act(world, agent, 'poison')).toBe(false)
		expect(agent.get(disguise)).toBeDefined()
		world.spawn(UNIT.kinsman, PLAYER, { x: 32, z: 20 })
		run(world, 0.5)
		expect(act(world, agent, 'poison')).toBe(true)
		expect(agent.def.id).toBe(UNIT.agent)
		expect(agent.owner).toBe(ENEMY)
	})

	it('are found by a dog of the Reach’s that comes near', async () => {
		await cross()
		const agent = disguised(world, { x: 30, z: 20 }, ENEMY, MERCHANT)
		world.spawn(UNIT.dog, PLAYER, { x: 33, z: 20 })
		const why = heard<{ why: string }>(agentUnmasked, 1)
		expect(why).toEqual([expect.objectContaining({ agent: agent.id, why: 'dog' })])
	})

	it('unmasked, give themselves up surrounded', async () => {
		await cross()
		const agent = disguised(world, { x: 30, z: 20 }, ENEMY, MERCHANT)
		const edrin = world.spawn(UNIT.edrin, PLAYER, { x: 31.5, z: 20 })
		run(world, 0.5)
		order(world, [edrin], { type: 'cast', ability: 'inspect', target: agent.id, point: agent.pos })
		run(world, 3)
		expect(agent.def.id).toBe(UNIT.agent)
		for (const [x, z] of [
			[28, 20],
			[30, 18],
			[30, 22]
		])
			world.spawn(UNIT.warden, PLAYER, { x, z })
		expect(heard(agentSurrendered, 1)).toHaveLength(1)
		expect(agent.owner).toBe(MERCHANT)
	})
})

describe('leads', () => {
	it('are taken up by Edrin or Anneth walking into their region, and settled by what is inspected', async () => {
		await cross()
		addLead(world, 'wagons', 'wagons')
		const barrel = world.spawn(UNIT.barrel, MERCHANT, { x: 60.5, z: 60.5 })
		barrel.set(clue, { words: MSG['b2.well.clue.barrels'], lead: 'wagons' })
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 60, z: 55 })
		const anneth = world.spawn(UNIT.anneth, PLAYER, { x: 50, z: 60 })
		run(world, 1)
		expect(leadsOf(world)[0]).toMatchObject({ entered: false })
		void kinsman
		order(world, [anneth], { type: 'move', point: { x: 58, z: 60 } })
		expect(heard(leadEntered, 4)).toEqual([expect.objectContaining({ lead: 'wagons', by: anneth.id })])
		order(world, [anneth], { type: 'cast', ability: 'inspect', target: barrel.id, point: barrel.pos })
		run(world, 4)
		expect(leadsOf(world)[0]).toMatchObject({ entered: true, done: true })
	})

	it('shows the trail on the water when Anneth reads the tide at the well', async () => {
		await cross()
		setTrail(world, 'well', 'traderCamp')
		const anneth = world.spawn(UNIT.anneth, PLAYER, { x: 19, z: 36 })
		const { learn } = await import('@v12-engine/engine')
		learn(world, anneth, 'readTide')
		anneth.mana = 200
		run(world, 0.5)
		order(world, [anneth], { type: 'cast', ability: 'readTide', point: anneth.pos })
		run(world, 1)
		const tracks = world.terrain.cells[LAYER.tracks]!
		expect(tracks[40 * 80 + 40]).toBe(1)
		run(world, 41)
		expect(tracks[40 * 80 + 40]).toBe(0)
	})

	it('carries a wrong accusation', async () => {
		await cross()
		expect(wrongAccused(world)).toBe(false)
		accuse(world, 'rider', true)
		expect(wrongAccused(world)).toBe(true)
	})
})
