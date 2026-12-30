/**
 * The picture: the target the view's passes draw into (half floats and a depth that is read after), and what is done
 * to it on its way to the screen:
 *
 *   the temporal blend → the occlusion (the view's depth for its samples and at its mask's texels, its mask at a
 *   half or a quarter, two blurs) → the bloom (what is bright, at a
 *   half, two blurs) → the finish (the occlusion over the colour, the bloom added, exposure, vignette, tone mapping,
 *   gamma, contrast, the colour curve) → the sharpening → FXAA, onto the screen.
 *
 * Each is one triangle in a task of its own, read from `settings` every frame. A stage that is off draws nothing: its
 * task has no draw, and the stage after it reads what the one before it wrote; the last stage that is on draws onto
 * the screen. With every stage off the picture is put on the screen as it is, which is the one pass there must be.
 *
 * The renderer asks it for `target`, `tasks`, each frame's `jitter` and then `frame`.
 *
 * A game's own passes (post/gamePasses.ts, `Renderer.post.addPass`) at the old chain's four places: before the blend
 * and before the occlusion (each pass into one of two targets of half floats at the picture's size, by turns), after
 * FXAA and after the screen's stages (into two at the screen's: the last of the chain's own, or of the screen's
 * stages, draws into the first of them, and the last game pass onto the screen). With none on, none of that is there.
 *
 * A cinematic's lens (`lens`, the client's `CinematicPicture`): depth of field after the occlusion's mask and before the
 * bloom (how blurred each pixel is, three blurs at smaller sizes, a merge: Babylon's High level), and the film (the
 * colours split, the grain) after the sharpening, as one more of the last stages (`into` below), into the finished
 * targets by turns.
 *
 * Not here yet, each with its place in the order above:
 * TODO(grade): a look's look-up table, in the finish.
 *
 * The targets are a share of the canvas's size when the chain is made (`scale`: a look's `renderScale`; the renderer
 * makes the chain again, with the same settings, for another size or share: `Renderer.resize`): every pass works at
 * that size and the last one, FXAA or the plain showing, draws it onto the screen at the screen's. Only the view's
 * own target is made with the chain; a stage's are made the first time it is on (a capture at twice a large canvas
 * with a plain look asks the card for the view's and no other), a frame or two before it first draws.
 *
 * The layers (layers.ts, post/layers.ts) join here: the outlines' edge over the view's colours before the blend,
 * the velocity read by the blend, the glow added by the finish.
 * TODO(timings): the card's time a pass (a timestamp query at each task's ends), which the quality's offer reads.
 */
import {
	addRenderDraw,
	type RenderBindingSet,
	disposeRenderBindingSet,
	removeRenderDraw,
	computeSamplerBinding,
	computeTextureBinding,
	computeUniformBufferBinding,
	type ComputeTextureResource,
	createComputeSampler,
	createComputeTextureResource,
	createRenderBindingSet,
	createRenderDraw,
	createRenderDrawTask,
	createRenderShader,
	createRenderTargetTexture,
	createUniformBuffer,
	disposeRenderTargetTexture,
	disposeUniformBuffer,
	type EngineContext,
	type RenderDraw,
	type RenderDrawTask,
	type RenderShader,
	type RenderTarget,
	setRenderDrawTaskTarget,
	type Task,
	updateUniformBuffer,
	withSampledDepthTexture
} from '@babylonjs/lite'
import { type Mat4, multiply } from './math'
import { GAME_PASS_FLOATS, GAME_PASS_SLOTS, gamePassBody, POST_PASS_VALUES, POST_PASSES_AT, POST_PLACES, type PostPass, type PostPassState, type PostPlace, passesAt } from './post/gamePasses'
import { createLayerTargets, type LayerFrame, type LayerTargets } from './post/layers'
import { createScreenTail, type ScreenStages } from './post/screen'
import {
	blend,
	bloomBlur,
	bloomExtract,
	blurKernel,
	DOF_COC,
	DOF_MERGE,
	dofBlur,
	FILM,
	finish,
	FXAA,
	OCCLUSION,
	OCCLUSION_BLOCK,
	OCCLUSION_DEPTHS,
	occlusionBlur,
	passSource,
	POST_FLOATS,
	SHARPEN,
	SHOW,
	type Slot
} from './post/shaders'
import { createDataTexture } from './textures'

/**
 * What the picture's passes do, each read every frame: the client's `MapPictureLook` and its quality's knobs
 *
 * @beta
 */
export interface PictureSettings {
	/** The temporal blend: every frame drawn a part of a pixel aside, eight of them blended */
	taa: boolean
	/** FXAA, the last pass */
	fxaa: boolean
	/** How dark the occlusion is in a crevice (0: none; the client's looks have 0.6) */
	occlusion: number
	/** How far around a point what hides it is looked for, in cells */
	occlusionRadius: number
	/** `high`: a quarter of the pixels, 16 samples; `low`: a sixteenth, 8 samples */
	occlusionQuality: 'low' | 'high'
	/** How much of the glow around what is bright is added (0: none) */
	bloom: number
	/** How bright a pixel is before it glows, after the exposure */
	bloomThreshold: number
	/** How wide the glow is: 1 is 64 pixels */
	bloomSpread: number
	/** How much the sharpening adds (0: none) */
	sharpen: number
	/** The tone mapping: none, the standard one, ACES or the neutral one */
	tone: 'none' | 'standard' | 'aces' | 'neutral'
	/** What the colour is multiplied by before the tone mapping (1: as drawn) */
	exposure: number
	/** How far the colours are pushed from the middle grey, after the gamma (1: as they are) */
	contrast: number
	/** How full the colours are (1: as they are, 0 grey) */
	saturation: number
	/** A colour the whole picture leans to, as much as `tintAmount` */
	tint: readonly [number, number, number]
	/** How much the picture leans to `tint` (0: none) */
	tintAmount: number
	/** How dark the corners are (0: none), and in what colour */
	vignette: number
	/** The colour the corners darken to */
	vignetteColour: readonly [number, number, number]
	/** A debug view: the occlusion's mask alone, as the finish reads it */
	showOcclusion?: boolean
	/** The share of the canvas's pixels a side the picture is drawn at, from 0.25 to 1 (1 where left out): the last
	 * pass brings it up to the screen. Read by the renderer, which makes the chain again when it changes */
	renderScale?: number
	/** The screen's stages (post/screen.ts: a cut's transition, the videos, a blur, the frame), as the client writes
	 * them: read every frame, and with nothing asked there is no pass of theirs */
	screen?: ScreenStages
	/** A game's own passes over the picture (post/gamePasses.ts: `Renderer.post.addPass`), at their places: read every
	 * frame, the one array carried from a chain to the next. None, or none on: no pass of theirs */
	passes?: PostPass[]
	/** A cinematic's lens (the client's `CinematicPicture`, as it resolves it): none, or nothing in it, no pass of its */
	lens?: PictureLens
}

