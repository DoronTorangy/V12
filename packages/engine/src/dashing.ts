/**
 * An entity on a rush (`Dash`): a charge, a leap, a blink that travels. Made by the effect that starts it, taken off
 * as it lands; kept in a save with its effects as where they are in its ability
 */
import { defineComponent } from './components'
import { effectRef, type EffectRef, resolveEffect } from './effectRefs'
import type { Dash } from './entity'

/**
 * What everyone who sees a unit on a rush is told of it (`EntityState.components['core.dashing']`), for the screen to
 * draw it by (a trail, the look of the effect that sent it: `AbilityLook.effects`)
 *
 * @beta
 */
export interface DashSight {
	/** The ability that sent it */
	ability: string
	/** Which effect of it, by its place in the ability (`effectIndex`), where it is one written there */
	effect?: number
	/** Dragged by someone (a pull), rather than rushing by itself */
	pulled?: boolean
	/** Rising on the way: a leap */
	leap?: boolean
}

/**
 * An entity on a rush (`Dash`): where it goes, how fast, what it does as it lands. Filed (`index`), for what moves
 * those on one; told to everyone who sees it as a `DashSight`
 *
 * @beta
 */
export const dashing = defineComponent<Dash, DashSight>({
	id: 'core.dashing',
	index: true,
	replicate: 'everyone',
	snapshot: (dash) => ({
		ability: dash.ability,
		...(dash.effect !== undefined && { effect: dash.effect }),
		...(dash.pulled && { pulled: true }),
		...(dash.height && { leap: true })
	}),
	same: (a, b) => a.ability === b.ability && a.effect === b.effect && a.pulled === b.pulled && a.leap === b.leap,
	// an effect kept as where it is in its ability: the ability has to be there
	refs: (saved) =>
		(saved as { effects: EffectRef }).effects && 'path' in (saved as { effects: EffectRef }).effects ? { abilities: [(saved as Dash).ability] } : {},
	save: (dash, world) => ({ ...dash, effects: effectRef(world.registry, dash.ability, dash.effects) }),
	load: (saved, registry) => {
		const dash = saved as Dash & { effects: EffectRef }
		return { ...dash, effects: resolveEffect(registry, dash.ability, dash.effects) }
	}
})
