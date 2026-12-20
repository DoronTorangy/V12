/**
 * A brain defined (`defineBrain`): checked, given its `with` for variants, and its seat (`BrainDef.seat`), which is the
 * kit's (`createBrainSystem`). Apart from the brain itself (`brain.ts`), which the seat is made of
 */
import type { BrainDef, BrainExtension } from './brain'
import { createBrainSystem, mapAiOptions } from './computer'
import { resolveSettings } from './settings'

/**
 * A brain as `defineBrain` gives it: with its `with`, for variants of it
 *
 * @beta
 */
export interface DefinedBrain extends BrainDef {
	/** Gives a brain of this one with the extension laid over it: its modules, settings and plans added to or replaced */
	with(more: BrainExtension): DefinedBrain
}

/**
 * Defines a brain: what a computer player is made of, to seat at a world (`world.computers.seat(player, { ...options, brain })`,
 * `world.computers.seat`) and to list in `Rules.brains`, for a save to find it by its id. Modules that keep state
 * are given as functions of the brain, as systems are of the world
 *
 * @public
 */
export function defineBrain(def: BrainDef): DefinedBrain {
	if (!def.id) throw new Error('A brain needs an id')
	if (!Array.isArray(def.modules)) throw new Error(`The brain "${def.id}" needs its modules, as a list`)
	// a brain of its own: what it was given is left as it is (AI4: a frozen literal would have thrown)
	const brain = { ...def } as DefinedBrain
	brain.with = (more) =>
		defineBrain({
			...def,
			...more,
			// its own seat, of the variant: not the one it was made from
			seat: more.seat,
			modules: [...def.modules, ...(more.modules ?? [])],
			goals: [...(def.goals ?? []), ...(more.goals ?? [])],
			...((def.settings || more.settings) && { settings: resolveSettings([def.settings, more.settings]) }),
			...((def.rules || more.rules) && { rules: [...(def.rules ?? []), ...(more.rules ?? [])] }),
			...((def.without || more.without) && { without: [...(def.without ?? []), ...(more.without ?? [])] })
		})
	// seated as the kit seats a brain, so that the core does not have to know how (`world.computers.seat`)
	brain.seat ??= (world, player, options) => createBrainSystem(world, player, brain, mapAiOptions(world, player, options))
	return brain
}
