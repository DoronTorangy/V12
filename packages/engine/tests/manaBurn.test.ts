/**
 * Mana burn (review RV95, `manaBurnPack`): the `manaBurn` effect takes mana and hurts by as much, cast or on every hit
 * (Feedback); `burnMana` in code
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, burnMana, type Rules, type UnitTypeDef, manaBurnPack } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const manaBurn: AbilityDef = {
	id: 'manaBurn',
	name: 'Mana Burn',
	target: 'unit',
	targets: { enemies: true },
	range: 8,
	cooldown: 7,
	effects: [{ type: 'manaBurn', amount: 50 }]
}
const feedback: AbilityDef = {
	id: 'feedback',
	name: 'Feedback',
	target: 'passive',
	effects: [{ type: 'onHit', effects: [{ type: 'manaBurn', amount: 8 }] }]
}
const demon: UnitTypeDef = {
	id: 'demon',
	name: 'Fiendhunter',
	kind: 'unit',
	radius: 0.5,
	sight: 10,
	stats: { health: 500, mana: 200, moveSpeed: 3 }
}
const hunter: UnitTypeDef = {
	...demon,
	id: 'hunter',
	name: 'Hunter',
	stats: { health: 500, mana: 0, attackDamage: 10, attackSpeed: 1, attackRange: 0.5, moveSpeed: 3 },
	attacks: [{ damagePoint: 0.1, acquisitionRange: 6 }]
}
const priest: UnitTypeDef = { ...demon, id: 'priest', name: 'Priest', stats: { health: 300, mana: 30, moveSpeed: 3 } }
const game: Rules = {
	id: 'burn',
	name: 'Burn',
	units: [demon, hunter, priest],
	abilities: [manaBurn, feedback],
	victory: null,
	packs: [manaBurnPack()]
}

describe('the mana burn pack', () => {
	it('burns as much mana as the target has, and hurts it by as much', async () => {
		const world = await testWorld(game)
		const caster = world.spawn('demon', 1, { x: 10, z: 10 })
		const target = world.spawn('priest', 2, { x: 15, z: 10 })
		target.mana = 30
		caster.addAbility({ id: 'manaBurn', level: 1, cooldown: 0, autocast: false })
		// once its side sees the target
		run(world, 0.1)
		order(world, [caster], { type: 'cast', ability: 'manaBurn', target: target.id })
		run(world, 2, () => target.mana < 30)
		run(world, 0.1)
		expect(target.mana).toBe(0)
		expect(target.health).toBe(300 - 30)
		world.dispose()
	})

	it('burns on every hit with onHit, and in code by the game’s ratio', async () => {
		const world = await testWorld(game)
		const attacker = world.spawn('hunter', 1, { x: 10, z: 10 })
		const target = world.spawn('demon', 2, { x: 11, z: 10 })
		target.mana = 200
		attacker.addAbility({ id: 'feedback', level: 1, cooldown: 0, autocast: false })
		run(world, 3, () => target.mana < 200)
		expect(target.mana).toBe(192)
		expect(attacker.alive).toBe(true)
		// a ratio of the game's own, and nothing of a unit with no mana
		const other = world.spawn('priest', 2, { x: 20, z: 20 })
		other.mana = 30
		expect(burnMana(world, other, 10, attacker, { ratio: 2, damageType: 'true' })).toBe(10)
		expect(other.health).toBe(300 - 20)
		other.mana = 0
		expect(burnMana(world, other, 10, attacker)).toBe(0)
		expect(other.health).toBe(280)
		world.dispose()
	})
})
