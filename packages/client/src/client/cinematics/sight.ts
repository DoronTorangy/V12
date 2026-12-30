import type { Vec2 } from '@v12-engine/engine'

/**
 * Something of the world that may stand between a cinematic's camera and what it looks at: scenery, a tree or a building
 * of the game's, a unit, by its id among those of its kind
 *
 * @beta
 */
export interface SightThing {
	/** What it is */
	kind: 'doodad' | 'tree' | 'building' | 'unit'
	/** Its id: a doodad's of the map, or the entity's */
	id: number
}

/**
 * A place of the world: `y` its height, as the ground's are (not over the ground)
 *
 * @beta
 */
export interface SightPoint {
	/** Across */
	x: number
	/** Up */
	y: number
	/** Deep */
	z: number
}

/**
 * What stands in a cinematic's way, asked and taken out before a shot begins (`Stage.sight`): the see-through of the
 * game (`GameView.world.seeThrough`) finds what hides a unit as it comes to stand there and fades it, which in a film is
 * seen to happen; here the film asks for the looks its shot will have and has what is in the way gone for all of it
 *
 * @beta
 */
export interface StageSight {
	/** The ground's height at a place */
	ground(x: number, z: number): number
	/**
	 * What a look from one place to another goes through, the nearest first, each once: scenery by its triangles,
	 * buildings, trees and the game's units by the boxes they are drawn in. The ground itself is not told. `skip` passes
	 * over what is known already
	 */
	between(from: SightPoint, to: SightPoint, skip?: (thing: SightThing) => boolean): SightThing[]
	/**
	 * Takes things out of the picture at once, whole, their shadows left; those taken out before and not among them are
	 * back at once. `grass`: where the grass is taken out too, each a round so many cells across its middle. Null: everything
	 * is back. The end of a cinematic does that by itself
	 */
	clear(things: readonly SightThing[] | null, grass?: readonly (Vec2 & { radius: number })[]): void
}