/**
 * What a cinematic asks of the lens (the client's `WorldPicture.lens`)
 *
 * @beta
 */
export interface PictureLens {
	/** Depth of field: sharp at `distance` cells from the camera, blurred before and behind; `aperture` the f-stop of a 50 mm lens */
	focus?: { distance: number; aperture: number }
	/** Film grain, 0 for none (Babylon's intensity at 30 times it) */
	grain: number
	/** The colours split at the edges, 0 for none (Babylon's amount at 60 times it) */
	aberration: number
}

/** A frame's camera, as the passes need it */
export interface PictureView {
	/** The view and projection the frame is drawn with: jittered */
	viewProjection: Mat4
	/** The same without the jitter */
	plain: Mat4
	/** The projection without the jitter */
	projection: Mat4
	near: number
	far: number
	/** Vertical, in radians */
	fov: number
	/** Where the camera is */
	eye: readonly number[]
	/** The map's fog of war, a texel a cell, for a game's own passes */
	fogOfWar: ComputeTextureResource
	/** What the layers drew this frame (layers.ts), where the view has them */
	layers?: LayerFrame
}

export interface PictureChain {
	/** What the view's passes draw into: colour and depth */
	readonly target: RenderTarget
	/** Its depth, as what comes after the view's passes reads it */
	readonly depth: ComputeTextureResource
	/** The passes after the view's, in their order */
	readonly tasks: readonly Task[]
	/** The layers' targets at its size, and its passes over them */
	readonly layers: LayerTargets
	/** Its targets' size in pixels: the canvas's times `scale` */
	readonly width: number
	readonly height: number
	readonly scale: number
	readonly settings: PictureSettings
	/** Whether the look processes the picture: materials then give linear colours and the finish turns them to gamma
	 * (the client's rule: any of tone mapping, exposure, contrast, saturation, a tint, a vignette) */
	readonly processed: boolean
	/** How far aside a frame is drawn, in clip units: added to the projection */
	jitter(count: number): readonly [number, number]
	/** Called each frame before anything is drawn, once its camera is known */
	frame(count: number, view: PictureView): void
	/** The temporal blend starts over: the next frame is taken whole (the light jumped: an hour set, a cut) */
	reset(): void
	/** How many passes after the view's the last frame drew */
	readonly passes: number
	/** Its targets freed, once its tasks are out of the frame's graph: the renderer has made another in its place */
	dispose(): void
}

/**
 * The picture as drawn, nothing done to it but the two smoothings: what a map with no look of its own has (the client's `PLAIN_PICTURE`)
 *
 * @beta
 */
export const PLAIN_PICTURE: PictureSettings = {
	taa: true,
	fxaa: true,
	occlusion: 0,
	occlusionRadius: 2,
	occlusionQuality: 'high',
	bloom: 0,
	bloomThreshold: 0.9,
	bloomSpread: 1,
	sharpen: 0,
	tone: 'none',
	exposure: 1,
	contrast: 1,
	saturation: 1,
	tint: [1, 1, 1],
	tintAmount: 0,
	vignette: 0,
	vignetteColour: [0, 0, 0]
}

/**
 * What of a frame's stages is there beside the settings: each stage's targets made yet, and what the view drew
 *
 * @beta
 */
export interface PictureHas {
	/** The temporal blend's two targets */
	blend: boolean
	/** The occlusion's mask and its blur's, at the quality asked, and its depths */
	occlusion: boolean
	/** The bloom's two */
	bloom: boolean
	/** The two the finish and the sharpening draw into where the screen is not theirs */
	finished: boolean
	/** What the layers drew this frame: the glow (added by the finish), the velocity (read by the blend) */
	glow: boolean
	/** Whether the layers drew the velocity this frame, read by the blend */
	velocity: boolean
	/** Whether the targets are smaller than the screen (`renderScale`): the finish and the sharpening draw into their own */
	scaled: boolean
	/** Whether the screen's stages take the picture (post/screen.ts: `screenTakes`): its last pass draws into theirs */
	screen: boolean
	/** The depth of field's targets */
	lens: boolean
}

/**
 * A pass after the view's, by its task's name, in their order
 *
 * @beta
 */
export type PictureStage =
	| 'blend'
	| 'occlusion, depth'
	| 'occlusion, block'
	| 'occlusion'
	| 'occlusion, blur across'
	| 'occlusion, blur down'
	| 'depth of field'
	| `depth of field, blur ${0 | 1 | 2} ${'down' | 'across'}`
	| 'depth of field, merge'
	| 'bloom'
	| 'bloom, blur across'
	| 'bloom, blur down'
	| 'finish'
	| 'sharpen'
	| 'film'
	| 'fxaa'
	| 'show'
	/** A game's own pass, by its name (post/gamePasses.ts) */
	| `pass ${string}`

/**
 * Which of the picture's passes a frame draws, and into what: what `pictureStages` decides of the settings
 *
 * @beta
 */
export interface PictureStages {
	/** The temporal blend: off, or on (`moving`: the velocity layer read) */
	blend: false | 'still' | 'moving'
	/** The occlusion's five passes, at a quality */
	occlusion: false | 'low' | 'high'
	/** A cinematic's depth of field: its eight passes */
	depthOfField: boolean
	/** The bloom's three passes */
	bloom: boolean
	/** The finish: off, into a target of its own (a pass after it reads a pixel for a pixel), or onto the screen */
	finish: false | 'own' | 'screen'
	/** The sharpening: off, into a target of its own, or onto the screen */
	sharpen: false | 'own' | 'screen'
	/** A cinematic's film: the colours split, the grain */
	film: false | 'own' | 'screen'
	/** FXAA, the last pass */
	fxaa: boolean
	/** The plain showing: the one pass there must be, where no other draws onto the screen */
	show: boolean
	/** Whether the look processes the picture (any of tone mapping, exposure, contrast, saturation, a tint, a vignette) */
	processed: boolean
	/** Whether the frame asks for the finished targets (the finish or the sharpening may want them) */
	keeps: boolean
	/** The passes drawn, in their order */
	passes: PictureStage[]
	/** What the last of them draws onto: the screen, or the screen's stages' target (`PictureHas.screen`) */
	onto: 'screen' | 'screen stages'
}

/** The targets made, nothing drawn by the layers, at the screen's size: a chain whose stages are all there */
const HAS_ALL: PictureHas = { blend: true, occlusion: true, bloom: true, finished: true, glow: false, velocity: false, scaled: false, screen: false, lens: true }

