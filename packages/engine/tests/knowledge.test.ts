/**
 * What a computer player remembers, with when (AI plan A3): a base scouted and out of sight still known, then known
 * gone once looked at again; an expansion; the army seen moving, the newest sighting first and an old one dropped once
 * its place is looked at empty; workers, heroes, the tech a type implies; its own losses, income, pings and damage
 * heard; the knowledge kept through a save and a load; the melee player's memory from before brought into it; a brain
 * that keeps none; the limits; and two computers playing the same game twice
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, type Entity, type Rules, loadWorld, ping, type PlayerInit, saveWorld, type World } from '@v12-engine/engine'
import { type Brain, defineBrain, Knowledge, meleeBrain } from '@v12-engine/engine/ai'
import { checkDeterminism, fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A brain that only remembers: no modules, so what is tested is the knowledge alone */
const knowing = defineBrain({ id: 'test.knowing', modules: [] })

/** The fixture, its computer players the engine's melee brain */
const game: Rules = { ...fixtureGame(), brains: [meleeBrain] }

/** Each side's hall in its corner, far out of the other's sight */
async function corners(size = 128, played = game): Promise<World> {
	// what was looked at, from the dark (the fixture's map starts unexplored)
	const world = await testWorld(played, { size })
	world.spawn('hall', PLAYER, { x: 12, z: 12 })
	world.spawn('hall', ENEMY, { x: size - 20, z: size - 20 })
	return world
}

/** Seats the remembering brain for a player, and gives back the brain */
function seat(world: World, player = PLAYER, brain = knowing): Brain {
	return (world.computers.seat(player, { brain }) as ComputerSystem<Brain>).computer
}

/** Moves units of a player to a point, as the player would order them */
function move(world: World, player: number, units: Entity[], point: { x: number; z: number }) {
	world.issue({ type: 'order', player, entities: units.map((unit) => unit.id), order: { type: 'move', point } })
}

