/**
 * The renderer: a canvas, the world's geometries, pictures, materials and batches of copies, a camera, the sun and
 * the sky, and a frame drawn from them.
 *
 * A **batch** is one geometry with one material drawn at many places: a kind of tree over a map, a unit's part over
 * an army, a single rock. Every pass (the view, each cascade of the sun's shadows) keeps its own buffer of the copies
 * it sees and draws them with one direct instanced draw; nothing is hidden or shown, no draw is indirect (Chrome
 * checks each indirect draw with a pass of its own: 1.1 to 1.6 ms a frame on the Moot, the spike of 2026-11-21).
 * A cascade is drawn again only in a frame where its box moved or something in it did; else last frame's depth stands.
 */
import {
	addRenderDraw,
	addTask,
	captureScreenshot,
	removeRenderDraw,
	removeTask,
	computeSamplerBinding,
	computeStorageBufferBinding,
	computeTextureBinding,
	computeUniformBufferBinding,
	createComputeSampler,
	createComputeTextureResource,
	createEngine,
	createFrameGraphContext,
	createRenderBindingSet,
	createRenderDraw,
	createRenderDrawTask,
	createRenderShader,
	createRenderTargetTexture,
	createStorageBuffer,
	createTexture2DFromExternalImage,
	createUniformBuffer,
	disposeEngine,
	disposeFrameGraphContext,
	disposeRenderBindingSet,
	disposeRenderTargetTexture,
	disposeUniformBuffer,
	enableSurfaceResizeObserver,
	getRenderTaskGpuTimings,
	invalidateComputeTextureResource,
	prepareRenderShader,
	type ComputeBindingDecl,
	type ComputeTextureResource,
	type EngineContext,
	type RenderBindingSet,
	type RenderDraw,
	type RenderDrawTask,
	type RenderShader,
	type RenderTarget,
	registerFrameGraphContext,
	setRenderTaskGpuTimingEnabled,
	setRenderDrawCount,
	setRenderDrawTaskTarget,
	startEngine,
	stopEngine,
	type StorageBuffer,
	updateStorageBuffer,
	updateUniformBuffer,
	withSampledDepthTexture
} from '@babylonjs/lite'
import { freeVertices } from './copies'
import { type Cover, createCovers } from './covers'
import { createShelves, drawFrom, type Stretch } from './shelves'
import {
	boxOf,
	copySpheres,
	cross,
	lookTo,
	type Mat4,
	multiply,
	normalized,
	orthographic,
	perspective,
	rolledUp,
	sidePlanes,
	sphereOf,
	type Vec3
} from './math'
import { CASCADES, FRAME_FLOATS, LAMP_SLICES, type MaterialKind, restoreSource, STANDARD, streamBytes, vertexBuffers, WORLD_FLOATS } from './shaders'
import { createFrameTimes, PART } from './frameTimes'
import { createLamps, type LampBin, type Lamps } from './lamps'
import { createLayers, type Glowing, type GlowSettings, type Moving, type Outline, type Outlined, type Outlines } from './layers'
import { MIST_FLOATS, type MistState, writeMist } from './mist'
import { type WitherState, writeWither } from './wither'
import { createBehind } from './behind'
import { remember } from './deviceMemo'
import { createPicture, type PictureSettings, type PictureView } from './picture'
import { addPostPass, GAME_PASS_SLOTS, type PostPass, type PostPassOptions, type PostPlace } from './post/gamePasses'
import { passSource } from './post/shaders'
import {
	addPlane,
	boxOut,
	type CascadeEye,
	cascadeCull,
	callsSunlit,
	type CasterTag,
	type CastsHook,
	copyCast,
	copyOut,
	type Cull,
	createCull,
	createReadView,
	type GeometryParts,
	nearestOfCopies,
	nearestRead,
	partRuns,
	placeStale,
	setReadView,
	type Sweep,
	wholeCast
} from './culling'
import { createDataTexture, type DataTexture, type DataTextureOptions, deviceOf } from './textures'
import { type DebugDraw, debugDrawOf, debugPipeline, lineIndices } from './debugDraws'
import { type PictureSampling, samplingKey } from './sampling'
import { createStream, type Stream, type StreamOptions } from './streams'
import { type Capture, captureOf, type CaptureOptions, createSideView, type SideView, type ViewOptions } from './views'

/**
 * A mesh's points on the card, shared by every batch that draws it
 *
 * @beta
 */
export interface Geometry {
	/** How many indices it was made with: the count drawn */
	readonly indexCount: number
	/** How many triangles: its indices over three */
	readonly triangles: number
	/** How many vertices: its positions over three */
	readonly vertices: number
	/** The sphere around its points: its own at first, or what `bounds` last said */
	readonly centre: readonly [number, number, number]
	/** The radius of the sphere around its points */
	readonly radius: number
	/** Writes positions again from vertex `first` on (three floats each); the sphere is not moved: `bounds` does */
	writePositions(data: Float32Array, first?: number): void
	/** Writes a stream again from vertex `first` on */
	writeStream(name: string, data: StreamData, first?: number): void
	/** Writes indices again from index `first` on; the count drawn stays what the geometry was made with */
	writeIndices(data: Uint32Array, first?: number): void
	/**
	 * The sphere its copies are culled by, where its points moved, and the box of its points (min, max) where it is
	 * known: what reads the shadows is looked for by it (`stats.nearestRead`), the sphere's box where none is given
	 */
	bounds(centre: readonly [number, number, number], radius: number, box?: ArrayLike<number>): void
	/** @internal The box of its points in its own space (min, max): its own at first, as `bounds` says after */
	readonly box: Float32Array
	/** Frees its buffers on the card, once no batch draws it */
	dispose(): void
	/** Its positions' buffer on the card @internal */
	readonly positions: StorageBuffer
	/** Its indices' buffer on the card @internal */
	readonly indices: StorageBuffer
	/** @internal The streams it was given, by name */
	readonly streams: Map<string, StorageBuffer>
}

/**
 * A stream's values: floats, or bytes or shorts for a stream of that format (`VertexStream.format`)
 *
 * @beta
 */
export type StreamData = Float32Array | Uint8Array | Uint16Array

/**
 * A mesh's points as they are sent to the card (`Renderer.geometry`)
 *
 * @beta
 */
export interface GeometryData {
	/** Three floats a vertex */
	positions: Float32Array
	/** Three a triangle, into the vertices */
	indices: Uint32Array
	/** As the stream `normal` (three floats a vertex) */
	normals?: Float32Array
	/** As the stream `uv` (two floats a vertex) */
	uvs?: Float32Array
	/** Any other stream a kind of material reads, by its name */
	streams?: Record<string, StreamData>
}

/**
 * A block of uniforms of a kind's own: its floats, kept and written in place by who owns it; `write` sends them
 *
 * @beta
 */
export interface Uniforms {
	/** Its floats, written in place */
	readonly data: Float32Array
	/** What a kind's material binds (`KindMaterialOptions.resources`) */
	readonly resource: unknown
	/** Sends `data` to the card */
	write(): void
	/** Frees its buffer on the card */
	dispose(): void
}

/**
 * A picture on the card, with its mips
 *
 * @beta
 */
export interface Picture {
	/** The texture as a material binds it @internal */
	readonly resource: ComputeTextureResource
	/** A view of its texture with every mip @internal */
	readonly view: GPUTextureView
	/** The sampler of its own sampling, as it was made with (`Renderer.picture`'s `sampling`): what a kind's binding of it takes */
	readonly sampler: unknown
	/** Frees its texture on the card: nothing drawn with it after. Safe twice */
	dispose(): void
}

/**
 * A standard material (`Renderer.material`): a colour, a picture, how its alpha is taken, the sun and the sky
 *
 * @beta
 */
export interface MaterialOptions {
	/** Its colour, the picture multiplied by it (white) */
	colour?: readonly [number, number, number]
	/** How much of what is behind shows through a `blend` material (1: none) */
	opacity?: number
	/** Its picture, by the geometry's `uv`: none where left out */
	picture?: Picture
	/** `opaque`; `cutout`: the picture's alpha under `alphaCutOff` leaves a pixel out; `blend`: drawn after the rest, over it */
	alpha?: 'opaque' | 'cutout' | 'blend'
	/** The alpha under which a `cutout` material's pixel is left out (0.4) */
	alphaCutOff?: number
	/** Its colour as it is, no light */
	unlit?: boolean
	/** Whether the sun's shadows fall on it (true) */
	receivesShadows?: boolean
	/** Only the faces towards the camera (the default) */
	backFaceCulling?: boolean
}

/**
 * What a kind's own material is made of
 *
 * @beta
 */
export interface KindMaterialOptions {
	/** The kind's variant (`MaterialKind.view(flags)`) */
	flags?: string
	/** The declarations of the kind's group of bindings (group 1) and what each is bound to, by name */
	bindings: readonly ComputeBindingDecl[]
	/** What each of the bindings is bound to, by its name: a picture's resource, `Uniforms.resource`, a sampler */
	resources: Record<string, unknown>
	/** Only the faces towards the camera (true) */
	backFaceCulling?: boolean
	/** Drawn over what is behind it, after everything that is not blended, and writing no depth */
	blend?: boolean
	/** When in the view's pass it is drawn: with the rest; after every other thing that hides (the ground, whose
	 * pixels are the dearest and are then shaded only where nothing covers them); or, blended, its place among the
	 * blended by a number, lowest first */
	order?: 'first' | 'last' | number
}

/**
 * What a batch is drawn with: a kind of material, its variant and what its bindings are bound to
 *
 * @beta
 */
export interface Material {
	/** The kind of material: its shaders and what it reads of a vertex and of a copy */
	readonly kind: MaterialKind
	/** The kind's variant (`MaterialKind.view(flags)`): '' for the plain one */
	readonly flags: string
	/** The declarations of the kind's group of bindings (group 1) @internal */
	readonly bindings: readonly ComputeBindingDecl[]
	/** What each binding is bound to, by name @internal */
	readonly resources: Record<string, unknown>
	/** Only the faces towards the camera */
	readonly backFaceCulling: boolean
	/** Drawn over what is behind it, after everything that is not blended, and writing no depth */
	readonly blend: boolean
	/** When in the view's pass it is drawn: with the rest, after every other thing that hides, or its place among the blended */
	readonly order: 'first' | 'last' | number
}

/**
 * How a batch is drawn beside its geometry, material and copies (`Renderer.batch`)
 *
 * @beta
 */
export interface BatchOptions {
	/** Whether its copies throw the sun's shadow */
	castsShadows?: boolean
	/** Whether the view draws it (true). False for what only casts: a simpler shape standing in for a model's shadow */
	seen?: boolean
	/** What a copy carries beside its matrix, `kind.copyFloats(flags)` floats each (a `tinted` standard material: a
	 * tint, rgb, and how much of the copy is there in a): kept by the batch and read as the matrices are; `touch`
	 * says it changed too */
	extra?: Float32Array
	/** How much farther than its sphere a copy may reach, in cells: a tree's sway in the wind, a copy a shader moves */
	margin?: number
	/** Its copies move most frames (a unit's part): never taken as still by the shadows */
	moving?: boolean
	/** What its casters are to the game's code that decides whether each casts (`Renderer.casters.casts`) */
	caster?: CasterTag
	/** Whether it is drawn into the velocity's layer in the frames it is touched in (layers.ts), so that the temporal
	 * blend follows it: what `moving` says where left out. Its kind must have a shader for the layer; a batch in
	 * `parts`, of a side view or of a material that blends has none (what is behind a blend keeps its own velocity), but a blended one's where it is `true` here */
	velocity?: boolean
	/** How many cascades of the sun's shadows a copy is cast into at most: the nearest of those its shadow falls in
	 * (the client's `MapShadows.unitsCascades`, 2), where the cascades cull (`casters.cull`). A batch of units' casters
	 * (`caster.unit`) leaving it out takes `Renderer.casters.unitsCascades`; 0 or none: every one it falls in. Copies
	 * alone: a batch in parts or kept by its box is cast into every one */
	cascadesMost?: number
	/** A geometry of many things merged, in the world's own place (one copy, its matrix the identity): drawn in
	 * parts, each pass the runs of them it sees, a direct draw a run */
	parts?: GeometryParts
	/** Small things: a copy (or a part) farther than `near` from the eye casts no shadow, each stopping at its own
	 * distance over the last `fade` cells before it */
	smallCasts?: { near: number; fade: number }
	/** Many small copies near each other (a chunk of grass): a pass keeps all of them or none, by this box of the
	 * world around them (the least x, y, z and the greatest: read each time the batch is culled, written by who owns
	 * it), no copy looked at; they are sent as they are when touched, and the first `limit` of them drawn */
	box?: Float32Array
	/** The side view it is drawn in, and no other: a model on a portrait's stage (views.ts). The main view's where left out */
	view?: SideView
}

/**
 * One geometry with one material at many places
 *
 * @beta
 */
export interface Batch {
	/** What it draws at each copy */
	readonly geometry: Geometry
	/** What it is drawn with now (`use`) */
	readonly material: Material
	/** Every copy's matrix, 16 floats each. Written in place by who owns the batch; `touch` says so */
	readonly matrices: Float32Array
	/** How many copies there are now, the first of `matrices` (`touch` changes it) */
	readonly count: number
	/** The copies were written (all, or `count` changed within the capacity): each pass keeps its own again.
	 * `from` and `to`: only the copies from the one to before the other moved (the rest stand as they did) */
	touch(count?: number, from?: number, to?: number): void
	/** What the copies carry beside their matrices was written, `from` to before `to`, and nothing else: the copies
	 * each pass keeps are sent again as they are, none culled again */
	touchExtra(from?: number, to?: number): void
	/** A batch with a `box` draws its first `count` copies at most from now on: fewer of a chunk far off, in the
	 * order its owner laid them */
	limit(count: number): void
	/** Draws a run of its geometry's indices in place of all of them, from now on: a lighter shape made of the same
	 * vertices (three levels of a tuft in one geometry) */
	range(first: number, count: number): void
	/** Drawn with another material from now on: one of the same kind that reads the same of a copy and does not
	 * blend (the variant that may leave pixels out, while it must). The copies and their buffers stay; a material's
	 * draws are made the first time it is used and kept */
	use(material: Material): void
	/** Its vertices moved though no copy did (a pose changed, which its shader reads elsewhere than in a copy): the
	 * cascades it is in are drawn again and the velocity's layer has it this frame; no copy is culled or sent again */
	animated(): void
	/** Of a batch with a velocity: every copy's matrix as the frame before had it, kept by the renderer (copied from
	 * `matrices` after each frame it was touched in). Who moves a copy into another's place moves its 16 floats here too */
	readonly previous: Float32Array | undefined
	/** Outlines a copy in a style (`Renderer.outlines.style`) as part of a thing (the copies of one number are outlined
	 * as one shape; things that touch each keep an edge), or no longer (`undefined`). Marked by its place among the
	 * batch's copies: who moves a copy into another's place marks it again */
	outline(copy: number, style: Outline | undefined, thing?: number): void
	/** Has the batch glow in a colour (what its material shines with, times how much: the client's `colorOf`), or no
	 * longer (`undefined`, or black) */
	glow(colour: readonly number[] | undefined): void
	/** Taken out of every pass, its copies' buffers freed */
	dispose(): void
}

