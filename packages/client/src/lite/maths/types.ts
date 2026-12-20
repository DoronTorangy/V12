/** The shapes the maths reads: anything with these fields will do (an entity's place, a ray's start, a Babylon vector) */

/** A point or a direction */
export interface XYZ {
	x: number
	y: number
	z: number
}

/** A rotation as a quaternion */
export interface XYZW {
	x: number
	y: number
	z: number
	w: number
}

/** Sixteen floats read as a matrix (`mat4.ts`): a matrix of its own, or sixteen of a batch's at an offset */
export type MatrixLike = ArrayLike<number>