/** Whether a lens asks for the film (the colours split, the grain) */
const filmOf = (lens: PictureLens | undefined): boolean => !!lens && (lens.grain > 1e-3 || lens.aberration > 1e-3)
/** Babylon's depth of field at its High level: three steps of a kernel of 51 */
const DOF_STEPS = 3
const DOF_KERNEL = 51 / 2 ** (DOF_STEPS - 1)
/** Each step's sizes, down then across, as shares of the picture's (Babylon's ratios) */
const DOF_RATIOS = [
	[1, 0.75],
	[0.75, 0.375],
	[0.375, 0.1875]
] as const

/**
 * Whether a look processes the picture: materials then give linear colours and the finish turns them to gamma
 *
 * @beta
 */
export const processesPicture = (settings: PictureSettings): boolean =>
	settings.tone !== 'none' ||
	settings.exposure !== 1 ||
	settings.contrast !== 1 ||
	settings.saturation !== 1 ||
	settings.tintAmount > 0 ||
	settings.vignette > 0

/**
 * Which of the picture's passes run for settings, and into what, with what is there (`PictureHas`: a stage whose
 * targets are not made yet is off that frame; the glow the layers drew is added by the finish). No card in it: what a
 * chain's `frame` does each frame, and what a test asks of a look. A stage off draws nothing; the last that is on
 * draws onto the screen (or the screen's stages); with none, the plain showing does
 *
 * @beta
 */
export function pictureStages(settings: PictureSettings, given: Partial<PictureHas> = {}): PictureStages {
	const has = { ...HAS_ALL, ...given }
	const blend = settings.taa && has.blend ? (has.velocity ? 'moving' : 'still') : false
	const occlusion = settings.occlusion > 1e-3 && has.occlusion ? settings.occlusionQuality : false
	const bloom = settings.bloom > 1e-3 && has.bloom
	const focus = !!settings.lens?.focus && has.lens
	const processed = processesPicture(settings)
	const sharpens = settings.sharpen > 1e-3
	const films = filmOf(settings.lens)
	// the last three: the finish and the sharpening read a pixel for a pixel, so of a picture smaller than the screen
	// they draw into a target of their own, and FXAA or the plain showing, which read between pixels, bring it up
	const wanted = processed || !!occlusion || bloom || has.glow
	const keeps = wanted || sharpens || films
	const kept = keeps && has.finished
	const finishes = wanted && (kept || (!has.scaled && !settings.fxaa && !sharpens && !films))
	const sharpened = sharpens && kept
	const filmed = films && kept
	const ends = [finishes && !has.scaled && 'finish', sharpened && !has.scaled && 'sharpen', filmed && !has.scaled && 'film', settings.fxaa && 'fxaa'].filter(Boolean)
	const into = (which: 'finish' | 'sharpen' | 'film') => (ends[ends.length - 1] === which || !kept ? 'screen' : 'own')
	const passes: PictureStage[] = []
	// a game's own at their places (`passesAt`: on and ready), none where none is added
	const own = (place: PostPlace) => {
		if (settings.passes?.length) for (const pass of passesAt(settings, place)) passes.push(`pass ${pass.name}`)
	}
	own('beforeTaa')
	if (blend) passes.push('blend')
	own('beforeTone')
	if (occlusion) passes.push('occlusion, depth', 'occlusion, block', 'occlusion', 'occlusion, blur across', 'occlusion, blur down')
	if (focus) {
		passes.push('depth of field')
		for (const step of [0, 1, 2] as const) passes.push(`depth of field, blur ${step} down`, `depth of field, blur ${step} across`)
		passes.push('depth of field, merge')
	}
	if (bloom) passes.push('bloom', 'bloom, blur across', 'bloom, blur down')
	if (finishes) passes.push('finish')
	if (sharpened) passes.push('sharpen')
	if (filmed) passes.push('film')
	if (settings.fxaa) passes.push('fxaa')
	const show = ends.length === 0
	if (show) passes.push('show')
	own('beforeScreen')
	own('end')
	return {
		blend,
		occlusion,
		depthOfField: focus,
		bloom,
		finish: finishes ? into('finish') : false,
		sharpen: sharpened ? into('sharpen') : false,
		film: filmed ? into('film') : false,
		fxaa: settings.fxaa,
		show,
		processed,
		keeps,
		passes,
		onto: has.screen ? 'screen stages' : 'screen'
	}
}

/** The jittered frames the temporal blend takes: Babylon's default */
const TAA_SAMPLES = 8
/** How much of a frame the blend takes */
const TAA_FACTOR = 0.05
const OCCLUSION_QUALITY = { low: { scale: 4, samples: 8 }, high: { scale: 2, samples: 16 } } as const
const TONES = { none: 0, standard: 1, aces: 2, neutral: 3 } as const

const halton = (index: number, base: number): number => {
	let result = 0
	let share = 1 / base
	for (let i = index; i > 0; i = Math.floor(i / base)) {
		result += share * (i % base)
		share /= base
	}
	return result
}

/** The occlusion's samples (occlusion.ts's `hemisphere`): a Hammersley set from 16 on, at random under it (here always the same ones) */
function hemisphere(samples: number): number[] {
	let seed = 12345
	const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
	const inverse = (i: number) => {
		let bits = i
		bits = ((bits << 16) | (bits >>> 16)) >>> 0
		bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0
		bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0
		bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0
		bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0
		return bits * 2.3283064365386963e-10
	}
	const out: number[] = []
	for (let i = 0; i < samples; i++) {
		const [u, v] = samples < 16 ? [random(), random()] : [i / samples, inverse(i)]
		const phi = v * 2 * Math.PI
		const cosTheta = 1 - u * 0.85
		const sinTheta = Math.sqrt(1 - cosTheta * cosTheta)
		out.push(Math.cos(phi) * sinTheta, Math.sin(phi) * sinTheta, cosTheta, 0)
	}
	return out
}
const SPHERES = { low: hemisphere(8), high: hemisphere(16) }

