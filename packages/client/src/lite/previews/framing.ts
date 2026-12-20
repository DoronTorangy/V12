/**
 * Where a model's picture is taken from, with no renderer in it: the camera round a model's box as the client's
 * `ModelPreviews` and the editor's `ModelPictures` set Babylon's `ArcRotateCamera`, a model turned about its foot,
 * and the box of a box so turned.
 */

export type Point = [number, number, number]

/** How a model's picture is taken */
export interface PreviewShot {
	/** A side of the picture in pixels */
	size: number
	/** From where round the model (`ArcRotateCamera.alpha`): a model faces +Z, its front is seen from +Z */
	alpha: number
	/** From how high (`ArcRotateCamera.beta`, from straight above) */
	beta: number
	/** Vertical, in radians */
	fov: number
	/** `preview`: the taller of its height and width fills the picture, a tenth to spare, aimed at half its height.
	 * `picture`: its longest side by 0.62 over the tangent of half the view, aimed at its middle */
	fit: 'preview' | 'picture'
	/** What is behind it: r, g, b, a */
	clear: readonly [number, number, number, number]
	/** How bright the sky's light is (the sun's is 1.2) */
	ambient: number
}

/** The client's `ModelPreviews`: 96 pixels on a dark ground, from the front and a little to one side */
export const PREVIEW_SHOT: PreviewShot = { size: 96, alpha: Math.PI / 2 - 0.5, beta: 1.2, fov: 0.5, fit: 'preview', clear: [0.16, 0.15, 0.14, 1], ambient: 0.7 }

/** The editor's `ModelPictures`: 160 pixels, see-through round the model, from a little higher and farther round */
export const PICTURE_SHOT: PreviewShot = { size: 160, alpha: Math.PI / 2 - 0.6, beta: 1.0, fov: 0.8, fit: 'picture', clear: [0, 0, 0, 0], ambient: 0.8 }

/** The lights of both: a sky from above with a warm ground under it, a sun from above and in front */
export const PREVIEW_LIGHT = {
	sky: [0.2, 1, 0.1] as Point,
	ground: [0.35, 0.33, 0.3] as Point,
	sun: [-0.55, -1, -0.4] as Point,
	sunBright: 1.2
}

/** A model turned about the way up, as a copy's matrix (the engine's layout, Babylon's `RotationY`) */
export function turnMatrix(turn: number, out: Float32Array = new Float32Array(16)): Float32Array {
	const c = Math.cos(turn)
	const s = Math.sin(turn)
	out.fill(0)
	out[0] = c
	out[2] = -s
	out[5] = 1
	out[8] = s
	out[10] = c
	out[15] = 1
	return out
}

/** The box around a box turned about the way up */
export function turnedBox(min: Readonly<Point>, max: Readonly<Point>, turn: number): { min: Point; max: Point } {
	if (!turn) return { min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]] }
	const c = Math.cos(turn)
	const s = Math.sin(turn)
	const out = { min: [Infinity, min[1], Infinity] as Point, max: [-Infinity, max[1], -Infinity] as Point }
	for (const x of [min[0], max[0]])
		for (const z of [min[2], max[2]]) {
			const tx = x * c + z * s
			const tz = z * c - x * s
			out.min[0] = Math.min(out.min[0], tx)
			out.max[0] = Math.max(out.max[0], tx)
			out.min[2] = Math.min(out.min[2], tz)
			out.max[2] = Math.max(out.max[2], tz)
		}
	return out
}

/** Where a camera round a point stands (`ArcRotateCamera`: `alpha` round it, `beta` from straight above, `radius` away) */
export function orbit(target: Readonly<Point>, alpha: number, beta: number, radius: number): Point {
	return [target[0] + radius * Math.cos(alpha) * Math.sin(beta), target[1] + radius * Math.cos(beta), target[2] + radius * Math.sin(alpha) * Math.sin(beta)]
}

/** The camera of a shot of a box: all of the model in the picture, whatever its size */
export function shotCamera(
	min: Readonly<Point>,
	max: Readonly<Point>,
	shot: Pick<PreviewShot, 'alpha' | 'beta' | 'fov' | 'fit'>
): { position: Point; target: Point; fov: number; near: number; far: number } {
	const height = max[1] - min[1]
	const across = max[0] - min[0]
	const deep = max[2] - min[2]
	const target: Point = [(min[0] + max[0]) / 2, min[1] + height / 2, (min[2] + max[2]) / 2]
	const half = Math.tan(shot.fov / 2)
	if (shot.fit === 'picture') {
		const radius = (Math.max(across, height, deep, 0.01) * 0.62) / half
		return { position: orbit(target, shot.alpha, shot.beta, radius), target, fov: shot.fov, near: 0.01, far: radius * 4 + 100 }
	}
	// (models are small here, a unit or so: the camera comes close)
	const radius = (Math.max(height, across, deep, 0.01) / 2 / half) * 1.1
	return { position: orbit(target, shot.alpha, shot.beta, radius), target, fov: shot.fov, near: Math.max(0.001, radius * 0.01), far: radius * 4 }
}
