/** The breach and Flood-Call's two outcomes, tested with no page (`book-two.md` §5, T16) */
import { createMap, createWorldFromMap, hasBuff, learn, setHeroLevel, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { breached, fieldsLost, mended, openBreaches, setEnclosure } from '../../src/game/systems/breach'
import { killedAs } from '../../src/game/systems/hows'
import { ledgerOf } from '../../src/game/systems/ledger'
import { floodCalled, setFloodCall } from '../../src/game/systems/tide'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

const W = 64
/** The sea west of x = 10, a dyke along x = 10, the enclosure east of it to x = 40 */
async function dyke(): Promise<World> {
	const map = createMap({ width: W, depth: W, game: 'warden', name: 'Breach test' })
	for (let z = 0; z < W; z++) for (let x = 0; x < 10; x++) map.water[z * W + x] = 2
	map.regions.push({ id: 900, name: 'enclosure', shape: { kind: 'rect', x: 25.5, z: 32, width: 30, depth: 64 } })
	world = await createWorldFromMap({ map, rules, seed: 8 })
	for (let z = 0; z < W; z++) world.spawn(UNIT.dyke, PLAYER, { x: 10.5, z: z + 0.5 })
	return world
}

const wet = (x: number, z: number) => world.terrain.water[z * W + x] !== 0
const dykeAt = (z: number) => [...world.units.values()].find((each) => each.alive && each.def.id === UNIT.dyke && Math.floor(each.pos.z) === z)!

describe('the breach', () => {
	it('floods the enclosure a field at a time from a dug piece, and drains when it is mended', async () => {
		await dyke()
		setEnclosure(world, 'enclosure', { every: 4, field: 8 })
		const said: unknown[] = []
		world.events.on(breached, (payload) => said.push(payload))
		world.events.on(mended, (payload) => said.push(payload))
		run(world, 1)
		expect(wet(11, 30)).toBe(false)
		world.kill(dykeAt(30))
		run(world, 13)
		expect(said).toHaveLength(1)
		expect(wet(11, 30)).toBe(true)
		const flooded = () => world.terrain.water.filter((value, cell) => value !== 0 && cell % W > 10).length
		expect(flooded()).toBeGreaterThanOrEqual(16)
		world.spawn(UNIT.dyke, PLAYER, { x: 10.5, z: 30.5 })
		run(world, 1)
		expect(openBreaches(world)).toHaveLength(0)
		expect(said).toHaveLength(2)
		run(world, 30)
		expect(flooded()).toBe(0)
	})

	it('counts two fields lost to the salt a minute a breach stands open', async () => {
		await dyke()
		setEnclosure(world, 'enclosure')
		world.kill(dykeAt(20))
		run(world, 61)
		expect(fieldsLost(world)).toBe(2)
	})
})

describe('Flood-Call over the surf and the shoal', () => {
	it('drowns the riders in the surf, written, and strands those on the shoal, spared, until the water goes', async () => {
		const map = createMap({ width: W, depth: W, game: 'warden', name: 'Surf test' })
		map.regions.push({ id: 901, name: 'surf', shape: { kind: 'rect', x: 20, z: 20, width: 10, depth: 10 } })
		map.regions.push({ id: 902, name: 'shoal', shape: { kind: 'rect', x: 40, z: 20, width: 10, depth: 10 } })
		world = await createWorldFromMap({ map, rules, seed: 9 })
		setFloodCall(world, { drown: 'surf', strand: 'shoal', seconds: 40 })
		const drowning = world.spawn(UNIT.pickRider, ENEMY, { x: 20, z: 20 })
		const stranded = world.spawn(UNIT.pickRider, ENEMY, { x: 40, z: 20 })
		const anneth = world.spawn(UNIT.anneth, PLAYER, { x: 30, z: 40 })
		setHeroLevel(world, anneth, 6)
		learn(world, anneth, 'floodCall')
		anneth.mana = 500
		const called: unknown[] = []
		world.events.on(floodCalled, (payload) => called.push(payload))
		run(world, 0.5)
		order(world, [anneth], { type: 'cast', ability: 'floodCall', point: { x: 20, z: 20 } })
		run(world, 3)
		expect(called).toEqual([{ drowned: 1, stranded: 1 }])
		expect(drowning.alive).toBe(false)
		expect(drowning.get(killedAs)).toBe('drowned')
		expect(hasBuff(stranded, 'stranded')).toBe(true)
		expect(stranded.pos).toMatchObject({ x: 40, z: 20 })
		expect(ledgerOf(world)).toMatchObject({ named: 1, spared: 1 })
		expect(world.terrain.water[20 * W + 40]).not.toBe(0)
		run(world, 40)
		expect(world.terrain.water[20 * W + 40]).toBe(0)
		expect(hasBuff(stranded, 'stranded')).toBe(false)
	})
})
