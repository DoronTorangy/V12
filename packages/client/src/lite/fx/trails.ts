/**
 * Trails: a ribbon of light behind a part of an effect as it moves (the client's `TrailPart`,
 * `client/fx/trailPart.ts`, on Babylon's `TrailMesh`), and behind whatever else asks for one (`FxTrails.start`: a
 * swing's streak). A trail keeps its way by time, not by frames: a section every sixtieth of a second of its length
 * (those between two frames placed where the part was then), the newest moved with the part every frame, each
 * narrowing to the tail as Babylon's does. A hard one is a tube of four sides, a soft one a flat band across the
 * way it goes, fading along its length and to its edges.
 *
 * Every trail of every look is one draw: a stream whose copy is a piece of a trail between two sections, its
 * vertices the piece's sides, placed in the vertex shader from the two sections' middles, frames and widths. The
 * colour is the trail's as it is (lit by nothing), under the fog of war, laid over or added by its flag; how a soft
 * one fades is worked out in the fragment (what the client drew into its trail texture). A trail writes its pieces
 * each frame it is seen: some thirty records for half a second of trail.
 */
import { FRAME, type Renderer, type Stream } from '@v12-engine/render'
import type { FxParams, FxStop, FxTrail } from '#client/client/fx/types'
import type { FxPlace } from './draw'
import { at as curveAt, type Key, keys, read, rgba } from '#client/client/fx/values'

/** How many sections of its way a trail keeps a second */
const TRAIL_POINTS = 60
/** Floats a section takes: its middle, the two ways across it, how far out its sides are */
const SECTION = 10
/** Floats a piece's record takes: two sections with where each is along the trail, its colour, how opaque, its flags */
const PIECE = 28
/** Where the trails stand among what blends: after the particles */
export const TRAIL_ORDER = 32

const trailSource = /* wgsl */ `
${FRAME}
struct Piece {
	// the older section: its middle and how far out its sides are; the two ways across it, with where it is along
	// the trail (0 its tail, 1 its head) and how opaque the trail is
	@location(0) tail: vec4f,
	@location(1) tailSide: vec4f,
	@location(2) tailUp: vec4f,
	// the newer one, with the trail's flags: 1 soft (a band), 2 added
	@location(3) head: vec4f,
	@location(4) headSide: vec4f,
	@location(5) headUp: vec4f,
	@location(6) colour: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) world: vec3f,
	@location(2) @interpolate(flat) colour: vec4f,
	@location(3) @interpolate(flat) flags: u32,
}
// a side's two triangles: which end (0 older, 1 newer) and which edge of the side (0, 1)
const QUAD = array<vec2u, 6>(vec2u(0u, 0u), vec2u(0u, 1u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(1u, 0u));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, piece: Piece) -> Out {
	let flags = u32(piece.headUp.w);
	let sides = select(4u, 2u, (flags & 1u) != 0u);
	let side = index / 6u;
	let corner = QUAD[index % 6u];
	let edge = side + corner.y;
	// (the last edge is the first again, as Babylon's)
	let angle = select(f32(edge) * 6.2831853 / f32(sides), 0.0, edge == sides);
	let c = cos(angle);
	let s = sin(angle);
	var world: vec3f;
	var along: f32;
	if (corner.x == 0u) {
		world = piece.tail.xyz + (piece.tailSide.xyz * c + piece.tailUp.xyz * s) * piece.tail.w;
		along = piece.tailSide.w;
	} else {
		world = piece.head.xyz + (piece.headSide.xyz * c + piece.headUp.xyz * s) * piece.head.w;
		along = piece.headSide.w;
	}
	var out: Out;
	out.clip = frame.viewProjection * vec4f(world, 1.0);
	// (a band has two sides only: the others are no triangle at all)
	if (side >= sides) { out.clip = vec4f(0.0, 0.0, 2.0, 1.0); }
	out.uv = vec2f(f32(edge) / f32(sides), along);
	out.world = world;
	out.colour = vec4f(piece.colour.rgb, piece.tailUp.w);
	out.flags = flags;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	var a = in.colour.a;
	if ((in.flags & 1u) != 0u) {
		// opaque at its head and fading to its tail, rounded off at its very head; fading to its edges across
		let along = pow(in.uv.y, 1.6) * min(1.0, (1.0 - in.uv.y) / 0.06 + 0.15);
		a *= along * pow(abs(sin(in.uv.x * 6.2831853)), 1.5);
	}
	let rgb = worldFogOfGlow(worldSpace(in.colour.rgb), in.world.xz);
	return vec4f(rgb * a, select(a, 0.0, (in.flags & 2u) != 0u));
}
`

