/**
 * What hangs from a model and swings by itself (`ModelDef.hangs`): hair, a beard, a braid. Its joints' clips say where it
 * would lie if it had all the time in the world; here each of its links is a weight on a spring from there, in the world: it
 * comes after a body that turns or stops and swings past it, a blow's flinch throws it, the wind takes it. So it needs to
 * know little of the body: at rest it lies where its maker laid it.
 *
 * It is worked out for a unit with a skeleton of its own (one up close, a film's, a portrait) after its clips and what
 * else turns its bones, and written over their pose. All of it on arrays made once; places in the world, turns in the
 * file's own right-handed space, which has no mirror in it.
 */
import type { HangLook, ModelHangs } from '#client/client/looks'
import type { WindNow } from '#client/client/wind'
import { POSE_FLOATS, type Rig, type Skeleton, timesInto } from './skeleton'

/** Swings a second, the share of a swing that dies away, and how much of the air's speed it takes a second */
const LOOK: Required<HangLook> = { swing: 1.5, damping: 0.18, air: 1.2, bends: 70 }
/** Seconds of one step of it, and the most steps a frame: a frame longer than that is swung slower */
const STEP = 1 / 120
const MOST_STEPS = 8
/** How much quicker the link next to the body swings than the last one */
const ROOT_QUICKER = 1.7
/** Cells a link's place may go in a frame, in lengths of what hangs: further, and its unit was put somewhere else */
const JUMP = 6
/** Cells a second the air goes in a wind of strength 1 */
const WIND_SPEED = 5

interface Chain {
	look: Required<HangLook>
	/** Its joints, the one at the body first */
	nodes: number[]
	/** Its first point among the points; it has one a joint: where the next begins, the last one its end */
	first: number
	/** Where each point is from its joint, in the joint's own space */
	offsets: Float32Array
}

/** What it is kept out of: round the line between two joints */
interface Round {
	from: number
	to: number
	radius: number
}

const find = (rig: Rig, name: string): number => rig.names.indexOf(name)

/** The chains of a rig that a look names: from each joint named down through the first joint under each */
function chainsOf(rig: Rig, hangs: ModelHangs): Chain[] {
	const chains: Chain[] = []
	let first = 0
	for (const [name, look] of Object.entries(hangs.joints)) {
		const stem = name.endsWith('*') ? name.slice(0, -1) : undefined
		rig.names.forEach((each, top) => {
			if (stem === undefined ? each !== name : !each.startsWith(stem)) return
			// (a name with a star is every such joint: the chains begin at those with none of them above)
			const above = rig.parents[top] < 0 ? undefined : rig.names[rig.parents[top]]
			if (stem !== undefined && above?.startsWith(stem)) return
			const nodes = [top]
			for (let next = rig.parents.indexOf(top); next >= 0; next = rig.parents.indexOf(next)) nodes.push(next)
			const offsets = new Float32Array(nodes.length * 3)
			nodes.forEach((node, i) => {
				// (the last ends as far on as it is from the one before)
				const at = (nodes[i + 1] ?? node) * POSE_FLOATS
				for (let k = 0; k < 3; k++) offsets[i * 3 + k] = rig.rest[at + k]
			})
			chains.push({ look: { ...LOOK, ...look }, nodes, first, offsets })
			first += nodes.length
		})
	}
	return chains
}

/** A turn (`q` at `qo`) times another (`r` at `ro`) into `out` at `oo` */
function turnTimes(q: Float32Array, qo: number, r: Float32Array, ro: number, out: Float32Array, oo: number): void {
	const ax = q[qo]
	const ay = q[qo + 1]
	const az = q[qo + 2]
	const aw = q[qo + 3]
	const bx = r[ro]
	const by = r[ro + 1]
	const bz = r[ro + 2]
	const bw = r[ro + 3]
	out[oo] = aw * bx + ax * bw + ay * bz - az * by
	out[oo + 1] = aw * by - ax * bz + ay * bw + az * bx
	out[oo + 2] = aw * bz + ax * by - ay * bx + az * bw
	out[oo + 3] = aw * bw - ax * bx - ay * by - az * bz
}