describe('knowledge of the enemy', () => {
	it('keeps a base scouted once out of sight, and knows it gone once its spot is seen empty', async () => {
		const world = await corners()
		const brain = seat(world)
		const supply = world.spawn('supply', ENEMY, { x: 100, z: 100 })
		// a supply far off, never seen: the enemy is still in the game once the base falls
		world.spawn('supply', ENEMY, { x: 20, z: 110 })
		const hall = [...world.entities.values()].find((entity) => entity.owner === ENEMY && entity.def.id === 'hall')!
		run(world, 2)
		expect(brain.knowledge.enemy.bases()).toEqual([])

		// a scout sees the base, and dies
		const scout = world.spawn('soldier', PLAYER, { x: 106, z: 101 })
		run(world, 2)
		const seen = brain.knowledge.enemy.bases(ENEMY)
		expect(seen).toHaveLength(1)
		expect(seen[0]).toMatchObject({ owner: ENEMY, hall: true, gone: false, expansion: false })
		expect(seen[0].structures.map((each) => each.type).sort()).toEqual(['hall', 'supply'])
		world.kill(scout)
		run(world, 3)
		const later = brain.knowledge.enemy.bases(ENEMY)[0]
		expect(later.gone).toBe(false)
		expect(later.last).toBeLessThan(brain.knowledge.tick)
		expect(brain.knowledge.inspect()).toMatchObject({ bases: [{ owner: ENEMY, structures: 2 }] })

		// the hall falls out of sight: still known, for no one saw it
		world.kill(hall)
		run(world, 2)
		expect(brain.knowledge.enemy.structures().map((each) => each.type)).toContain('hall')

		// looked at again: the hall is known gone, the base stands by its supply; the supply falls in sight, the base is gone
		world.spawn('soldier', PLAYER, { x: 106, z: 101 })
		run(world, 2)
		expect(brain.knowledge.enemy.structures().map((each) => each.type)).toEqual(['supply'])
		expect(brain.knowledge.enemy.structures({ gone: true }).find((each) => each.type === 'hall')?.gone).toBeDefined()
		expect(brain.knowledge.enemy.bases(ENEMY).some((base) => !base.gone)).toBe(true)
		world.kill(supply)
		run(world, 2)
		expect(brain.knowledge.enemy.bases(ENEMY).every((base) => base.gone)).toBe(true)
		expect(brain.knowledge.enemy.structures()).toEqual([])
	})

	it('tells an expansion from the first base', async () => {
		const world = await corners()
		const brain = seat(world)
		world.spawn('soldier', PLAYER, { x: 106, z: 101 })
		run(world, 2)
		// a second hall, seen later, far from the first
		world.spawn('hall', ENEMY, { x: 100, z: 30 })
		world.spawn('soldier', PLAYER, { x: 100, z: 37 })
		run(world, 2)
		const bases = brain.knowledge.enemy.bases(ENEMY)
		expect(bases).toHaveLength(2)
		expect(brain.knowledge.enemy.expansionsSeen().map((base) => Math.round(base.at.z))).toEqual([30])
	})

	it('remembers where the army was: the newest sighting first, an old one dropped once its place is seen empty', async () => {
		const world = await corners()
		const brain = seat(world)
		const army = [0, 1, 2, 3].map((i) => world.spawn('soldier', ENEMY, { x: 60 + i, z: 64 }))
		const watcher = world.spawn('soldier', PLAYER, { x: 56, z: 58 })
		run(world, 2)
		const first = brain.knowledge.enemy.armySeen()
		expect(first).toHaveLength(1)
		expect(first[0]).toMatchObject({ owner: ENEMY, count: 4, types: { soldier: 4 } })
		// where they stood, give or take what they moved at the watcher
		expect(Math.hypot(first[0].at.x - 61.5, first[0].at.z - 64)).toBeLessThan(6)

		// out of sight: the sighting is kept where it was
		// (the fallen keep their sight a moment)
		world.kill(watcher)
		run(world, 4)
		expect(brain.knowledge.enemy.armySeen()).toHaveLength(1)
		expect(brain.knowledge.enemy.armySeen(1)).toHaveLength(0)

		// the army goes north, where another sees it: the newest sighting is first
		move(world, ENEMY, army, { x: 62, z: 104 })
		run(world, 20)
		world.spawn('soldier', PLAYER, { x: 56, z: 104 })
		run(world, 2)
		const moved = brain.knowledge.enemy.armySeen()
		expect(moved[0].at.z).toBeGreaterThan(95)
		expect(moved[0].tick).toBe(brain.knowledge.tick)

		// and where it was is looked at again, empty: that sighting is dropped, not chased
		world.spawn('soldier', PLAYER, { x: 58, z: 62 })
		run(world, 2)
		expect(brain.knowledge.enemy.armySeen().map((each) => Math.round(each.at.z / 10))).toEqual([10])
	})

	it('remembers workers and heroes as last seen, the types and the tech they imply', async () => {
		const world = await corners()
		const brain = seat(world)
		const worker = world.spawn('worker', ENEMY, { x: 60, z: 64 })
		world.spawn('hero', ENEMY, { x: 62, z: 66 })
		world.spawn('archer', ENEMY, { x: 64, z: 64 })
		const watcher = world.spawn('soldier', PLAYER, { x: 56, z: 60 })
		run(world, 2)
		expect(brain.knowledge.enemy.workersSeen().map((each) => each.id)).toEqual([worker.id])
		expect(brain.knowledge.enemy.heroesSeen()).toMatchObject([{ type: 'hero', owner: ENEMY }])
		expect(brain.knowledge.enemy.mostSeen('archer')).toBe(1)
		// an archer and a hero are seen: what trains archers and what that requires are known too, though never seen
		const tech = brain.knowledge.enemy.techSeen()
		const trainer = world.registry.units.all().find((def) => def.trains?.includes('archer'))!
		expect(tech).toContain(trainer.id)
		for (const need of trainer.requires ?? []) expect(tech).toContain(need)

		// out of sight they are remembered; seen dying, a worker is forgotten and a hero marked
		world.kill(watcher)
		run(world, 2)
		expect(brain.knowledge.enemy.workersSeen()).toHaveLength(1)
		world.spawn('soldier', PLAYER, { x: 56, z: 60 })
		run(world, 1.5)
		world.kill(worker)
		const hero = [...world.entities.values()].find((entity) => entity.def.id === 'hero')!
		world.kill(hero)
		run(world, 2)
		expect(brain.knowledge.enemy.workersSeen()).toEqual([])
		expect(brain.knowledge.enemy.heroesSeen()[0].died).toBeDefined()
		expect(
			brain.knowledge.events
				.deaths()
				.filter((each) => each.owner === ENEMY)
				.map((each) => each.type)
				.sort()
		).toEqual(['hero', 'worker'])
	})
})

