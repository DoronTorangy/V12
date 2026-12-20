/**
 * The engine's effect that brings a unit into the world (`EffectTypes.spawn`)
 */
import { valueOf } from '../amounts'
import { defineEffect } from '../effects'

/**
 * Brings a unit into the world where it landed, like a ward: the caster's, or the neutral player's (`owner`).
 * `duration` is how long it lasts; `looksLike` draws it as the target or the caster is, and `data` gives it components
 */
export const spawnEffect = defineEffect({ type: 'spawn', run: (context, effect) => {
		const { world, caster, point } = context
		if (!effect.unit) return
		const lifetime = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		const looksLike = effect.looksLike === 'target' ? context.target : effect.looksLike === 'caster' ? caster : undefined
		// the form a save keeps a component in: what its `load` reads
		const data = effect.data && Object.fromEntries(Object.entries(effect.data).map(([id, value]) => {
			const component = world.registry.component(id)
			return [id, component?.load ? component.load(value, world.registry) : value]
		}))
		world.spawn(effect.unit, effect.owner === 'neutral' ? world.neutral : caster.owner, point, {
			facing: caster.facing,
			lifetime,
			looksLike,
			data
		})
	}, fields: ['unit', 'duration', 'owner', 'looksLike', 'data'] })
