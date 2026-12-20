import { damaged, healed as healedEvent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
/**
 * Stats: what damage, armor and magic resist, penetration, critical strikes, life steal and omnivamp, ability power and
 * haste, shields, tenacity and slow resist, and a hero's levels do; what a player is told of them; and
 * when they are added up again. On the fixture game with casters of its own (a mage hero with a frost bolt, a
 * sorceress with a mana shield) and the buffs they need
 */
import {
	type AttackDef,
	type AbilityDef,
	type BuffDef,
	type Rules,
	type UnitTypeDef,
	applyBuff,
	baseStats,
	createRegistry,
	createItem,
	giveItem,
	grantXp,
	LocalSession,
	mitigation,
	noStats,
	shieldOf,
	statsOf,
	type StatChange,
	type World,
	slotsOf,
	heroOf,
	moving,
	mobaStatsPack,
	penetratingMitigation,
	type Stats
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld as worldOf } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const PLAYER = 1
const ENEMY = 2

const fixture = fixtureGame()
const heroDef = fixture.units.find((def) => def.id === 'hero')!
const magic = { damagePoint: 0.3, acquisitionRange: 8, damageType: 'magic', projectileSpeed: 20, targets: ['ground', 'air'] } as AttackDef
const mage: UnitTypeDef = {
	...heroDef,
	id: 'mage',
	name: 'Mage',
	stats: { ...heroDef.stats, mana: 300, attackRange: 6 },
	attacks: [magic],
	hero: { growth: { stats: { health: 20, mana: 10, attackDamage: 2 }, percent: { attackSpeed: 0.02 } }, learns: ['frostBolt'] }
}
const sorceress: UnitTypeDef = {
	...fixture.units.find((def) => def.id === 'archer')!,
	id: 'sorceress',
	name: 'Sorceress',
	stats: { health: 100, mana: 200, attackDamage: 10, attackSpeed: 1, attackRange: 6, moveSpeed: 4 },
	attacks: [magic],
	abilities: ['manaShield']
}
const abilities: AbilityDef[] = [
	{
		id: 'frostBolt',
		name: 'Frost Bolt',
		target: 'unit',
		targets: { enemies: true },
		manaCost: 75,
		cooldown: 8,
		range: 8,
		castTime: 0.3,
		effects: [
			{ type: 'damage', amount: [80, 140, 200], scaling: { abilityPower: 0.6 } },
			{ type: 'buff', buff: 'stunned', duration: 2 }
		]
	},
	{
		id: 'manaShield',
		name: 'Mana Shield',
		target: 'unit',
		targets: { allies: true, self: true },
		manaCost: 50,
		cooldown: 6,
		range: 7,
		castTime: 0.3,
		effects: [{ type: 'buff', buff: 'manaShield' }]
	}
]
const buffs: BuffDef[] = [
	{ id: 'stunned', name: 'Stunned', harmful: true, stun: true },
	{ id: 'slow', name: 'Slow', duration: 15, harmful: true, percent: { moveSpeed: -0.5, attackSpeed: -0.25 } },
	{ id: 'innerFire', name: 'Inner Fire', duration: 30, stats: { attackDamage: 5, armor: 18 } },
	{ id: 'manaShield', name: 'Mana Shield', duration: 8, shield: [90, 150, 210], shieldScaling: { abilityPower: 0.5 } }
]
/** The fixture with the MOBA stats (`mobaStatsPack`): ability power, crits, penetration, life steal, tenacity and the rest */
const game: Rules = {
	...fixture,
	packs: [...fixture.packs!, mobaStatsPack()],
	units: [...fixture.units, mage, sorceress],
	abilities: [...fixture.abilities!, ...abilities],
	buffs: [...fixture.buffs!, ...buffs]
}
const plainWorld = () => worldOf(game)
/** What a unit type starts with */
const base = (type: string) => {
	const registry = createRegistry(game)
	return baseStats(registry.unit(type), registry)
}

const SOLDIER = base('soldier')
const HERO = base('hero')
const MAGE = base('mage')

/** The world of the other tests, with items of its own: what is sold in the game is tuned all the time */
async function testWorld() {
	const world = await plainWorld()
	const item = (id: string, bonus: StatChange) => world.registry.items.define({ id, name: id, cost: { gold: 0 }, bonus })
	item('vampiricBlade', { stats: { attackDamage: 8, lifeSteal: 0.15 } })
	item('assassinsDagger', { stats: { critChance: 0.25, lethality: 10 }, percent: { attackSpeed: 0.15 } })
	item('arcaneTome', { stats: { abilityPower: 40, abilityHaste: 15, healShieldPower: 0.1 } })
	item('voidShard', { stats: { abilityPower: 25, magicPenetrationPercent: 0.3, omnivamp: 0.08 } })
	item('wardensPlate', { stats: { health: 150, magicResist: 20, tenacity: 0.25, slowResist: 0.3 } })
	item('ring', { stats: { armor: 12 } })
	item('gauntlets', { stats: { health: 75, attackDamage: 3 } })
	item('boots', { percent: { moveSpeed: 0.2 } })
	return world
}

/** Stats of the engine's and of the MOBA pack's penetration, all 0 but what is said */
const stats = (values: Partial<Stats>) =>
	({ ...noStats(), armorPenetration: 0, lethality: 0, magicPenetrationPercent: 0, magicPenetration: 0, ...values }) as Stats

/** Two that stand still next to each other and do not fight unless told to */
async function duel(attacker = 'soldier', target = 'soldier') {
	const world = await testWorld()
	// something to hit for as long as it takes
	world.registry.units.define({ id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, sight: 1, stats: { health: 1e6 } })
	const a = world.spawn(attacker, PLAYER, { x: 20, z: 20 })
	const b = world.spawn(target, ENEMY, { x: 21.2, z: 20 })
	standDown(world, [a])
	standDown(world, [b])
	world.step()
	return { world, a, b }
}

const give = (world: World, entity: Parameters<typeof giveItem>[1], item: string) => giveItem(world, entity, createItem(world, item))

describe('damage', () => {
	it('is held off by armor or magic resist, depending on its kind', () => {
		const target = stats({ armor: 100, magicResist: 50 })
		expect(mitigation('physical', target)).toBeCloseTo(0.5)
		expect(mitigation('magic', target)).toBeCloseTo(100 / 150)
		expect(mitigation('true', target)).toBe(1)
		// less than none makes it worse
		expect(mitigation('physical', stats({ armor: -25 }))).toBeCloseTo(1.2)
	})

	it('penetration takes a part of the resistance away first, then a fixed amount, and never more than there is', () => {
		const target = stats({ armor: 100, magicResist: 40 })
		const mitigation = penetratingMitigation
		expect(mitigation('physical', target, stats({ armorPenetration: 0.3 }))).toBeCloseTo(100 / 170)
		expect(mitigation('physical', target, stats({ armorPenetration: 0.3, lethality: 20 }))).toBeCloseTo(100 / 150)
		expect(mitigation('magic', target, stats({ magicPenetrationPercent: 0.5, magicPenetration: 10 }))).toBeCloseTo(100 / 110)
		expect(mitigation('magic', target, stats({ magicPenetration: 500 }))).toBe(1)
		// armor penetration is of no use against magic resist
		expect(mitigation('magic', target, stats({ lethality: 40, armorPenetration: 1 }))).toBeCloseTo(100 / 140)
	})

	it('of attacks is what the attack damage says, always', async () => {
		const { world, a, b } = await duel()
		const hits: number[] = []
		world.events.on(damaged, ({ amount }) => hits.push(amount))
		order(world, [a], { type: 'attack', target: b.id })
		run(world, 6)
		expect(hits.length).toBeGreaterThanOrEqual(4)
		for (const hit of hits) expect(hit).toBeCloseTo(SOLDIER.attackDamage * (100 / (100 + SOLDIER.armor)))
	})

	it('of casters is magic, armor does nothing against it', async () => {
		const { world, a, b } = await duel('sorceress', 'soldier')
		const hits: { amount: number; type: string }[] = []
		world.events.on(damaged, (hit) => hits.push(hit))
		order(world, [a], { type: 'attack', target: b.id })
		run(world, 3)
		// the soldier's armor takes nothing off
		expect(hits[0]).toMatchObject({ amount: base('sorceress').attackDamage, type: 'magic' })
	})
})

describe('critical strikes', () => {
	it('happen as often as the chance says and deal what the crit damage says', async () => {
		const { world, a, b } = await duel('hero', 'dummy')
		give(world, a, 'assassinsDagger')
		expect(statsOf(world, a).critChance).toBe(0.25)
		const hits: { amount: number; crit: boolean }[] = []
		world.events.on(damaged, (hit) => hits.push(hit))
		const session = new LocalSession(world, ENEMY)
		order(world, [a], { type: 'attack', target: b.id })
		let shown = 0
		for (let i = 0; i < 30 * 120; i++) {
			world.step()
			shown += session.snapshot().events.filter((event) => event.type === 'crit').length
		}
		const crits = hits.filter((hit) => hit.crit)
		const plain = hits.filter((hit) => !hit.crit)
		expect(hits.length).toBeGreaterThan(60)
		expect(crits.length / hits.length).toBeGreaterThan(0.12)
		expect(crits.length / hits.length).toBeLessThan(0.4)
		expect(crits[0].amount).toBeCloseTo(plain[0].amount * 1.75)
		expect(shown).toBe(crits.length)
	})

	it('nobody strikes critically without a chance to', async () => {
		const { world, a, b } = await duel('soldier', 'dummy')
		let crits = 0
		world.events.on(damaged, ({ crit }) => crit && crits++)
		order(world, [a], { type: 'attack', target: b.id })
		run(world, 30)
		expect(crits).toBe(0)
	})
})

describe('life steal and omnivamp', () => {
	it('life steal gives back a part of the damage of attacks', async () => {
		const { world, a, b } = await duel('hero', 'soldier')
		give(world, a, 'vampiricBlade')
		a.health = 200
		a.retype({ ...a.def, stats: { ...a.def.stats, healthRegen: 0 } })
		const healed: number[] = []
		const dealt: number[] = []
		world.events.on(healedEvent, ({ target, amount }) => target === a && healed.push(amount))
		world.events.on(damaged, ({ amount }) => dealt.push(amount))
		order(world, [a], { type: 'attack', target: b.id })
		run(world, 3, () => dealt.length > 0)
		expect(dealt[0]).toBeCloseTo((HERO.attackDamage + 8) * (100 / (100 + SOLDIER.armor)))
		expect(healed[0]).toBeCloseTo(dealt[0] * 0.15)
		expect(a.health).toBeCloseTo(200 + dealt[0] * 0.15)
	})

	it('life steal does nothing for abilities, omnivamp does', async () => {
		const { world, a, b } = await duel('mage', 'soldier')
		heroOf(a)!.points = 3
		world.issue({ type: 'learn', player: PLAYER, entity: a.id, ability: 'frostBolt' })
		world.step()
		a.retype({ ...a.def, stats: { ...a.def.stats, healthRegen: 0 } })
		give(world, a, 'vampiricBlade')
		a.health = 200
		const cast = () => {
			world.issue({ type: 'cast', player: PLAYER, entities: [a.id], ability: 'frostBolt', target: b.id })
			run(world, 1, () => a.orders.length === 0 && world.tick > 3)
			// before it goes on with its staff
			standDown(world, [a])
			world.step()
		}
		cast()
		expect(b.health).toBe(SOLDIER.health - 80)
		expect(a.health).toBe(200)

		give(world, a, 'voidShard')
		a.abilities.find((ability) => ability.id === 'frostBolt')!.cooldown = 0
		cast()
		// the shard adds 25 ability power, of which the bolt takes 60%
		const dealt = 80 + 25 * 0.6
		expect(b.health).toBeCloseTo(SOLDIER.health - 80 - dealt)
		expect(a.health).toBeCloseTo(200 + dealt * 0.08)
	})
})

describe('abilities', () => {
	it('grow with ability power, as far as they say', async () => {
		const { world, a, b } = await duel('mage', 'hero')
		a.abilities.find((ability) => ability.id === 'frostBolt')!.level = 1
		give(world, a, 'arcaneTome')
		const hits: number[] = []
		world.events.on(damaged, ({ amount }) => hits.push(amount))
		world.issue({ type: 'cast', player: PLAYER, entities: [a.id], ability: 'frostBolt', target: b.id })
		run(world, 1, () => hits.length > 0)
		// 40 ability power, 60% of it, against the magic resist of a hero
		expect(hits[0]).toBeCloseTo((80 + 40 * 0.6) * (100 / (100 + HERO.magicResist)))
	})

	it('are ready sooner with ability haste', async () => {
		const { world, a, b } = await duel('mage', 'hero')
		const bolt = a.abilities.find((ability) => ability.id === 'frostBolt')!
		bolt.level = 1
		world.issue({ type: 'cast', player: PLAYER, entities: [a.id], ability: 'frostBolt', target: b.id })
		run(world, 1, () => bolt.cooldown > 0)
		expect(bolt.cooldown).toBeCloseTo(8, 1)

		bolt.cooldown = 0
		a.mana = 200
		give(world, a, 'arcaneTome')
		world.issue({ type: 'cast', player: PLAYER, entities: [a.id], ability: 'frostBolt', target: b.id })
		run(world, 1, () => bolt.cooldown > 0)
		expect(bolt.cooldown).toBeCloseTo((8 * 100) / 115, 1)
	})

	it('heal for more with heal and shield power', async () => {
		const world = await testWorld()
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
		const friend = world.spawn('soldier', PLAYER, { x: 23, z: 20 })
		hero.abilities.find((ability) => ability.id === 'heal')!.level = 1
		give(world, hero, 'arcaneTome')
		friend.health = 50
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [hero.id], ability: 'heal', target: friend.id })
		run(world, 2)
		// 100 (it takes nothing from ability power), and a tenth more
		expect(friend.health).toBeCloseTo(50 + 100 * 1.1)
	})
})