/**
 * A view's camera, written in place by the game and read each frame
 *
 * @beta
 */
export interface CameraState {
	/** Where it is */
	position: Vec3
	/** The point it looks at */
	target: Vec3
	/** Vertical, in radians */
	fov: number
	/** How near it sees, in cells: depth 0 */
	near: number
	/** How far it sees, in cells: depth 1 */
	far: number
	/** The horizon tilted, in radians about the way it looks (a cinematic's shot): level where left out */
	roll?: number
	/** Drawn without perspective, `halfHeight` cells from the view's middle to its top (an editor's top view) */
	ortho?: { halfHeight: number }
}

/**
 * The sun: its light and its shadows, written in place by the game and read each frame
 *
 * @beta
 */
export interface SunState {
	/** The way its light travels */
	direction: Vec3
	/** Its light's colour, as bright as it is */
	colour: Vec3
	/** How far from the camera shadows are drawn */
	shadowDistance: number
	/** 0 an even split of that distance into the cascades, 1 a logarithmic one */
	lambda: number
	/** Whether it throws shadows: none, no cascade drawn */
	shadows: boolean
}

/**
 * The sky's light, from above and from below, written in place by the game and read each frame
 *
 * @beta
 */
export interface SkyState {
	/** Towards the sky */
	direction: Vec3
	/** The light from the sky */
	colour: Vec3
	/** The light from below */
	ground: Vec3
}

/**
 * The world's terms every material of the view applies after its own light
 *
 * @beta
 */
export interface WorldState {
	/** Whether the fog of war darkens the map (the renderer's `fogOfWar` texture: 1 seen, 0 never) */
	fogOfWar: boolean
	/** How bright the fog of war has to leave a place for the scenery on it to stand there: darker, it is down under the ground, and comes up as the fog opens (`fogRisen`). Left out, it stands whatever the fog */
	fogHides?: number
	/** Ground seen once and not now (as bright as `brightness` in the fog's texture) loses its colours, `drain` of them, 0..1. Left out, it is only darker */
	fogDrain?: { drain: number; brightness: number }
	/**
	 * What lies over ground the fog of war never let see, so that the dark is no hole in the picture: a very dark murk, slowly on the move,
	 * how bright it is at its brightest (0..1, as the eye sees it) and the seconds it has moved for. Not over what glows
	 * (`worldFogOfGlow`). Left out, it is as black as the fog's texture says
	 */
	fogMurk?: { brightness: number; time: number }
	/** Beyond the map's playable bounds: what is out of them goes to a colour */
	beyond?: { bounds: readonly [number, number, number, number]; colour: Vec3; margins: readonly [number, number, number, number]; fade: number }
	/** Over how far, before their end, the sun's shadows fade out, in cells along the view */
	shadowFade: number
	/** The scene's fog: nothing of a colour is left past `end` */
	haze?: { start: number; end: number; colour: Vec3 }
	/** The clouds' shadows: the renderer's `cloudPicture` (its alpha) drifting over the map; `masked` where
	 * `cloudMask` (its alpha, a texel a cell) says where clouds are */
	clouds?: { drift: readonly [number, number]; repeat: number; strength: number; masked?: boolean }
	/** The mist: a layer on the ground and up to eight areas of it (mist.ts) */
	mist?: MistState
	/** The land that dies where the renderer's `witherField` says (wither.ts) */
	wither?: WitherState
}

/**
 * How a renderer is made (`createRenderer`): what is left out taken as said beside each
 *
 * @beta
 */
export interface RendererOptions {
	/** The map's size in cells: the size of the fog of war's and the cloud mask's textures */
	map?: { width: number; depth: number }
	/** A cascade's side in texels (2048) */
	shadowMapSize?: number
	/** How many cascades the sun's shadows are in, 2 or 3 (3) */
	cascades?: number
	/** What the view's target is cleared to at first: the colour behind everything (`Renderer.clearColour`) */
	clearColour?: readonly [number, number, number]
	/** Whether copies out of a pass's view are left out of its draw (true). Off for measuring what it saves */
	cull?: boolean
	/** Whether a cascade nothing moved in keeps last frame's depth (true) */
	shadowCache?: boolean
}

/**
 * What a frame drew
 *
 * @beta
 */
export interface FrameStats {
	/** How many frames have been drawn */
	frames: number
	/**
	 * The card's time of a frame, over the last second, while the frame is timed (`Renderer.timePasses`) and the card
	 * stamps its passes (WebGPU's `timestamp-query`): each frame's from the start of its first pass to the end of its
	 * last, a frame or two behind, averaged. Passes overlap on the card, so it is not their sum. None while not timed
	 */
	gpuMs?: number
	/** The draws of the view's pass and the cascades drawn, the view's clear counted as one */
	draws: number
	/** Copies and triangles in the view's pass */
	copies: number
	/** The triangles in the view's pass */
	triangles: number
	/** How many cascades of the sun's shadows were drawn again this frame (the rest kept last frame's depth) */
	cascadesDrawn: number
	/** Of those, how many drew their still layer again (the rest only put it back and drew what moves) */
	stillDrawn: number
	/**
	 * Of the main view, the cascades no pixel reads this frame, not drawn: each ends nearer the camera than the nearest
	 * of what the view draws that reads the shadows (`nearestRead`, along the view; 0 where every cascade may be read;
	 * worked out no nearer than the cascades' ends tell apart, so not always to the cell)
	 */
	unread?: number
	/** Of the main view, how near along it the nearest of what it draws that reads the shadows is, in cells (0: not looked for) */
	nearestRead?: number
	/** What each cascade keeps, drawn this frame or not: its draws, copies and triangles */
	cascades: { draws: number; copies: number; triangles: number }[]
	/** Of the main view: the screen's frames left out under `Renderer.maxFps`, since the renderer was made */
	skipped?: number
	/** The card's time of each pass of a frame, in milliseconds, by its name (the frame graph's tasks of one name
	 * summed: `view`, `view, blended`, `cascade 0`, `cascade 0, still`, the picture's passes), over the last second, the
	 * heaviest first: while `Renderer.timePasses` is on and the card times them (WebGPU's `timestamp-query`), a frame
	 * or two behind. Passes may overlap on the card: their sum is not the frame's (`gpuMs`) */
	passTimes?: { name: string; ms: number }[]
	/**
	 * What the renderer's frame takes on the processor, by part (`FRAME_PARTS`, in their order), in milliseconds a
	 * frame over the last second, while it is timed (`Renderer.timePasses`): the game's own frame (`onFrame`'s
	 * callbacks), the side views, culling the main view, the picture's passes, the cascades, the uniforms, the copies
	 * sent to the card and encoding and submitting the frame. The card works on a frame while the next is made: the
	 * processor's time and the card's (`gpuMs`) overlap, and neither is the time between two frames
	 */
	cpu?: { name: string; ms: number }[]
}

/**
 * The renderer: a canvas, the world's geometries, pictures, materials and batches of copies, a camera, the sun and
 * the sky, and a frame drawn from them
 *
 * @beta
 */
export interface Renderer {
	/** Lite's engine under it */
	readonly engine: EngineContext
	/** The main view's camera, written in place */
	readonly camera: CameraState
	/** The sun, written in place */
	readonly sun: SunState
	/** The sky's light, written in place */
	readonly sky: SkyState
	/** The world's terms every material of the view applies, written in place */
	readonly world: WorldState
	/** The lamps: lights at a place with a reach, added, moved and removed by the game (lamps.ts) */
	readonly lamps: Lamps
	/** The outlines' styles (layers.ts): a batch's copies are outlined in one by `Batch.outline` */
	readonly outlines: Outlines
	/** The glow of the batches given one (`Batch.glow`): how bright, how wide, at what size; read every frame */
	readonly glow: GlowSettings
	/** The sun's shadows' quality, set at any time: how many cascades (2 or 3: with 2 the same reach in two parts)
	 * and a cascade's side in texels (its targets made again) */
	readonly shadows: { cascades: number; size: number }
	/**
	 * The parts of the canvas something opaque of the page lies over, a game's panels, in shares of its width and height
	 * from its top left, 8 at most: nothing is worked out there, and they are black. None (`[]`) at first
	 */
	covers: readonly Cover[]
	/** What the view's target is cleared to: the colour behind everything */
	clearColour: readonly [number, number, number]
	/** The main view as its last frame had it: its view and projection without the jitter (the engine's layout, 16
	 * floats), its four sides as planes (a, b, c, d each, of length 1, a point inside where a*x + b*y + c*z + d >= 0),
	 * its width over its height. Not to be written to */
	readonly viewProjection: Mat4
	/** The main view's four sides as its last frame had them, as planes (a, b, c, d each): not to be written to */
	readonly viewPlanes: Float32Array
	/** The main view's width over its height, as its last frame had it */
	readonly aspect: number
	/** Has the card make ready what a material's draws need (its pipelines for the view's pass and a cascade's)
	 * without holding a frame up; resolves when they are */
	prepare(material: Material): Promise<void>
	/** Resolves when every pipeline of the materials made into batches or prepared so far is ready: what a loading
	 * screen waits on before the first frame that shows the world */
	ready(): Promise<void>
	/** The passes after the view's (picture.ts): `settings` is read every frame, a stage that is off costs no pass;
	 * `reset` has the temporal blend start over; `passes` is how many the last frame drew. `addPass`: a game's own pass
	 * over the picture, in WGSL, at one of the old chain's places (post/gamePasses.ts): drawn once the card has made
	 * its shader with nothing wrong, while it is on; none added, none drawn */
	readonly post: {
		readonly settings: PictureSettings
		reset(): void
		readonly passes: number
		addPass(place: PostPlace, wgsl: string, options?: PostPassOptions): PostPass
	}
	/** The map's size in cells, which the fog of war's and the cloud mask's textures are as big as. Set to another:
	 * both made again at it (all seen, clouds everywhere, until written) and every binding set that reads them follows;
	 * the same objects (`fogOfWar`, `cloudMask`) throughout */
	map: { readonly width: number; readonly depth: number }
	/** A byte a cell, 255 where seen: written by the game (a rectangle at a time), read with `world.fogOfWar` on */
	readonly fogOfWar: DataTexture
	/** 256 by 256, its alpha the clouds; `mips()` after it is written */
	readonly cloudPicture: DataTexture
	/** A texel a cell, its alpha where clouds are */
	readonly cloudMask: DataTexture
	/** Four bytes a cell, read with `world.wither`: how dead the land is there (0 to 255), how much of that is fed still
	 * (the rest a scar), how high its ground lies between `wither.heights`, nothing. All alive until written */
	readonly witherField: DataTexture
	/** A texture of the game's own data, for a kind's bindings */
	texture(options: DataTextureOptions): Promise<DataTexture>
	/** How far behind each pixel what hides stands, along the view, in cells: a texture as large as the view's picture for a
	 * kind that blends in the main view (`textureBinding(name, at, { sampleType: 'unfilterable-float' })`, read with
	 * `textureLoad` at the pixel's own place). One pass more a frame from the first time it is asked for */
	behind(): Promise<unknown>
	/** A mesh's points sent to the card, for batches to draw */
	geometry(data: GeometryData): Geometry
	/** A block of uniforms for a kind's bindings, `data` its floats (a multiple of four) */
	uniforms(data: Float32Array): Uniforms
	/**
	 * An image sent to the card as a picture with its mips, for a material, sampled as `sampling` says (the renderer's
	 * own where it says nothing); `Picture.dispose` frees it
	 */
	picture(source: ImageBitmap | ImageData | HTMLCanvasElement | OffscreenCanvas, sampling?: PictureSampling): Promise<Picture>
	/** The sampler of a sampling (one for each alike): what a kind's binding of a picture's sampler takes */
	sampler(sampling?: PictureSampling): unknown
	/** A standard material: a colour, a picture, the sun and the sky. `tinted` where its batches' copies carry a tint */
	material(options: MaterialOptions & { tinted?: boolean }): Material
	/** A material of a kind of the caller's own */
	kindMaterial(kind: MaterialKind, options: KindMaterialOptions): Material
	/** The samplers a kind's bindings want: a picture's (trilinear, repeating) and a map's (linear, clamped) */
	readonly samplers: { picture: unknown; map: unknown }
	/** A batch of `capacity` copies at most, `count` of them given now in `matrices` (which the batch keeps and reads) */
	batch(geometry: Geometry, material: Material, matrices: Float32Array, count: number, options?: BatchOptions): Batch
	/** Many copies of a few vertices with no geometry, each a record of the caller's own (streams.ts): particles, ribbons */
	stream(options: StreamOptions): Stream
	/** Another view (views.ts): its own camera, lights, batches and target, drawn when asked or with every frame */
	view(options?: ViewOptions): Promise<SideView>
	/** The main view drawn once more as its last frame was, at `scale` times its pixels, through the picture's passes, and read back */
	capture(options?: CaptureOptions): Promise<Capture>
	/** The canvas as the next frame leaves it: what the screen shows, read back */
	screenshot(): Promise<Capture>
	/** Called at the start of every frame, before anything is culled: where the game moves the camera and its batches */
	onFrame(callback: (deltaMs: number) => void): () => void
	/** Hears what a callback of `onFrame` threw: the frame goes on to the next callback and is drawn, and the loop
	 * runs on unless who hears stops it. With nobody hearing, what was thrown is thrown on, as it was */
	onError(callback: (error: unknown) => void): () => void
	/** Starts drawing, or again after `stop`; resolves after the first frame */
	start(): Promise<void>
	/** Stops drawing: no frame is asked for until `start` */
	stop(): void
	/** The most frames a second it draws (0: as many as the screen shows). A frame in between is left out whole: no
	 * callback of `onFrame`, nothing culled, encoded or sent, the canvas showing what it showed; `onFrame`'s time is
	 * from the last frame drawn */
	maxFps: number
	/** Whether it is drawing: after `start`, until `stop` */
	readonly running: boolean
	/** The picture's targets made again at the canvas's size where it changed (the canvas itself follows its place on
	 * the page each frame). The frame asks for it by itself once a new size has held a few frames */
	resize(): Promise<void>
	/** Stops, and frees the card: every target, buffer and texture with the device. Nothing of the renderer is used after */
	dispose(): void
	/** What the last frame drew, a copy, with the card's time and the frames left out */
	stats(): FrameStats
	/** Times the frame (on) or stops (off: none timed, as it starts): the card's passes (`stats().gpuMs`, `passTimes`)
	 * and the renderer's parts on the processor (`stats().cpu`), while on. A timestamp a pass and a read back a frame,
	 * so asked only while wanted (the quality's offer of a lower preset, the stats window) */
	timePasses(on: boolean): void
	/** A debug view: 1 shows how much of the sun reaches each pixel */
	debug: number
	/** What the cascades leave out: the floor shadows fall to (the lowest ground, less a little) and the farthest one
	 * reaches (the map from end to end), which a caster out of the view is kept by; how far past the view's edges a
	 * caster is kept whatever its shadow; whether the cascades cull what they keep at all (`cull`: false keeps all that
	 * is in a cascade's own box, small and far too: the client's `MapShadows.cull`); the game's code deciding thing by
	 * thing whether it casts, over the culling (`casts`: the client's `WorldShadows.casts`, asked for each copy in each
	 * cascade every frame); whether the cascades no pixel of the view reads are left out (`reach`: the nearest of what
	 * the view keeps that reads the shadows looked for each frame, `stats.nearestRead`; true when left alone); how many
	 * cascades a unit's copy is cast into at most, the nearest of those its shadow falls in (`unitsCascades`: of the
	 * batches whose `caster.unit` is set and that say no `cascadesMost` of their own, read every frame; the client's
	 * `MapShadows.unitsCascades`; 0 or none: every one) */
	readonly casters: { floor: number; longest: number; edge: number; cull: boolean; reach: boolean; casts?: CastsHook; unitsCascades?: number }
	/** The card under the renderer, for a pass of the caller's own into a texture (a picture baked of a model): its
	 * device, and what a geometry, a data texture and a picture are on it */
	readonly card: Card
}

