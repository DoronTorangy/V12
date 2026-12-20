/**
 * Dispel and spell immunity (rts-features F6): a dispel takes what is good off enemies and what is bad off friends,
 * and hurts what spells brought; what is immune to spells is not touched by abilities but its own, unless they get through
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	avoids,
	type BuffDef,
	type Rules,
	hasBuff,
	summoned,
	targetFacts,
	targetRefusal,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const buffs: BuffDef[] = [
	{ id: 'slow', name: 'Slow', harmful: true, duration: 15, percent: { moveSpeed: -0.5 } },
	{ id: 'blessed', name: 'Blessed', duration: 30, stats: { attackDamage: 5 } },
	// immune to spells, and not taken off by a dispel
	{ id: 'immune', name: 'Immune', duration: 30, spellImmune: true, dispellable: false }
]
const abilities: AbilityDef[] = [
	{
		id: 'dispel',
		name: 'Dispel',
		target: 'point',
		range: 8,
		manaCost: 10,
		cooldown: 5,
		castTime: 0.3,
		aim: { shape: 'circle', radius: 3 },
		effects: [{ type: 'dispel', radius: 3, amount: 200 }]
	},
	{
		id: 'slow',
		name: 'Slow',
		target: 'unit',
		targets: { enemies: true },
		manaCost: 10,
		cooldown: 1,
		range: 7,
		castTime: 0.3,
		effects: [{ type: 'buff', buff: 'slow' }]
	},
	{ id: 'blast', name: 'Blast', target: 'point', manaCost: 10, cooldown: 5, range: 9, effects: [{ type: 'damage', amount: 100, radius: 3 }] }
]
const fixture = fixtureGame()
const mage: UnitTypeDef = {
	...fixture.units.find((def) => def.id === 'archer')!,
	id: 'mage',
	name: 'Mage',
	stats: { health: 100, mana: 100, attackDamage: 10, attackSpeed: 1, attackRange: 6, moveSpeed: 4 },
	abilities: ['dispel', 'slow', 'blast']
}
const game: Rules = {
	...fixture,
	units: [...fixture.units, mage],
	abilities: [...fixture.abilities!, ...abilities],
	buffs: [...fixture.buffs!, ...buffs]
}

const cast = (
	world: World,
	caster: { id: number; owner: number },
	ability: string,
	init: { point?: { x: number; z: number }; target?: number } = {}
) => world.issue({ type: 'order', player: caster.owner, entities: [caster.id], order: { type: 'cast', ability, ...init } })

describe('dispel', () => {
	it('takes the good off enemies and the bad off friends, but not what cannot be, and hurts what spells brought', async () => {
		const world = await testWorld(game)
		const mage = world.spawn('mage', PLAYER, { x: 20, z: 20 })
		const friend = world.spawn('soldier', PLAYER, { x: 24, z: 20 })
		const foe = world.spawn('soldier', ENEMY, { x: 25, z: 21 })
		const hero = world.spawn('hero', ENEMY, { x: 24, z: 22 })
		const theirs = world.spawn('soldier', ENEMY, { x: 23, z: 21 })
		theirs.set(summoned, { by: 0 })
		const ours = world.spawn('soldier', PLAYER, { x: 25, z: 19 })
		ours.set(summoned, { by: mage.id })
		applyBuff(world, friend, 'slow', 10, foe)
		applyBuff(world, friend, 'blessed', 10, mage)
		applyBuff(world, foe, 'blessed', 10, foe)
		applyBuff(world, hero, 'immune', 30, hero)
		for (const unit of [friend, foe, hero, theirs, ours]) world.issue({ type: 'stop', player: unit.owner, entities: [unit.id] })
		cast(world, mage, 'dispel', { point: { x: 24, z: 20.5 } })
		run(world, 1)
		expect(hasBuff(friend, 'slow')).toBe(false)
		expect(hasBuff(friend, 'blessed')).toBe(true)
		expect(hasBuff(foe, 'blessed')).toBe(false)
		expect(hasBuff(hero, 'immune')).toBe(true)
		// 200 to what an enemy's spells brought (it has 200), nothing to what the mage's own did
		expect(theirs.alive ? theirs.health : 0).toBeLessThanOrEqual(theirs.maxHealth - 150)
		expect(ours.health).toBe(ours.maxHealth)
	})
})

describe('spell immunity', () => {
	it('keeps abilities off a unit: as a target, and in an area, unless they get through', async () => {
		const world = await testWorld(game)
		const mage = world.spawn('mage', PLAYER, { x: 20, z: 20 })
		const hero = world.spawn('hero', ENEMY, { x: 24, z: 20 })
		applyBuff(world, hero, 'immune', 30, hero)
		world.issue({ type: 'stop', player: ENEMY, entities: [hero.id] })
		// the screen says why before it sends anything; the simulation turns the order away all the same
		expect(targetRefusal(world.registry.ability('slow'), targetFacts(world, mage, hero))?.key).toBe('targetSpellImmune')
		cast(world, mage, 'slow', { target: hero.id })
		run(world, 1)
		expect(hasBuff(hero, 'slow')).toBe(false)

		const blast = world.registry.ability('blast')
		expect(avoids(world, hero, blast)).toBe(true)
		expect(avoids(world, hero, { ...blast, piercesImmunity: true })).toBe(false)
		// gone with the buff
		run(world, 31)
		expect(avoids(world, hero, blast)).toBe(false)
	})
})
