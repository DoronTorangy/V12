/**
 * Escape hatch II (E2E-PLAN AB2): one hook where any effect reaches any target (`beforeEffect`, cancellable for that
 * target alone) and one after (`effectLanded`). Blademistress's Spell Shield, Seamstress's Hallowed Mist and Harpooner's Drowning Cross
 * each one rule of the game's
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	defineEffect,
	defineHook,
	dist,
	effectTargets,
	type Entity,
	hasBuff,
	mayReach,
	missileRemoved,
	removeBuff,
	removeMissile,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** A game's own effect that swaps places with its target, asking the game first */
		hookSwap: object
	}
}

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[]): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 500, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 14,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

const buffs: BuffDef[] = [
	{ id: 'spellShield', name: 'Spell Shield', duration: 10 },
	{ id: 'mist', name: 'Hallowed Mist', duration: 10 }
]

const swap = defineEffect({
	type: 'hookSwap',
	run: (context, effect) => {
		const { world, caster, target } = context
		if (!target || !mayReach(context, effect, target)) return
		const here = { x: caster.pos.x, z: caster.pos.z }
		world.place(caster, target.pos)
		world.place(target, here)
	}
})

const abilities: AbilityDef[] = [
	{
		id: 'bolt',
		name: 'Bolt',
		target: 'direction',
		range: 12,
		effects: [{ type: 'missile', speed: 20, distance: 12, radius: 0.6, pierce: false, effects: [{ type: 'damage', amount: 50, damageType: 'true' }] }]
	},
	{ id: 'nova', name: 'Nova', target: 'point', range: 20, effects: [{ type: 'damage', amount: 40, radius: 1.5, damageType: 'true' }] },
	{ id: 'hook', name: 'Hook', target: 'unit', range: 20, targets: { enemies: true }, effects: [{ type: 'pull', seconds: 0.3 }] },
	{ id: 'swap', name: 'Swap', target: 'unit', range: 20, targets: { enemies: true }, effects: [{ type: 'hookSwap' }] },
	// Harpooner's R: what is left below the threshold once it lands is executed (`effectLanded`)
	{
		id: 'deathFromBelow',
		name: 'Drowning Cross',
		target: 'point',
		range: 20,
		effects: [{ type: 'damage', amount: 100, radius: 2, damageType: 'true' }]
	}
]

const game: Rules = {
	id: 'effectHook',
	name: 'Effect hook',
	units: [unit('champion', ['bolt', 'nova', 'hook', 'swap', 'deathFromBelow']), unit('dummy', [])],
	abilities,
	buffs,
	effects: [swap]
}

/** Blademistress's E: the first enemy effect that would reach her is parried, the shield spent, a missile eaten */
const spellShield = defineHook({
	hook: 'beforeEffect',
	id: 'test.spellShield',
	run(world, event) {
		const { caster, target, missile } = event
		if (!hasBuff(target, 'spellShield') || !world.areEnemies(caster.owner, target.owner)) return
		event.cancel()
		removeBuff(world, target, 'spellShield')
		if (missile) removeMissile(world, missile)
	}
})

/** Seamstress's W: in the mist, she cannot be reached from more than 3 away */
const mist = defineHook({
	hook: 'beforeEffect',
	id: 'test.mist',
	run(world, event) {
		const { caster, target } = event
		if (hasBuff(target, 'mist') && world.areEnemies(caster.owner, target.owner) && dist(caster.pos, target.pos) > 3) event.cancel()
	}
})

/** Harpooner's R: below 150 health once it landed, executed */
const execute = defineHook({
	hook: 'effectLanded',
	id: 'test.execute',
	run(world, { ability, effect, target, caster }) {
		if (ability.id !== 'deathFromBelow' || effect.type !== 'damage' || !target.alive || target.health >= 150) return
		world.damage(target, target.health, caster, { damageType: 'true', ability: ability.id })
	}
})

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(): Promise<World> {
	const world = await testWorld(game, { size: 64 })
	worlds.push(world)
	return world
}

const cast = (world: World, caster: Entity, ability: string, aim: { point?: Vec2; target?: Entity }) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		target: aim.target?.id,
		point: aim.point ?? (aim.target ? { x: aim.target.pos.x, z: aim.target.pos.z } : undefined)
	})