/**
 * The renderer's things as the card has them (`Renderer.card`)
 *
 * @beta
 */
export interface Card {
	/** The renderer's device */
	readonly device: GPUDevice
	/** A geometry's buffers: its positions, its indices and its streams by name */
	buffers(geometry: Geometry): { positions: GPUBuffer; indices: GPUBuffer; streams: Map<string, GPUBuffer> }
	/** A view of a picture's texture (every mip) or of a data texture's */
	view(of: Picture | DataTexture): GPUTextureView
	/** A data texture's texture */
	texture(of: DataTexture): GPUTexture
}

/** @internal A pass's own view of a batch */
export interface Kept {
	/** Drawn as its geometry's sides (the wireframe's debug view: debugDraws.ts), twice the indices */
	lines?: boolean
	data: Float32Array
	/** Which copy of the batch each copy kept is */
	source: Uint32Array
	/** Of a batch drawn in parts: the runs kept (the first index and how many, a pair each) and how many */
	runs?: Uint32Array
	runCount: number
	triangles: number
	count: number
	/** How a draw in runs records itself (Lite's own hook of a draw, `_record`) */
	record?: (encoder: GPURenderPassEncoder) => void
	/** Where they are on the card, `data` its floats */
	place: Stretch
	draw: RenderDraw
	task: RenderDrawTask
	bindings: RenderBindingSet
	/** The draws of each material the batch was drawn with (`Batch.use`), once it has had more than one */
	made?: Map<Material, { draw: RenderDraw; task: RenderDrawTask; bindings: RenderBindingSet }>
}

/** @internal */
export interface BatchState extends Batch {
	material: Material
	spheres: Float32Array
	extra?: Float32Array
	/** Floats a copy takes in a pass's buffer: its matrix and what else it carries */
	stride: number
	margin: number
	kept: (Kept | undefined)[]
	moving: boolean
	/** The copies changed since each pass last kept them */
	dirty: boolean[]
	/** What the copies carry changed since each pass last sent them, from a copy to before another */
	extraDirty: boolean[]
	extraFrom: number
	extraTo: number
	parts?: GeometryParts
	smallCasts?: { near: number; fade: number }
	caster?: CasterTag
	/** `BatchOptions.cascadesMost` as given */
	cascadesMost?: number
	count: number
	box?: Float32Array
	/** The most copies drawn (`limit`), and the run of indices drawn (`range`: a count under 0 for all) */
	most: number
	rangeFirst: number
	rangeCount: number
	/** The buffers of the streams its kind reads, in the kind's order */
	streams: StorageBuffer[]
	/** What it keeps for the layers it is in (layers.ts) */
	velocity?: Moving
	outlined?: Outlined
	glowing?: Glowing
	/** Its vertices moved since the last frame (`animated`) */
	posed: boolean
	/** What is drawn changed since each pass last set its draw: how many copies, which indices, which material */
	redraw: boolean[]
	/** Makes its slot for a pass (`passes`): the pass's own buffer of its copies and its draw, where the pass draws it */
	show(pass: number): void
	/** Frees its slot for a pass */
	hide(pass: number): void
}

/** What a view's frame asks of the passes after its own: the picture's chain, or nothing where a side view has none */
export interface ViewChain {
	readonly processed: boolean
	jitter(count: number): readonly [number, number]
	frame(count: number, view: PictureView): void
}

/**
 * @internal A view as a frame draws it: the main one, or a side view's (views.ts). Each has its camera and lights, the
 * frame's uniforms as it sees them, its tasks, and a run of slots in every batch it draws: its own pass's, then one
 * for each of its cascades
 */
export interface View {
	readonly camera: CameraState
	readonly sun: SunState
	readonly sky: SkyState
	/** Its target's size in pixels */
	readonly width: number
	readonly height: number
	readonly picture: ViewChain
	/** Its first slot in a batch: its own pass's; its cascades' follow */
	readonly first: number
	/** What it draws: its own batches, or the main view's again */
	readonly batches: Set<BatchState>
	readonly frameData: Float32Array
	readonly frameWhole: Uint32Array
	readonly frameBuffer: UniformBuffer
	/** Its cascades (the main view's three, a side view's one or none): a side in texels, and each one's matrix,
	 * uniforms, last matrix and two tasks */
	mapSize: number
	readonly cascadeData: Float32Array[]
	readonly cascadeBuffers: UniformBuffer[]
	readonly lastCascade: Float32Array[]
	/** Its cascades a caster with copies in them was taken out of since they were drawn (a batch let go of): each drawn
	 * whole again, its still layer too, the next frame */
	readonly lost: boolean[]
	readonly stillTasks: RenderDrawTask[]
	readonly cascadeTasks: RenderDrawTask[]
	readonly viewTask: RenderDrawTask
	readonly blendTask: RenderDrawTask
	/** Its blended draws, and how many of them are in their task in their order */
	readonly blended: { draw: RenderDraw; order: number }[]
	laid: number
	/** Its draws of what hides that go after all the others of it (`order: 'last'`), and whether they are there in their task */
	readonly lasts: Set<RenderDraw>
	lastsLaid: boolean
	readonly lastView: Float32Array
	readonly viewCull: Cull
	readonly stats: FrameStats
	/** The lamps as binned for its camera: the main view's, a view of the world's own; none for a view of its own
	 * batches (unlit by them) or from the main view's camera (the main view's, as they are) */
	readonly lampBin?: LampBin
	/** From the main view's own camera (a capture): the main view's cascades and lamps as its last frame left them */
	readonly twin: boolean
	/** Of a side view of the world: the main view's batches it has slots in */
	readonly adopted?: WeakSet<BatchState>
	/** Of a side view with a map of the sun's shadows: once the map is there to bind */
	readonly ready?: Promise<void>
	/** What its draws bind as the frame's group */
	resources(): Record<string, unknown>
	/** Of a side view: what is told when it is let go of (a stream's draw in it) */
	readonly closing?: Set<() => void>
}

/** @internal A pass a batch keeps a slot for: a view's own, or one of its cascades (`cascade`: which; -1 the view's) */
export interface Pass {
	view: View
	cascade: number
}

/** @internal What a side view is made of in the renderer (views.ts asks, `ViewHost.open`) */
export interface ViewGiven {
	name: string
	/** The main view's batches again (`world`), from the main view's own camera too (`twin`); its own else */
	world: boolean
	twin: boolean
	camera: CameraState
	/** Its size, read each time it is drawn */
	size: { width: number; height: number }
	target: RenderTarget
	clear: GPUColorDict
	/** A side of its one map of the sun's shadows, in texels: 0 for none */
	shadowSize: number
	chain: ViewChain
}

/** @internal What views.ts asks of the renderer */
export interface ViewHost {
	readonly engine: EngineContext
	readonly canvas: HTMLCanvasElement
	readonly main: View
	/** The renderer's own sampler of pictures: a side view's picture's */
	readonly pictureSampler: unknown
	open(given: ViewGiven): View
	/** A view's frame: the main view's batches it has no slot in yet taken in, then `show` */
	show(view: View): void
	/** Its slots in every batch given back (its own batches taken apart), its uniforms, tasks and cascade freed */
	close(view: View): void
	/** Drawn with every frame from now on, before the main view; until what it gives back is called */
	live(draw: () => void): () => void
}

type UniformBuffer = ReturnType<typeof createUniformBuffer>

/**
 * A renderer on a canvas: WebGPU's device asked for, the view's, the cascades' and the picture's targets made; not
 * drawing until `start`
 *
 * @beta
 */
