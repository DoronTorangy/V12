/**
 * The engine's hero spells (items-and-spells plan, phase 3): Flash, Barrier, Second Wind, Brand, Wither, Phantom
 * Stride, Purify, Waystone and Reap, each doing what it says on a hero that has it, in a game that lists them beside
 * its own (`defaultHeroSpells`, `defaultHeroSpellBuffs`)
 */
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	type BuffDef,
	checkRules,
	defaultHeroSpellBuffs,
	defaultHeroSpells,
	type Entity,
	hasBuff,
	heroesPack,
	isPhasing,
	isRooted,
	isSilenced,
	isStunned,
	mobaStatsPack,
	type Rules,
	setHeroLevel,
	shieldOf,
	statsOf,
	targetFacts,
	targetRefusal,
	visionPack,
	type World
} from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const SPELLS = defaultHeroSpells().map((spell) => spell.id)

/** Holds of each kind, to see Purify take them off */
const holds: BuffDef[] = [
	{ id: 'rooted', name: 'Rooted', harmful: true, root: true, duration: 5 },
	{ id: 'silenced', name: 'Silenced', harmful: true, silence: true, duration: 5 },
	{ id: 'disarmed', name: 'Disarmed', harmful: true, disarm: true, duration: 5 },
	{ id: 'slowed', name: 'Slowed', harmful: true, percent: { moveSpeed: -0.5 }, duration: 5 },
	{ id: 'grounded', name: 'Grounded', harmful: true, grounded: true, duration: 5 },
	{ id: 'stunned', name: 'Stunned', harmful: true, stun: true, duration: 2 }
]

/** The fixture, its hero with every hero spell, the heroes pack, the hero stats (tenacity) and vision (Brand's) */
function rules(): Rules {
	const game = fixtureGame()
	const hero = game.units.find((def) => def.id === 'hero')!
	// it fights only when told: what hurts whom is the test's
	delete hero.attacks
	hero.hero = { ...hero.hero!, spells: SPELLS }
	return {
		...game,
		abilities: [...(game.abilities ?? []), ...defaultHeroSpells()],
		buffs: [...(game.buffs ?? []), ...defaultHeroSpellBuffs(), ...holds],
		packs: [heroesPack({ maxHeroes: 10 }), mobaStatsPack(), visionPack()]
	}
}

/** A unit just made, seen by its enemies a tick on: what a player may aim at */
function seen(world: World, unit: Entity): Entity {
	run(world, 0.05)
	return unit
}

async function arena() {
	const world = await testWorld(rules())
	const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
	return { world, hero, spawn: (type: string, owner: number, at: { x: number; z: number }) => seen(world, world.spawn(type, owner, at)) }
}

const cast = (world: World, caster: Entity, ability: string, aim: { target?: Entity; point?: { x: number; z: number } } = {}) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		...(aim.target && { target: aim.target.id }),
		...(aim.point && { point: aim.point })
	})

const cooldownOf = (hero: Entity, id: string) => hero.abilities.find((ability) => ability.id === id)?.cooldown ?? 0

