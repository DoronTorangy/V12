/**
 * Bands: a painted surface an effect makes, bends and eats away (`FxBand`). One is made *round* where the effect is
 * (a shock ring on the ground, a wall of flame, a dome, the crescent of a slash) or *along* the way it faces (a path
 * on the ground, a wave's face, the tail of a thing that flies, a rope to the effect's other end).
 *
 * Every band of every effect is one draw: a stream whose copy is a grid of `STEPS` by `ACROSS` squares, bent into its
 * shape in the vertex shader from the band's few numbers. The picture is a layer of the effects' sheets, run round or
 * along it as often as it says and moved over it; the colour goes from the near edge's to the far one's, lit by
 * nothing, under the fog of war, laid over or added by its flag. As it is eaten (`erode`), the faint parts of its
 * picture go first and what is left keeps its strength, so a slash dies in shreds rather than all at once.
 */
import { FRAME, type Renderer, type Stream, textureBinding } from '@v12-engine/render'
import type { Flipbook, FxBand, FxParams, FxStop } from '#client/client/fx/types'
import { at as curveAt, colorAt, type ColorKey, colorKeys, type Key, keys, read, rgba } from '#client/client/fx/values'
import type { FxPlace } from './draw'
import type { FxSheets } from './sheets'

/** Squares along a band, and across it */
const STEPS = 48
const ACROSS = 5
/** Floats a band's record takes: eleven of four */
const FLOATS = 44
/** The most bands drawn at once */
const MOST_BANDS = 512
/** Where the bands stand among what blends: over the marks on the ground, under the particles */
export const BAND_ORDER = 29
/** How soft the edge is where a band is being eaten away, when it does not say */
const SOFT = 0.12

/** The flags of a band's word, over the ten bits of its picture's layer */
const FLAG = { along: 1024, standing: 2048, facing: 4096, add: 8192, eaten: 16384, low: 32768 } as const

