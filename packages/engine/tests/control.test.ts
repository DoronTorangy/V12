/**
 * Crowd control that takes orders (E2E-PLAN AB5): a buff's `control` (`fear`, `charm`, `taunt`, or code) steers its
 * carrier in place of its orders, which wait and go on after, every new one refused meanwhile; `suppress`, `grounded`,
 * `unstoppable`, the `cleanse` effect; Sleep and a polymorph from what was there. Famous abilities written as data
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	checkRules,
	controlled,
	editableFields,
	effectFields,
	type Entity,
	hasBuff,
	isControlled,
	isStunned,
	mobaStatsPack,
	moveTo,
	moving,
	notReady,
	type Rules,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 50, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4, armor: 0, tenacity: 0.5 },
	sight: 14,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 0 }],
	abilities,
	...extra
})

const buffs: BuffDef[] = [
	// Scarecrow' Terrify, Vixen's Charm, Armadillo' Goading Taunt
	{ id: 'terrify', name: 'Terrify', harmful: true, duration: 1.5, control: 'fear' },
	{ id: 'charm', name: 'Charm', harmful: true, duration: 1.5, control: 'charm' },
	{ id: 'taunt', name: 'Goading Taunt', harmful: true, duration: 2.5, control: 'taunt' },
	// Voidseer's Void Grasp: held, whatever tenacity and cleanses say
	{ id: 'nether-grasp', name: 'Void Grasp', harmful: true, duration: 2.5, suppress: true },
	// a stun and a slow tenacity cuts short and a cleanse takes off; being thrown up, which it does not
	{ id: 'stunned', name: 'Stunned', harmful: true, duration: 2, stun: true },
	{ id: 'slowed', name: 'Slowed', harmful: true, duration: 2, percent: { moveSpeed: -0.5 } },
	{ id: 'tossed', name: 'Tossed', harmful: true, duration: 2, airborne: true },
	{ id: 'blessed', name: 'Blessed', duration: 5, stats: { armor: 10 } },
	// Sleep (AB7's break) and Hex: no attacks, no casts, slow (its look is the screen's: AB19)
	{ id: 'sleep', name: 'Sleep', harmful: true, duration: 10, stun: true, breaksOn: ['damage'] },
	{ id: 'hex', name: 'Hex', harmful: true, duration: 3, disarm: true, silence: true, percent: { moveSpeed: -0.4 } },
	// Alchemist's Glue Pool
	{ id: 'adhesive', name: 'Glue Pool', harmful: true, duration: 2, grounded: true },
	// Berserker's Ragnarok
	{ id: 'ragnarok', name: 'Ragnarok', duration: 3, unstoppable: true },
	// a control in code: it walks to the middle of the map, whoever put it on
	{
		id: 'beckoned',
		name: 'Beckoned',
		harmful: true,
		duration: 2,
		control: (world, carrier) => {
			if (!isMovingTo(carrier, MIDDLE)) moveTo(world, carrier, MIDDLE)
		}
	}
]

const MIDDLE = { x: 32, z: 32 }

/** On its way to this very point */
const isMovingTo = (entity: Entity, point: { x: number; z: number }) => {
	const m = entity.get(moving)
	return !!m && m.status === 'moving' && m.goal.x === point.x && m.goal.z === point.z
}

const abilities: AbilityDef[] = [
	{ id: 'terrify', name: 'Terrify', target: 'unit', range: 10, targets: { enemies: true }, effects: [{ type: 'buff', buff: 'terrify' }] },
	{ id: 'charm', name: 'Charm', target: 'unit', range: 10, targets: { enemies: true }, effects: [{ type: 'buff', buff: 'charm' }] },
	{ id: 'taunt', name: 'Goading Taunt', target: 'none', effects: [{ type: 'buff', buff: 'taunt', radius: 4 }] },
	{ id: 'scurvy', name: 'Remove Scurvy', target: 'none', effects: [{ type: 'cleanse', on: 'caster' }] },
	// a cleanse of allies around, for one who cannot cast it themselves for what holds them
	{ id: 'purify', name: 'Purify', target: 'none', effects: [{ type: 'cleanse', radius: 4 }] },
	{ id: 'hop', name: 'Hop', target: 'point', range: 8, effects: [{ type: 'dash', distance: 5 }] },
	{ id: 'flash', name: 'Flash', target: 'point', range: 8, effects: [{ type: 'blink', distance: 4 }] },
	{ id: 'shove', name: 'Shove', target: 'none', effects: [{ type: 'knockback', distance: 4, radius: 4 }] },
	{ id: 'slap', name: 'Slap', target: 'none', effects: [{ type: 'damage', amount: 1, radius: 4, damageType: 'true' }] }
]

