/**
 * Something heavy that hangs from chains, really hung: a rigid body with its weight and its turning, thrown, caught by its chains one after
 * another, swinging and coming to rest. Worked out once, step by small step, before the film is shown, and written down by the world's second:
 * so it is the same every time, in slow motion too, and can be sought into.
 *
 * A chain is its links: rigid pieces, each held by the next at the place where the two bear on each other, each a quarter turn from the one
 * before. A chain that is drawn straight holds what hangs from it: that is where it snaps taut (`snaps`: for a spark, a sound, a shaken lens).
 *
 * ```ts
 * const hung = hang({ seconds: 11, body: { mass: 60, size: [12.8, 1.7, 0.45], at: [0, 2, 26], speed: [0, 0, -40] }, chains, link: { pitch: 0.35 } })
 * hung.body(2.4, matrix) // where it is at that second
 * hung.links(2.4, matrices) // and every link
 * ```
 */
import { chance } from './sums'

export type Triple = readonly [number, number, number]

/** A chain: from an eye on the body to a pin that does not move, or comes to where it stays */
export interface ChainDef {
	/** Where on the body it takes hold, and which way it pulls there: the first link lies in the plane of that way and the body's depth */
	eye: Triple
	/** Where its far end is */
	pin: Triple
	/** How many links */
	links: number
}

export interface HangDef {
	/** How many seconds are worked out: it hangs on as it is after them */
	seconds: number
	body: {
		mass: number
		/** Its width, height and depth: how hard it is to turn */
		size: Triple
		/** Where its middle begins, how it is turned there (about x, y and z, in radians), how fast it goes and turns */
		at: Triple
		turned?: Triple
		speed?: Triple
		turning?: Triple
	}
	chains: readonly ChainDef[]
	/** A link: how long it is inside, from where the one before bears on it to where the next does. (What hangs is so heavy that their own weight is not felt by it) */
	link: { pitch: number }
	/**
	 * The pins come along at first, so far away from where they stay, until this second: chains thrown together with what hangs on them.
	 * `narrow`: how near the middle they are as they set out, as a share of how far out they stay, so that no chain is drawn on the way
	 */
	thrown?: { from: Triple; until: number; narrow?: number }
	/** How much of its speed a chain gives back as it snaps taut, 0 to 1: 0.2 when left out */
	bounce?: number
	/** How soon it comes to rest: the share of its speed the air and the links take in a second, of going and of turning */
	calms?: readonly [going: number, turning: number]
}

/** A chain drawn straight: when, which, where its eye is then, and how hard (the speed it stopped) */
export interface Snap {
	at: number
	chain: number
	place: Triple
	hard: number
}

const GRAVITY = 9.8
/** Steps a second, and how many of them are written down */
const STEPS = 720
const KEPT = 6
/** How often in a step the chains are gone through, each putting right what the others have moved */
const ROUNDS = 5

/** What hangs, worked out */
export class Hanging {
	/** How many links there are in all, chain after chain */
	readonly count: number
	private readonly rows: number

	constructor(
		private readonly def: HangDef,
		/** A row for each moment written down: the body's middle and turn, then of each chain its joints and how far each link is rolled */
		private readonly kept: Float32Array,
		private readonly wide: number,
		readonly snaps: readonly Snap[],
		/** The most any link was ever stretched, as a share of its length */
		readonly stretched: number
	) {
		this.count = def.chains.reduce((sum, chain) => sum + chain.links, 0)
		this.rows = kept.length / wide
	}

	private row(second: number): [from: number, to: number, share: number] {
		const at = Math.min(Math.max((second * STEPS) / KEPT, 0), this.rows - 1.001)
		const row = Math.floor(at)
		return [row * this.wide, (row + 1) * this.wide, at - row]
	}

	/** Where the body is at a second: a matrix of sixteen, column after column, into `out` from `first` */
	body(second: number, out: Float32Array, first = 0): void {
		const { kept } = this
		const [a, b, t] = this.row(second)
		const mixed = (i: number) => kept[a + i] + (kept[b + i] - kept[a + i]) * t
		const [x, y, z, w] = [mixed(3), mixed(4), mixed(5), mixed(6)]
		const long = Math.hypot(x, y, z, w)
		fromTurn(x / long, y / long, z / long, w / long, out, first)
		out[first + 12] = mixed(0)
		out[first + 13] = mixed(1)
		out[first + 14] = mixed(2)
	}

