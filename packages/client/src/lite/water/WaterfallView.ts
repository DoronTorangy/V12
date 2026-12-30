/**
 * The waterfalls of a map as they are drawn (WT2): the client's `WaterfallView` (`client/WaterfallView.ts`) on the
 * renderer. Those found where the water spills over a cliff, down a ramp or a step of the ground (`WaterLook.falls`),
 * and those placed by hand (`MapEnvironment.waterfalls`): each a sheet of water down its drop with streaks running
 * down it, and a ring of foam where it lands; mist rises there where the quality's effects are above low and the
 * world has effects; the sounds of the falls are handed to whoever plays the map's sounds (`onSounds`). Found again a
 * moment after the ground or the water changed. Two geometries and two materials for all of them.
 *
 * The falls are found and shaped by the client's own code (`client/waterfalls.ts`, `fallShapes.ts`); a test holds
 * the arrays to the client's meshes for the same ground. They are drawn by one kind of material, which is Babylon's
 * standard material as the client set it: lit by the sun, the sky and the lamps with no shadow taken, a colour of its
 * own added before the clamp, highlights of power 32, its picture's alpha times its vertices', both faces, then the
 * scene's fog and the world's terms. Blended after the water: the foam (order 1), then the sheets (2).
 */
import type { CellRect, Terrain } from '@v12-engine/engine'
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
import { PRESET_FX } from '#client/client/fx/presets'
import type { FxDef, FxHandle, FxPlay } from '#client/client/fx/types'
import { type MapEmitter, type MapWaterfall, WATER_FALLS, type WaterFalls } from '#client/client/maps/looks'
import { type FallGround, findWaterfalls, placedWaterfall, type Waterfall } from '#client/client/waterfalls'
import type { Rgb } from '../maths'
import {
	fallMeshes,
	type FallParts,
	FOAM_CELLS,
	FOAM_SIZE,
	foamPixels,
	footOf,
	STREAK_DOWN,
	STREAK_HEIGHT,
	STREAK_WIDTH,
	streakPixels
} from './fallShapes'

/** How long after the ground or the water last changed the falls are found again, in seconds: once a stroke rests */
const SETTLE = 0.15
/** Where the falls stand among what blends: the foam over the water it lies on (0), the sheet over both */
export const FOAM_ORDER = 1
export const SHEET_ORDER = 2

/** What a fall's draws read: its colour, the colour it gives off, how far its picture ran, the lights' highlights */
const FALL_FLOATS = 20
const FALL_AT = { colour: 0, glow: 4, run: 8, sunLight: 12, skyLight: 16 } as const
const FALL_BINDINGS: readonly Binding[] = [uniformBinding('fall', 0), textureBinding('fallPicture', 1)]

/** The falls' WGSL: the standard material's sums, in its order */
const fallSource = /* wgsl */ `
${FRAME}
struct Fall {
	colour: vec4f,
	// what it gives off of its own: added to its light before the clamp
	glow: vec4f,
	// how far its picture has run down it
	run: vec4f,
	// the sun's and the sky's light as highlights take them
	sunLight: vec4f,
	skyLight: vec4f,
}
@group(1) @binding(0) var<uniform> fall: Fall;
@group(1) @binding(1) var fallPicture: texture_2d<f32>;
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) alpha: vec2f,
	@location(4) world0: vec4f,
	@location(5) world1: vec4f,
	@location(6) world2: vec4f,
	@location(7) world3: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) alpha: f32,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.uv = in.uv + vec2f(0.0, fall.run.x);
	out.alpha = in.alpha.x;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let texel = textureSample(fallPicture, repeatSampler, in.uv);
	// (0.999: what made Babylon blend it)
	var alpha = 0.999 * texel.a * in.alpha;
	let normalW = normalize(in.normal);
	let viewDirectionW = normalize(frame.eye.xyz - in.world);
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normalW, frame.skyWay.xyz) * 0.5 + 0.5);
	let sun = max(dot(normalW, -frame.sunWay.xyz), 0.0);
	var specularBase = pow(max(dot(normalW, normalize(viewDirectionW + frame.skyWay.xyz)), 0.0), 32.0) * fall.skyLight.rgb;
	specularBase += pow(max(dot(normalW, normalize(viewDirectionW - frame.sunWay.xyz)), 0.0), 32.0) * fall.sunLight.rgb;
	let lampLight = lampsLit(in.world, normalW, viewDirectionW, 32.0);
	specularBase += lampLight.shine;
	// the light times its colour and what it gives off, clamped; the lamps' after the clamp
	let finalDiffuse = (clamp((hemi + frame.sunColour.rgb * sun) * fall.colour.rgb + fall.glow.rgb, vec3f(0.0), vec3f(1.0)) + lampLight.diffuse * fall.colour.rgb) * texel.rgb;
	let finalSpecular = specularBase * vec3f(0.3, 0.32, 0.35);
	// (a highlight shows on what is seen through)
	alpha = clamp(alpha + dot(finalSpecular, vec3f(0.3, 0.59, 0.11)), 0.0, 1.0);
	return vec4f(worldOver(max(finalDiffuse + finalSpecular, vec3f(0.0)), in.world), alpha);
}
`

