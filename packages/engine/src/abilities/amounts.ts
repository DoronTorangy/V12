/**
 * Amounts of effects as they land (E2E-PLAN AB3): a number, one per level, or code (`EffectValue`), with the caster's stats
 * (`scaling`) and the formulas of the target (`byMaxHealth`, `byCurrentHealth`, `byMissingHealth`, `byStacks`,
 * `byDistance`, `targetScaling`) on top, for each target it reaches
 */
import { type EffectValue, type AnyEffect, at, type EffectDef, type Scaled } from '#engine/defs'
import type { Entity } from '#engine/entity'
import { dist } from '#engine/math'
import { statsOf } from '#engine/stats'
import type { EffectContext } from './effects'
import { effectOrigin } from './land'
import { casterFacts, scaled } from './scaled'

/**
 * The value of an amount, a time or a size of an effect as it lands (`EffectValue`): at the context's level, or what its
 * code says for the target (none for what is not for one: a zone's time, an area's size). `fallback` where it says
 * nothing
 *
 * @beta
 */
export function valueOf(context: EffectContext, value: EffectValue | undefined, target?: Entity, fallback = 0): number {
	if (typeof value !== 'function') return at(value, context.level, fallback)
	return value({ level: context.level, caster: casterFacts(context.world, context.caster), effect: context }, target)
}

/** How many of a buff an entity carries: its stacks, one for a buff that does not count them, none for none */
function stacksOf(entity: Entity, buff: string): number {
	const instance = entity.buffs.find((carried) => carried.id === buff)
	return instance ? (instance.stacks ?? 1) : 0
}

/**
 * How much an effect of `damage`, `heal` or a shield (`buff`) comes to for one target as it lands: its `amount` (a
 * number, one per level, or code), with what the caster's stats add (`scaling`), times `power` (the caster's heal and
 * shield power, for those), the share a bouncing missile has left (`EffectContext.share`) and how full it was held
 * (`EffectContext.held`, by `HoldDef.scale`); then for the target, what
 * its formulas add: a part of what it lacks (`byMissingHealth`), of its max health (`byMaxHealth`), of its health now
 * (`byCurrentHealth`), so much for each stack of a buff (`byStacks`), parts of its stats (`targetScaling`); and all of
 * that times what the distance makes of it (`byDistance`). A game's own effect with an amount calls it too
 *
 * @beta
 */
export function effectAmount(context: EffectContext, effect: EffectDef, target?: Entity, power = 1): number {
	const { world, caster, level } = context
	const fields = effect as AnyEffect
	// held and let go (AB15): grown as full as it was, up to what `scale` says
	const scale = context.held === undefined ? 1 : 1 + ((context.ability.hold?.scale ?? 1) - 1) * context.held
	const share = (context.share ?? 1) * scale
	let total = scaled(world, caster, valueOf(context, fields.amount, target), fields.scaling, level) * power * share
	if (!target) return total
	// so much of what the target is, for each part a formula says
	const add = (ratio: Scaled | undefined, of: () => number) => {
		if (ratio === undefined) return
		const part = at(ratio, level) * share * power
		if (part) total += part * of()
	}
	add(fields.byMissingHealth, () => Math.max(target.maxHealth - target.health, 0))
	add(fields.byMaxHealth, () => target.maxHealth)
	add(fields.byCurrentHealth, () => Math.max(target.health, 0))
	add(fields.byDamage, () => context.damage ?? 0)
	const { byStacks, targetScaling, byDistance } = fields
	if (byStacks) add(byStacks.amount, () => stacksOf(byStacks.of === 'caster' ? caster : target, byStacks.buff))
	if (targetScaling) {
		const stats = statsOf(world, target) as unknown as Record<string, number>
		for (const stat in targetScaling) add(targetScaling[stat], () => stats[stat] ?? 0)
	}
	if (byDistance) {
		const far = context.distance ?? dist(effectOrigin(context), target.pos)
		total *= Math.min(1 + byDistance.per * far, byDistance.most ?? Infinity)
	}
	return total
}
