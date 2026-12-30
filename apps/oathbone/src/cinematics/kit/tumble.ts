/**
 * How small things tumble (`loose.ts` has them in a film): rigid bodies over uneven ground, worked out step by small step and written down, the same every
 * time. A thing is a few balls that hold together, each of which can touch the ground or another thing: that a skull rocks on its jaw, a helmet on its rim and
 * a bone rolls along its length comes of where its balls are (`SHAPES`), and is not said anywhere
 */
import type { Vec2 } from '@v12-engine/engine'
import { chance, clamp } from './sums'

type Triple = readonly [x: number, y: number, z: number]
export type LooseKind = 'skull' | 'cranium' | 'bone' | 'helmet'

export interface LooseThing {
	kind: LooseKind
	at: Vec2
	/** How large, times as it was made: 1 when left out */
	size?: number
	/** Which way it lies at first, in radians: any, when left out */
	turned?: number
}

/** Something that moves among them and gives way to nothing: a ball, or with `to` all there is between two places. `h`: its middle over the ground, `r` when left out */
export interface Push extends Vec2 {
	r: number
	h?: number
	to?: Vec2 & { h?: number }
}
export type Pusher = (world: number) => Push | undefined

export interface Burst {
	/** The world's second, and where */
	at: number
	place: Vec2
	/** Metres a second it throws what is nearest, and how far off nothing is felt of it */
	force: number
	radius: number
}

/** That one of them hit the ground, another, or was hit: the world's second, where, how fast (metres a second) */
export interface Knock extends Vec2 {
	at: number
	thing: number
	speed: number
}

interface Shape {
	/** The balls it touches with: where from its middle (its face to +z, as its model is), how large */
	balls: readonly (readonly [...Triple, r: number])[]
	mass: number
	/** How hard it is to turn about its own x, y and z, for each kilogram: the square of a length */
	inertia: Triple
}
const RIM = [0, 60, 120, 180, 240, 300].map((degrees) => (degrees * Math.PI) / 180)
const SHAPES: Record<LooseKind, Shape> = {
	// the crown of it, the face, the chin and the corners of the jaw
	skull: {
		balls: [
			[0, 0.047, -0.028, 0.078],
			[0, 0.04, 0.018, 0.071],
			[0, -0.035, 0.07, 0.036],
			[0, -0.105, 0.088, 0.017],
			[0.058, -0.075, 0.012, 0.018],
			[-0.058, -0.075, 0.012, 0.018]
		],
		mass: 1,
		inertia: [0.0058, 0.0046, 0.0044]
	},
	// one without its jaw
	cranium: {
		balls: [
			[0, 0.024, -0.028, 0.078],
			[0, 0.018, 0.018, 0.071],
			[0, -0.058, 0.07, 0.038],
			[0.05, -0.052, -0.012, 0.024],
			[-0.05, -0.052, -0.012, 0.024]
		],
		mass: 0.8,
		inertia: [0.0052, 0.0046, 0.004]
	},
	bone: {
		balls: [
			[0.014, 0, 0.212, 0.027],
			[-0.014, 0, 0.212, 0.025],
			[0, 0, 0.1, 0.015],
			[0, 0, 0, 0.0145],
			[0, 0, -0.1, 0.015],
			[0.018, 0, -0.208, 0.025],
			[-0.018, 0, -0.208, 0.025]
		],
		mass: 0.6,
		inertia: [0.021, 0.021, 0.0011]
	},
	helmet: {
		balls: [[0, 0.02, 0, 0.1], [0, 0.0, 0, 0.112], ...RIM.map((at) => [Math.sin(at) * 0.105, -0.1, Math.cos(at) * 0.115, 0.018] as const)],
		mass: 2,
		inertia: [0.0095, 0.01, 0.0095]
	}
}