const bandSource = /* wgsl */ `
${FRAME}
@group(1) @binding(0) var sheets: texture_2d_array<f32>;
struct Band {
	// where it is (its beginning, for one along), and which way its effect is turned
	@location(0) at: vec4f,
	// how far out its two edges are, how much higher the far one is, how far it bulges between
	@location(1) reach: vec4f,
	// how much of the way round it goes (how wide, for one along), how much of its two ends fades, how it narrows
	@location(2) extent: vec4f,
	// how often its picture is on it, and how far that has moved
	@location(3) picture: vec4f,
	@location(4) near: vec4f,
	@location(5) far: vec4f,
	// the colour of the edge being eaten, and how much is
	@location(6) rim: vec4f,
	// how soft that edge is, the ground's slope, its word
	@location(7) lay: vec4f,
	// where one along ends, and how it is rolled
	@location(8) end: vec4f,
	// its ripple: how far, how long, where in it; how far round it has turned
	@location(9) ripple: vec4f,
	// how it is tipped
	@location(10) lean: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) place: vec2f,
	@location(2) world: vec3f,
	@location(3) @interpolate(flat) near: vec4f,
	@location(4) @interpolate(flat) far: vec4f,
	@location(5) @interpolate(flat) rim: vec4f,
	@location(6) @interpolate(flat) ends: vec3f,
	@location(7) @interpolate(flat) word: u32,
}
const PI = 3.14159265;
const QUAD = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, band: Band) -> Out {
	let square = index / 6u;
	let corner = QUAD[index % 6u];
	let u = f32(square % ${STEPS}u + corner.x) / ${STEPS}.0;
	let v = f32(square / ${STEPS}u + corner.y) / ${ACROSS}.0;
	let word = u32(band.lay.w);
	var world: vec3f;
	if ((word & ${FLAG.along}u) == 0u) {
		// round the up axis: an edge near and an edge far, the near one drawn to the far at its ends as it narrows
		let angle = band.ripple.w + (u - 0.5) * band.extent.x;
		let near = mix(band.reach.x, band.reach.y, band.extent.w * (1.0 - sin(PI * u)));
		let across = vec2f(band.reach.y - near, band.reach.z);
		let out = vec2f(across.y, -across.x) / max(length(across), 0.001);
		let profile = vec2f(near, 0.0) + across * v + out * band.reach.w * sin(PI * v);
		var local = vec3f(sin(angle) * profile.x, profile.y, cos(angle) * profile.x);
		// tipped forward, then rolled about the way it faces
		let ct = cos(band.lean.x);
		let st = sin(band.lean.x);
		local = vec3f(local.x, local.y * ct - local.z * st, local.y * st + local.z * ct);
		let cr = cos(band.end.w);
		let sr = sin(band.end.w);
		local = vec3f(local.x * cr - local.y * sr, local.x * sr + local.y * cr, local.z);
		let c = cos(band.at.w);
		let s = sin(band.at.w);
		world = band.at.xyz + vec3f(local.x * c + local.z * s, local.y, -local.x * s + local.z * c);
	} else {
		// from its beginning to its end, arching between
		let way = band.end.xyz - band.at.xyz;
		let long = max(length(way), 0.001);
		var middle = mix(band.at.xyz, band.end.xyz, u);
		let level = normalize(vec3f(way.z, 0.0, -way.x) + vec3f(0.00001, 0.0, 0.0));
		let swing = (sin(u * long / max(band.ripple.y, 0.01) * 2.0 * PI - band.ripple.z) + 0.4 * sin(u * long / max(band.ripple.y, 0.01) * 5.1 - band.ripple.z * 1.7)) * band.ripple.x * sin(PI * u);
		middle += level * swing;
		let wide = band.extent.x * mix(1.0, band.extent.w, u);
		if ((word & ${FLAG.standing}u) != 0u) {
			// standing up: leaning over (its bulge) as it rises
			let up = v * wide;
			world = middle + vec3f(0.0, up, 0.0) + level * (band.reach.w * v * v);
		} else if ((word & ${FLAG.facing}u) != 0u) {
			middle.y += band.reach.w * sin(PI * u);
			let tangent = way / long;
			let side = normalize(cross(tangent, middle - frame.eye.xyz) + vec3f(0.00001, 0.0, 0.0));
			world = middle + side * (v - 0.5) * wide;
		} else {
			middle.y += band.reach.w * sin(PI * u);
			world = middle + level * (v - 0.5) * wide;
		}
	}
	let off = world.xz - band.at.xz;
	world.y += dot(off, band.lay.yz);
	var out: Out;
	out.clip = frame.viewProjection * vec4f(world, 1.0);
	// (what lies on the ground a hair nearer than where it lies: the ground is at nearly its depth)
	if ((word & ${FLAG.low}u) != 0u) { out.clip.z -= 0.0002 * out.clip.w; }
	out.uv = vec2f(u, v) * band.picture.xy + band.picture.zw;
	out.place = vec2f(u, v);
	out.world = world;
	out.near = band.near;
	out.far = band.far;
	out.rim = band.rim;
	out.ends = vec3f(band.extent.yz, band.lay.x);
	out.word = word;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	// (a layer's first line is its picture's top)
	let texel = textureSample(sheets, repeatSampler, vec2f(in.uv.x, 1.0 - in.uv.y), i32(in.word & 1023u));
	let colour = mix(in.near, in.far, in.place.y);
	var rgb = texel.rgb * colour.rgb;
	var a = texel.a;
	if ((in.word & ${FLAG.eaten}u) != 0u) {
		let gone = in.rim.a * (1.0 + in.ends.z);
		a = smoothstep(0.0, 0.3, texel.a) * smoothstep(gone - in.ends.z, gone, texel.a);
		// (the edge being eaten is in its own colour, once there is one)
		rgb = mix(rgb, in.rim.rgb, (1.0 - smoothstep(gone, gone + in.ends.z * 1.5, texel.a)) * step(0.001, in.rim.a) * step(0.0, in.rim.r));
	}
	a *= colour.a;
	if (in.ends.x > 0.0) { a *= smoothstep(0.0, in.ends.x, in.place.x); }
	if (in.ends.y > 0.0) { a *= smoothstep(0.0, in.ends.y, 1.0 - in.place.x); }
	let shown = worldFogOfGlow(worldSpace(rgb), in.world.xz);
	return vec4f(shown * a, select(a, 0.0, (in.word & ${FLAG.add}u) != 0u));
}
`

/** A place in the world */
interface Point {
	x: number
	y: number
	z: number
}

/** What the band's effect tells it each frame, besides where it is */
export interface BandFrame {
	rotation: number
	pitch: number
	/** Where the effect's other end is, for a band that goes to it */
	toward?: Readonly<Point>
	/** Whether it is drawn: not off the screen, too far or under the fog */
	shown: boolean
	/** How much the world is lit, 0 night to 1 noon, for one that is `lit` */
	light: number
}

/** A band's curves, read from its def once, and again as its knobs change */
interface Curves {
	from: Key[]
	to: Key[]
	rise: Key[]
	bulge: Key[]
	arc: Key[]
	width: Key[]
	alpha: Key[]
	erode?: Key[]
	spin: Key[]
	near: ColorKey[]
	far: ColorKey[]
	rim?: [number, number, number, number]
}

const curveOf = (value: Parameters<typeof keys>[0] | undefined, fallback: number): Key[] => keys(value ?? fallback)

