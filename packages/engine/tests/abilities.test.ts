import { messageSent } from '@v12-engine/engine'
import { defineEffect, type EffectFields, valueOf } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	statsOf,
	baseStats,
	createRegistry,
	createWorld,
	dist,
	edgeDistance,
	hasBuff,
	LocalSession,
	type Rules,
	type UnitTypeDef,
	moving
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

// the test's own effect: what it reads
declare module '@v12-engine/engine' {
	interface EffectTypes {
		drain: Pick<EffectFields, 'amount'>
	}
}

const PLAYER = 1
const ENEMY = 2

/** Casters the fixture has not: a priest who heals (on its own) and strengthens a friend, a sorceress who slows an enemy and blasts an area */
const caster = (id: string, abilities: string[]): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.4,
	stats: { health: 300, mana: 200, manaRegen: 0.7, attackDamage: 10, attackSpeed: 1, attackRange: 6, moveSpeed: 4 },
	initialMana: 75,
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 20, targets: ['ground', 'air'] }],
	abilities
})
const fixture = fixtureGame()
const casters: Rules = {
	...fixture,
	units: [...fixture.units, caster('priest', ['heal', 'innerFire']), caster('sorceress', ['slow', 'arcaneBlast'])],
	// the fixture's guard, which also slows its soldier down
	buffs: [
		...fixture.buffs!.map((buff) => (buff.id === 'guarded' ? { ...buff, percent: { moveSpeed: -0.3 } } : buff)),
		{ id: 'innerFire', name: 'Inner Fire', duration: 30, stats: { attackDamage: 5, armor: 18 } },
		{ id: 'slow', name: 'Slow', duration: 15, harmful: true, percent: { moveSpeed: -0.5, attackSpeed: -0.25 } }
	],
	abilities: [
		...fixture.abilities!.filter((ability) => ability.id !== 'heal'),
		{
			id: 'heal',
			name: 'Heal',
			target: 'unit',
			targets: { allies: true, self: false },
			manaCost: 5,
			cooldown: 1,
			range: 6,
			castTime: 0.3,
			autocast: true,
			effects: [{ type: 'heal', amount: 25 }]
		},
		{
			id: 'innerFire',
			name: 'Inner Fire',
			target: 'unit',
			targets: { allies: true, self: true },
			manaCost: 35,
			cooldown: 1,
			range: 7,
			castTime: 0.4,
			effects: [{ type: 'buff', buff: 'innerFire' }]
		},
		{
			id: 'slow',
			name: 'Slow',
			target: 'unit',
			targets: { enemies: true },
			manaCost: 40,
			cooldown: 1,
			range: 7,
			castTime: 0.3,
			autocast: true,
			effects: [{ type: 'buff', buff: 'slow' }]
		},
		{
			id: 'arcaneBlast',
			name: 'Arcane Blast',
			target: 'point',
			manaCost: 75,
			cooldown: 8,
			range: 8,
			castTime: 0.6,
			effects: [{ type: 'damage', amount: 45, radius: 2.5 }]
		}
	]
}

/** What a unit type starts with */
const base = (type: string) =>
	baseStats(
		casters.units.find((unit) => unit.id === type)!,
		createRegistry(casters)
	)

const SOLDIER = base('soldier')

