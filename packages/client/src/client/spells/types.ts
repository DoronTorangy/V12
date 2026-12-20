import type { Vec2 } from '@v12-engine/engine'
import type { LiteSpellContext } from '../../lite/spells/context'
import type { AbilityLook } from '#client/client/looks'

import type { Rgb } from '#client/client/render/kit'

export type { Rgb }

/** What styles get to know about the entities their effects are tied to */
export interface Anchors {
	/** Where the entity is drawn, its feet. Undefined when it is not drawn */
	position(id: number): { x: number; y: number; z: number } | undefined
	hasBuff(id: number, buff: string): boolean
}

/**
 * What a style has to work with: the render kit, the ground, where the entities are, the effects and the sparks, a
 * ring on the ground, a shake, shapes and paints of the kit's (`LiteSpellContext`)
 *
 * @beta
 */
export type SpellContext = LiteSpellContext

/**
 * Someone started to cast
 *
 * @beta
 */
export interface Windup {
	/** The unit that started to cast, by id */
	caster: number
	/** The level of the ability */
	level?: number
	/** The id of the ability being cast */
	ability: string
	/** Where the caster stands */
	x: number
	/** Where the caster stands, along the z axis */
	z: number
	/** Where it is aimed */
	aim: Vec2
	/** Seconds until it goes off */
	duration: number
	/** How big what the ability hits or sends on its way is */
	size: number
}

/**
 * An ability went off
 *
 * @beta
 */
export interface Cast {
	/** The unit that cast, by id */
	caster: number
	/** The level of the ability */
	level?: number
	/** The id of the ability that went off */
	ability: string
	/** Where it landed */
	x: number
	/** Where it landed, along the z axis */
	z: number
	/** The unit it was cast on, where it has one; none for a cast at the ground */
	target?: number
	/** Set for the ones that hit an area */
	radius?: number
}

/**
 * What an ability set off arrived somewhere: a missile hit, a rush ended, the time was up
 *
 * @beta
 */
export interface Strike {
	/** The unit that sent the ability on its way, by id */
	caster: number
	/** The level of the ability */
	level?: number
	/** The id of the ability whose effect arrived */
	ability: string
	/** Where the effect arrived, along the x axis */
	x: number
	/** Where the effect arrived, along the z axis */
	z: number
	/** The unit that was hit, where there is one */
	target?: number
	/** Set for the ones that hit an area */
	radius?: number
	/** What this arrival goes by, where the ability sets off several that do not look alike */
	impact?: string
	/** Which effect of the ability arrived (a missile, a delay, a zone at its end), by its place there (`effectIndex`) */
	effect?: number
}

/**
 * A unit in view that carries a buff, where it is in this frame
 *
 * @beta
 */
export interface AuraSight {
	/** The unit */
	id: number
	/** The id of the buff the unit carries */
	buff: string
	/** Its feet */
	x: number
	/** Height of its feet above the world's zero, in world units */
	y: number
	/** Where its feet are, along the z axis */
	z: number
	/** How tall it is, and how wide */
	height: number
	/** How wide it is, in cells */
	radius: number
	/** The ability's look, which holds what the style draws */
	visual: AbilityLook
}

/**
 * Something an ability sent on its way, where it is in this frame
 *
 * @beta
 */
export interface MissileSight {
	/** Unique id of the missile */
	id: number
	/** The id of the ability that sent it */
	ability: string
	/** Who sent it, when the player knows */
	caster?: number
	/** Where it is, along the x axis */
	x: number
	/** Where it is, along the z axis */
	z: number
	/** How big it is, in cells */
	radius: number
	/** The way it is heading, in radians */
	heading: number
	/** How far it is with taking shape, 0..1, while it has not set off yet */
	forming?: number
	/** How much of its way it has come, 0..1, for the ones that go a known way */
	progress?: number
	/**
	 * How high the simulation's arc carries it above where it flies now, for what is thrown in one (the effect's `arc`):
	 * over what the look's own `arc` would make of it
	 */
	arc?: number
	/**
	 * On its way back to the caster (`EffectFields.returns`): `heading` is the way it flies now, back; what is drawn of
	 * it may face the way it went out, as a fist on a chain does
	 */
	returning?: boolean
	/** Which effect of the ability it is, by its place there (`effectIndex`): its look is that effect's (`AbilityLook.effects`) */
	effect?: number
	/** The ability's look, which holds what the style draws */
	visual: AbilityLook
}

/**
 * What abilities of one kind look like. A style is told what happens and draws it, every part of it
 * is optional: a style for something thrown only cares about missiles, one for a blast only about casts.
 *
 * @beta
 */
export interface SpellStyle {
	/** Called once for every visual that uses the style, before anything happens: a chance to get materials ready */
	warm?(visual: AbilityLook): void
	/** Called when a caster starts to cast an ability this style draws */
	windup?(event: Windup, visual: AbilityLook): void
	/** Called when an ability this style draws goes off */
	cast?(event: Cast, visual: AbilityLook): void
	/** Called when what an ability this style draws sent on its way arrives */
	strike?(event: Strike, visual: AbilityLook): void
	/** Called every frame with the units in view that carry a buff this style draws, none of them included */
	auras?(auras: AuraSight[]): void
	/** Called every frame with the missiles of this style that can be seen, none of them included */
	missiles?(missiles: MissileSight[]): void
	/** Called every frame with `dt` seconds since the last, to move what is drawn */
	update?(dt: number): void
	/** Frees everything the style made: meshes, materials and effects */
	dispose?(): void
}

/**
 * Makes a style for one renderer. Styles keep what they have drawn, so every renderer has its own
 *
 * @beta
 */
export type SpellStyleFactory = (context: SpellContext) => SpellStyle

/**
 * A number from 0 to 1 that is the same for the same input every time
 *
 * @beta
 */
export const noise = (n: number) => {
	const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
	return x - Math.floor(x)
}