/** The waterfalls' kind of material: a sheet's and a foam's. Streams: `normal`, `uv`, `alpha` (a vertex's, and nothing) */
export const WATERFALL: MaterialKind = {
	name: 'waterfall',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' },
		{ name: 'alpha', format: 'float32x2' }
	],
	copyFloats: () => 0,
	view: () => fallSource,
	cascade: () => undefined
}

/** What the falls need of what is around them */
export interface WaterfallHost {
	/** The sun's and the sky's light as highlights take them (`GroundView.waterLight`) */
	light?: () => { sun: Readonly<Rgb>; sky: Readonly<Rgb> }
	/** The world's effects, once there are: what the mist plays on */
	fx?: () => { play(effect: string | FxDef, options?: FxPlay): FxHandle } | undefined
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** One of the two things drawn: the sheets or the foam of every fall */
interface Drawn {
	uniforms: Uniforms
	texture?: DataTexture
	material?: Material
	geometry?: Geometry
	batch?: Batch
	order: number
}

export class WaterfallView {
	private look: Readonly<WaterFalls> = WATER_FALLS
	private placed: readonly MapWaterfall[] = []
	private falls: Waterfall[] = []
	private readonly sheet: Drawn
	private readonly foam: Drawn
	/** Seconds until the falls are found again; none while they stand as they are */
	private stale: number | undefined = 0
	/** The mist at the foot of each, by where it stands */
	private readonly mists = new Map<string, FxHandle>()
	/** Whether the quality has mist (its effects above low) */
	private mistAllowed = true
	/** The sounds of the falls as they were last handed over */
	private heard = ''
	/** Seconds until the mist is looked at again: the world's effects may come after the falls are found */
	private since = 0
	private disposed = false
	/** Given the sounds of the falls, as many as there are, each time they change: whoever plays the map's sounds */
	onSounds?: (emitters: MapEmitter[]) => void
	/** The pictures on the card: the falls are drawn once they are */
	readonly ready: Promise<void>

	constructor(
		private readonly renderer: Pick<Renderer, 'uniforms' | 'geometry' | 'kindMaterial' | 'batch' | 'texture'>,
		private readonly terrain: Terrain,
		readonly host: WaterfallHost = {}
	) {
		this.sheet = { uniforms: renderer.uniforms(new Float32Array(FALL_FLOATS)), order: SHEET_ORDER }
		this.foam = { uniforms: renderer.uniforms(new Float32Array(FALL_FLOATS)), order: FOAM_ORDER }
		this.colour()
		this.ready = this.make()
	}

	/** The two pictures, with their smaller sizes, and the materials that read them */
	private async make(): Promise<void> {
		const { renderer } = this
		const picture = async (label: string, width: number, height: number, pixels: Uint8Array) => {
			const texture = await renderer.texture({ label, width, height, format: 'rgba8unorm', mips: true })
			texture.write(pixels)
			texture.mips()
			return texture
		}
		const [streaks, foam] = await Promise.all([
			picture('waterfall streaks', STREAK_WIDTH, STREAK_HEIGHT, streakPixels()),
			picture('waterfall foam', FOAM_SIZE, FOAM_SIZE, foamPixels())
		])
		if (this.disposed) {
			streaks.dispose()
			foam.dispose()
			return
		}
		for (const [drawn, texture] of [
			[this.sheet, streaks],
			[this.foam, foam]
		] as const) {
			drawn.texture = texture
			drawn.material = renderer.kindMaterial(WATERFALL, {
				bindings: FALL_BINDINGS,
				resources: { fall: drawn.uniforms.resource, fallPicture: texture.resource },
				backFaceCulling: false,
				blend: true,
				order: drawn.order
			})
		}
		// (the falls found before the pictures were there)
		if (this.stale === undefined) this.draw()
	}

