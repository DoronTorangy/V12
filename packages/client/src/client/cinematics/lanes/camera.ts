import {
	type CinematicPose,
	type Clip,
	type Cut,
	defineLane,
	type Ease,
	ease as curves,
	type EaseRegistry,
	groupFields,
	type Key,
	type LaneItem,
	Path,
	type Vec2
} from '#client/client/cinematics/api'
import { bool, isObject, number, point, text } from '@v12-engine/engine'

/**
 * The camera lane: keys of where the camera is at moments, sampled (cinematic plan B1). Each key is a **shot**: a pose
 * of the RTS camera (where it looks on the ground, how far, which way, how steeply) with what a film maker adds to it
 * (the lens, `fov`; the horizon tilted, `roll`; a point looked at other than the ground, `height`, `lookAt`), or a view
 * of the map by its name (`{ view: 'gate' }`, a camera saved in the editor), or a **rail**: a run along a path of the
 * map (`{ rail: 'road', from: 0, to: 1 }`, the td road), as a camera on tracks: straight from point to point of the
 * path, or with its bends rounded (`smooth`), turning over a curve rather than at once at a point.
 *
 * Between two keys the camera is part way, and how it gets there is the key being reached's: its `ease` (how it
 * accelerates: straight, gently, with a bounce; any name the game registers, `EaseRegistry`) and its `path` (the line
 * it takes: `linear` straight from the key before; `smooth`, a curve through the keys around it, so the camera does
 * not corner at a key; `bezier`, with handles the designer pulls). A key that `hold`s stays as it is until the next:
 * a cut there. The sampler (`cameraPoseAt`) is a pure function of the time, so scrubbing backwards costs nothing;
 * `alongPath` is the same curve for a move of a script's through several poses (`cut.shot([a, b, c])`)
 */

/**
 * A point the camera looks at: a spot of the map (`y` above the ground there), or a unit by its name on the map
 *
 * @beta
 */
export type ShotLookAt = { x: number; z: number; y?: number } | { unit: string }

/**
 * A shot as the lane keys it: a pose with the lens, the roll, the height and a point looked at (`CinematicPose`); the
 * point looked at may be a unit by its name, found as the lane plays
 *
 * @beta
 */
export interface CameraShot extends Omit<CinematicPose, 'lookAt'> {
	/** The point the camera looks at: a spot of the map or a unit by its name, found as the lane plays */
	lookAt?: ShotLookAt
}

/**
 * A run along a path of the map: from `from` to `to` of its length (0 its start, 1 its end; 0 and 1 when left out)
 * between this key and the next, at the pose's distance and pitch; `yaw` a number, or `along` to look the way the path
 * goes. `smooth` rounds the path's bends: the camera turns over a curve that starts before each point and ends after
 * it, rather than at once at the point. The key after is where the camera cuts to when the rail ends
 *
 * @beta
 */
export interface RailValue extends Omit<CameraShot, 'x' | 'z' | 'yaw'> {
	/** The name of the map's path the camera runs along */
	rail: string
	/** Where on the path's length the run starts, 0 its start to 1 its end; 0 when left out */
	from?: number
	/** Where on the path's length the run ends, 0 to 1; 1 when left out */
	to?: number
	/** The heading in radians, or `'along'` to look the way the path goes */
	yaw?: number | 'along'
	/**
	 * The path's bends rounded: true as wide as its legs allow (half of each), a number the units before and after each
	 * point the turn takes (no more than half of either leg). Straight from point to point, turning at once at each,
	 * when left out
	 */
	smooth?: boolean | number
}

/**
 * A key's value: a shot, a view of the map by name, or a rail along a path of the map
 *
 * @beta
 */
export type CameraKeyValue = CameraShot | { view: string } | RailValue

/**
 * The line the camera takes to a key: see the top of this file
 *
 * @beta
 */
export type CameraPath = 'linear' | 'smooth' | 'bezier'

/**
 * A key of the camera lane: a shot, a view or a rail at a moment, with the line it takes from the key before
 *
 * @beta
 */
export interface CameraKey extends Key {
	/** What the camera is at this key: a shot, a view of the map by name, or a rail */
	value: CameraKeyValue
	/** The line it takes from the key before: straight when left out */
	path?: CameraPath
	/** For `bezier`: the handles, as offsets from the key's point on the ground: `out` as the camera leaves it, `in` as it arrives */
	handles?: { in?: Vec2; out?: Vec2 }
	/** The camera stays at this key until the next one: a cut there */
	hold?: boolean
	/**
	 * How the eye sees the cut to this key (B3): a transition by id (`'dissolve'`), or one with how it is played
	 * (`{ id: 'iris', at: { unit: 'hero' }, seconds: 0.8 }`). Played as the key is reached; none on a seek
	 */
	transition?: string | ({ id: string } & Record<string, unknown>)
}

/**
 * A clip of the camera lane (cinematic plan B2), over its keys while it lasts: the camera kept on a unit or a group
 * (`follow`: a name, or names; with how it follows, as `cut.follow` takes it), held by hand (`handheld`: how far it
 * wanders, at `speed`), or shaken at its start (`shake`: how hard). While a follow lasts, the keys do not move the
 * camera; after it, they do again
 *
 * @beta
 */
export interface CameraClip extends Clip {
	/** The unit or units (by name) the camera is kept on while the clip lasts */
	follow?: string | string[]
	/** How far the camera stands from what it follows */
	distance?: number
	/** The angle between the view and the ground in radians */
	pitch?: number
	/** The heading in radians */
	yaw?: number
	/** The lens in degrees from top to bottom */
	fov?: number
	/** Seconds ahead along the way the unit goes that the camera aims at; none when left out */
	lead?: number
	/** How slowly the camera catches up, 0 (at once) to 1 (slowly); 0.5 when left out */
	lag?: number
	/** A ring in units of the ground where the unit moves without the camera moving; none when left out */
	deadzone?: number
	/** Where the camera aims from the unit, on the ground */
	offset?: Vec2
	/** Which way the camera faces: as the follow says (`yaw`), or swung round behind the unit as it goes (`free`) */
	keep?: 'yaw' | 'free'
	/** The group kept whole in the picture: true, or the units of ground round them */
	fit?: boolean | number
	/** How far the hand-held camera wanders, in units of the ground; none when left out */
	handheld?: number
	/** How quickly the hand-held camera wanders; 1 when left out */
	speed?: number
	/** How hard the camera is shaken at the clip's start */
	shake?: number
}