/** What a trail is asked as a part of an effect, or by whoever started it */
export interface TrailRun {
	update(dt: number, where: { x: number; y: number; z: number }): void
	set(params: FxParams): void
	stop(mode: FxStop, fade: number): void
	setVisible(visible: boolean): void
	readonly finished: boolean
	dispose(): void
}

/** In how many parts a piece beside a section is drawn, by how sharply the way turns there: a swing faster than the frames would show its corners */
function partsAt(sections: Float32Array, i: number, last: number): number {
	if (i <= 0 || i >= last) return 1
	const at = i * SECTION
	const before = at - SECTION
	const after = at + SECTION
	const ax = sections[at] - sections[before]
	const ay = sections[at + 1] - sections[before + 1]
	const az = sections[at + 2] - sections[before + 2]
	const bx = sections[after] - sections[at]
	const by = sections[after + 1] - sections[at + 1]
	const bz = sections[after + 2] - sections[at + 2]
	const long = Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz))
	// (less than some five centimetres from one to the next: too small a corner to see)
	if (long < 0.0025) return 1
	const straight = (ax * bx + ay * by + az * bz) / long
	return straight > 0.992 ? 1 : straight > 0.94 ? 3 : 5
}

/** The section `t` of the way from one to the next, on the curve through them and the ones beside them (Catmull and Rom's) */
function curved(sections: Float32Array, i: number, last: number, t: number, out: Float32Array, to: number): void {
	const a = Math.max(0, i - 1) * SECTION
	const b = i * SECTION
	const c = (i + 1) * SECTION
	const d = Math.min(last, i + 2) * SECTION
	for (let k = 0; k < SECTION; k++) {
		const p0 = sections[a + k]
		const p1 = sections[b + k]
		const p2 = sections[c + k]
		const p3 = sections[d + k]
		out[to + k] =
			k < 3
				? 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
				: p1 + (p2 - p1) * t
	}
}

class Trail implements TrailRun {
	/** Its sections, the oldest first, the newest last: `points + 2` of them */
	private sections: Float32Array
	/** What it drew before its last jump, fading out (`FxTrail.gap`), and since when */
	private left?: Float32Array
	private leftAt = -Infinity
	private readonly gap: number
	private readonly linger: number
	private readonly points: number
	private readonly step: number
	private since = 0
	private readonly soft: boolean
	private readonly add: boolean
	private readonly taper: boolean
	private out?: { from: number; over: number }
	private age = 0
	private done = false
	private width = 0.2
	private radius = 0.1
	private readonly colour = [1, 1, 1, 1]
	private shown = 1
	private visible = true
	private strength?: Key[]
	private readonly head = { x: 0, y: 0, z: 0 }
	private yaw: number
	private pitch = 0
	private readonly last = { x: 0, y: 0, z: 0 }

	constructor(
		private readonly owner: FxTrails,
		private readonly def: FxTrail,
		params: FxParams,
		private readonly scale: number,
		rotation: number,
		where: { x: number; y: number; z: number },
		private readonly life: number
	) {
		this.yaw = rotation
		this.head.x = this.last.x = where.x
		this.head.y = this.last.y = where.y
		this.head.z = this.last.z = where.z
		this.soft = !!read(def.soft, params)
		this.add = read(def.blend, params) === 'add'
		this.taper = def.taper !== false
		this.read(params)
		this.gap = (read(def.gap, params) ?? 0) * scale
		this.linger = Math.max(0.01, read(def.linger, params) ?? 0.33)
		const time = Math.max(0.01, read(def.time, params) ?? 0.5)
		this.points = Math.max(2, Math.round(time * TRAIL_POINTS))
		this.step = time / this.points
		this.radius = Math.max(1e-4, (this.width / 2) * this.strengthAt(0))
		this.sections = owner.take(this.points + 2)
		this.lay(this.sections)
		this.shown = this.colour[3] * this.strengthAt(0)
	}

	/** Its knobs read: its width, strength and colour */
	private read(params: FxParams): void {
		const [r, g, b, a] = rgba(read(this.def.color, params) ?? '#ffffff')
		this.colour[0] = r
		this.colour[1] = g
		this.colour[2] = b
		this.colour[3] = a
		this.width = (read(this.def.width, params) ?? 0.2) * this.scale
		const strength = read(this.def.strength, params)
		this.strength = strength === undefined ? undefined : keys(strength)
	}

	private strengthAt(age: number): number {
		if (!this.strength) return 1
		const t = Number.isFinite(this.life) && this.life > 0 ? Math.min(1, age / this.life) : 0
		return Math.max(0, curveAt(this.strength, t))
	}

