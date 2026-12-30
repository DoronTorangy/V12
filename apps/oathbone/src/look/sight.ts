/**
 * What the player sees of the land, and what lies in the way of seeing it: the fog of war, black over all they have not walked yet, dim and
 * without its colours over what they have; and their people readable under trees. (What stops a look is the rules': `src/game/rules.ts`)
 */
import type { EntityView, FogBrightness, SeeThroughLook } from '@v12-engine/client'

export const sight: FogBrightness = {
	explored: 0.5,
	unexplored: 0,
	softness: 2,
	open: 0.3,
	close: 0.45,
	shroud: { drain: 0.75 },
	liftedInFilms: true
}

/** Theirs, or whoever can hurt or help them: a townsman behind a house is nobody's business */
const fights = (unit: EntityView): boolean => !!unit.own || !!unit.def.attacks?.length || !!unit.def.hero

/**
 * Crowns, rocks and roofs thin away round every unit in sight, theirs and the enemy's, and round the pointer; what is close to the camera
 * (a tall tree at the foot of the picture) is not drawn at all. Whoever is hidden still, by a house or a cliff, shows as a shape in their colour
 */
export const through: SeeThroughLook = {
	style: 'cutout',
	buildings: true,
	who: (unit) => unit.inSight && fights(unit as EntityView),
	opacity: 0.14,
	radius: 2.7,
	fade: 0.3,
	near: 0.5,
	pointer: 1.8,
	silhouettes: 0.6
}