describe('shields', () => {
	it('take the damage in place of the unit, until they are used up or run out', async () => {
		const { world, a, b } = await duel('sorceress', 'soldier')
		const friend = world.spawn('soldier', PLAYER, { x: 20, z: 23 })
		standDown(world, [friend])
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [a.id], ability: 'manaShield', target: friend.id })
		run(world, 1)
		expect(shieldOf(friend)).toBe(90)
		const session = new LocalSession(world, PLAYER)
		expect(session.snapshot().entities.find((entity) => entity.id === friend.id)?.shield).toBe(90)

		world.damage(friend, 50, b, { damageType: 'true' })
		expect(shieldOf(friend)).toBe(40)
		expect(friend.health).toBe(SOLDIER.health)
		world.damage(friend, 50, b, { damageType: 'true' })
		expect(shieldOf(friend)).toBe(0)
		expect(friend.health).toBe(SOLDIER.health - 10)

		a.mana = 200
		a.abilities.find((ability) => ability.id === 'manaShield')!.cooldown = 0
		world.issue({ type: 'cast', player: PLAYER, entities: [a.id], ability: 'manaShield', target: friend.id })
		run(world, 7)
		expect(shieldOf(friend)).toBe(90)
		run(world, 9)
		expect(shieldOf(friend)).toBe(0)
		expect(friend.health).toBe(SOLDIER.health - 10)
	})
})

