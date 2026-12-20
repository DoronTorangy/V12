import { defineEffect, effectTargets } from './abilities/effects'
import { valueOf } from './abilities/amounts'
import { scaled } from './abilities/scaled'
import type { DamageType } from './defs'
import { manaChanged } from './engineEvents'
import type { Entity } from './entity'
import type { GamePack } from './packs/pack'
import type { World } from './world'

/*
 * Mana burn, an opt-in pack (review RV95): the `manaBurn` effect takes a unit's mana and hurts it by as much, as the
 * demon hunter's spell does, and on every hit with `onHit` (Feedback)
 */

/**
 * The mana burn pack's id
 *
 * @beta
 */
export const MANA_BURN = 'core.manaBurn'

/**
 * How mana is burnt (`burnMana`)
 *
 * @beta
 */
export interface BurnOptions {
	/** Damage for each point of mana burnt: 1 when left out */
	ratio?: number
	/** Magic when left out */
	damageType?: DamageType
	/** The ability that burnt it, by id: for the damage and the mana told */
	ability?: string
}

/**
 * Takes up to `amount` of a unit's mana and hurts it by as much as it took (times `ratio`), from `source`: what the
 * `manaBurn` effect does, for a game's own rules. Gives back the mana it took: none of a unit that has none, and no
 * damage then
 *
 * @beta
 */
export function burnMana(world: World, target: Entity, amount: number, source?: Entity, options: BurnOptions = {}): number {
	const burnt = Math.min(Math.max(amount, 0), target.mana)
	if (burnt <= 0) return 0
	target.mana -= burnt
	world.events.emit(manaChanged, { entity: target, amount: -burnt, ability: options.ability, source })
	const damage = burnt * (options.ratio ?? 1)
	if (damage > 0) world.damage(target, damage, source, { damageType: options.damageType ?? 'magic', ability: options.ability })
	return burnt
}

const manaBurnEffect = defineEffect({ type: 'manaBurn', run: (context, effect) => {
		const { world, caster, level } = context
		const amount = scaled(world, caster, valueOf(context, effect.amount), effect.scaling, level)
		for (const entity of effectTargets(context, effect, 'enemies'))
			burnMana(world, entity, amount, caster, { ratio: effect.ratio, damageType: effect.damageType, ability: context.ability.id })
	}, fields: ['amount', 'scaling', 'damageType', { path: 'ratio', kind: 'number', min: 0, hint: 'Times the mana taken it hurts by: 1 when left out' }] })

/**
 * Mana burn, as in classic RTS games: the `manaBurn` effect (`EffectTypes.manaBurn`) takes `amount` of what it reaches of its
 * mana and hurts it by as much (times `ratio`). The demon hunter's spell is an ability with it; Feedback is a passive
 * whose `onHit` has it. `burnMana` does it in code
 *
 * @beta
 */
export function manaBurnPack(): GamePack {
	return { id: MANA_BURN, effects: [manaBurnEffect] }
}
