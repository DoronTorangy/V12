/** I.5 The First Fire, tested with no page: the rushes, the oath, the Wicks out, the wounded spared, dawn and its choice */
import { learn, type World } from '@v12-engine/engine'
import { checkDeterminism, order } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { FIRE, fireCarry, FIRE_NAMES, fireState } from '../src/game/missions/b1/fire'
import { isDown } from '../src/game/systems/downed'
import { burning } from '../src/game/systems/fire'
import { ledgerOf } from '../src/game/systems/ledger'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { at, chose, ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-05-firstfire'
let world: World
afterEach(() => world?.dispose())

/** Begins the night: the intro over */
async function night(): Promise<World> {
	world = await mission(MAP)
	ended(world, CINE['b1.fire.intro'])
	play(world, 1)
	return world
}

/** To dawn, the riders kept off the hall: the mission's clock moved on */
function toDawn(world: World): void {
	world.setState(fireState, { ...world.state(fireState), dawnAt: world.time + 1 })
	play(world, 2)
}

describe('I.5 The First Fire', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of FIRE_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('gives its objectives with the Wick farm already burning, and sends the first rush at half a minute', async () => {
		await night()
		for (const id of [OBJ['warden.b1.fire.hold'], OBJ['warden.b1.fire.wick'], OBJ['warden.b1.fire.decide'], OBJ['warden.b1.fire.wounded']])
			expect(status(world, id)).toBe('open')
		expect(world.named('wickHouse')!.get(burning)).toBeDefined()
		play(world, FIRE.rushes[0])
		expect(standing(world, UNIT.oathRider, ENEMY).length).toBe(FIRE.charge)
	})

	it('keeps Harrow’s word: no rider strikes Edrin, even beside him', async () => {
		await night()
		const edrin = world.named('edrin')!
		const rider = world.spawn(UNIT.oathRider, ENEMY, { x: edrin.pos.x + 1, z: edrin.pos.z })
		play(world, 0.5)
		order(world, [rider], { type: 'attack', target: edrin.id })
		play(world, 5)
		expect(edrin.health).toBe(edrin.maxHealth)
	})

	it('has the Wicks follow Edrin to the hall: all six out', async () => {
		await night()
		const edrin = world.named('edrin')!
		play(world, 2)
		world.place(edrin, at(world, { x: 58, z: 64 }))
		// they followed him off the farm; brought along, they come into the hall's light
		for (const name of ['wick01', 'wick02', 'wick03', 'wick04', 'wick05', 'wick06'])
			world.place(world.named(name)!, at(world, { x: 57 + Math.random() * 0.01, z: 63 }))
		play(world, 3)
		expect(status(world, OBJ['warden.b1.fire.wick'])).toBe('done')
	})

	it('puts a rider down rather than dead, and spares him when Edrin treats him', async () => {
		await night()
		const rider = world.spawn(UNIT.horseArcher, ENEMY, at(world, { x: 70, z: 100 }))
		world.damage(rider, rider.maxHealth * 0.8)
		play(world, 0.5)
		expect(isDown(rider)).toBe(true)
		const edrin = world.named('edrin')!
		edrin.mana = 1000
		if (!edrin.abilities.find((each) => each.id === 'fieldDressing')?.level) learn(world, edrin, 'fieldDressing')
		world.place(edrin, at(world, { x: 71, z: 100 }))
		play(world, 0.5)
		order(world, [edrin], { type: 'cast', ability: 'fieldDressing', target: rider.id, point: rider.pos })
		play(world, 3)
		expect(ledgerOf(world).spared).toBe(1)
	})

	it('fails when the hall falls', async () => {
		await night()
		world.kill(world.named('hall')!)
		play(world, 1)
		expect(status(world, OBJ['warden.b1.fire.hold'])).toBe('failed')
		expect(world.winner).not.toBe(world.player(PLAYER).team)
	})

	it('loses the optional when the Granary burns, and goes on', async () => {
		await night()
		world.kill(world.named('granary')!)
		play(world, 1)
		expect(status(world, OBJ['warden.b1.fire.granary'])).toBe('failed')
		expect(world.winner).toBeNull()
	})

	it.each([
		['pursue', true],
		['letGo', false]
	] as const)('is won at dawn, the hall held; chosen %s, it carries pursued %s', async (choice, pursued) => {
		await night()
		toDawn(world)
		play(world, 8)
		chose(world, CINE['b1.fire.choice'], 'pursue', choice)
		play(world, 0.2)
		ended(world, CINE['b1.fire.choice'])
		play(world, 1)
		ended(world, CINE['b1.fire.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b1.fire.hold'])).toBe('done')
		expect(status(world, OBJ['warden.b1.fire.decide'])).toBe('done')
		expect(fireCarry(world)).toEqual({ pursued, cade: pursued })
	})

	it('comes out the same played twice (checkDeterminism, 40 s: the first rush in it)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 40 * 30 })
		expect(report.twice).toBeNull()
	})
})
