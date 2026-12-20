/**
 * Chance and conditions of effects (E2E-PLAN AB6): an effect that happens by `chance`, drawn from the world's numbers so
 * that every run comes out the same, and what an `if` asks of a unit (`UnitCondition`): a buff, health below a share, a
 * hero, the tags of its type, enemy or ally; or code
 */
import { at, type EffectValue, type EffectValueContext, type UnitCondition, type UnitConditionCheck } from '#engine/defs'
import type { Entity, PlayerId } from '#engine/entity'
import type { World } from '#engine/world'
import { heroState } from '#engine/hero'
import type { EffectContext } from './effects'
import { casterFacts } from './scaled'

/** What code of an effect is asked with, as it lands */
const asked = (context: EffectContext): EffectValueContext => ({ level: context.level, caster: casterFacts(context.world, context.caster), effect: context })

/**
 * Whether an effect that happens by chance (`EffectCommon.chance`) does this time: a draw from the world's numbers
 * (`world.rng`) under its share at the context's level, or what its code says for the target. True with no chance, and
 * then nothing is drawn (the world's numbers go on as they were); nothing is drawn for a share of 0 or of 1 either
 *
 * @beta
 */
export function byChance(context: EffectContext, chance: EffectValue | undefined, target?: Entity): boolean {
	if (chance === undefined) return true
	const share = typeof chance === 'function' ? chance(asked(context), target) : at(chance, context.level)
	if (share >= 1) return true
	if (!(share > 0)) return false
	return context.world.rng.next() < share
}

/**
 * Whether the type of a unit has one of the tags (`UnitTypeDef.tags`)
 *
 * @beta
 */
export function hasTag(entity: Entity, tags: readonly string[]): boolean {
	const own = entity.def.tags
	return !!own && tags.some((tag) => own.includes(tag))
}

/**
 * Whether what an `if` asks of a unit holds (`UnitCondition`, or code), as the effect of the context lands: every part
 * it says. Nothing said holds; of no unit, nothing said does not
 *
 * @beta
 */
export function conditionHolds(context: EffectContext, condition: UnitCondition | UnitConditionCheck | undefined, unit: Entity | undefined): boolean {
	if (!condition) return true
	if (!unit) return false
	if (typeof condition === 'function') return condition(asked(context), unit)
	return unitMatches(context.world, condition, unit, context.caster.owner)
}

/**
 * Whether what a `UnitCondition` says holds of a unit, out of an effect: every part it says. `is` (enemy or ally) is
 * asked of the player `of`: it never holds with none. What an `if` asks (`conditionHolds`), what an effect's `where`
 * asks and what a query of the world asks (`world.query`)
 *
 * @beta
 */
export function unitMatches(world: World, condition: UnitCondition, unit: Entity, of?: PlayerId): boolean {
	const { buff, noBuff, healthBelow, healthAbove, hero, structure, tags, notTags, is } = condition
	if (buff !== undefined && !unit.buffs.some((instance) => instance.id === buff)) return false
	if (noBuff !== undefined && unit.buffs.some((instance) => instance.id === noBuff)) return false
	if (healthBelow !== undefined && !(unit.health < healthBelow * unit.maxHealth)) return false
	if (healthAbove !== undefined && !(unit.health >= healthAbove * unit.maxHealth)) return false
	if (hero !== undefined && unit.has(heroState) !== hero) return false
	if (structure !== undefined && unit.isStructure !== structure) return false
	if (tags && !hasTag(unit, tags)) return false
	if (notTags && hasTag(unit, notTags)) return false
	if (is !== undefined) {
		if (of === undefined) return false
		if (is === 'enemy' ? !world.areEnemies(of, unit.owner) : !world.areAllies(of, unit.owner)) return false
	}
	return true
}
