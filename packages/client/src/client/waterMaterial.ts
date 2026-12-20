import type { Rgb } from '#client/client/render/kit'

/** What the water looks like, as the shader is told it */
export interface WaterShading {
	shallow: Readonly<Rgb>
	deep: Readonly<Rgb>
	/** How deep the water is where it has all of the deep colour, in world units */
	deepAt: number
	/** How deep it is where it no longer shows the ground through at the shore, in world units */
	shore: number
	/** The colour of what the water reflects when seen at a low angle. The sky's, the colour behind everything, when left out */
	sky?: Readonly<Rgb>
	/** The waves that roll in to the shore and down the rivers (`WaterWaves`, worked out): none when left out */
	waves?: WaveShading
}

/** The waves as the shader is told them: all of them given, in cells and seconds */
export interface WaveShading {
	/** How much of them shows, 0..1: 0 is none */
	strength: number
	/** Cells from a crest to the next */
	length: number
	/** Cells a second they come in at, and a river flows at */
	speed: number
	/** How far from the shore they are seen, in cells (up to `SHORE_REACH`) */
	reach: number
	/** The colour of their foam where they break */
	foam: Readonly<Rgb>
}