	/** The falls as they are drawn now: found and placed, the found first */
	get list(): readonly Waterfall[] {
		return this.falls
	}

	/** How the map's falls look (`WaterLook.falls`, over `WATER_FALLS`): found again where what finds them changed */
	setLook(look: WaterFalls | undefined): void {
		const next = { ...WATER_FALLS, ...look }
		const was = this.look
		this.look = next
		this.colour()
		if (was.on !== next.on || was.auto !== next.auto || was.width !== next.width || was.least !== next.least) this.stale = 0
		else if (was.mist !== next.mist || was.sound !== next.sound || was.volume !== next.volume) this.dress()
	}

	/** The falls placed by hand (`MapEnvironment.waterfalls`) */
	setPlaced(placed: readonly MapWaterfall[] | undefined): void {
		const next = placed ?? []
		if (next === this.placed || (next.length === 0 && this.placed.length === 0)) return
		this.placed = next
		this.stale = 0
	}

	/** Whether the quality has mist at their feet (its effects above low): the client says, as that changes */
	setDetail(allowed: boolean): void {
		if (allowed === this.mistAllowed) return
		this.mistAllowed = allowed
		this.dress()
	}

	/**
	 * The ground or the water changed, all of it or round an area (in cells): found again a moment later, once a stroke
	 * rests, where the change is near water or a fall
	 */
	groundChanged(area?: CellRect): void {
		if (area && !this.near(area)) return
		this.stale ??= SETTLE
		this.stale = Math.min(this.stale, SETTLE)
	}

	/** Every frame: the streaks run down and the foam spreads; the falls found again where they are stale */
	frame(dt: number): void {
		if (this.disposed) return
		this.since += dt
		if (this.since >= 1) {
			this.since = 0
			if (this.falls.length && this.mists.size === 0) this.dress()
		}
		if (this.stale !== undefined) {
			this.stale -= dt
			if (this.stale <= 0) {
				this.stale = undefined
				this.build()
			}
		}
		if (!this.falls.length) return
		const speed = this.look.speed ?? WATER_FALLS.speed
		const light = this.host.light?.()
		for (const drawn of [this.sheet, this.foam]) {
			const { data } = drawn.uniforms
			data[FALL_AT.run] = (data[FALL_AT.run] + (drawn === this.sheet ? (speed * dt) / STREAK_DOWN : (speed * 0.2 * dt) / FOAM_CELLS)) % 1
			if (light) {
				data.set(light.sun, FALL_AT.sunLight)
				data.set(light.sky, FALL_AT.skyLight)
			}
			drawn.uniforms.write()
		}
	}

	/** The sounds of the falls, where the look names one: at each one's foot, heard as far as it is wide and high */
	get emitters(): MapEmitter[] {
		const { sound, volume = WATER_FALLS.volume } = this.look
		if (!sound || !this.falls.length) return []
		return this.falls.map((fall, i) => {
			const foot = footOf(fall)
			const drop = Math.max(fall.top - fall.bottom, 0)
			return {
				id: -1 - i,
				sound,
				x: foot.x,
				z: foot.z,
				reach: 6 + fall.width + drop,
				volume: Math.min(volume * Math.min(0.35 + drop / 4, 1), 1)
			}
		})
	}

	/** Finds the falls again and makes their meshes, their mist and their sounds */
	build(): void {
		const look = this.look
		const ground: FallGround = this.terrain
		const falls: Waterfall[] = []
		if (look.on !== false) {
			if (look.auto !== false) falls.push(...findWaterfalls(ground, look))
			for (const placed of this.placed) if (placed.on !== false) falls.push(placedWaterfall(ground, placed))
		}
		this.falls = falls
		this.draw()
		this.dress()
	}

	/** The falls' meshes made again and drawn, once their pictures are there */
	private draw(): void {
		const { sheet, foam } = fallMeshes(this.terrain, this.falls)
		this.put(this.sheet, sheet)
		this.put(this.foam, foam)
	}