export async function createRenderer(canvas: HTMLCanvasElement, options: RendererOptions = {}): Promise<Renderer> {
	const engine = await createEngine(canvas, { msaaSamples: 1 })
	remember(deviceOf(engine))
	// (Lite fits the canvas to its place on the page before every frame: told its size as it changes, not asked each time,
	// which has the browser lay the page out in the middle of the frame)
	const unwatch = enableSurfaceResizeObserver(engine)
	let mapSize = options.shadowMapSize ?? 2048
	/** How many of the cascades the main view's shadows are in now */
	let cascadeCount = Math.min(CASCADES, Math.max(2, options.cascades ?? CASCADES))
	const culls = options.cull ?? true
	const caches = options.shadowCache ?? true
	const clear = options.clearColour ?? [0, 0, 0]

	// ---- the targets: the sun's cascades, the picture, the screen
	// (each cascade twice: the depth of what stands still, drawn when it changes, and the depth the view reads,
	// which is the still layer put back with what moves drawn over it)
	const cascadeTarget = (name: string, side = mapSize) =>
		createRenderTargetTexture(
			engine,
			{ lbl: name, dFormat: 'depth32float', depthClearValue: 1, depthCompare: 'less-equal', samples: 1, size: { width: side, height: side } },
			withSampledDepthTexture
		)
	const stills = Array.from({ length: CASCADES }, (_, at) => cascadeTarget(`cascade ${at}, still`))
	const cascades = Array.from({ length: CASCADES }, (_, at) => cascadeTarget(`cascade ${at}`))
	let picture = await createPicture(engine, canvas)
	const shelves = createShelves(engine, deviceOf(engine).queue)
	const layers = createLayers(engine, picture.layers.depth)

	// ---- the shaders, made as a material first needs each
	const frameBindings = [
		computeUniformBufferBinding('frame', { group: 0, binding: 0 }),
		computeTextureBinding('shadow0', { group: 0, binding: 1, sampleType: 'depth' }),
		computeTextureBinding('shadow1', { group: 0, binding: 2, sampleType: 'depth' }),
		computeTextureBinding('shadow2', { group: 0, binding: 3, sampleType: 'depth' }),
		computeSamplerBinding('shadowSampler', { group: 0, binding: 4, type: 'comparison' }),
		computeUniformBufferBinding('world', { group: 0, binding: 5 }),
		computeTextureBinding('fogOfWar', { group: 0, binding: 6 }),
		computeSamplerBinding('mapSampler', { group: 0, binding: 7, type: 'filtering' }),
		computeTextureBinding('cloudPicture', { group: 0, binding: 8 }),
		computeTextureBinding('cloudMask', { group: 0, binding: 9 }),
		computeSamplerBinding('repeatSampler', { group: 0, binding: 10, type: 'filtering' }),
		computeStorageBufferBinding('lampList', { group: 0, binding: 11, access: 'read' }),
		computeStorageBufferBinding('lampTiles', { group: 0, binding: 12, access: 'read' }),
		computeTextureBinding('witherField', { group: 0, binding: 13 })
	]
	const materialBindings = [
		computeUniformBufferBinding('material', { group: 1, binding: 0 }),
		computeTextureBinding('picture', { group: 1, binding: 1 }),
		computeSamplerBinding('pictureSampler', { group: 1, binding: 2, type: 'filtering' })
	]
	const shaders = new Map<string, RenderShader>()
	/** The pipelines being made ahead of their first draw (`prepare`), and the shaders already asked for */
	const preparing = new Set<Promise<void>>()
	const prepared = new Set<RenderShader>()
	const prepareShader = (pass: 'view' | 'cascade', shader: RenderShader | undefined): void => {
		if (!shader || prepared.has(shader)) return
		prepared.add(shader)
		// (a pipeline that could not be made ahead is made, and says why, when it is first drawn)
		const made = prepareRenderShader(shader, pass === 'view' ? picture.target : cascades[0].rt).catch(() => undefined)
		preparing.add(made)
		void made.then(() => preparing.delete(made))
	}
	/** A material's pipelines of the layers made ahead too (`layers.prepare`), waited for with the rest */
	const prepareLayers = (material: Material): void => {
		for (const made of layers.prepare(material)) {
			preparing.add(made)
			void made.then(() => preparing.delete(made))
		}
	}
	const shaderOf = (pass: 'view' | 'cascade', material: Material, debugDraw: DebugDraw = ''): RenderShader | undefined => {
		const { kind, flags, backFaceCulling } = material
		const blend = pass === 'view' && material.blend
		const key = `${kind.name} ${flags} ${pass} ${backFaceCulling} ${blend} ${material.bindings.length}${debugDraw && ` ${debugDraw}`}`
		let shader = shaders.get(key)
		if (!shader) {
			const source = pass === 'view' ? kind.view(flags) : kind.cascade(flags)
			if (!source) return undefined
			shader = createRenderShader(engine, {
				name: key,
				renderSource: source,
				bindings:
					pass === 'view'
						? [...frameBindings, ...material.bindings]
						: [computeUniformBufferBinding('cascade', { group: 0, binding: 0 }), ...material.bindings],
				vertexBuffers: vertexBuffers(kind.streams, kind.copyFloats(flags)),
				// (a front face is wound as the game's meshes are, Babylon's way: the side `VertexData.ComputeNormals` faces,
				// counter-clockwise on the screen under this renderer's projection. The sun sees both faces: thin things cast)
				primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: backFaceCulling && pass === 'view' ? 'back' : 'none' },
				...(blend && {
					target: {
						blend: {
							color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
							alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
						}
					}
				}),
				depth: { depthWriteEnabled: !blend, depthCompare: 'less-equal' },
				// (a debug view's own: the wireframe's lines, the overdraw's adding: debugDraws.ts)
				...(debugDraw && debugOptions(debugDraw))
			})
			shaders.set(key, shader)
		}
		return shader
	}

	/** What a debug view's draw changes of a kind's view pipeline (debugDraws.ts) */
	const debugOptions = (debugDraw: DebugDraw) => {
		const { primitive, target, depth } = debugPipeline(debugDraw)
		return {
			...(primitive && { primitive: { ...primitive, cullMode: 'none' as const } }),
			...(target && { target }),
			...(depth && { depth })
		}
	}

	// ---- what every draw reads
	const frameData = new Float32Array(FRAME_FLOATS)
	const frameBuffer = createUniformBuffer(engine, frameData)
	const cascadeData = Array.from({ length: CASCADES }, () => new Float32Array(16))
	const cascadeBuffers = cascadeData.map((data) => createUniformBuffer(engine, data))
	const lastCascade = cascadeData.map(() => new Float32Array(16))
	const shadowTextures = await Promise.all(cascades.map((made) => createComputeTextureResource(engine, made.depthTexture!, { sampleType: 'depth' })))
	const shadowSampler = createComputeSampler(engine, { compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' })
	const pictureSampler = createComputeSampler(engine, {
		minFilter: 'linear',
		magFilter: 'linear',
		mipmapFilter: 'linear',
		addressModeU: 'repeat',
		addressModeV: 'repeat',
		maxAnisotropy: 4
	})
	const mapSampler = createComputeSampler(engine, {
		minFilter: 'linear',
		magFilter: 'linear',
		addressModeU: 'clamp-to-edge',
		addressModeV: 'clamp-to-edge'
	})
	/** The samplers of pictures' samplings, by their key: the renderer's own is the picture sampler */
	const samplers = new Map<string, unknown>([[samplingKey(undefined), pictureSampler]])
	const samplerOf = (sampling: PictureSampling | undefined): unknown => {
		const key = samplingKey(sampling)
		let made = samplers.get(key)
		if (!made) {
			const [wrapU, wrapV, magFilter, minFilter, mips, anisotropy] = key.split(' ')
			const address = (wrap: string): GPUAddressMode => (wrap === 'clamp' ? 'clamp-to-edge' : wrap === 'mirror' ? 'mirror-repeat' : 'repeat')
			made = createComputeSampler(engine, {
				addressModeU: address(wrapU),
				addressModeV: address(wrapV),
				magFilter: magFilter as GPUFilterMode,
				minFilter: minFilter as GPUFilterMode,
				...(mips === 'none' ? { lodMaxClamp: 0 } : { mipmapFilter: mips as GPUMipmapFilterMode }),
				maxAnisotropy: Number(anisotropy)
			})
			samplers.set(key, made)
		}
		return made
	}
	const white = await createComputeTextureResource(
		engine,
		await createTexture2DFromExternalImage(engine, await createImageBitmap(new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1)), {})
	)

	// ---- the world's own textures and what its terms read
	let map = { width: Math.max(1, Math.floor(options.map?.width ?? 1)), depth: Math.max(1, Math.floor(options.map?.depth ?? 1)) }
	const fogOfWar = await createDataTexture(engine, { label: 'fog of war', width: map.width, height: map.depth, format: 'r8unorm' })
	fogOfWar.write(new Uint8Array(map.width * map.depth).fill(255))
	layers.fogOfWar = fogOfWar.resource
	const cloudPicture = await createDataTexture(engine, { label: 'clouds', width: 256, height: 256, format: 'rgba8unorm', mips: true })
	cloudPicture.write(new Uint8Array(256 * 256 * 4))
	cloudPicture.mips()
	const cloudMask = await createDataTexture(engine, { label: 'cloud mask', width: map.width, height: map.depth, format: 'rgba8unorm' })
	cloudMask.write(new Uint8Array(map.width * map.depth * 4).fill(255))
	const witherField = await createDataTexture(engine, { label: 'withering', width: map.width, height: map.depth, format: 'rgba8unorm' })
	witherField.write(new Uint8Array(map.width * map.depth * 4))
	const world: WorldState = { fogOfWar: false, shadowFade: 12 }
	const worldData = new Float32Array(WORLD_FLOATS)
	const worldBuffer = createUniformBuffer(engine, worldData)
	const lampStore = createLamps(engine)
	/** The frame's floats read as whole numbers: the lamps' slices */
	const frameWhole = new Uint32Array(frameData.buffer)
	const frameResources = () => ({
		frame: frameBuffer,
		shadow0: shadowTextures[0],
		shadow1: shadowTextures[1],
		shadow2: shadowTextures[2],
		shadowSampler,
		world: worldBuffer,
		fogOfWar: fogOfWar.resource,
		mapSampler,
		cloudPicture: cloudPicture.resource,
		cloudMask: cloudMask.resource,
		repeatSampler: pictureSampler,
		lampList: lampStore.main.list,
		lampTiles: lampStore.main.tiles,
		witherField: witherField.resource
	})

	// ---- the tasks, in a frame's order: the cascades, the view, the screen
	const callbacks = new Set<(deltaMs: number) => void>()
	const context = createFrameGraphContext(engine, { update: (deltaMs) => frame(deltaMs) })
	const stillTasks = stills.map((made, at) => createRenderDrawTask(engine, { name: `cascade ${at}, still`, target: made.rt, clear: true }))
	const cascadeTasks = cascades.map((made, at) => createRenderDrawTask(engine, { name: `cascade ${at}`, target: made.rt, clear: true }))
	const viewTask = createRenderDrawTask(engine, {
		name: 'view',
		target: picture.target,
		clear: true,
		clearColor: { r: clear[0], g: clear[1], b: clear[2], a: 1 }
	})
	/** What the page lies over, set for the frame */
	const setCovers = createCovers(engine, viewTask)
	let covers: readonly Cover[] = []
	// (the same target again: what hides, then what blends)
	const blendTask = createRenderDrawTask(engine, { name: 'view, blended', target: picture.target, clear: false })
	const behind = createBehind(engine, () => picture)
	for (let at = 0; at < CASCADES; at++) {
		addTask(context.frameGraph, stillTasks[at])
		addTask(context.frameGraph, cascadeTasks[at])
	}
	for (const task of [viewTask, behind.task, blendTask, ...layers.tasks, ...picture.tasks]) addTask(context.frameGraph, task)
	// the still layer put back: the first draw of each cascade's own task
	const restore = createRenderShader(engine, {
		name: 'cascade restore',
		renderSource: restoreSource,
		bindings: [computeTextureBinding('still', { group: 0, binding: 0, sampleType: 'depth' })],
		primitive: { topology: 'triangle-list' },
		depth: { depthWriteEnabled: true, depthCompare: 'always' }
	})
	const stillTextures = await Promise.all(stills.map((made) => createComputeTextureResource(engine, made.depthTexture!, { sampleType: 'depth' })))
	for (let at = 0; at < CASCADES; at++) {
		const bindings = createRenderBindingSet(restore, { still: stillTextures[at] })
		addRenderDraw(cascadeTasks[at], createRenderDraw(restore, bindings, { vertexCount: 3 }))
	}

	// ---- the world
	const batches = new Set<BatchState>()
	/** The blended draws, put into their task in their order once the first frame begins (and again when one is added) */
	const blended: { draw: RenderDraw; order: number }[] = []
	const camera: CameraState = { position: [0, 30, -30], target: [0, 0, 0], fov: 0.8, near: 1, far: 500 }
	const sun: SunState = { direction: [-0.5, -1, -0.4], colour: [1, 1, 1], shadowDistance: 120, lambda: 0.6, shadows: true }
	const sky: SkyState = { direction: [0, 1, 0], colour: [0.5, 0.5, 0.5], ground: [0.2, 0.2, 0.2] }
	const stats: FrameStats = {
		frames: 0,
		draws: 0,
		copies: 0,
		triangles: 0,
		cascadesDrawn: 0,
		stillDrawn: 0,
		cascades: Array.from({ length: CASCADES }, () => ({ draws: 0, copies: 0, triangles: 0 }))
	}

	/** The geometries' sides, for the wireframe (debugDraws.ts) */
	const sides = lineIndices(engine, (buffer) => raw(buffer))
	const geometry = (data: GeometryData): Geometry => {
		const streams = new Map<string, StorageBuffer>()
		const given: Record<string, StreamData | undefined> = { normal: data.normals, uv: data.uvs, ...data.streams }
		for (const [name, values] of Object.entries(given)) if (values) streams.set(name, createStorageBuffer(engine, values, { vertex: true }))
		const made = {
			indexCount: data.indices.length,
			triangles: data.indices.length / 3,
			vertices: data.positions.length / 3,
			...sphereOf(data.positions),
			box: boxOf(data.positions),
			positions: createStorageBuffer(engine, data.positions, { vertex: true }),
			indices: createStorageBuffer(engine, data.indices, { index: true }),
			streams,
			writePositions(values: Float32Array, first = 0) {
				updateStorageBuffer(engine, made.positions, values, first * 12)
			},
			writeStream(name: string, values: StreamData, first = 0) {
				const buffer = streams.get(name)
				if (!buffer) throw new Error(`The geometry has no stream "${name}"`)
				updateStorageBuffer(engine, buffer, values, first * (buffer.byteLength / made.vertices))
			},
			writeIndices(values: Uint32Array, first = 0) {
				updateStorageBuffer(engine, made.indices, values, first * 4)
				// (its sides, where the wireframe drew them)
				sides.again(made)
			},
			bounds(centre: readonly [number, number, number], radius: number, box?: ArrayLike<number>) {
				made.centre = [centre[0], centre[1], centre[2]]
				made.radius = radius
				made.box = box
					? Float32Array.from(box)
					: new Float32Array([centre[0] - radius, centre[1] - radius, centre[2] - radius, centre[0] + radius, centre[1] + radius, centre[2] + radius])
			},
			dispose() {
				sides.forget(made)
				freeVertices(engine, made.positions)
				freeVertices(engine, made.indices)
				for (const buffer of streams.values()) freeVertices(engine, buffer)
			}
		}
		return made
	}
	/** A stream a kind reads and a geometry was not given: zeros, one buffer for each size */
	const blanks = new Map<number, StorageBuffer>()
	const blank = (bytes: number): StorageBuffer => {
		let buffer = blanks.get(bytes)
		if (!buffer) blanks.set(bytes, (buffer = createStorageBuffer(engine, new Float32Array(bytes / 4), { vertex: true })))
		return buffer
	}

	/** Whether a material's pixels read the sun's shadows: a kind's view shader that calls `sunlit`, a standard material lit and receiving them */
	const readers = new WeakMap<Material, boolean>()
	const reads = (material: Material): boolean => {
		let said = readers.get(material)
		if (said === undefined) readers.set(material, (said = callsSunlit(material.kind.view(material.flags))))
		return said
	}

	const kindMaterial = (kind: MaterialKind, given: KindMaterialOptions): Material => ({
		kind,
		flags: given.flags ?? '',
		bindings: given.bindings,
		resources: given.resources,
		backFaceCulling: given.backFaceCulling ?? true,
		blend: given.blend ?? false,
		order: given.order ?? 'first'
	})

	const material = (given: MaterialOptions & { tinted?: boolean }): Material => {
		const alpha = given.alpha ?? 'opaque'
		const colour = given.colour ?? [1, 1, 1]
		const uniforms = createUniformBuffer(
			engine,
			new Float32Array([
				colour[0],
				colour[1],
				colour[2],
				alpha === 'blend' ? (given.opacity ?? 1) : 1,
				alpha === 'cutout' ? (given.alphaCutOff ?? 0.4) : 0,
				given.unlit ? 1 : 0,
				(given.receivesShadows ?? true) ? 1 : 0,
				given.picture ? 1 : 0
			])
		)
		const made = kindMaterial(STANDARD, {
			flags: `${alpha === 'cutout' && given.picture ? 'cutout ' : ''}${given.tinted ? 'tinted' : ''}`,
			bindings: materialBindings,
			resources: { material: uniforms, picture: given.picture?.resource ?? white, pictureSampler },
			backFaceCulling: given.backFaceCulling,
			blend: alpha === 'blend'
		})
		// (whether it reads the sun's shadows: lit, and receiving them)
		readers.set(made, !given.unlit && (given.receivesShadows ?? true))
		return made
	}

	const batch = (of: Geometry, material: Material, matrices: Float32Array, count: number, given: BatchOptions = {}): Batch => {
		const capacity = Math.floor(matrices.length / 16)
		const { kind, flags } = material
		const extra = given.extra
		const copyFloats = kind.copyFloats(flags)
		if (copyFloats && !extra)
			throw new Error(`A batch of the material "${kind.name} ${flags}" needs ${copyFloats} more floats a copy (BatchOptions.extra)`)
		const stride = 16 + copyFloats
		const margin = given.margin ?? 0
		const streams = kind.streams.map((stream) => of.streams.get(stream.name) ?? blank(of.vertices * streamBytes(stream)))
		const kept: (Kept | undefined)[] = []
		/** The view it belongs to: its batches, its passes */
		const owner = given.view ? (given.view as unknown as { core: View }).core : main
		if (owner !== main && owner.batches === batches) throw new Error('A side view of the world draws the main view’s batches: it has none of its own')
		/** A pass's draw of the batch with a material, reading the pass's buffer of copies: in its task, drawing nothing yet */
		const drawWith = (pass: number, shader: RenderShader, drawn: Material, place: Stretch) => {
			const { view: its, cascade } = passes[pass]
			// (the wireframe's draws its geometry's sides: debugDraws.ts)
			const lines = debugDrawIn(pass, drawn) === 'lines'
			const bindings = createRenderBindingSet(
				shader,
				cascade < 0 ? { ...its.resources(), ...drawn.resources } : { cascade: its.cascadeBuffers[cascade], ...drawn.resources }
			)
			const draw = createRenderDraw(shader, bindings, {
				vertexCount: lines ? of.indexCount * 2 : of.indexCount,
				instanceCount: 0,
				vertexBuffers: [of.positions, ...streams, place.buffer],
				indexBuffer: lines ? sides.of(of) : of.indices,
				indexFormat: 'uint32'
			})
			drawFrom(draw, place.first)
			// (nothing is kept yet: the first frame's culling writes the copies and their count)
			draw.enabled = false
			const task = cascade >= 0 ? (given.moving ? its.cascadeTasks : its.stillTasks)[cascade] : drawn.blend ? its.blendTask : its.viewTask
			if (cascade < 0 && drawn.blend) its.blended.push({ draw, order: typeof drawn.order === 'number' ? drawn.order : 0 })
			else addRenderDraw(task, draw)
			if (cascade < 0 && !drawn.blend) {
				if (drawn.order === 'last') its.lasts.add(draw)
				// (what was added after one that goes last is before it again by the next frame)
				its.lastsLaid = !its.lasts.size
			}
			return { draw, task, bindings }
		}
		/** Its slot for a pass: the pass's own buffer of its copies and its draw with the material it has now; none
		 * where the pass does not draw it (unseen, or casting nothing) */
		const show = (pass: number): void => {
			const casts = passes[pass].cascade >= 0
			const drawn = state.material
			state.dirty[pass] = true
			state.extraDirty[pass] = false
			state.redraw[pass] = false
			const debugDraw = debugDrawIn(pass, drawn)
			const shader =
				debugDraw === 'none' || (casts ? !given.castsShadows || drawn.blend : given.seen === false)
					? undefined
					: shaderOf(casts ? 'cascade' : 'view', drawn, debugDraw)
			if (!shader) {
				kept[pass] = undefined
				return
			}
			const place = shelves.take(capacity, stride, given.moving ? 'moving' : 'still')
			const { data } = place
			const { draw, task, bindings } = drawWith(pass, shader, drawn, place)
			// (a batch kept whole by its box keeps its copies in their own order: none to say which is which)
			const own: Kept = {
				data,
				source: new Uint32Array(given.box ? 0 : capacity),
				runCount: 0,
				triangles: 0,
				count: 0,
				place,
				draw,
				task,
				bindings,
				lines: debugDraw === 'lines'
			}
			// (a batch in parts: the runs a pass keeps, a direct draw each, recorded by the draw itself: `recordRuns`)
			if (given.parts) {
				const runs = (own.runs = new Uint32Array(given.parts.starts.length * 2))
				own.record = (encoder) => {
					const times = own.lines ? 2 : 1
					for (let run = 0; run < own.runCount; run++) encoder.drawIndexed(runs[run * 2 + 1] * times, 1, runs[run * 2] * times, 0, place.first)
				}
			}
			kept[pass] = own
		}
		/** A slot's draws out of their tasks (a blended one not laid yet is in none), its copies' buffer and its bindings freed */
		const hide = (pass: number): void => {
			const own = kept[pass]
			if (!own) return
			// (a cascade it cast into with copies kept: drawn whole again, its still layer too, or its shadow stays there)
			const at = passes[pass]
			if (own.count && at && at.cascade >= 0) at.view.lost[at.cascade] = true
			// (the layers' draws read the main view's buffer of its copies)
			if (pass === 0) layers.forget(state, false)
			kept[pass] = undefined
			const its = passes[pass].view
			for (const each of own.made?.values() ?? [own]) {
				each.draw.enabled = false
				const at = its.blended.findIndex((other) => other.draw === each.draw)
				if (at >= 0) {
					its.blended.splice(at, 1)
					if (at < its.laid) {
						removeRenderDraw(its.blendTask, each.draw)
						its.laid--
					}
				} else removeRenderDraw(each.task, each.draw)
				its.lasts.delete(each.draw)
				disposeRenderBindingSet(each.bindings)
			}
			own.place.free()
		}
		const state: BatchState = {
			geometry: of,
			material,
			matrices,
			count,
			spheres: given.box ? new Float32Array(0) : copySpheres(matrices, count, of.centre, of.radius, new Float32Array(capacity * 4)),
			extra,
			stride,
			margin,
			kept,
			moving: given.moving ?? false,
			dirty: [],
			extraDirty: [],
			extraFrom: 0,
			extraTo: 0,
			parts: given.parts,
			smallCasts: given.smallCasts,
			cascadesMost: given.cascadesMost,
			caster: given.caster,
			box: given.box,
			most: Infinity,
			rangeFirst: 0,
			rangeCount: -1,
			streams,
			posed: false,
			redraw: [],
			show,
			hide,
			get previous() {
				return state.velocity?.previous
			},
			animated() {
				if (state.velocity) state.velocity.moved = true
				if (state.posed) return
				state.posed = true
				posed.push(state)
			},
			outline(copy, style, thing = 0) {
				if (owner === main) layers.outline(state, copy, style, thing)
			},
			glow(colour) {
				if (owner === main) layers.glowOf(state, colour)
			},
			touch(now = state.count, from = 0, to = capacity) {
				if (state.velocity) state.velocity.moved = true
				state.count = Math.min(capacity, now)
				const first = Math.max(0, Math.min(from, state.count))
				const last = Math.min(to, state.count)
				if (state.box) {
					// (no copy of it is culled: no sphere to work out)
				} else if (first === 0 && last === state.count) copySpheres(matrices, state.count, of.centre, of.radius, state.spheres)
				else if (last > first) copySpheres(matrices.subarray(first * 16), last - first, of.centre, of.radius, state.spheres.subarray(first * 4))
				state.dirty.fill(true)
			},
			touchExtra(from = 0, to = state.count) {
				// (a batch kept whole sends all its copies again: it is touched where its cells changed, seldom)
				if (state.box) {
					state.dirty.fill(true)
					return
				}
				if (state.extraDirty.includes(true)) {
					from = Math.min(from, state.extraFrom)
					to = Math.max(to, state.extraTo)
				}
				state.extraFrom = from
				state.extraTo = to
				state.extraDirty.fill(true)
			},
			limit(most) {
				if (most === state.most) return
				state.most = most
				state.redraw.fill(true)
			},
			range(first, indices) {
				if (first === state.rangeFirst && indices === state.rangeCount) return
				state.rangeFirst = first
				state.rangeCount = indices
				state.redraw.fill(true)
			},
			use(next) {
				if (next === state.material) return
				if (next.kind !== kind || kind.copyFloats(next.flags) !== copyFloats || next.blend || material.blend)
					throw new Error(
						`A batch of "${kind.name} ${flags}" is drawn with another material of its kind that reads the same of a copy and does not blend`
					)
				for (let pass = 0; pass < kept.length; pass++) {
					const own = kept[pass]
					if (!own) continue
					own.made ??= new Map([[state.material, { draw: own.draw, task: own.task, bindings: own.bindings }]])
					let other = own.made.get(next)
					if (!other) {
						const debugDraw = debugDrawIn(pass, next)
						const shader = debugDraw === 'none' ? undefined : shaderOf(passes[pass].cascade < 0 ? 'view' : 'cascade', next, debugDraw)
						if (!shader) continue
						own.made.set(next, (other = drawWith(pass, shader, next, own.place)))
					}
					own.draw.enabled = false
					own.draw = other.draw
					own.task = other.task
					own.bindings = other.bindings
				}
				state.material = next
				state.redraw.fill(true)
				// (its draws in the layers are of the material it had: made again with this one when next drawn)
				layers.forget(state, false)
			},
			dispose() {
				if (!owner.batches.delete(state)) return
				layers.forget(state, true)
				for (let pass = 0; pass < kept.length; pass++) hide(pass)
			}
		}
		for (let pass = owner.first; pass <= owner.first + owner.cascadeTasks.length; pass++) show(pass)
		owner.batches.add(state)
		// (what blends stays out of the velocity's layer, unless it is asked for by name (water that covers what is under it): the
		// pixels behind it keep the velocity of what they show, which the blended colour lies over; `use` never swaps a blend in)
		if (
			owner === main &&
			(material.blend ? given.velocity === true : (given.velocity ?? given.moving)) &&
			given.seen !== false &&
			!given.parts &&
			kind.layer?.(flags, 'velocity') !== undefined
		)
			layers.move(state)
		return state
	}

	// ---- a frame
	const view = new Float32Array(16)
	const projection = new Float32Array(16)
	const viewProjection = new Float32Array(16)
	/** The projection the frame is drawn with: the camera's, a part of a pixel aside (the temporal blend's jitter) */
	const jittered = new Float32Array(16)
	/** The view and projection without the jitter: what the temporal blend finds a pixel's last place with */
	const plain = new Float32Array(16)
	/** What a view's frame tells the passes after its own */
	const pictureView: PictureView = { viewProjection, plain, projection, near: 0, far: 0, fov: 0, eye: [0, 0, 0], fogOfWar: fogOfWar.resource }
	/** The layers' frame over the main view's copies, into the targets of the chain there is now */
	const layersFrame = () =>
		layers.frame(viewProjection, plain, lastPlain, picture.layers, picture.width, picture.height, world.fogOfWar ? (world.fogHides ?? 0) : 0)
	const planes = new Float32Array(16)
	let debug = 0
	/** How the debug view draws the main view's batches (debugDraws.ts): as they are, as their sides, each draw added */
	let debugDraw: DebugDraw = ''
	/** The colour behind everything as it was given (`clearColour`): the view's clear, but in the overdraw's */
	let clearKept: GPUColorDict = { ...viewTask.clearColor }
	/** Whether a material's view shader draws the debug views (calls the frame's `debugView`) */
	const debugKinds = new WeakMap<Material, boolean>()
	const drawsDebug = (material: Material): boolean => {
		let said = debugKinds.get(material)
		if (said === undefined) debugKinds.set(material, (said = material.kind.view(material.flags).includes('debugView(')))
		return said
	}
	/** What the debug view draws a batch's material as in a pass: the main view's own, a kind that draws it; one that
	 * draws none left out of the overdraw ('none'), drawn as it is in the wireframe */
	const debugDrawIn = (pass: number, material: Material): DebugDraw | 'none' => {
		if (!debugDraw || passes[pass].view !== main || passes[pass].cascade >= 0) return ''
		if (drawsDebug(material)) return debugDraw
		return debugDraw === 'count' ? 'none' : ''
	}
	// the frame timed (`timePasses`): Lite's timestamps on each task of the frame graph, and the parts of the frame on the
	// processor, kept for the last second (frameTimes.ts), while asked
	let timing = false
	const clock = createFrameTimes()
	/** The batches whose vertices moved since the last frame (`Batch.animated`) */
	const posed: BatchState[] = []
	/** The main view as its last frame had it (`Renderer.viewProjection`, `viewPlanes`, `aspect`) */
	const seen = { viewProjection: new Float32Array(16), planes: new Float32Array(16), aspect: 1 }
	/** How many side views draw the world beside the main one (`given.world`) */
	let worldViews = 0
	/** The main view's view and projection without the jitter, a frame ago: what the velocity's layer places the past with */
	const lastPlain = new Float32Array(16)

	/** The runs of a batch in parts as a pass last worked them out, before they are taken as its own */
	let runsNow = new Uint32Array(64)

	/** Sends what a pass keeps of a batch (unless it is on the card as it is: `sent`), and has its draw draw that many */
	const send = (state: BatchState, own: Kept, sent = false): void => {
		const count = own.count
		if (!sent) own.place.touch(0, count * state.stride)
		if (own.runs) {
			setRenderDrawCount(own.draw, 0, 1)
			// (after the count, which takes a draw's own way of recording away)
			;(own.draw as unknown as { _record: unknown })._record = own.record
			own.draw.enabled = own.runCount > 0
			return
		}
		const indices = state.rangeCount < 0 ? state.geometry.indexCount : state.rangeCount
		own.triangles = (count * indices) / 3
		// (the wireframe's: two of its sides' indices for each of the triangles')
		const times = own.lines ? 2 : 1
		setRenderDrawCount(own.draw, indices * times, count)
		// (the index a draw begins at: Lite keeps it from the draw's making, under the name of a draw without indices)
		;(own.draw as unknown as { _firstVertex: number })._firstVertex = state.rangeCount < 0 ? 0 : state.rangeFirst * times
		own.draw.enabled = count > 0
	}

	/**
	 * Writes the copies of a batch a pass sees into the pass's buffer, and sends them where they changed; says
	 * whether they did. A batch in parts: the runs of its parts the pass sees
	 */
	const keep = (state: BatchState, pass: number, cull: Cull | undefined): boolean => {
		const own = state.kept[pass]
		if (!own) return false
		const { spheres, matrices, extra, stride, margin } = state
		const more = stride - 16
		const { data, source } = own
		let changed = state.dirty[pass] || state.extraDirty[pass]
		const redraw = state.redraw[pass]
		state.dirty[pass] = false
		state.extraDirty[pass] = false
		state.redraw[pass] = false
		const cascade = passes[pass].cascade
		const castsTo = cascade >= 0 && casters.cull ? state.smallCasts : undefined
		// (a copy cast into so many cascades at most, the nearest it falls in: a unit's, 2)
		const most = cascade >= 0 ? (state.cascadesMost ?? (state.caster?.unit ? casters.unitsCascades : 0) ?? 0) : 0
		// the game's code asked of each caster, over the culling
		const hook = cascade >= 0 ? casters.casts : undefined
		if (state.box) {
			// kept whole or not at all: its copies as they are, on the card since they were last touched
			if (changed) {
				for (let i = 0; i < state.count; i++) {
					const from = i * 16
					const to = i * stride
					for (let k = 0; k < 16; k++) data[to + k] = matrices[from + k]
					if (extra) for (let k = 0; k < more; k++) data[to + 16 + k] = extra[i * more + k]
				}
				own.place.touch(0, state.count * stride)
			}
			let count = state.count && !(cull && boxOut(cull, state.box, 0)) ? Math.min(state.count, state.most) : 0
			if (hook && state.count && !wholeCast(cascadeCulled, state.box, count > 0, hook, state, state.caster, cascade)) count = 0
			if (!changed && !redraw && count === own.count) return false
			own.count = count
			send(state, own, true)
			return true
		}
		if (state.parts && own.runs) {
			const { parts } = state
			if (runsNow.length < own.runs.length) runsNow = new Uint32Array(own.runs.length)
			let runCount = state.count ? partRuns(parts, cull, runsNow, castsTo) : 0
			if (hook && state.count && !wholeCast(cascadeCulled, undefined, runCount > 0, hook, state, state.caster, cascade)) runCount = 0
			if (runCount !== own.runCount || redraw) changed = true
			let indices = 0
			for (let k = 0; k < runCount * 2; k++) {
				if (own.runs[k] !== runsNow[k]) changed = true
				own.runs[k] = runsNow[k]
				if (k & 1) indices += runsNow[k]
			}
			if (!changed) return false
			own.runCount = runCount
			own.triangles = indices / 3
			own.count = runCount ? 1 : 0
			for (let k = 0; k < 16; k++) data[k] = matrices[k]
			if (extra) for (let k = 0; k < more; k++) data[16 + k] = extra[k]
			send(state, own)
			return true
		}
		let count = 0
		for (let i = 0; i < state.count; i++) {
			if (
				hook && cull
					? !copyCast(cull, spheres, i, margin, castsTo, hook, state, state.caster, cascade, most)
					: cull && copyOut(cull, spheres, i, margin, castsTo, most)
			)
				continue
			const from = i * 16
			const to = count * stride
			// (a copy that stands where the one kept at this place stood is taken as the same, unless the batch was
			// touched: then every copy kept is written again, what it carries with it. A place past those kept last
			// is written: `placeStale`)
			if (changed || placeStale(data, count, stride, own.count, matrices, from)) {
				changed = true
				for (let k = 0; k < 16; k++) data[to + k] = matrices[from + k]
				if (extra) for (let k = 0; k < more; k++) data[to + 16 + k] = extra[i * more + k]
			}
			source[count] = i
			count++
		}
		if (count !== own.count) changed = true
		if (!changed && !redraw) return false
		own.count = count
		send(state, own, !changed)
		return true
	}

	/** What the copies a pass keeps carry, written again from the batch's and sent: no copy culled again */
	const resend = (state: BatchState, pass: number): boolean => {
		const own = state.kept[pass]
		state.extraDirty[pass] = false
		const { extra, stride } = state
		if (!own || !extra || !own.count) return false
		const more = stride - 16
		const { data, source } = own
		let low = -1
		let high = -1
		for (let slot = 0; slot < own.count; slot++) {
			const i = source[slot]
			if (i < state.extraFrom || i >= state.extraTo) continue
			for (let k = 0; k < more; k++) data[slot * stride + 16 + k] = extra[i * more + k]
			if (low < 0) low = slot
			high = slot
		}
		if (low < 0) return false
		own.place.touch(low * stride, (high + 1) * stride)
		return true
	}

	const viewCull = createCull()
	const cascadeCulled = createCull()
	const sweep: Sweep = { x: 0, y: -1, z: 0, floor: 0, longest: 400 }
	const casters: Renderer['casters'] = { floor: 0, longest: 400, edge: 1, cull: true, reach: true }
	const lastView = new Float32Array(16)
	const raw = (buffer: StorageBuffer): GPUBuffer => (buffer as unknown as { _buffer: GPUBuffer })._buffer

	// ---- the views: the main one, whose passes are a batch's first slots, and the side views' after it (views.ts)
	const main: View = {
		camera,
		sun,
		sky,
		get width() {
			return canvas.width
		},
		get height() {
			return canvas.height
		},
		// (the chain is made again when the canvas changes size)
		get picture() {
			return picture
		},
		first: 0,
		batches,
		frameData,
		frameWhole,
		frameBuffer,
		mapSize,
		cascadeData,
		cascadeBuffers,
		lastCascade,
		lost: cascadeData.map(() => false),
		stillTasks,
		cascadeTasks,
		viewTask,
		blendTask,
		blended,
		laid: 0,
		lasts: new Set(),
		lastsLaid: true,
		lastView,
		viewCull,
		stats,
		lampBin: lampStore.main,
		twin: false,
		resources: frameResources
	}
	const passes: Pass[] = [{ view: main, cascade: -1 }, ...cascadeTasks.map((_, cascade) => ({ view: main, cascade }))]
	/** Runs of slots given back, by how many cascades their view had */
	const freed = new Map<number, number[]>()
	/** The world as a view of its own batches has it: no fog of war, no bounds, no haze, no clouds, no mist; shadows to their end */
	const blankData = new Float32Array(WORLD_FLOATS)
	blankData.set([1, 1, 0, 0], 0)
	blankData.set([1e9, 1, 0, 0], 20)
	blankData.set([0, 0, 1, 0], 32)
	writeMist(undefined, blankData, 40)
	writeWither(undefined, blankData, 40 + MIST_FLOATS)
	const blankWorld = createUniformBuffer(engine, blankData)
	const lives = new Set<() => void>()
	const views = new Map<View, () => void>()
	const host: ViewHost = {
		engine,
		canvas,
		main,
		pictureSampler,
		open(given) {
			const count = given.shadowSize ? 1 : 0
			const first = freed.get(count)?.pop() ?? passes.length
			const data = new Float32Array(FRAME_FLOATS)
			const buffer = createUniformBuffer(engine, data)
			const colour = given.clear
			// one map of the sun's shadows, as a cascade of the main view's is made: its still layer, and what the view reads
			const still = count ? [cascadeTarget(`${given.name}, shadows, still`, given.shadowSize)] : []
			const read = count ? [cascadeTarget(`${given.name}, shadows`, given.shadowSize)] : []
			const matrices = read.map(() => new Float32Array(16))
			const buffers = matrices.map((each) => createUniformBuffer(engine, each))
			const readTasks = read.map((made) => createRenderDrawTask(engine, { name: `${given.name}, shadows`, target: made.rt, clear: true }))
			let restored: RenderBindingSet | undefined
			let resources: Record<string, unknown> | undefined
			let shadows: Record<string, unknown> = {}
			// (the lamps binned for its own camera, where it shows the world from one)
			const lampBin = given.world && !given.twin ? lampStore.bin() : undefined
			const made: View = {
				camera: given.camera,
				sun: given.world ? sun : { direction: [-0.5, -1, -0.4], colour: [1, 1, 1], shadowDistance: 120, lambda: 0.6, shadows: count > 0 },
				sky: given.world ? sky : { direction: [0, 1, 0], colour: [0.5, 0.5, 0.5], ground: [0.2, 0.2, 0.2] },
				get width() {
					return given.size.width
				},
				get height() {
					return given.size.height
				},
				picture: given.chain,
				first,
				batches: given.world ? batches : new Set(),
				frameData: data,
				frameWhole: new Uint32Array(data.buffer),
				frameBuffer: buffer,
				mapSize: given.shadowSize || mapSize,
				cascadeData: matrices,
				cascadeBuffers: buffers,
				lastCascade: matrices.map(() => new Float32Array(16)),
				lost: matrices.map(() => false),
				stillTasks: still.map((each) => createRenderDrawTask(engine, { name: `${given.name}, shadows, still`, target: each.rt, clear: true })),
				cascadeTasks: readTasks,
				viewTask: createRenderDrawTask(engine, { name: given.name, target: given.target, clear: true, clearColor: colour }),
				blendTask: createRenderDrawTask(engine, { name: `${given.name}, blended`, target: given.target, clear: false }),
				blended: [],
				laid: 0,
				lasts: new Set(),
				lastsLaid: true,
				lastView: new Float32Array(16),
				viewCull: createCull(),
				stats: {
					frames: 0,
					draws: 0,
					copies: 0,
					triangles: 0,
					cascadesDrawn: 0,
					stillDrawn: 0,
					cascades: read.map(() => ({ draws: 0, copies: 0, triangles: 0 }))
				},
				lampBin,
				twin: given.twin,
				adopted: given.world ? new WeakSet() : undefined,
				closing: new Set(),
				// (the main view's cascades where it has no map of its own: read by a twin, by no other)
				resources: () =>
					(resources ??= {
						...frameResources(),
						frame: buffer,
						world: given.world ? worldBuffer : blankWorld,
						...shadows,
						...(lampBin && { lampList: lampBin.list, lampTiles: lampBin.tiles })
					})
			}
			if (given.world) {
				// (from now on the mist it may see too)
				worldViews++
				writeWorld()
			}
			passes[first] = { view: made, cascade: -1 }
			if (count) passes[first + 1] = { view: made, cascade: 0 }
			views.set(made, () => {
				if (given.world) worldViews--
				for (const task of [...made.stillTasks, ...made.cascadeTasks, made.viewTask, made.blendTask]) task.dispose()
				for (const each of [...still, ...read]) disposeRenderTargetTexture(each)
				for (const each of [buffer, ...buffers]) disposeUniformBuffer(each)
				lampBin?.dispose()
				if (restored) disposeRenderBindingSet(restored)
				let run = freed.get(count)
				if (!run) freed.set(count, (run = []))
				run.push(first)
			})
			if (!count) return made
			// (its map's depth as the three the shaders read, and the still layer put back as the first draw of its task:
			// the textures' facades are there at once, as the main view's are awaited)
			return Object.assign(made, {
				ready: (async () => {
					const depth = await createComputeTextureResource(engine, read[0].depthTexture!, { sampleType: 'depth' })
					shadows = { shadow0: depth, shadow1: depth, shadow2: depth }
					restored = createRenderBindingSet(restore, {
						still: await createComputeTextureResource(engine, still[0].depthTexture!, { sampleType: 'depth' })
					})
					addRenderDraw(readTasks[0], createRenderDraw(restore, restored, { vertexCount: 3 }))
				})()
			})
		},
		show(view) {
			const { adopted, first } = view
			if (adopted)
				for (const state of batches) {
					if (adopted.has(state)) continue
					adopted.add(state)
					for (let pass = first; pass <= first + view.cascadeTasks.length; pass++) state.show(pass)
				}
			show(view)
		},
		close(view) {
			const free = views.get(view)
			if (!free) return
			views.delete(view)
			for (const gone of [...(view.closing ?? [])]) gone()
			if (view.adopted) {
				for (const state of batches) for (let pass = view.first; pass <= view.first + view.cascadeTasks.length; pass++) state.hide(pass)
			} else for (const state of [...view.batches]) state.dispose()
			free()
		},
		live(draw) {
			lives.add(draw)
			return () => lives.delete(draw)
		}
	}

	// ---- its life: started and stopped, what a callback threw, the picture at the canvas's size
	const failures = new Set<(error: unknown) => void>()
	let registered = false
	let running = false
	let disposed = false
	const stop = (): void => {
		if (!running) return
		running = false
		stopEngine(engine)
	}
	/** The cap on the frames (`maxFps`), when the next frame is due under it, and the frames left out */
	let maxFps = 0
	let due = 0
	let skipped = 0
	/** The frames the card is not done with */
	let waiting = 0
	/** Lite's loop with the frames under the cap left out: its own function for a frame, called only when one is due,
	 * the next asked for either way (Lite asks for the next with whatever `_renderFn` is then) */
	const capLoop = (): void => {
		const loop = engine as unknown as { _renderFn: FrameRequestCallback | null; _animFrameId: number }
		const draw = loop._renderFn
		if (!draw) return
		const device = deviceOf(engine)
		const capped: FrameRequestCallback = (now) => {
			// (the card still has frames to draw: another behind them would show no sooner, and the system, which draws the
			// pointer with the same card, would wait for them all)
			if (waiting >= AHEAD) {
				skipped++
				loop._animFrameId = requestAnimationFrame(capped)
				return
			}
			if (maxFps > 0) {
				const period = 1000 / maxFps
				if (now < due - FRAME_EARLY) {
					skipped++
					loop._animFrameId = requestAnimationFrame(capped)
					return
				}
				// (the frames' beat kept where it can be; taken up again from now after a pause)
				due = now - due > period ? now + period : due + period
			}
			draw(now)
			const sent = device.queue.onSubmittedWorkDone?.()
			if (sent) {
				waiting++
				const done = () => void waiting--
				sent.then(done, done)
			}
			if (clock.on) clock.frame(getRenderTaskGpuTimings(engine))
		}
		loop._renderFn = capped
	}
	/** The size the picture's targets were made at, and the canvas's other size with the frames it has held for */
	let sized = [canvas.width, canvas.height]
	let sizing = [canvas.width, canvas.height, 0]
	/** Drawing began again after a stop (`start`): a canvas of another size by then is no window being dragged */
	let resumed = false
	let remaking: Promise<void> | undefined
	/** The size and scale a picture could not be made at (out of memory on a huge canvas): not tried again every frame */
	let failed: string | undefined
	/** The share of the canvas the picture is drawn at, as its settings say */
	const scaleAsked = (): number => Math.min(1, Math.max(0.25, picture.settings.renderScale ?? 1))
	const resize = (): Promise<void> => {
		if (remaking) return remaking
		const { width, height } = canvas
		const scale = scaleAsked()
		if (disposed || !width || !height || (width === sized[0] && height === sized[1] && scale === picture.scale)) return Promise.resolve()
		const asked = `${width}x${height}@${scale}`
		if (asked === failed) return Promise.resolve()
		remaking = (async () => {
			let next: Awaited<ReturnType<typeof createPicture>>
			try {
				next = await createPicture(engine, canvas, picture.settings, undefined, scale)
			} catch (error) {
				failed = asked
				console.error(`The picture could not be made at ${asked}: drawn at the size it was`, error)
				return
			}
			if (disposed) return next.dispose()
			// between two frames: the chain's tasks changed for the new one's in their place (the last of the graph),
			// the view's three passes drawn into its target, and the graph recorded again as Lite does for a new size
			const old = picture
			for (const task of old.tasks) removeTask(context.frameGraph, task)
			for (const task of next.tasks) addTask(context.frameGraph, task)
			for (const task of [viewTask, blendTask]) setRenderDrawTaskTarget(task, next.target)
			picture = next
			layers.chain(next.layers)
			behind.follow()
			sized = [width, height]
			if (registered) context.frameGraph.build()
			old.dispose()
		})().finally(() => (remaking = undefined))
		return remaking
	}

	const frame = (deltaMs: number): void => {
		let t = clock.stamp()
		for (const callback of callbacks) {
			try {
				callback(deltaMs)
			} catch (error) {
				// (thrown on with nobody to hear it: Lite's loop ends there, and the page says why)
				if (!failures.size) throw error
				for (const hear of failures) hear(error)
			}
		}
		t = clock.lap(PART.game, t)
		// the canvas at another size (Lite fits it to its place on the page before each frame) for a few frames now:
		// the picture's targets are made again at it
		if (canvas.width !== sized[0] || canvas.height !== sized[1]) {
			if (canvas.width === sizing[0] && canvas.height === sizing[1]) sizing[2]++
			else sizing = [canvas.width, canvas.height, 0]
			if (resumed || sizing[2] >= RESIZE_AFTER) void resize()
		} else if (scaleAsked() !== picture.scale) void resize()
		resumed = false
		// the side views drawn with every frame, before the main view: one from its camera reads its last frame's
		// cascades, and a material of the main view may read a side view's picture
		for (const draw of lives) draw()
		clock.lap(PART.sides, t)
		// (the main view's parts lapped in it)
		show(main)
		t = clock.stamp()
		writeWorld()
		for (let at = 0; at < posed.length; at++) posed[at].posed = false
		posed.length = 0
		clock.lap(PART.uniforms, t)
		clock.updated()
	}

	/** Where cascade `c` of `parts` ends along the view (`cascadeCull`'s split) */
	const cascadeEnd = (c: number, parts: number, near: number, far: number, lambda: number): number => {
		const share = (c + 1) / parts
		return lambda * near * Math.pow(far / near, share) + (1 - lambda) * (near + (far - near) * share)
	}
	const readView = createReadView()
	const readRight: [number, number, number] = [1, 0, 0]
	const readUp: [number, number, number] = [0, 1, 0]
	/**
	 * How near the camera the nearest of what a view keeps and reads the sun's shadows is, along the view (`nearestRead`):
	 * a box kept whole by its box, a geometry in parts by the boxes of its parts, copies by their spheres (a big one by
	 * its geometry's box). Once it is no farther than the first cascade's end, that (nothing nearer changes what is
	 * drawn); what cannot come nearer than the farthest end no farther than the nearest so far, not worked out
	 */
	const nearestReader = (v: View, z: Vec3, near: number, far: number, tanX: number, tanY: number, ends: Float64Array, parts: number): number => {
		// (the camera's right and up: the rows of its view's matrix)
		readRight[0] = view[0]
		readRight[1] = view[4]
		readRight[2] = view[8]
		readUp[0] = view[1]
		readUp[1] = view[5]
		readUp[2] = view[9]
		setReadView(readView, v.camera.position, z, normalized(readRight), normalized(readUp), tanX, tanY, near, far)
		const enough = ends[0]
		let nearest = Infinity
		// what is not nearer than the farthest cascade's end no farther than the nearest so far changes nothing: not
		// worked out (a copy whose sphere cannot reach nearer is passed over, cut to the view or not)
		let skip = ends[parts - 1]
		for (const state of v.batches) {
			const own = state.kept[v.first]
			if (!own?.count || !reads(state.material)) continue
			if (state.box) {
				const b = state.box
				nearest = Math.min(nearest, nearestRead(readView, b[0], b[1], b[2], b[3], b[4], b[5], skip))
			} else if (state.parts) {
				const b = state.parts.boxes
				for (let p = 0; p + 6 <= b.length; p += 6)
					nearest = Math.min(nearest, nearestRead(readView, b[p], b[p + 1], b[p + 2], b[p + 3], b[p + 4], b[p + 5], Math.min(skip, nearest)))
			} else
				nearest = nearestOfCopies(
					readView,
					{ spheres: state.spheres, matrices: state.matrices, kept: own.source, count: own.count, box: state.geometry.box, margin: state.margin },
					nearest,
					skip
				)
			if (nearest <= enough) return nearest
			while (parts > 1 && skip > nearest) skip = ends[--parts - 1]
		}
		return nearest
	}
	/** Where each of the main view's cascades ends, along the view (`nearestReader`) */
	const cascadeEnds = new Float64Array(16)
	const endsOf = (parts: number, near: number, far: number, lambda: number): Float64Array => {
		for (let c = 0; c < parts; c++) cascadeEnds[c] = cascadeEnd(c, parts, near, far, lambda)
		return cascadeEnds
	}

	/**
	 * A view's frame: its camera worked out, its batches culled for its own pass and for each of its cascades, each
	 * keeping its copies in the view's slots, and the frame's uniforms written as the view sees them. The main view's
	 * every frame; a side view's when it is drawn (views.ts), and only then
	 */
	const show = (v: View): void => {
		const { camera, sun, sky, picture, first, batches, frameData, frameWhole, frameBuffer, mapSize, cascadeData, cascadeBuffers, lastCascade } = v
		const { stillTasks, cascadeTasks, blendTask, blended, lastView, viewCull, stats } = v
		if (v.laid !== blended.length) {
			// (a task draws in the order its draws were added: the blended are taken out and put back by their order)
			for (const each of blended.slice(0, v.laid)) removeRenderDraw(blendTask, each.draw)
			blended.sort((a, b) => a.order - b.order)
			for (const each of blended) addRenderDraw(blendTask, each.draw)
			v.laid = blended.length
		}
		if (!v.lastsLaid) {
			// (taken out and put back behind the rest: one pass for all that hides, the picture not stored and read again between)
			for (const draw of v.lasts) removeRenderDraw(v.viewTask, draw)
			for (const draw of v.lasts) addRenderDraw(v.viewTask, draw)
			v.lastsLaid = true
		}
		stats.frames++
		// (the main view's parts of the frame lapped: `timePasses`)
		const timed = v === main
		let t = timed ? clock.stamp() : 0
		const forward = [camera.target[0] - camera.position[0], camera.target[1] - camera.position[1], camera.target[2] - camera.position[2]]
		const aspect = v.width / v.height
		const { ortho } = camera
		lookTo(camera.position, forward, camera.roll ? rolledUp(forward, camera.roll) : [0, 1, 0], view)
		if (ortho)
			orthographic(-ortho.halfHeight * aspect, ortho.halfHeight * aspect, -ortho.halfHeight, ortho.halfHeight, camera.near, camera.far, projection)
		else perspective(camera.fov, aspect, camera.near, camera.far, projection)
		multiply(view, projection, plain)
		// (the jitter is added to a point's clip x and y by its w: the third row of a projection whose w is the depth,
		// the fourth of one without perspective, whose w is 1)
		const aside = picture.jitter(stats.frames)
		jittered.set(projection)
		jittered[ortho ? 12 : 8] += aside[0]
		jittered[ortho ? 13 : 9] += aside[1]
		multiply(view, jittered, viewProjection)

		// the view's own copies: kept again where the view moved or the batch was touched, else as they were. Culled by
		// the view without its jitter (a part of a pixel, inside every sphere's slack): a still camera culls nothing again
		let viewMoved = stats.frames < 3
		for (let k = 0; k < 16; k++) if (lastView[k] !== plain[k]) viewMoved = true
		if (v === main) behind.frame(camera.near, camera.far, !!ortho)
		if (v === main) lastPlain.set(stats.frames < 2 ? plain : lastView)
		lastView.set(plain)
		sidePlanes(plain, planes)
		if (v === main) {
			seen.viewProjection.set(plain)
			seen.planes.set(planes)
			seen.aspect = aspect
		}
		viewCull.count = 0
		for (let p = 0; p < 4; p++) addPlane(viewCull, planes[p * 4], planes[p * 4 + 1], planes[p * 4 + 2], planes[p * 4 + 3])
		viewCull.eye.set(camera.position)
		stats.copies = 0
		stats.triangles = 0
		stats.draws = 1
		for (const state of batches) {
			// (the cascades look at what was touched after the view did: their flags are their own)
			const own = state.kept[first]
			if (!own) continue
			if (viewMoved || state.dirty[first] || state.redraw[first]) keep(state, first, culls ? viewCull : undefined)
			else if (state.extraDirty[first]) resend(state, first)
			stats.copies += own.count
			stats.triangles += own.triangles
			if (own.count) stats.draws += own.runs ? own.runCount : 1
		}
		if (timed) t = clock.lap(PART.culling, t)
		// the passes after the view's, and before them the layers over the copies now kept (the main view's alone)
		pictureView.near = camera.near
		pictureView.far = camera.far
		pictureView.fov = camera.fov
		pictureView.eye = camera.position
		pictureView.layers = v === main ? layersFrame() : undefined
		picture.frame(stats.frames, pictureView)
		if (timed) t = clock.lap(PART.picture, t)

		// the sun's cascades: each a box around its slice of the view, moved a texel at a time
		const sunWay = normalized(sun.direction)
		const near = camera.near
		const far = Math.min(sun.shadowDistance, camera.far)
		const tanY = Math.tan(camera.fov / 2)
		const tanX = tanY * aspect
		const z = normalized(forward)
		const lx = normalized(cross([0, 1, 0], sunWay))
		const ly = cross(sunWay, lx)
		const tail = 16 + 16 * CASCADES
		Object.assign(sweep, { x: sunWay[0], y: sunWay[1], z: sunWay[2], floor: casters.floor, longest: casters.longest })
		const eye: CascadeEye = {
			position: camera.position,
			z,
			near,
			far,
			tanX,
			tanY,
			ortho,
			aspect,
			lambda: sun.lambda,
			sunWay,
			lx,
			ly,
			mapSize,
			edge: casters.edge,
			cull: casters.cull
		}
		let from = near
		stats.cascadesDrawn = 0
		stats.stillDrawn = 0
		// (the main view's are as many as its quality says: one past that is not drawn)
		const parts = v === main ? cascadeCount : cascadeData.length
		// how near the nearest of what the main view draws that reads the shadows is: the cascades that end nearer, no
		// pixel reads (the client's `ShadowReaders`). Worked out no farther than the first cascade's end
		const nearest =
			v === main && sun.shadows && casters.reach && !ortho && !debug
				? nearestReader(v, z, near, far, tanX, tanY, endsOf(parts, near, far, sun.lambda), parts)
				: 0
		stats.nearestRead = nearest
		stats.unread = 0
		for (let c = 0; c < cascadeData.length; c++) {
			const task = cascadeTasks[c]
			const pass = first + 1 + c
			if (!sun.shadows || c >= parts) {
				task.executionEnabled = false
				stillTasks[c].executionEnabled = false
				continue
			}
			// its box, and what it keeps (`cascadeCull`): what is in its own box and throws its shadow into the view where the
			// cascade is read
			const to = cascadeCull(c, parts, from, eye, viewCull, sweep, cascadeCulled, cascadeData[c])
			frameData.set(cascadeData[c], 16 + c * 16)
			// the depth bias, into the receivers' copy of its matrix: `SHADOW_BIAS_TEXELS` of its texels along the sun
			cascadeBias(frameData, 16 + c * 16, mapSize)
			frameData[tail + 24 + c] = to
			// no pixel reads it: not drawn, nothing kept for it (and drawn whole again once one does)
			if (to <= nearest) {
				task.executionEnabled = false
				stillTasks[c].executionEnabled = false
				lastCascade[c][0] = Number.NaN
				const kept = stats.cascades[c]
				kept.draws = kept.copies = kept.triangles = 0
				stats.unread++
				from = to
				continue
			}
			let moved = false
			for (let k = 0; k < 16; k++) if (lastCascade[c][k] !== cascadeData[c][k]) moved = true
			// its still layer is drawn again where the box moved or something still in it changed; the cascade itself (the
			// still layer put back, what moves over it) where that happened or something moving in it did
			let still = moved || !caches || stats.frames < 3 || v.lost[c]
			v.lost[c] = false
			let moving = false
			const kept = stats.cascades[c]
			kept.draws = kept.copies = kept.triangles = 0
			for (const state of batches) {
				const own = state.kept[pass]
				if (!own) continue
				// (the game's code deciding what casts is asked every frame)
				if (moved || viewMoved || state.dirty[pass] || state.redraw[pass] || casters.casts) {
					const before = own.count
					// (a batch whose copies kept changed, and that has, or had, one in the box, changed what the cascade shows)
					if (keep(state, pass, culls ? cascadeCulled : undefined) && (own.count || before)) {
						if (state.moving) moving = true
						else still = true
					}
				} else if (state.extraDirty[pass] && resend(state, pass)) {
					if (state.moving) moving = true
					else still = true
				}
				if (state.posed && own.count) {
					if (state.moving) moving = true
					else still = true
				}
				if (own.count) {
					const draws = own.runs ? own.runCount : 1
					stats.draws += draws
					kept.draws += draws
					kept.copies += own.count
					kept.triangles += own.triangles
				}
			}
			stillTasks[c].executionEnabled = still
			task.executionEnabled = still || moving
			if (still) stats.stillDrawn++
			if (still || moving) stats.cascadesDrawn++
			if (moved) {
				lastCascade[c].set(cascadeData[c])
				updateUniformBuffer(engine, cascadeBuffers[c], cascadeData[c])
			}
			from = to
		}
		// (every copy kept, for the view, its layers and its cascades: together)
		const sending = timed ? clock.stamp() : 0
		shelves.flush()
		if (timed) clock.sent(sending)
		if (timed) t = clock.lap(PART.cascades, t)
		// (two cascades of three: the third the shaders read is the second, and ends where it does)
		if (parts === 2 && cascadeData.length === 3) {
			frameData.copyWithin(48, 32, 48)
			frameData[tail + 26] = frameData[tail + 25]
			const none = stats.cascades[2]
			none.draws = none.copies = none.triangles = 0
		}
		// (a view with one map of the sun's shadows: the three the shaders read are that one, to its end)
		if (cascadeData.length === 1) {
			frameData.copyWithin(32, 16, 32)
			frameData.copyWithin(48, 16, 32)
			frameData[tail + 25] = frameData[tail + 26] = frameData[tail + 24]
		}

		frameData.set(viewProjection, 0)
		frameData.set([camera.position[0], camera.position[1], camera.position[2], 1], tail)
		frameData.set([sunWay[0], sunWay[1], sunWay[2], 0], tail + 4)
		frameData.set([sun.colour[0], sun.colour[1], sun.colour[2], 1], tail + 8)
		const skyWay = normalized(sky.direction)
		// (w: the patterns' turn, while the frames are blended: the jitter is on)
		frameData.set([skyWay[0], skyWay[1], skyWay[2], patternTurn(stats.frames, aside[0] !== 0 || aside[1] !== 0)], tail + 12)
		frameData.set([sky.colour[0], sky.colour[1], sky.colour[2], 1], tail + 16)
		frameData.set([sky.ground[0], sky.ground[1], sky.ground[2], 1], tail + 20)
		frameData.set([1 / mapSize, 0, sun.shadows && cascadeData.length ? 1 : 0, debug], tail + 28)
		// the lamps, binned for this frame's camera; and the space the picture's passes work in
		const lit = v.lampBin
			? v.lampBin.bin(view, jittered, camera.near, camera.far, frameWhole.subarray(tail + 36, tail + 36 + LAMP_SLICES * 2))
			: NO_LAMPS
		frameData.set([picture.processed ? 1 : 0, lit.count, lit.scale, lit.bias], tail + 32)
		// (a view from the main view's own camera: the cascades, the lights and the lamps as the main view's last frame
		// wrote them, which is what its cascades' depths and the lamps' bins on the card hold)
		if (v.twin) {
			frameData.set(main.frameData.subarray(16), 16)
			frameData[tail + 32] = picture.processed ? 1 : 0
		}
		updateUniformBuffer(engine, frameBuffer, frameData)
		if (timed) clock.lap(PART.uniforms, t)
	}

	/** The sun's shadows at another size: each cascade's two targets made again, what binds their depth pointed at the
	 * new ones (every draw's bindings follow by themselves), each drawn whole the next frame */
	const resizeShadows = (side: number): void => {
		const next = Math.max(64, Math.floor(side))
		if (next === mapSize) return
		mapSize = main.mapSize = next
		for (let at = 0; at < CASCADES; at++) {
			const still = cascadeTarget(`cascade ${at}, still`)
			const read = cascadeTarget(`cascade ${at}`)
			Object.assign(stills[at].depthTexture!, still.depthTexture)
			Object.assign(cascades[at].depthTexture!, read.depthTexture)
			invalidateComputeTextureResource(stillTextures[at])
			invalidateComputeTextureResource(shadowTextures[at])
			setRenderDrawTaskTarget(stillTasks[at], still.rt)
			setRenderDrawTaskTarget(cascadeTasks[at], read.rt)
			disposeRenderTargetTexture(stills[at])
			disposeRenderTargetTexture(cascades[at])
			stills[at] = { ...still, depthTexture: stills[at].depthTexture }
			cascades[at] = { ...read, depthTexture: cascades[at].depthTexture }
			lastCascade[at].fill(NaN)
		}
	}
	const shadows = {
		get cascades() {
			return cascadeCount
		},
		set cascades(count: number) {
			const next = Math.min(CASCADES, Math.max(2, Math.round(count)))
			if (next === cascadeCount) return
			cascadeCount = next
			for (const each of lastCascade) each.fill(NaN)
		},
		get size() {
			return mapSize
		},
		set size(side: number) {
			resizeShadows(side)
		}
	}

	/** The world's terms, as the main view's frame has them; the areas of mist it sees alone, unless another view of the world is drawn */
	const writeWorld = (): void => {
		const far = Math.min(sun.shadowDistance, camera.far)
		const { beyond, haze, clouds } = world
		worldData.set([map.width, map.depth, world.fogOfWar ? 1 : 0, world.fogOfWar ? (world.fogHides ?? 0) : 0], 0)
		if (beyond) {
			worldData.set(beyond.bounds, 4)
			worldData.set([beyond.colour[0], beyond.colour[1], beyond.colour[2], 1], 8)
			worldData.set(beyond.margins, 12)
			worldData[16] = beyond.fade
		} else worldData[11] = 0
		worldData[17] = world.fogOfWar ? (world.fogDrain?.drain ?? 0) : 0
		worldData[18] = world.fogDrain?.brightness ?? 0
		worldData[19] = world.fogOfWar ? (world.fogMurk?.brightness ?? 0) : 0
		worldData.set([far, Math.min(world.shadowFade, far * 0.5), world.fogMurk?.time ?? 0, 0], 20)
		if (haze) {
			worldData.set([haze.start, haze.end, 1, 0], 24)
			worldData.set([haze.colour[0], haze.colour[1], haze.colour[2], 1], 28)
		} else worldData[26] = 0
		worldData.set(clouds ? [clouds.drift[0], clouds.drift[1], clouds.repeat, clouds.strength] : [0, 0, 1, 0], 32)
		worldData[36] = clouds?.masked ? 1 : 0
		writeMist(world.mist, worldData, 40, worldViews ? undefined : seen.planes)
		writeWither(world.wither, worldData, 40 + MIST_FLOATS)
		updateUniformBuffer(engine, worldBuffer, worldData)
	}

	return {
		engine,
		camera,
		sun,
		sky,
		world,
		lamps: lampStore.lamps,
		outlines: layers.outlines,
		glow: layers.glow,
		shadows,
		get covers() {
			return covers
		},
		set covers(next) {
			covers = next
			setCovers(next)
		},
		get clearColour() {
			const { r, g, b } = clearKept
			return [r, g, b] as const
		},
		set clearColour(colour) {
			clearKept = { r: colour[0], g: colour[1], b: colour[2], a: 1 }
			if (debugDraw !== 'count') viewTask.clearColor = clearKept
		},
		viewProjection: seen.viewProjection,
		viewPlanes: seen.planes,
		get aspect() {
			return seen.aspect
		},
		async prepare(material) {
			prepareShader('view', shaderOf('view', material))
			prepareShader('cascade', shaderOf('cascade', material))
			prepareLayers(material)
			await Promise.all(preparing)
		},
		async ready() {
			for (const [key, shader] of shaders) prepareShader(key.includes(' view ') ? 'view' : 'cascade', shader)
			// (and the layers' of what the main view draws: made otherwise as a batch is first drawn into one)
			for (const state of main.batches) prepareLayers(state.material)
			await Promise.all(preparing)
		},
		// (the chain is made again when the canvas changes size: its settings are the one object throughout)
		post: {
			get settings() {
				return picture.settings
			},
			reset: () => picture.reset(),
			get passes() {
				return picture.passes
			},
			// (its WGSL made whole and put to the card: ready once it says nothing is wrong)
			addPass: (place, wgsl, options = {}) =>
				addPostPass(
					picture.settings,
					place,
					wgsl,
					options,
					(body) => passSource(GAME_PASS_SLOTS, body),
					async (code) => {
						const module = deviceOf(engine).createShaderModule({ label: options.name ?? 'game pass', code })
						const info = await module.getCompilationInfo()
						const errors = info.messages.filter((message) => message.type === 'error')
						return errors.length ? errors.map((message) => `${message.lineNum}:${message.linePos} ${message.message}`).join('\n') : undefined
					}
				)
		},
		get map() {
			return map
		},
		set map(size) {
			const width = Math.max(1, Math.floor(size.width))
			const depth = Math.max(1, Math.floor(size.depth))
			if (width === map.width && depth === map.depth) return
			map = { width, depth }
			fogOfWar.resize(width, depth)
			fogOfWar.write(new Uint8Array(width * depth).fill(255))
			cloudMask.resize(width, depth)
			cloudMask.write(new Uint8Array(width * depth * 4).fill(255))
			witherField.resize(width, depth)
			witherField.write(new Uint8Array(width * depth * 4))
		},
		fogOfWar,
		cloudPicture,
		cloudMask,
		witherField,
		texture: (given) => createDataTexture(engine, given),
		behind: () => behind.resource(),
		geometry,
		uniforms(data) {
			const buffer = createUniformBuffer(engine, data)
			return { data, resource: buffer, write: () => updateUniformBuffer(engine, buffer, data), dispose: () => disposeUniformBuffer(buffer) }
		},
		material,
		kindMaterial,
		samplers: { picture: pictureSampler, map: mapSampler },
		batch,
		stream: (given) =>
			createStream(
				{
					engine,
					frameBindings,
					// (its pipeline made off the frame as the stream is made, for the main view: drawn first in a frame
					// later, it does not wait for it; `ready` waits for it with the rest)
					prepare: (shader) => prepareShader('view', shader),
					place(which) {
						const v = which === 'main' ? main : (which as unknown as { core: View }).core
						if (v !== main && !views.has(v)) throw new Error(`A stream "${given.name}" is drawn in a side view let go of`)
						return {
							frameResources: () => v.resources(),
							add: (draw, order) => void v.blended.push({ draw, order }),
							remove(draw) {
								const at = v.blended.findIndex((other) => other.draw === draw)
								if (at < 0) return
								v.blended.splice(at, 1)
								if (at < v.laid) {
									removeRenderDraw(v.blendTask, draw)
									v.laid--
								}
							},
							...(v.closing && {
								closing(gone: () => void) {
									v.closing!.add(gone)
									return () => void v.closing!.delete(gone)
								}
							})
						}
					}
				},
				given
			),
		view: (given) => createSideView(host, given),
		capture: (given) => captureOf(host, picture.settings, given),
		screenshot: async () => {
			const { data, width, height } = await captureScreenshot(engine)
			return { pixels: data, width, height }
		},
		async picture(source, sampling) {
			const bitmap = source instanceof ImageData ? await createImageBitmap(source, { premultiplyAlpha: 'none' }) : source
			const texture = await createTexture2DFromExternalImage(engine, bitmap, { mipMaps: true }).finally(() => {
				// (one made here is copied by now: its decoded pixels let go of at once, not when it is collected)
				if (bitmap !== source) (bitmap as ImageBitmap).close?.()
			})
			let gone = false
			return {
				resource: await createComputeTextureResource(engine, texture),
				view: texture.view,
				sampler: samplerOf(sampling),
				dispose() {
					if (gone) return
					gone = true
					texture.texture.destroy()
				}
			}
		},
		sampler: (sampling) => samplerOf(sampling),
		onFrame(callback) {
			callbacks.add(callback)
			return () => callbacks.delete(callback)
		},
		onError(callback) {
			failures.add(callback)
			return () => failures.delete(callback)
		},
		async start() {
			if (disposed || running) return
			if (!registered) {
				registerFrameGraphContext(context)
				registered = true
			}
			running = resumed = true
			const started = startEngine(engine)
			// (Lite has asked for its first frame: every one after it goes through the cap)
			capLoop()
			await started
		},
		stop,
		get running() {
			return running
		},
		get maxFps() {
			return maxFps
		},
		set maxFps(fps) {
			maxFps = Number.isFinite(fps) && fps > 0 ? fps : 0
			due = 0
		},
		resize,
		dispose() {
			if (disposed) return
			stop()
			disposed = true
			callbacks.clear()
			failures.clear()
			// the tasks with the graph, the rest with the device
			layers.dispose()
			disposeFrameGraphContext(context)
			unwatch()
			disposeEngine(engine)
		},
		stats: () => {
			const card = timing ? clock.card() : undefined
			return { ...stats, gpuMs: card?.ms, skipped, passTimes: card?.tasks, cpu: timing ? clock.cpu() : undefined }
		},
		timePasses(on) {
			if (disposed || on === timing) return
			timing = on
			clock.on = on
			clock.clear()
			void setRenderTaskGpuTimingEnabled(engine, on).catch(() => undefined)
		},
		casters,
		card: {
			device: deviceOf(engine),
			buffers: (of) => ({
				positions: raw(of.positions),
				indices: raw(of.indices),
				streams: new Map([...of.streams].map(([name, buffer]) => [name, raw(buffer)]))
			}),
			view: (of) => ('view' in of ? of.view : of.texture.createView()),
			texture: (of) => of.texture
		},
		get debug() {
			return debug
		},
		set debug(value) {
			debug = value
			// (the wireframe and the overdraw draw the main view's batches with pipelines of their own: each one's slot
			// in the view's pass made again with them, or without, its copies kept again next frame)
			const next = debugDrawOf(value)
			if (next === debugDraw) return
			debugDraw = next
			// (the overdraw counts from nothing: its draws added onto black, not onto the colour behind everything)
			viewTask.clearColor = next === 'count' ? OVERDRAW_CLEAR : clearKept
			for (const state of main.batches) {
				state.hide(main.first)
				state.show(main.first)
			}
		}
	}
}

