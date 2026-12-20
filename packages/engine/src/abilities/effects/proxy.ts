/**
 * The proxy's own effect (E2E-PLAN AB17): the unit an effect goes off from (`EffectCommon.origin`) sent to where it was aimed
 */
import { dashing } from '#engine/dashing'
import type { Entity } from '#engine/entity'
import { defineEffect, type EffectContext, startDash } from '../effects'
import { land } from '../land'

/** The unit the effects go off from, where that is one of the caster's and not the caster */
const sent = (context: EffectContext): Entity | undefined => {
	const { origin, caster } = context
	return origin && 'pos' in origin && origin !== caster ? (origin as Entity) : undefined
}

/**
 * Sends the proxy an effect goes off from to where it was aimed (`EffectTypes.sendProxy`): at once, its effects there
 * from it; or at its `speed`, dragged there in the caster's name (a `pull` of the caster's), its effects as it arrives
 */
export const sendProxyEffect = defineEffect({
	type: 'sendProxy',
	run: (context, effect) => {
		const { world, caster, ability, level, point } = context
		const proxy = sent(context)
		if (!proxy?.alive || proxy.isStructure || proxy.get(dashing)) return
		const to = { x: point.x, z: point.z }
		if (!effect.speed) {
			world.place(proxy, to)
			proxy.prevPos.x = to.x
			proxy.prevPos.z = to.z
			land({ world, caster, ability, level, target: proxy, point: to, origin: proxy }, effect.effects)
			return
		}
		startDash(world, proxy, { x: to.x, z: to.z, speed: effect.speed, ability: ability.id, level, effects: effect.effects ?? [], pulled: { by: caster.id, follows: false } })
	},
	fields: ['speed', 'effects']
})
