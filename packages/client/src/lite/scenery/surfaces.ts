/**
 * What the scenery and the halls are made of, seen from close: small pictures that repeat (sawn wood, laid stones, thatch), one set for
 * all the models of a game, laid over each model's own picture. A model painted whole on one picture of its own is soft
 * from near however large that picture is: a house of 200 square metres on 1024 texels has 26 of them a metre. Its own
 * picture keeps what is large (its light, its soot, its moss, the colour of each stone); its grain, its joints and its
 * nails are these, at 200 and more a metre, for the memory of a few pictures in all.
 *
 * - A game names them in its view (`GameView.world.surfaces`). None named, and nothing here is made, bound or drawn:
 *   every model is drawn by the shader it always was.
 * - A model says what of it is of which (`_SURFACE`, an attribute of its file's vertices: where on the repeating picture,
 *   across and down in its widths, and which one, a number into the names in the file's `asset.extras.surfaces`): a file
 *   that says nothing, a name the game has not, and what sways are drawn as before.
 * - A picture is two squares side by side: its colours on the left, how high it stands on the right (white high). Its
 *   colours are taken as how much lighter, darker or warmer than their own mean they are, so it changes no model's
 *   colour, only what is seen in it, and is gone by itself where it is smaller than a pixel (its mips end in the mean).
 * - One sample a pixel of one array of layers: a texel holds how light (r), how far the surface leans across and down
 *   (g, b) and how warm (a).
 */
import { loadTurn } from '#client/client/turns'
import { type Binding, type DataTexture, type Renderer, samplerBinding, textureBinding } from '@v12-engine/render'
import { errorFields, type Logger } from '@v12-engine/engine'

/**
 * One of the repeating pictures scenery is laid over with (`SurfacesLook`)
 *
 * @beta
 */
export interface SurfaceDef {
	/** Its file in `public/textures`: two squares side by side, its colours on the left, its height on the right (white high) */
	picture: string
	/** How deep it is, from its lowest to its highest, as a share of how wide the picture is laid: 0.01 when left out, 0 flat */
	depth?: number
	/** How much of its colours is laid over a model: all of it (1) when left out */
	strength?: number
}

/**
 * The repeating pictures a game's scenery is laid over with, by the names its models' files call them by: a file's path in
 * `public/textures`, or its picture with how deep and how strong it is
 *
 * @beta
 */
export type SurfacesLook = Readonly<Record<string, string | SurfaceDef>>

/** Floats a vertex of a piece laid over with surfaces carries: where on the picture (across, down) and its layer (under 0: none) */
export const SURFACE_FLOATS = 3
/** The side of a layer, in texels */
export const SURFACE_SIZE = 512
/** Where the layers and their sampler are bound, after what a scenery material binds already */
export const SURFACES_AT = 6
/** The layers and their sampler as a kind of material binds them, from `at` on */
export const surfacesBindings = (at: number): readonly Binding[] => [
	textureBinding('surfaces', at, { array: true }),
	samplerBinding('surfaceSampler', at + 1)
]

/** What a file says of its surfaces: their names, and how many of its numbers are one width of a picture */
export interface FileSurfaces {
	names: readonly string[]
	per: number
}

/** What a file's `asset.extras` say of its surfaces, where it is whole */
export function surfacesOf(extras: unknown): FileSurfaces | undefined {
	const said = (extras as { surfaces?: { names?: unknown; per?: unknown } } | undefined)?.surfaces
	if (!said || !Array.isArray(said.names) || !said.names.every((name) => typeof name === 'string')) return undefined
	const per = said.per ?? 1
	return typeof per === 'number' && per > 0 ? { names: said.names as string[], per } : undefined
}

const byte = (value: number): number => Math.max(0, Math.min(255, Math.round(value)))

/** The rows of a layer made in one step, where its loading takes turns with the frames */
const ROWS_AT_ONCE = 64

/**
 * A layer's texels of a picture's: `pixels` its two squares side by side (RGBA, `size` high and twice as wide). A step
 * of it every some rows (`steps`): done at once by `surfaceTexels`
 */
