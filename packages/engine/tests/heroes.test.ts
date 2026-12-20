/**
 * Heroes (the heroes pack, `heroesPack`): their type's stats, experience from kills nearby shared between them, levels
 * up to 10, abilities learned with points (a level every other hero level, the ultimate at 6), one of each from the
 * altar, brought back there when they fall, and what a screen is told of them
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	baseStats,
	createRegistry,
	statsOf,
	dist,
	type Rules,
	hasBuff,
	heroesOf,
	LocalSession,
	reviveCost,
	productionOf,
	heroOf,
	heroOfState,
	defaultHeroSettings,
	type UnitTypeDef
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const PLAYER = 1
const ENEMY = 2

/** A hero of the fixture's with four abilities to learn: a heal, an aura, a stomp, and an ultimate at level 6 */
const abilities: AbilityDef[] = [
	{
		id: 'mend',
		name: 'Mend',
		target: 'unit',
		targets: { allies: true, self: false },
		manaCost: 10,
		cooldown: 5,
		range: 8,
		effects: [{ type: 'heal', amount: [50, 100, 150] }]
	},
	{ id: 'inspire', name: 'Inspire', target: 'passive', effects: [{ type: 'aura', buff: 'inspired', radius: 9 }] },
	{
		id: 'stomp',
		name: 'Stomp',
		target: 'none',
		manaCost: 10,
		cooldown: 7,
		effects: [
			{ type: 'damage', amount: [40, 70, 100], scaling: { attackDamage: 0.6 }, damageType: 'physical', layers: ['ground'], radius: 3.5 },
			{ type: 'buff', buff: 'stunned', duration: 2, layers: ['ground'], radius: 3.5 }
		]
	},
	{
		id: 'rage',
		name: 'Rage',
		target: 'none',
		manaCost: 10,
		cooldown: 60,
		maxLevel: 1,
		// first learned at 6 (`requiresLevel` left out)
		ultimate: true,
		effects: [{ type: 'buff', buff: 'raging', on: 'caster' }]
	}
]
const fixture = fixtureGame()
const fixtureHero = fixture.units.find((def) => def.id === 'hero')!
const champion: UnitTypeDef = {
	...fixtureHero,
	id: 'champion',
	name: 'Champion',
	hero: { growth: { stats: { health: 20, attackDamage: 2 }, percent: { attackSpeed: 0.02 } }, learns: ['mend', 'stomp', 'inspire', 'rage'] }
}
const game: Rules = {
	...fixture,
	units: [...fixture.units.map((def) => (def.id === 'altar' ? { ...def, trains: ['hero', 'champion'] } : def)), champion],
	abilities: [...fixture.abilities!, ...abilities],
	buffs: [
		...fixture.buffs!,
		{ id: 'inspired', name: 'Inspired', stats: { armor: [9, 18, 27] } },
		{ id: 'stunned', name: 'Stunned', harmful: true, stun: true },
		{ id: 'raging', name: 'Raging', duration: 10, stats: { attackDamage: 20 } }
	]
}
const registry = createRegistry(game)
const CHAMPION = baseStats(champion, registry)
const SOLDIER = baseStats(registry.unit('soldier'), registry)