/** A matrix's inverse (the engine's layout), in doubles */
function inverted(m: Mat4, out: Mat4): Mat4 {
	const a = Array.from(m)
	const inv = new Array<number>(16)
	inv[0] = a[5] * a[10] * a[15] - a[5] * a[11] * a[14] - a[9] * a[6] * a[15] + a[9] * a[7] * a[14] + a[13] * a[6] * a[11] - a[13] * a[7] * a[10]
	inv[4] = -a[4] * a[10] * a[15] + a[4] * a[11] * a[14] + a[8] * a[6] * a[15] - a[8] * a[7] * a[14] - a[12] * a[6] * a[11] + a[12] * a[7] * a[10]
	inv[8] = a[4] * a[9] * a[15] - a[4] * a[11] * a[13] - a[8] * a[5] * a[15] + a[8] * a[7] * a[13] + a[12] * a[5] * a[11] - a[12] * a[7] * a[9]
	inv[12] = -a[4] * a[9] * a[14] + a[4] * a[10] * a[13] + a[8] * a[5] * a[14] - a[8] * a[6] * a[13] - a[12] * a[5] * a[10] + a[12] * a[6] * a[9]
	inv[1] = -a[1] * a[10] * a[15] + a[1] * a[11] * a[14] + a[9] * a[2] * a[15] - a[9] * a[3] * a[14] - a[13] * a[2] * a[11] + a[13] * a[3] * a[10]
	inv[5] = a[0] * a[10] * a[15] - a[0] * a[11] * a[14] - a[8] * a[2] * a[15] + a[8] * a[3] * a[14] + a[12] * a[2] * a[11] - a[12] * a[3] * a[10]
	inv[9] = -a[0] * a[9] * a[15] + a[0] * a[11] * a[13] + a[8] * a[1] * a[15] - a[8] * a[3] * a[13] - a[12] * a[1] * a[11] + a[12] * a[3] * a[9]
	inv[13] = a[0] * a[9] * a[14] - a[0] * a[10] * a[13] - a[8] * a[1] * a[14] + a[8] * a[2] * a[13] + a[12] * a[1] * a[10] - a[12] * a[2] * a[9]
	inv[2] = a[1] * a[6] * a[15] - a[1] * a[7] * a[14] - a[5] * a[2] * a[15] + a[5] * a[3] * a[14] + a[13] * a[2] * a[7] - a[13] * a[3] * a[6]
	inv[6] = -a[0] * a[6] * a[15] + a[0] * a[7] * a[14] + a[4] * a[2] * a[15] - a[4] * a[3] * a[14] - a[12] * a[2] * a[7] + a[12] * a[3] * a[6]
	inv[10] = a[0] * a[5] * a[15] - a[0] * a[7] * a[13] - a[4] * a[1] * a[15] + a[4] * a[3] * a[13] + a[12] * a[1] * a[7] - a[12] * a[3] * a[5]
	inv[14] = -a[0] * a[5] * a[14] + a[0] * a[6] * a[13] + a[4] * a[1] * a[14] - a[4] * a[2] * a[13] - a[12] * a[1] * a[6] + a[12] * a[2] * a[5]
	inv[3] = -a[1] * a[6] * a[11] + a[1] * a[7] * a[10] + a[5] * a[2] * a[11] - a[5] * a[3] * a[10] - a[9] * a[2] * a[7] + a[9] * a[3] * a[6]
	inv[7] = a[0] * a[6] * a[11] - a[0] * a[7] * a[10] - a[4] * a[2] * a[11] + a[4] * a[3] * a[10] + a[8] * a[2] * a[7] - a[8] * a[3] * a[6]
	inv[11] = -a[0] * a[5] * a[11] + a[0] * a[7] * a[9] + a[4] * a[1] * a[11] - a[4] * a[3] * a[9] - a[8] * a[1] * a[7] + a[8] * a[3] * a[5]
	inv[15] = a[0] * a[5] * a[10] - a[0] * a[6] * a[9] - a[4] * a[1] * a[10] + a[4] * a[2] * a[9] + a[8] * a[1] * a[6] - a[8] * a[2] * a[5]
	const determinant = a[0] * inv[0] + a[1] * inv[4] + a[2] * inv[8] + a[3] * inv[12]
	for (let i = 0; i < 16; i++) out[i] = inv[i] / determinant
	return out
}

/** A colour of a hue (degrees), a saturation and full value */
function ofHue(hue: number, saturation: number): [number, number, number] {
	const part = (n: number) => {
		const k = (n + hue / 60) % 6
		return 1 - saturation * Math.max(0, Math.min(k, 4 - k, 1))
	}
	return [part(5), part(3), part(1)]
}
const hueOf = ([r, g, b]: readonly number[]): number => {
	const most = Math.max(r, g, b)
	const least = Math.min(r, g, b)
	if (most === least) return 0
	const d = most - least
	const h = most === r ? ((g - b) / d) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4
	return (h * 60 + 360) % 360
}

/** A target of the chain: where a pass draws, and what a later pass reads of it */
interface Made {
	rt: RenderTarget
	colour: ComputeTextureResource
}

/**
 * `given`: the settings it reads, where another chain's go on (a canvas of another size): the plain picture's else.
 * `onto`: what its last pass draws onto, the screen where left out (a side view's chain: a target of `canvas`'s size).
 * `scale`: the share of `canvas`'s size its targets are made at.
 * `alpha`: the colour's alpha kept through every pass (a side view cleared see-through: an editor's picture, a
 * capture with alpha), where else each writes 1; the finished targets are then half floats, not ten bits and two
 */