/**
 * A key or a clip of the camera lane
 *
 * @beta
 */
export type CameraItem = CameraKey | CameraClip

/** Whether a follow clip of the lane spans a time: the keys stand aside for it */
const followAt = (items: readonly CameraItem[], t: number) =>
	items.some((item) => !('value' in item) && (item as CameraClip).follow !== undefined && item.at <= t && t < item.at + (item.for ?? 0))

/** The lens of the RTS view, in degrees: what a shot that says none has */
const REST_FOV_DEGREES = 34

/** The point a shot looks at: what it says, or the ground it is placed by (its height above it) */
const lookedAt = (pose: CameraShot): { x: number; z: number; y: number } | undefined => {
	const { lookAt } = pose
	if (lookAt && 'unit' in lookAt) return undefined
	return lookAt ? { x: lookAt.x, z: lookAt.z, y: lookAt.y ?? 0 } : { x: pose.x, z: pose.z, y: pose.height ?? 0 }
}

/** A pose with no more than it says: what a lens at rest or no roll leaves out, left out */
function tidy(pose: CameraShot): CameraShot {
	const out: CameraShot = { x: pose.x, z: pose.z, distance: pose.distance, yaw: pose.yaw, pitch: pose.pitch }
	if (pose.fov !== undefined && Math.abs(pose.fov - REST_FOV_DEGREES) > 1e-9) out.fov = pose.fov
	if (pose.roll && Math.abs(pose.roll) > 1e-12) out.roll = pose.roll
	if (pose.height && Math.abs(pose.height) > 1e-12) out.height = pose.height
	if (pose.lookAt) out.lookAt = pose.lookAt
	return out
}

/**
 * A pose between two, `t` of the way: turning the short way round, the lens, the roll and the height with it, and the
 * point looked at (where one of them looks elsewhere than the ground, the look goes from one point to the other)
 *
 * @beta
 */
export function between(from: CameraShot, to: CameraShot, t: number): CameraShot {
	const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw))
	const mix = (a: number, b: number) => a + (b - a) * t
	const out: CameraShot = {
		x: mix(from.x, to.x),
		z: mix(from.z, to.z),
		distance: mix(from.distance, to.distance),
		yaw: from.yaw + turn * t,
		pitch: mix(from.pitch, to.pitch),
		fov: mix(from.fov ?? REST_FOV_DEGREES, to.fov ?? REST_FOV_DEGREES),
		roll: mix(from.roll ?? 0, to.roll ?? 0),
		height: mix(from.height ?? 0, to.height ?? 0)
	}
	if (from.lookAt || to.lookAt) {
		const a = lookedAt(from)
		const b = lookedAt(to)
		// a unit looked at is found as the lane plays: the look is the one being reached, once on the way
		if (!a || !b) out.lookAt = t > 0 ? to.lookAt : from.lookAt
		else out.lookAt = { x: mix(a.x, b.x), z: mix(a.z, b.z), y: mix(a.y, b.y) }
	}
	return tidy(out)
}

/** The fields of a pose a curve runs through, as numbers: the ground point, the distance, the yaw, the pitch, the lens, the roll, the height */
const FIELDS = ['x', 'z', 'distance', 'yaw', 'pitch', 'fov', 'roll', 'height'] as const
const toVector = (pose: CameraShot): number[] => [
	pose.x,
	pose.z,
	pose.distance,
	pose.yaw,
	pose.pitch,
	pose.fov ?? REST_FOV_DEGREES,
	pose.roll ?? 0,
	pose.height ?? 0
]
const fromVector = (v: number[]): CameraShot => {
	const pose = {} as Record<(typeof FIELDS)[number], number>
	FIELDS.forEach((field, i) => (pose[field] = v[i]))
	return tidy(pose)
}

/**
 * Poses with their yaws made continuous: each turned the short way from the one before, so a curve through them does
 * not spin the long way round at the seam of the circle
 */
function unwound(poses: readonly CameraShot[]): CameraShot[] {
	const out: CameraShot[] = []
	let last: number | undefined
	for (const pose of poses) {
		const yaw = last === undefined ? pose.yaw : last + Math.atan2(Math.sin(pose.yaw - last), Math.cos(pose.yaw - last))
		out.push({ ...pose, yaw })
		last = yaw
	}
	return out
}

/**
 * A Catmull-Rom curve from `p1` to `p2`, `u` of the way (0..1), bent by the points before and after (`p0`, `p3`): the
 * curve passes through every key, and arrives at and leaves each along the line from its neighbours, so the camera
 * does not corner there. Centripetal: the knots are spaced by the square root of the distance between the ground
 * points, which keeps the curve from looping or overshooting where keys are close together
 */
function catmullRom(p0: number[], p1: number[], p2: number[], p3: number[], u: number): number[] {
	const knot = (a: number[], b: number[], t: number) => t + Math.max(Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])), 1e-6)
	const t0 = 0
	const t1 = knot(p0, p1, t0)
	const t2 = knot(p1, p2, t1)
	const t3 = knot(p2, p3, t2)
	const t = t1 + (t2 - t1) * u
	const mix = (a: number[], b: number[], ta: number, tb: number) => a.map((v, i) => (tb - ta > 0 ? ((tb - t) * v + (t - ta) * b[i]) / (tb - ta) : v))
	const a1 = mix(p0, p1, t0, t1)
	const a2 = mix(p1, p2, t1, t2)
	const a3 = mix(p2, p3, t2, t3)
	const b1 = mix(a1, a2, t0, t2)
	const b2 = mix(a2, a3, t1, t3)
	return mix(b1, b2, t1, t2)
}