	/** Its newest section where its head is, turned as it is */
	private newest(sections: Float32Array): void {
		const at = sections.length - SECTION
		const { head } = this
		const cy = Math.cos(this.yaw)
		const sy = Math.sin(this.yaw)
		const cp = Math.cos(this.pitch)
		const sp = Math.sin(this.pitch)
		sections[at] = head.x
		sections[at + 1] = head.y
		sections[at + 2] = head.z
		// the head's own right and up: turned about the up axis, then tipped the way it climbs
		sections[at + 3] = cy
		sections[at + 4] = 0
		sections[at + 5] = -sy
		sections[at + 6] = sp * sy
		sections[at + 7] = cp
		sections[at + 8] = sp * cy
		sections[at + 9] = this.radius
	}

	/** Every section where its head is now */
	private lay(sections: Float32Array): void {
		this.newest(sections)
		const from = sections.length - SECTION
		for (let at = 0; at < from; at += SECTION) for (let k = 0; k < SECTION; k++) sections[at + k] = sections[from + k]
	}

	/** Its newest section kept: every section a place on, the oldest gone, each narrower by a step to the tail */
	private keep(sections: Float32Array): void {
		const narrower = this.taper ? this.radius / (this.points + 1) : 0
		sections.copyWithin(0, SECTION)
		for (let at = SECTION - 1; at < sections.length - SECTION; at += SECTION) sections[at] -= narrower
	}

	/** It jumped (`FxTrail.gap`): what it drew is left where it is to fade out, and it starts anew where it is now */
	private restart(where: { x: number; y: number; z: number }): void {
		const again = this.left ?? this.owner.take(this.points + 2)
		this.left = this.sections
		this.leftAt = this.age
		this.sections = again
		this.head.x = where.x
		this.head.y = where.y
		this.head.z = where.z
		this.since = 0
		this.lay(again)
	}

	/** Moved on `dt` seconds, the part from `from` to `to`: a section kept for each step gone by, the newest where it is now */
	private advance(dt: number, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): void {
		const { sections, head } = this
		const total = this.since + dt
		const kept = Math.floor(total / this.step + 1e-6)
		if (kept > this.points + 1) {
			// longer than it is since the last frame: all of it where it is now
			head.x = to.x
			head.y = to.y
			head.z = to.z
			this.lay(sections)
			this.since = total % this.step
			return
		}
		for (let i = 1; i <= kept; i++) {
			const f = dt > 0 ? Math.min(1, (i * this.step - this.since) / dt) : 1
			head.x = from.x + (to.x - from.x) * f
			head.y = from.y + (to.y - from.y) * f
			head.z = from.z + (to.z - from.z) * f
			this.newest(sections)
			this.keep(sections)
		}
		this.since = total - kept * this.step
		head.x = to.x
		head.y = to.y
		head.z = to.z
		this.newest(sections)
	}

	update(dt: number, where: { x: number; y: number; z: number }): void {
		this.age += dt
		const strength = this.strengthAt(this.age)
		this.radius = Math.max(1e-4, (this.width / 2) * strength)
		this.shown = this.colour[3] * strength
		const { last } = this
		if (!this.out) {
			// turned the way it goes: its section across the way, not along it
			const dx = where.x - last.x
			const dy = where.y - last.y
			const dz = where.z - last.z
			const flat = Math.hypot(dx, dz)
			const jumped = this.gap > 0 && flat * flat + dy * dy > this.gap * this.gap
			if (jumped) this.restart(where)
			else if (flat + Math.abs(dy) > 1e-4) {
				this.yaw = Math.atan2(dx, dz)
				this.pitch = -Math.atan2(dy, flat)
			}
			this.advance(dt, jumped ? where : last, where)
		}
		last.x = where.x
		last.y = where.y
		last.z = where.z
		const out = this.out ? (this.out.over > 0 ? Math.max(0, 1 - (this.age - this.out.from) / this.out.over) : 0) : 1
		if (this.visible) {
			const flags = (this.soft ? 1 : 0) | (this.add ? 2 : 0)
			this.owner.write(this.sections, this.colour, this.shown * out, flags)
			if (this.left) {
				const lingering = Math.max(0, 1 - (this.age - this.leftAt) / this.linger)
				if (lingering > 0) this.owner.write(this.left, this.colour, this.shown * lingering * out, flags)
			}
		}
		if (this.out && out <= 0) this.done = true
	}

	set(params: FxParams): void {
		this.read(params)
	}

	stop(mode: FxStop, fade: number): void {
		if (this.out) return
		this.out = { from: this.age, over: mode === 'at-once' ? 0 : Math.max(fade, 0.3) }
		if (mode === 'at-once') this.done = true
	}

	setVisible(visible: boolean): void {
		this.visible = visible
	}

	get finished(): boolean {
		return this.done
	}

	dispose(): void {
		this.owner.give(this.sections)
		if (this.left) this.owner.give(this.left)
		this.left = undefined
	}
}

