/**
 * The sky behind everything: the client's `SkyDome` (`client/SkyDome.ts`) on the renderer, and the colour behind a
 * map with no sky of its own.
 *
 * A map whose look has `clouds` gets the dome: deeper than its colour overhead and paler at the horizon, a picture of
 * clouds made in code over its upper half (`skyClouds`), turning. Its colours are worked out where it is drawn: the
 * hour's colour (`EnvironmentPart.backdrop`) costs nothing, and only another cover makes a picture again (kept for the
 * three covers seen last). A map without clouds gets its one colour (`MapEnvironment.sky`, or the dark behind
 * everything), so the renderer's clear colour, given once when the renderer is made, is never seen.
 *
 * It is a kind of material on a box around the eye, every corner at the far end of the view's depth: a pixel's way
 * from the eye is the same whatever the shape (the client's sphere of 24 segments gave it by the same sum), nothing
 * is scaled to the camera's far plane, and nothing of it is nearer than anything. It is drawn with what is drawn last
 * of what hides (`order: 'last'`, where the ground is), so it is shaded only where nothing covers it; the client drew
 * its dome first and shaded all of it.
 *
 * Its colour is written as it is, in the picture's space: the client's plugin wrote it after its material's turn to
 * linear, so a look that processes the picture brightens the sky as it does there. No light, no haze, no mist, no
 * fog of war.
 */
import { lerp, type MapEnvironment } from '@v12-engine/engine'
import {
	type Batch,
	type Binding,
	type DataTexture,
	FRAME,
	type Geometry,
	type Material,
	type MaterialKind,
	type Renderer,
	textureBinding,
	type Uniforms,
	uniformBinding
} from '@v12-engine/render'
import type { MapClouds } from '#client/client/maps/looks'
import { skyClouds } from '#client/client/skyClouds'
import type { Rgb } from '../maths'

/** The sky when the map has clouds and says nothing of its colour (the client's) */
export const CLEAR_SKY: Readonly<Rgb> = [0.46, 0.64, 0.86]

/** The colours of a sky over its height: deeper than its colour overhead, paler at the horizon (the client's `skyColours`) */
export function skyColours(sky: Readonly<Rgb>): { top: Rgb; horizon: Rgb } {
	return {
		top: [sky[0] * 0.7, sky[1] * 0.78, Math.min(sky[2] * 0.95, 1)],
		horizon: [lerp(sky[0], 1, 0.45), lerp(sky[1], 1, 0.4), lerp(sky[2], 1, 0.3)]
	}
}

/** The picture of the dome's clouds, around and from top to bottom */
const CLOUDS_WIDTH = 1024
const CLOUDS_HEIGHT = 512
/** How many pictures of clouds are kept, for covers seen last */
const KEPT_PICTURES = 3
/** Half a side of the box around the eye, in cells: past any view without perspective an editor asks for */
const REACH = 1000

/** What the sky's draws read: its colour overhead and how far its clouds turned, its colour at the horizon, its
 * clouds' colour, and the one colour of a sky without clouds (or whose clouds' picture is not there yet) */
const SKY_FLOATS = 16
const SKY_BINDINGS: readonly Binding[] = [uniformBinding('sky', 0), textureBinding('skyClouds', 1)]
const PLAIN_BINDINGS: readonly Binding[] = [uniformBinding('sky', 0)]

/** The dome's WGSL: the client's `SkyDomePlugin`, its sums as they are. `clouds`: with its picture; without, one colour */
export const skySource = (clouds: boolean): string => /* wgsl */ `
${FRAME}
struct Sky {
	// the colour overhead, and how far the clouds have turned, 0 to 1
	top: vec4f,
	horizon: vec4f,
	cloud: vec4f,
	// the one colour of a sky without clouds
	plain: vec4f,
}
@group(1) @binding(0) var<uniform> sky: Sky;
${clouds ? '@group(1) @binding(1) var skyClouds: texture_2d<f32>;' : ''}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) way: vec3f,
}
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	var out: Out;
	let clip = frame.viewProjection * vec4f(frame.eye.xyz + position, 1.0);
	// at the far end of the view's depth: behind everything, whatever the camera's far plane
	out.clip = vec4f(clip.xy, clip.w, clip.w);
	out.way = position;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
${
	clouds
		? `	let skyDir = normalize(in.way);
	let skyV = 0.5 - asin(clamp(skyDir.y, -1.0, 1.0)) / 3.14159265;
	let skyU = fract(atan2(skyDir.z, skyDir.x) / 6.28318531 + sky.top.w);
	let skyUp = 1.0 - min(skyV / 0.5, 1.0);
	let skyBase = select(mix(sky.horizon.rgb, sky.top.rgb, pow(skyUp, 0.7)), sky.horizon.rgb, skyV >= 0.5);
	// (the picture goes around and does not go over its top or its bottom: a row's middle is the last read)
	let skySample = textureSampleLevel(skyClouds, repeatSampler, vec2f(skyU, clamp(skyV, ${(0.5 / CLOUDS_HEIGHT).toFixed(8)}, ${(1 - 0.5 / CLOUDS_HEIGHT).toFixed(8)})), 0.0);
	return vec4f(mix(skyBase, sky.cloud.rgb * skySample.r, skySample.a), 1.0);`
		: `	return vec4f(sky.plain.rgb, 1.0);`
}
}
`