	/** Where every link is at a second, chain after chain from the body outwards: a matrix each, its length along x, flat in x and y */
	links(second: number, out: Float32Array): void {
		const { kept, def } = this
		const [a, b, t] = this.row(second)
		const mixed = (i: number) => kept[a + i] + (kept[b + i] - kept[a + i]) * t
		// the body's own depth: what the first link of each chain lies along
		const depth = [
			2 * (mixed(3) * mixed(5) + mixed(4) * mixed(6)),
			2 * (mixed(4) * mixed(5) - mixed(3) * mixed(6)),
			1 - 2 * (mixed(3) ** 2 + mixed(4) ** 2)
		]
		let from = 7
		let link = 0
		for (const { links } of def.chains) {
			const rolls = from + (links + 1) * 3
			let normal: number[] = []
			let before: number[] = []
			for (let i = 0; i < links; i++) {
				const p = from + i * 3
				const [x, y, z] = [mixed(p), mixed(p + 1), mixed(p + 2)]
				const way = [mixed(p + 3) - x, mixed(p + 4) - y, mixed(p + 5) - z]
				const long = Math.hypot(...way) || 1
				for (let k = 0; k < 3; k++) way[k] /= long
				if (!i) normal = cross(depth, way)
				else {
					// the way it faced, turned as its way turned
					const about = cross(before, way)
					const cos = before[0] * way[0] + before[1] * way[1] + before[2] * way[2]
					const along = (about[0] * normal[0] + about[1] * normal[1] + about[2] * normal[2]) / (1 + Math.max(cos, -0.99))
					const c = cross(about, normal)
					normal = normal.map((n, k) => n * cos + c[k] + about[k] * along)
				}
				const off = normal[0] * way[0] + normal[1] * way[1] + normal[2] * way[2]
				normal = normal.map((n, k) => n - way[k] * off)
				const size = Math.hypot(...normal) || 1
				for (let k = 0; k < 3; k++) normal[k] /= size
				before = way
				const roll = mixed(rolls + i) + (i % 2) * (Math.PI / 2)
				const side = cross(normal, way)
				const [cos, sin] = [Math.cos(roll), Math.sin(roll)]
				const at = link++ * 16
				for (let k = 0; k < 3; k++) {
					const [n, s] = [normal[k] * cos + side[k] * sin, side[k] * cos - normal[k] * sin]
					out[at + k] = way[k]
					out[at + 4 + k] = s
					out[at + 8 + k] = n
					out[at + 12 + k] = mixed(from + i * 3 + k) + (way[k] * long) / 2
				}
				out[at + 3] = out[at + 7] = out[at + 11] = 0
				out[at + 15] = 1
			}
			from = rolls + links
		}
	}

	/** How fast the body goes at a second, across, up and deep */
	speed(second: number): Triple {
		const { kept } = this
		const [a, b] = this.row(second)
		return [0, 1, 2].map((k) => ((kept[b + k] - kept[a + k]) * STEPS) / KEPT) as unknown as Triple
	}

	/** How far it is from hanging still at a second: the fastest any part of it goes */
	unrest(second: number): number {
		const { kept, wide } = this
		const [a, b] = this.row(second)
		let most = 0
		for (let i = 0; i < wide; i++) most = Math.max(most, (Math.abs(kept[b + i] - kept[a + i]) * STEPS) / KEPT)
		return most
	}
}