/** What the overdraw's view is cleared to: no draw yet */
const OVERDRAW_CLEAR: GPUColorDict = { r: 0, g: 0, b: 0, a: 1 }

/** No lamp lit: what a view the lamps are not binned for writes of them */
const NO_LAMPS = { count: 0, scale: 0, bias: 0 }

/**
 * How far in front of what it sees a cascade's depth is read, in its texels along the sun's way: about Babylon's
 * bias for the client's sun (0.001 of a cascade's depth, which its `depthClamp` fits round the cascade: two texels of
 * a map of 2048, with a normal bias of 0.005 besides; three here, which has none, for no acne on a pine's needles). A
 * share of the cascade's depth as it was (0.0008, times the cascade's number) was six times that and more: the
 * cascades reach `CASCADE_BEHIND` behind their sphere, so a share of their depth is a long way, and what lies near
 * what shades it (the needles of a pine under the ones above them) was not shaded: a pine lighter and flatter
 *
 * @beta
 */
export const SHADOW_BIAS_TEXELS = 3

/** The order a pattern turns in, an eighth a frame: each frame far from the last, every eighth in eight frames (the client's `levelFade.ts`) */
const PATTERN_TURNS = [0, 4, 2, 6, 1, 5, 3, 7]

/**
 * How far the ordered patterns are turned in frame `frames` (the frame's `frameTurn()` in WGSL): an eighth a frame
 * while the frames are blended (`blended`: the temporal blend on), so a pixel a fade leaves out is on its share of
 * eight frames; 0 where they are not, the pattern standing still (it would flicker). The client's `levelFadeTurn`
 *
 * @beta
 */
