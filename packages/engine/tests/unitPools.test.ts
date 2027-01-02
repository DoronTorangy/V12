/**
 * Unit resources (E2E-PLAN AB14), the resources pack (`resourcesPack`): Shadowblade's energy (back each second, what her
 * abilities cost), Barbarian's fury (from his attacks, decaying when he stops, spent whole by his heal), Tinkerer's heat
 * (from his casts, the danger zone kept on, overheating and emptied after), Virtuoso's four shots and the reload, Windblade's flow
 * from walking, Voidwalker's Voidstep whose cost doubles by its stacks, and Immolation, which burns mana until there is none
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type BuffDef,
	changePool,
	checkRules,
	editableFields,
	effectFields,
	type Entity,
	hasBuff,
	heroesPack,
	poolOf,
	pools,
	resourcesPack,
	respawnPack,
	reviveHero,
	type Rules,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 2000, mana: 0, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 16,
	attacks: [{ damagePoint: 0.1, acquisitionRange: 0 }],
	...more
})

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

const units: UnitTypeDef[] = [
	unit('shadowblade', { abilities: ['fiveStrike'], pools: { energy: { name: 'Energy', color: '#e8d23c', max: 200, regen: 10 } } }),
	unit('barbarian', {
		abilities: ['battleFury', 'bloodlust'],
		pools: { fury: { name: 'Fury', color: '#d23c3c', max: 100, start: 0, decay: 5, idle: 8 } }
	}),
	unit('tinkerer', {
		abilities: ['flamespitter'],
		pools: {
			heat: {
				name: 'Heat',
				max: 100,
				start: 0,
				decay: 10,
				idle: 2,
				thresholds: [
					{ at: 50, buff: 'dangerZone', kept: true },
					{ at: 100, buff: 'overheat', empties: true }
				]
			}
		}
	}),
	unit('virtuoso', {
		stats: { health: 2000, attackDamage: 10, attackSpeed: 4, attackRange: 6, moveSpeed: 4 },
		pools: { ammo: { max: 4, reload: 2.5 } },
		attackCost: { ammo: 1 }
	}),
	unit('windblade', { pools: { flow: { max: 100, start: 0, moving: 2 } } }),
	unit('voidwalker', {
		stats: { health: 2000, mana: 400, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
		abilities: ['riftwalk']
	}),
	unit('demonHunter', {
		stats: { health: 2000, mana: 30, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
		abilities: ['immolation']
	}),
	unit('dummy', { stats: { health: 100000, attackDamage: 0, attackSpeed: 1, attackRange: 0.6, moveSpeed: 0 } })
]

const abilities: AbilityDef[] = [
	// Shadowblade's Star Toss: 60 energy
	{ id: 'fiveStrike', name: 'Star Toss', target: 'none', cost: { energy: 60 }, effects: [{ ...hit(50), radius: 3 }] },
	// Barbarian's Battle Fury: 5 fury an attack that lands
	{
		id: 'battleFury',
		name: 'Battle Fury',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [{ type: 'gain', pool: 'fury', amount: 5, on: 'caster' }] }]
	},
	// Bloodlust: heals by the fury he has, and spends all of it
	{
		id: 'bloodlust',
		name: 'Bloodlust',
		target: 'none',
		cooldown: 12,
		effects: [
			{ type: 'heal', on: 'caster', amount: (context) => 30 + 2 * (context.effect ? poolOf(context.effect.caster, 'fury') : 0) },
			{ type: 'gain', pool: 'fury', on: 'caster', amount: -100 }
		]
	},
	// Tinkerer's Scorchspray: 20 heat a cast
	{ id: 'flamespitter', name: 'Scorchspray', target: 'none', gain: { heat: 20 }, effects: [{ ...hit(10), radius: 3 }] },
	// Voidwalker's Voidstep: its mana cost doubles with each stack, for a while
	{
		id: 'riftwalk',
		name: 'Voidstep',
		target: 'none',
		manaCost: 50,
		costGrowth: { buff: 'riftwalkStacks', per: 1 },
		effects: [{ type: 'buff', buff: 'riftwalkStacks', on: 'caster', stack: true }]
	},
	// Immolation: on and off, burning mana as it is on
	{ id: 'immolation', name: 'Immolation', target: 'none', effects: [{ type: 'toggle', buff: 'immolation' }] }
]

const buffs: BuffDef[] = [
	{ id: 'dangerZone', name: 'Danger Zone' },
	{ id: 'overheat', name: 'Overheated', duration: 3, silence: true },
	{ id: 'riftwalkStacks', name: 'Voidstep', duration: 10, maxStacks: 4, stacking: 'refresh' },
	{ id: 'immolation', name: 'Immolation', drain: { mana: 10 } }
]

const game: Rules = { id: 'resources', name: 'Resources', units, abilities, buffs, packs: [resourcesPack()] }

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(rules = game): Promise<World> {
	const world = await testWorld(rules, { size: 48 })
	worlds.push(world)
	return world
}

const cast = (world: World, caster: Entity, ability: string) => world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability })
const lost = (entity: Entity) => entity.maxHealth - entity.health

async function one(type: string) {
	const world = await made()
	const hero = world.spawn(type, PLAYER, { x: 20, z: 20 })
	world.step()
	return { world, hero }
}

describe('pools', () => {
	it("Shadowblade's energy: full at the start, 60 a cast, refused with less, back 10 a second", async () => {
		const { world, hero } = await one('shadowblade')
		const foe = world.spawn('dummy', ENEMY, { x: 22.5, z: 20 })
		world.step()
		expect(poolOf(hero, 'energy')).toBe(200)
		for (let i = 0; i < 3; i++) {
			cast(world, hero, 'fiveStrike')
			world.step()
		}
		world.step()
		expect(lost(foe)).toBe(150)
		expect(poolOf(hero, 'energy')).toBeLessThan(25)
		cast(world, hero, 'fiveStrike')
		world.step()
		world.step()
		expect(lost(foe)).toBe(150)
		run(world, 4)
		expect(poolOf(hero, 'energy')).toBeGreaterThan(60)
		cast(world, hero, 'fiveStrike')
		world.step()
		world.step()
		expect(lost(foe)).toBe(200)
	})

	it("Barbarian's fury: 5 an attack, decaying 8 seconds after the last, and his heal spends it all", async () => {
		const { world, hero } = await one('barbarian')
		const foe = world.spawn('dummy', ENEMY, { x: 21, z: 20 })
		order(world, [hero], { type: 'attack', target: foe.id })
		run(world, 4.05)
		const fury = poolOf(hero, 'fury')
		expect(fury).toBeGreaterThanOrEqual(15)
		order(world, [hero], { type: 'move', point: { x: 10, z: 20 } })
		run(world, 7)
		expect(poolOf(hero, 'fury')).toBe(fury)
		run(world, 2)
		expect(poolOf(hero, 'fury')).toBeLessThan(fury)
		const left = poolOf(hero, 'fury')
		world.damage(hero, 500, foe)
		const before = hero.health
		cast(world, hero, 'bloodlust')
		world.step()
		expect(hero.health - before).toBeCloseTo(30 + 2 * left, 0)
		expect(poolOf(hero, 'fury')).toBe(0)
	})

	it("Tinkerer's heat: 20 a cast, the danger zone from 50 while it lasts, overheated at 100 (silenced), then empty", async () => {
		const { world, hero } = await one('tinkerer')
		for (let i = 0; i < 3; i++) {
			cast(world, hero, 'flamespitter')
			world.step()
		}
		expect(poolOf(hero, 'heat')).toBe(60)
		expect(hasBuff(hero, 'dangerZone')).toBe(true)
		cast(world, hero, 'flamespitter')
		world.step()
		cast(world, hero, 'flamespitter')
		world.step()
		expect(poolOf(hero, 'heat')).toBe(100)
		expect(hasBuff(hero, 'overheat')).toBe(true)
		// silenced, and the heat held where it is
		cast(world, hero, 'flamespitter')
		run(world, 2.5)
		expect(poolOf(hero, 'heat')).toBe(100)
		run(world, 1)
		expect(hasBuff(hero, 'overheat')).toBe(false)
		expect(poolOf(hero, 'heat')).toBe(0)
		expect(hasBuff(hero, 'dangerZone')).toBe(false)
	})

	it('Tinkerer cools down two seconds after his last cast, the danger zone off below 50', async () => {
		const { world, hero } = await one('tinkerer')
		changePool(world, hero, 'heat', 60)
		expect(hasBuff(hero, 'dangerZone')).toBe(true)
		run(world, 1.9)
		expect(poolOf(hero, 'heat')).toBe(60)
		run(world, 1.5)
		expect(poolOf(hero, 'heat')).toBeLessThan(50)
		expect(hasBuff(hero, 'dangerZone')).toBe(false)
	})

	it("Virtuoso's four shots: no fifth until the reload, 2.5 seconds after the last", async () => {
		const { world, hero } = await one('virtuoso')
		const foe = world.spawn('dummy', ENEMY, { x: 24, z: 20 })
		order(world, [hero], { type: 'attack', target: foe.id })
		run(world, 2, () => poolOf(hero, 'ammo') === 0)
		expect(poolOf(hero, 'ammo')).toBe(0)
		run(world, 0.5)
		const after = lost(foe)
		expect(after).toBeLessThanOrEqual(40)
		run(world, 1.5)
		expect(lost(foe)).toBe(after)
		run(world, 1.5)
		expect(lost(foe)).toBeGreaterThan(after)
	})

	it("Windblade's flow: two for every cell walked", async () => {
		const { world, hero } = await one('windblade')
		order(world, [hero], { type: 'move', point: { x: 30, z: 20 } })
		run(world, 4)
		expect(poolOf(hero, 'flow')).toBeGreaterThan(18)
		expect(poolOf(hero, 'flow')).toBeLessThanOrEqual(20.5)
	})

	it("Voidwalker's Voidstep: 50 mana, then 100 with a stack, 150 with two", async () => {
		const { world, hero } = await one('voidwalker')
		const spent: number[] = []
		for (let i = 0; i < 3; i++) {
			const before = hero.mana
			cast(world, hero, 'riftwalk')
			world.step()
			spent.push(Math.round(before - hero.mana))
		}
		expect(spent).toEqual([50, 100, 150])
		// 100 left, 200 asked
		const before = hero.mana
		cast(world, hero, 'riftwalk')
		world.step()
		expect(hero.mana).toBeGreaterThanOrEqual(before)
	})

	it('Immolation: burns 10 mana a second while on, and goes off with less than a second of it', async () => {
		const { world, hero } = await one('demonHunter')
		cast(world, hero, 'immolation')
		world.step()
		expect(hasBuff(hero, 'immolation')).toBe(true)
		run(world, 1)
		expect(hero.mana).toBeLessThan(21)
		run(world, 2.5)
		expect(hasBuff(hero, 'immolation')).toBe(false)
		expect(hero.mana).toBeGreaterThan(0)
	})
})

describe('determinism, saves, the screen, the checks and the Data panel', () => {
	it('comes out the same twice and from a save with heat, fury and ammo on the way', async () => {
		const make = async () => {
			const world = await made()
			const tinkerer = world.spawn('tinkerer', PLAYER, { x: 20, z: 20 })
			const barb = world.spawn('barbarian', PLAYER, { x: 20, z: 24 })
			const virtuoso = world.spawn('virtuoso', ENEMY, { x: 24, z: 22 })
			world.spawn('windblade', ENEMY, { x: 30, z: 30 })
			world.step()
			for (let i = 0; i < 3; i++) cast(world, tinkerer, 'flamespitter')
			order(world, [barb], { type: 'attack', target: virtuoso.id })
			order(world, [virtuoso], { type: 'attack', target: barb.id })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 60, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 60, from: 25, rules: game })).toEqual({ twice: null, fromSave: null })
	})

	it("the players are told a unit's pools in whole numbers", async () => {
		const { hero } = await one('shadowblade')
		const state = hero.get(pools)!
		state.values.energy = 123.7
		expect(pools.snapshot!(state, hero, {} as never)).toEqual({ energy: 123 })
	})

	it('checkRules: a pool no unit has, a threshold buff that is none, the fields without the pack', () => {
		const problems = checkRules({
			...game,
			abilities: [...abilities, { id: 'x', name: 'X', target: 'none', cost: { mana2: 5 }, effects: [{ type: 'gain', pool: 'furry', amount: 1 }] }],
			units: [...units, unit('broken', { pools: { heat: { max: 10, thresholds: [{ at: 20, buff: 'overheet' }] } }, attackCost: { ammo: 1 } })]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'warning', where: 'abilities.x.cost.mana2' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.x.effects[0].pool' }),
				expect.objectContaining({ level: 'error', where: 'units.broken.pools.heat.thresholds[0].buff' }),
				expect.objectContaining({ level: 'warning', where: 'units.broken.pools.heat.thresholds[0].at' }),
				expect.objectContaining({ level: 'warning', where: 'units.broken.attackCost.ammo' })
			])
		)
		expect(checkRules({ ...game, packs: [] })).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ where: 'units.shadowblade.pools' }),
				expect.objectContaining({ where: 'abilities.fiveStrike.cost' }),
				expect.objectContaining({ where: 'buffs.immolation.drain' })
			])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it("the Data panel offers a unit's pools, an ability's cost and gain, and the gain effect's pool", () => {
		const tinkerer = editableFields(
			{ editable: 'all' },
			'units',
			units.find((def) => def.id === 'tinkerer')!
		)
		expect(tinkerer.map((field) => field.path)).toEqual(expect.arrayContaining(['pools.heat.max', 'pools.heat.decay', 'pools.heat.idle']))
		const shadowblade = editableFields({ editable: 'all' }, 'abilities', abilities[0])
		expect(shadowblade.find((field) => field.path === 'cost.energy')).toMatchObject({ kind: 'number' })
		const voidwalker = editableFields(
			{ editable: 'all' },
			'abilities',
			abilities.find((def) => def.id === 'riftwalk')!
		)
		expect(voidwalker.find((field) => field.path === 'costGrowth.buff')).toMatchObject({ kind: 'id', of: 'buffs' })
		expect(effectFields(game, 'gain').map((field) => field.path)).toEqual(expect.arrayContaining(['pool', 'amount']))
	})

	it('a hero who comes back to life has of each what a new one has, and none of the buffs it had for it', async () => {
		const world = await testWorld({
			...game,
			units: [
				...game.units,
				unit('knight', {
					hero: { growth: {}, learns: [] },
					pools: {
						energy: { max: 200, regen: 1 },
						heat: { max: 100, start: 0, thresholds: [{ at: 50, buff: 'dangerZone', kept: true }] }
					}
				})
			],
			packs: [...game.packs!, heroesPack(), respawnPack({ time: () => 60 })]
		})
		const knight = world.spawn('knight', PLAYER, { x: 20, z: 20 })
		world.step()
		changePool(world, knight, 'energy', -150)
		changePool(world, knight, 'heat', 80)
		expect(hasBuff(knight, 'dangerZone')).toBe(true)
		world.kill(knight)
		run(world, 1)
		reviveHero(world, knight, { x: 20, z: 20 })
		expect([poolOf(knight, 'energy'), poolOf(knight, 'heat')]).toEqual([200, 0])
		run(world, 1)
		expect(hasBuff(knight, 'dangerZone')).toBe(false)
	})
})
