/**
 * Later and over time: the engine's effects that go off after a while (`EffectTypes.after`) and over and over in a
 * place (`zone`)
 */
import { at, type EffectDef, type EffectShape } from '#engine/defs'
import { valueOf } from '../amounts'
import { defineEffect, type EffectContext } from '../effects'
import { effectOrigin } from '../land'
import { effectHeading, shaped } from '../shapes'

/** Where the effects of a context go off from and the way they face, kept for later where some have a shape (AB10) */
function kept(context: EffectContext, effects: readonly EffectDef[] | undefined, own?: EffectShape) {
	if (!shaped(effects) && (!own || own === 'circle')) return {}
	const from = effectOrigin(context)
	return { from: { x: from.x, z: from.z }, heading: effectHeading(context) }
}

/** `effects` happen at the spot, `delay` seconds from now */
export const afterEffect = defineEffect({ type: 'after', run: (context, effect) => {
		const { world, caster, ability, level, point } = context
		world.delayed.push({
			left: at(effect.delay, level),
			caster,
			ability,
			level,
			point: { x: point.x, z: point.z },
			effects: effect.effects ?? [],
			impact: effect.impact,
			...kept(context, effect.effects)
		})
	}, fields: ['delay', 'effects', 'impact'] })

/** For `duration` seconds `effects` happen to what is at the spot, over and over, and `onEnd` to what is there at the end */
export const zoneEffect = defineEffect({ type: 'zone', run: (context, effect) => {
		const { world, caster, ability, level, point, target } = context
		// one that goes with a unit is where it is, the way it faces (AB11)
		const followed = effect.follow === 'caster' ? caster : effect.follow === 'target' ? target : undefined
		const at = followed?.pos ?? point
		const lists = [...(effect.effects ?? []), ...(effect.onEnd ?? []), ...(effect.onEnter ?? []), ...(effect.onLeave ?? []), ...(effect.edge ?? [])]
		world.zones.push({
			id: world.newId(),
			caster,
			ability,
			level,
			x: at.x,
			z: at.z,
			left: valueOf(context, effect.duration, undefined, 1),
			next: 0,
			effect,
			...kept(context, lists, effect.shape),
			...(followed && { follows: followed.id, from: { x: at.x, z: at.z }, heading: followed.facing })
		})
	}, fields: ['duration', 'effects', 'onEnd', 'follow', 'onEnter', 'onLeave', 'edge'] })
