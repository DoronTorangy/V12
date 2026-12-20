/**
 * How an ability is aimed (E2E-PLAN AB4): the engine's ways (`AbilityDef.target`: nothing, a unit, a point, a direction,
 * two points, passive) and a game's own (`defineTargeting`, listed in `Rules.targetings`): how the order checks and
 * aims it, and what the screen's indicator draws while the player aims it
 */
import type { AbilityDef, AimShape } from './defs'
import type { Entity } from './entity'
import type { Vec2 } from './math'
import type { MessageRef } from './messages'
import type { World } from './world'

/**
 * The engine's ways of aiming an ability, what every way of a game's own is like (`Targeting.like`): at once
 * (`none`), at a unit, at a point (walked into range of), towards a point (from where the caster stands), along two
 * points (`vector`: where it starts, in range, and the way it goes from there), or not cast at all (`passive`)
 *
 * @beta
 */
export type AimKind = 'none' | 'unit' | 'point' | 'direction' | 'vector' | 'passive'

/**
 * Every `AimKind`, in the order the aims are listed in tools
 *
 * @beta
 */
export const AIM_KINDS: readonly AimKind[] = ['none', 'unit', 'point', 'direction', 'vector', 'passive']

/**
 * How an ability was aimed, as its order carries it: the unit, the point, and for two points (`vector`) where it goes
 * from the point (`to`)
 *
 * @beta
 */
export interface CastAim {
	/** The ability's level */
	level: number
	/** The unit the ability was aimed at, for a unit-aimed ability */
	target?: Entity
	/** The ground point it was aimed at, or the first point of a two-point ability */
	point?: Vec2
	/** For two points: the second, the way it goes from `point` */
	to?: Vec2
}

/**
 * Where an ability's effects go, from how it was aimed (`Targeting.aim`): their point, the unit they are for, and what
 * they go off from when not the caster (`EffectContext.origin`)
 *
 * @beta
 */
export interface CastAimed {
	/** Where the effects go, in world coordinates */
	point?: Vec2
	/** The unit the effects are for */
	target?: Entity
	/** What the effects go off from when it is not the caster: an entity or a point */
	origin?: Entity | Vec2
}

/**
 * A piece of what an indicator draws (`Targeting.indicator`): a shape (`AimShape`) at a place on the ground, turned
 * to `heading` (radians, 0 the way of +z) for one that points somewhere (a line, a cone, an arc)
 *
 * @beta
 */
export type AimPiece = AimShape & { at: Vec2; heading?: number }

/**
 * What the screen knows as the player aims (`Targeting.indicator`): the ability and its level, where the caster
 * stands, where the pointer is on the ground, and for two points the first one, once it is given
 *
 * @beta
 */
export interface AimView {
	/** The ability being aimed */
	ability: AbilityDef
	/** The level of the ability being aimed */
	level: number
	/** Where the caster stands, in world coordinates */
	from: Vec2
	/** Where the pointer is on the ground, when it is over the ground */
	pointer?: Vec2
	/** The first point of a two-point ability once it is given */
	start?: Vec2
}

/**
 * A way of aiming of a game's own, for `AbilityDef.target` (`defineTargeting`): the engine's way it is like (what the
 * player gives, what the order walks to), and on top of that what may be aimed at (`check`), where the effects go
 * from what was aimed (`aim`), and what the screen draws while it is aimed (`indicator`)
 *
 * @beta
 */
export interface Targeting {
	/** What `AbilityDef.target` says for it */
	readonly id: string
	/** The engine's way it is like: what the player gives (a unit, a point, two points, nothing) and what the order walks to */
	readonly like: Exclude<AimKind, 'passive'>
	/**
	 * Why it cannot be aimed so, or nothing where it can: asked as the order takes it and again as it goes off (the
	 * player is told the reason). A wall only on open ground, a point only beside an ally
	 */
	check?(world: World, caster: Entity, ability: AbilityDef, aim: CastAim): MessageRef | undefined
	/**
	 * Where the effects go, from how it was aimed: over what the engine makes of it (its `point`, `target`, and for two
	 * points the first as the `origin` and the second as the `point`)
	 */
	aim?(world: World, caster: Entity, ability: AbilityDef, aim: CastAim): CastAimed | undefined
	/**
	 * What the screen draws on the ground while the player aims it, in place of the engine's (`aimOf`): pieces of the
	 * shapes there are, each at a place, turned as it says. Code of the game's own, run on the screen: no world
	 */
	indicator?(view: AimView): readonly AimPiece[] | undefined
}

/**
 * A way of aiming of a game's own: `defineTargeting({ id: 'wall', like: 'point', check, indicator })`, listed in
 * `Rules.targetings` and named by an ability's `target`. Its name is said by declaring it in `AbilityTargetings`
 * (`declare module '@v12-engine/engine' { interface AbilityTargetings { wall: true } }`), so that an ability's
 * `target: 'wall'` is typed
 *
 * @beta
 */
export function defineTargeting(def: Targeting): Targeting {
	if ((AIM_KINDS as readonly string[]).includes(def.id))
		throw new Error(`"${def.id}" is a way of aiming of the engine's: a game's own needs a name of its own`)
	return def
}

/**
 * How an ability is aimed, as the engine's way it is or is like (`AimKind`): its `target` itself for the engine's, the
 * `like` of a game's own (`Rules.targetings`). `none` for a name nothing defines
 *
 * @beta
 */
export function aimKind(registry: { readonly targetings: { has(id: string): boolean; get(id: string): Targeting } }, ability: AbilityDef): AimKind {
	const { target } = ability
	if ((AIM_KINDS as readonly string[]).includes(target)) return target as AimKind
	return registry.targetings.has(target) ? registry.targetings.get(target).like : 'none'
}

/**
 * A game's own way of aiming an ability (`Rules.targetings`), where its `target` names one
 *
 * @beta
 */
export function targetingOf(
	registry: { readonly targetings: { has(id: string): boolean; get(id: string): Targeting } },
	ability: AbilityDef
): Targeting | undefined {
	return registry.targetings.has(ability.target) ? registry.targetings.get(ability.target) : undefined
}
