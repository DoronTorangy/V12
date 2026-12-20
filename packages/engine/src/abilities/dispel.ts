import type { Entity } from '#engine/entity'
import { summoned } from '#engine/summons'
import type { World } from '#engine/world'
import { removeBuff } from './buffs'
import { defineEffect, type EffectType, effectTargets } from './effects'
import { valueOf } from './amounts'

/*
 * Dispelling and spell immunity. A dispel takes what is good off enemies and what is bad off friends, and hurts what a
 * spell brought into the world; a unit immune to spells is not touched by abilities, those of its friends too, unless
 * an ability says it gets through (`AbilityDef.piercesImmunity`)
 */

/**
 * Takes buffs off a unit, as a dispel does: the good ones of an enemy of `by`, the bad ones of a friend. Those that say
 * they cannot be (`BuffDef.dispellable: false`) stay. How many it took
 *
 * @beta
 */
export function dispelBuffs(world: World, entity: Entity, by: Entity): number {
	const enemy = world.areEnemies(by.owner, entity.owner)
	let taken = 0
	for (const instance of [...entity.buffs]) {
		const def = world.registry.buff(instance.id)
		if (!!def.harmful === enemy) continue
		const dispellable = typeof def.dispellable === 'function' ? def.dispellable(world, entity, instance, by) : def.dispellable !== false
		if (!dispellable) continue
		removeBuff(world, entity, instance.id)
		taken++
	}
	return taken
}

/**
 * The effect types of the dispel family, among them `dispel`, which the engine adds to its effect types
 *
 * @internal
 */
export const dispelEffects: EffectType[] = [
	/**
	 * Takes the good buffs off enemies and the bad ones off friends, where it lands (`radius`, or the target alone), and
	 * deals `amount` to every unit there a spell brought (`summoned`), which is magic
	 */
	defineEffect({ type: 'dispel', run: (context, effect) => {
			const { world, caster } = context
			const hurt = valueOf(context, effect.amount)
			for (const entity of effectTargets(context, { ...effect, affects: effect.affects ?? 'all' }, 'enemies')) {
				if (!entity.isUnit) continue
				dispelBuffs(world, entity, caster)
				if (hurt > 0 && entity.has(summoned) && world.areEnemies(caster.owner, entity.owner))
					world.damage(entity, hurt, caster, { damageType: 'magic', ability: context.ability.id })
			}
		}, fields: ['amount'] })
]