const WAY = new Float32Array(3)
/** A way (x, y, z) turned by `q` at `qo`, into `WAY` */
function turned(q: Float32Array, qo: number, x: number, y: number, z: number): void {
	const qx = q[qo]
	const qy = q[qo + 1]
	const qz = q[qo + 2]
	const qw = q[qo + 3]
	const cx = 2 * (qy * z - qz * y)
	const cy = 2 * (qz * x - qx * z)
	const cz = 2 * (qx * y - qy * x)
	WAY[0] = x + qw * cx + qy * cz - qz * cy
	WAY[1] = y + qw * cy + qz * cx - qx * cz
	WAY[2] = z + qw * cz + qx * cy - qy * cx
}

const length3 = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z)

/** The way to a point from the line between two ends (six floats at `e`), into `WAY`, and how long it is */
function asideOf(ends: Float32Array, e: number, px: number, py: number, pz: number): number {
	const ax = ends[e + 3] - ends[e]
	const ay = ends[e + 4] - ends[e + 1]
	const az = ends[e + 5] - ends[e + 2]
	const long = ax * ax + ay * ay + az * az || 1e-9
	const s = Math.min(Math.max(((px - ends[e]) * ax + (py - ends[e + 1]) * ay + (pz - ends[e + 2]) * az) / long, 0), 1)
	WAY[0] = px - ends[e] - ax * s
	WAY[1] = py - ends[e + 1] - ay * s
	WAY[2] = pz - ends[e + 2] - az * s
	return length3(WAY[0], WAY[1], WAY[2])
}

const WORLD = new Float32Array(16)
const BACK = new Float32Array(9)
const TURN = new Float32Array(4)
const NOW = new Float32Array(4)

/** What hangs from one unit, as it swings */
export class Hanging {
	private readonly chains: Chain[]
	private readonly rounds: Round[]
	/** The nodes whose place is wanted, parents first, and each one's place (3) and turn (4) in the file's space now */
	private readonly needed: number[]
	private readonly places: Float32Array
	private readonly turns: Float32Array
	/** Each point's place and speed in the world, where the clips have it now and where they had it the frame before */
	private readonly at: Float32Array
	private readonly speed: Float32Array
	private readonly aim: Float32Array
	private readonly aimed: Float32Array
	/** Where each chain begins, now and the frame before */
	private readonly roots: Float32Array
	private readonly rooted: Float32Array
	/** Both ends of what it is kept out of, in the world */
	private readonly ends: Float32Array
	private known = false
	private time = 0

	constructor(
		private readonly rig: Rig,
		hangs: ModelHangs
	) {
		this.chains = chainsOf(rig, hangs)
		this.rounds = (hangs.off ?? [])
			.map(([from, to, radius]) => ({ from: find(rig, from), to: find(rig, to), radius }))
			.filter(({ from, to }) => from >= 0 && to >= 0)
		const wanted = new Set<number>()
		const want = (node: number) => {
			for (let each = node; each >= 0; each = rig.parents[each]) wanted.add(each)
		}
		for (const { nodes } of this.chains) want(nodes[nodes.length - 1])
		for (const { from, to } of this.rounds) {
			want(from)
			want(to)
		}
		this.needed = [...wanted].sort((a, b) => a - b)
		this.places = new Float32Array(rig.names.length * 3)
		this.turns = new Float32Array(rig.names.length * 4)
		const points = this.chains.reduce((sum, { nodes }) => sum + nodes.length, 0)
		this.at = new Float32Array(points * 3)
		this.speed = new Float32Array(points * 3)
		this.aim = new Float32Array(points * 3)
		this.aimed = new Float32Array(points * 3)
		this.roots = new Float32Array(this.chains.length * 3)
		this.rooted = new Float32Array(this.chains.length * 3)
		this.ends = new Float32Array(this.rounds.length * 6)
	}

	/** Whether anything of the model hangs at all */
	get any(): boolean {
		return this.chains.length > 0
	}

