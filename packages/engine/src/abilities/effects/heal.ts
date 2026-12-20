/**
 * Healing and mana: the engine's effects that give back (`EffectTypes.heal`, `mana`)
 */
import { manaChanged } from '#engine/engineEvents'
import { defineEffect, effectTargets } from '../effects'
import { scaled } from '../scaled'
import { effectAmount, valueOf } from '../amounts'

export const healEffect = defineEffect({ type: 'heal', run: (context, effect) => {
		const { world, caster } = context
		const power = world.settings.combat.healPower(world, caster)
		for (const entity of effectTargets(context, effect, 'allies')) {
			if (entity.isUnit && !entity.def.invulnerable && !entity.def.targetableBy) world.heal(entity, effectAmount(context, effect, entity, power), caster)
		}
	}, fields: ['amount', 'scaling', 'byMissingHealth', 'byMaxHealth', 'byCurrentHealth', 'byStacks', 'byDistance', 'targetScaling', 'byDamage'] })

export const manaEffect = defineEffect({ type: 'mana', run: (context, effect) => {
		const { world, caster, level } = context
		const coded = typeof effect.amount === 'function'
		const once = coded ? 0 : scaled(world, caster, valueOf(context, effect.amount), effect.scaling, level) * (context.share ?? 1)
		for (const entity of effectTargets(context, effect, 'allies')) {
			const amount = coded ? scaled(world, caster, valueOf(context, effect.amount, entity), effect.scaling, level) * (context.share ?? 1) : once
			const given = Math.min(entity.mana + amount, entity.maxMana) - entity.mana
			entity.mana += given
			if (given !== 0) world.events.emit(manaChanged, { entity, amount: given, ability: context.ability.id, source: caster })
		}
	}, fields: ['amount', 'scaling'] })