function* surfaceSteps(pixels: ArrayLike<number>, size: number, depth = 0.01, strength = 1): Generator<void, Uint8Array> {
	const out = new Uint8Array(size * size * 4)
	const wide = size * 8
	let [red, green, blue] = [0, 0, 0]
	for (let y = 0; y < size; y++)
		for (let at = y * wide, end = at + size * 4; at < end; at += 4) {
			red += pixels[at]
			green += pixels[at + 1]
			blue += pixels[at + 2]
		}
	const area = size * size
	red = Math.max(red / area, 1)
	green = Math.max(green / area, 1)
	blue = Math.max(blue / area, 1)
	yield
	// a step of one texel is 1 / size of its width; the heights are bytes
	const steep = (127 * depth * size) / 2 / 255
	const last = size - 1
	for (let y = 0; y < size; y++) {
		if (y && y % ROWS_AT_ONCE === 0) yield
		// (the second square's rows: this one, the one above and the one under, round its edges)
		const row = y * wide + size * 4
		const above = (y ? y - 1 : last) * wide + size * 4
		const under = (y < last ? y + 1 : 0) * wide + size * 4
		for (let x = 0; x < size; x++) {
			const from = y * wide + x * 4
			const r = pixels[from] / red
			const b = pixels[from + 2] / blue
			const light = r * 0.3 + (pixels[from + 1] / green) * 0.59 + b * 0.11
			const to = (y * size + x) * 4
			out[to] = byte(128 * (1 + (light - 1) * strength))
			out[to + 1] = byte(128 + (pixels[row + (x < last ? x + 1 : 0) * 4] - pixels[row + (x ? x - 1 : last) * 4]) * steep)
			out[to + 2] = byte(128 + (pixels[under + x * 4] - pixels[above + x * 4]) * steep)
			out[to + 3] = byte(128 + (127 * strength * (r - b)) / Math.max(2 * light, 0.1))
		}
	}
	return out
}

/** A layer's texels of a picture's, at once (`surfaceSteps`) */
export function surfaceTexels(pixels: ArrayLike<number>, size: number, depth?: number, strength?: number): Uint8Array {
	const steps = surfaceSteps(pixels, size, depth, strength)
	for (;;) {
		const step = steps.next()
		if (step.done) return step.value
	}
}

/** The layers made on this page, by what they are made of: another game's scenery (a menu's beside it) is laid over with the same */
const texelsMade = new Map<string, Promise<Uint8Array>>()

function texelsOf(url: string, depth?: number, strength?: number): Promise<Uint8Array> {
	const key = `${url} ${depth} ${strength}`
	let there = texelsMade.get(key)
	if (!there) {
		there = (async () => {
			const pixels = await pixelsOf(url)
			const steps = surfaceSteps(pixels, SURFACE_SIZE, depth, strength)
			for (;;) {
				await loadTurn()
				const step = steps.next()
				if (step.done) return step.value
			}
		})()
		there.catch(() => texelsMade.delete(key))
		texelsMade.set(key, there)
	}
	return there
}

/** The surfaces made on each renderer, by what they are made of (`Surfaces.shared`) */
const made = new WeakMap<Renderer, Map<string, Surfaces>>()

/** The pictures of a game's surfaces on the card, a layer each */
export class Surfaces {
	private readonly layers: ReadonlyMap<string, number>
	private made: DataTexture | undefined
	private disposed = false
	/** Once every picture is there, or could not be had: what is laid over with them is drawn from then on */
	readonly ready: Promise<void>

	constructor(renderer: Renderer, look: SurfacesLook, url: (path: string) => string, log?: Logger) {
		const defs = Object.entries(look).map(([name, said]) => ({ name, ...(typeof said === 'string' ? { picture: said } : said) }))
		this.layers = new Map(defs.map(({ name }, layer) => [name, layer]))
		this.ready = this.load(renderer, defs, url, log)
	}

	/** Those of a game, made once for all that draw with them on a renderer (the scenery and the units): each lets go of them with `dispose` */
	static shared(renderer: Renderer, look: SurfacesLook | undefined, url: (path: string) => string, log?: Logger): Surfaces | undefined {
		if (!look || !Object.keys(look).length) return undefined
		const key = JSON.stringify(look)
		let there = made.get(renderer)
		if (!there) made.set(renderer, (there = new Map()))
		let one = there.get(key)
		if (!one || one.disposed) there.set(key, (one = new Surfaces(renderer, look, url, log)))
		else one.users++
		return one
	}
	private users = 1