/** A cubic bezier from `a` to `d`, pulled by the handles `b` and `c`, `u` of the way */
const bezier = (a: number, b: number, c: number, d: number, u: number) => {
	const v = 1 - u
	return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d
}

/**
 * A pose along a line through several, `t` of the way (0 at the first, 1 at the last): straight from each to the next
 * (`linear`), or a smooth curve through them all (`smooth`, Catmull-Rom). Time is shared out by the distance between
 * the ground points, so a long leg takes longer; with `bezier` the poses' handles are not known here and it is
 * `smooth`. A move of a script's through several poses (`cut.shot([a, b, c])`)
 *
 * @internal
 */
export function alongPath(poses: readonly CameraShot[], t: number, path: CameraPath = 'smooth'): CameraShot {
	if (!poses.length) throw new Error('a path needs a pose')
	if (poses.length === 1) return tidy(poses[0])
	const keys = unwound(poses)
	const lengths = keys.slice(1).map((pose, i) => Math.hypot(pose.x - keys[i].x, pose.z - keys[i].z) || 1e-6)
	const total = lengths.reduce((sum, length) => sum + length, 0)
	let along = Math.min(Math.max(t, 0), 1) * total
	let i = 0
	while (i < lengths.length - 1 && along > lengths[i]) along -= lengths[i++]
	const u = along / lengths[i]
	if (path === 'linear') return between(keys[i], keys[i + 1], u)
	const v = keys.map(toVector)
	return fromVector(catmullRom(v[Math.max(i - 1, 0)], v[i], v[i + 1], v[Math.min(i + 2, v.length - 1)], u))
}

/**
 * The line a rail runs: how long it is, and where on it the camera is that has gone `distance` along it, facing the
 * way it goes. A path of the map as it is drawn (`Path`), or a curve through its points (`SmoothRail`)
 *
 * @internal
 */
export interface RailLine {
	readonly length: number
	at(distance: number): { x: number; z: number; facing: number }
}

/** How many pieces each stretch of a rail's line is measured in: what a distance along it is found by */
const PIECES = 24

/**
 * A stretch of a rail's line: straight from `a` to `b`, or a bend from `a` to `b` pulled by `corner` (a quadratic
 * bezier, which leaves `a` towards the corner and comes into `b` from it)
 */
interface Stretch {
	a: Vec2
	b: Vec2
	corner?: Vec2
}

/** The point of a stretch `u` of the way along it (0..1) */
function stretchAt({ a, b, corner }: Stretch, u: number): Vec2 {
	if (!corner) return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }
	const v = 1 - u
	return { x: v * v * a.x + 2 * v * u * corner.x + u * u * b.x, z: v * v * a.z + 2 * v * u * corner.z + u * u * b.z }
}

/** The part of a stretch from `u0` to `u1` of the way along it, a stretch of its own (a bend's by its blossom) */
function stretchPart(stretch: Stretch, u0: number, u1: number): Stretch {
	const { a, b, corner } = stretch
	if (!corner) return { a: stretchAt(stretch, u0), b: stretchAt(stretch, u1) }
	const blossom = (s: number, t: number) => ({
		x: (1 - s) * (1 - t) * a.x + ((1 - s) * t + s * (1 - t)) * corner.x + s * t * b.x,
		z: (1 - s) * (1 - t) * a.z + ((1 - s) * t + s * (1 - t)) * corner.z + s * t * b.z
	})
	return { a: blossom(u0, u0), corner: blossom(u0, u1), b: blossom(u1, u1) }
}

/**
 * A path's line as stretches: straight from point to point (`turn` false), or with its bends rounded, straight along
 * each leg and at each of its points a bend that starts turning `turn` units before it and ends `turn` units after (no
 * more than half of either leg there, as far as they allow when none is said). The bends keep inside the path's
 * corners, and leave each straight along it
 */
function stretchesOf(points: readonly Vec2[], turn: number | false | undefined): Stretch[] {
	const p = points.filter((point, i) => i === 0 || point.x !== points[i - 1].x || point.z !== points[i - 1].z)
	if (p.length < 2) return [{ a: p[0], b: p[0] }]
	if (turn === false) return p.slice(1).map((b, i) => ({ a: p[i], b }))
	const toward = (from: Vec2, to: Vec2, by: number) => {
		const length = Math.hypot(to.x - from.x, to.z - from.z)
		return { x: from.x + ((to.x - from.x) * by) / length, z: from.z + ((to.z - from.z) * by) / length }
	}
	const out: Stretch[] = []
	let last = p[0]
	for (let i = 1; i < p.length - 1; i++) {
		const before = p[i - 1]
		const corner = p[i]
		const after = p[i + 1]
		const reach = Math.min(
			turn ?? Infinity,
			Math.hypot(corner.x - before.x, corner.z - before.z) / 2,
			Math.hypot(after.x - corner.x, after.z - corner.z) / 2
		)
		if (!(reach > 0)) continue
		const into = toward(corner, before, reach)
		const leave = toward(corner, after, reach)
		if (into.x !== last.x || into.z !== last.z) out.push({ a: last, b: into })
		out.push({ a: into, b: leave, corner })
		last = leave
	}
	const end = p[p.length - 1]
	if (end.x !== last.x || end.z !== last.z || !out.length) out.push({ a: last, b: end })
	return out
}

/**
 * A rail's line made of stretches (`stretchesOf`). A distance along it is found from its length measured stretch by
 * stretch, so the camera goes as fast on a bend as on a straight; the way it faces is the line's own there
 */