/** A band of an effect, as long as its part lasts */
export class BandRun {
	private curves!: Curves
	private age = 0
	private turned = 0
	private out?: { from: number; over: number }
	private done = false
	private readonly layer: { first: number; frames: number }
	private readonly book?: Flipbook

	constructor(
		private readonly owner: FxBands,
		private readonly def: FxBand,
		params: FxParams,
		private readonly scale: number,
		/** Seconds its curves go over */
		private readonly life: number
	) {
		const book = read(def.flipbook, params)
		this.book = book && { ...book, upright: true }
		this.layer = owner.sheets.layers(read(def.texture, params) ?? 'soft', this.book, def.fallback)
		this.turned = def.turn ?? 0
		this.set(params)
	}

	set(params: FxParams): void {
		const { def } = this
		const along = def.shape === 'along'
		const rim = read(def.rim, params)
		const erode = read(def.erode, params)
		const color = read(def.color, params) ?? '#ffffff'
		this.curves = {
			from: curveOf(read(def.from, params), 0),
			to: curveOf(read(def.to, params), 1),
			rise: curveOf(read(def.rise, params), 0),
			bulge: curveOf(read(def.bulge, params), 0),
			arc: curveOf(read(def.arc, params), Math.PI * 2),
			width: curveOf(read(def.width, params), along ? 1 : 0),
			alpha: curveOf(read(def.alpha, params), 1),
			erode: erode === undefined ? undefined : keys(erode),
			spin: curveOf(read(def.spin, params), 0),
			near: colorKeys(color),
			far: colorKeys(read(def.far, params) ?? color),
			rim: rim === undefined ? undefined : rgba(rim)
		}
	}

	stop(mode: FxStop, fade: number): void {
		if (this.out) return
		const over = mode === 'at-once' ? 0 : (this.def.fade ?? fade)
		this.out = { from: this.age, over }
		if (over <= 0) this.done = true
	}

	get finished(): boolean {
		return this.done
	}

	/** A frame of it: moved on, and written into this frame's records where it is seen */
	update(dt: number, where: Readonly<Point>, now: BandFrame): void {
		this.age += dt
		const { def, curves, scale, age } = this
		const t = Number.isFinite(this.life) && this.life > 0 ? Math.min(1, age / this.life) : 0
		this.turned += curveAt(curves.spin, t) * dt
		let alpha = curveAt(curves.alpha, t)
		if (def.fadeIn) alpha *= Math.min(1, age / def.fadeIn)
		if (this.out) {
			const left = this.out.over > 0 ? 1 - (age - this.out.from) / this.out.over : 0
			if (left <= 0) this.done = true
			alpha *= Math.max(0, left)
		}
		if (this.done || !now.shown || alpha <= 0.002) return
		const record = this.owner.next()
		if (!record) return

		const along = def.shape === 'along'
		const [from, to, rise] = [curveAt(curves.from, t) * scale, curveAt(curves.to, t) * scale, curveAt(curves.rise, t) * scale]
		const facing = def.facing ?? 'flat'
		const low = !!def.ground
		const lift = low ? 0.05 : 0
		const slope = low ? this.owner.slope(where.x, where.z, Math.max(0.5, Math.abs(to) * 0.5)) : LEVEL
		let word = this.layerNow() | (def.blend === 'add' ? FLAG.add : 0) | (curves.erode ? FLAG.eaten : 0) | (low ? FLAG.low : 0)
		let end: Readonly<Point> = where
		let yaw = now.rotation
		if (along) {
			word |= FLAG.along | (facing === 'up' ? FLAG.standing : facing === 'camera' ? FLAG.facing : 0)
			// the two ends of it: ahead of where it is, or from there to the effect's other end
			const way = now.rotation + this.turned
			const level = Math.cos(now.pitch)
			const [ax, ay, az] = [Math.sin(way) * level, -Math.sin(now.pitch), Math.cos(way) * level]
			const other = def.toward ? now.toward : undefined
			begin.x = where.x + ax * from
			begin.y = where.y + ay * from
			begin.z = where.z + az * from
			ending.x = other ? begin.x + (other.x - begin.x) * Math.min(1, to / scale) : where.x + ax * to
			ending.y = (other ? begin.y + (other.y - begin.y) * Math.min(1, to / scale) : where.y + ay * to) + rise
			ending.z = other ? begin.z + (other.z - begin.z) * Math.min(1, to / scale) : where.z + az * to
			end = ending
			yaw = way
		}
		const at = along ? begin : where
		const repeat = def.repeat ?? [1, 1]
		const scroll = def.scroll ?? [0, 0]
		// (a picture on a long band as often a cell, not as often a band)
		const often = def.every && along ? Math.hypot(end.x - at.x, end.y - at.y, end.z - at.z) / (def.every * scale) : repeat[0]
		const near = colorAt(curves.near, t)
		const far = colorAt(curves.far, t)
		const level = def.lit ? 0.45 + 0.55 * now.light : 1
		const ends = typeof def.ends === 'number' ? [def.ends, def.ends] : (def.ends ?? [0, 0])
		const ripple = def.ripple
		record[0] = at.x
		record[1] = at.y + lift
		record[2] = at.z
		record[3] = yaw
		record[4] = from
		record[5] = to
		record[6] = rise
		record[7] = curveAt(curves.bulge, t) * scale
		record[8] = along ? curveAt(curves.width, t) * scale : curveAt(curves.arc, t)
		record[9] = ends[0]
		record[10] = ends[1]
		record[11] = def.narrow ?? (along ? 1 : 0)
		record[12] = often
		record[13] = repeat[1]
		record[14] = (scroll[0] * age) % 1
		record[15] = (scroll[1] * age) % 1
		for (let k = 0; k < 3; k++) {
			record[16 + k] = near[k] * level
			record[20 + k] = far[k] * level
			record[24 + k] = curves.rim ? curves.rim[k] * level : -1
		}
		record[19] = near[3] * alpha
		record[23] = far[3] * alpha
		record[27] = curves.erode ? Math.min(1, Math.max(0, curveAt(curves.erode, t))) : 0
		record[28] = def.soft ?? SOFT
		record[29] = slope.x
		record[30] = slope.z
		record[31] = word
		record[32] = end.x
		record[33] = end.y + lift
		record[34] = end.z
		record[35] = def.roll ?? 0
		record[36] = (ripple?.height ?? 0) * scale
		record[37] = (ripple?.length ?? 1) * scale
		record[38] = (ripple?.speed ?? 0) * age * Math.PI * 2
		record[39] = this.turned
		record[40] = (def.tip ?? 0) + now.pitch
	}

