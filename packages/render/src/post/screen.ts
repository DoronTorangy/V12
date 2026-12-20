/**
 * The screen's stages: what is done to the picture after its own passes (picture.ts) and before the screen, for a
 * cinematic and for the client's own fade. In their order:
 *
 *   a cut's transition (the new shot over the old one: through a colour, dissolving, a wipe, an iris, a push, a
 *   slide, a blur, a zoom, or a mask of the game's own in WGSL) → the videos drawn into the picture (a box each) →
 *   a blur (across and down, at a half) → the frame (a crop and a stretch of the picture, a vignette, a tint, an
 *   overlay, a fade to a colour, the bars).
 *
 * They are told what to draw by values the client writes each frame (`ScreenStages`, under `PictureSettings.screen`:
 * the one object goes from a chain to the next when the canvas changes size). With nothing asked there is no pass,
 * no target and no branch in another pass: the picture's last pass draws onto the screen as before. With anything
 * asked, that pass draws into a target of these stages and the last of them draws onto the screen.
 *
 * **The old shot of a transition** is one of two things. `kept`: the picture as the last frame left it. The stages
 * have two targets for what comes in; at a cut the one written last is left as it is and the next frames go into the
 * other, so keeping a frame is no copy and no pass. `keep` says to route the picture through them while a cinematic
 * plays, so that a cut has a last frame: one pass a frame (the showing), which a letterboxed cinematic's frame is
 * anyway. Or a `Picture` drawn elsewhere every frame: a side view of the world from the old shot's camera.
 *
 * **A video** is the element's frame copied into a texture of ours when it has a new one
 * (`copyExternalImageToTexture`: one blit on the card a new frame, the size of the file). `importExternalTexture`
 * would do without the copy, but an external texture lives for one frame and wants a bind group made each frame and
 * a shader variant of its own (`texture_external`), which Lite's binding sets (made once a draw) do not give.
 *
 * Here uv runs down the screen; the client's shaders ran up it, and what they said in those terms (a wipe's angle,
 * an iris's middle, a mask of the game's) is given `up`, the same point counted from the bottom.
 */
import {
	addRenderDraw,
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
	updateUniformBuffer
} from '@babylonjs/lite'
import { createDataTexture, type DataTexture, deviceOf } from '../textures'

type Rgb = readonly [number, number, number]

/**
 * A picture another pass binds: a side view's (`SideView.picture`), one made of an image (`Renderer.picture`)
 *
 * @beta
 */
export interface ScreenPicture {
	/** The texture as a pass binds it @internal */
	readonly resource: ComputeTextureResource
}

/**
 * The transitions the stages draw themselves, by the number their shader takes
 *
 * @beta
 */
export const TRANSITION_KINDS = { cut: 0, fade: 1, dissolve: 2, wipe: 3, iris: 4, push: 5, slide: 6, blur: 7, zoom: 8, flash: 9 } as const

/**
 * A transition being played. A new object is a new cut: the old shot is taken as the object is first seen, and for as
 * long as it is the one given, its values are read every frame
 *
 * @beta
 */
export interface ScreenTransition {
	/** One of the stages' own (`TRANSITION_KINDS`) */
	kind: number
	/** A mask of the game's own in the stages' place: the body of `fn mask(uv: vec2f, t: f32, at: vec2f, soft: f32) -> f32`
	 * in WGSL (1 where the old picture shows, 0 the new; `uv` and `at` from the bottom left), under a name of its own */
	mask?: { id: string; wgsl: string }
	/** How far along, 0 (all old) to 1 (all new) */
	t: number
	/** The colour a fade or a flash goes through */
	colour: Rgb
	/** The angle a wipe, a push or a slide moves along, in radians, 0 from left to right, a quarter turn upwards */
	angle: number
	/** An iris's middle, shares of the screen from its bottom left */
	at: readonly [number, number]
	/** How soft the edge of a wipe or an iris is, as a share of the picture */
	soft: number
	/** An iris's shape: 0 a circle, 1 a diamond, 2 a star */
	shape: number
	/** The other way round: an iris closing on its point */
	reverse: boolean
	/** The old shot: the picture as the frame before this object came left it, or one drawn elsewhere every frame */
	old: 'kept' | ScreenPicture
}

/**
 * What the frame draws over the picture, as numbers (the client's `ScreenState`, its bars already shares by side)
 *
 * @beta
 */
