/**
 * What an ability's tooltip shows (`abilityTip`): its name and cost at its level, the cooldown with the caster's haste,
 * a passive's marks, the caster's own facts for the numbers in its words, and the extras the HUD adds
 */
import { fake } from '#client/api/testing'
import { createRegistry, type Rules, type UnitTypeDef, mobaStatsPack } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { abilityTip, casterFactsOf } from '#client/client/abilityTip'
import type { EntityView } from '#client/client/GameState'

const mage: UnitTypeDef = {
	id: 'mage',
	name: 'Mage',
	kind: 'unit',
	radius: 0.4,
	sight: 9,
	stats: { health: 70, moveSpeed: 4, mana: 120, attackDamage: 10 },
	abilities: ['fireball', 'focus']
}

const module: Rules = {
	// haste shortens cooldowns: the MOBA stats' rule
	packs: [mobaStatsPack()],
	id: 'tip',
	name: 'Tip',
	units: [mage],
	abilities: [
		{
			id: 'fireball',
			name: 'Fireball',
			description: 'Hurls fire for {damage} damage',
			hotkey: 'F',
			target: 'point',
			range: 8,
			castTime: 0.5,
			manaCost: [40, 50, 60],
			cooldown: [6, 5, 4],
			maxLevel: 3,
			effects: [{ type: 'damage', amount: [60, 90, 120], damageType: 'magic' }]
		},
		{ id: 'focus', name: 'Focus', target: 'passive', effects: [] }
	]
}

const registry = createRegistry(module)

function caster(stats: Record<string, number> = {}, level?: number): EntityView {
	return fake<EntityView>({ def: mage, game: registry, level, state: {}, stats: { attackDamage: 10, abilityHaste: 0, ...stats } })
}

describe('an ability’s tooltip', () => {
	it('names it, its cost and its cooldown at the level it is at, and how far and how long to cast', () => {
		const tip = abilityTip(registry, caster(), 'fireball', 2)
		expect(tip).toMatchObject({
			id: 'fireball',
			name: 'Fireball',
			level: 2,
			maxLevel: 3,
			passive: false,
			mana: 50,
			cooldown: 5,
			range: 8,
			castTime: 0.5
		})
		expect(tip.notes).toEqual([])
	})

	it('says the first level’s of one not learned yet, with the level as it is, 0', () => {
		const tip = abilityTip(registry, caster(), 'fireball', 0)
		expect(tip.level).toBe(0)
		expect(tip.mana).toBe(40)
		expect(tip.cooldown).toBe(6)
	})

	it('shortens the cooldown by the caster’s haste', () => {
		const plain = abilityTip(registry, caster(), 'fireball', 1).cooldown!
		const hasted = abilityTip(registry, caster({ abilityHaste: 100 }), 'fireball', 1).cooldown!
		expect(hasted).toBeLessThan(plain)
	})

	it('knows a passive by its target, with no cost, cooldown or range to tell', () => {
		const tip = abilityTip(registry, caster(), 'focus', 1)
		expect(tip.passive).toBe(true)
		expect(tip.mana).toBeUndefined()
		expect(tip.cooldown).toBeUndefined()
		expect(tip.range).toBeUndefined()
		expect(tip.maxLevel).toBe(1)
	})

	it('takes what the HUD knows and the ability does not: its picture, its key, the most level, why it cannot be cast', () => {
		const tip = abilityTip(registry, caster(), 'fireball', 1, { icon: 'fire.png', hotkey: 'Q', maxLevel: 5, notes: ['Not enough mana'] })
		expect(tip).toMatchObject({ icon: 'fire.png', hotkey: 'Q', maxLevel: 5, notes: ['Not enough mana'] })
	})

	it('puts words with values worked out for the caster, at the level shown', () => {
		const tip = abilityTip(registry, caster(), 'fireball', 3)
		const words = tip.text.map((segment) => (typeof segment === 'string' ? segment : JSON.stringify(segment))).join('')
		expect(words).toContain('Hurls fire for')
		expect(words).toContain('120')
	})
})

describe('what the caster brings to the numbers', () => {
	it('is its stats, its level, and its own attack damage: the base and what each level gave', () => {
		const hero = { ...mage, hero: { growth: { stats: { attackDamage: 3 } } } } as UnitTypeDef
		const view = { def: hero, game: registry, level: 4, state: {}, stats: { attackDamage: 25 } } as EntityView
		const facts = casterFactsOf(view, registry)
		expect(facts.heroLevel).toBe(4)
		expect(facts.stats).toBe(view.stats)
		expect(facts.ownAttackDamage).toBe(10 + 3 * 3)
	})

	it('is level 1 for a caster that has none', () => {
		expect(casterFactsOf(caster(), registry)).toMatchObject({ heroLevel: 1, ownAttackDamage: 10 })
	})
})