const STEP = 1 / 120
const GRAVITY = 9.8
/** How much the ground holds what slides on it; how much of its speed a thing keeps as it bounces: mud, and bone */
const GRIP = 0.62
const BOUNCE = 0.22
/** The share of its going and its turning the mud takes in a second from what touches it */
const MUD: readonly [number, number] = [1.1, 3.4]
/** Slower than this for so long, it lies: nothing is reckoned of it until something touches it */
const STILL = { speed: 0.09, turning: 0.8, seconds: 0.3 }
/** Nothing goes or turns faster than this */
const FASTEST = 9
const SPINS = 26
/** Seconds they are given to find how they lie, before anything happens */
const SETTLES = 6

/** Where a thing was at the seconds it moved: its middle, and its turn (a quaternion) */
interface Track {
	times: number[]
	/** Seven numbers for each: x, y, z of its middle, x, y, z, w of its turn */
	poses: number[]
}

interface Body {
	shape: Shape
	size: number
	/** Its middle, how fast it goes; its turn, how fast it turns (about the world's axes) */
	p: [number, number, number]
	v: [number, number, number]
	q: [number, number, number, number]
	w: [number, number, number]
	/** Its balls as it is turned now, from its middle, and what turns the world's push into its spin: worked out again each step it is awake */
	balls: number[]
	spin: number[]
	/** As far as any of it is from its middle */
	reach: number
	still: number
	asleep: boolean
	touches: boolean
	knocked: number
	track: Track
}

/** One place two things (or a thing and what gives way to nothing) bear on each other, for a step */
interface Contact {
	a: Body
	b?: Body
	/** From the middle of each to there, and which way `a` is pushed */
	ra: Triple
	rb: Triple
	n: Triple
	/** How fast what gives way to nothing goes there */
	moves: Triple
	/** How much speed there has to be along `n` after it, and how much it takes to get that */
	wants: number
	eases: number
	grip: number
	pushed: number
}

const STANDS: Triple = [0, 0, 0]
/** (`Math.hypot` is many times slower, and this is asked millions of times) */
const lengthOf = (x: number, y: number, z = 0, w = 0) => Math.sqrt(x * x + y * y + z * z + w * w)
const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Triple, b: Triple): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const by = (m: readonly number[], v: Triple): [number, number, number] => [
	m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
	m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
	m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
]

/** The turn as nine numbers, row by row */
function matrixOf([x, y, z, w]: readonly number[]): number[] {
	return [
		1 - 2 * (y * y + z * z),
		2 * (x * y - z * w),
		2 * (x * z + y * w),
		2 * (x * y + z * w),
		1 - 2 * (x * x + z * z),
		2 * (y * z - x * w),
		2 * (x * z - y * w),
		2 * (y * z + x * w),
		1 - 2 * (x * x + y * y)
	]
}

/** Works out its balls and its spin for the way it is turned */
function turned(body: Body): void {
	const m = matrixOf(body.q)
	const { shape, size, balls, spin } = body
	shape.balls.forEach(([x, y, z], i) => {
		for (let row = 0; row < 3; row++) balls[i * 3 + row] = (m[row * 3] * x + m[row * 3 + 1] * y + m[row * 3 + 2] * z) * size
	})
	const k = shape.inertia.map((each) => 1 / (each * size * size * shape.mass))
	for (let row = 0; row < 3; row++)
		for (let column = 0; column < 3; column++)
			spin[row * 3 + column] =
				m[row * 3] * k[0] * m[column * 3] + m[row * 3 + 1] * k[1] * m[column * 3 + 1] + m[row * 3 + 2] * k[2] * m[column * 3 + 2]
}

const speedAt = (body: Body, r: Triple): Triple => {
	const [x, y, z] = cross(body.w, r)
	return [body.v[0] + x, body.v[1] + y, body.v[2] + z]
}
function shove(body: Body, r: Triple, n: Triple, much: number): void {
	const push: Triple = [n[0] * much, n[1] * much, n[2] * much]
	const spun = by(body.spin, cross(r, push))
	for (let i = 0; i < 3; i++) {
		body.v[i] += push[i] / body.shape.mass
		body.w[i] += spun[i]
	}
}
/** How lightly a thing gives way there, that way */
const gives = (body: Body, r: Triple, n: Triple) => 1 / body.shape.mass + dot(cross(by(body.spin, cross(r, n)), r), n)