	/** The layer of its picture now: of a flipbook, the frame its time is at */
	private layerNow(): number {
		const { layer, book, age, life } = this
		if (!book || layer.frames < 2) return layer.first
		const frame = book.fps === undefined ? (Number.isFinite(life) ? (age / life) * layer.frames : 0) : age * book.fps
		return layer.first + (book.loop ? Math.floor(frame) % layer.frames : Math.min(layer.frames - 1, Math.floor(frame)))
	}
}

const LEVEL = { x: 0, z: 0 }
const begin: Point = { x: 0, y: 0, z: 0 }
const ending: Point = { x: 0, y: 0, z: 0 }

export class FxBands {
	private readonly stream: Stream
	private readonly floats: Float32Array
	private count = 0
	private readonly tilt = { x: 0, z: 0 }
	/** Bands drawn in the last frame */
	drawn = 0

	constructor(
		renderer: Renderer,
		readonly sheets: FxSheets,
		private readonly host: { groundAt(x: number, z: number): number },
		place: FxPlace = {}
	) {
		// (made now, its pipeline with it off the frame, as the trails' is)
		this.stream = renderer.stream({
			name: 'fx bands',
			source: bandSource,
			bindings: [textureBinding('sheets', 0, { array: true })],
			resources: { sheets: sheets.texture.resource },
			attributes: Array.from({ length: FLOATS / 4 }, (_, at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
			stride: FLOATS * 4,
			vertices: STEPS * ACROSS * 6,
			capacity: MOST_BANDS,
			blend: 'premultiplied',
			order: BAND_ORDER,
			views: place.views
		})
		this.floats = new Float32Array(this.stream.data)
	}

	/** A band as its def says, played for `life` seconds: moved by `update` every frame, which draws it too */
	start(def: FxBand, params: FxParams, scale: number, life: number): BandRun {
		return new BandRun(this, def, params, scale, life)
	}

	/** @internal A record of this frame's to write a band into: none once there are too many */
	next(): Float32Array | undefined {
		if (this.count >= MOST_BANDS) return undefined
		const at = this.count++ * FLOATS
		return this.floats.subarray(at, at + FLOATS)
	}

	/** @internal How the ground slopes at a place, each way, over a reach */
	slope(x: number, z: number, reach: number): { x: number; z: number } {
		const { host, tilt } = this
		tilt.x = (host.groundAt(x + reach, z) - host.groundAt(x - reach, z)) / (2 * reach)
		tilt.z = (host.groundAt(x, z + reach) - host.groundAt(x, z - reach)) / (2 * reach)
		return tilt
	}

	/** A frame's end: what the bands wrote, sent and drawn */
	draw(): void {
		this.drawn = this.count
		if (this.count || this.stream.count) this.stream.send(this.count)
		this.count = 0
	}

	dispose(): void {
		this.stream.dispose()
	}
}