const game: Rules = {
	id: 'control',
	name: 'Control',
	units: [unit('hero', abilities.map((ability) => ability.id)), unit('dummy', abilities.map((ability) => ability.id))],
	abilities,
	buffs,
	packs: [mobaStatsPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(rules = game): Promise<World> {
	const world = await testWorld(rules, { size: 64 })
	worlds.push(world)
	return world
}

const order = (world: World, entity: Entity, init: { type: string; target?: number; point?: { x: number; z: number } }) =>
	world.issue({ type: 'order', player: entity.owner, entities: [entity.id], order: init })

const cast = (world: World, caster: Entity, ability: string, at?: Entity | { x: number; z: number }) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		target: at && 'id' in at ? at.id : undefined,
		point: at ? ('pos' in at ? { x: at.pos.x, z: at.pos.z } : at) : { x: caster.pos.x, z: caster.pos.z }
	})

const gap = (a: Entity, b: Entity) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)

describe('controls that take orders', () => {
	it("Scarecrow' Terrify: it runs away, refuses a new order, and walks on to where it was going after", async () => {
		const world = await made()
		const fiddle = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const victim = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		world.step()
		order(world, victim, { type: 'move', point: { x: 24, z: 44 } })
		world.step()
		cast(world, fiddle, 'terrify', victim)
		run(world, 0.3, () => hasBuff(victim, 'terrify'))
		expect(isControlled(world, victim)).toBe(true)
		const startGap = gap(fiddle, victim)
		order(world, victim, { type: 'move', point: { x: 10, z: 10 } })
		expect(victim.orders.map((each) => each.init.point)).toEqual([{ x: 24, z: 44 }])
		run(world, 0.5)
		expect(gap(fiddle, victim)).toBeGreaterThan(startGap + 1.2)
		expect(victim.get(controlled)).toEqual({ buff: 'terrify', source: fiddle.id })
		// tenacity's half: three quarters of a second rather than one and a half
		run(world, 0.4)
		expect(hasBuff(victim, 'terrify')).toBe(false)
		run(world, 6, () => Math.hypot(victim.pos.x - 24, victim.pos.z - 44) < 1)
		expect(Math.hypot(victim.pos.x - 24, victim.pos.z - 44)).toBeLessThan(1)
		expect(victim.get(controlled)).toBeUndefined()
	})

	it("Vixen's Charm: it walks to her", async () => {
		const world = await made()
		const vixen = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const victim = world.spawn('dummy', ENEMY, { x: 28, z: 30 })
		world.step()
		applyBuff(world, victim, 'charm', 3, vixen)
		const before = gap(vixen, victim)
		run(world, 1.4)
		expect(gap(vixen, victim)).toBeLessThan(before - 4)
	})

	it("Armadillo' Goading Taunt: those around attack him, and no order of theirs is taken", async () => {
		const world = await made()
		const armadillo = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const near = world.spawn('dummy', ENEMY, { x: 22, z: 30 })
		const other = world.spawn('dummy', PLAYER, { x: 22, z: 34 })
		world.step()
		cast(world, armadillo, 'taunt')
		run(world, 0.3, () => hasBuff(near, 'taunt'))
		order(world, near, { type: 'attack', target: other.id })
		run(world, 1.2)
		expect(near.orders).toHaveLength(0)
		expect(armadillo.health).toBeLessThan(armadillo.maxHealth)
		expect(other.health).toBe(other.maxHealth)
	})

	it('a control in code steers its carrier itself', async () => {
		const world = await made()
		const victim = world.spawn('dummy', ENEMY, { x: 20, z: 30 })
		world.step()
		applyBuff(world, victim, 'beckoned')
		run(world, 0.9)
		expect(victim.pos.x).toBeGreaterThan(22)
	})
})