export async function createPicture(
	engine: EngineContext,
	canvas: { readonly width: number; readonly height: number },
	given?: PictureSettings,
	onto: RenderTarget = engine.scRT,
	scale = 1,
	alpha = false
): Promise<PictureChain> {
	const width = Math.max(1, Math.round(canvas.width * scale))
	const height = Math.max(1, Math.round(canvas.height * scale))
	const scaled = width !== canvas.width || height !== canvas.height
	let disposed = false
	// ---- the targets
	// The view's: half floats (a lamp's light is past white, and reaches the bloom and the tone mapping as it is), and
	// its depth, which the blend, the occlusion and the lamps' passes read.
	const view = createRenderTargetTexture(
		engine,
		{ lbl: 'picture', format: 'rgba16float', dFormat: 'depth32float', depthClearValue: 1, depthCompare: 'less-equal', samples: 1, size: { width, height } },
		withSampledDepthTexture
	)
	const owned = [view]
	const scene: Made = { rt: view.rt, colour: await createComputeTextureResource(engine, view.texture) }
	const depth = await createComputeTextureResource(engine, view.depthTexture!, { sampleType: 'depth' })
	const make = async (lbl: string, format: GPUTextureFormat, across = width, down = height): Promise<Made> => {
		const made = createRenderTargetTexture(engine, { lbl, format, samples: 1, size: { width: Math.max(1, across), height: Math.max(1, down) } })
		// (asked for by a frame, there after the chain was let go of: freed at once)
		if (disposed) disposeRenderTargetTexture(made)
		else owned.push(made)
		return { rt: made.rt, colour: await createComputeTextureResource(engine, made.texture) }
	}
	// the blend's two, written by turns; the occlusion's mask and its blur's, in bytes (half floats cost the client
	// 0.2 to 0.3 ms more), for each quality; the bloom's two at a half; the two a neighbourhood filter reads from
	// after the finish (colours there are within 0..1 or cut to it by the screen: ten bits a channel, half the bytes
	// of half floats)
	// Each pair is made the first time its stage is on: asked for by the frame, there a frame or two after, the stage
	// passed over until then (`ready` waits for it: the stages on as the chain is made are there for its first frame)
	const later = (first: string, second: string, format: GPUTextureFormat, across = width, down = height) => {
		let made: Made[] | undefined
		let asked: Promise<unknown> | undefined
		const ready = () => (asked ??= (async () => (made = [await make(first, format, across, down), await make(second, format, across, down)]))())
		return Object.assign(() => (asked ? made : (void ready(), undefined)), { ready })
	}
	/** One target made the first time it is asked for, as `later`'s two */
	const laterOne = (lbl: string, format: GPUTextureFormat, across = width, down = height) => {
		let made: Made | undefined
		let asked: Promise<unknown> | undefined
		const ready = () => (asked ??= (async () => (made = await make(lbl, format, across, down)))())
		return Object.assign(() => (asked ? made : (void ready(), undefined)), { ready })
	}
	const history = later('picture, blend 0', 'picture, blend 1', 'rgba16float')
	const masks = {
		low: later('occlusion low', 'occlusion low, blur', 'r8unorm', width >> 2, height >> 2),
		high: later('occlusion', 'occlusion, blur', 'r8unorm', width >> 1, height >> 1)
	}
	// the occlusion's depths: for its samples, a pixel each in 16 bits (OCCLUSION_DEPTHS); at each texel of its mask
	const sampleDepths = laterOne('occlusion, depth', 'r16uint')
	const blockDepths = {
		low: laterOne('occlusion low, block', 'r32float', width >> 2, height >> 2),
		high: laterOne('occlusion, block', 'r32float', width >> 1, height >> 1)
	}
	const blooms = later('bloom', 'bloom, blur', 'rgba16float', width >> 1, height >> 1)
	const finished = later('picture, finished', 'picture, sharpened', alpha ? 'rgba16float' : 'rgb10a2unorm')
	// a game's own passes' two at the picture's size (before the blend, before the occlusion) and two at the screen's
	// (after FXAA, after the screen's stages): made the first time one is on
	const linearOwn = later('picture, game pass 0', 'picture, game pass 1', 'rgba16float')
	const screenOwn = later('screen, game pass 0', 'screen, game pass 1', 'rgba16float', canvas.width, canvas.height)
	// a cinematic's depth of field: how blurred each pixel is, each step's two (Babylon's sizes), the merged picture
	let dofMade: { coc: Made; steps: [Made, Made][]; merged: Made } | undefined
	let dofAsked: Promise<unknown> | undefined
	const dofs = () => {
		dofAsked ??= (async () => {
			const coc = await make('depth of field, coc', 'r8unorm')
			const steps: [Made, Made][] = []
			for (let step = 0; step < DOF_STEPS; step++) {
				const [down, across] = DOF_RATIOS[step]
				steps.push([
					await make(`depth of field ${step}, down`, 'rgba16float', Math.round(width * down), Math.round(height * down)),
					await make(`depth of field ${step}, across`, 'rgba16float', Math.round(width * across), Math.round(height * across))
				])
			}
			const merged = await make('depth of field', 'rgba16float')
			dofMade = { coc, steps, merged }
		})()
		return dofMade
	}
	const screen: Made = { rt: onto, colour: scene.colour }
	// the screen's stages take the picture from its last pass where something is asked of them (post/screen.ts)
	const tail = createScreenTail(engine, canvas.width, canvas.height, onto, () => settings.screen)
	const layers = createLayerTargets(engine, width, height, view, depth)

	// ---- what the passes read beside the targets
	const data = new Float32Array(POST_FLOATS)
	const post = createUniformBuffer(engine, data)
	const linear = createComputeSampler(engine, { minFilter: 'linear', magFilter: 'linear' })
	const repeating = createComputeSampler(engine, { minFilter: 'linear', magFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' })
	// the occlusion's noise (occlusion.ts): a direction a texel
	const noise = await createDataTexture(engine, { label: 'occlusion noise', width: 128, height: 128, format: 'rgba8unorm' })
	{
		const pixels = new Uint8Array(128 * 128 * 4)
		let seed = 2463534242
		const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
		for (let i = 0; i < 128 * 128; i++) {
			const x = random() * 2 - 1
			const y = random() * 2 - 1
			const length = Math.hypot(x, y) || 1
			pixels.set([Math.round((x / length) * 127.5 + 127.5), Math.round((y / length) * 127.5 + 127.5), 0, 255], i * 4)
		}
		noise.write(pixels)
	}
	const shared: Record<string, unknown> = { post, depth, linear, repeating, noise: noise.resource }

	// ---- a pass: a task, the shaders it has drawn with, and a draw for each set of things it has read
	const shaders = new Map<string, { shader: RenderShader; slots: readonly Slot[] }>()
	const shaderOf = (name: string, source: () => { slots: readonly Slot[]; body: string }) => {
		let made = shaders.get(name)
		if (!made) {
			const { slots, body } = source()
			const shader = createRenderShader(engine, {
				name,
				renderSource: passSource(slots, body),
				bindings: slots.map(([slot, kind], binding) =>
					kind === 'u' || kind === 'g'
						? computeUniformBufferBinding(slot, { group: 0, binding })
						: kind === 's'
							? computeSamplerBinding(slot, { group: 0, binding, type: 'filtering' })
							: computeTextureBinding(slot, {
									group: 0,
									binding,
									...(kind === 'd' && { sampleType: 'depth' as const }),
									...(kind === 'f' && { sampleType: 'unfilterable-float' as const }),
									...(kind === 'i' && { sampleType: 'uint' as const })
								})
				),
				primitive: { topology: 'triangle-list' }
			})
			shaders.set(name, (made = { shader, slots }))
		}
		return made
	}
	interface Pass {
		task: RenderDrawTask
		draws: Map<string, RenderDraw>
		drawn?: RenderDraw
		target?: RenderTarget
	}
	const pass = (name: string): Pass => ({ task: createRenderDrawTask(engine, { name, target: engine.scRT, clear: false }), draws: new Map() })
	const order = {
		taa: pass('blend'),
		occlusionDepth: pass('occlusion, depth'),
		occlusionBlock: pass('occlusion, block'),
		occlusion: pass('occlusion'),
		occlusionH: pass('occlusion, blur across'),
		occlusionV: pass('occlusion, blur down'),
		coc: pass('depth of field'),
		dofDown0: pass('depth of field, blur 0 down'),
		dofAcross0: pass('depth of field, blur 0 across'),
		dofDown1: pass('depth of field, blur 1 down'),
		dofAcross1: pass('depth of field, blur 1 across'),
		dofDown2: pass('depth of field, blur 2 down'),
		dofAcross2: pass('depth of field, blur 2 across'),
		dofMerge: pass('depth of field, merge'),
		extract: pass('bloom'),
		bloomH: pass('bloom, blur across'),
		bloomV: pass('bloom, blur down'),
		finish: pass('finish'),
		sharpen: pass('sharpen'),
		film: pass('film'),
		fxaa: pass('fxaa'),
		show: pass('show')
	}
	let passes = 0
	/** A pass draws this frame: into `to`, with a shader, reading `reads` (a slot's name to a texture; the rest are the shared ones) */
	const draw = (which: Pass, to: Made, name: string, source: () => { slots: readonly Slot[]; body: string }, reads: Record<string, Made | undefined>, turn = '') => {
		passes++
		if (which.target !== to.rt) setRenderDrawTaskTarget(which.task, (which.target = to.rt))
		const key = `${name} ${turn}`
		let made = which.draws.get(key)
		if (!made) {
			const { shader, slots } = shaderOf(name, source)
			const resources: Record<string, unknown> = {}
			for (const [slot] of slots) resources[slot] = reads[slot]?.colour ?? shared[slot]
			made = createRenderDraw(shader, createRenderBindingSet(shader, resources), { vertexCount: 3 })
			made.enabled = false
			addRenderDraw(which.task, made)
			which.draws.set(key, made)
		}
		if (which.drawn !== made) {
			if (which.drawn) which.drawn.enabled = false
			made.enabled = true
			which.drawn = made
		}
	}
	/** A pass does not draw this frame: its task has nothing to do */
	const rest = (which: Pass) => {
		if (which.drawn) which.drawn.enabled = false
		which.drawn = undefined
	}

	const settings: PictureSettings = given ?? { ...PLAIN_PICTURE }
	const processes = () => processesPicture(settings)

	// ---- a frame
	const last = new Float32Array(16)
	const back = new Float32Array(16)
	const reproject = new Float32Array(16)
	let whole = true
	let blended = false
	/** The frame's camera, for a game's own passes */
	let seen: PictureView | undefined

	const frame = (count: number, camera: PictureView): void => {
		// a game's own passes on now at each place (none: nothing of theirs this frame), the screen's pair made where any is after FXAA
		gameRest()
		const any = !!settings.passes?.length
		const early = any ? passesAt(settings, 'beforeTaa') : []
		const toned = any ? passesAt(settings, 'beforeTone') : []
		const late = any ? passesAt(settings, 'beforeScreen') : []
		const ending = any ? passesAt(settings, 'end') : []
		const lin = early.length || toned.length ? linearOwn() : undefined
		const pair = (screenOwnMade = late.length || ending.length ? screenOwn() : undefined)
		// the screen's stages draw into the first of the pair where a game's pass comes after them
		const taken = tail.frame(count, pair && ending.length ? pair[0].rt : onto)
		const after = !!pair && (late.length > 0 || (!taken && ending.length > 0))
		screen.rt = after ? pair![0].rt : (taken?.rt ?? onto)
		// (a stage whose targets the card does not have yet is off this frame: asking makes them)
		const blends = settings.taa ? history() : undefined
		const occluding = settings.occlusion > 1e-3
		const masked = occluding ? masks[settings.occlusionQuality]() : undefined
		const depths = occluding ? sampleDepths() : undefined
		const block = occluding ? blockDepths[settings.occlusionQuality]() : undefined
		const mask = masked && depths && block ? masked : undefined
		const bloom = settings.bloom > 1e-3 ? blooms() : undefined
		const dof = settings.lens?.focus ? dofs() : undefined
		const laid = layers.frame(camera.layers, inverted(camera.viewProjection, back), camera.fogOfWar)
		const has = { blend: !!blends, occlusion: !!mask, bloom: !!bloom, glow: !!laid.glow, velocity: !!laid.velocity, scaled, screen: !!taken, lens: !!dof }
		// which passes run: the finished targets asked for only where a stage may want them
		const keeps = pictureStages(settings, { ...has, finished: false }).keeps
		const kept = keeps ? finished() : undefined
		const stages = pictureStages(settings, { ...has, finished: !!kept })
		const taa = !!stages.blend
		const occluded = !!stages.occlusion
		const bloomed = stages.bloom
		const processed = stages.processed
		const quality = OCCLUSION_QUALITY[settings.occlusionQuality]
		const jittered = taa ? jitter(count) : ([0, 0] as const)
		if (taa && !blended) whole = true
		blended = taa

		// what the passes read
		seen = camera
		multiply(inverted(camera.viewProjection, back), whole ? camera.plain : last, reproject)
		last.set(camera.plain)
		data.set(reproject, 0)
		data.set(camera.projection, 16)
		const tanY = Math.tan(camera.fov / 2)
		data.set([width, height, 1 / width, 1 / height], 32)
		data.set([camera.near, camera.far, tanY * (width / height), tanY], 36)
		data.set([jittered[0], jittered[1], whole ? 1 : TAA_FACTOR, 0], 40)
		data.set([settings.occlusion, settings.occlusionRadius, quality.scale, quality.samples], 44)
		data.set([settings.bloomThreshold / Math.max(settings.exposure, 1e-3), settings.bloom * 0.3, camera.layers?.glow?.strength ?? 0, alpha ? 1 : 0], 48)
		data.set([TONES[settings.tone], settings.exposure, settings.contrast, settings.showOcclusion ? 1 : 0], 52)
		data.set([settings.vignetteColour[0], settings.vignetteColour[1], settings.vignetteColour[2], settings.vignette * 3], 56)
		const curve = settings.tintAmount > 0 ? ofHue(hueOf(settings.tint), 0.5 * settings.tintAmount * settings.tintAmount) : [1, 1, 1]
		data.set([curve[0], curve[1], curve[2], settings.saturation], 60)
		const reach = Math.tan(0.25)
		data.set([settings.sharpen, processed ? 1 : 0, reach * (width / height), reach], 64)
		// a cinematic's lens: Babylon's depth of field in millimetres of a 50 mm lens (`cocPrecalculation`), the grain and
		// the colours split as the client set them (30 and 60 times what is asked), the grain's seed a frame's own
		const lens = settings.lens
		const focusAt = (lens?.focus?.distance ?? 10) * 1000
		const aperture = 50 / Math.max(lens?.focus?.aperture ?? 1.4, 1e-3)
		data.set([focusAt, (aperture * 50) / Math.max(focusAt - 50, 1e-3), (lens?.grain ?? 0) * 30, Math.random() + 1], 68)
		data.set([(lens?.aberration ?? 0) * 60, 0, Math.SQRT1_2, Math.SQRT1_2], 72)
		data.set(SPHERES[settings.occlusionQuality], 76)
		updateUniformBuffer(engine, post, data)
		whole = false
		passes = 0

		// a game's own before the blend (the view as drawn, jittered); the blend into one of its two by turns, the other
		// its history; a game's own after it, before the occlusion
		let colour = scene
		let turn = 'scene'
		if (lin && early.length) ({ colour, turn } = gameRun('beforeTaa', early, colour, turn, lin, count))
		if (blends && stages.blend) {
			const now = count & 1
			if (stages.blend === 'moving' && laid.velocity) draw(order.taa, blends[now], 'blend moving', () => blend(true), { source: colour, history: blends[1 - now], velocity: laid.velocity }, `${now} ${turn}`)
			else draw(order.taa, blends[now], 'blend', () => blend(false), { source: colour, history: blends[1 - now] }, `${now} ${turn}`)
			colour = blends[now]
			turn = `blend ${now}`
		} else rest(order.taa)
		if (lin && toned.length) ({ colour, turn } = gameRun('beforeTone', toned, colour, turn, lin, count))

		// the occlusion's depths, its mask, blurred across into its second target and down back into its first
		if (mask && depths && block && stages.occlusion) {
			const which = settings.occlusionQuality
			draw(order.occlusionDepth, depths, 'occlusion depth', () => OCCLUSION_DEPTHS, {})
			draw(order.occlusionBlock, block, 'occlusion block', () => OCCLUSION_BLOCK, {}, which)
			draw(order.occlusion, mask[0], 'occlusion', () => OCCLUSION, { sampleDepths: depths }, which)
			draw(order.occlusionH, mask[1], 'occlusion across', () => occlusionBlur(true), { mask: mask[0], blockDepth: block }, which)
			draw(order.occlusionV, mask[0], 'occlusion down', () => occlusionBlur(false), { mask: mask[1], blockDepth: block }, which)
		} else {
			rest(order.occlusionDepth)
			rest(order.occlusionBlock)
			rest(order.occlusion)
			rest(order.occlusionH)
			rest(order.occlusionV)
		}

		// a cinematic's depth of field: how blurred, three steps of blur down and across (each reading the last), the merge
		const dofPasses = [order.dofDown0, order.dofAcross0, order.dofDown1, order.dofAcross1, order.dofDown2, order.dofAcross2]
		if (dof && stages.depthOfField) {
			const taps = blurKernel(DOF_KERNEL)
			draw(order.coc, dof.coc, 'depth of field', () => DOF_COC, {})
			let from: Made = colour
			for (let step = 0; step < DOF_STEPS; step++) {
				const [down, across] = dof.steps[step]
				draw(dofPasses[step * 2], down, `dof down ${taps.length}`, () => dofBlur(false, taps), { source: from, coc: dof.coc }, step ? `${step}` : turn)
				draw(dofPasses[step * 2 + 1], across, `dof across ${taps.length}`, () => dofBlur(true, taps), { source: down, coc: dof.coc }, `${step}`)
				from = across
			}
			const [[, least], [, more], [, most]] = dof.steps
			draw(order.dofMerge, dof.merged, 'dof merge', () => DOF_MERGE, { source: colour, coc: dof.coc, blurStep0: most, blurStep1: more, blurStep2: least }, turn)
			colour = dof.merged
			turn = 'depth of field'
		} else {
			rest(order.coc)
			for (const each of dofPasses) rest(each)
			rest(order.dofMerge)
		}

		// the bloom: what is bright at a half, blurred across and down
		if (bloom && stages.bloom) {
			const taps = blurKernel(Math.max(4, Math.round(64 * settings.bloomSpread)) * 0.5)
			const kernel = taps.length
			draw(order.extract, bloom[0], `bloom${mask ? ' occluded' : ''}`, () => bloomExtract(occluded), { source: colour, ...(mask && { mask: mask[0], blockDepth: block }) }, `${turn} ${settings.occlusionQuality}`)
			draw(order.bloomH, bloom[1], `bloom across ${kernel}`, () => bloomBlur(true, taps), { source: bloom[0] })
			draw(order.bloomV, bloom[0], `bloom down ${kernel}`, () => bloomBlur(false, taps), { source: bloom[1] })
		} else {
			rest(order.extract)
			rest(order.bloomH)
			rest(order.bloomV)
		}

		// the last three, each onto the screen where none follows it (`pictureStages`: of a picture smaller than the
		// screen the finish and the sharpening draw into a target of their own, and FXAA or the plain showing bring it up)
		const glowing = laid.glow
		if (stages.finish) {
			const to = stages.finish === 'own' && kept ? kept[0] : screen
			draw(
				order.finish,
				to,
				`finish${occluded ? ' occluded' : ''}${bloomed ? ' bloomed' : ''}${glowing ? ' glowing' : ''}`,
				() => finish(occluded, bloomed, !!glowing),
				{ source: colour, ...(mask && { mask: mask[0], blockDepth: block }), ...(bloom && { bloom: bloom[0] }), ...(glowing && { glow: glowing[0], glowSmall: glowing[1] }) },
				`${turn} ${settings.occlusionQuality}`
			)
			colour = to
			turn = 'finished'
		} else rest(order.finish)
		if (stages.sharpen) {
			const to = stages.sharpen === 'own' && kept ? kept[1] : screen
			draw(order.sharpen, to, 'sharpen', () => SHARPEN, { source: colour }, turn)
			colour = to
			turn = 'sharpened'
		} else rest(order.sharpen)
		// a cinematic's film: into the finished target the last stage did not draw into
		if (stages.film) {
			const to = stages.film === 'own' && kept ? (colour === kept[0] ? kept[1] : kept[0]) : screen
			draw(order.film, to, 'film', () => FILM, { source: colour }, turn)
			colour = to
			turn = `filmed ${kept && to === kept[1] ? 1 : 0}`
		} else rest(order.film)
		if (stages.fxaa) draw(order.fxaa, screen, 'fxaa', () => FXAA, { source: colour }, turn)
		else rest(order.fxaa)
		if (stages.show) draw(order.show, screen, 'show', () => SHOW, { source: colour }, turn)
		else rest(order.show)
		// a game's own after FXAA: from the first of the screen's pair, the last onto the screen or the screen's stages;
		// those at the end after the screen's stages, from the pair's first again, the last onto the screen
		// (with no screen's stage between, those at the end go on from the last after FXAA)
		if (pair && late.length) {
			const out = gameRun('beforeScreen', late, pair[0], 'screen', pair, count, taken ? taken.rt : ending.length ? undefined : onto)
			if (!taken && ending.length) gameRun('end', ending, out.colour, out.turn, pair, count, onto)
		} else if (pair && !taken && ending.length) gameRun('end', ending, pair[0], 'screen', pair, count, onto)
		if (pair && taken && ending.length) gameRun('end', ending, pair[0], 'end', pair, count, onto)
	}

	// ---- a game's own passes: a few tasks at each place, run only in a frame that draws a pass in them
	interface GameSlot {
		task: RenderDrawTask
		drawn?: RenderDraw
		target?: RenderTarget
	}
	const gameSlots = Object.fromEntries(
		POST_PLACES.map((place) => [
			place,
			Array.from({ length: POST_PASSES_AT }, (_, at): GameSlot => {
				const task = createRenderDrawTask(engine, { name: `game pass, ${place} ${at}`, target: engine.scRT, clear: false })
				task.executionEnabled = false
				return { task }
			})
		])
	) as Record<PostPlace, GameSlot[]>
	/** What each pass drawn so far has: its uniforms, and its draws by slot and what they read */
	const gameMade = new Map<PostPassState, { buffer: ReturnType<typeof createUniformBuffer>; data: Float32Array; draws: Map<string, { draw: RenderDraw; task: RenderDrawTask; bindings: RenderBindingSet }> }>()
	const letGo = (pass: PostPassState) => {
		const made = gameMade.get(pass)
		if (!made) return
		gameMade.delete(pass)
		for (const { draw, task, bindings } of made.draws.values()) {
			removeRenderDraw(task, draw)
			disposeRenderBindingSet(bindings)
		}
		disposeUniformBuffer(made.buffer)
		shaders.delete(`game pass ${pass.id}`)
	}
	/**
	 * The passes of a place drawn from `from`, each into one of `pair` by turns (never the one it reads), the last onto
	 * `last` where given: what the next stage reads after them, and its name for the draws' keys
	 */
	const gameRun = (place: PostPlace, list: readonly PostPassState[], from: Made, turn: string, pair: Made[], count: number, last?: RenderTarget): { colour: Made; turn: string } => {
		let colour = from
		for (let at = 0; at < list.length; at++) {
			const pass = list[at]
			const slot = gameSlots[place][at]
			const into = pair[0] === colour ? pair[1] : pair[0]
			const final = last && at === list.length - 1
			const to = final ? last : into.rt
			let made = gameMade.get(pass)
			if (!made) {
				const data = new Float32Array(GAME_PASS_FLOATS)
				gameMade.set(pass, (made = { buffer: createUniformBuffer(engine, data), data, draws: new Map() }))
			}
			const key = `${at} ${turn}`
			let own = made.draws.get(key)
			if (!own) {
				const { shader } = shaderOf(`game pass ${pass.id}`, () => ({ slots: GAME_PASS_SLOTS, body: gamePassBody(pass.wgsl) }))
				const bindings = createRenderBindingSet(shader, { post, game: made.buffer, source: colour.colour, depth, linear, fogOfWar: seen!.fogOfWar })
				const draw = createRenderDraw(shader, bindings, { vertexCount: 3 })
				draw.enabled = false
				addRenderDraw(slot.task, draw)
				made.draws.set(key, (own = { draw, task: slot.task, bindings }))
			}
			const size = final ? { width: canvas.width, height: canvas.height } : { width: pair === screenOwnMade ? canvas.width : width, height: pair === screenOwnMade ? canvas.height : height }
			made.data.set([size.width, size.height, 1 / size.width, 1 / size.height, performance.now() / 1000, count, 0, 0], 0)
			made.data.set(pass.values.subarray(0, POST_PASS_VALUES), 8)
			made.data.set(seen!.eye, 8 + POST_PASS_VALUES)
			made.data.set(back, 12 + POST_PASS_VALUES)
			updateUniformBuffer(engine, made.buffer, made.data)
			slot.task.executionEnabled = true
			if (slot.target !== to) setRenderDrawTaskTarget(slot.task, (slot.target = to))
			if (slot.drawn !== own.draw) {
				if (slot.drawn) slot.drawn.enabled = false
				own.draw.enabled = true
				slot.drawn = own.draw
			}
			pass.drawn = true
			passes++
			if (!final) {
				colour = into
				turn = `${place} ${at} ${into === pair[0] ? 0 : 1}`
			}
		}
		return { colour, turn }
	}
	let screenOwnMade: Made[] | undefined
	/** Every game pass's slot run in no frame; what was taken away let go of */
	const gameRest = () => {
		for (const place of POST_PLACES)
			for (const slot of gameSlots[place]) {
				if (slot.drawn) slot.drawn.enabled = false
				slot.drawn = undefined
				slot.task.executionEnabled = false
			}
		for (const pass of gameMade.keys()) {
			pass.drawn = false
			if (pass.removed) letGo(pass)
		}
	}

	const jitter = (count: number): readonly [number, number] => {
		if (!settings.taa || !history()) return [0, 0]
		const index = (count % TAA_SAMPLES) + 1
		return [(halton(index, 2) - 0.5) / (width / 2), (halton(index, 3) - 0.5) / (height / 2)]
	}

	// the targets of the stages that are on now, before the first frame
	if (settings.taa) await history.ready()
	if (settings.occlusion > 1e-3) await Promise.all([masks[settings.occlusionQuality].ready(), sampleDepths.ready(), blockDepths[settings.occlusionQuality].ready()])
	if (settings.bloom > 1e-3) await blooms.ready()
	if (processes() || settings.occlusion > 1e-3 || settings.bloom > 1e-3 || settings.sharpen > 1e-3 || filmOf(settings.lens)) await finished.ready()

	return {
		target: view.rt,
		depth,
		tasks: [
			...layers.tasks,
			...gameSlots.beforeTaa.map((each) => each.task),
			order.taa.task,
			...gameSlots.beforeTone.map((each) => each.task),
			...Object.values(order)
				.filter((each) => each !== order.taa)
				.map((each) => each.task),
			...gameSlots.beforeScreen.map((each) => each.task),
			...tail.tasks,
			...gameSlots.end.map((each) => each.task)
		],
		layers,
		width,
		height,
		scale,
		settings,
		get processed() {
			return processes()
		},
		jitter,
		frame,
		reset() {
			whole = true
		},
		get passes() {
			return passes + tail.passes
		},
		dispose() {
			disposed = true
			layers.dispose()
			tail.dispose()
			for (const each of Object.values(order)) each.task.dispose()
			for (const pass of [...gameMade.keys()]) letGo(pass)
			for (const place of POST_PLACES) for (const slot of gameSlots[place]) slot.task.dispose()
			for (const each of owned) disposeRenderTargetTexture(each)
			disposeUniformBuffer(post)
			noise.dispose()
		}
	}
}