class StretchedLine implements RailLine {
	/** How far along it each piece's start is, and its end's */
	private readonly along: number[] = [0]
	readonly length: number

	constructor(readonly stretches: readonly Stretch[]) {
		let previous = stretches[0].a
		for (let i = 1; i <= stretches.length * PIECES; i++) {
			const point = this.point(i / PIECES)
			this.along.push(this.along[i - 1] + Math.hypot(point.x - previous.x, point.z - previous.z))
			previous = point
		}
		this.length = this.along[this.along.length - 1]
	}

	/** Its point `s` stretches along (0 its start, the number of stretches its end) */
	private point(s: number): Vec2 {
		const stretch = Math.min(Math.max(Math.floor(s), 0), this.stretches.length - 1)
		return stretchAt(this.stretches[stretch], Math.min(Math.max(s - stretch, 0), 1))
	}

	/** How far along the line the start of a stretch is */
	startOf(stretch: number): number {
		return this.along[stretch * PIECES]
	}

	/** Where `distance` along the line is, in stretches: which, and how far along it (0..1) */
	locate(distance: number): { stretch: number; u: number } {
		const { along } = this
		const d = Math.min(Math.max(distance, 0), this.length)
		// the piece it is on
		let lo = 0
		let hi = along.length - 1
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1
			if (along[mid] <= d) lo = mid
			else hi = mid
		}
		const piece = along[hi] - along[lo]
		const s = (lo + (piece > 0 ? (d - along[lo]) / piece : 0)) / PIECES
		const stretch = Math.min(Math.floor(s), this.stretches.length - 1)
		return { stretch, u: Math.min(s - stretch, 1) }
	}

	at(distance: number): { x: number; z: number; facing: number } {
		const { stretch, u } = this.locate(distance)
		const s = stretch + u
		const { x, z } = this.point(s)
		// the way it goes there: a hair each side
		const ahead = this.point(Math.min(s + 1e-3, this.stretches.length))
		const behind = this.point(Math.max(s - 1e-3, 0))
		const dx = ahead.x - behind.x
		const dz = ahead.z - behind.z
		return { x, z, facing: dx || dz ? Math.atan2(dx, dz) : 0 }
	}
}

/** The lines made of the maps' points, kept: a rail is sampled every frame, and a line's lengths are worked out once */
const LINES_OF = new WeakMap<readonly Vec2[], Map<string, RailLine>>()

/**
 * The line a rail runs through a path's points: straight from each to the next, or with its bends rounded (`smooth`:
 * as wide as the legs allow when true, within so many units of each point when a number)
 *
 * @internal
 */
export function railLine(points: readonly Vec2[], smooth: boolean | number = false): RailLine {
	let kept = LINES_OF.get(points)
	if (!kept) LINES_OF.set(points, (kept = new Map()))
	const which = String(smooth)
	let line = kept.get(which)
	if (!line) {
		line = smooth === false || points.length < 2 ? new Path(points, 1) : new StretchedLine(stretchesOf(points, smooth === true ? undefined : smooth))
		kept.set(which, line)
	}
	return line
}

/**
 * How a path is made into keys of the camera lane (`cameraKeysFromPath`): from `at` for `seconds` (0 and 4 when left
 * out), from `from` to `to` of the path's length (0 its start, 1 its end; `from` past `to` runs it backwards), at the
 * pose's distance and pitch (the lens, the roll, the height and the point looked at too, when said), facing the way it
 * goes (`along`, when left out) or a yaw; its bends rounded as a smooth rail's are (`smooth`: as wide as the legs allow
 * when true, which it is when left out; within so many units of each point when a number; false for a key at each
 * point, facing between the legs there). `ease` spreads the keys in time as the run would be eased, slower where it
 * is; steady when left out
 *
 * @beta
 */
export interface PathKeysOptions extends Omit<CameraShot, 'x' | 'z' | 'yaw'> {
	/** The moment the first key is at, in seconds; 0 when left out */
	at?: number
	/** Seconds the run takes; 4 when left out */
	seconds?: number
	/** Where on the path's length the run starts, 0 its start to 1 its end; past `to` runs it backwards */
	from?: number
	/** Where on the path's length the run ends, 0 to 1 */
	to?: number
	/** The heading in radians, or `'along'` to face the way the path goes, which is the way when left out */
	yaw?: number | 'along'
	/** Rounds the bends: true (the default) as wide as the legs allow, a number within so many units of each point, false for a key at each point */
	smooth?: boolean | number
	/** The curve the keys are spread in time by, slower where it is; steady when left out */
	ease?: Ease
}

/**
 * Keys of the camera lane along a path of the map: where a rail of it would take the camera, as keys a designer
 * changes one by one (a key's distance, its lens, where it is, its time, a bend's handles). A key where each straight
 * of the path starts and ends, and where each bend does, a bend a bezier between its two keys (with its handles, as
 * the rail rounds it); timed by the distance along the path, so the camera goes at one speed (or as `ease` has it).
 * The keys are the lane's as they are: put them in a lane's items, or after another key (the first is reached from
 * the key before it as a key is, along its `path` and `ease`, which it leaves to the lane: set them on it)
 *
 * @beta
 */