export interface ScreenFrame {
	/** The bars' shares of the frame: top, bottom, left, right */
	bars: readonly [number, number, number, number]
	/** The bars' colour */
	barColour: Rgb
	/** How soft the bars' edge is, as a share of the frame's height */
	barSoft: number
	/** A fade to a colour over all of it, as much as `opacity` (0: none) */
	fade: { colour: Rgb; opacity: number }
	/** How dark the corners are (0: none), and how soft the darkening comes in */
	vignette: { amount: number; softness: number }
	/** A colour the picture leans to, as much as `amount` (0: none) */
	tint: { colour: Rgb; amount: number }
	/** A colour, or a picture coloured by it, over the picture: 0 over it, 1 multiplied, 2 screened, 3 added */
	overlay: { colour: Rgb; opacity: number; blend: number; picture?: ScreenPicture }
	/** The part of the picture that fills the frame: x, y, width, height as shares from its top left */
	crop: readonly [number, number, number, number]
	/** The picture stretched about its centre */
	stretch: readonly [number, number]
}

/**
 * What is drawn of a video in a frame: the client's `VideoPlaneFrame`, pixels of the page from its top left
 *
 * @beta
 */
export interface ScreenVideoBox {
	/** The box's middle, pixels */
	middle: readonly [number, number]
	/** Width and height of the box in pixels, before its transitions scale it */
	size: readonly [number, number]
	/**
	 * From a point of the screen (pixels from the box's middle) to where it is on the box as it was before its turn, its
	 * size and its transitions moved it: `x' = a x + c y + e`, `y' = b x + d y + f`, as `[a, b, c, d, e, f]`
	 */
	inverse: readonly [number, number, number, number, number, number]
	/** How clear, 0 to 1 */
	opacity: number
	/** Where the picture is in the box: shares (x, y, width, height), as `fit` lays it */
	picture: readonly [number, number, number, number]
	/** The part of the file shown, as shares (x, y, width, height) of it */
	source: readonly [number, number, number, number]
	/** What a wipe leaves of the box: shares of it taken off its top, right, bottom and left */
	inset: readonly [number, number, number, number]
	/** An iris: its middle (shares of the box) and its reach (pixels); none where the reach is below 0 */
	iris: readonly [number, number, number]
	/** Round corners, pixels */
	radius: number
	/** A border inside the box, pixels, of `borderColor` */
	border: number
	/** The colour of the border */
	borderColor: Rgb
	/** The colour filters as one: each of red, green, blue made of the file's red, green, blue and a constant (`[r, g, b, k]` three times) */
	color: readonly number[]
	/** The colour taken out, how far from it, over how much more it comes back; none when left out */
	chroma?: { color: Rgb; threshold: number; soft: number }
}

/**
 * A video drawn into the picture: its element, and what to draw of it each frame (null: nothing this frame)
 *
 * @beta
 */
export interface ScreenVideo {
	/** The video playing: its frame copied in whenever it has a new one */
	element: HTMLVideoElement
	/** The page's pixels the boxes are said in: the canvas's size as the page lays it out */
	screen(): { width: number; height: number }
	/** What to draw of it this frame, for the page's pixels (`screen`) and the file's size (`video`): null for nothing */
	box(screen: { width: number; height: number }, video: { width: number; height: number }): ScreenVideoBox | null
}

/**
 * What the stages draw, written by the client and read every frame
 *
 * @beta
 */
export interface ScreenStages {
	/** The picture goes through the stages' targets though nothing is drawn over it, so that a cut has the last frame */
	keep: boolean
	/** The targets are made ahead of the first ask: there for the first frame of a fade that begins at once */
	prepare: boolean
	/** A cut's transition being played: none where undefined */
	transition: ScreenTransition | undefined
	/** The videos, the lowest first: four at once at most */
	videos: ScreenVideo[]
	/** The picture blurred by so many pixels; 0 sharp */
	blur: number
	/** What the frame draws over the picture, the last stage: none where undefined */
	frame: ScreenFrame | undefined
}

/** The stages with nothing asked of them */
/**
 * Whether the screen's stages take the picture this frame: something asked of them (a picture kept for a cut, a
 * transition, a video, a blur, the frame). Where nothing is, there is no pass of theirs and the picture's last pass
 * draws onto the screen (`PictureHas.screen`)
 *
 * @beta
 */
export const screenTakes = (stages: ScreenStages | undefined): boolean =>
	!!stages && (stages.keep || !!stages.transition || stages.videos.length > 0 || stages.blur > 0.01 || !!stages.frame)

/**
 * The stages with nothing asked of them
 *
 * @beta
 */
export const createScreenStages = (): ScreenStages => ({ keep: false, prepare: false, transition: undefined, videos: [], blur: 0, frame: undefined })

/**
 * How many videos are drawn into the picture at once
 *
 * @beta
 */
export const SCREEN_VIDEOS = 4

