/**
 * Creeps with an aggro list (E2E-PLAN GF5): a camp answers a hit on one of its creeps at once, all of it; keeps a list
 * of who hurt it (`Camp.aggro`) and takes the next of it when a chase brings no blow for `chaseTime`; holds the field
 * `resetAfter` past the last blow, its leash from the camp's centre; a creep on its way home turns when hit past the
 * grace; what a creep leaves alone for now is not taken back by who hit it last; and the list goes into a save
 */
import { describe, expect, it } from 'vitest'
import {
	campMember,
	campsOf,
	createWorld,
	decodeSave,
	dist,
	encodeSave,
	fighting,
	loadWorld,
	moving,
	saveWorld,
	shun,
	SHUN_TIME,
	spawnCamp,
	type Entity,
	type Rules,
	type UnitTypeDef
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run, worldHash } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const PLAYER = 1
const CREEPS = 3

/** The fixture game (its creep: 200 health, hits for 10, speed 3, acquisition 5), with an archer 1.3 times as fast */
function campGame(): Rules {
	const fixture = fixtureGame()
	const archer = fixture.units.find((def) => def.id === 'archer')!
	const kiter: UnitTypeDef = { ...archer, id: 'kiter', name: 'Kiter', stats: { ...archer.stats, moveSpeed: 3 * 1.3 } }
	return { ...fixture, units: [...fixture.units, kiter] }
}

const world = () =>
	createWorld({
		terrain: flatTerrain(64),
		rules: campGame(),
		seed: 3,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 0 } },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

const CENTRE = { x: 30, z: 30 }
const targetOf = (creep: Entity) => creep.get(fighting)!.autoTarget

