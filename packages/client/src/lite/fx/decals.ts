/**
 * Marks laid on the ground by effects: a scorch, a crack, a stain (the client's `FxDecals`, `client/fx/decals.ts`).
 * Every mark of every picture is one draw: a quad a mark in a stream, lying on the ground's slope where it is, its
 * picture a layer of the effects' sheets, lit as the client's standard material lit it (the sun with its shadows,
 * the sky, the lamps, then the world's terms), laid over the ground by its picture's alpha times its own.
 *
 * As many and as long as the quality's `decals` says; the oldest go first. A mark is written to the card when it
 * is laid, as it fades and when it goes: a frame where none changed sends nothing.
 *
 * What differs from the client's: a mark is tilted to the slope and then turned about the slope's own up (the
 * client turned it about the world's up after tilting it, which tilts a turned mark the wrong way on a slope); it
 * is held off the ground by its 0.04 of a cell and a hair of depth, where the client had Babylon's slope-scaled
 * depth bias, which the renderer's pipelines do not set.
 */
import { FRAME, type Renderer, type Stream, textureBinding } from '@v12-engine/render'
import type { FxDecal, FxParams } from '#client/client/fx/types'
import { range, read, rgba } from '#client/client/fx/values'
import type { FxPlace } from './draw'
import type { FxSheets } from './sheets'

/**
 * The most marks on the ground at once, at full `decals`: the oldest go first (the client's)
 *
 * @beta
 */
export const MOST_DECALS = 300

/** Where the marks stand among what blends: after the water and the waterfalls, before the particles */
export const DECAL_ORDER = 11

const FLOATS = 16

const decalSource = (size: number) => /* wgsl */ `
${FRAME}
@group(1) @binding(0) var sheets: texture_2d_array<f32>;
struct Mark {
	// its middle, and how wide
	@location(0) at: vec4f,
	// the two ways it lies along the ground, and its picture's layer
	@location(1) across: vec4f,
	@location(2) along: vec4f,
	@location(3) colour: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) uv: vec2f,
	@location(2) depth: f32,
	@location(3) @interpolate(flat) colour: vec4f,
	@location(4) @interpolate(flat) normal: vec3f,
	@location(5) @interpolate(flat) layer: u32,
}
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, mark: Mark) -> Out {
	let offset = CORNER[index];
	let corner = (offset - 0.5) * mark.at.w;
	let world = mark.at.xyz + mark.across.xyz * corner.x + mark.along.xyz * corner.y;
	var out: Out;
	out.clip = frame.viewProjection * vec4f(world, 1.0);
	out.depth = out.clip.w;
	// (a hair nearer than where it lies: the ground under it is at nearly its depth)
	out.clip.z -= 0.0001 * out.clip.w;
	out.world = world;
	out.uv = offset * ${((size - 1) / size).toFixed(6)} + ${(0.5 / size).toFixed(6)};
	out.colour = mark.colour;
	out.normal = normalize(cross(mark.across.xyz, mark.along.xyz));
	out.layer = u32(mark.across.w);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let texel = textureSample(sheets, repeatSampler, in.uv, i32(in.layer));
	let base = texel.rgb * in.colour.rgb;
	var sun = max(dot(in.normal, -frame.sunWay.xyz), 0.0);
	if (sun > 0.0) { sun *= sunlit(in.world, in.depth); }
	let sky = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(in.normal, frame.skyWay.xyz) * 0.5 + 0.5);
	let lit = base * (min(frame.sunColour.rgb * sun + sky, vec3f(1.0)) + lamps(in.world, in.normal));
	return vec4f(worldOver(lit, in.world), texel.a * in.colour.a);
}
`

interface Lying {
	/** Its record: where and how wide, the two ways it lies and its layer, its colour */
	record: Float32Array
	age: number
	time: number
	fade: number
	alpha: number
	/** The effect played that laid it (`FxHandle.marks`) */
	owner?: object
}

export class FxDecals {
	private readonly lying: Lying[] = []
	private readonly free: Lying[] = []
	private stream?: Stream
	private floats?: Float32Array
	private dirty = false

	constructor(
		private readonly renderer: Renderer,
		private readonly sheets: FxSheets,
		private readonly host: { groundAt(x: number, z: number): number; decals?(): number },
		private readonly place: FxPlace = {}
	) {
		// (its stream made now, its pipeline with it off the frame, not as the first mark is laid: a pipeline first made as a
		// frame draws it is made on the GPU process's own thread, the frame waiting)
		this.made()
	}

	get count(): number {
		return this.lying.length
	}

	/** Its marks lying still, of an effect played */
	of(owner: object): number {
		let count = 0
		for (const lying of this.lying) if (lying.owner === owner) count++
		return count
	}