describe('knowledge of the map and of itself', () => {
	it('knows when each place was last looked at', async () => {
		const world = await corners()
		const brain = seat(world)
		run(world, 2)
		expect(brain.knowledge.map.lastLooked({ x: 12, z: 12 })).toBe(brain.knowledge.tick)
		expect(brain.knowledge.map.inSight({ x: 12, z: 12 })).toBe(true)
		expect(brain.knowledge.map.lastLooked({ x: 64, z: 64 })).toBeUndefined()
		expect(brain.knowledge.map.sinceLooked({ x: 64, z: 64 })).toBe(Infinity)
		expect(brain.knowledge.map.explored({ x: 64, z: 64 })).toBe(false)
		const scout = world.spawn('soldier', PLAYER, { x: 64, z: 64 })
		run(world, 2)
		const looked = brain.knowledge.map.lastLooked({ x: 64, z: 64 })!
		world.kill(scout)
		run(world, 5)
		expect(brain.knowledge.map.lastLooked({ x: 64, z: 64 })).toBe(looked)
		expect(brain.knowledge.map.sinceLooked({ x: 64, z: 64 })).toBeGreaterThan(3)
		expect(brain.knowledge.map.inSight({ x: 64, z: 64 })).toBe(false)
		expect(brain.knowledge.map.explored({ x: 64, z: 64 })).toBe(true)
		// off the map: never
		expect(brain.knowledge.map.lastLooked({ x: -10, z: 500 })).toBeUndefined()
	})

	it('remembers what of its own it lost, where and to what', async () => {
		const world = await corners()
		const brain = seat(world)
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 12 })
		const killer = world.spawn('soldier', ENEMY, { x: 22, z: 12 })
		run(world, 2)
		world.kill(worker, killer, true)
		run(world, 2)
		expect(brain.knowledge.own.lost()).toMatchObject([{ id: worker.id, type: 'worker', by: 'soldier' }])
		expect(brain.knowledge.own.lostNear({ x: 20, z: 12 }, 6)).toHaveLength(1)
		expect(brain.knowledge.own.lostNear({ x: 80, z: 80 }, 6)).toHaveLength(0)
		brain.knowledge.own.attackSent({ x: 80, z: 80 }, 6)
		expect(brain.knowledge.own.attacks()).toMatchObject([{ at: { x: 80, z: 80 }, count: 6 }])
		// forgotten when asked to
		run(world, 5)
		brain.knowledge.forget(3)
		expect(brain.knowledge.own.lost()).toEqual([])
		expect(brain.knowledge.own.attacks()).toEqual([])
	})

	it('works out its income from what it gathers, and the view has it', async () => {
		const world = await testWorld(game, { size: 96 })
		world.spawn('hall', PLAYER, { x: 14, z: 14 })
		world.spawn('mine', NEUTRAL, { x: 26, z: 14 })
		for (let i = 0; i < 5; i++) world.spawn('worker', PLAYER, { x: 16 + i * 1.3, z: 19 })
		world.spawn('hall', ENEMY, { x: 80, z: 80 })
		// the melee player: it sends its workers to the mine
		const brain = (world.computers.seat(PLAYER, { settings: { army: { firstAttack: 10000 } }, brain: meleeBrain }) as ComputerSystem<Brain>).computer
		run(world, 60)
		expect(brain.knowledge.own.gathered.gold).toBeGreaterThan(0)
		expect(brain.knowledge.own.income('gold')).toBeGreaterThan(50)
		expect(brain.view.me.income?.gold).toBe(brain.knowledge.own.income('gold'))
		expect(brain.knowledge.own.history.length).toBeGreaterThan(5)
	})

	it('hears its allies’ pings and the damage done to its own and its allies', async () => {
		const ALLY = 3
		const players: PlayerInit[] = [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] }
		]
		const world = await testWorld(game, { terrain: flatTerrain(96), players })
		world.spawn('hall', PLAYER, { x: 12, z: 12 })
		world.spawn('hall', ALLY, { x: 12, z: 80 })
		world.spawn('hall', ENEMY, { x: 80, z: 80 })
		const brain = seat(world)
		const friend = world.spawn('soldier', ALLY, { x: 20, z: 80 })
		run(world, 2)
		ping(world, ALLY, { x: 40, z: 40 }, 'danger')
		world.damage(friend, 30)
		world.damage(friend, 20)
		run(world, 2)
		expect(brain.knowledge.events.pings()).toMatchObject([{ player: ALLY, at: { x: 40, z: 40 }, kind: 'danger' }])
		// added up to one line a think, armour taken off
		const damage = brain.knowledge.events.damage()
		expect(damage).toMatchObject([{ id: friend.id, owner: ALLY, type: 'soldier' }])
		expect(damage[0].amount).toBeCloseTo(friend.maxHealth - friend.health)
	})
})

