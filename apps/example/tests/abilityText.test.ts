/**
 * Every value melee's ability texts name is one there is (the engine's own tests have how the text is worked out:
 * `packages/engine/tests/abilityText.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { abilityText, createRegistry, describeAbility, noStats, type Stats } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'

const facts = (stats: Partial<Stats> = {}, heroLevel = 1, ownAttackDamage = 0) => ({ stats: { ...noStats(), ...stats }, heroLevel, ownAttackDamage })

describe('what an ability of melee says it does', () => {
	it('names only values there are, in every ability of the game', () => {
		for (const game of [melee]) {
			const registry = createRegistry(game)
			for (const ability of registry.abilities.all()) {
				if (!ability.description && !ability.describe) continue
				for (const level of [1, ability.maxLevel ?? 1]) {
					// with the buffs of the game, as the tooltip has them: how long they last is a value too
					const buff = (id: string) => (registry.buffs.has(id) ? registry.buff(id) : undefined)
					const text = abilityText(describeAbility(ability, level, facts({ abilityPower: 50, attackDamage: 60, armor: 20 }, 3, 50), buff))
					expect(text, `${game.id}: ${ability.id}`).not.toMatch(/\{[a-zA-Z][\w.]*\}/)
				}
			}
		}
	})
})