	/** It lies where the clips have it, still: its unit was not seen for a while */
	settle(): void {
		this.known = false
	}

	/**
	 * A frame: on by `dt` seconds from the pose the clips left, and written over it. `unit`: the unit's matrix (16 floats, by
	 * columns); `wind`: as it blows where the unit is
	 */
	swing(skeleton: Skeleton, unit: Float32Array, dt: number, wind?: WindNow): void {
		if (!this.chains.length) return
		const { pose } = skeleton
		timesInto(unit, 0, this.rig.base, 0, WORLD, 0)
		this.pose(pose)
		this.aimAt()
		if (!this.known || this.jumped()) {
			this.at.set(this.aim)
			this.speed.fill(0)
			this.aimed.set(this.aim)
			this.rooted.set(this.roots)
			this.known = true
		}
		const steps = Math.min(Math.ceil(dt / STEP - 1e-6), MOST_STEPS)
		if (steps > 0) {
			const h = Math.min(dt / steps, STEP)
			this.time += dt
			for (let step = 1; step <= steps; step++) for (let c = 0; c < this.chains.length; c++) this.step(c, step / steps, dt, h, wind)
			this.aimed.set(this.aim)
			this.rooted.set(this.roots)
		}
		this.write(pose)
		skeleton.changed = true
	}

	/** Where the nodes wanted are and how they are turned, in the file's space */
	private pose(pose: Float32Array): void {
		const { places, turns, rig } = this
		for (const node of this.needed) {
			const p = node * POSE_FLOATS
			const parent = rig.parents[node]
			if (parent < 0) {
				for (let k = 0; k < 3; k++) places[node * 3 + k] = pose[p + k]
				for (let k = 0; k < 4; k++) turns[node * 4 + k] = pose[p + 3 + k]
				continue
			}
			turned(turns, parent * 4, pose[p], pose[p + 1], pose[p + 2])
			for (let k = 0; k < 3; k++) places[node * 3 + k] = places[parent * 3 + k] + WAY[k]
			turnTimes(turns, parent * 4, pose, p + 3, turns, node * 4)
		}
	}

	private toWorld(x: number, y: number, z: number, out: Float32Array, at: number): void {
		for (let k = 0; k < 3; k++) out[at + k] = WORLD[k] * x + WORLD[4 + k] * y + WORLD[8 + k] * z + WORLD[12 + k]
	}

	/** Where the clips have everything, in the world */
	private aimAt(): void {
		const { places, turns, aim, roots, ends, chains, rounds } = this
		for (let c = 0; c < chains.length; c++) {
			const { nodes, offsets, first } = chains[c]
			const top = nodes[0] * 3
			this.toWorld(places[top], places[top + 1], places[top + 2], roots, c * 3)
			for (let i = 0; i < nodes.length; i++) {
				const node = nodes[i]
				turned(turns, node * 4, offsets[i * 3], offsets[i * 3 + 1], offsets[i * 3 + 2])
				this.toWorld(places[node * 3] + WAY[0], places[node * 3 + 1] + WAY[1], places[node * 3 + 2] + WAY[2], aim, (first + i) * 3)
			}
		}
		for (let r = 0; r < rounds.length; r++) {
			const { from, to } = rounds[r]
			this.toWorld(places[from * 3], places[from * 3 + 1], places[from * 3 + 2], ends, r * 6)
			this.toWorld(places[to * 3], places[to * 3 + 1], places[to * 3 + 2], ends, r * 6 + 3)
		}
	}

	private jumped(): boolean {
		const { roots, rooted, aim } = this
		const link = length3(aim[0] - roots[0], aim[1] - roots[1], aim[2] - roots[2])
		return length3(roots[0] - rooted[0], roots[1] - rooted[1], roots[2] - rooted[2]) > link * JUMP
	}

