/*
 * A game's own passes over the picture (G2): an outline, a pixelation, a painterly filter, a heat haze. Each is WGSL the
 * renderer's chain draws (`fn shade(uv: vec2f, colour: vec4f) -> vec4f`, `@v12-engine/render`'s post/gamePasses.ts),
 * given as it is or by a maker, and says where in the chain it goes, before which of the client's own passes
 * (`PicturePlace`). Kept off until its shader is made, so that a pass is never drawn half-made the frame it comes; on
 * and off with the picture (`QualityKnobs.picture`) unless it is `essential`. Drawn by `lite/world/picturePasses.ts`
 */

/**
 * Where a pass of a game's own goes in the chain: before which of the client's passes. `taa` before the temporal blend
 * (the scene is drawn straight into it, jittered; as wide as the screen), `tone` after it and before the picture is
 * finished (the picture as drawn: linear, brighter than white where the picture is finished), `screen` after the
 * picture is finished and before the transitions between a cinematic's shots and the screen's frame (what most passes
 * want: the picture as it is seen), `end` after everything, over the bars
 *
 * @beta
 */
export type PicturePlace = 'taa' | 'tone' | 'screen' | 'end'

/**
 * What a pass's maker is told (`PicturePassMaker`): where it goes, and whether it sees the picture before it is
 * finished (linear, past white)
 *
 * @beta
 */
export interface PicturePassContext {
	/** Where the pass goes */
	before: PicturePlace
	/** Whether it is handed the picture before it is finished: linear, brighter than white */
	linear: boolean
}

/**
 * A pass's WGSL: as it is, or an object that carries it (`{ wgsl }`)
 *
 * @beta
 */
export type PicturePassWgsl = string | { readonly wgsl: string }

/**
 * What makes a pass of a game's own: its WGSL, at once or later
 *
 * @beta
 */
export type PicturePassMaker = (context: PicturePassContext) => PicturePassWgsl | Promise<PicturePassWgsl>

/**
 * Where a pass of a game's own goes, and when it is drawn
 *
 * @beta
 */
export interface PicturePassOptions {
	/** Before which of the client's passes it goes (`PicturePlace`): `screen`, after the picture is finished, when left out */
	before?: PicturePlace
	/** Its order among the game's passes at the same place: the lower first, then in the order they were added. 0 when left out */
	order?: number
	/**
	 * Drawn with the picture off too (`QualityKnobs.picture` `off`): a pass the game's look cannot do without (a
	 * pixelation, an outline the rules lean on). Off with the picture when left out, as the rest of the picture is
	 */
	essential?: boolean
	/** What it is called: in the list of passes, and the debug tools. `pass` when left out */
	name?: string
}

/**
 * A pass of a game's own declared with its game (`GameView.world.passes`): drawn in every scene of the world, in a game
 * and in the editor's view. Its WGSL (`wgsl`), or what makes it (`make`)
 *
 * @beta
 */
export interface PicturePassDef extends PicturePassOptions {
	/** What makes the pass's WGSL, at once or later */
	make?: PicturePassMaker
	/**
	 * The pass: WGSL that writes `fn shade(uv: vec2f, colour: vec4f) -> vec4f`, the picture's colour at `uv` in and what
	 * is written there out (what else it may read: `@v12-engine/render`'s post/gamePasses.ts)
	 */
	wgsl?: string
}

/**
 * A pass of a game's own over the picture, once added (`client.picture.addPass`)
 *
 * @beta
 */
export interface PicturePass {
	/** What it is called */
	readonly name: string
	/** Where it goes */
	readonly before: PicturePlace
	/** Its order among the game's passes there */
	readonly order: number
	/** Whether it is made and its shader is ready: drawn from then, while it is `enabled` */
	readonly ready: boolean
	/** Whether it is drawn now */
	readonly drawn: boolean
	/** Whether it is drawn while it is ready: on when added */
	enabled: boolean
	/** Takes it out of the chain */
	remove(): void
}
