/**
 * A game's own passes over the picture (the client's `WorldPicture.addPass`, the old `PassChain`'s places): WGSL of the
 * game's, drawn by the picture's chain (picture.ts) at one of four places among its own passes:
 *
 *   `beforeTaa`: the view as drawn, jittered, before the temporal blend (linear, past white where it is lit so);
 *   `beforeTone`: after the blend, before the occlusion, the bloom and the finish (linear still);
 *   `beforeScreen`: the picture finished (after FXAA), before the screen's stages (a cut's transition, the frame);
 *   `end`: after everything, the screen's bars too.
 *
 * Each is kept in `PictureSettings.passes` (the one array goes from a chain to the next when the canvas changes size),
 * drawn once its WGSL is ready (`ready`: the card said nothing wrong of it; `error` what it said else, and it is never
 * drawn), while it is `enabled`, in its place by its `order` and then as added. With none added, or none on, the chain
 * has no pass, no target and no branch more than before: a pass that is not there costs nothing.
 *
 * A pass's WGSL is the body of a module that writes `fn shade(uv: vec2f, colour: vec4f) -> vec4f`: `colour` is the
 * picture at `uv` (from the top left, as the screen's pixels), what it returns is written there. It may read beside:
 * `source` (the picture, `texture_2d<f32>`), `linear` (a sampler), `depth` (the view's depth, `texture_depth_2d`, at
 * the view's size), `post` (the picture's own uniforms: `post.size`, the view's, and `post.camera`, near, far and the
 * view's tangents) and `game` (its own: `game.size`, its target's width, height and their inverses; `game.time`,
 * the seconds since the page began and the frame's count; `game.values`, four `vec4f` the game's code sets, `values`;
 * `game.eye`, where the camera is). And the map under it: `placeOf(uv, stored)`, the place in the world of a point of the
 * picture at a depth as stored (`placeAt(uv)`: of what the view drew there), and `fogOfWar`, a texel a cell of the map,
 * how bright the fog of war leaves it (`fogAt(place)`: at a place's x and z; all of it 1 where no fog is drawn).
 */
import type { PictureSettings } from '../picture'

/**
 * Where a game's pass goes among the picture's own: before which of them
 *
 * @beta
 */
export type PostPlace = 'beforeTaa' | 'beforeTone' | 'beforeScreen' | 'end'

/**
 * The places, in their order in the chain
 *
 * @beta
 */
export const POST_PLACES: readonly PostPlace[] = ['beforeTaa', 'beforeTone', 'beforeScreen', 'end']

/**
 * How many of a game's passes one place draws in a frame: the rest are not drawn (said by `PostPass.drawn`)
 *
 * @beta
 */
export const POST_PASSES_AT = 4

/**
 * How many floats a pass's own `values` are: four `vec4f`
 *
 * @beta
 */
export const POST_PASS_VALUES = 16

/**
 * How a game's own pass is added (`Renderer.post.addPass`), beside its place and its WGSL
 *
 * @beta
 */
export interface PostPassOptions {
	/** What it is called: in the frame's passes (`pass <name>`). `pass` and a number where left out */
	name?: string
	/** Its order among the passes at its place: the lower first, then as added. 0 where left out */
	order?: number
	/** Drawn from the start (true) */
	enabled?: boolean
}

/**
 * A game's own pass, once added (`Renderer.post.addPass`)
 *
 * @beta
 */
export interface PostPass {
	/** What it is called: in the frame's passes (`pass <name>`) */
	readonly name: string
	/** Where among the picture's passes it is drawn */
	readonly place: PostPlace
	/** Its order among the passes at its place: the lower first, then as added */
	readonly order: number
	/** Its WGSL as given: `fn shade(uv: vec2f, colour: vec4f) -> vec4f` and what it needs */
	readonly wgsl: string
	/** Its WGSL made into a shader with nothing wrong: drawn from then, while `enabled` */
	readonly ready: boolean
	/** What the card said is wrong with its WGSL: never drawn */
	readonly error: string | undefined
	/** Off leaves it out of the chain, kept made, so that it is on again at once */
	enabled: boolean
	/** Whether the last frame drew it */
	readonly drawn: boolean
	/** What its WGSL reads as `game.values` (four `vec4f`), as written here: read every frame */
	readonly values: Float32Array
	/** Takes it out of the chain for good, its shader and its uniforms let go of */
	remove(): void
	/** Whether it was taken out for good (`remove`) */
	readonly removed: boolean
}

