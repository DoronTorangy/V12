import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	baseStats,
	changedStats,
	createRegistry,
	createWorld,
	type Rules,
	type UnitTypeDef,
	LocalSession,
	statsOf,
	spawnCamp,
	campMember,
	exposure
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

/** What a unit type of the fixture game starts with */
const base = (type: string) =>
	baseStats(
		fixtureGame().units.find((unit) => unit.id === type)!,
		createRegistry(fixtureGame())
	)

const PLAYER = 1
const CREEPS = 3

/** The fixture game with days and nights: eight minutes from one morning to the next, starting at eight */
/** A creep that kills a soldier and lives: the fixture's own are its match */
const brute: UnitTypeDef = {
	id: 'brute',
	name: 'Brute',
	kind: 'unit',
	radius: 0.75,
	stats: { health: 1000, attackDamage: 40, attackSpeed: 1, attackRange: 0.7, moveSpeed: 3 },
	sight: 9,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 5 }],
	level: 5
}
const daily = { ...fixtureGame(), units: [...fixtureGame().units, brute], day: { length: 480, start: 8, dawn: 6, dusk: 18 } }

const world = (game: Rules = daily) =>
	createWorld({
		terrain: flatTerrain(64),
		rules: game,
		seed: 3,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 0 } },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

describe('day and night', () => {
	it('says night as the clock is, within one moment too: an hour set, a clock stopped and let go, the time on (P16 keeps it)', async () => {
		const w = await world()
		w.clock.setHour(12)
		expect(w.night).toBe(false)
		// the same moment of the world, the hour changed under it: worked out again
		w.clock.setHour(22)
		expect(w.night).toBe(true)
		w.clock.stop()
		expect(w.night).toBe(true)
		w.clock.setHour(10)
		expect(w.night).toBe(false)
		w.clock.stop(false)
		expect(w.night).toBe(false)
		// the time going on: night again at its hour
		w.clock.setHour(17.9)
		while (!w.night) w.step()
		expect(w.hour).toBeGreaterThanOrEqual(17.9)
	})

	it('follow each other as the game goes on', async () => {
		const w = await world()
		expect(w.hour).toBe(8)
		expect(w.night).toBe(false)
		w.clock.setHour(18)
		expect(w.hour).toBeCloseTo(18)
		expect(w.night).toBe(true)
		// a whole day later it is the same time again
		w.tick += w.registry.day!.length * w.tickRate
		expect(w.hour).toBeCloseTo(18)
		expect(w.night).toBe(true)
		w.tick += (w.registry.day!.length / 2) * w.tickRate
		expect(w.hour).toBeCloseTo(6)
		expect(w.night).toBe(false)
	})

	it('never come in a game without them', async () => {
		const w = await world(fixtureGame())
		w.tick = 1e6
		expect(w.night).toBe(false)
		expect(new LocalSession(w, PLAYER).snapshot().hour).toBeUndefined()
	})

	it('are sent to the player', async () => {
		const w = await world()
		const session = new LocalSession(w, PLAYER)
		expect(session.snapshot().hour).toBe(8)
		w.clock.setHour(21)
		expect(session.snapshot().hour).toBeCloseTo(21)
	})
})

describe('at night', () => {
	it('units see less far', async () => {
		const w = await world()
		const soldier = w.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const day = base('soldier').sight
		run(w, 0.2)
		expect(w.fog.isVisible(1, 20 + day - 1, 20)).toBe(true)

		w.clock.setHour(23)
		run(w, 0.2)
		const night = statsOf(w, soldier).sight
		expect(night).toBeLessThan(day)
		expect(w.fog.isVisible(1, 20 + night + 1, 20)).toBe(false)
		expect(w.fog.isVisible(1, 20 + night - 1, 20)).toBe(true)

		w.clock.setHour(7)
		run(w, 0.2)
		expect(w.fog.isVisible(1, 20 + day - 1, 20)).toBe(true)
	})

	it('a unit type can say how far it sees, and what changes sight works in the dark too', async () => {
		const w = await world()
		const owl = w.registry.units
			.define({ id: 'owl', name: 'Owl', kind: 'unit', radius: 0.5, sight: 10, sightNight: 9, stats: { health: 100 } })
			.get('owl')
		const unit = w.spawn(owl.id, PLAYER, { x: 20, z: 20 })
		w.clock.setHour(2)
		expect(statsOf(w, unit).sight).toBe(9)
		w.registry.buffs.define({ id: 'lantern', name: 'Lantern', stats: { sight: 2 } })
		applyBuff(w, unit, 'lantern')
		expect(statsOf(w, unit).sight).toBe(11)
	})

	it('what the player is told about a unit counts from what it sees by day', async () => {
		const w = await world()
		const soldier = w.spawn('soldier', PLAYER, { x: 20, z: 20 })
		expect(changedStats(w, soldier)).toBeUndefined()
		w.clock.setHour(20)
		expect(changedStats(w, soldier)).toEqual({ sight: baseStats(soldier.def, w.registry, true).sight })
	})
})