const VERTEX = /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> Out {
	let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
	var out: Out;
	out.clip = vec4f(at * 2.0 - 1.0, 0.0, 1.0);
	out.uv = vec2f(at.x, 1.0 - at.y);
	return out;
}
// a point counted from the bottom left to where a texture has it, and back
fn flip(p: vec2f) -> vec2f { return vec2f(p.x, 1.0 - p.y); }
`

type SlotKind = 'u' | 't' | 's'
type Slots = readonly (readonly [string, SlotKind])[]

const source = (slots: Slots, block: string, body: string): string =>
	`${VERTEX}\n${block}\n${slots
		.map(([name, kind], at) => `@group(0) @binding(${at}) ${kind === 'u' ? `var<uniform> ${name}: Block` : kind === 't' ? `var ${name}: texture_2d<f32>` : `var ${name}: sampler`};`)
		.join('\n')}\n${body}`

const TRANSITION_SLOTS: Slots = [
	['values', 'u'],
	['source', 't'],
	['old', 't'],
	['linear', 's']
]
const TRANSITION_BLOCK = /* wgsl */ `
struct Block {
	// how far along, how soft an edge is, which of the stages' own, 1 where there is an old picture
	progress: vec4f,
	// the angle, an iris's middle (from the bottom left), its shape
	look: vec4f,
	colour: vec4f,
	// the picture's width over its height, 1 for the other way round
	frame: vec4f,
}`

/** The client's transitions (`transition.ts`, its WGSL): `v` is its `vUV`, a point from the bottom left */
const TRANSITION_BODY = /* wgsl */ `
fn inside(p: vec2f) -> vec2f { return clamp(p, vec2f(0.0), vec2f(1.0)); }
fn within(p: vec2f) -> f32 { return step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0); }
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let v = flip(in.uv);
	let now = textureSampleLevel(source, linear, in.uv, 0.0);
	let was = textureSampleLevel(old, linear, in.uv, 0.0);
	let t = values.progress.x;
	let soft = max(values.progress.y, 0.0001);
	let kind = values.progress.z;
	let dir = vec2f(cos(values.look.x), sin(values.look.x));
	var c = now.rgb;
	if (values.progress.w < 0.5 || kind < 0.5) {
		c = now.rgb;
	} else if (kind < 1.5 || kind > 8.5) {
		if (t < 0.5) { c = mix(was.rgb, values.colour.rgb, t * 2.0); } else { c = mix(values.colour.rgb, now.rgb, (t - 0.5) * 2.0); }
	} else if (kind < 2.5) {
		c = mix(was.rgb, now.rgb, t);
	} else if (kind < 3.5) {
		let d = dot(v - 0.5, dir) / (abs(dir.x) + abs(dir.y)) + 0.5;
		let edge = t * (1.0 + 2.0 * soft) - soft;
		c = mix(now.rgb, was.rgb, smoothstep(edge - soft, edge + soft, d));
	} else if (kind < 4.5) {
		let p = (v - values.look.yz) * vec2f(values.frame.x, 1.0);
		var d = length(p);
		if (values.look.w > 0.5 && values.look.w < 1.5) { d = abs(p.x) + abs(p.y); }
		if (values.look.w > 1.5) { d = length(p) * (1.0 + 0.35 * cos(5.0 * atan2(p.y, p.x))); }
		let far = length(vec2f(values.frame.x, 1.0)) * 1.4 + soft * 2.0;
		var m = smoothstep(t * far - soft, t * far + soft, d);
		if (values.frame.y > 0.5) { m = 1.0 - smoothstep((1.0 - t) * far - soft, (1.0 - t) * far + soft, d); }
		c = mix(now.rgb, was.rgb, m);
	} else if (kind < 5.5) {
		let o = v + dir * t;
		let n = v - dir * (1.0 - t);
		let a = textureSampleLevel(old, linear, flip(inside(o)), 0.0);
		let b = textureSampleLevel(source, linear, flip(inside(n)), 0.0);
		c = select(b.rgb, a.rgb, within(o) > 0.5);
	} else if (kind < 6.5) {
		let n = v - dir * (1.0 - t);
		let b = textureSampleLevel(source, linear, flip(inside(n)), 0.0);
		c = select(was.rgb, b.rgb, within(n) > 0.5);
	} else if (kind < 7.5) {
		let r = t * 0.03;
		var sum = vec3f(0.0);
		for (var i = -2; i <= 2; i++) {
			for (var j = -2; j <= 2; j++) {
				sum += textureSampleLevel(old, linear, flip(inside(v + vec2f(f32(i), f32(j)) * r / vec2f(values.frame.x, 1.0) * 0.5)), 0.0).rgb;
			}
		}
		c = mix(sum / 25.0, now.rgb, smoothstep(0.3, 1.0, t));
	} else {
		let z = textureSampleLevel(old, linear, flip(inside(0.5 + (v - 0.5) / (1.0 + t * 2.0))), 0.0);
		c = mix(z.rgb, now.rgb, t);
	}
	return vec4f(c, 1.0);
}`

/** A game's mask in the template: its function, and the mix it makes */
const maskBody = (body: string) => /* wgsl */ `
fn mask(uv: vec2f, t: f32, at: vec2f, soft: f32) -> f32 {
${body}
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let now = textureSampleLevel(source, linear, in.uv, 0.0);
	let was = textureSampleLevel(old, linear, in.uv, 0.0);
	let m = clamp(mask(flip(in.uv), values.progress.x, values.look.yz, max(values.progress.y, 0.0001)), 0.0, 1.0);
	var c = mix(now.rgb, was.rgb, m);
	if (values.progress.w < 0.5) { c = now.rgb; }
	return vec4f(c, 1.0);
}`

const FRAME_SLOTS: Slots = [
	['values', 'u'],
	['source', 't'],
	['over', 't'],
	['linear', 's']
]
const FRAME_BLOCK = /* wgsl */ `
struct Block {
	// the bars' shares: top, bottom, left, right
	bars: vec4f,
	// the bars' colour, and how soft their edge is
	barLook: vec4f,
	fade: vec4f,
	// how dark the corners are, how soft the darkening comes in
	vignette: vec4f,
	tint: vec4f,
	overlay: vec4f,
	crop: vec4f,
	stretch: vec4f,
	// 1 where the overlay is a picture, how it is laid over (0 over, 1 multiplied, 2 screened, 3 added)
	flags: vec4f,
}`

/** The client's frame (`screen.ts`, its WGSL), on a uv that runs down: a bar's share is counted from its own side */
const FRAME_BODY = /* wgsl */ `
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	var uv = values.crop.xy + in.uv * values.crop.zw;
	uv = 0.5 + (uv - 0.5) / values.stretch.xy;
	var c = textureSampleLevel(source, linear, uv, 0.0).rgb;
	if (values.vignette.x > 0.0) {
		let d = length(in.uv - 0.5) * 1.41421;
		c *= 1.0 - smoothstep(1.0 - values.vignette.y, 1.0, d) * values.vignette.x;
	}
	if (values.tint.w > 0.0) { c = mix(c, c * values.tint.rgb, values.tint.w); }
	if (values.overlay.w > 0.0) {
		var o = vec4f(values.overlay.rgb, 1.0);
		if (values.flags.x > 0.5) { o = textureSampleLevel(over, linear, in.uv, 0.0) * vec4f(values.overlay.rgb, 1.0); }
		let a = o.a * values.overlay.w;
		if (values.flags.y < 0.5) { c = mix(c, o.rgb, a); }
		else if (values.flags.y < 1.5) { c = mix(c, c * o.rgb, a); }
		else if (values.flags.y < 2.5) { c = mix(c, 1.0 - (1.0 - c) * (1.0 - o.rgb), a); }
		else { c = c + o.rgb * a; }
	}
	if (values.fade.w > 0.0) { c = mix(c, values.fade.rgb, values.fade.w); }
	let edge = max(values.barLook.w, 0.0001);
	var cover = 0.0;
	if (values.bars.x > 0.0) { cover = max(cover, 1.0 - smoothstep(values.bars.x, values.bars.x + edge, in.uv.y)); }
	if (values.bars.y > 0.0) { cover = max(cover, smoothstep(1.0 - values.bars.y - edge, 1.0 - values.bars.y, in.uv.y)); }
	if (values.bars.z > 0.0) { cover = max(cover, 1.0 - smoothstep(values.bars.z, values.bars.z + edge, in.uv.x)); }
	if (values.bars.w > 0.0) { cover = max(cover, smoothstep(1.0 - values.bars.w - edge, 1.0 - values.bars.w, in.uv.x)); }
	return vec4f(mix(c, values.barLook.rgb, cover), 1.0);
}`

const BLUR_SLOTS: Slots = [
	['values', 'u'],
	['source', 't'],
	['linear', 's']
]
const BLUR_BLOCK = /* wgsl */ `
struct Block {
	// a step along the blur's way, in uv; how many taps a side; the Gaussian's deviation in taps
	along: vec4f,
}`
/** A Gaussian along one way: as many taps a side as the blur is wide at this size, two texels a step read between them */
const BLUR_BODY = /* wgsl */ `
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let taps = i32(values.along.z);
	let deviation = max(values.along.w, 0.001);
	var sum = vec3f(0.0);
	var total = 0.0;
	for (var i = -taps; i <= taps; i++) {
		let x = f32(i);
		let weight = exp(-(x * x) / (2.0 * deviation * deviation));
		sum += textureSampleLevel(source, linear, in.uv + values.along.xy * x, 0.0).rgb * weight;
		total += weight;
	}
	return vec4f(sum / total, 1.0);
}`

const VIDEO_SLOTS: Slots = [
	['values', 'u'],
	['source', 't'],
	['video', 't'],
	['linear', 's']
]
const VIDEO_BLOCK = /* wgsl */ `
struct Block {
	// the page's size in its pixels (x, y)
	screen: vec4f,
	box: vec4f,
	turn: vec4f,
	shift: vec4f,
	// how clear, the corners' radius, the border's width
	look: vec4f,
	picture: vec4f,
	part: vec4f,
	inset: vec4f,
	iris: vec4f,
	borderColour: vec4f,
	red: vec4f,
	green: vec4f,
	blue: vec4f,
	key: vec4f,
	keyRange: vec4f,
}`
/** The client's video box (`videoPass.ts`, its WGSL): a point of the screen taken to the box's own place, then the file's */
const VIDEO_BODY = /* wgsl */ `
fn chromaOf(c: vec3f) -> vec2f {
	return vec2f(-0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b, 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let c = textureSampleLevel(source, linear, in.uv, 0.0);
	let p = in.uv * values.screen.xy - values.box.xy;
	let q = vec2f(values.turn.x * p.x + values.turn.z * p.y, values.turn.y * p.x + values.turn.w * p.y) + values.shift.xy;
	let l = q / max(values.box.zw, vec2f(0.0001)) + 0.5;
	let f = (l - values.picture.xy) / max(values.picture.zw, vec2f(0.0001));
	let v = textureSampleLevel(video, linear, values.part.xy + clamp(f, vec2f(0.0), vec2f(1.0)) * values.part.zw, 0.0);
	let rgb = vec3f(dot(values.red.rgb, v.rgb) + values.red.a, dot(values.green.rgb, v.rgb) + values.green.a, dot(values.blue.rgb, v.rgb) + values.blue.a);
	var shown = select(0.0, 1.0, f.x >= 0.0 && f.x <= 1.0 && f.y >= 0.0 && f.y <= 1.0);
	if (values.key.a > 0.5) {
		shown = shown * smoothstep(values.keyRange.x, values.keyRange.x + max(values.keyRange.y, 0.0001), length(chromaOf(v.rgb) - chromaOf(values.key.rgb)) * 1.41421);
	}
	let extent = values.box.zw * 0.5;
	let radius = min(values.look.y, min(extent.x, extent.y));
	let d = abs(q) - (extent - radius);
	let edge = length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - radius;
	var inside = clamp(0.5 - edge, 0.0, 1.0);
	if (l.y < values.inset.x || l.x > 1.0 - values.inset.y || l.y > 1.0 - values.inset.z || l.x < values.inset.w) { inside = 0.0; }
	if (values.iris.z >= 0.0 && length((l - values.iris.xy) * values.box.zw) > values.iris.z) { inside = 0.0; }
	var drawn = vec4f(clamp(rgb, vec3f(0.0), vec3f(1.0)), shown);
	if (values.look.z > 0.0 && edge > -values.look.z) { drawn = vec4f(values.borderColour.rgb, 1.0); }
	return vec4f(mix(c.rgb, drawn.rgb, drawn.a * inside * values.look.x), 1.0);
}`

const SHOW_SLOTS: Slots = [
	['source', 't'],
	['linear', 's']
]
const SHOW_BODY = /* wgsl */ `
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return vec4f(textureSampleLevel(source, linear, in.uv, 0.0).rgb, 1.0);
}`

/** A target of the stages: where a pass draws, what a later one reads of it, and a name for the draws that read it */
interface Made {
	rt: RenderTarget
	colour: ComputeTextureResource
	id: string
}

/** The stages of one chain: see the top of this file */
export interface ScreenTail {
	/** The stages' passes, after the picture's own in the frame */
	readonly tasks: readonly Task[]
	/**
	 * Once a frame, before the picture's last passes are set: where the last of them draws this frame in the screen's
	 * place, with the stages' own passes set to take it from there onto the screen. None: nothing is asked (or the
	 * targets are not there yet), and the picture goes onto the screen as it is. `out`: what their last pass draws onto
	 * this frame where not the chain's screen (a game's passes at the end come after them: picture.ts)
	 */
	frame(count: number, out?: RenderTarget): { rt: RenderTarget } | undefined
	/** How many passes the stages drew in the last frame */
	readonly passes: number
	dispose(): void
}

/**
 * The stages of a chain whose last pass draws onto `onto`, of `width` by `height` pixels. `asked`: what to draw, read
 * every frame (none: a chain nobody gave stages to)
 */
export function createScreenTail(engine: EngineContext, width: number, height: number, onto: RenderTarget, asked: () => ScreenStages | undefined): ScreenTail {
	let disposed = false
	const owned: ReturnType<typeof createRenderTargetTexture>[] = []
	const buffers: ReturnType<typeof createUniformBuffer>[] = []
	let serial = 0
	const make = async (lbl: string, across = width, down = height): Promise<Made> => {
		const made = createRenderTargetTexture(engine, { lbl, format: 'rgba8unorm', samples: 1, size: { width: Math.max(1, across), height: Math.max(1, down) } })
		// (asked for by a frame, there after the chain was let go of: freed at once)
		if (disposed) disposeRenderTargetTexture(made)
		else owned.push(made)
		return { rt: made.rt, colour: await createComputeTextureResource(engine, made.texture), id: `${lbl} ${serial++}` }
	}
	// Made the first time something is asked (or ahead, `prepare`), there a frame or two after: the two the picture
	// comes into by turns, the two the stages pass it along in, the blur's two at a half, the picture a pass reads
	// where it has none (white)
	let made: { into: [Made, Made]; along: [Made, Made]; half: [Made, Made]; white: DataTexture } | undefined
	let making: Promise<unknown> | undefined
	const targets = () => {
		making ??= (async () => {
			const white = await createDataTexture(engine, { label: 'screen, no picture', width: 1, height: 1, format: 'rgba8unorm' })
			white.write(new Uint8Array([255, 255, 255, 255]))
			const all = {
				into: [await make('screen, in 0'), await make('screen, in 1')] as [Made, Made],
				along: [await make('screen, along 0'), await make('screen, along 1')] as [Made, Made],
				half: [await make('screen, blur 0', width >> 1, height >> 1), await make('screen, blur 1', width >> 1, height >> 1)] as [Made, Made],
				white
			}
			if (disposed) white.dispose()
			else made = all
		})()
		return made
	}
	const linear = createComputeSampler(engine, { minFilter: 'linear', magFilter: 'linear' })

	// ---- a pass: a task, a block of uniforms, and a draw for each set of things it has read
	const shaders = new Map<string, RenderShader>()
	const shaderOf = (name: string, slots: Slots, block: string, body: string): RenderShader => {
		let shader = shaders.get(name)
		if (!shader) {
			shader = createRenderShader(engine, {
				name,
				renderSource: source(slots, block, body),
				bindings: slots.map(([slot, kind], binding) =>
					kind === 'u'
						? computeUniformBufferBinding(slot, { group: 0, binding })
						: kind === 's'
							? computeSamplerBinding(slot, { group: 0, binding, type: 'filtering' })
							: computeTextureBinding(slot, { group: 0, binding })
				),
				primitive: { topology: 'triangle-list' }
			})
			shaders.set(name, shader)
		}
		return shader
	}
	interface Pass {
		task: RenderDrawTask
		data: Float32Array
		buffer: ReturnType<typeof createUniformBuffer>
		draws: Map<string, RenderDraw>
		drawn?: RenderDraw
		target?: RenderTarget
	}
	const pass = (name: string, floats: number): Pass => {
		const task = createRenderDrawTask(engine, { name, target: onto, clear: false })
		task.executionEnabled = false
		const data = new Float32Array(Math.max(floats, 4))
		const buffer = createUniformBuffer(engine, data)
		buffers.push(buffer)
		return { task, data, buffer, draws: new Map() }
	}
	const order = {
		transition: pass('screen, transition', 16),
		videos: Array.from({ length: SCREEN_VIDEOS }, (_, at) => pass(`screen, video ${at}`, 60)),
		blurAcross: pass('screen, blur across', 4),
		blurDown: pass('screen, blur down', 4),
		frame: pass('screen, frame', 36),
		show: pass('screen, show', 4)
	}
	const every = [order.transition, ...order.videos, order.blurAcross, order.blurDown, order.frame, order.show]
	let passes = 0
	/** A pass draws this frame: into `to`, with a shader, reading the textures of `reads` (a slot's name to what is bound, and a name for it) */
	const draw = (which: Pass, to: RenderTarget, name: string, slots: Slots, block: string, body: string, reads: Record<string, { colour: ComputeTextureResource; id: string }>) => {
		passes++
		which.task.executionEnabled = true
		if (which.target !== to) setRenderDrawTaskTarget(which.task, (which.target = to))
		let key = name
		for (const [slot, kind] of slots) if (kind === 't') key += `|${reads[slot].id}`
		let draws = which.draws.get(key)
		if (!draws) {
			const shader = shaderOf(name, slots, block, body)
			const resources: Record<string, unknown> = {}
			for (const [slot, kind] of slots) resources[slot] = kind === 'u' ? which.buffer : kind === 's' ? linear : reads[slot].colour
			draws = createRenderDraw(shader, createRenderBindingSet(shader, resources), { vertexCount: 3 })
			draws.enabled = false
			addRenderDraw(which.task, draws)
			which.draws.set(key, draws)
		}
		if (which.drawn !== draws) {
			if (which.drawn) which.drawn.enabled = false
			draws.enabled = true
			which.drawn = draws
		}
		updateUniformBuffer(engine, which.buffer, which.data)
	}
	/** A pass does not draw this frame: its task is not run */
	const rest = (which: Pass) => {
		if (which.drawn) which.drawn.enabled = false
		which.drawn = undefined
		which.task.executionEnabled = false
	}

	// ---- pictures made elsewhere, named for the draws that read them
	const names = new WeakMap<object, string>()
	const named = (picture: ScreenPicture) => {
		let id = names.get(picture.resource as object)
		if (!id) names.set(picture.resource as object, (id = `picture ${serial++}`))
		return { colour: picture.resource, id }
	}

	// ---- the videos' textures: the element's frame copied in when it has a new one
	interface Film {
		texture?: DataTexture
		making?: Promise<unknown>
		size: [number, number]
		/** The moment of the file last copied */
		took?: number
		id: string
	}
	const films = new Map<HTMLVideoElement, Film>()
	const filmOf = (element: HTMLVideoElement): Film | undefined => {
		const across = element.videoWidth
		const down = element.videoHeight
		if (!across || !down) return undefined
		let film = films.get(element)
		if (film && (film.size[0] !== across || film.size[1] !== down)) {
			film.texture?.dispose()
			films.delete(element)
			film = undefined
		}
		if (!film) {
			const next: Film = { size: [across, down], id: `video ${serial++}` }
			films.set(element, (film = next))
			next.making = createDataTexture(engine, { label: 'screen, video', width: across, height: down, format: 'rgba8unorm', target: true }).then((texture) => {
				if (disposed || films.get(element) !== next) texture.dispose()
				else next.texture = texture
			})
		}
		if (!film.texture) return undefined
		// the element's frame where it may have a new one: playing, or at another moment than the last taken. While it
		// seeks it has none of its own, and the last one taken is drawn
		if (element.readyState >= 2) {
			const now = element.currentTime
			if (!(element.paused && film.took === now)) {
				film.took = now
				deviceOf(engine).queue.copyExternalImageToTexture({ source: element }, { texture: film.texture.texture }, [across, down])
			}
		}
		return film.took === undefined ? undefined : film
	}

	// ---- a frame
	let current = 0
	const written = [-2, -2]
	let seen: ScreenTransition | undefined
	let kept: Made | undefined
	const frame = (count: number, out: RenderTarget = onto): { rt: RenderTarget } | undefined => {
		passes = 0
		for (const each of every) rest(each)
		const stages = asked()
		if (!stages) return undefined
		// the videos let go of: their textures are for as long as they are in the list
		if (films.size)
			for (const [element, film] of films)
				if (!stages.videos.some((video) => video.element === element)) {
					film.texture?.dispose()
					films.delete(element)
				}
		const { transition } = stages
		const blurred = stages.blur > 0.01
		if (!screenTakes(stages)) {
			if (stages.prepare) targets()
			seen = undefined
			kept = undefined
			return undefined
		}
		const all = targets()
		if (!all) return undefined
		// a cut: the picture the last frame left stays where it is, and from here the frames go into the other target
		if (transition !== seen) {
			seen = transition
			kept = undefined
			if (transition?.old === 'kept' && written[current] === count - 1) {
				kept = all.into[current]
				current = 1 - current
			}
		}
		written[current] = count
		const into = all.into[current]

		// the stages that draw this frame, in their order: each reads what the one before wrote, the last onto the screen
		const run: ((from: Made, to: RenderTarget) => void)[] = []
		if (transition) {
			const old = transition.old === 'kept' ? kept : named(transition.old)
			const which = order.transition
			run.push((from, to) => {
				which.data.set([transition.t, transition.soft, transition.kind, old ? 1 : 0], 0)
				which.data.set([transition.angle, transition.at[0], transition.at[1], transition.shape], 4)
				which.data.set([transition.colour[0], transition.colour[1], transition.colour[2], 1], 8)
				which.data.set([width / Math.max(height, 1), transition.reverse ? 1 : 0, 0, 0], 12)
				const reads = { source: from, old: old ?? { colour: all.white.resource, id: 'white' } }
				if (transition.mask) draw(which, to, `screen transition ${transition.mask.id}`, TRANSITION_SLOTS, TRANSITION_BLOCK, maskBody(transition.mask.wgsl), reads)
				else draw(which, to, 'screen transition', TRANSITION_SLOTS, TRANSITION_BLOCK, TRANSITION_BODY, reads)
			})
		}
		for (let at = 0; at < stages.videos.length && at < SCREEN_VIDEOS; at++) {
			const video = stages.videos[at]
			const film = filmOf(video.element)
			if (!film?.texture) continue
			const screen = video.screen()
			const box = video.box(screen, { width: film.size[0], height: film.size[1] })
			if (!box) continue
			const which = order.videos[at]
			const texture = film.texture
			run.push((from, to) => {
				const [a, b, c, d, e, f] = box.inverse
				const m = box.color
				const { data } = which
				data.set([screen.width, screen.height, 0, 0], 0)
				data.set([box.middle[0], box.middle[1], box.size[0], box.size[1]], 4)
				data.set([a, b, c, d], 8)
				data.set([e, f, 0, 0], 12)
				data.set([box.opacity, box.radius, box.border, 0], 16)
				data.set(box.picture, 20)
				data.set(box.source, 24)
				data.set(box.inset, 28)
				data.set([box.iris[0], box.iris[1], box.iris[2], 0], 32)
				data.set([box.borderColor[0], box.borderColor[1], box.borderColor[2], 0], 36)
				data.set([m[0], m[1], m[2], m[3]], 40)
				data.set([m[4], m[5], m[6], m[7]], 44)
				data.set([m[8], m[9], m[10], m[11]], 48)
				data.set([box.chroma?.color[0] ?? 0, box.chroma?.color[1] ?? 0, box.chroma?.color[2] ?? 0, box.chroma ? 1 : 0], 52)
				data.set([box.chroma?.threshold ?? 0, box.chroma?.soft ?? 0, 0, 0], 56)
				draw(which, to, 'screen video', VIDEO_SLOTS, VIDEO_BLOCK, VIDEO_BODY, { source: from, video: { colour: texture.resource, id: film.id } })
			})
		}
		// the blur at a half: across into its first target, down into its second, which the frame then reads
		let blurry: Made | undefined
		if (blurred) {
			// (as wide as the client's: a kernel of twice the pixels at the picture's size, so as many taps a side here)
			const taps = Math.min(Math.max(Math.round(stages.blur * 0.5), 1), 24)
			const across = order.blurAcross
			const down = order.blurDown
			blurry = all.half[1]
			run.push((from) => {
				across.data.set([2 / width, 0, taps, taps / 2], 0)
				draw(across, all.half[0].rt, 'screen blur', BLUR_SLOTS, BLUR_BLOCK, BLUR_BODY, { source: from })
				down.data.set([0, 2 / height, taps, taps / 2], 0)
				draw(down, all.half[1].rt, 'screen blur', BLUR_SLOTS, BLUR_BLOCK, BLUR_BODY, { source: all.half[0] })
			})
		}
		const shown = stages.frame
		let from = into
		let turn = 0
		for (let at = 0; at < run.length; at++) {
			const blurs = blurred && at === run.length - 1
			const last = !blurs && at === run.length - 1 && !shown
			const to = last ? out : all.along[turn].rt
			run[at](from, to)
			if (!blurs && !last) {
				from = all.along[turn]
				turn = 1 - turn
			}
		}
		if (blurry) from = blurry
		if (shown) {
			const { data } = order.frame
			data.set(shown.bars, 0)
			data.set([shown.barColour[0], shown.barColour[1], shown.barColour[2], shown.barSoft], 4)
			data.set([shown.fade.colour[0], shown.fade.colour[1], shown.fade.colour[2], Math.min(shown.fade.opacity, 1)], 8)
			data.set([shown.vignette.amount, Math.max(shown.vignette.softness, 0.001), 0, 0], 12)
			data.set([shown.tint.colour[0], shown.tint.colour[1], shown.tint.colour[2], shown.tint.amount], 16)
			data.set([shown.overlay.colour[0], shown.overlay.colour[1], shown.overlay.colour[2], shown.overlay.opacity], 20)
			data.set(shown.crop, 24)
			data.set([Math.max(shown.stretch[0], 1e-3), Math.max(shown.stretch[1], 1e-3), 0, 0], 28)
			data.set([shown.overlay.picture ? 1 : 0, shown.overlay.blend, 0, 0], 32)
			const over = shown.overlay.picture ? named(shown.overlay.picture) : { colour: all.white.resource, id: 'white' }
			draw(order.frame, out, 'screen frame', FRAME_SLOTS, FRAME_BLOCK, FRAME_BODY, { source: from, over })
		} else if (run.length === 0 || blurry) {
			// nothing over the picture but its keeping (or a blur alone): shown as it is
			draw(order.show, out, 'screen show', SHOW_SLOTS, '', SHOW_BODY, { source: from })
		}
		return into
	}

	return {
		tasks: every.map((each) => each.task),
		frame,
		get passes() {
			return passes
		},
		dispose() {
			disposed = true
			for (const each of every) each.task.dispose()
			for (const each of owned) disposeRenderTargetTexture(each)
			for (const each of buffers) disposeUniformBuffer(each)
			for (const film of films.values()) film.texture?.dispose()
			films.clear()
			made?.white.dispose()
		}
	}
}