export const patternTurn = (frames: number, blended: boolean): number =>
	blended ? PATTERN_TURNS[frames % PATTERN_TURNS.length] / PATTERN_TURNS.length : 0

/**
 * A cascade's matrix as the receivers read it (`frame.cascades[c]`, at `at` in `data`), moved toward the sun by its
 * bias: its rows are the light's axes scaled by the box's half width (x, y) and by its depth (z), so a world distance
 * along the sun is that times the third row's length, and a texel is the box's width over the map's
 *
 * @beta
 */
export function cascadeBias(data: Float32Array, at: number, mapSize: number): void {
	const across = Math.hypot(data[at], data[at + 4], data[at + 8])
	const along = Math.hypot(data[at + 2], data[at + 6], data[at + 10])
	if (!(across > 0)) return
	const texel = 2 / across / mapSize
	data[at + 14] -= SHADOW_BIAS_TEXELS * texel * along
}

/** The most frames sent to the card and not drawn yet. One waiting is no sign of a slow card: it draws one as the page makes the next */
const AHEAD = 2
/** How early a frame under `maxFps` may come and still be drawn, in milliseconds: the screen's beat is not exact */
const FRAME_EARLY = 1.5

/** Frames the canvas holds another size for before the picture's targets are made again at it: a window being dragged makes none */
const RESIZE_AFTER = 6

export type { Mat4 }