const cross = (a: readonly number[], b: readonly number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

function fromTurn(x: number, y: number, z: number, w: number, out: Float32Array | Float64Array, at: number): void {
	out[at] = 1 - 2 * (y * y + z * z)
	out[at + 1] = 2 * (x * y + z * w)
	out[at + 2] = 2 * (x * z - y * w)
	out[at + 3] = 0
	out[at + 4] = 2 * (x * y - z * w)
	out[at + 5] = 1 - 2 * (x * x + z * z)
	out[at + 6] = 2 * (y * z + x * w)
	out[at + 7] = 0
	out[at + 8] = 2 * (x * z + y * w)
	out[at + 9] = 2 * (y * z - x * w)
	out[at + 10] = 1 - 2 * (x * x + y * y)
	out[at + 11] = 0
	out[at + 15] = 1
}

/**
 * Works out how something hangs. Position by position (each step moves everything on as it goes, puts right what is too far apart, and takes the
 * speeds from where things have come to): what holds the body is each chain as a whole, which can be no longer than its links; the links between
 * follow it and the pin, falling and swinging between them
 */
export function hang(def: HangDef): Hanging {
	const { chains, link, bounce = 0.2, calms = [0.5, 0.9] } = def
	const { mass, size } = def.body
	const h = 1 / STEPS
	const total = Math.round(def.seconds * STEPS)
	const wide = 7 + chains.reduce((sum, { links }) => sum + (links + 1) * 3 + links, 0)
	const kept = new Float32Array((Math.floor(total / KEPT) + 1) * wide)
	const snaps: Snap[] = []
	let stretched = 0

	// the body: its middle, its speed, its turn (a quaternion), how fast it turns (in the world), and what it weighs against each
	const at = new Float64Array(def.body.at)
	const speed = new Float64Array(def.body.speed ?? [0, 0, 0])
	const turning = new Float64Array(def.body.turning ?? [0, 0, 0])
	const q = turnOf(def.body.turned ?? [0, 0, 0])
	const light = 1 / mass
	const free = [12 / (mass * (size[1] ** 2 + size[2] ** 2)), 12 / (mass * (size[0] ** 2 + size[2] ** 2)), 12 / (mass * (size[0] ** 2 + size[1] ** 2))]
	const m = new Float64Array(16)
	const [atBefore, qBefore] = [new Float64Array(3), new Float64Array(4)]
	fromTurn(q[0], q[1], q[2], q[3], m, 0)

	/** How easily the body turns under a push at an arm from its middle: the turn it takes, into `turned` */
	const turned = new Float64Array(3)
	const eases = (ax: number, ay: number, az: number) => {
		const x = (m[0] * ax + m[1] * ay + m[2] * az) * free[0]
		const y = (m[4] * ax + m[5] * ay + m[6] * az) * free[1]
		const z = (m[8] * ax + m[9] * ay + m[10] * az) * free[2]
		turned[0] = m[0] * x + m[4] * y + m[8] * z
		turned[1] = m[1] * x + m[5] * y + m[9] * z
		turned[2] = m[2] * x + m[6] * y + m[10] * z
	}
	const turnBy = (x: number, y: number, z: number) => {
		const [a, b, c, d] = q
		q[0] += 0.5 * (x * d + y * c - z * b)
		q[1] += 0.5 * (y * d + z * a - x * c)
		q[2] += 0.5 * (z * d + x * b - y * a)
		q[3] -= 0.5 * (x * a + y * b + z * c)
		const long = Math.hypot(q[0], q[1], q[2], q[3])
		for (let k = 0; k < 4; k++) q[k] /= long
	}
	/** Pushes the body by so much along a way at an arm from its middle */
	const push = (rx: number, ry: number, rz: number, x: number, y: number, z: number) => {
		at[0] += x * light
		at[1] += y * light
		at[2] += z * light
		eases(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x)
		turnBy(turned[0], turned[1], turned[2])
	}
	/** How much the body gives at an arm, pushed along a way (of length 1) */
	const gives = (rx: number, ry: number, rz: number, x: number, y: number, z: number) => {
		const [ax, ay, az] = [ry * z - rz * y, rz * x - rx * z, rx * y - ry * x]
		eases(ax, ay, az)
		return light + ax * turned[0] + ay * turned[1] + az * turned[2]
	}

	const pinned = (pin: Triple, second: number, k: number) => {
		if (!def.thrown || second >= def.thrown.until) return pin[k]
		const { from, until, narrow = 1 } = def.thrown
		return pin[k] + (from[k] + pin[k] * (narrow - 1)) * (1 - second / until)
	}
	const strands = chains.map(({ eye, pin, links }, index) => {
		const joints = new Float64Array((links + 1) * 3)
		const eyeAt = [0, 1, 2].map((k) => at[k] + m[k] * eye[0] + m[4 + k] * eye[1] + m[8 + k] * eye[2])
		// it begins as a loose line between its ends, no two alike
		for (let i = 0; i <= links; i++) {
			const t = i / links
			const loose = Math.sin(Math.PI * t)
			for (let k = 0; k < 3; k++) joints[i * 3 + k] = eyeAt[k] + (pinned(pin, 0, k) - eyeAt[k]) * t + loose * (chance(index * 7 + k + 3) - 0.5) * 1.4
		}
		return {
			eye,
			pin,
			links,
			joints,
			before: joints.slice(),
			speeds: new Float64Array((links + 1) * 3),
			// each link lies a little off its quarter turn, and swings about that as it is jerked
			lies: Float64Array.from({ length: links }, (_, i) => (i ? (chance(index * 131 + i * 17) - 0.5) * 0.42 : 0)),
			roll: new Float64Array(links),
			rolling: new Float64Array(links),
			long: links * link.pitch,
			taut: false
		}
	})
	for (const { roll, lies, joints, links } of strands) {
		roll.set(lies)
		for (let round = 0; round < 60; round++) even(joints, links, link.pitch)
	}

	const [keepGoing, keepTurning] = [Math.exp(-calms[0] * h), Math.exp(-calms[1] * h)]
	const keepLink = Math.exp(-1.1 * h)
	for (let step = 0; step <= total; step++) {
		const second = step * h
		if (step % KEPT === 0) {
			let to = (step / KEPT) * wide
			kept.set(at, to)
			kept.set(q, to + 3)
			to += 7
			for (const strand of strands) {
				kept.set(strand.joints, to)
				kept.set(strand.roll, to + strand.joints.length)
				to += strand.joints.length + strand.links
			}
		}

		// everything goes on as it goes
		atBefore.set(at)
		qBefore.set(q)
		speed[1] -= GRAVITY * h
		for (let k = 0; k < 3; k++) at[k] += speed[k] * h
		turnBy(turning[0] * h, turning[1] * h, turning[2] * h)
		fromTurn(q[0], q[1], q[2], q[3], m, 0)
		for (const { joints, before, speeds } of strands) {
			before.set(joints)
			for (let i = 0; i < joints.length; i += 3) {
				speeds[i + 1] -= GRAVITY * h
				joints[i] += speeds[i] * h
				joints[i + 1] += speeds[i + 1] * h
				joints[i + 2] += speeds[i + 2] * h
			}
		}

		// what is drawn straight holds the body
		for (let round = 0; round < ROUNDS; round++)
			for (let c = 0; c < strands.length; c++) {
				const strand = strands[c]
				const { eye, pin } = strand
				const [rx, ry, rz] = [
					m[0] * eye[0] + m[4] * eye[1] + m[8] * eye[2],
					m[1] * eye[0] + m[5] * eye[1] + m[9] * eye[2],
					m[2] * eye[0] + m[6] * eye[1] + m[10] * eye[2]
				]
				let [x, y, z] = [pinned(pin, second + h, 0) - at[0] - rx, pinned(pin, second + h, 1) - at[1] - ry, pinned(pin, second + h, 2) - at[2] - rz]
				const far = Math.hypot(x, y, z)
				if (far > strand.long) {
					;[x, y, z] = [x / far, y / far, z / far]
					const hard = (far - strand.long) / h
					const snapping = !strand.taut && hard > 0.6
					// (as it snaps taut it gives a little of the speed back)
					const much = ((far - strand.long) * (snapping ? 1 + bounce : 1)) / gives(rx, ry, rz, x, y, z)
					push(rx, ry, rz, x * much, y * much, z * much)
					fromTurn(q[0], q[1], q[2], q[3], m, 0)
					if (snapping) snaps.push({ at: second, chain: c, place: [at[0] + rx, at[1] + ry, at[2] + rz], hard })
					strand.taut = true
				} else if (far < strand.long * 0.985) strand.taut = false
			}

		// and its links go between the eye and the pin
		for (const { eye, pin, joints, links } of strands) {
			for (let k = 0; k < 3; k++) {
				joints[k] = at[k] + m[k] * eye[0] + m[4 + k] * eye[1] + m[8 + k] * eye[2]
				joints[links * 3 + k] = pinned(pin, second + h, k)
			}
			for (let round = 0; round < 16 && even(joints, links, link.pitch) > 0.004; round++);
		}

		// the speeds are where things have come to
		for (let k = 0; k < 3; k++) speed[k] = ((at[k] - atBefore[k]) / h) * keepGoing
		{
			const [a, b, c, d] = qBefore
			const [x, y, z, w] = [
				-q[3] * a + q[0] * d - q[1] * c + q[2] * b,
				-q[3] * b + q[1] * d - q[2] * a + q[0] * c,
				-q[3] * c + q[2] * d - q[0] * b + q[1] * a,
				q[3] * d + q[0] * a + q[1] * b + q[2] * c
			]
			const by = ((w < 0 ? -2 : 2) / h) * keepTurning
			turning[0] = x * by
			turning[1] = y * by
			turning[2] = z * by
		}
		for (const strand of strands) {
			const { joints, before, speeds, links, roll, rolling, lies } = strand
			let worst = 0
			for (let i = 0; i < joints.length; i++) speeds[i] = ((joints[i] - before[i]) / h) * keepLink
			for (let i = 0; i < links; i++) {
				const j = i * 3
				const long = Math.sqrt((joints[j + 3] - joints[j]) ** 2 + (joints[j + 4] - joints[j + 1]) ** 2 + (joints[j + 5] - joints[j + 2]) ** 2)
				worst = Math.max(worst, long / link.pitch - 1)
				// where two bear on each other they rub: a bend in the chain does not go on for ever
				if (i && i < links) for (let k = 0; k < 3; k++) speeds[j + k] += ((speeds[j - 3 + k] + speeds[j + 3 + k]) / 2 - speeds[j + k]) * 9 * h
				// jerked, it swings about the way it lies
				const jerk = Math.max(-40, Math.min(40, speeds[j] - speeds[j + 3] + speeds[j + 2] - speeds[j + 5]))
				rolling[i] += ((lies[i] - roll[i]) * 900 - rolling[i] * 7 + jerk * 24) * h
				roll[i] = Math.max(-0.75, Math.min(0.75, roll[i] + rolling[i] * h))
			}
			stretched = Math.max(stretched, worst)
		}
	}
	return new Hanging(def, kept, wide, snaps, stretched)
}

const [pull, held, ways] = [new Float64Array(128), new Float64Array(128), new Float64Array(384)]

/**
 * Puts the joints of a chain so that every link is its length again, its two ends staying where they are. All links at once: what one joint is
 * moved by goes on along the whole chain (each link has only its two neighbours, so the sum is a short one), and none is left stretched. Says how far off the worst was, as a share of a link
 */
function even(joints: Float64Array, links: number, pitch: number): number {
	let [under, worst] = [1, 0]
	for (let n = 0; n < links; n++) {
		const i = n * 3
		const [x, y, z] = [joints[i + 3] - joints[i], joints[i + 4] - joints[i + 1], joints[i + 5] - joints[i + 2]]
		const long = Math.sqrt(x * x + y * y + z * z) || 1e-9
		worst = Math.max(worst, Math.abs(long / pitch - 1))
		ways[i] = x / long
		ways[i + 1] = y / long
		ways[i + 2] = z / long
		// (a chain drawn straight between its ends has no way to be right: the little added here shares what is over among all its links)
		const own = (n ? 1 : 0) + (n < links - 1 ? 1 : 0) + 0.002
		const beside = n ? -(ways[i] * ways[i - 3] + ways[i + 1] * ways[i - 2] + ways[i + 2] * ways[i - 1]) : 0
		if (n) held[n - 1] = beside * under
		under = 1 / (own - (n ? beside * held[n - 1] : 0))
		pull[n] = (long - pitch - (n ? beside * pull[n - 1] : 0)) * under
	}
	for (let n = links - 2; n >= 0; n--) pull[n] -= held[n] * pull[n + 1]
	for (let n = 1; n < links; n++) {
		const i = n * 3
		for (let k = 0; k < 3; k++) joints[i + k] += pull[n] * ways[i + k] - pull[n - 1] * ways[i - 3 + k]
	}
	return worst
}

/** Turns about z, then x, then y, as a quaternion */
function turnOf([x, y, z]: Triple): Float64Array {
	const [cx, sx, cy, sy, cz, sz] = [Math.cos(x / 2), Math.sin(x / 2), Math.cos(y / 2), Math.sin(y / 2), Math.cos(z / 2), Math.sin(z / 2)]
	return Float64Array.of(cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz)
}