	/** Lays a mark where an effect is, or as many as it says scattered around there */
	lay(def: FxDecal, params: FxParams, where: { x: number; z: number }, scale: number, random: () => number, owner?: object): void {
		const amount = this.host.decals?.() ?? 1
		if (amount <= 0) return
		const count = Math.max(0, Math.round(read(def.count, params) ?? 1))
		const spread = (read(def.spread, params) ?? 0) * scale
		const [least, most] = range(read(def.size, params), 2)
		for (let i = 0; i < count; i++) {
			// spread over the circle evenly, nearer the middle as often as farther
			const angle = random() * Math.PI * 2
			const reach = spread * Math.sqrt(random())
			const size = (least + (most - least) * random()) * scale
			this.layOne(def, params, where.x + Math.cos(angle) * reach, where.z + Math.sin(angle) * reach, size, random, amount, owner)
		}
	}

	private layOne(def: FxDecal, params: FxParams, x: number, z: number, size: number, random: () => number, amount: number, owner?: object): void {
		const { host } = this
		const layer = this.sheets.layers(read(def.texture, params) ?? 'stain', undefined, def.fallback).first
		const ground = host.groundAt(x, z)
		// along the ground's slope
		const step = Math.max(0.25, size / 3)
		const dx = (host.groundAt(x + step, z) - host.groundAt(x - step, z)) / (2 * step)
		const dz = (host.groundAt(x, z + step) - host.groundAt(x, z - step)) / (2 * step)
		const turn = def.turn ?? random() * Math.PI * 2
		// the slope's up, a way across it, and the two turned about the up
		const long = Math.hypot(dx, 1, dz)
		const nx = -dx / long
		const ny = 1 / long
		const nz = -dz / long
		const flat = Math.hypot(ny, nx)
		const ax = ny / flat
		const ay = -nx / flat
		// (the other way across: the up × the first)
		const bx = ny * 0 - nz * ay
		const by = nz * ax - nx * 0
		const bz = nx * ay - ny * ax
		const c = Math.cos(turn)
		const s = Math.sin(turn)
		const [r, g, b, a] = rgba(read(def.color, params) ?? [0.08, 0.06, 0.05, 0.85])
		const time = (read(def.time, params) ?? 20) * amount
		const lying = this.free.pop() ?? { record: new Float32Array(FLOATS), age: 0, time: 0, fade: 0, alpha: 0 }
		lying.record.set([
			x,
			ground + 0.04,
			z,
			size,
			ax * c + bx * s,
			ay * c + by * s,
			bz * s,
			layer,
			bx * c - ax * s,
			by * c - ay * s,
			bz * c,
			0,
			r,
			g,
			b,
			a
		])
		lying.age = 0
		lying.time = time
		lying.fade = def.fade ?? time / 4
		lying.alpha = a
		lying.owner = owner
		this.lying.push(lying)
		while (this.lying.length > Math.max(1, Math.round(MOST_DECALS * amount))) this.free.push(this.lying.shift()!)
		this.dirty = true
	}

	/** A frame: each mark older, fading at its end, gone after it; what changed sent */
	update(dt: number): void {
		const { lying } = this
		for (let i = lying.length - 1; i >= 0; i--) {
			const each = lying[i]
			each.age += dt
			const left = each.time - each.age
			if (left <= 0) {
				this.free.push(each)
				lying.splice(i, 1)
				this.dirty = true
			} else if (left < each.fade) {
				each.record[15] = (each.alpha * left) / each.fade
				this.dirty = true
			}
		}
		if (!this.dirty) return
		this.dirty = false
		const stream = this.made()
		const count = Math.min(lying.length, MOST_DECALS)
		for (let i = 0; i < count; i++) this.floats!.set(lying[i].record, i * FLOATS)
		stream.send(count)
	}

	/** The stream the marks are drawn by, made the first time */
	private made(): Stream {
		if (!this.stream) {
			this.stream = this.renderer.stream({
				name: 'fx decals',
				source: decalSource(this.sheets.size),
				bindings: [textureBinding('sheets', 0, { array: true })],
				resources: { sheets: this.sheets.texture.resource },
				attributes: [0, 1, 2, 3].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
				stride: FLOATS * 4,
				vertices: 6,
				capacity: MOST_DECALS,
				blend: 'alpha',
				order: DECAL_ORDER,
				views: this.place.views
			})
			this.floats = new Float32Array(this.stream.data)
		}
		return this.stream
	}

	/** Takes the marks off the ground now: an effect's (played), or all of them */
	clear(owner?: object): void {
		const { lying } = this
		for (let i = lying.length - 1; i >= 0; i--) {
			if (owner && lying[i].owner !== owner) continue
			this.free.push(lying[i])
			lying.splice(i, 1)
			this.dirty = true
		}
	}

	dispose(): void {
		this.lying.length = 0
		this.stream?.dispose()
		this.stream = undefined
	}
}