describe('abilities', () => {
	it('units with mana regenerate it up to their maximum', async () => {
		const world = await testWorld(casters)
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		expect(priest.mana).toBe(75)
		run(world, 10)
		expect(priest.mana).toBeCloseTo(82, 0)
		priest.mana = 199.9
		run(world, 5)
		expect(priest.mana).toBe(200)
	})

	it('casts on the caster itself and puts the ability on cooldown', async () => {
		const world = await testWorld(casters)
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard' })
		run(world, 0.2)
		expect(hasBuff(soldier, 'guarded')).toBe(true)
		expect(statsOf(world, soldier).armor).toBe(SOLDIER.armor + 20)
		expect(soldier.get(moving)!.speed).toBeCloseTo(SOLDIER.moveSpeed * 0.7)
		expect(soldier.abilities[0].cooldown).toBeGreaterThan(9)

		// slower for as long as it lasts
		order(world, [soldier], { type: 'move', point: { x: 40, z: 20 } })
		run(world, 5)
		expect(soldier.pos.x).toBeLessThan(20 + SOLDIER.moveSpeed * 0.7 * 5 + 0.2)
		run(world, 6)
		expect(hasBuff(soldier, 'guarded')).toBe(false)
		expect(statsOf(world, soldier).armor).toBe(SOLDIER.armor)
		expect(soldier.get(moving)!.speed).toBeCloseTo(SOLDIER.moveSpeed)
	})

	it('refuses while on cooldown or without mana, and says why', async () => {
		const world = await testWorld(casters)
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const priest = world.spawn('priest', PLAYER, { x: 24, z: 20 })
		const messages: string[] = []
		world.events.on(messageSent, (m) => messages.push(m.message.key))
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard' })
		run(world, 1)
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard', queue: true })
		run(world, 1)
		expect(messages).toEqual(['notReady'])

		priest.mana = 10
		world.issue({ type: 'cast', player: PLAYER, entities: [priest.id], ability: 'innerFire', target: soldier.id })
		run(world, 2)
		expect(messages).toEqual(['notReady', 'notEnoughMana'])
		expect(hasBuff(soldier, 'innerFire')).toBe(false)
		expect(priest.mana).toBeGreaterThanOrEqual(10)
	})

	it('walks into range to cast on a unit, and only one of the selected casters does', async () => {
		const world = await testWorld(casters)
		const priests = [0, 1, 2].map((i) => world.spawn('priest', PLAYER, { x: 10 + i * 1.5, z: 20 }))
		for (const priest of priests) priest.abilities.forEach((ability) => (ability.autocast = false))
		const soldier = world.spawn('soldier', PLAYER, { x: 30, z: 20 })
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: priests.map((p) => p.id), ability: 'innerFire', target: soldier.id })
		run(world, 10, () => hasBuff(soldier, 'innerFire'))
		expect(hasBuff(soldier, 'innerFire')).toBe(true)
		expect(statsOf(world, soldier).attackDamage).toBe(SOLDIER.attackDamage + 5)
		expect(statsOf(world, soldier).armor).toBe(SOLDIER.armor + 18)

		// the closest one went, the others stayed and kept their mana
		const [a, b, caster] = priests
		expect(caster.mana).toBeLessThan(50)
		expect(a.mana).toBeGreaterThan(75)
		expect(b.mana).toBeGreaterThan(75)
		expect(dist(a.pos, { x: 10, z: 20 })).toBeLessThan(0.5)
		expect(edgeDistance(caster, soldier)).toBeLessThanOrEqual(7)
		expect(edgeDistance(caster, soldier)).toBeGreaterThan(5)
	})

	it('heals on its own, and stops when told to', async () => {
		const world = await testWorld(casters)
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		const soldier = world.spawn('soldier', PLAYER, { x: 23, z: 20 })
		soldier.health = 100
		run(world, 6)
		// a heal every second and a half or so
		expect(soldier.health).toBeGreaterThanOrEqual(175)
		expect(priest.mana).toBeLessThan(75)

		world.issue({ type: 'autocast', player: PLAYER, entities: [priest.id], ability: 'heal', enabled: false })
		// a heal that was on its way still lands
		run(world, 2)
		soldier.health = 100
		run(world, 5)
		expect(soldier.health).toBe(100)
	})

	it('slows enemies down', async () => {
		const world = await testWorld(casters)
		const sorceress = world.spawn('sorceress', PLAYER, { x: 20, z: 20 })
		const enemy = world.spawn('soldier', ENEMY, { x: 25, z: 20 })
		order(world, [sorceress], { type: 'hold' })
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [sorceress.id], ability: 'slow', target: enemy.id })
		run(world, 2, () => hasBuff(enemy, 'slow'))
		expect(hasBuff(enemy, 'slow')).toBe(true)
		world.step()
		expect(enemy.get(moving)!.speed).toBeCloseTo(SOLDIER.moveSpeed * 0.5)
		// not on friends
		const friend = world.spawn('soldier', PLAYER, { x: 20, z: 23 })
		world.issue({ type: 'cast', player: PLAYER, entities: [sorceress.id], ability: 'slow', target: friend.id })
		run(world, 2)
		expect(hasBuff(friend, 'slow')).toBe(false)
	})

	it('hits everything in an area, through armor, and spares friends', async () => {
		const world = await testWorld(casters)
		const sorceress = world.spawn('sorceress', PLAYER, { x: 10, z: 20 })
		sorceress.mana = 200
		sorceress.abilities.forEach((ability) => (ability.autocast = false))
		const enemies = [0, 1, 2].map((i) => world.spawn('soldier', ENEMY, { x: 24 + i * 1.2, z: 20 }))
		const outside = world.spawn('soldier', ENEMY, { x: 24, z: 26 })
		const friend = world.spawn('soldier', PLAYER, { x: 25, z: 21.2 })
		standDown(world, [...enemies, outside, friend])
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [sorceress.id], ability: 'arcaneBlast', point: { x: 25, z: 20 } })
		run(world, 10, () => enemies[0].health < SOLDIER.health)
		for (const enemy of enemies) expect(enemy.health).toBe(SOLDIER.health - 45)
		expect(outside.health).toBe(SOLDIER.health)
		expect(friend.health).toBe(SOLDIER.health)
		expect(sorceress.mana).toBeLessThan(130)
		expect(dist(sorceress.pos, { x: 25, z: 20 })).toBeLessThanOrEqual(8.1)
	})

	it('cannot be aimed at what the player does not see', async () => {
		const world = await testWorld(casters)
		const sorceress = world.spawn('sorceress', PLAYER, { x: 8, z: 8 })
		const hidden = world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		run(world, 0.5)
		world.issue({ type: 'cast', player: PLAYER, entities: [sorceress.id], ability: 'slow', target: hidden.id })
		run(world, 1)
		expect(sorceress.orders).toHaveLength(0)
	})

	it('tells a player about mana and buffs in sight, and about cooldowns of their own units only', async () => {
		const world = await testWorld(casters)
		const mine = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		const theirs = world.spawn('sorceress', ENEMY, { x: 24, z: 20 })
		standDown(world, [mine, theirs])
		const session = new LocalSession(world, PLAYER)
		run(world, 0.5)
		const snapshot = session.snapshot()
		const own = snapshot.entities.find((entity) => entity.id === mine.id)!
		const other = snapshot.entities.find((entity) => entity.id === theirs.id)!
		expect(own.mana).toBeGreaterThan(74)
		expect(own.own?.abilities?.map((ability) => ability.id)).toEqual(['heal', 'innerFire'])
		expect(other.mana).toBeGreaterThan(74)
		expect(other.own).toBeUndefined()
	})
})