describe('a camp with an aggro list', () => {
	it('lets a kiting archer go after chaseTime without a blow and turns on the footman behind it', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, CENTRE, ['creep', 'creep'])
		const creeps = camp.members.map((id) => w.get(id)!)
		// in the camp's sight (8), out of its creeps' acquisition (5)
		const kiter = w.spawn('kiter', PLAYER, { x: 30, z: 38 })
		const footman = w.spawn('soldier', PLAYER, { x: 30, z: 23 })
		standDown(w, [kiter, footman])
		run(w, 0.2)
		const start = w.time
		// the archer hurt the camp most, the footman a little: the camp goes for the archer
		w.damage(creeps[0], 15, kiter)
		w.damage(creeps[1], 5, footman)
		expect(camp.aggro.map((entry) => [entry.id, entry.threat])).toEqual([
			[kiter.id, 15],
			[footman.id, 5]
		])
		expect(creeps.map(targetOf)).toEqual([kiter.id, kiter.id])
		// it runs round the camp, eight cells out, never caught and never shooting
		const dropped: number[] = []
		const then: number[] = []
		run(w, 9, () => {
			if (w.tick % 5 === 0) {
				const angle = Math.atan2(kiter.pos.x - CENTRE.x, kiter.pos.z - CENTRE.z) + 0.6
				order(w, [kiter], { type: 'move', point: { x: CENTRE.x + Math.sin(angle) * 8, z: CENTRE.z + Math.cos(angle) * 8 } })
			}
			creeps.forEach((creep, i) => {
				if (dropped[i] === undefined && targetOf(creep) !== kiter.id) {
					dropped[i] = w.time - start
					then[i] = targetOf(creep)
				}
			})
			return false
		})
		expect(kiter.health).toBe(kiter.maxHealth)
		// dropped once chaseTime (5 s) went by without a blow: not at a stall's second, not never
		for (const time of dropped) {
			expect(time).toBeGreaterThan(w.settings.camps.chaseTime)
			expect(time).toBeLessThan(w.settings.camps.chaseTime + 0.5)
		}
		// the next of the list taken at once
		expect(then).toEqual([footman.id, footman.id])
		expect(footman.health).toBeLessThan(footman.maxHealth)
		console.log(`GF5 kite: dropped at ${dropped.map((t) => t.toFixed(2)).join(', ')} s; footman at ${footman.health}/${footman.maxHealth}`)
	})

	it('comes all at once, every awake creep moving within two ticks of a hit on one', async () => {
		const helped = async (helpAtOnce: boolean) => {
			const w = await world()
			const camp = spawnCamp(w, CREEPS, CENTRE, ['creep', 'creep', 'creep', 'creep'])
			camp.helpAtOnce = helpAtOnce
			const creeps = camp.members.map((id) => w.get(id)!)
			// the nearest creep stands at the camp's north, six cells from the archer's edge: out of every creep's acquisition (5)
			const near = creeps.reduce((best, creep) => (creep.pos.z > best.pos.z ? creep : best))
			const archer = w.spawn('archer', PLAYER, { x: 30, z: near.pos.z + 6.9 })
			run(w, 0.2)
			order(w, [archer], { type: 'attack', target: near.id })
			run(w, 5, () => near.health < near.maxHealth)
			expect(near.health).toBeLessThan(near.maxHealth)
			// the tick the arrow landed: nobody had come yet
			const before = creeps.filter((creep) => creep.get(moving)!.status === 'moving').length
			let ticks = 0
			while (ticks < 8 && !creeps.every((creep) => creep.get(moving)!.status === 'moving')) {
				w.step()
				ticks++
			}
			expect(creeps.map(targetOf)).toEqual(creeps.map(() => archer.id))
			return { before, ticks }
		}
		const atOnce = await helped(true)
		expect(atOnce.before).toBe(0)
		expect(atOnce.ticks).toBeLessThanOrEqual(2)
		// as it was: each at its own look round, every fourth tick
		const polled = await helped(false)
		expect(polled.ticks).toBeGreaterThan(atOnce.ticks)
		console.log(`GF5 help: every creep moving ${atOnce.ticks} tick(s) after the hit, ${polled.ticks} without helpAtOnce`)
	})

	it('holds the field while a creep trades blows at the leash, and goes home resetAfter after the last', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, CENTRE, ['creep', 'creep'])
		const creeps = camp.members.map((id) => w.get(id)!)
		expect(camp.leash).toBe(14)
		// a tough one at the leash's edge, from the camp's centre
		const tough = w.spawn('hero', PLAYER, { x: 30, z: 30 + 13 })
		standDown(w, [tough])
		run(w, 0.2)
		w.damage(creeps[0], 1, tough)
		// when it was last hit: it takes the blows, and is kept alive through them
		let lastBlow = 0
		let hurt = tough.hurtAt
		const blows = () => {
			if (tough.hurtAt !== hurt) lastBlow = hurt = tough.hurtAt
			tough.health = tough.maxHealth
		}
		let home = false
		run(w, 15, () => {
			blows()
			home ||= creeps.some((creep) => creep.get(campMember)!.returning)
			return false
		})
		// fifteen seconds of blows at the leash: nobody turned for home
		expect(home).toBe(false)
		expect(w.time - lastBlow).toBeLessThan(2)
		expect(Math.max(...creeps.map((creep) => dist(creep.pos, CENTRE)))).toBeGreaterThan(11)
		// it walks off past the leash: the last blow, then resetAfter (6 s) of waiting, then home
		order(w, [tough], { type: 'move', point: { x: 30, z: 62 } })
		let turned = 0
		run(w, 15, () => {
			blows()
			if (!turned && creeps.some((creep) => creep.get(campMember)!.returning)) turned = w.time
			return !!turned
		})
		expect(turned - lastBlow).toBeGreaterThanOrEqual(w.settings.camps.resetAfter)
		expect(turned - lastBlow).toBeLessThan(w.settings.camps.resetAfter + 0.3)
		expect(camp.aggro).toEqual([])
		run(w, 1)
		expect(creeps.every((creep) => creep.get(campMember)!.returning)).toBe(true)
		console.log(`GF5 reset: home ${(turned - lastBlow).toFixed(2)} s after the last blow`)
	})

	it('does not take back from who hit it last what it leaves alone for now', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, CENTRE, ['creep'])
		const creep = w.get(camp.members[0])!
		// out of the creep's sight of fights (5), inside the leash
		const archer = w.spawn('archer', PLAYER, { x: 30, z: 36.5 })
		standDown(w, [archer])
		run(w, 0.2)
		const start = w.time
		shun(w, creep, archer)
		w.damage(creep, 10, archer)
		expect(creep.get(fighting)!.lastAttacker).toBe(archer.id)
		let taken = 0
		run(w, SHUN_TIME + 1, () => {
			if (!taken && targetOf(creep) === archer.id) taken = w.time - start
			return false
		})
		// left alone the whole of the shun, taken once it is over
		expect(taken).toBeGreaterThanOrEqual(SHUN_TIME)
		expect(taken).toBeLessThan(SHUN_TIME + 0.2)
		console.log(`GF5 shun: taken back at ${taken.toFixed(2)} s (shun ${SHUN_TIME} s)`)
	})

	it('turns and fights when hit on its way home past the grace, not before', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, CENTRE, ['creep'])
		const creep = w.get(camp.members[0])!
		const member = creep.get(campMember)!
		const archer = w.spawn('archer', PLAYER, { x: 30, z: 20 })
		standDown(w, [archer])
		// led away, the camp at peace: it walks home
		order(w, [creep], { type: 'move', point: { x: 30, z: 41 } })
		run(w, 6, () => member.returning)
		expect(member.returning).toBe(true)
		// a hit within the grace: it goes on home
		run(w, 0.5)
		w.damage(creep, 10, archer)
		run(w, 0.3)
		expect(member.returning).toBe(true)
		expect(targetOf(creep)).toBe(0)
		// past it: it turns on whoever hit it
		run(w, 1.2)
		w.damage(creep, 10, archer)
		expect(member.returning).toBe(false)
		run(w, 0.5)
		expect(targetOf(creep)).toBe(archer.id)
		const before = dist(creep.pos, archer.pos)
		run(w, 1)
		expect(dist(creep.pos, archer.pos)).toBeLessThan(before - 2)
	})

	it('keeps its list in a save, the world from it the same as the one saved', async () => {
		const fight = async () => {
			const w = await world()
			const camp = spawnCamp(w, CREEPS, CENTRE, ['creep', 'creep', 'creep'])
			const archers = [0, 1].map((i) => w.spawn('archer', PLAYER, { x: 28 + i * 4, z: 39 }))
			order(w, archers, { type: 'attack', target: camp.members[0] })
			return { w, camp }
		}
		const { w, camp } = await fight()
		run(w, 3)
		expect(camp.aggro.length).toBe(2)
		const game = campGame()
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(w))), { rules: game })
		expect(worldHash(loaded)).toBe(worldHash(w))
		expect(campsOf(loaded)[0].aggro).toEqual(camp.aggro)
		for (let i = 0; i < 90; i++) (w.step(), loaded.step())
		expect(worldHash(loaded)).toBe(worldHash(w))
		const report = await checkDeterminism(async () => (await fight()).w, { ticks: 300, from: 90, rules: game })
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})