/** The sky's kind of material. Flags: `clouds` (the dome with its picture); none, one colour */
export const SKY: MaterialKind = {
	name: 'sky',
	streams: [],
	copyFloats: () => 0,
	view: (flags) => skySource(flags.includes('clouds')),
	cascade: () => undefined
}

/** A box around the eye, seen from inside */
function boxAround(reach: number): { positions: Float32Array; indices: Uint32Array } {
	const positions = new Float32Array(24)
	for (let i = 0; i < 8; i++) positions.set([i & 1 ? reach : -reach, i & 2 ? reach : -reach, i & 4 ? reach : -reach], i * 3)
	// each side's two triangles: both faces are drawn, so their winding is nobody's
	const sides = [
		[0, 1, 3, 2],
		[4, 5, 7, 6],
		[0, 1, 5, 4],
		[2, 3, 7, 6],
		[0, 2, 6, 4],
		[1, 3, 7, 5]
	]
	const indices = new Uint32Array(36)
	sides.forEach(([a, b, c, d], at) => indices.set([a, b, c, a, c, d], at * 6))
	return { positions, indices }
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** How much of the sky the clouds cover, to a hundredth: a picture is made for each */
const coverOf = (clouds: MapClouds): number => Math.round(Math.min(Math.max(clouds.cover ?? 0.5, 0), 1) * 100) / 100

export interface SkyOptions {
	/**
	 * What makes the picture of the clouds for a cover: the app's ground works (`GroundWorks.clouds`), in their worker
	 * where there is one and kept for the app; here when left out
	 */
	clouds?: (cover: number, width: number, height: number) => Uint8Array | Promise<Uint8Array>
}

/**
 * The sky of a world, drawn: one of the environment's parts (`EnvironmentPart`). Told the map's look and the colour
 * behind everything as they change, and each frame for its clouds to turn
 */
export class SkyView {
	private readonly uniforms: Uniforms
	private readonly geometry: Geometry
	private readonly plain: Material
	private batch?: Batch
	/** What the batch is drawn with now */
	private drawn?: Material
	/** The pictures of clouds made, by cover, each with the material that reads it: the last used the last to go */
	private readonly pictures = new Map<number, { texture: DataTexture; material: Material }>()
	private speed = 0
	/** How far the clouds have turned */
	private turn = 0
	/** The cover whose picture is drawn, or comes: a picture that comes after another was asked for is kept, not drawn */
	private cover?: number
	private clouds?: MapClouds
	private colours?: { top: Rgb; horizon: Rgb; cloud: Rgb }
	private disposed = false

	constructor(
		private readonly renderer: Pick<Renderer, 'uniforms' | 'geometry' | 'kindMaterial' | 'batch' | 'texture'>,
		private readonly options: SkyOptions = {}
	) {
		this.uniforms = renderer.uniforms(new Float32Array(SKY_FLOATS))
		this.geometry = renderer.geometry(boxAround(REACH))
		// (around the eye wherever it is: never out of the view)
		this.geometry.bounds([0, 0, 0], 1e9)
		this.plain = renderer.kindMaterial(SKY, { bindings: PLAIN_BINDINGS, resources: { sky: this.uniforms.resource }, backFaceCulling: false, order: 'last' })
	}

	/** The map's look as it is now: its sky and its clouds */
	apply(environment: MapEnvironment, backdrop: Readonly<Rgb>): void {
		this.set(backdrop, environment.clouds)
	}

	/**
	 * A frame of an easing (the client's dome eased): the sky's and the clouds' colours part of the way every frame, the
	 * clouds themselves (another cover, made again) gone over once half way
	 */
	ease(environment: MapEnvironment, to: MapEnvironment, t: number, backdrop: Readonly<Rgb>): void {
		// (the picture of the clouds it eases to made from its first frame, off the page's thread where it can be: there
		// by the half way, where it is gone over to, as it would be had it been made then)
		if (t < 0.5 && to.clouds) this.ahead(to.clouds)
		if (t >= 0.5 && this.clouds !== to.clouds) this.set(backdrop, to.clouds)
		else this.set(backdrop, t >= 0.5 ? to.clouds : environment.clouds, { quick: true })
	}

	/** The colour behind everything changed (the hour's): the sky's colours with it, its clouds as they are */
	backdrop(colour: Readonly<Rgb>): void {
		this.set(colour, this.clouds, { quick: true })
	}

	/**
	 * Shows the sky a map's look has: a dome of `sky` with clouds, or `sky` alone for a map without. `quick` keeps the
	 * clouds as they are: their colour and the sky's still change at once
	 */
	set(sky: Readonly<Rgb>, clouds: MapClouds | undefined, options: { quick?: boolean } = {}): void {
		if (this.disposed) return
		this.clouds = clouds
		const { data } = this.uniforms
		data.set([sky[0], sky[1], sky[2], 0], 12)
		if (!clouds) {
			this.colours = undefined
			this.cover = undefined
			this.uniforms.write()
			this.show(this.plain)
			return
		}
		this.speed = clouds.speed ?? 1
		const { top, horizon } = skyColours(sky)
		const cloud: Rgb = [...(clouds.color ?? [1, 1, 1])]
		this.colours = { top, horizon, cloud }
		data.set([top[0], top[1], top[2], this.turn], 0)
		data.set([horizon[0], horizon[1], horizon[2], 0], 4)
		data.set([cloud[0], cloud[1], cloud[2], 0], 8)
		this.uniforms.write()
		const cover = coverOf(clouds)
		if (options.quick && this.cover !== undefined) return
		this.cover = cover
		const known = this.pictures.get(cover)
		if (known) {
			this.pictures.delete(cover)
			this.pictures.set(cover, known)
			this.show(known.material)
			return
		}
		// made elsewhere: the sky drawn until then is the one before, or its one colour
		if (!this.drawn) this.show(this.plain)
		void this.make(cover)
	}

	/** The covers whose pictures are being made */
	private readonly making = new Set<number>()

	/** The picture of the clouds of a cover made, not drawn: what `set` shows once it is asked for */
	private ahead(clouds: MapClouds): void {
		const cover = coverOf(clouds)
		if (!this.pictures.has(cover)) void this.make(cover)
	}

	private async make(cover: number): Promise<void> {
		if (this.making.has(cover)) return
		this.making.add(cover)
		try {
			await this.made(cover)
		} finally {
			this.making.delete(cover)
		}
	}

	private async made(cover: number): Promise<void> {
		const { renderer } = this
		const [pixels, texture] = await Promise.all([
			(this.options.clouds ?? skyClouds)(cover, CLOUDS_WIDTH, CLOUDS_HEIGHT),
			renderer.texture({ label: `sky clouds ${cover}`, width: CLOUDS_WIDTH, height: CLOUDS_HEIGHT, format: 'rgba8unorm' })
		])
		if (this.disposed || this.pictures.has(cover)) {
			texture.dispose()
			return
		}
		texture.write(pixels)
		const material = renderer.kindMaterial(SKY, {
			flags: 'clouds',
			bindings: SKY_BINDINGS,
			resources: { sky: this.uniforms.resource, skyClouds: texture.resource },
			backFaceCulling: false,
			order: 'last'
		})
		this.pictures.set(cover, { texture, material })
		if (this.cover === cover) this.show(material)
		// the oldest go, but the one drawn (its batch is made again with each material: none reads a picture let go of)
		for (const [oldest, gone] of this.pictures) {
			if (this.pictures.size <= KEPT_PICTURES) break
			if (gone.material === this.drawn) continue
			gone.texture.dispose()
			this.pictures.delete(oldest)
		}
	}

	private show(material: Material): void {
		if (this.drawn === material) return
		this.drawn = material
		this.batch?.dispose()
		this.batch = this.renderer.batch(this.geometry, material, new Float32Array(IDENTITY), 1, { castsShadows: false })
	}

	/** Every frame: the clouds drift, by `dt` seconds */
	frame(dt: number): void {
		if (!this.clouds || this.disposed) return
		this.turn = (this.turn + (dt * this.speed * 0.004) / (Math.PI * 2)) % 1
		this.uniforms.data[3] = this.turn
		this.uniforms.write()
	}

	/** The colours it is drawn with now: none for a sky without clouds. For the tests */
	get shown(): { top: Readonly<Rgb>; horizon: Readonly<Rgb>; cloud: Readonly<Rgb> } | undefined {
		return this.colours
	}

	/** Whether the dome's clouds are drawn now: their picture is there */
	get clouded(): boolean {
		return !!this.drawn && this.drawn !== this.plain
	}

	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		this.batch?.dispose()
		this.batch = undefined
		this.geometry.dispose()
		for (const { texture } of this.pictures.values()) texture.dispose()
		this.pictures.clear()
		this.uniforms.dispose()
	}
}