describe('auras, passives and stuns', () => {
	const game: Rules = {
		...casters,
		buffs: [
			...(casters.buffs ?? []).filter((buff) => buff.id !== 'stunned'),
			{ id: 'devotion', name: 'Devotion', stats: { armor: 3 } },
			{ id: 'tough', name: 'Tough', stats: { armor: 1, healthRegen: 5 } },
			{ id: 'stunned', name: 'Stunned', duration: 2, harmful: true, stun: true }
		],
		abilities: [
			...(casters.abilities ?? []),
			{ id: 'devotionAura', name: 'Bulwark Aura', target: 'passive', effects: [{ type: 'aura', buff: 'devotion', radius: 6 }] },
			{ id: 'tough', name: 'Tough', target: 'passive', effects: [{ type: 'buff', buff: 'tough' }] },
			{
				id: 'bash',
				name: 'Bash',
				target: 'unit',
				targets: { enemies: true },
				range: 1,
				effects: [
					{ type: 'buff', buff: 'stunned' },
					{ type: 'drain', amount: 10 }
				]
			}
		],
		effects: [
			// a kind of effect the engine does not know
			defineEffect({ type: 'drain', run: (context, effect) => {
				if (context.target) context.target.mana = Math.max(context.target.mana - valueOf(context, effect.amount), 0)
			} })
		],
		units: [
			...casters.units,
			{ ...casters.units.find((unit) => unit.id === 'soldier')!, id: 'captain', name: 'Captain', abilities: ['devotionAura', 'tough', 'bash'] }
		]
	}
	const world = () =>
		createWorld({
			terrain: flatTerrain(),
			rules: game,
			players: [
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})

	it('an aura covers friends around its owner, and only while they are close', async () => {
		const w = await world()
		const captain = w.spawn('captain', PLAYER, { x: 20, z: 20 })
		const near = w.spawn('soldier', PLAYER, { x: 23, z: 20 })
		const far = w.spawn('soldier', PLAYER, { x: 35, z: 20 })
		const enemy = w.spawn('soldier', ENEMY, { x: 20, z: 23 })
		standDown(w, [captain, near, far, enemy])
		run(w, 1)
		expect(statsOf(w, captain).armor).toBe(SOLDIER.armor + 3 + 1)
		expect(statsOf(w, near).armor).toBe(SOLDIER.armor + 3)
		expect(statsOf(w, far).armor).toBe(SOLDIER.armor)
		expect(statsOf(w, enemy).armor).toBe(SOLDIER.armor)

		order(w, [near], { type: 'move', point: { x: 36, z: 22 } })
		run(w, 8)
		expect(statsOf(w, near).armor).toBe(SOLDIER.armor)
	})

	it('an aura for some of its friends keeps off the rest, as any effect that says who it is for (`tags`, `kinds`, `only`)', async () => {
		const soldier = casters.units.find((unit) => unit.id === 'soldier')!
		const picky: Rules = {
			...game,
			abilities: game.abilities!.map((ability) =>
				ability.id === 'devotionAura' ? { ...ability, effects: [{ type: 'aura', buff: 'devotion', radius: 6, tags: ['elite'] }] } : ability
			),
			units: [...game.units, { ...soldier, id: 'elite', name: 'Elite', tags: ['elite'] }]
		}
		const w = await createWorld({ terrain: flatTerrain(), rules: picky, players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }] })
		const captain = w.spawn('captain', PLAYER, { x: 20, z: 20 })
		const elite = w.spawn('elite', PLAYER, { x: 23, z: 20 })
		const plain = w.spawn('soldier', PLAYER, { x: 20, z: 23 })
		standDown(w, [captain, elite, plain])
		run(w, 1)
		expect(statsOf(w, elite).armor).toBe(SOLDIER.armor + 3)
		expect(statsOf(w, plain).armor).toBe(SOLDIER.armor)
	})

	it('an aura’s buff is told once as it begins and once as it ends, not on each renewal (bug 21)', async () => {
		const w = await world()
		const session = new LocalSession(w, PLAYER)
		const captain = w.spawn('captain', PLAYER, { x: 20, z: 20 })
		const near = w.spawn('soldier', PLAYER, { x: 23, z: 20 })
		standDown(w, [captain, near])
		const told = () => session.snapshot().events.filter((event) => event.type === 'buff' && event.id === near.id && event.buff === 'devotion')
		const events = []
		// the aura renews its buff every round it covers the soldier
		for (let i = 0; i < 5; i++) {
			run(w, 1)
			events.push(...told())
		}
		order(w, [near], { type: 'move', point: { x: 36, z: 22 } })
		for (let i = 0; i < 8; i++) {
			run(w, 1)
			events.push(...told())
		}
		expect(events).toEqual([expect.objectContaining({ on: true, renewed: false, source: captain.id }), expect.objectContaining({ on: false })])
	})

	it('a passive stays on, and regeneration heals', async () => {
		const w = await world()
		const captain = w.spawn('captain', PLAYER, { x: 20, z: 20 })
		captain.health = 100
		run(w, 10)
		expect(hasBuff(captain, 'tough')).toBe(true)
		expect(captain.health).toBeGreaterThan(145)
		expect(captain.health).toBeLessThan(152)
	})

	it('a stunned unit does nothing until it wears off, and game modules can add their own effects', async () => {
		const w = await world()
		const captain = w.spawn('captain', PLAYER, { x: 20, z: 20 })
		const victim = w.spawn('sorceress', ENEMY, { x: 21.2, z: 20 })
		victim.abilities.forEach((ability) => (ability.autocast = false))
		standDown(w, [captain])
		w.step()
		w.issue({ type: 'cast', player: PLAYER, entities: [captain.id], ability: 'bash', target: victim.id })
		run(w, 1, () => hasBuff(victim, 'stunned'))
		expect(victim.mana).toBeCloseTo(65, 0)

		const hp = captain.health
		const at = { ...victim.pos }
		order(w, [victim], { type: 'move', point: { x: 30, z: 20 } })
		run(w, 1.5)
		expect(dist(victim.pos, at)).toBeLessThan(0.3)
		expect(captain.health).toBe(hp)
		run(w, 4)
		expect(dist(victim.pos, { x: 30, z: 20 })).toBeLessThan(6)
		expect(victim.get(moving)!.speed).toBeCloseTo(base('sorceress').moveSpeed)
	})
})