export function cameraKeysFromPath(points: readonly Vec2[], options: PathKeysOptions): CameraKey[] {
	if (!points.length) return []
	const { at = 0, seconds = 4, yaw = 'along', smooth = true, ease, from: start = 0, to: end = 1 } = options
	// backwards: the same line, from the path's other end
	const backwards = start > end
	const route = backwards ? [...points].reverse() : points
	const from = Math.min(Math.max(backwards ? 1 - start : start, 0), 1)
	const to = Math.min(Math.max(backwards ? 1 - end : end, 0), 1)
	const line = new StretchedLine(stretchesOf(route, smooth === false ? false : smooth === true ? undefined : smooth))
	const first = line.locate(from * line.length)
	const last = line.locate(to * line.length)
	// the stretches the run goes over, each cut to the part of it the run takes, with how far along the line it ends
	const parts: { stretch: Stretch; end: number }[] = []
	for (let i = first.stretch; i <= last.stretch; i++) {
		const u0 = i === first.stretch ? first.u : 0
		const u1 = i === last.stretch ? last.u : 1
		const endsAt = i === last.stretch ? to * line.length : line.startOf(i + 1)
		if (u1 - u0 > 1e-9) parts.push({ stretch: stretchPart(line.stretches[i], u0, u1), end: endsAt })
	}
	const startsAt = from * line.length
	const total = (parts.at(-1)?.end ?? startsAt) - startsAt
	// the time a key is at: its share of the distance, where the ease is that far along
	const timeOf = (distance: number) => {
		const share = total > 0 ? (distance - startsAt) / total : 0
		if (!ease) return at + share * seconds
		let lo = 0
		let hi = 1
		for (let i = 0; i < 40; i++) {
			const mid = (lo + hi) / 2
			if (ease(mid) < share) lo = mid
			else hi = mid
		}
		return at + ((lo + hi) / 2) * seconds
	}
	const heading = (from: Vec2, to: Vec2) => {
		const length = Math.hypot(to.x - from.x, to.z - from.z)
		return length > 0 ? { x: (to.x - from.x) / length, z: (to.z - from.z) / length } : undefined
	}
	// the way the line goes leaving a stretch's start, and coming into its end
	const leaving = ({ a, b, corner }: Stretch) => heading(a, corner ?? b)
	const arriving = ({ a, b, corner }: Stretch) => heading(corner ?? a, b)
	const facingOf = (into: Vec2 | undefined, out: Vec2 | undefined) => {
		const x = (into?.x ?? 0) + (out?.x ?? 0)
		const z = (into?.z ?? 0) + (out?.z ?? 0)
		// turning back on itself: the way it goes on
		if (Math.hypot(x, z) < 1e-9) return out ? Math.atan2(out.x, out.z) : into ? Math.atan2(into.x, into.z) : 0
		return Math.atan2(x, z)
	}
	const { distance, pitch, fov, roll, height, lookAt } = options
	const keyAt = (point: Vec2, time: number, facing: number): CameraKey => {
		const value: CameraShot = { x: tidyNumber(point.x), z: tidyNumber(point.z), distance, yaw: yaw === 'along' ? tidyNumber(facing) : yaw, pitch }
		if (fov !== undefined) value.fov = fov
		if (roll !== undefined) value.roll = roll
		if (height !== undefined) value.height = height
		if (lookAt) value.lookAt = { ...lookAt }
		return { at: Math.round(time * 1000) / 1000, value }
	}
	if (!parts.length) return [keyAt(line.at(startsAt), at, line.at(startsAt).facing)]
	const keys = [keyAt(parts[0].stretch.a, at, facingOf(undefined, leaving(parts[0].stretch)))]
	parts.forEach(({ stretch, end }, i) => {
		const next = parts[i + 1]?.stretch
		const key = keyAt(stretch.b, timeOf(end), facingOf(arriving(stretch), next && leaving(next)))
		if (stretch.corner) {
			// a quadratic's bezier of three: its handles two thirds of the way to the corner
			const before = keys[keys.length - 1]
			const handle = (from: Vec2) => ({
				x: tidyNumber(((stretch.corner!.x - from.x) * 2) / 3),
				z: tidyNumber(((stretch.corner!.z - from.z) * 2) / 3)
			})
			before.handles = { ...before.handles, out: handle(stretch.a) }
			key.handles = { in: handle(stretch.b) }
			key.path = 'bezier'
		}
		keys.push(key)
	})
	return keys
}

/** A number kept to whole thousandths, so that a file reads `12.5`, not `12.500000000000002` */
const tidyNumber = (n: number) => Math.round(n * 1000) / 1000

/** A key of the lane with its value found: a shot, or a rail with its path's points */
interface Resolved {
	at: number
	ease: Ease
	path: CameraPath
	handles?: { in?: Vec2; out?: Vec2 }
	hold: boolean
	pose: CameraShot
	rail?: { path: RailLine; from: number; to: number; yaw: number | 'along' }
}

/** A key's value as a shot: a view found by its name, or the shot itself; nothing for a view the map has not, or no shot */
function shotOf(value: unknown, view: (name: string) => CameraShot | undefined): CameraShot | undefined {
	if (!isObject(value)) return undefined
	if (typeof value.view === 'string') return view(value.view)
	const { x, z, distance, yaw, pitch } = value as Partial<CameraShot>
	if (![x, z, distance, yaw, pitch].every((n) => typeof n === 'number')) return undefined
	const shot: CameraShot = { x: x!, z: z!, distance: distance!, yaw: yaw!, pitch: pitch! }
	if (typeof value.fov === 'number') shot.fov = value.fov
	if (typeof value.roll === 'number') shot.roll = value.roll
	if (typeof value.height === 'number') shot.height = value.height
	if (isObject(value.lookAt)) shot.lookAt = value.lookAt as ShotLookAt
	return shot
}

/** Where a rail is: the path's point `fraction` of its length along, facing the way it goes */
function onRail(rail: NonNullable<Resolved['rail']>, fraction: number, value: CameraShot): CameraShot {
	const spot = rail.path.at(fraction * rail.path.length)
	return tidy({ ...value, x: spot.x, z: spot.z, yaw: rail.yaw === 'along' ? spot.facing : rail.yaw })
}

/**
 * Where the camera is at a moment of a camera lane: between the keys around it, along the line and the curve the key
 * being reached names (`path`, `ease`; straight when it names none); held at a key that `hold`s; along a path of the
 * map after a rail key; at the first before it, the last after. Keys whose view the map has not, or whose rail it has
 * not, are passed over. `eases` are the curves a key may name (the client's own when left out); `path` finds a path of
 * the map by its name
 *
 * @beta
 */
