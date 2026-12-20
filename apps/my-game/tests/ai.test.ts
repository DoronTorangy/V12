/**
 * The computers of Book I (T41), tested with no page: Redhand's raiders at the First Fire and the Compact, Pell's agents
 * at the Queen's Gift, each played by a `missionBrain` and watched as it thinks (`watchComputer`: a unit in one squad,
 * commands about what it sees, no order sent again to a unit still at it)
 */
import { type World } from '@v12-engine/engine'
import { watchComputer } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { COMPACT, compactState } from '../src/game/missions/b1/compact'
import { FIRE } from '../src/game/missions/b1/fire'
import { giftState } from '../src/game/missions/b1/gift'
import { CINE } from '../src/ids'
import { commanded } from '../src/game/systems/allied'
import { ALLY, ENEMY, PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, standing } from './mission'

let world: World
afterEach(() => world?.dispose())

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('the computers of Book I', () => {
	it('ride the First Fire’s rushes: the charge at the hall, the archers at the Granary, never a blow at Edrin', async () => {
		world = await mission('b1-05-firstfire')
		ended(world, CINE['b1.fire.intro'])
		const watch = watchComputer(world, ENEMY)
		const edrin = world.named('edrin')!
		const hall = world.named('hall')!
		let nearest = Infinity
		play(world, FIRE.rushes[0] + 70, () => {
			for (const rider of standing(world, UNIT.oathRider, ENEMY)) nearest = Math.min(nearest, distance(rider.pos, hall.pos))
			return false
		})
		watch.assert()
		expect(watch.decisions.some((decision) => /charge 1 rides at/.test(decision.line))).toBe(true)
		expect(watch.decisions.some((decision) => /archers 1 rides at/.test(decision.line))).toBe(true)
		expect(nearest).toBeLessThan(12)
		expect(edrin.health).toBe(edrin.maxHealth)
		watch.stop()
	}, 60_000)

	it('play Pell’s agents: to the sluices still shut, away from a hunter who comes near', async () => {
		world = await mission('b1-06-queensgift')
		const watch = watchComputer(world, ENEMY)
		play(world, 12)
		watch.assert()
		expect(watch.commands).toBeGreaterThan(0)
		// a Warden set beside an agent at his work: he runs
		const agent = standing(world, UNIT.agent, ENEMY)[0]
		const warden = standing(world, UNIT.warden, PLAYER)[0]
		world.place(warden, { x: agent.pos.x + 4, z: agent.pos.z })
		const before = distance(agent.pos, warden.pos)
		play(world, 3)
		expect(distance(agent.pos, warden.pos)).toBeGreaterThan(before)
		watch.assert()
		expect(world.state(giftState).told).toBeDefined()
		watch.stop()
	}, 60_000)

	it('ride the Compact’s ambush, half at the island and half at Tarin, and off when Brannoc sounds the retreat', async () => {
		world = await mission('b1-08-compact')
		ended(world, CINE['b1.compact.intro'])
		play(world, 1)
		const stone = world.named('stone')!
		world.place(world.named('edrin')!, { x: stone.pos.x + 2, z: stone.pos.z - 1 })
		world.place(world.named('sera')!, { x: stone.pos.x - 2, z: stone.pos.z })
		const watch = watchComputer(world, ENEMY)
		play(world, COMPACT.line + 20)
		watch.assert()
		expect(world.state(compactState).riders.length).toBe(COMPACT.riders)
		expect(watch.decisions.some((decision) => /island rides at/.test(decision.line))).toBe(true)
		expect(watch.decisions.some((decision) => /tarin rides at/.test(decision.line))).toBe(true)
		watch.stop()
	}, 60_000)

	it('graze Harrow’s herd over the Reach’s barley at the Herd on the Fields, the spearmen keeping the kraal', async () => {
		world = await mission('b1-03-kraal')
		const watch = watchComputer(world, 0)
		const cows = standing(world, UNIT.cow, 0)
		const before = cows.map((cow) => ({ x: cow.pos.x, z: cow.pos.z }))
		play(world, 30)
		watch.assert()
		expect(cows.filter((cow, i) => distance(cow.pos, before[i]) > 1).length).toBeGreaterThan(3)
		const kraal = world.map.regions.find((region) => region.name === 'kraal')!.shape as { x: number; z: number; radius: number }
		for (const spearman of standing(world, UNIT.spearman, 0)) expect(distance(spearman.pos, kraal)).toBeLessThan(kraal.radius + 12)
		watch.stop()
	}, 60_000)

	it('keep Harrow’s kraal at the Caul in Flood with the spearmen not under the player’s hand; those he ordered are his', async () => {
		world = await mission('b1-07-caulflood')
		ended(world, CINE['b1.flood.intro'])
		play(world, 1)
		const watch = watchComputer(world, ALLY)
		const [mine, ...theirs] = standing(world, UNIT.spearman, ALLY)
		const away = { x: mine.pos.x - 20, z: mine.pos.z }
		world.issue({ type: 'order', player: PLAYER, entities: [mine.id], order: { type: 'move', point: away } })
		play(world, 0.2)
		expect(world.state(commanded)).toContain(mine.id)
		const kraal = world.map.regions.find((region) => region.name === 'kraal')!.shape as { x: number; z: number }
		// Redhand only watches the flood from the east bank: here, one at war with Harrow, at the kraal
		world.sides.setRelation(ALLY, ENEMY, 'enemy')
		world.sides.setRelation(ENEMY, ALLY, 'enemy')
		const rider = world.spawn(UNIT.oathRider, ENEMY, { x: kraal.x + 14, z: kraal.z })
		const hp = rider.health
		play(world, 12)
		watch.assert()
		expect(!rider.alive || rider.health < hp).toBe(true)
		expect(theirs.some((each) => distance(each.pos, kraal) < 30)).toBe(true)
		expect(distance(mine.pos, away)).toBeLessThan(3)
		watch.stop()
	}, 60_000)
})