describe('heroes', () => {
	it('start with the stats of their type, and everything a hero has', async () => {
		const world = await testWorld(game)
		const champion = world.spawn('champion', PLAYER, { x: 20, z: 20 })
		expect(heroOf(champion)).toMatchObject({ level: 1, points: 1 })
		expect(champion.maxHealth).toBe(CHAMPION.health)
		expect(champion.health).toBe(champion.maxHealth)
		expect(champion.maxMana).toBe(CHAMPION.mana)
		expect(champion.mana).toBe(CHAMPION.mana)
		expect(statsOf(world, champion)).toMatchObject({ armor: CHAMPION.armor, attackDamage: CHAMPION.attackDamage })
	})

	it('gain experience from kills nearby, shared between them, and level up', async () => {
		const world = await testWorld(game)
		const champion = world.spawn('champion', PLAYER, { x: 20, z: 20 })
		const other = world.spawn('hero', PLAYER, { x: 22, z: 20 })
		const far = world.spawn('soldier', PLAYER, { x: 45, z: 45 })
		const messages: string[] = []
		world.events.on(messageSent, (m) => messages.push(m.message.key))

		const victim = world.spawn('soldier', ENEMY, { x: 21, z: 23 })
		world.kill(victim, far)
		// a soldier is worth 25, halved between the two heroes near it
		expect(heroOf(champion)!.xp).toBe(12.5)
		expect(heroOf(other)!.xp).toBe(12.5)

		// nothing for killing your own, or for kills far away
		world.kill(world.spawn('soldier', PLAYER, { x: 21, z: 23 }), far)
		world.kill(world.spawn('soldier', ENEMY, { x: 45, z: 44 }), far)
		expect(heroOf(champion)!.xp).toBe(12.5)

		const hp = champion.maxHealth
		for (let i = 0; i < 15; i++) world.kill(world.spawn('soldier', ENEMY, { x: 21, z: 23 }), champion)
		expect(heroOf(champion)!.xp).toBe(12.5 + 15 * 12.5)
		expect(defaultHeroSettings.xpForLevel(2)).toBe(200)
		expect(heroOf(champion)!.level).toBe(2)
		expect(heroOf(champion)!.points).toBe(2)
		// every level adds to what the hero can do
		expect(champion.maxHealth).toBe(hp + 20)
		expect(statsOf(world, champion).attackDamage).toBeCloseTo(CHAMPION.attackDamage + 2)
		expect(statsOf(world, champion).attackSpeed).toBeCloseTo(CHAMPION.attackSpeed * 1.02)
		expect(champion.health).toBe(champion.maxHealth)
		expect(messages).toContain('heroLevel')
	})

	it('stop at level 10', async () => {
		const world = await testWorld(game)
		const champion = world.spawn('champion', PLAYER, { x: 20, z: 20 })
		world.kill(world.spawn('hero', ENEMY, { x: 21, z: 21 }), champion)
		expect(heroOf(champion)!.xp).toBe(100)
		for (let i = 0; i < 400; i++) world.kill(world.spawn('soldier', ENEMY, { x: 21, z: 23 }), champion)
		expect(heroOf(champion)!.level).toBe(10)
		expect(heroOf(champion)!.xp).toBe(defaultHeroSettings.xpForLevel(10))
		expect(heroOf(champion)!.points).toBe(10)
	})

	it('learn abilities with their points, one level every other hero level, the ultimate at 6', async () => {
		const world = await testWorld(game)
		const champion = world.spawn('champion', PLAYER, { x: 20, z: 20 })
		const friend = world.spawn('soldier', PLAYER, { x: 23, z: 20 })
		const learn = (ability: string) => {
			world.issue({ type: 'learn', player: PLAYER, entity: champion.id, ability })
			world.step()
			return champion.abilities.find((a) => a.id === ability)?.level ?? 0
		}
		friend.health = 100

		// not before it is learned
		world.issue({ type: 'cast', player: PLAYER, entities: [champion.id], ability: 'mend', target: friend.id })
		run(world, 2)
		expect(friend.health).toBe(100)

		expect(learn('rage')).toBe(0)
		expect(learn('heal')).toBe(0)
		expect(learn('mend')).toBe(1)
		expect(heroOf(champion)!.points).toBe(0)
		expect(learn('stomp')).toBe(0)

		world.issue({ type: 'cast', player: PLAYER, entities: [champion.id], ability: 'mend', target: friend.id })
		run(world, 2)
		expect(friend.health).toBe(150)

		heroOf(champion)!.level = 2
		heroOf(champion)!.points = 1
		// the second level of an ability needs hero level 3
		expect(learn('mend')).toBe(1)
		expect(learn('inspire')).toBe(1)
		run(world, 1)
		expect(hasBuff(friend, 'inspired')).toBe(true)
		expect(statsOf(world, friend).armor).toBe(SOLDIER.armor + 9)

		heroOf(champion)!.level = 6
		heroOf(champion)!.points = 3
		expect(learn('mend')).toBe(2)
		expect(learn('inspire')).toBe(2)
		expect(learn('rage')).toBe(1)
		expect(learn('rage')).toBe(1)
		run(world, 1)
		expect(statsOf(world, friend).armor).toBe(SOLDIER.armor + 18)

		friend.health = 50
		champion.abilities.forEach((a) => (a.cooldown = 0))
		world.issue({ type: 'cast', player: PLAYER, entities: [champion.id], ability: 'mend', target: friend.id })
		run(world, 2)
		expect(friend.health).toBe(150)
	})

	it('a stomp hurts and stuns what stands around the hero', async () => {
		const world = await testWorld(game)
		const champion = world.spawn('champion', PLAYER, { x: 20, z: 20 })
		champion.abilities.find((a) => a.id === 'stomp')!.level = 2
		const near = world.spawn('soldier', ENEMY, { x: 22, z: 20 })
		const far = world.spawn('soldier', ENEMY, { x: 27, z: 20 })
		standDown(world, [champion, near, far])
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [champion.id], ability: 'stomp' })
		run(world, 1)
		// physical, and harder the harder the hero hits. The armor of the soldier takes its part
		expect(near.health).toBeCloseTo(SOLDIER.health - (70 + 0.6 * CHAMPION.attackDamage) * (100 / (100 + SOLDIER.armor)))
		expect(hasBuff(near, 'stunned')).toBe(true)
		expect(far.health).toBe(SOLDIER.health)
		run(world, 2)
		expect(hasBuff(near, 'stunned')).toBe(false)
	})

	it('there is one of each, three at most, and they come from the altar', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		world.spawn('supply', PLAYER, { x: 12, z: 32 })
		const altar = world.spawn('altar', PLAYER, { x: 24, z: 24 })
		const messages: string[] = []
		world.events.on(messageSent, (m) => messages.push(m.message.key))
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: altar.id, unitType: 'champion' })
		world.issue({ type: 'train', player: PLAYER, building: altar.id, unitType: 'champion' })
		run(world, 0.1)
		expect(productionOf(altar)!.queue).toHaveLength(1)
		expect(messages).toEqual(['alreadyHaveHero'])
		run(world, 46)
		expect(heroesOf(world, PLAYER).map((hero) => hero.def.id)).toEqual(['champion'])
		world.issue({ type: 'train', player: PLAYER, building: altar.id, unitType: 'champion' })
		run(world, 0.1)
		expect(productionOf(altar)!.queue).toHaveLength(0)
		expect(world.player(PLAYER).resources.gold).toBe(1000 - 400)
		expect(world.player(PLAYER).supplyUsed).toBe(5)
	})

	it('fall, and are brought back at the altar with what they had learned', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const altar = world.spawn('altar', PLAYER, { x: 24, z: 24 })
		const champion = world.spawn('champion', PLAYER, { x: 35, z: 35 })
		const session = new LocalSession(world, PLAYER)
		heroOf(champion)!.level = 3
		champion.abilities.find((a) => a.id === 'mend')!.level = 2
		run(world, 0.1)

		world.kill(champion)
		run(world, 0.5)
		expect(world.get(champion.id)).toBeUndefined()
		expect(world.entities.has(champion.id)).toBe(true)
		expect(world.player(PLAYER).supplyUsed).toBe(5)
		let snapshot = session.snapshot()
		expect(snapshot.entities.some((entity) => entity.id === champion.id)).toBe(false)
		expect(snapshot.players.find((p) => p.id === PLAYER)!.own!.heroes).toMatchObject([{ id: champion.id, alive: false, level: 3 }])

		const {
			cost: { gold },
			time
		} = reviveCost(world, champion)
		expect(gold).toBe(Math.round(400 * 0.7))
		world.issue({ type: 'revive', player: PLAYER, building: altar.id, hero: champion.id })
		world.issue({ type: 'revive', player: PLAYER, building: altar.id, hero: champion.id })
		run(world, 0.1)
		expect(productionOf(altar)!.queue).toHaveLength(1)
		expect(world.player(PLAYER).resources.gold).toBe(1000 - gold)

		run(world, time + 0.5)
		expect(champion.alive).toBe(true)
		expect(champion.health).toBe(champion.maxHealth)
		expect(heroOf(champion)!.level).toBe(3)
		expect(champion.abilities.find((a) => a.id === 'mend')!.level).toBe(2)
		expect(dist(champion.pos, altar.pos)).toBeLessThan(4)
		snapshot = session.snapshot()
		expect(snapshot.entities.some((entity) => entity.id === champion.id)).toBe(true)

		// and it is a unit like any other again
		order(world, [champion], { type: 'move', point: { x: 35, z: 30 } })
		run(world, 10, () => champion.orders.length === 0 && world.tick % 2 === 0)
		expect(dist(champion.pos, { x: 35, z: 30 })).toBeLessThan(0.5)
	})

	it('cancelling a revival gives the gold back', async () => {
		const world = await testWorld(game)
		const altar = world.spawn('altar', PLAYER, { x: 24, z: 24 })
		const champion = world.spawn('champion', PLAYER, { x: 35, z: 35 })
		world.kill(champion)
		run(world, 0.1)
		world.issue({ type: 'revive', player: PLAYER, building: altar.id, hero: champion.id })
		run(world, 1)
		world.issue({ type: 'cancelTrain', player: PLAYER, building: altar.id, index: 0 })
		run(world, 0.1)
		expect(world.player(PLAYER).resources.gold).toBe(1000)
		expect(champion.reviving).toBe(false)
	})

	it('tells everyone the level of a hero in sight, and only the owner the rest', async () => {
		const world = await testWorld(game)
		const mine = world.spawn('champion', PLAYER, { x: 20, z: 20 })
		const theirs = world.spawn('hero', ENEMY, { x: 24, z: 20 })
		standDown(world, [mine, theirs])
		const session = new LocalSession(world, PLAYER)
		run(world, 0.5)
		const snapshot = session.snapshot()
		const own = snapshot.entities.find((entity) => entity.id === mine.id)!
		const other = snapshot.entities.find((entity) => entity.id === theirs.id)!
		expect(heroOfState(own)?.level).toBe(1)
		expect(own.health).toBe(CHAMPION.health)
		// what is as its type says goes without saying
		expect(own.maxHealth).toBeUndefined()
		expect(own.stats).toBeUndefined()
		expect(heroOfState(own)).toMatchObject({ xp: { xp: 0, nextXp: 200 }, points: 1 })
		expect(heroOfState(own)?.learnable?.map((a) => [a.id, a.available])).toEqual([
			['mend', true],
			['stomp', true],
			['inspire', true],
			['rage', false]
		])
		expect(heroOfState(other)).toEqual({ level: 1 })
		expect(other.own).toBeUndefined()
	})
})