describe('tenacity and slow resist', () => {
	it('tenacity cuts stuns and slows short, and leaves what helps alone', async () => {
		const { world, a, b } = await duel('hero', 'soldier')
		applyBuff(world, b, 'stunned', 2, a)
		applyBuff(world, a, 'stunned', 2, b)
		give(world, a, 'wardensPlate')
		applyBuff(world, a, 'slow', undefined, b)
		applyBuff(world, a, 'innerFire', undefined, b)
		const left = (entity: typeof a, id: string) => entity.buffs.find((buff) => buff.id === id)!.remaining
		expect(left(b, 'stunned')).toBe(2)
		// the plate came after the stun
		expect(left(a, 'stunned')).toBe(2)
		expect(left(a, 'slow')).toBeCloseTo(15 * 0.75)
		expect(left(a, 'innerFire')).toBe(30)
	})

	it('slow resist weakens slows, and only those', async () => {
		const { world, a } = await duel('hero', 'soldier')
		applyBuff(world, a, 'slow')
		expect(statsOf(world, a).moveSpeed).toBeCloseTo(HERO.moveSpeed * 0.5)
		give(world, a, 'wardensPlate')
		expect(statsOf(world, a).moveSpeed).toBeCloseTo(HERO.moveSpeed * (1 - 0.5 * 0.7))
		give(world, a, 'boots')
		expect(statsOf(world, a).moveSpeed).toBeCloseTo(HERO.moveSpeed * 1.2 * (1 - 0.5 * 0.7))
		run(world, 0.2)
		expect(a.get(moving)!.speed).toBeCloseTo(HERO.moveSpeed * 1.2 * (1 - 0.5 * 0.7))
	})
})

