/**
 * Buffs: the engine's effects that put one on (`EffectTypes.buff`), switch one on and off (`toggle`), and keep one up
 * around the carrier (`aura`)
 */
import { applyBuff, hasBuff, isCleansable, removeBuff } from '../buffs'
import { defineEffect, effectTargets } from '../effects'
import { effectAmount, valueOf } from '../amounts'
import { stacked } from '../triggers'

export const buffEffect = defineEffect({ type: 'buff', run: (context, effect) => {
		if (!effect.buff) return
		const fallback = context.world.registry.buff(effect.buff).harmful ? 'enemies' : 'allies'
		const shielded = effect.amount !== undefined || effect.scaling !== undefined
		const power = shielded ? context.world.settings.combat.healPower(context.world, context.caster) : 1
		for (const entity of effectTargets(context, effect, fallback)) {
			// a building only where the effect says it is for them (`kinds`)
			if (!entity.isUnit && !effect.kinds?.includes(entity.def.kind)) continue
			const duration = effect.duration === undefined ? undefined : valueOf(context, effect.duration, entity)
			// the one of it this was about: with `perSource` the caster's own, with `independent` the new one; none where refused
			const instance = applyBuff(context.world, entity, effect.buff, duration, context.caster, context.level, context.ability.id)
			// the shield the effect says, over the buff's own: as much as it holds now or this, whichever is more
			if (instance && shielded) instance.shield = Math.max(instance.shield ?? 0, effectAmount(context, effect, entity, power))
			if (!effect.stack) continue
			// one more of it, as many as the buff allows, and what it does at its most as it gets there (`onMaxStacks`)
			if (!instance) continue
			const before = instance.stacks ?? 0
			instance.stacks = Math.min(before + 1, context.world.registry.buff(effect.buff).maxStacks ?? Infinity)
			stacked(context.world, entity, instance, before)
		}
	}, fields: ['buff', 'duration', 'stack', 'amount', 'scaling', 'byMaxHealth', 'byCurrentHealth', 'byMissingHealth', 'byStacks', 'byDistance', 'targetScaling', 'byDamage'] })

/**
 * Puts `buff` on the caster for as long as it likes, or takes it off when it has it: a stance, burrowing. Cast again to
 * come back out
 */
export const toggleEffect = defineEffect({ type: 'toggle', run: (context, effect) => {
		const { world, caster } = context
		if (!effect.buff) return
		if (hasBuff(caster, effect.buff)) removeBuff(world, caster, effect.buff)
		else applyBuff(world, caster, effect.buff, Infinity, caster, context.level, context.ability.id)
	}, fields: ['buff'] })

/**
 * Takes off what holds them up from what it reaches (allies, when it says nothing): every harmful buff that stuns,
 * roots, silences, disarms, takes their orders, grounds or slows them (`isCleansable`), but not a suppression and not
 * being thrown up. Remove Scurvy, Quicksilver
 */
export const cleanseEffect = defineEffect({ type: 'cleanse', run: (context, effect) => {
		const { world } = context
		for (const entity of effectTargets(context, effect, 'allies'))
			for (let i = entity.buffs.length - 1; i >= 0; i--) {
				const instance = entity.buffs[i]
				if (instance && isCleansable(world.registry.buff(instance.id))) removeBuff(world, entity, instance.id)
			}
	}, fields: [] })

/** auras are kept up by the ability system, there is nothing to do at the moment of casting */
export const auraEffect = defineEffect({ type: 'aura', run: () => {}, fields: ['buff'] })