	/** The layer of a surface by its name: under 0 where the game has none of it */
	layerOf(name: string): number {
		return this.layers.get(name) ?? -1
	}

	/** What a material binds: there once `ready` */
	get resource(): unknown {
		return this.made?.resource
	}

	private async load(
		renderer: Renderer,
		defs: readonly ({ name: string } & SurfaceDef)[],
		url: (path: string) => string,
		log?: Logger
	): Promise<void> {
		const made = await renderer.texture({
			width: SURFACE_SIZE,
			height: SURFACE_SIZE,
			layers: Math.max(defs.length, 1),
			format: 'rgba8unorm',
			mips: true,
			label: 'surfaces of the scenery'
		})
		if (this.disposed) return made.dispose()
		this.made = made
		await Promise.all(
			defs.map(async ({ name, picture, depth, strength }, layer) => {
				let texels: Uint8Array
				try {
					texels = await texelsOf(url(picture), depth, strength)
				} catch (error) {
					// (nothing is laid over with it: every texel its mean)
					log?.warn('models', `the surface "${name}" (${picture}) could not be read: what is made of it is drawn without`, errorFields(error))
					texels = new Uint8Array(SURFACE_SIZE * SURFACE_SIZE * 4).fill(128)
				}
				// (made for another game already, all of them come at once)
				await loadTurn()
				if (this.disposed) return
				made.write(texels, { layer })
				made.mips(layer)
			})
		)
	}

	dispose(): void {
		if (this.disposed || --this.users > 0) return
		this.disposed = true
		this.made?.dispose()
		this.made = undefined
	}
}

/** A picture's pixels, its two squares each a layer's size */
async function pixelsOf(url: string): Promise<Uint8ClampedArray> {
	const response = await fetch(url)
	if (!response.ok) throw new Error(`${url}: ${response.status}`)
	const image = await createImageBitmap(await response.blob(), {
		resizeWidth: SURFACE_SIZE * 2,
		resizeHeight: SURFACE_SIZE,
		resizeQuality: 'high',
		premultiplyAlpha: 'none',
		colorSpaceConversion: 'none'
	})
	const context = new OffscreenCanvas(SURFACE_SIZE * 2, SURFACE_SIZE).getContext('2d', { willReadFrequently: true })!
	context.drawImage(image, 0, 0)
	image.close?.()
	return context.getImageData(0, 0, SURFACE_SIZE * 2, SURFACE_SIZE).data
}

/**
 * The layers bound, and `surfaceAt`: how a place of a surface is coloured (rgb, times the model's own picture), and the
 * way it faces, `out` leaned as the surface stands there. Which way across and down run in the world is told from the
 * pixels beside it, so a file carries no tangents
 */
export const surfacesWgsl = (at: number): string => /* wgsl */ `
@group(1) @binding(${at}) var surfaces: texture_2d_array<f32>;
@group(1) @binding(${at + 1}) var surfaceSampler: sampler;
struct Surface { colour: vec3f, out: vec3f }
fn surfaceAt(place: vec3f, world: vec3f, out: vec3f) -> Surface {
	let texel = textureSample(surfaces, surfaceSampler, place.xy, i32(max(place.z, 0.0) + 0.5));
	let right = dpdx(world);
	let down = dpdy(world);
	let uvRight = dpdx(place.xy);
	let uvDown = dpdy(place.xy);
	var made: Surface;
	made.colour = vec3f(1.0);
	made.out = out;
	if (place.z < -0.5) { return made; }
	let on = (texel * 255.0 - 128.0) / vec4f(128.0, 127.0, 127.0, 127.0);
	made.colour = (1.0 + on.r) * vec3f(1.0 + on.a, 1.0, 1.0 - on.a);
	let turn = sign(uvRight.x * uvDown.y - uvDown.x * uvRight.y);
	let across = (right * uvDown.y - down * uvRight.y) * turn;
	let along = (down * uvRight.x - right * uvDown.x) * turn;
	made.out = normalize(out - across * (on.g / max(length(across), 1e-6)) - along * (on.b / max(length(along), 1e-6)));
	return made;
}
`