describe('stats', () => {
	it('of heroes grow with every level', async () => {
		const world = await testWorld()
		const mage = world.spawn('mage', PLAYER, { x: 20, z: 20 })
		const base = baseStats(mage.def, world.registry)
		expect(statsOf(world, mage)).toEqual(base)
		grantXp(world, mage, 900)
		expect(heroOf(mage)!.level).toBe(4)
		const now = statsOf(world, mage)
		const growth = mage.def.hero!.growth
		expect(now.health).toBe(MAGE.health + 3 * growth.stats!.health!)
		expect(now.mana).toBe(MAGE.mana + 3 * growth.stats!.mana!)
		expect(now.attackDamage).toBeCloseTo(MAGE.attackDamage + 3 * growth.stats!.attackDamage!)
		expect(now.attackSpeed).toBeCloseTo(MAGE.attackSpeed * (1 + 3 * growth.percent!.attackSpeed!))
		expect(mage.maxHealth).toBe(now.health)
		expect(mage.health).toBe(now.health)
	})

	it('parts from different places add up, and come on top of everything that is added', async () => {
		const world = await testWorld()
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
		world.registry.items.define({ id: 'a', name: 'A', cost: { gold: 0 }, bonus: { stats: { attackDamage: 11 }, percent: { attackDamage: 0.1 } } })
		world.registry.buffs.define({ id: 'b', name: 'B', percent: { attackDamage: [0.2, 0.4] } })
		give(world, hero, 'a')
		applyBuff(world, hero, 'b', undefined, hero, 2)
		expect(statsOf(world, hero).attackDamage).toBeCloseTo((HERO.attackDamage + 11) * 1.5)
	})

	it('are told to whoever sees the unit, as far as they are not what its type says', async () => {
		const { world, a, b } = await duel('hero', 'soldier')
		const theirs = new LocalSession(world, ENEMY)
		const seen = () => theirs.snapshot().entities.find((entity) => entity.id === a.id)!
		expect(b.alive).toBe(true)
		expect(seen().stats).toBeUndefined()
		give(world, a, 'ring')
		expect(seen().stats).toEqual({ armor: HERO.armor + 12 })
		give(world, a, 'gauntlets')
		expect(seen().stats).toEqual({ armor: HERO.armor + 12, health: HERO.health + 75, attackDamage: HERO.attackDamage + 3 })
		expect(seen().maxHealth).toBe(HERO.health + 75)
	})
})