/** A pass as the chain keeps it: what the chain writes back of it beside what the game sees */
export interface PostPassState extends PostPass {
	/** A number of its own: its shader's and its draws' names */
	readonly id: number
	/** The order it was added in, among all */
	readonly added: number
	ready: boolean
	error: string | undefined
	drawn: boolean
	removed: boolean
}

/** Says what is wrong with a module's WGSL, nothing where it is right: the card's word (`getCompilationInfo`), or none to ask */
export type CheckWgsl = (code: string) => Promise<string | undefined>

let serial = 0

/** The bindings a game's pass reads, in their order, and its source around the game's WGSL: written beside `passSource`'s common part */
export const GAME_PASS_SLOTS = [
	['post', 'u'],
	['game', 'g'],
	['source', 't'],
	['depth', 'd'],
	['linear', 's'],
	['fogOfWar', 't']
] as const

/** Floats of a pass's own block: its size, its time, its values, the eye, the way back from the picture into the world */
export const GAME_PASS_FLOATS = 8 + POST_PASS_VALUES + 4 + 16

const GAME_BLOCK = /* wgsl */ `
struct GamePass {
	// its target's width and height in pixels, and 1 / them
	size: vec4f,
	// the seconds since the page began, the frame's count
	time: vec4f,
	// what the game's code sets (\`PostPass.values\`)
	values: array<vec4f, 4>,
	// where the camera is
	eye: vec4f,
	// from a point of the frame's clip space, as it is drawn, to the world
	toWorld: mat4x4f,
}
`

/** What a pass asks of the map under the picture */
const GAME_WORLD = /* wgsl */ `
fn placeOf(uv: vec2f, stored: f32) -> vec3f {
	let at = game.toWorld * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, stored, 1.0);
	return at.xyz / at.w;
}
fn storedAt(uv: vec2f) -> f32 {
	let size = vec2i(textureDimensions(depth));
	return textureLoad(depth, clamp(vec2i(uv * vec2f(size)), vec2i(0), size - 1), 0);
}
fn placeAt(uv: vec2f) -> vec3f { return placeOf(uv, storedAt(uv)); }
fn fogAt(place: vec2f) -> f32 {
	return textureSampleLevel(fogOfWar, linear, place / vec2f(textureDimensions(fogOfWar)), 0.0).r;
}
`

/** A game's pass's body as the chain draws it (its bindings are declared before it, from `GAME_PASS_SLOTS`): the block, its WGSL, the fragment */
export const gamePassBody = (wgsl: string): string => /* wgsl */ `
${GAME_BLOCK}
${GAME_WORLD}
${wgsl}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return shade(in.uv, textureSampleLevel(source, linear, in.uv, 0.0));
}
`

/**
 * Adds a game's pass to `settings.passes` at a place: off until `check` says its WGSL (made whole, `source`) is right.
 * What a frame draws of it is the chain's (`passesAt`)
 */
export function addPostPass(
	settings: PictureSettings,
	place: PostPlace,
	wgsl: string,
	options: PostPassOptions,
	source: (body: string) => string,
	check: CheckWgsl
): PostPass {
	if (!/\bfn\s+shade\s*\(/.test(wgsl)) throw new Error(`A pass over the picture writes \`fn shade(uv: vec2f, colour: vec4f) -> vec4f\`: "${options.name ?? 'pass'}" has none`)
	const list = (settings.passes ??= [])
	const id = ++serial
	const pass: PostPassState = {
		id,
		added: id,
		name: options.name ?? `pass ${id}`,
		place,
		order: options.order ?? 0,
		wgsl,
		ready: false,
		error: undefined,
		enabled: options.enabled ?? true,
		drawn: false,
		removed: false,
		values: new Float32Array(POST_PASS_VALUES),
		remove() {
			if (pass.removed) return
			pass.removed = true
			pass.drawn = false
			const at = list.indexOf(pass)
			if (at >= 0) list.splice(at, 1)
		}
	}
	list.push(pass)
	check(source(gamePassBody(wgsl))).then(
		(error) => {
			pass.error = error
			pass.ready = !error
		},
		(error: unknown) => {
			pass.error = error instanceof Error ? error.message : String(error)
		}
	)
	return pass
}

/** The passes a place draws this frame, in their order: there, on, ready and not taken away; at most `POST_PASSES_AT` */
export function passesAt(settings: PictureSettings, place: PostPlace): PostPassState[] {
	const out: PostPassState[] = []
	for (const pass of (settings.passes ?? []) as PostPassState[]) if (pass.place === place && pass.enabled && pass.ready && !pass.removed) out.push(pass)
	if (out.length > 1) out.sort((a, b) => a.order - b.order || a.added - b.added)
	return out.length > POST_PASSES_AT ? out.slice(0, POST_PASSES_AT) : out
}