export function cameraPoseAt(
	items: readonly LaneItem[],
	at: number,
	view: (name: string) => CameraShot | undefined,
	options: { eases?: EaseRegistry; path?: (name: string) => readonly Vec2[] | undefined } = {}
): CameraShot | undefined {
	const keys: Resolved[] = []
	for (const item of items) {
		if (!('value' in item)) continue
		const key = item as CameraKey
		const ease = options.eases?.of(key.ease) ?? easeNamed(key.ease)
		const value = key.value as Record<string, unknown>
		if (isObject(value) && typeof value.rail === 'string') {
			const points = options.path?.(value.rail)
			if (!points?.length || typeof value.distance !== 'number' || typeof value.pitch !== 'number') continue
			const path = railLine(points, value.smooth === true || typeof value.smooth === 'number' ? value.smooth : false)
			const yaw: number | 'along' = value.yaw === 'along' ? 'along' : typeof value.yaw === 'number' ? value.yaw : 0
			const rail = { path, from: typeof value.from === 'number' ? value.from : 0, to: typeof value.to === 'number' ? value.to : 1, yaw }
			const base = shotOf({ ...value, x: 0, z: 0, yaw: 0 }, view)!
			keys.push({ at: key.at, ease, path: key.path ?? 'linear', handles: key.handles, hold: !!key.hold, pose: onRail(rail, rail.from, base), rail })
			continue
		}
		const pose = shotOf(value, view)
		if (pose) keys.push({ at: key.at, ease, path: key.path ?? 'linear', handles: key.handles, hold: !!key.hold, pose })
	}
	keys.sort((a, b) => a.at - b.at)
	if (!keys.length) return undefined
	if (at <= keys[0].at) return tidy(keys[0].pose)
	for (let i = 1; i < keys.length; i++) {
		if (at > keys[i].at) continue
		const from = keys[i - 1]
		const to = keys[i]
		const u = to.at > from.at ? to.ease((at - from.at) / (to.at - from.at)) : 1
		// at a key, the key itself: a curve's arithmetic is not asked to land on it exactly
		if (u >= 1) return tidy(to.pose)
		if (u <= 0) return tidy(from.pose)
		// a held key stays as it is until the next: a cut there
		if (from.hold) return tidy(from.pose)
		// a rail runs its path, whatever the next key is
		if (from.rail) return onRail(from.rail, from.rail.from + (from.rail.to - from.rail.from) * u, from.pose)
		if (to.path === 'smooth') {
			const around = unwound([keys[Math.max(i - 2, 0)].pose, from.pose, to.pose, keys[Math.min(i + 1, keys.length - 1)].pose])
			return fromVector(catmullRom(toVector(around[0]), toVector(around[1]), toVector(around[2]), toVector(around[3]), u))
		}
		if (to.path === 'bezier') {
			const out = from.handles?.out ?? { x: 0, z: 0 }
			const into = to.handles?.in ?? { x: 0, z: 0 }
			const pose = between(from.pose, to.pose, u)
			pose.x = bezier(from.pose.x, from.pose.x + out.x, to.pose.x + into.x, to.pose.x, u)
			pose.z = bezier(from.pose.z, from.pose.z + out.z, to.pose.z + into.z, to.pose.z, u)
			return pose
		}
		return between(from.pose, to.pose, u)
	}
	return tidy(keys[keys.length - 1].pose)
}

/**
 * The sampler by the name the plan gives it: see `cameraPoseAt`
 *
 * @internal
 */
export const sampleCamera = cameraPoseAt

/** The curve a key names where no registry is given: the client's own by name, straight for one not known */
const easeNamed = (name: string | undefined): Ease => (name && name in curves ? curves[name as keyof typeof curves] : curves.linear)

const PATHS: readonly CameraPath[] = ['linear', 'smooth', 'bezier']

/** A shot's fields of the file, checked (`what` names it in the error) */
function readShot(value: Record<string, unknown>, what: string, ground: boolean): Omit<CameraShot, 'x' | 'z' | 'yaw'> & Partial<CameraShot> {
	const out: Partial<CameraShot> & Omit<CameraShot, 'x' | 'z' | 'yaw'> = { distance: 0, pitch: 0 }
	if (ground) {
		out.x = number(value.x, `${what}.x`)
		out.z = number(value.z, `${what}.z`)
	}
	out.distance = number(value.distance, `${what}.distance`)
	if (ground) out.yaw = number(value.yaw, `${what}.yaw`)
	out.pitch = number(value.pitch, `${what}.pitch`)
	if (value.fov !== undefined) {
		const fov = number(value.fov, `${what}.fov`)
		if (fov <= 0 || fov >= 180) throw new Error(`${what}.fov is degrees, between 0 and 180`)
		out.fov = fov
	}
	if (value.roll !== undefined) out.roll = number(value.roll, `${what}.roll`)
	if (value.height !== undefined) out.height = number(value.height, `${what}.height`)
	if (value.lookAt !== undefined) {
		const look = value.lookAt
		if (!isObject(look)) throw new Error(`${what}.lookAt is a point { x, z, y? } or a unit { unit }`)
		if (typeof look.unit === 'string') out.lookAt = { unit: look.unit }
		else {
			out.lookAt = { x: number(look.x, `${what}.lookAt.x`), z: number(look.z, `${what}.lookAt.z`) }
			if (look.y !== undefined) out.lookAt.y = number(look.y, `${what}.lookAt.y`)
		}
	}
	return out
}

/**
 * The camera as it was going just before a key, carried on: its pose a hair before, and its speed over the tenth of a
 * second before that, so many seconds on. What a live transition's old shot is at a key of the lane
 */