describe("Blademistress's Spell Shield: one effect parried, a missile eaten", () => {
	it('the first bolt is eaten and hurts nobody, the shield spent; the second lands', async () => {
		const world = await made()
		world.hooks.add(spellShield)
		const blademistress = world.spawn('dummy', PLAYER, { x: 10, z: 30 })
		const enemy = world.spawn('champion', ENEMY, { x: 18, z: 30 })
		world.step()
		applyBuff(world, blademistress, 'spellShield')
		const removed: number[] = []
		world.events.on(missileRemoved, (missile) => void removed.push(missile.id))
		cast(world, enemy, 'bolt', { point: { x: 10, z: 30 } })
		run(world, 1)
		expect(removed).toHaveLength(1)
		expect(blademistress.health).toBe(blademistress.maxHealth)
		expect(hasBuff(blademistress, 'spellShield')).toBe(false)
		world.get(enemy.id)!.abilities.find((state) => state.id === 'bolt')!.cooldown = 0
		cast(world, enemy, 'bolt', { point: { x: 10, z: 30 } })
		run(world, 1)
		expect(blademistress.maxHealth - blademistress.health).toBe(50)
	})

	it('an area parried for her alone: the one beside her is hurt', async () => {
		const world = await made()
		world.hooks.add(spellShield)
		const blademistress = world.spawn('dummy', PLAYER, { x: 10, z: 30 })
		const beside = world.spawn('dummy', PLAYER, { x: 11, z: 30 })
		const enemy = world.spawn('champion', ENEMY, { x: 18, z: 30 })
		world.step()
		applyBuff(world, blademistress, 'spellShield')
		cast(world, enemy, 'nova', { point: { x: 10.5, z: 30 } })
		run(world, 0.5, () => beside.health < beside.maxHealth)
		expect(beside.maxHealth - beside.health).toBe(40)
		expect(blademistress.health).toBe(blademistress.maxHealth)
	})
})

describe("Seamstress's Hallowed Mist: out of reach from outside it", () => {
	it('a nova, a pull and a game effect from afar do not reach her; from up close they do', async () => {
		const world = await made()
		world.hooks.add(mist)
		const seamstress = world.spawn('dummy', PLAYER, { x: 10, z: 30 })
		const far = world.spawn('champion', ENEMY, { x: 18, z: 30 })
		world.step()
		applyBuff(world, seamstress, 'mist')
		cast(world, far, 'nova', { point: { x: 10, z: 30 } })
		run(world, 0.5)
		expect(seamstress.health).toBe(seamstress.maxHealth)
		cast(world, far, 'hook', { target: seamstress })
		run(world, 0.8)
		expect(seamstress.pos.x).toBeCloseTo(10, 1)
		cast(world, far, 'swap', { target: seamstress })
		run(world, 0.5)
		expect(seamstress.pos.x).toBeCloseTo(10, 1)

		const near = world.spawn('champion', ENEMY, { x: 12, z: 30 })
		world.step()
		cast(world, near, 'nova', { point: { x: 10, z: 30 } })
		run(world, 0.5, () => seamstress.health < seamstress.maxHealth)
		expect(seamstress.maxHealth - seamstress.health).toBe(40)
	})
})

describe("Harpooner's Drowning Cross: an execute once it landed", () => {
	it('what is left below 150 dies, the rest are only hurt, all in his name', async () => {
		const world = await made()
		world.hooks.add(execute)
		const harpooner = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const low = world.spawn('dummy', ENEMY, { x: 16, z: 30 })
		const high = world.spawn('dummy', ENEMY, { x: 16.5, z: 30.5 })
		world.step()
		low.health = 240
		cast(world, harpooner, 'deathFromBelow', { point: { x: 16, z: 30 } })
		run(world, 0.5, () => !low.alive)
		expect(low.alive).toBe(false)
		expect(high.maxHealth - high.health).toBe(100)
		expect(high.alive).toBe(true)
	})
})

describe('who is asked, and when', () => {
	it('each target once for each effect, a missile its hit and then its effects, and only with a handler there', async () => {
		const world = await made()
		const asked: string[] = []
		const landed: string[] = []
		const champion = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const a = world.spawn('dummy', ENEMY, { x: 16, z: 30 })
		world.spawn('dummy', ENEMY, { x: 16.5, z: 30.5 })
		world.step()
		const context = { world, caster: champion, ability: world.registry.ability('nova'), level: 1, point: { x: 16, z: 30 } }
		// no handler: nothing is asked or told
		expect(effectTargets(context, { type: 'damage', radius: 2 }, 'enemies')).toHaveLength(2)
		world.hooks.add(defineHook({ hook: 'beforeEffect', id: 'test.asked', run: (_world, e) => void asked.push(`${e.effect.type} ${e.target.id}`) }))
		world.hooks.add(defineHook({ hook: 'effectLanded', id: 'test.landed', run: (_world, e) => void landed.push(`${e.effect.type} ${e.target.id}`) }))
		cast(world, champion, 'bolt', { point: { x: 16, z: 30 } })
		run(world, 1)
		expect(asked).toEqual([`missile ${a.id}`, `damage ${a.id}`])
		expect(landed).toEqual([`damage ${a.id}`])
	})

	it('comes out the same twice and from a save with the shield up and a bolt in the air', async () => {
		const rules: Rules = { ...game, hooks: [spellShield] }
		const make = async () => {
			const world = await testWorld(rules, { size: 64 })
			worlds.push(world)
			const blademistress = world.spawn('dummy', PLAYER, { x: 10, z: 30 })
			const enemy = world.spawn('champion', ENEMY, { x: 18, z: 30 })
			world.step()
			applyBuff(world, blademistress, 'spellShield')
			cast(world, enemy, 'bolt', { point: { x: 10, z: 30 } })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})