	/** One step of a chain, its body `share` of the way through the frame */
	private step(c: number, share: number, dt: number, h: number, wind: WindNow | undefined): void {
		const { nodes, first, look } = this.chains[c]
		const { at, speed, aim, aimed, roots, rooted } = this
		const links = nodes.length
		// (no two swing quite alike, and the wind takes each in its own time)
		const apart = (c * 0.618) % 1
		const flutter = 1 + 0.5 * Math.sin(this.time * (5 + 3 * apart) + c * 2.4) + 0.25 * Math.sin(this.time * 11.3 + c)
		const blows = wind?.blowing ? wind.strength * WIND_SPEED * flutter : 0
		const airX = wind ? wind.x * blows : 0
		const airZ = wind ? wind.z * blows : 0
		const most = Math.cos((look.bends * Math.PI) / 180)
		// (numbers each of their own all through: this runs for every link of every strand, up to eight times a frame)
		const root = c * 3
		let bx = rooted[root] + (roots[root] - rooted[root]) * share
		let by = rooted[root + 1] + (roots[root + 1] - rooted[root + 1]) * share
		let bz = rooted[root + 2] + (roots[root + 2] - rooted[root + 2]) * share
		// (where the clips have the link before: what a link's own way is told from)
		let cx = bx
		let cy = by
		let cz = bz
		for (let i = 0; i < links; i++) {
			const p = (first + i) * 3
			const along = links > 1 ? i / (links - 1) : 1
			const quick = 2 * Math.PI * look.swing * (0.9 + 0.2 * apart) * (ROOT_QUICKER + (1 - ROOT_QUICKER) * along)
			const tx = aimed[p] + (aim[p] - aimed[p]) * share
			const ty = aimed[p + 1] + (aim[p + 1] - aimed[p + 1]) * share
			const tz = aimed[p + 2] + (aim[p + 2] - aimed[p + 2]) * share
			const spring = quick * quick
			const drag = 2 * look.damping * quick
			const vx = speed[p]
			const vy = speed[p + 1]
			const vz = speed[p + 2]
			let x = at[p] + h * (vx + h * (spring * (tx - at[p]) + drag * ((aim[p] - aimed[p]) / dt - vx) + look.air * (airX - vx)))
			let y = at[p + 1] + h * (vy + h * (spring * (ty - at[p + 1]) + drag * ((aim[p + 1] - aimed[p + 1]) / dt - vy) - look.air * vy))
			let z = at[p + 2] + h * (vz + h * (spring * (tz - at[p + 2]) + drag * ((aim[p + 2] - aimed[p + 2]) / dt - vz) + look.air * (airZ - vz)))
			for (let r = 0; r < this.rounds.length; r++) {
				this.keepOff(r, x, y, z, tx, ty, tz)
				x += WAY[0]
				y += WAY[1]
				z += WAY[2]
			}
			// as long as it is, and bent no further from its clips' way than it goes
			const lx = tx - cx
			const ly = ty - cy
			const lz = tz - cz
			const long = length3(lx, ly, lz) || 1e-6
			let dx = x - bx
			let dy = y - by
			let dz = z - bz
			let far = length3(dx, dy, dz) || 1e-6
			const straight = (dx * lx + dy * ly + dz * lz) / (far * long)
			if (straight < most) {
				// (what is across the clips' way kept, at the widest it goes)
				const ax = dx / far - (straight * lx) / long
				const ay = dy / far - (straight * ly) / long
				const az = dz / far - (straight * lz) / long
				const across = length3(ax, ay, az) || 1e-6
				const wide = Math.sqrt(1 - most * most) / across
				dx = (most * lx) / long + ax * wide
				dy = (most * ly) / long + ay * wide
				dz = (most * lz) / long + az * wide
				far = length3(dx, dy, dz) || 1e-6
			}
			x = bx + (dx / far) * long
			y = by + (dy / far) * long
			z = bz + (dz / far) * long
			speed[p] = (x - at[p]) / h
			speed[p + 1] = (y - at[p + 1]) / h
			speed[p + 2] = (z - at[p + 2]) / h
			at[p] = bx = x
			at[p + 1] = by = y
			at[p + 2] = bz = z
			cx = tx
			cy = ty
			cz = tz
		}
	}