function movingOn(cut: Cut, at: number): (seconds: number) => CinematicPose {
	const lane = cut.lane('camera').state.items as readonly CameraItem[] | undefined
	const sample = (t: number) =>
		lane && cameraPoseAt(lane, t, (name) => cut.stage.view(name), { eases: cut.eases, path: (name) => cut.stage.path(name) })
	const near = sample(at - 1e-3)
	const before = sample(at - 0.1)
	const now = cut.stage.camera.pose()
	if (!near || !before) return () => now
	const plain = (pose: CameraShot): CinematicPose => ({ ...pose, lookAt: pose.lookAt && 'unit' in pose.lookAt ? undefined : pose.lookAt })
	return (seconds) => {
		const k = seconds / (0.1 - 1e-3)
		return plain({
			...near,
			x: near.x + (near.x - before.x) * k,
			z: near.z + (near.z - before.z) * k,
			distance: near.distance + (near.distance - before.distance) * k,
			yaw: near.yaw + (near.yaw - before.yaw) * k,
			pitch: near.pitch + (near.pitch - before.pitch) * k
		})
	}
}

/** A clip of the camera lane's fields of the file, checked */
function readClip(item: Clip, what: string): CameraClip {
	const out: CameraClip = { ...item }
	const numberField = (key: keyof CameraClip) => {
		if (item[key] !== undefined) (out as Record<string, unknown>)[key] = number(item[key], `${what}.${String(key)}`)
	}
	if (item.follow !== undefined) {
		const follow = item.follow
		if (Array.isArray(follow)) out.follow = follow.map((name, i) => text(name, `${what}.follow[${i}]`))
		else out.follow = text(follow, `${what}.follow`)
		for (const key of ['distance', 'pitch', 'yaw', 'fov', 'lead', 'lag', 'deadzone'] as const) numberField(key)
		if (item.offset !== undefined) out.offset = point(item.offset, `${what}.offset`)
		if (item.keep !== undefined && item.keep !== 'yaw' && item.keep !== 'free') throw new Error(`${what}.keep is yaw or free`)
		if (item.fit !== undefined && typeof item.fit !== 'boolean') numberField('fit')
	} else if (item.handheld !== undefined) {
		numberField('handheld')
		numberField('speed')
	} else if (item.shake !== undefined) numberField('shake')
	else
		throw new Error(`${what} is a key of the camera { at, value }, or a clip that follows { follow }, is handheld { handheld } or shakes { shake }`)
	if ((out.follow !== undefined || out.handheld !== undefined) && item.for === undefined)
		throw new Error(`${what}.for: how long it lasts, in seconds`)
	return out
}

const isCameraKey = (item: CameraItem): item is CameraKey => 'value' in item
const following = (item: CameraItem) => !isCameraKey(item) && item.follow !== undefined
const handheld = (item: CameraItem) => !isCameraKey(item) && item.handheld !== undefined
const shaking = (item: CameraItem) => !isCameraKey(item) && item.shake !== undefined

