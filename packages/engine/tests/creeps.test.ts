import { bounty as bountyEvent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, dist, LocalSession, spawnCamp, campMember, heroOf, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const PLAYER = 1
const ENEMY = 2
const CREEPS = 3

/** The fixture game's creep (200 health, hits for 10, level 1, pays 10 gold and 20 experience), and two more of a camp */
function creepGame(): Rules {
	const fixture = fixtureGame()
	const creep = fixture.units.find((def) => def.id === 'creep')!
	// a big one, of level 5, that slams the ground around it for 80
	const brute: UnitTypeDef = {
		...creep,
		id: 'brute',
		name: 'Brute',
		radius: 0.75,
		stats: { health: 1000, mana: 100, attackDamage: 30, attackSpeed: 1, attackRange: 0.7, armor: 10, moveSpeed: 3 },
		abilities: ['slam'],
		level: 5,
		bounty: [40, 40],
		xp: 100
	}
	// one that shoots, of level 2
	const shooter: UnitTypeDef = {
		...creep,
		id: 'shooter',
		name: 'Shooter',
		stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 6, moveSpeed: 3 },
		attacks: [{ damagePoint: 0.3, acquisitionRange: 5, projectileSpeed: 20, targets: ['ground', 'air'] }],
		level: 2,
		bounty: [15, 15],
		xp: 40
	}
	return {
		...fixture,
		units: [...fixture.units, brute, shooter],
		abilities: [
			...fixture.abilities!,
			{
				id: 'slam',
				name: 'Slam',
				description: 'Hits enemies around for 80',
				target: 'none',
				manaCost: 50,
				cooldown: 10,
				castTime: 0.5,
				effects: [{ type: 'damage', amount: 80, radius: 3 }]
			}
		]
	}
}

const world = () =>
	createWorld({
		terrain: flatTerrain(64),
		rules: creepGame(),
		seed: 3,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 0 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

describe('creeps', () => {
	it('stay at their camp and leave alone what keeps its distance', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['brute', 'creep', 'creep'])
		const passer = w.spawn('soldier', PLAYER, { x: 30, z: 40 })
		standDown(w, [passer])
		// the levels of its creeps added up
		expect(camp.level).toBe(7)
		run(w, 5)
		expect(passer.health).toBe(passer.maxHealth)
		for (const id of camp.members) expect(dist(w.get(id)!.pos, camp)).toBeLessThan(2)
	})

	it('all come when one of them is attacked', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['brute', 'creep', 'shooter'])
		const archer = w.spawn('archer', PLAYER, { x: 30, z: 38.5 })
		run(w, 0.2)
		order(w, [archer], { type: 'attack', target: camp.members[1] })
		run(w, 30, () => !archer.alive)
		expect(archer.alive).toBe(false)
		// the brute was out of reach of everything, and it came anyway
		expect(w.get(camp.members[0])!.health).toBe(1000)
	})

	it('give up the chase, go home and heal', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep', 'creep'])
		const runner = w.spawn('soldier', PLAYER, { x: 30, z: 33 })
		const [a, b] = camp.members.map((id) => w.get(id)!)
		run(w, 2.5)
		expect(a.health + b.health).toBeLessThan(200 * 2)
		order(w, [runner], { type: 'move', point: { x: 30, z: 60 } })
		let furthest = 0
		run(w, 20, () => {
			furthest = Math.max(furthest, dist(a.pos, camp), dist(b.pos, camp))
			return false
		})
		expect(runner.alive).toBe(true)
		// they turn around at the end of the leash, give or take a step
		expect(furthest).toBeLessThan(camp.leash + 2.5)
		expect(dist(a.pos, a.get(campMember)!.home)).toBeLessThan(1.6)
		expect(dist(b.pos, b.get(campMember)!.home)).toBeLessThan(1.6)
		expect(a.health).toBe(200)
		expect(b.health).toBe(200)
	})

	it('pay gold and experience to whoever kills them', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep'])
		const hero = w.spawn('hero', PLAYER, { x: 30, z: 31.5 })
		const session = new LocalSession(w, PLAYER)
		const events = []
		for (let i = 0; i < 40 && w.get(camp.members[0]); i++) events.push(...session.update(1).flatMap((snapshot) => snapshot.events))
		expect(w.get(camp.members[0])).toBeUndefined()
		// the creep's bounty and experience
		expect(w.player(PLAYER).resources.gold).toBe(10)
		expect(heroOf(hero)!.xp).toBe(20)
		expect(events).toContainEqual(expect.objectContaining({ type: 'bounty', amount: 10 }))
	})

	it('use what they can do', async () => {
		const w = await world()
		spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['brute'])
		const raiders = [0, 1, 2].map((i) => w.spawn('soldier', PLAYER, { x: 29 + i, z: 31.5 }))
		run(w, 6)
		// each was slammed, though only one was hit by its attacks
		expect(raiders.every((raider) => raider.health <= 200 - 60)).toBe(true)
	})

	it('are the enemy of everyone', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep'])
		expect(w.areEnemies(PLAYER, CREEPS)).toBe(true)
		expect(w.areEnemies(ENEMY, CREEPS)).toBe(true)
		const theirs = w.spawn('soldier', ENEMY, { x: 30, z: 31.5 })
		run(w, 3)
		expect(w.get(camp.members[0])!.health).toBeLessThan(200)
		expect(theirs.health).toBeLessThan(200)
	})

	it('are on the map for everyone, and a camp counts as cleared once it has been seen empty', async () => {
		const w = await world()
		const camp = spawnCamp(w, CREEPS, { x: 40, z: 40 }, ['creep', 'shooter'])
		const scout = w.spawn('soldier', PLAYER, { x: 8, z: 8 })
		standDown(w, [scout])
		const session = new LocalSession(w, PLAYER)
		run(w, 0.5)
		expect(session.camps()).toEqual([{ id: camp.id, x: 40, z: 40, level: 3, cleared: false }])
		expect(session.snapshot().entities.some((entity) => entity.type === 'creep')).toBe(false)

		for (const id of camp.members) w.kill(w.get(id)!)
		run(w, 0.5)
		expect(session.camps()[0].cleared).toBe(false)
		order(w, [scout], { type: 'move', point: { x: 38, z: 38 } })
		run(w, 15)
		expect(session.camps()[0].cleared).toBe(true)
	})

	it('are hunted by the computer player, with its hero, when it has nothing better to do', async () => {
		const w = await world()
		w.spawn('hall', ENEMY, { x: 50, z: 50 })
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep', 'creep'])
		const tough = spawnCamp(w, CREEPS, { x: 52, z: 28 }, ['brute', 'brute', 'brute'])
		const hero = w.spawn('hero', ENEMY, { x: 46, z: 46 })
		for (let i = 0; i < 4; i++) w.spawn('soldier', ENEMY, { x: 44 + i * 1.3, z: 44 })
		let bounty = 0
		w.events.on(bountyEvent, (event) => void (event.player === ENEMY && (bounty += event.amount)))
		w.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(w, 120, () => !camp.members.some((id) => w.get(id)))
		expect(camp.members.some((id) => w.get(id))).toBe(false)
		// two creeps' experience and bounty
		expect(heroOf(hero)!.xp).toBe(40)
		expect(bounty).toBe(20)
		// it knows better than to pick a fight it would lose
		expect(tough.members.every((id) => w.get(id)!.health === 1000)).toBe(true)
	})
})