	private put(drawn: Drawn, parts: FallParts): void {
		drawn.batch?.dispose()
		drawn.geometry?.dispose()
		drawn.batch = drawn.geometry = undefined
		if (!parts.indices.length || !drawn.material) return
		drawn.geometry = this.renderer.geometry({
			positions: new Float32Array(parts.positions),
			indices: new Uint32Array(parts.indices),
			normals: new Float32Array(parts.normals),
			uvs: new Float32Array(parts.uvs),
			streams: { alpha: new Float32Array(parts.alphas.flatMap((alpha) => [alpha, 0])) }
		})
		drawn.batch = this.renderer.batch(drawn.geometry, drawn.material, new Float32Array(IDENTITY), 1, { castsShadows: false })
	}

	/** Stops the mists and frees the sheets, the foam, their materials and textures */
	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		for (const mist of this.mists.values()) mist.stop({ mode: 'at-once', clear: true })
		this.mists.clear()
		for (const drawn of [this.sheet, this.foam]) {
			drawn.batch?.dispose()
			drawn.geometry?.dispose()
			drawn.texture?.dispose()
			drawn.uniforms.dispose()
		}
	}

	/** Whether a change to an area can have made or unmade a fall: water round it, or a fall's foot or lip */
	private near(area: CellRect): boolean {
		const { width, depth, water } = this.terrain
		const x0 = Math.max(Math.floor(area.x) - 2, 0)
		const z0 = Math.max(Math.floor(area.z) - 2, 0)
		const x1 = Math.min(Math.ceil(area.x + area.width) + 2, width)
		const z1 = Math.min(Math.ceil(area.z + area.depth) + 2, depth)
		for (let cz = z0; cz < z1; cz++) for (let cx = x0; cx < x1; cx++) if (water[cz * width + cx]) return true
		const reach = 2 + WATER_FALLS.width * 8
		return this.falls.some(
			(fall) => fall.x > area.x - reach && fall.x < area.x + area.width + reach && fall.z > area.z - reach && fall.z < area.z + area.depth + reach
		)
	}

	/** The colours of the falling water and its foam, as the look says */
	private colour(): void {
		const color = this.look.color ?? WATER_FALLS.color
		const foam = this.look.foam ?? WATER_FALLS.foam
		const set = (drawn: Drawn, colour: Readonly<Rgb>, glow: number) => {
			const { data } = drawn.uniforms
			data.set([colour[0], colour[1], colour[2], 1], FALL_AT.colour)
			data.set([colour[0] * glow, colour[1] * glow, colour[2] * glow, 0], FALL_AT.glow)
			drawn.uniforms.write()
		}
		set(this.sheet, color, 0.6)
		set(this.foam, foam, 0.5)
	}

	/** The mist at their feet and their sounds, as the falls, the look and the quality are now */
	private dress(): void {
		const fx = this.host.fx?.()
		const amount = this.look.mist ?? WATER_FALLS.mist
		const wanted = new Map<string, Waterfall>()
		if (fx && this.mistAllowed && amount > 0)
			for (const fall of this.falls) if (fall.top - fall.bottom > 0.3) wanted.set(`${fall.x},${fall.z},${fall.facing},${fall.width},${amount}`, fall)
		for (const [key, mist] of this.mists) {
			if (wanted.has(key)) continue
			mist.stop()
			this.mists.delete(key)
		}
		for (const [key, fall] of wanted) {
			if (this.mists.has(key)) continue
			const foot = footOf(fall)
			const drop = fall.top - fall.bottom
			this.mists.set(
				key,
				fx!.play(PRESET_FX.mist, {
					at: { x: foot.x, y: fall.bottom + 0.25, z: foot.z },
					params: {
						radius: Math.max(fall.width / 2 + 0.8, 1),
						rate: Math.max(Math.round(amount * (2 + drop * 1.5)), 1),
						opacity: Math.min(0.15 + amount * 0.45, 0.7),
						color: hex(this.look.foam ?? WATER_FALLS.foam)
					}
				})
			)
		}
		const emitters = this.emitters
		const heard = JSON.stringify(emitters)
		if (heard === this.heard) return
		this.heard = heard
		this.onSounds?.(emitters)
	}
}

/** A colour as `#rrggbb` */
const hex = (rgb: Readonly<Rgb>) =>
	`#${rgb
		.map((v) =>
			Math.round(Math.min(Math.max(v, 0), 1) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`