export const cameraLane = defineLane<CameraItem>({
	kind: 'camera',
	name: 'Camera',
	length: (item) => ('value' in item ? undefined : (item as CameraClip).for),
	read(item, what) {
		if (!('value' in item)) return readClip(item as Clip, what)
		const value = item.value
		if (!isObject(value))
			throw new Error(`${what}.value is a shot { x, z, distance, yaw, pitch, fov?, roll?, height?, lookAt? }, a view { view } or a rail { rail }`)
		const key: CameraKey = { ...item, value: { view: '' } }
		if (item.path !== undefined) {
			if (!PATHS.includes(item.path as CameraPath)) throw new Error(`${what}.path is one of ${PATHS.join(', ')}`)
			key.path = item.path as CameraPath
		}
		if (item.hold !== undefined) key.hold = bool(item.hold, `${what}.hold`)
		if (item.transition !== undefined) {
			const transition = item.transition
			if (typeof transition === 'string') key.transition = transition
			else if (isObject(transition) && typeof transition.id === 'string') key.transition = { ...transition, id: transition.id }
			else throw new Error(`${what}.transition is a transition's id, or { id, seconds?, ... }`)
		}
		if (item.handles !== undefined) {
			if (!isObject(item.handles)) throw new Error(`${what}.handles is { in?: { x, z }, out?: { x, z } }`)
			key.handles = {}
			for (const side of ['in', 'out'] as const) {
				const handle = item.handles[side]
				if (handle === undefined) continue
				if (!isObject(handle)) throw new Error(`${what}.handles.${side} is a point { x, z }`)
				key.handles[side] = { x: number(handle.x, `${what}.handles.${side}.x`), z: number(handle.z, `${what}.handles.${side}.z`) }
			}
		}
		if (typeof value.view === 'string') key.value = { view: value.view }
		else if (typeof value.rail === 'string') {
			const rail: RailValue = { rail: value.rail, ...readShot(value, `${what}.value`, false) }
			if (value.from !== undefined) rail.from = number(value.from, `${what}.value.from`)
			if (value.to !== undefined) rail.to = number(value.to, `${what}.value.to`)
			if (value.yaw !== undefined) rail.yaw = value.yaw === 'along' ? 'along' : number(value.yaw, `${what}.value.yaw`)
			if (value.smooth !== undefined) {
				if (typeof value.smooth === 'number' && value.smooth > 0) rail.smooth = value.smooth
				else if (typeof value.smooth === 'boolean') rail.smooth = value.smooth
				else throw new Error(`${what}.value.smooth is true, false, or the units each bend turns over (more than 0)`)
			}
			key.value = rail
		} else key.value = readShot(value, `${what}.value`, true) as CameraShot
		return key
	},
	// the camera is the lane's: what it followed or held by hand, it lets go of; its items kept for a live transition's old shot
	start: (cut: Cut, items) => {
		cut.follow(null)
		cut.handheld(null)
		cut.lane('camera').state.items = items
	},
	run(cut, item, from) {
		const clip = item as CameraClip
		if (clip.follow !== undefined) {
			const { follow, fit, at: _at, for: _for, ease: _ease, when: _when, ...rest } = clip
			const options = { ...rest, fit: typeof fit === 'number' ? { padding: fit } : fit, snap: from > 0 } as Parameters<Cut['follow']>[1]
			cut.follow(follow, options)
			return () => cut.follow(null)
		}
		if (clip.handheld !== undefined) {
			cut.handheld({ amount: clip.handheld, speed: clip.speed })
			return () => cut.handheld(null)
		}
		// a shake is a moment: not again for a seek into the middle of it
		if (clip.shake !== undefined && from === 0) cut.shake(clip.shake)
	},
	// a key reached is a shot: where the camera was going, it is (the hook `shot`); its transition plays from here
	reached: (cut, key) => {
		const { transition } = key as CameraKey
		if (transition) {
			const options = (typeof transition === 'string' ? {} : { ...transition }) as NonNullable<Parameters<Cut['transition']>[1]>
			// a live old shot goes on as it was moving towards this key
			if (options.source === 'live' && !options.old) options.old = movingOn(cut, key.at)
			const played = cut.transition(typeof transition === 'string' ? transition : transition.id, options)
			played.catch(() => {})
		}
		cut.emit('shot', { item: key })
	},
	sample(cut, items, t) {
		// a follow is the camera's while it lasts
		if (followAt(items, t)) return
		const pose = cameraPoseAt(items, t, (name) => cut.stage.view(name), { eases: cut.eases, path: (name) => cut.stage.path(name) })
		if (!pose) return
		// a unit looked at is where it is now
		const { lookAt } = pose
		if (lookAt && 'unit' in lookAt) {
			const id = cut.entity(lookAt.unit)
			const where = id === undefined ? undefined : cut.stage.where(id)
			cut.stage.camera.setPose({ ...pose, lookAt: where && { x: where.x, z: where.z } })
		} else cut.stage.camera.setPose({ ...pose, lookAt })
	},
	editor: {
		hint: 'Where the camera is: shots (where it looks, how far, which way, how steeply; the lens, the roll, what it looks at), eased from one to the next along a straight or a smooth path; a rail runs a path of the map, straight from point to point or smoothly round them. K keys it where the editor’s view looks',
		color: '#4f8fd6',
		icon: 'camera',
		fields: groupFields(
			[
				{ key: 'value', kind: 'camera', label: 'View', when: isCameraKey },
				{ key: 'ease', kind: 'ease', label: 'Ease', when: isCameraKey },
				{
					when: isCameraKey,
					key: 'path',
					kind: 'choice',
					label: 'Path',
					options: PATHS,
					hint: 'The line to this key: straight, a smooth curve through the keys around, a bezier with handles'
				},
				{ key: 'hold', kind: 'toggle', label: 'Hold', hint: 'Stays at this key until the next: a cut there', when: isCameraKey },
				{
					when: isCameraKey,
					key: 'transition',
					kind: 'choice',
					label: 'Transition',
					options: ['cut', 'fade', 'dissolve', 'wipe', 'iris', 'push', 'slide', 'blur', 'zoom', 'flash'],
					optional: true,
					hint: 'How the eye sees the cut to this key: a dissolve, a wipe, an iris on a unit, a fade through a colour; a hard cut when none'
				},
				// a clip: a follow, a hand-held stretch or a shake
				{ key: 'follow', kind: 'unit', label: 'Follows', hint: 'A unit by its name, kept in the picture', when: following },
				{ key: 'distance', kind: 'number', label: 'Distance', optional: true, when: following },
				{ key: 'pitch', kind: 'number', label: 'Pitch', hint: 'Radians down from level', optional: true, step: 0.05, when: following },
				{ key: 'lead', kind: 'number', label: 'Lead', hint: 'Seconds looked ahead along where it goes', optional: true, step: 0.1, when: following },
				{ key: 'lag', kind: 'number', label: 'Lag', hint: 'Seconds the camera takes to catch up', optional: true, step: 0.05, when: following },
				{
					key: 'deadzone',
					kind: 'number',
					label: 'Deadzone',
					hint: 'Ground it may wander in before the camera moves',
					optional: true,
					when: following
				},
				{ key: 'handheld', kind: 'number', label: 'Hand-held', hint: 'How far the camera wanders, as held by hand', step: 0.1, when: handheld },
				{ key: 'speed', kind: 'number', label: 'Speed', optional: true, step: 0.1, when: handheld },
				{ key: 'shake', kind: 'number', label: 'Shake', hint: 'How hard, at the clip’s start', step: 0.1, when: shaking },
				{ key: 'for', kind: 'seconds', label: 'For', when: (item) => !isCameraKey(item) }
			],
			{ Framing: ['distance', 'pitch'], Follow: ['lead', 'lag'], 'Hand-held': ['handheld', 'speed'] }
		),
		// a shot at a time, a follow, a hand that holds it, a shake: one of each at once
		slot: (item) => (isCameraKey(item) ? 'shot' : item.follow !== undefined ? 'follow' : item.handheld !== undefined ? 'handheld' : 'shake'),
		label: (item) => {
			if (!('value' in item)) {
				const clip = item as CameraClip
				if (clip.follow !== undefined) return `follow ${[clip.follow].flat().join(', ')}`
				if (clip.handheld !== undefined) return `handheld ${clip.handheld}`
				return `shake ${clip.shake}`
			}
			const { value } = item as CameraKey
			if ('view' in value) return value.view
			if ('rail' in value) return `rail ${value.rail}${value.smooth ? ' · smooth' : ''}`
			const extras = [value.fov !== undefined && `${value.fov.toFixed(0)}°`, value.roll && 'roll', value.lookAt && 'look'].filter(Boolean)
			return `${value.x.toFixed(0)}, ${value.z.toFixed(0)}${extras.length ? ` · ${extras.join(' ')}` : ''}`
		}
	}
})