describe('the hero spells', () => {
	it('fit together, each tagged a hero spell, and a hero has them from the start', async () => {
		expect(checkRules(rules()).filter((problem) => problem.level === 'error')).toEqual([])
		for (const spell of defaultHeroSpells()) expect(spell.tags, spell.id).toContain('heroSpell')
		const { hero } = await arena()
		for (const id of SPELLS) expect(hero.abilities.find((ability) => ability.id === id)?.level, id).toBe(1)
		// a new list each time: changing one leaves the next game's as it was
		defaultHeroSpells()[0].name = 'Changed'
		expect(defaultHeroSpells()[0].name).toBe('Flash')
	})

	it('Flash: at once a short way towards where it is aimed', async () => {
		const { world, hero } = await arena()
		cast(world, hero, 'flash', { point: { x: 40, z: 20 } })
		run(world, 0.2)
		expect(hero.pos.x).toBeGreaterThan(24.5)
		expect(hero.pos.x).toBeLessThan(26)
		expect(cooldownOf(hero, 'flash')).toBeGreaterThan(290)
	})

	it('Barrier: a shield that grows with the hero', async () => {
		const { world, hero } = await arena()
		setHeroLevel(world, hero, 5)
		cast(world, hero, 'barrier')
		run(world, 0.2)
		// 21.2 more for each level past the first
		expect(shieldOf(hero)).toBeCloseTo(120 + 21.2 * 4, 0)
		run(world, 3)
		expect(shieldOf(hero)).toBe(0)
	})

	it('Second Wind: heals the hero and the allied heroes near, not the rest, and they run faster a moment', async () => {
		const { world, hero, spawn } = await arena()
		const friend = spawn('hero', PLAYER, { x: 25, z: 20 })
		const soldier = spawn('soldier', PLAYER, { x: 21, z: 22 })
		for (const unit of [hero, friend, soldier]) unit.health = 100
		const speed = statsOf(world, friend).moveSpeed
		cast(world, hero, 'secondWind')
		run(world, 0.1)
		expect(hero.health).toBeGreaterThan(170)
		expect(friend.health).toBeGreaterThan(170)
		expect(soldier.health).toBeLessThan(110)
		expect(statsOf(world, friend).moveSpeed).toBeCloseTo(speed * 1.3, 3)
	})

	it('Brand: true damage every second for 5 seconds and 40% less healing', async () => {
		const { world, hero, spawn } = await arena()
		const enemy = spawn('hero', ENEMY, { x: 24, z: 20 })
		cast(world, hero, 'brand', { target: enemy })
		run(world, 0.2)
		expect(hasBuff(enemy, 'brand')).toBe(true)
		expect(statsOf(world, enemy).incomingHealing).toBeCloseTo(-0.4)
		enemy.health = 100
		world.heal(enemy, 100)
		expect(enemy.health).toBeCloseTo(160, 0)
		// armor does not count: 14 a second at level 1, five times
		const before = enemy.health
		run(world, 5.5)
		expect(before - enemy.health).toBeCloseTo(70, 0)
		expect(hasBuff(enemy, 'brand')).toBe(false)
	})

	it('Wither: the enemy moves 30% slower and deals 35% less, for 3 seconds', async () => {
		const { world, hero, spawn } = await arena()
		const enemy = spawn('hero', ENEMY, { x: 24, z: 20 })
		const speed = statsOf(world, enemy).moveSpeed
		cast(world, hero, 'wither', { target: enemy })
		run(world, 0.2)
		expect(statsOf(world, enemy).moveSpeed).toBeCloseTo(speed * 0.7, 3)
		const health = hero.health
		world.damage(hero, 100, enemy, { damageType: 'true' })
		expect(health - hero.health).toBeCloseTo(65, 0)
		run(world, 3.2)
		expect(hasBuff(enemy, 'withered')).toBe(false)
	})

	it('Phantom Stride: walks through units, faster at first and less as it wears off', async () => {
		const { world, hero } = await arena()
		const speed = statsOf(world, hero).moveSpeed
		cast(world, hero, 'phantomStride')
		run(world, 0.3)
		expect(isPhasing(world, hero)).toBe(true)
		const early = statsOf(world, hero).moveSpeed
		expect(early).toBeGreaterThan(speed * 1.4)
		run(world, 8)
		const late = statsOf(world, hero).moveSpeed
		expect(late).toBeLessThan(early)
		expect(late).toBeGreaterThan(speed * 1.15)
		run(world, 2)
		expect(isPhasing(world, hero)).toBe(false)
		expect(statsOf(world, hero).moveSpeed).toBeCloseTo(speed, 3)
	})

	it.each(['rooted', 'silenced', 'disarmed', 'slowed', 'grounded'])('Purify takes off what holds the hero: %s', async (hold) => {
		const { world, hero, spawn } = await arena()
		const enemy = spawn('hero', ENEMY, { x: 24, z: 20 })
		applyBuff(world, hero, hold, undefined, enemy)
		cast(world, hero, 'purify')
		run(world, 0.2)
		expect(hasBuff(hero, hold)).toBe(false)
		expect(isRooted(world, hero) || isSilenced(world, hero)).toBe(false)
	})

	it('Purify: what holds the hero after it is cut short a while (tenacity); a stunned hero cannot cast it', async () => {
		const { world, hero, spawn } = await arena()
		const enemy = spawn('hero', ENEMY, { x: 24, z: 20 })
		applyBuff(world, hero, 'stunned', undefined, enemy)
		cast(world, hero, 'purify')
		run(world, 0.2)
		expect(isStunned(world, hero)).toBe(true)
		expect(cooldownOf(hero, 'purify')).toBe(0)
		run(world, 2)
		cast(world, hero, 'purify')
		run(world, 0.2)
		expect(hasBuff(hero, 'purified')).toBe(true)
		// a stun of 2 seconds lasts 0.7
		applyBuff(world, hero, 'stunned', undefined, enemy)
		expect(run(world, 3, () => !isStunned(world, hero))).toBeLessThan(0.8)
	})

	it('Waystone: after 4 seconds standing, the hero is beside an allied building or unit, however far', async () => {
		const world = await testWorld(rules(), { size: 96 })
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		const tower = seen(world, world.spawn('tower', PLAYER, { x: 80, z: 80 }))
		cast(world, hero, 'waystone', { target: tower })
		run(world, 3.5)
		expect(hero.pos.x).toBeLessThan(12)
		run(world, 1)
		expect(Math.hypot(hero.pos.x - 80, hero.pos.z - 80)).toBeLessThan(5)
	})

	it('Waystone: a stun breaks it off, and an allied hero is no waystone', async () => {
		const world = await testWorld(rules(), { size: 96 })
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		const soldier = seen(world, world.spawn('soldier', PLAYER, { x: 80, z: 80 }))
		const friend = world.spawn('hero', PLAYER, { x: 70, z: 80 })
		const waystone = world.registry.ability('waystone')
		expect(targetRefusal(waystone, targetFacts(world, hero, friend, waystone))?.key).toBe('cannotTargetHero')
		expect(targetRefusal(waystone, targetFacts(world, hero, soldier, waystone))).toBeUndefined()
		cast(world, hero, 'waystone', { target: soldier })
		run(world, 2)
		applyBuff(world, hero, 'stunned', 1)
		run(world, 4)
		expect(hero.pos.x).toBeLessThan(12)
	})

	it('Reap: true damage to a creep, the hero healed; refused on a hero', async () => {
		const { world, hero, spawn } = await arena()
		const creep = spawn('creep', 0, { x: 22, z: 20 })
		const enemy = spawn('hero', ENEMY, { x: 20, z: 22 })
		const reap = world.registry.ability('reap')
		expect(targetRefusal(reap, targetFacts(world, hero, enemy, reap))?.key).toBe('cannotTargetHero')
		cast(world, hero, 'reap', { target: enemy })
		run(world, 0.2)
		expect(enemy.health).toBe(enemy.maxHealth)
		hero.health = 100
		cast(world, hero, 'reap', { target: creep })
		run(world, 0.5)
		expect(creep.alive).toBe(false)
		expect(hero.health).toBeCloseTo(100 + hero.maxHealth * 0.1, 0)
	})
})