export class FxTrails {
	private stream?: Stream
	private floats?: Float32Array
	private count = 0
	/** Sections' arrays put away, by how many sections they hold: 16 of each at most, as the client's meshes */
	private readonly free = new Map<number, Float32Array[]>()
	/** Pieces drawn in the last frame */
	pieces = 0

	constructor(
		private readonly renderer: Renderer,
		/** The most pieces of trails drawn at once */
		private readonly capacity = 8192,
		private readonly place: FxPlace = {}
	) {
		// (its stream made now, its pipeline with it off the frame, not as the first trail is drawn: a pipeline first made
		// as a frame draws it is made on the GPU process's own thread, the frame waiting)
		this.made()
	}

	/** The stream the trails are drawn by, made the first time */
	private made(): Float32Array {
		if (!this.stream) {
			this.stream = this.renderer.stream({
				name: 'fx trails',
				source: trailSource,
				bindings: [],
				resources: {},
				attributes: [0, 1, 2, 3, 4, 5, 6].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
				stride: PIECE * 4,
				vertices: 24,
				capacity: this.capacity,
				blend: 'premultiplied',
				order: TRAIL_ORDER,
				views: this.place.views
			})
			this.floats = new Float32Array(this.stream.data)
		}
		return this.floats!
	}

	/** A trail from a place, as its def says: moved by `update` every frame, which draws it too */
	start(def: FxTrail, params: FxParams, scale: number, where: { x: number; y: number; z: number }, life: number, rotation = 0): TrailRun {
		return new Trail(this, def, params, scale, rotation, where, life)
	}

	/** @internal */
	take(sections: number): Float32Array {
		return this.free.get(sections)?.pop() ?? new Float32Array(sections * SECTION)
	}

	/** @internal */
	give(sections: Float32Array): void {
		const key = sections.length / SECTION
		let free = this.free.get(key)
		if (!free) this.free.set(key, (free = []))
		if (free.length < 16) free.push(sections)
	}

	/** @internal A trail's pieces into this frame's records: where it bends, each in a few, along a curve through its sections */
	write(sections: Float32Array, colour: readonly number[], alpha: number, flags: number): void {
		if (alpha <= 0) return
		const last = sections.length / SECTION - 1
		for (let i = 0; i < last; i++) {
			const parts = Math.max(partsAt(sections, i, last), partsAt(sections, i + 1, last))
			if (parts === 1) {
				this.piece(sections, i * SECTION, sections, (i + 1) * SECTION, i / last, (i + 1) / last, colour, alpha, flags)
				continue
			}
			curved(sections, i, last, 0, this.ends, 0)
			for (let part = 1; part <= parts; part++) {
				const older = part % 2 ? 0 : SECTION
				const newer = SECTION - older
				curved(sections, i, last, part / parts, this.ends, newer)
				this.piece(this.ends, older, this.ends, newer, (i + (part - 1) / parts) / last, (i + part / parts) / last, colour, alpha, flags)
			}
		}
	}
	/** The two ends of a part of a piece */
	private readonly ends = new Float32Array(SECTION * 2)

	/** One record: from a section to the next */
	private piece(
		a: Float32Array,
		from: number,
		b: Float32Array,
		to: number,
		start: number,
		end: number,
		colour: readonly number[],
		alpha: number,
		flags: number
	): void {
		if (this.count >= this.capacity) return
		const floats = this.made()
		let o = this.count++ * PIECE
		// (a section narrowed past nothing is a point)
		floats[o++] = a[from]
		floats[o++] = a[from + 1]
		floats[o++] = a[from + 2]
		floats[o++] = Math.max(0, a[from + 9])
		floats[o++] = a[from + 3]
		floats[o++] = a[from + 4]
		floats[o++] = a[from + 5]
		floats[o++] = start
		floats[o++] = a[from + 6]
		floats[o++] = a[from + 7]
		floats[o++] = a[from + 8]
		floats[o++] = alpha
		floats[o++] = b[to]
		floats[o++] = b[to + 1]
		floats[o++] = b[to + 2]
		floats[o++] = Math.max(0, b[to + 9])
		floats[o++] = b[to + 3]
		floats[o++] = b[to + 4]
		floats[o++] = b[to + 5]
		floats[o++] = end
		floats[o++] = b[to + 6]
		floats[o++] = b[to + 7]
		floats[o++] = b[to + 8]
		floats[o++] = flags
		floats[o++] = colour[0]
		floats[o++] = colour[1]
		floats[o++] = colour[2]
		floats[o] = 1
	}

	/** A frame's end: what the trails wrote, sent and drawn */
	draw(): void {
		this.pieces = this.count
		if (this.stream && (this.count || this.stream.count)) this.stream.send(this.count)
		this.count = 0
	}

	dispose(): void {
		this.stream?.dispose()
		this.stream = undefined
	}
}
