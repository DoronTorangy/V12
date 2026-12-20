import type { Rgb } from '#client/client/render/kit'

/*
 * A video drawn into the picture (CI4): what the video lane's `picture` layer hands the stage (`Stage.videos`), and
 * what the stage's pass draws of it each frame. The pass itself is `videoPass.ts`, loaded as the first video asks
 */

/**
 * What the picture's pass draws of a video in a frame (CI4, the `picture` layer): pixels of the screen from its top
 * left, y down, as the page's are. Of the clip's time, the screen's size and the file's alone (`videoPlaneAt`)
 *
 * @beta
 */
export interface VideoPlaneFrame {
	/** The box's middle and its size, pixels */
	middle: [number, number]
	/** Width and height of the box in pixels, before its transitions scale it */
	size: [number, number]
	/**
	 * From a point of the screen (pixels from the box's middle) to where it is on the box as it was before its turn, its
	 * size and its transitions moved it: `x' = a x + c y + e`, `y' = b x + d y + f`, as `[a, b, c, d, e, f]`
	 */
	inverse: [number, number, number, number, number, number]
	/** How clear, 0 to 1 */
	opacity: number
	/** Where the picture is in the box, and the part of the file it shows: shares (x, y, width, height), as `fit` lays it */
	picture: [number, number, number, number]
	/** The part of the file shown, as shares (x, y, width, height) of it */
	source: [number, number, number, number]
	/** What a wipe leaves of the box: shares of it taken off its top, right, bottom and left */
	inset: [number, number, number, number]
	/** An iris: its middle (shares of the box) and its reach (pixels); none where the reach is below 0 */
	iris: [number, number, number]
	/** Round corners and a border, pixels; the border's colour */
	radius: number
	/** A border inside the box, pixels, of `borderColor` */
	border: number
	/** The colour of the border */
	borderColor: Rgb
	/** The colour filters as one: each of red, green, blue made of the file's red, green, blue and a constant (`[r, g, b, k]` three times) */
	color: [number, number, number, number, number, number, number, number, number, number, number, number]
	/** The colour taken out, how far from it, over how much more it comes back; none when left out */
	chroma?: { color: Rgb; threshold: number; soft: number }
}

/**
 * A video drawn into the picture (CI4): what `StageVideos.show` gives back (the renderer's `ScreenVideo`); `remove`
 * takes it out of the picture, the element left as it was
 *
 * @beta
 */
export interface StageVideoPlane {
	/** Takes it out of the picture and lets go of the texture and the pass */
	remove(): void
}

/**
 * Where the stage draws a video into its picture (CI4): under the screen's pass, so that its fade, letterbox, tint go
 * over it. `frame` is asked every frame for what to draw, with the screen's size and the file's (null: nothing this
 * frame); `z` is its stacking among the others
 *
 * @beta
 */
export interface StageVideos {
	/** Draws `element` into the picture from the next frame on, as `frame` says each frame, until `remove` */
	show(
		element: HTMLVideoElement,
		options: { z?: number; frame(screen: { width: number; height: number }, video: { width: number; height: number }): VideoPlaneFrame | null }
	): StageVideoPlane
}
