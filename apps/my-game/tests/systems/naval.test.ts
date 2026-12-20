/** The sea war, tested with no page (`book-two.md` §5, §6, T15): boarding, the shallows, fog at scale, a galley aground */
import { createMap, createWorldFromMap, learn, setHeroLevel, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { loadBoat, loadOf } from '../../src/game/systems/boats'
import { ledgerOf } from '../../src/game/systems/ledger'
import { aground, boardedOf, channelFog, crewSpared, fogLaid, inShallows, runAground } from '../../src/game/systems/naval'
import { aboard, sendShip } from '../../src/game/systems/return'
import { LAYER } from '../../src/ids'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Open sea, deep everywhere, with shallows from x = 50 east */
async function sea(): Promise<World> {
	const map = createMap({ width: 96, depth: 96, game: 'warden', name: 'Naval test' })
	map.water.fill(2)
	world = await createWorldFromMap({ map, rules, seed: 7 })
	const cells: number[] = []
	for (let z = 0; z < 96; z++) for (let x = 50; x < 96; x++) cells.push(z * 96 + x)
	world.setCells(LAYER.shallows, cells, 1)
	return world
}

const rowboat = (x: number, z: number, people = 20) => {
	const each = world.spawn(UNIT.rowboat, PLAYER, { x, z })
	loadBoat(each, people)
	return each
}

describe('the sea war', () => {
	it('boards a boat a galley keeps beside for three seconds, and its people are lost', async () => {
		await sea()
		const boat = rowboat(30, 30)
		world.spawn(UNIT.galley, ENEMY, { x: 30, z: 35.5 })
		run(world, 2)
		expect(loadOf(boat).people).toBe(20)
		run(world, 2)
		expect(loadOf(boat).people).toBe(0)
		expect(boardedOf(world)).toBe(20)
	})

	it('takes a party’s worth from a ship, and Vey’s galley takes nobody', async () => {
		await sea()
		const ship = sendShip(world, 200, { x: 30, z: 30 })
		world.spawn(UNIT.vey, ENEMY, { x: 36, z: 30 })
		run(world, 4)
		expect(ship.get(aboard)).toBe(200)
		world.spawn(UNIT.galley, ENEMY, { x: 30, z: 36 })
		run(world, 3.5)
		expect(ship.get(aboard)).toBe(160)
	})

	it('keeps a galley out of the shallows', async () => {
		await sea()
		const galley = world.spawn(UNIT.galley, ENEMY, { x: 40, z: 40 })
		order(world, [galley], { type: 'move', point: { x: 70, z: 40 } })
		run(world, 15)
		expect(inShallows(world, galley.pos)).toBe(false)
		expect(galley.pos.x).toBeLessThan(50)
	})

	it('hides the Reach’s boats for a minute when Anneth lays fog over the channel', async () => {
		await sea()
		channelFog(world)
		const boat = rowboat(30, 30)
		const anneth = world.spawn(UNIT.anneth, PLAYER, { x: 31, z: 31 })
		setHeroLevel(world, anneth, 3)
		learn(world, anneth, 'seaFog')
		anneth.mana = 300
		const galley = world.spawn(UNIT.galley, ENEMY, { x: 30, z: 35.5 })
		const laid: unknown[] = []
		world.events.on(fogLaid, (payload) => laid.push(payload))
		order(world, [anneth], { type: 'cast', ability: 'seaFog', point: { x: 30, z: 30 } })
		run(world, 5)
		expect(laid).toHaveLength(1)
		expect(world.isVisibleTo(boat, world.player(ENEMY).team)).toBe(false)
		expect(loadOf(boat).people).toBe(20)
		void galley
	})

	it('runs a galley aground, and the Reach’s boats beside her five seconds take her crew off, spared', async () => {
		await sea()
		const galley = world.spawn(UNIT.galley, ENEMY, { x: 30, z: 30 })
		runAground(world, galley)
		const spared: unknown[] = []
		world.events.on(crewSpared, (payload) => spared.push(payload))
		rowboat(30, 35, 0)
		run(world, 6)
		expect(spared).toEqual([{ galley: galley.id, count: 20 }])
		expect(galley.get(aground)).toBeUndefined()
		expect(ledgerOf(world).spared).toBe(20)
	})
})
