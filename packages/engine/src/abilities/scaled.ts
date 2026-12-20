/**
 * What an ability's numbers come to for the unit that casts it: the parts that grow with its stats, its level as a hero,
 * its own attack (`Scaling`). Above the stats (`stats.ts`), which know nothing of heroes: a hero's level is the heroes
 * pack's
 */
import { type CasterFacts, scaledParts } from './text'
import { baseStats, type Scaling } from '#engine/defs'
import type { Entity } from '#engine/entity'
import { heroOf } from '#engine/hero'
import { statsOf } from '#engine/stats'
import type { World } from '#engine/world'

/**
 * An amount with what the stats of the caster, and the levels of a hero, add to it
 *
 * @beta
 */
export function scaled(world: World, caster: Entity, amount: number, scaling: Scaling | undefined, level: number): number {
	if (!scaling) return amount
	// the same arithmetic as what an ability says it does (`describeAbility`): the two never disagree
	return scaledParts(amount, scaling, level, casterFacts(world, caster)).total
}

/**
 * What an entity brings to the numbers of its abilities, now (see `CasterFacts`)
 *
 * @beta
 */
export function casterFacts(world: World, caster: Entity): CasterFacts {
	return { stats: statsOf(world, caster), heroLevel: heroOf(caster)?.level ?? 1, ownAttackDamage: ownAttackDamage(world, caster) }
}

/** The attack damage an entity has from its type and its levels, with nothing it carries or that is on it */
function ownAttackDamage(world: World, entity: Entity): number {
	const grown = ((heroOf(entity)?.level ?? 1) - 1) * (entity.def.hero?.growth.stats?.attackDamage ?? 0)
	return baseStats(entity.def, world.registry).attackDamage + grown
}