describe('creeps at night', () => {
	it('fall asleep and let whoever walks by pass', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep', 'creep'])
		w.clock.setHour(19)
		run(w, 0.5)
		const creeps = camp.members.map((id) => w.get(id)!)
		expect(creeps.every((creep) => creep.asleep)).toBe(true)
		expect(new LocalSession(w, CREEPS).snapshot().entities.find((e) => e.id === creeps[0].id)?.asleep).toBe(true)

		// right past them, well inside where they would go for it by day
		const passer = w.spawn('soldier', PLAYER, { x: 24, z: 28 })
		order(w, [passer], { type: 'move', point: { x: 50, z: 28 } })
		run(w, 5)
		expect(passer.health).toBe(passer.maxHealth)
		expect(creeps.every((creep) => creep.asleep)).toBe(true)
	})

	it('wake up, all of them, when one is attacked', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep', 'creep', 'creep'])
		w.clock.setHour(22)
		run(w, 0.5)
		const soldier = w.spawn('soldier', PLAYER, { x: 30, z: 33 })
		order(w, [soldier], { type: 'attack', target: camp.members[1] })
		run(w, 3)
		const creeps = camp.members.map((id) => w.get(id)!)
		expect(creeps.every((creep) => !creep.asleep)).toBe(true)
		expect(soldier.health).toBeLessThan(soldier.maxHealth)
	})

	it('wake up in the morning and guard the camp again', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep'])
		w.clock.setHour(3)
		run(w, 0.5)
		const creep = w.get(camp.members[0])!
		expect(creep.asleep).toBe(true)
		w.clock.setHour(6.5)
		const soldier = w.spawn('soldier', PLAYER, { x: 30, z: 32 })
		w.issue({ type: 'stop', player: PLAYER, entities: [soldier.id] })
		run(w, 3)
		expect(creep.asleep).toBe(false)
		expect(soldier.health).toBeLessThan(soldier.maxHealth)
	})

	it('go back to sleep once the fight is over', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['brute'])
		w.clock.setHour(1)
		run(w, 0.5)
		const brute = w.get(camp.members[0])!
		const soldier = w.spawn('soldier', PLAYER, { x: 30, z: 31.5 })
		order(w, [soldier], { type: 'attack', target: brute.id })
		run(w, 30, () => !soldier.alive)
		expect(soldier.alive).toBe(false)
		// the camp holds the field resetAfter past the last blow, then sleeps
		run(w, w.settings.camps.resetAfter + 1)
		expect(brute.asleep).toBe(true)
	})

	it('do not let themselves be shot from the dark', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep', 'creep'])
		w.clock.setHour(22)
		run(w, 0.5)
		// out of sight of the creeps at night, but not out of its own range
		const archer = w.spawn('archer', PLAYER, { x: 30, z: 38 })
		// its side sees the camp (what a unit attacks it must see): the creeps do not see it
		w.fog.setRevealed(PLAYER, true)
		w.step()
		order(w, [archer], { type: 'attack', target: camp.members[0] })
		run(w, 30, () => !archer.alive)
		expect(archer.alive).toBe(false)
	})

	it('go and look where an attack came from when they cannot see who did it', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep'])
		w.clock.setHour(22)
		run(w, 0.5)
		const creep = w.get(camp.members[0])!
		const archer = w.spawn('archer', PLAYER, { x: 30, z: 38 })
		w.issue({ type: 'stop', player: PLAYER, entities: [archer.id] })
		w.step()
		w.damage(creep, 10, archer)
		// as if the attacker had not given itself away
		archer.remove(exposure)
		run(w, 1)
		expect(creep.asleep).toBe(false)
		expect(creep.get(campMember)!.searching).toEqual({ x: archer.pos.x, z: archer.pos.z })
		expect(creep.pos.z).toBeGreaterThan(31)
	})
})
