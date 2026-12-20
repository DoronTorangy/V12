/**
 * One model of a prefab about to be put down: a building by its type, or scenery by its model, where it would stand,
 * which way it faces (radians, as entities do) and how big, and whether the place suits it
 *
 * @beta
 */
export interface PrefabModel {
	/** A building of the game's, drawn with the model its type has */
	type?: string
	/** Scenery, by its path in `models/` */
	model?: string
	/** Where the model would stand, along x, in cells */
	x: number
	/** Where the model would stand, along z, in cells */
	z: number
	/** How high above the ground under it */
	y?: number
	/** Which way the model faces, in radians */
	yaw: number
	/** How big the model is drawn, along x, y and z */
	scale: [number, number, number]
	/** Whether the place suits the model; it is drawn tinted when it does not */
	fits: boolean
}