describe('the rest of crowd control', () => {
	it("Void Grasp: held as by a stun, tenacity does not shorten it, a cleanse does not take it off", async () => {
		const world = await made()
		const voidseer = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const victim = world.spawn('dummy', ENEMY, { x: 22, z: 30 })
		world.step()
		applyBuff(world, victim, 'nether-grasp', undefined, voidseer)
		applyBuff(world, victim, 'stunned', undefined, voidseer)
		expect(victim.buffs.find((buff) => buff.id === 'nether-grasp')!.remaining).toBe(2.5)
		expect(victim.buffs.find((buff) => buff.id === 'stunned')!.remaining).toBe(1)
		expect(isStunned(world, victim)).toBe(true)
		const priest = world.spawn('hero', ENEMY, { x: 23, z: 31 })
		world.step()
		cast(world, priest, 'purify')
		world.step()
		expect(hasBuff(victim, 'stunned')).toBe(false)
		expect(hasBuff(victim, 'nether-grasp')).toBe(true)
	})

	it('a cleanse: off with stuns, slows, fear, hexes and glue, not with what throws up or suppresses, nor what is good', async () => {
		const world = await made()
		const pirate = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const enemy = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		const ally = world.spawn('hero', PLAYER, { x: 18, z: 30 })
		world.step()
		applyBuff(world, pirate, 'stunned', 5, enemy)
		cast(world, pirate, 'scurvy')
		world.step()
		expect(hasBuff(pirate, 'stunned')).toBe(true)
		for (const buff of ['slowed', 'terrify', 'tossed', 'blessed', 'hex', 'adhesive']) applyBuff(world, pirate, buff, 5, enemy)
		cast(world, ally, 'purify')
		world.step()
		expect(pirate.buffs.map((buff) => buff.id).sort()).toEqual(['blessed', 'tossed'])
	})

	it('Sleep: out cold until hurt; Hex: neither attacks nor casts', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const sheep = world.spawn('dummy', ENEMY, { x: 21.2, z: 30 })
		world.step()
		applyBuff(world, sheep, 'sleep', undefined, caster)
		expect(isStunned(world, sheep)).toBe(true)
		world.damage(sheep, 1, caster, { damageType: 'true' })
		expect(isStunned(world, sheep)).toBe(false)
		applyBuff(world, sheep, 'hex', undefined, caster)
		expect(notReady(world, sheep, world.registry.ability('slap'))?.key).toBe('silenced')
		order(world, sheep, { type: 'attack', target: caster.id })
		run(world, 2)
		expect(caster.health).toBe(caster.maxHealth)
	})

	it("Glue Pool: no dash nor blink of its own, the player told", async () => {
		const world = await made()
		const alchemist = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const stuck = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		world.step()
		applyBuff(world, stuck, 'adhesive', undefined, alchemist)
		expect(notReady(world, stuck, world.registry.ability('hop'))?.key).toBe('grounded')
		expect(notReady(world, stuck, world.registry.ability('flash'))?.key).toBe('grounded')
		expect(notReady(world, stuck, world.registry.ability('slap'))).toBeUndefined()
		cast(world, stuck, 'flash', { x: 28, z: 30 })
		run(world, 0.5)
		expect(stuck.pos.x).toBeCloseTo(24, 1)
		run(world, 2, () => !hasBuff(stuck, 'adhesive'))
		cast(world, stuck, 'flash', { x: 28, z: 30 })
		run(world, 0.5)
		expect(stuck.pos.x).toBeGreaterThan(27)
	})

	it("Ragnarok: what holds a unit up does nothing to Berserker, neither thrown nor feared; a slow still slows", async () => {
		const world = await made()
		const berserker = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const enemy = world.spawn('hero', ENEMY, { x: 22, z: 30 })
		world.step()
		applyBuff(world, berserker, 'stunned', undefined, enemy)
		applyBuff(world, berserker, 'ragnarok', undefined, berserker)
		expect(isStunned(world, berserker)).toBe(false)
		applyBuff(world, berserker, 'terrify', undefined, enemy)
		applyBuff(world, berserker, 'slowed', undefined, enemy)
		expect(hasBuff(berserker, 'terrify')).toBe(false)
		expect(hasBuff(berserker, 'slowed')).toBe(true)
		cast(world, enemy, 'shove')
		run(world, 0.5)
		expect(berserker.pos.x).toBeCloseTo(20, 1)
	})
})

describe('the same every time', () => {
	it('comes out the same twice and from a save in the middle of a fear and a taunt', async () => {
		const make = async () => {
			const world = await made()
			const fiddle = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			const victim = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
			const armadillo = world.spawn('hero', ENEMY, { x: 18, z: 34 })
			world.step()
			order(world, victim, { type: 'move', point: { x: 24, z: 44 } })
			cast(world, fiddle, 'terrify', victim)
			cast(world, armadillo, 'taunt')
			return world
		}
		const report = await checkDeterminism(make, { ticks: 120, from: 15, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the rules and the Data panel', () => {
	it('checkRules names a control that is none; the Data panel offers a buff its controls', () => {
		const odd: Rules = { ...game, buffs: [...buffs, { id: 'odd', name: 'Odd', control: 'feer' as never }] }
		expect(checkRules(odd).map((problem) => problem.where)).toContain('buffs.odd.control')
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
		const fields = editableFields({ editable: 'all' }, 'buffs', buffs[0])
		expect(fields.find((field) => field.path === 'control')).toMatchObject({ kind: 'choice', options: ['fear', 'charm', 'taunt'] })
		expect(fields.map((field) => field.path)).toEqual(expect.arrayContaining(['suppress', 'grounded', 'unstoppable']))
		expect(effectFields(game, 'cleanse').map((field) => field.path)).toEqual(expect.arrayContaining(['radius', 'affects', 'on']))
	})
})
