import type { AimPiece, AimShape, Vec2 } from '@v12-engine/engine'

/** What an ability that is being aimed, or looked at, covers */
export interface Indicator {
	/** Where the caster stands */
	from: Vec2
	/** How far from the caster it reaches: a ring around it. Left out for what reaches everywhere, or only where the caster stands */
	range?: number
	/** The ground it covers */
	area?: AimShape
	/**
	 * What a game's own way of aiming draws in place of `area` (`Targeting.indicator`), for where the pointer is: pieces
	 * of the shapes there are, each at a place and turned its way
	 */
	pieces?: (pointer: Vec2 | null) => readonly AimPiece[] | undefined
	/** Where that ground lies: at the pointer, around the caster, or from the caster towards the pointer */
	at: 'pointer' | 'caster' | 'towards'
	/** The ground it covers is no farther from the caster than `range`, wherever the pointer is: a leap only goes so far */
	clamp?: boolean
}