function meet(contact: Contact): void {
	const { a, b, ra, rb, n, moves } = contact
	const against = (way: Triple) => {
		const [va, vb] = [speedAt(a, ra), b ? speedAt(b, rb) : moves]
		return (va[0] - vb[0]) * way[0] + (va[1] - vb[1]) * way[1] + (va[2] - vb[2]) * way[2]
	}
	const before = contact.pushed
	contact.pushed = Math.max(before + (contact.wants - against(n)) / contact.eases, 0)
	shove(a, ra, n, contact.pushed - before)
	if (b) shove(b, rb, n, before - contact.pushed)
	// what slides along it is held, as hard as it is pressed
	const [va, vb] = [speedAt(a, ra), b ? speedAt(b, rb) : moves]
	const slides = [va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]] as const
	const along = dot(slides, n)
	const side: Triple = [slides[0] - n[0] * along, slides[1] - n[1] * along, slides[2] - n[2] * along]
	const fast = lengthOf(...side)
	if (fast < 1e-5) return
	const way: Triple = [side[0] / fast, side[1] / fast, side[2] / fast]
	const holds = Math.min(fast / (gives(a, ra, way) + (b ? gives(b, rb, way) : 0)), contact.grip * contact.pushed * 0.5)
	shove(a, ra, way, -holds)
	if (b) shove(b, rb, way, holds)
}

export interface Tumble {
	things: readonly LooseThing[]
	/** How high the ground is */
	ground: (x: number, z: number) => number
	/** The world's seconds it is worked out for */
	from: number
	until: number
	pushers?: readonly Pusher[]
	bursts?: readonly Burst[]
}

export interface Tumbled {
	/** Where a thing is at a second of the world: x, y, z of its middle, and its turn, x, y, z, w. Into `out` */
	pose(thing: number, world: number, out?: number[]): number[]
	knocks: readonly Knock[]
}

