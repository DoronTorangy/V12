/**
 * The engine's effect that turns a hero into one of its forms and back (`EffectTypes.morph`, E2E-PLAN LB2)
 */
import type { MorphBack } from '#engine/defs'
import { leaveForm, takeForm } from '#engine/forms'
import { form } from '#engine/formState'
import { valueOf } from '../amounts'
import { defineEffect } from '../effects'

/**
 * Turns the caster into `into` where it stands (`takeForm`), for `duration` seconds or until cast again (`toggle`);
 * cast again in the form, it turns it back where `back` has `ability`, and starts its time over where it has not
 */
export const morphEffect = defineEffect({ type: 'morph', run: (context, effect) => {
		const { world, caster, ability } = context
		if (!effect.into || caster.def.kind !== 'unit' || !caster.alive) return
		const back: MorphBack[] = effect.back ?? (effect.toggle ? ['ability', 'time', 'death'] : ['time', 'death'])
		const duration = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		const current = caster.get(form)
		if (current?.by === ability.id) {
			if (current.back.includes('ability')) leaveForm(world, caster, 'ability')
			else if (duration !== undefined && back.includes('time')) current.until = world.time + duration
			return
		}
		takeForm(world, caster, effect.into, { duration, back, by: ability.id })
	}, fields: ['into', 'duration', 'toggle', 'back'] })