describe('knowledge kept', () => {
	it('through a save and a load, as it was', async () => {
		const brainDef = defineBrain({ id: 'test.knowingListed', modules: [] })
		const listed: Rules = { ...fixtureGame(), brains: [brainDef] }
		const world = await corners(128, listed)
		const brain = seat(world, PLAYER, brainDef)
		for (let i = 0; i < 3; i++) world.spawn('soldier', ENEMY, { x: 60 + i, z: 64 })
		const watcher = world.spawn('soldier', PLAYER, { x: 106, z: 101 })
		run(world, 2)
		world.kill(watcher)
		run(world, 2)
		const before = brain.knowledge.save()
		expect(before.structures.length).toBeGreaterThan(0)
		// a copy, in the data's shape and key order: what is changed of it is not the brain's
		expect(before).toEqual(brain.knowledge.data)
		expect(Object.keys(before)).toEqual(Object.keys(brain.knowledge.data))
		expect(before.looked.ticks).not.toBe(brain.knowledge.data.looked.ticks)
		before.looked.ticks[0] = -2
		expect(brain.knowledge.data.looked.ticks[0]).not.toBe(-2)
		before.looked.ticks[0] = brain.knowledge.data.looked.ticks[0]

		const save = saveWorld(world)
		const loaded = await loadWorld(save, { rules: listed })
		const again = (loaded.computers.get(PLAYER) as ComputerSystem<Brain>).computer
		expect(again.knowledge.save()).toEqual(before)
		expect(again.knowledge.enemy.bases(ENEMY)).toHaveLength(1)
		run(loaded, 2)
		expect(again.knowledge.enemy.bases(ENEMY)).toHaveLength(1)
	})

	it('not at all, for a brain that keeps none', async () => {
		const world = await corners()
		const brain = seat(world, PLAYER, defineBrain({ id: 'test.forgetful', modules: [], knowledge: false }))
		world.spawn('soldier', PLAYER, { x: 106, z: 101 })
		run(world, 2)
		expect(brain.knowledge.enemy.bases()).toEqual([])
		expect(brain.save()).not.toHaveProperty('knowledge')
		expect(brain.inspect()).not.toHaveProperty('knowledge')
	})

	it('within its limits', async () => {
		const world = await corners()
		const brain = seat(world, PLAYER, defineBrain({ id: 'test.small', modules: [], knowledge: { limits: { sightings: 2 }, mergeRadius: 4 } }))
		// five groups apart, all in sight of one watcher each
		for (let i = 0; i < 5; i++) {
			world.spawn('soldier', ENEMY, { x: 30 + i * 14, z: 64 })
			world.spawn('soldier', PLAYER, { x: 30 + i * 14, z: 58 })
		}
		run(world, 2)
		expect(brain.knowledge.enemy.armySeen()).toHaveLength(2)
		// and a store of its own, for a module that keeps a second
		const own = new Knowledge({ armyFor: 10, mergeRadius: 4 })
		own.update(brain.view)
		expect(own.enemy.armySeen()).toHaveLength(5)
	})

	it('plays the same game twice, two computers remembering', async () => {
		const make = async () => {
			const world = await testWorld(game, { size: 96 })
			world.spawn('hall', PLAYER, { x: 14, z: 14 })
			world.spawn('mine', NEUTRAL, { x: 26, z: 14 })
			for (let i = 0; i < 4; i++) world.spawn('worker', PLAYER, { x: 16 + i * 1.3, z: 19 })
			world.spawn('hall', ENEMY, { x: 80, z: 80 })
			world.spawn('mine', NEUTRAL, { x: 68, z: 80 })
			for (let i = 0; i < 4; i++) world.spawn('worker', ENEMY, { x: 78 - i * 1.3, z: 75 })
			world.computers.seat(PLAYER, { enemyBases: [{ x: 80, z: 80 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