/** Works it all out, step by step: the same every time */
export function tumble({ things, ground, from, until, pushers = [], bursts = [] }: Tumble): Tumbled {
	const knocks: Knock[] = []
	const bodies = things.map(({ kind, at, size = 1, turned: yaw = chance(at.x * 31 + at.z * 17) * 2 * Math.PI }, i): Body => {
		const shape = SHAPES[kind]
		const reach = Math.max(...shape.balls.map(([x, y, z, r]) => lengthOf(x, y, z) + r)) * size
		// (dropped from just over the ground, tipped any way, so that no two lie alike)
		const [tip, tipped] = kind === 'bone' ? [0, 0] : [(chance(i * 5 + 1) - 0.5) * 2.4, (chance(i * 5 + 2) - 0.5) * 2.4]
		const [cy, sy, cx, sx, cz, sz] = [yaw, tip, tipped].flatMap((angle) => [Math.cos(angle / 2), Math.sin(angle / 2)])
		const body: Body = {
			shape,
			size,
			p: [at.x, ground(at.x, at.z) + reach * (kind === 'bone' ? 0.3 : 1), at.z],
			v: [0, 0, 0],
			q: [cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz],
			w: [0, 0, 0],
			balls: [],
			spin: [],
			reach,
			still: 0,
			asleep: false,
			touches: false,
			knocked: -1,
			track: { times: [], poses: [] }
		}
		turned(body)
		return body
	})
	const widest = Math.max(0, ...bodies.map((body) => body.reach))
	const wake = (body: Body) => {
		body.asleep = false
		body.still = 0
	}

	/** What touches what in this step. `hard`: how fast it has to come to be thrown back, and to be heard */
	function contacts(world: number, pushed: { now: Push; h: number; end: Triple; moves: Triple }[]): Contact[] {
		const found: Contact[] = []
		const add = (a: Body, b: Body | undefined, ra: Triple, rb: Triple, n: Triple, moves: Triple, deep: number, grip: number) => {
			const [va, vb] = [speedAt(a, ra), b ? speedAt(b, rb) : moves]
			const comes = -((va[0] - vb[0]) * n[0] + (va[1] - vb[1]) * n[1] + (va[2] - vb[2]) * n[2])
			if (comes > 0.7 && world >= from && world - a.knocked > 0.08) {
				a.knocked = world
				knocks.push({ at: world, thing: bodies.indexOf(a), x: a.p[0] + ra[0], z: a.p[2] + ra[2], speed: comes })
			}
			const wants = Math.max(comes > 0.6 ? comes * BOUNCE : 0, Math.min(Math.max(deep - 0.002, 0) * 14, 1.2))
			found.push({ a, b, ra, rb, n, moves, wants, eases: gives(a, ra, n) + (b ? gives(b, rb, n) : 0), grip, pushed: 0 })
		}
		bodies.forEach((body, i) => {
			const { p, balls, shape, size } = body
			// what gives way to nothing
			for (const { now, h, end, moves } of pushed) {
				const near = (now.to ? lengthOf(end[0] - now.x, end[2] - now.z) : 0) + now.r + body.reach
				if (Math.abs(p[0] - now.x) > near || Math.abs(p[2] - now.z) > near) continue
				for (let ball = 0; ball < shape.balls.length; ball++) {
					const r: Triple = [balls[ball * 3], balls[ball * 3 + 1], balls[ball * 3 + 2]]
					const at: Triple = [p[0] + r[0], p[1] + r[1], p[2] + r[2]]
					const line: Triple = [end[0] - now.x, end[1] - h, end[2] - now.z]
					const long = dot(line, line)
					const t = long > 1e-9 ? clamp(dot([at[0] - now.x, at[1] - h, at[2] - now.z], line) / long) : 0
					const off: Triple = [at[0] - now.x - line[0] * t, at[1] - h - line[1] * t, at[2] - now.z - line[2] * t]
					const round = shape.balls[ball][3] * size
					const deep = now.r + round - lengthOf(...off)
					if (deep <= 0) continue
					// (what comes down on it shoves it aside, and never into the ground)
					const level = lengthOf(off[0], off[2])
					const lift = Math.max(off[1], 0) * 0.6
					const [x, z] = level > 1e-3 ? [off[0] / level, off[2] / level] : [Math.sin(i * 2.4), Math.cos(i * 2.4)]
					const flat = Math.max(level, 0.05)
					const all = lengthOf(flat, lift)
					const n: Triple = [(x * flat) / all, lift / all, (z * flat) / all]
					if (body.asleep) {
						if (deep < 0.004 && dot(moves, n) < 0.05) continue
						wake(body)
					}
					add(body, undefined, [r[0] - n[0] * round, r[1] - n[1] * round, r[2] - n[2] * round], STANDS, n, moves, deep, 0.35)
				}
			}
			if (body.asleep) return
			// the ground
			body.touches = false
			for (let ball = 0; ball < shape.balls.length; ball++) {
				const r: Triple = [balls[ball * 3], balls[ball * 3 + 1], balls[ball * 3 + 2]]
				const [x, z, round] = [p[0] + r[0], p[2] + r[2], shape.balls[ball][3] * size]
				const under = ground(x, z)
				if (p[1] + r[1] - round > under + 0.02) continue
				const [riseX, riseZ] = [(ground(x + 0.2, z) - under) / 0.2, (ground(x, z + 0.2) - under) / 0.2]
				const long = lengthOf(riseX, 1, riseZ)
				const n: Triple = [-riseX / long, 1 / long, -riseZ / long]
				const deep = round - (p[1] + r[1] - under) * n[1]
				if (deep <= -0.001) continue
				body.touches = true
				add(body, undefined, [r[0] - n[0] * round, r[1] - n[1] * round, r[2] - n[2] * round], STANDS, n, STANDS, deep, GRIP)
			}
			// the others
			for (let j = 0; j < bodies.length; j++) {
				const other = bodies[j]
				if (j === i || (j < i && !other.asleep)) continue
				const near = body.reach + other.reach
				if (Math.abs(p[0] - other.p[0]) > near || Math.abs(p[2] - other.p[2]) > near || Math.abs(p[1] - other.p[1]) > near) continue
				for (let one = 0; one < shape.balls.length; one++)
					for (let two = 0; two < other.shape.balls.length; two++) {
						const r: Triple = [balls[one * 3], balls[one * 3 + 1], balls[one * 3 + 2]]
						const s: Triple = [other.balls[two * 3], other.balls[two * 3 + 1], other.balls[two * 3 + 2]]
						const off: Triple = [p[0] + r[0] - other.p[0] - s[0], p[1] + r[1] - other.p[1] - s[1], p[2] + r[2] - other.p[2] - s[2]]
						const [a, b] = [shape.balls[one][3] * size, other.shape.balls[two][3] * other.size]
						const away = lengthOf(...off)
						if (away >= a + b || away < 1e-6) continue
						const n: Triple = [off[0] / away, off[1] / away, off[2] / away]
						if (other.asleep && dot(body.v, n) < -0.12) wake(other)
						add(
							body,
							other,
							[r[0] - n[0] * a, r[1] - n[1] * a, r[2] - n[2] * a],
							[s[0] + n[0] * b, s[1] + n[1] * b, s[2] + n[2] * b],
							n,
							STANDS,
							a + b - away,
							0.35
						)
					}
			}
		})
		return found
	}

	const bursting = [...bursts].sort((a, b) => a.at - b.at)
	let next = 0
	let before: (Push | undefined)[] = []
	const steps = Math.ceil((until - from + SETTLES) / STEP)
	for (let step = 0; step <= steps; step++) {
		const world = from - SETTLES + step * STEP
		const begun = world >= from - STEP / 2
		// ---- what moves among them, and how fast
		const pushed: { now: Push; h: number; end: Triple; moves: Triple }[] = []
		if (begun) {
			const now = pushers.map((pusher) => pusher(world))
			now.forEach((push, i) => {
				if (!push) return
				const near = push.r + widest + (push.to ? lengthOf(push.to.x - push.x, push.to.z - push.z) : 0)
				if (!bodies.some(({ p }) => Math.abs(p[0] - push.x) < near && Math.abs(p[2] - push.z) < near)) return
				const last = before[i]
				const h = ground(push.x, push.z) + (push.h ?? push.r)
				const end: Triple = push.to ? [push.to.x, ground(push.to.x, push.to.z) + (push.to.h ?? push.r), push.to.z] : [push.x, h, push.z]
				// (put elsewhere at once, it has not gone there)
				const [x, z] = last ? [(push.x - last.x) / STEP, (push.z - last.z) / STEP] : [0, 0]
				const fast = lengthOf(x, z)
				const share = fast > 60 ? 0 : Math.min(1, FASTEST / Math.max(fast, 1e-6))
				pushed.push({ now: push, h, end, moves: [x * share, 0, z * share] })
			})
			before = now
		}
		for (; next < bursting.length && bursting[next].at <= world; next++) {
			const { place, force, radius } = bursting[next]
			bodies.forEach((body, i) => {
				const [x, z] = [body.p[0] - place.x, body.p[2] - place.z]
				const away = lengthOf(x, z)
				if (away > radius) return
				const much = (force * (1 - away / radius)) / Math.sqrt(body.shape.mass)
				if (much < 0.15) return
				wake(body)
				const luck = chance(i * 13 + next * 7)
				body.v[0] += (x / (away || 1)) * much * 0.8
				body.v[1] += much * (0.45 + luck * 0.35)
				body.v[2] += (z / (away || 1)) * much * 0.8
				body.w[0] += (z / (away || 1)) * much * 2.2 + (luck - 0.5) * much * 2
				body.w[2] -= (x / (away || 1)) * much * 2.2 + (luck - 0.5) * much * 2
			})
		}
		// ---- pulled down, then held apart
		for (const body of bodies) if (!body.asleep) body.v[1] -= GRAVITY * STEP
		if (pushed.length || bodies.some((body) => !body.asleep)) {
			const found = contacts(world, pushed)
			for (let round = 0; round < 8; round++) for (const contact of found) if (!contact.a.asleep) meet(contact)
		}
		// ---- gone on, a step
		for (const body of bodies) {
			const { p, v, q, w, track } = body
			if (!body.asleep) {
				const [fast, spins] = [lengthOf(...v), lengthOf(...w)]
				// (what hardly rolls any more sticks)
				const sticks = 1 + 3 * clamp(1 - spins / 2)
				const [slower, calmer] = body.touches ? [Math.exp(-MUD[0] * STEP), Math.exp(-MUD[1] * sticks * STEP)] : [1, 1]
				const [go, turn] = [slower * Math.min(1, FASTEST / Math.max(fast, 1e-6)), calmer * Math.min(1, SPINS / Math.max(spins, 1e-6))]
				for (let i = 0; i < 3; i++) {
					v[i] *= go
					w[i] *= turn
					p[i] += v[i] * STEP
				}
				const [x, y, z, u] = q
				const half = STEP / 2
				q[0] += half * (w[0] * u + w[1] * z - w[2] * y)
				q[1] += half * (w[1] * u + w[2] * x - w[0] * z)
				q[2] += half * (w[2] * u + w[0] * y - w[1] * x)
				q[3] -= half * (w[0] * x + w[1] * y + w[2] * z)
				const long = lengthOf(...q)
				for (let i = 0; i < 4; i++) q[i] /= long
				turned(body)
				// (whatever pressed on it: it is never in the ground)
				let deep = 0
				body.shape.balls.forEach(([, , , r], i) => {
					deep = Math.max(deep, ground(p[0] + body.balls[i * 3], p[2] + body.balls[i * 3 + 2]) + r * body.size - p[1] - body.balls[i * 3 + 1])
				})
				if (deep > 0.012) p[1] += deep - 0.012
				body.still = body.touches && lengthOf(...v) < STILL.speed && lengthOf(...w) < STILL.turning ? body.still + STEP : 0
				if (body.still > STILL.seconds) {
					body.asleep = true
					v.fill(0)
					w.fill(0)
				}
			}
			// (written down at every other step it moves in; how it lies is written once)
			const { times, poses } = track
			if (!begun || (times.length && body.asleep && times[times.length - 1] > world - STEP * 1.5 && body.still === 0)) continue
			const last = poses.length - 7
			const moved =
				last < 0 ||
				p[0] !== poses[last] ||
				p[1] !== poses[last + 1] ||
				p[2] !== poses[last + 2] ||
				q[0] !== poses[last + 3] ||
				q[3] !== poses[last + 6]
			if (!moved || (times.length && !body.asleep && step % 2)) continue
			// (it lay until now: said again, so that it does not begin to move long before it is touched)
			if (times.length && world - times[times.length - 1] > STEP * 3) {
				times.push(world - STEP)
				poses.push(...poses.slice(last))
			}
			times.push(world)
			poses.push(...p, ...q)
		}
	}

	return {
		knocks,
		pose(thing, world, out = []) {
			const { times, poses } = bodies[thing].track
			let [low, high] = [0, times.length - 1]
			while (low < high) {
				const middle = (low + high + 1) >> 1
				if (times[middle] <= world) low = middle
				else high = middle - 1
			}
			const after = Math.min(low + 1, times.length - 1)
			const t = after === low ? 0 : clamp((world - times[low]) / (times[after] - times[low]))
			const [a, b] = [low * 7, after * 7]
			const same = poses[a + 3] * poses[b + 3] + poses[a + 4] * poses[b + 4] + poses[a + 5] * poses[b + 5] + poses[a + 6] * poses[b + 6] < 0 ? -1 : 1
			for (let i = 0; i < 7; i++) out[i] = poses[a + i] * (1 - t) + poses[b + i] * t * (i < 3 ? 1 : same)
			const long = lengthOf(out[3], out[4], out[5], out[6])
			for (let i = 3; i < 7; i++) out[i] /= long
			return out
		}
	}
}
