/**
 * Damage: the engine's effect that hurts what it reaches (`EffectTypes.damage`)
 */
import { defineEffect, effectTargets } from '../effects'
import { effectAmount } from '../amounts'

export const damageEffect = defineEffect({ type: 'damage', run: (context, effect) => {
		const { world, caster, level } = context
		// spells are magic, unless they say otherwise
		// how what it kills dies, for the screen: the effect's word, or the ability's, decided for each it hits
		const { how } = context.ability
		for (const entity of effectTargets(context, effect, 'enemies')) {
			// its amount for this one: code, the caster's stats, and what the target is (`byMissingHealth`, `byMaxHealth`...)
			const dealt = effectAmount(context, effect, entity)
			world.damage(entity, dealt, caster, {
				damageType: effect.damageType ?? 'magic',
				ability: context.ability.id,
				how: effect.how ?? (typeof how === 'function' ? how({ caster, target: entity, level, amount: dealt }) : how)
			})
		}
	}, fields: ['amount', 'scaling', 'damageType', 'how', 'byMissingHealth', 'byMaxHealth', 'byCurrentHealth', 'byStacks', 'byDistance', 'targetScaling', 'byDamage'] })
