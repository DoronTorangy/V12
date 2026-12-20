/** The Spire's iron, its deep hall and the two parties, tested with no page (`book-two.md` §5, §6, T17) */
import { createMap, createWorldFromMap, learn, setHeroLevel, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { converge, hallDrained, hallRising, partiesHaveMet, setDeepHall, setIron } from '../../src/game/systems/iron'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

const ALLY = ENEMY

let world: World
afterEach(() => world?.dispose())

const W = 64
/** Dry halls: the iron at (20, 20), the deep hall a block at the east with its pump site beside it, two causeways */
async function spire(): Promise<World> {
	const map = createMap({ width: W, depth: W, game: 'warden', name: 'Spire test' })
	map.points.push({ id: 900, name: 'iron', x: 20, z: 20, facing: 0 })
	map.regions.push({ id: 901, name: 'deepHall', shape: { kind: 'rect', x: 48, z: 32, width: 10, depth: 16 } })
	map.regions.push({ id: 902, name: 'pumpSite', shape: { kind: 'rect', x: 48, z: 20, width: 6, depth: 6 } })
	map.points.push({ id: 903, name: 'room1', x: 50, z: 50, facing: 0 }, { id: 904, name: 'room2', x: 30, z: 50, facing: 0 })
	world = await createWorldFromMap({ map, rules, seed: 10 })
	return world
}

describe('the iron', () => {
	it('lets nothing be cast within three cells of it, and is cast as ever beyond', async () => {
		await spire()
		setIron(world, 'iron')
		const anneth = world.spawn(UNIT.anneth, PLAYER, { x: 21, z: 21 })
		setHeroLevel(world, anneth, 3)
		learn(world, anneth, 'readTide')
		run(world, 0.5)
		anneth.mana = anneth.maxMana
		order(world, [anneth], { type: 'cast', ability: 'readTide', point: anneth.pos })
		run(world, 1)
		expect(anneth.mana).toBe(anneth.maxMana)
		world.place(anneth, { x: 30, z: 30 })
		order(world, [anneth], { type: 'cast', ability: 'readTide', point: anneth.pos })
		run(world, 1)
		expect(anneth.mana).toBeLessThan(anneth.maxMana - 20)
	})
})

describe('the deep hall', () => {
	it('is drained by Sera’s Pump at its site over thirty seconds, and on Ledger fills again', async () => {
		await spire()
		setDeepHall(world, 'deepHall', 'pumpSite', { seconds: 30, refills: 60 })
		const wet = () => world.terrain.water.filter((value) => value !== 0).length
		expect(wet()).toBe(160)
		const said: string[] = []
		world.events.on(hallDrained, () => said.push('drained'))
		world.events.on(hallRising, () => said.push('rising'))
		const sera = world.spawn(UNIT.sera, PLAYER, { x: 48, z: 20 })
		setHeroLevel(world, sera, 3)
		learn(world, sera, 'pump')
		sera.mana = 300
		run(world, 0.5)
		order(world, [sera], { type: 'cast', ability: 'pump', point: sera.pos })
		run(world, 10)
		expect(wet()).toBeGreaterThan(0)
		run(world, 25)
		expect(said).toEqual(['drained'])
		run(world, 61)
		expect(said).toEqual(['drained', 'rising'])
		expect(wet()).toBe(160)
	})
})

describe('two parties', () => {
	it('walk the ally’s route a room at a time, and meeting, are one under the player’s hand', async () => {
		await spire()
		const tarin = world.spawn(UNIT.tarin, ALLY, { x: 58, z: 58 })
		converge(world, ALLY, ['room1', 'room2'], { every: 10, reach: 8 })
		run(world, 8)
		expect(Math.hypot(tarin.pos.x - 50, tarin.pos.z - 50)).toBeLessThan(3)
		world.spawn(UNIT.edrin, PLAYER, { x: 26, z: 50 })
		run(world, 15, () => partiesHaveMet(world))
		expect(partiesHaveMet(world)).toBe(true)
		expect(world.areAllies(ALLY, PLAYER)).toBe(true)
	})
})