	/** How far a point is to be put aside to be out of what it is kept out of, into `WAY`: never further out than its clips have it */
	private keepOff(r: number, x: number, y: number, z: number, tx: number, ty: number, tz: number): void {
		const { ends } = this
		const size = length3(WORLD[0], WORLD[1], WORLD[2])
		const least = Math.min(this.rounds[r].radius * size, asideOf(ends, r * 6, tx, ty, tz))
		const is = asideOf(ends, r * 6, x, y, z)
		const out = is >= least || is < 1e-6 ? 0 : (least - is) / is
		WAY[0] *= out
		WAY[1] *= out
		WAY[2] *= out
	}

	/** The joints turned so that each points where its link is */
	private write(pose: Float32Array): void {
		const { at, places, turns, rig } = this
		// (the world undone: the cofactors of its nine over their determinant)
		const m = WORLD
		const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2])
		if (!det) return
		BACK[0] = (m[5] * m[10] - m[9] * m[6]) / det
		BACK[1] = (m[8] * m[6] - m[4] * m[10]) / det
		BACK[2] = (m[4] * m[9] - m[8] * m[5]) / det
		BACK[3] = (m[9] * m[2] - m[1] * m[10]) / det
		BACK[4] = (m[0] * m[10] - m[8] * m[2]) / det
		BACK[5] = (m[8] * m[1] - m[0] * m[9]) / det
		BACK[6] = (m[1] * m[6] - m[5] * m[2]) / det
		BACK[7] = (m[4] * m[2] - m[0] * m[6]) / det
		BACK[8] = (m[0] * m[5] - m[4] * m[1]) / det
		for (const { nodes, offsets, first } of this.chains) {
			for (let i = 0; i < nodes.length; i++) {
				const node = nodes[i]
				const parent = rig.parents[node]
				const own = node * POSE_FLOATS
				if (i > 0) {
					turned(turns, parent * 4, pose[own], pose[own + 1], pose[own + 2])
					for (let k = 0; k < 3; k++) places[node * 3 + k] = places[parent * 3 + k] + WAY[k]
					turnTimes(turns, parent * 4, pose, own + 3, turns, node * 4)
				}
				const p = (first + i) * 3
				const wx = at[p] - m[12]
				const wy = at[p + 1] - m[13]
				const wz = at[p + 2] - m[14]
				const x = BACK[0] * wx + BACK[1] * wy + BACK[2] * wz - places[node * 3]
				const y = BACK[3] * wx + BACK[4] * wy + BACK[5] * wz - places[node * 3 + 1]
				const z = BACK[6] * wx + BACK[7] * wy + BACK[8] * wz - places[node * 3 + 2]
				turned(turns, node * 4, offsets[i * 3], offsets[i * 3 + 1], offsets[i * 3 + 2])
				const both = length3(x, y, z) * length3(WAY[0], WAY[1], WAY[2])
				if (both < 1e-9) continue
				// the shortest turn from the way it points to the way it is to
				TURN[0] = (WAY[1] * z - WAY[2] * y) / both
				TURN[1] = (WAY[2] * x - WAY[0] * z) / both
				TURN[2] = (WAY[0] * y - WAY[1] * x) / both
				TURN[3] = 1 + (WAY[0] * x + WAY[1] * y + WAY[2] * z) / both
				const length = Math.sqrt(TURN[0] * TURN[0] + TURN[1] * TURN[1] + TURN[2] * TURN[2] + TURN[3] * TURN[3])
				if (length < 1e-6) continue
				for (let k = 0; k < 4; k++) TURN[k] /= length
				for (let k = 0; k < 4; k++) NOW[k] = turns[node * 4 + k]
				turnTimes(TURN, 0, NOW, 0, turns, node * 4)
				if (parent < 0) for (let k = 0; k < 4; k++) pose[own + 3 + k] = turns[node * 4 + k]
				else {
					// (under its parent: the parent's turn undone)
					for (let k = 0; k < 3; k++) NOW[k] = -turns[parent * 4 + k]
					NOW[3] = turns[parent * 4 + 3]
					turnTimes(NOW, 0, turns, node * 4, pose, own + 3)
				}
			}
		}
	}
}
