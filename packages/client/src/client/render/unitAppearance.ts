/** What a building's rally flag and a unit's buff marker look like, as data (`GameView.units.rallyFlag`, `buffMarker`) */
import type { ModelDef } from '#client/client/looks'

/**
 * A rally flag as data (RV64): what the Look panels and `looks.json` carry. The ready-made pole and cloth where it
 * names no model
 *
 * @beta
 */
export interface RallyFlagLook {
	/** A model of the game's in the place of the pole and cloth: drawn once it has loaded, the pole and cloth meanwhile */
	model?: ModelDef
	/** The cloth's colour, or the model's: the owner's when left out */
	color?: [number, number, number]
	/** How big, times what it is made: 1 when left out */
	scale?: number
}

/**
 * A buff marker as data (RV64): the ready-made ball where it names no model
 *
 * @beta
 */
export interface BuffMarkerLook {
	/** A model of the game's in the place of the ball, in the buff's colour: the ball until it has loaded */
	model?: ModelDef
	/** How big, times what it is made: 1 when left out */
	scale?: number
	/** How far over the unit's head: 0.25 when left out */
	lift?: number
}