describe('stats cache', () => {
	it('hands out the same stats until something they come from changes', async () => {
		const world = await testWorld()
		world.registry.buffs.define({ id: 'testArmor', name: 'Test armor', stats: { armor: 5 }, maxStacks: 3 })
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const hero = world.spawn('hero', PLAYER, { x: 14, z: 10 })

		// nothing changed: the very same object, nothing added up again
		const first = statsOf(world, soldier)
		expect(statsOf(world, soldier)).toBe(first)

		applyBuff(world, soldier, 'testArmor')
		const buffed = statsOf(world, soldier)
		expect(buffed.armor).toBe(first.armor + 5)
		expect(statsOf(world, soldier)).toBe(buffed)

		// the level of a buff is part of what the stats come from, even when the buff stays
		soldier.buffs[0].level = 2
		expect(statsOf(world, soldier)).not.toBe(buffed)

		soldier.clearBuffs()
		expect(statsOf(world, soldier).armor).toBe(first.armor)

		world.player(PLAYER).setUpgrade('armour', 1)
		expect(statsOf(world, soldier).armor).toBe(first.armor + 10)

		const before = statsOf(world, hero)
		giveItem(world, hero, createItem(world, 'ring'))
		expect(statsOf(world, hero).armor).toBe(before.armor + 12)
		// an item swapped for another in the same slot
		slotsOf(hero)![0] = createItem(world, 'gauntlets')
		expect(statsOf(world, hero).armor).toBe(before.armor)
		expect(statsOf(world, hero).attackDamage).toBe(before.attackDamage + 3)

		const level = statsOf(world, hero)
		grantXp(world, hero, 10_000)
		expect(statsOf(world, hero).health).toBeGreaterThan(level.health)
	})

	it('changes with the time of day', async () => {
		const world = await testWorld()
		world.registry.day = { length: 480, start: 12, dawn: 6, dusk: 18 }
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.clock.setHour(12)
		const day = statsOf(world, soldier).sight
		world.clock.setHour(0)
		expect(statsOf(world, soldier).sight).toBeLessThan(day)
	})
})
