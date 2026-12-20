/**
 * The `if` effect (E2E-PLAN AB6): `effects` when what it asks of the caster and the target holds (and its `chance` draws
 * yes), `otherwise` when not; on the unit it was cast on, or on each within its area
 */
import { byChance, conditionHolds } from '../chance'
import { defineEffect, type EffectContext, effectTargets } from '../effects'
import type { Entity } from '#engine/entity'
import type { EffectOf } from '#engine/defs'
import { run } from '../land'

/** Whether what an `if` asks holds for one target (or none): the caster's, the target's, then the draw */
const holds = (context: EffectContext, effect: EffectOf<'if'>, target: Entity | undefined): boolean =>
	conditionHolds(context, effect.caster, context.caster) &&
	conditionHolds(context, effect.target, target) &&
	byChance(context, effect.chance, target)

/** `effects` when what it asks holds, `otherwise` when not; with an area, for each within it, that one the target */
export const ifEffect = defineEffect({
	type: 'if',
	run: (context, effect) => {
		if (effect.radius === undefined && effect.shape === undefined) {
			run(context, holds(context, effect, context.target) ? effect.effects : effect.otherwise)
			return
		}
		for (const target of effectTargets(context, effect, 'enemies')) {
			const each = { ...context, target, point: { x: target.pos.x, z: target.pos.z } }
			run(each, holds(each, effect, target) ? effect.effects : effect.otherwise)
		}
	},
	fields: ['caster', 'target', 'effects', 'otherwise']
})
