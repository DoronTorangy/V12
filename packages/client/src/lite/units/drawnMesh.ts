/**
 * What a ray is tried against of a unit: the triangles it is drawn with, in the pose it is drawn in now, on the CPU.
 *
 * A model's triangles are kept once for every unit of it (`drawnMeshOf`): those of its lightest level read so far, what it
 * holds with them, in small **bunches** of triangles near each other. Each has the ball round its points as they were
 * bound and the joints that move them. A point of a skin is somewhere between where each of its joints would carry it,
 * so the balls carried by those joints hold the bunch wherever the pose has it: a ray that passes them all by needs no
 * point of the bunch, and the few it does not have their points placed as the shader places them (`skinned`: a row of
 * poses, or two rows of a bake mixed, and the clip being left), under the unit's own matrix.
 *
 * A bunch is tried **as the ray sees it** (`MeshPick`): each point by how far off the ray it is for how far along it, so
 * a triangle is hit where the ray is inside its outline, and else how far off its nearest edge is, as an angle: pixels,
 * whatever the distance. One look gives both what a pick asks: the unit hit, or how near its silhouette the pointer is.
 *
 * Nothing is made for a pick: the points placed and the joints' matrices are shared by all, grown to the largest model.
 */
import type { PickRay } from '#client/client/pickBox'
import type { SkinnedPiece } from './gltfSkin'
import { quantizedSkin } from './shaders'
import type { Rig } from './skeleton'

/** The most triangles of a bunch */
const BUNCH = 96

/** A model's triangles as they are tried against a ray */
export interface DrawnMesh {
	/** Three floats a point, as it was bound */
	positions: Float32Array
	/** Four joints a point, and how much of 255 each moves it */
	joints: Uint8Array
	weights: Uint8Array
	/** Three points a triangle, bunch after bunch */
	indices: Uint32Array
	/** Where in `indices` each bunch starts, and the end of the last */
	starts: Uint32Array
	/** The ball round each bunch's points as they were bound: x, y, z, radius */
	balls: Float32Array
	/** The joints that move a bunch's points: where each bunch's start in `movers`, and the end of the last */
	moverStarts: Uint32Array
	movers: Uint8Array
	/** The part of the model each bunch is of, by its name, where the model is kept in parts (`ModelDef.merge: false`) */
	parts?: (string | undefined)[]
	/** How far from its joints anything of it reaches, in the model's own units: a blade from the hand that holds it */
	reach: number
	triangles: number
}

/** What a pick keeps of a piece of a model: its points, its skin as the shader has it (`quantizedSkin`), its triangles */
export interface DrawnPiece extends Pick<SkinnedPiece, 'positions' | 'indices' | 'part'> {
	joints: Uint8Array
	weights: Uint8Array
}

/** A model's piece less what a pick has no use for */
export const drawnPiece = ({ positions, joints, weights, indices, part }: SkinnedPiece): DrawnPiece => ({ positions, indices, part, ...quantizedSkin(joints, weights) })

/** A model's pieces as one mesh a ray is tried against, in bunches */
export function drawnMeshOf(pieces: readonly DrawnPiece[], rig: Pick<Rig, 'joints' | 'inverseBind'>): DrawnMesh {
	let points = 0
	let corners = 0
	for (const piece of pieces) {
		points += piece.positions.length / 3
		corners += piece.indices.length
	}
	const positions = new Float32Array(points * 3)
	const joints = new Uint8Array(points * 4)
	const weights = new Uint8Array(points * 4)
	const indices = new Uint32Array(corners)
	const starts: number[] = [0]
	const balls: number[] = []
	const moverStarts: number[] = [0]
	const movers: number[] = []
	const parts: (string | undefined)[] = []
	let reach = 0
	let point = 0
	let corner = 0
	const moves = new Uint8Array(256)
	for (const piece of pieces) {
		const base = point
		positions.set(piece.positions, base * 3)
		joints.set(piece.joints, base * 4)
		weights.set(piece.weights, base * 4)
		const count = piece.positions.length / 3
		for (let v = 0; v < count; v++) {
			let far = 0
			for (let k = v * 4; k < v * 4 + 4; k++) {
				if (!piece.weights[k]) continue
				far += (piece.weights[k] / 255) * offJoint(rig.inverseBind, piece.joints[k] * 16, piece.positions, v * 3)
			}
			if (far > reach) reach = far
		}
		point += count
		// its triangles by the joint that moves each the most, then in halves until a bunch is small
		const many = piece.indices.length / 3
		const order = byJoint(piece, many)
		for (let from = 0; from < many; ) {
			const joint = heaviest(piece, order[from])
			let to = from + 1
			while (to < many && heaviest(piece, order[to]) === joint) to++
			bunches(piece, order, from, to, (first, end) => {
				moves.fill(0)
				for (let t = first; t < end; t++)
					for (let c = 0; c < 3; c++) {
						const v = base + piece.indices[order[t] * 3 + c]
						indices[corner++] = v
						for (let k = v * 4; k < v * 4 + 4; k++) if (weights[k]) moves[joints[k]] = 1
					}
				ball(positions, indices, corner - (end - first) * 3, corner, balls)
				for (let j = 0; j < 256; j++) if (moves[j]) movers.push(j)
				starts.push(corner)
				moverStarts.push(movers.length)
				parts.push(piece.part)
			})
			from = to
		}
	}
	return {
		positions,
		joints,
		weights,
		indices,
		starts: Uint32Array.from(starts),
		balls: Float32Array.from(balls),
		moverStarts: Uint32Array.from(moverStarts),
		movers: Uint8Array.from(movers),
		...(parts.some((part) => part !== undefined) && { parts }),
		reach,
		triangles: corners / 3
	}
}

/** How far a point is from a joint, as they were bound, in the model's units */
function offJoint(bind: Float32Array, m: number, positions: ArrayLike<number>, p: number): number {
	const [x, y, z] = [positions[p], positions[p + 1], positions[p + 2]]
	const size = Math.hypot(bind[m], bind[m + 1], bind[m + 2]) || 1
	return (
		Math.hypot(
			bind[m] * x + bind[m + 4] * y + bind[m + 8] * z + bind[m + 12],
			bind[m + 1] * x + bind[m + 5] * y + bind[m + 9] * z + bind[m + 13],
			bind[m + 2] * x + bind[m + 6] * y + bind[m + 10] * z + bind[m + 14]
		) / size
	)
}

/** The joint that moves a triangle's first corner the most */
function heaviest(piece: DrawnPiece, triangle: number): number {
	const at = piece.indices[triangle * 3] * 4
	let most = at
	for (let k = at + 1; k < at + 4; k++) if (piece.weights[k] > piece.weights[most]) most = k
	return piece.joints[most]
}

/** The triangles of a piece, those of one joint together */
function byJoint(piece: DrawnPiece, many: number): Uint32Array {
	const counts = new Uint32Array(257)
	for (let t = 0; t < many; t++) counts[heaviest(piece, t) + 1]++
	for (let j = 1; j < 257; j++) counts[j] += counts[j - 1]
	const order = new Uint32Array(many)
	for (let t = 0; t < many; t++) order[counts[heaviest(piece, t)]++] = t
	return order
}

/** Triangles cut in two across their longest way, and again, until each bunch is small: each told as it is */
function bunches(piece: DrawnPiece, order: Uint32Array, from: number, to: number, told: (from: number, to: number) => void): void {
	if (to - from <= BUNCH) {
		if (to > from) told(from, to)
		return
	}
	const { positions, indices } = piece
	let axis = 0
	let middle = 0
	let widest = -1
	for (let a = 0; a < 3; a++) {
		let low = Infinity
		let high = -Infinity
		for (let t = from; t < to; t++) {
			const value = positions[indices[order[t] * 3] * 3 + a]
			if (value < low) low = value
			if (value > high) high = value
		}
		if (high - low <= widest) continue
		widest = high - low
		axis = a
		middle = (low + high) / 2
	}
	let cut = from
	for (let t = from; t < to; t++) {
		if (positions[indices[order[t] * 3] * 3 + axis] >= middle) continue
		const held = order[cut]
		order[cut++] = order[t]
		order[t] = held
	}
	// (all in one place: by their number)
	if (cut === from || cut === to) cut = (from + to) >> 1
	bunches(piece, order, from, cut, told)
	bunches(piece, order, cut, to, told)
}

/** The ball round the points of a run of triangles: round the middle of their box */
function ball(positions: Float32Array, indices: Uint32Array, from: number, to: number, out: number[]): void {
	const low = [Infinity, Infinity, Infinity]
	const high = [-Infinity, -Infinity, -Infinity]
	for (let i = from; i < to; i++)
		for (let axis = 0; axis < 3; axis++) {
			const value = positions[indices[i] * 3 + axis]
			if (value < low[axis]) low[axis] = value
			if (value > high[axis]) high[axis] = value
		}
	const [x, y, z] = [0, 1, 2].map((axis) => (low[axis] + high[axis]) / 2)
	let radius = 0
	for (let i = from; i < to; i++) {
		const p = indices[i] * 3
		radius = Math.max(radius, Math.hypot(positions[p] - x, positions[p + 1] - y, positions[p + 2] - z))
	}
	out.push(x, y, z, radius)
}

/** Where a unit's pose is read: rows of its joints' matrices, sixteen floats a joint */
export interface DrawnPose {
	/** None: the model as it was bound */
	data: Float32Array | undefined
	/** Where the row it shows starts, where the next does and how much of that is mixed in (`rowsOf`) */
	at: number
	next: number
	share: number
	/** The row it is leaving and the next of that, and how much of the two is still in the pose: 0 for none */
	leaving: number
	leavingNext: number
	leavingShare: number
	leavingWeight: number
}

/** What a pick found of a unit's triangles (`MeshPick.done`) */
export interface MeshHit {
	/** How far along the ray it is hit, in world units: -1 where it is not */
	distance: number
	/** Not hit: how far off the ray its nearest edge is, for each unit along the ray, `Infinity` past the slack asked for */
	off: number
	/** How far along the ray that edge is */
	along: number
}

/** Nearer the ray's start than this nothing is tried: behind it, or at the eye itself */
const NEAR = 1e-3

/** A float of a pose's matrices: between its two rows, and between the clip it leaves and the one it is in */
function mixed(data: Float32Array, pose: DrawnPose, k: number): number {
	let value = data[pose.at + k]
	if (pose.share > 0) value += (data[pose.next + k] - value) * pose.share
	if (pose.leavingWeight > 0) {
		let left = data[pose.leaving + k]
		if (pose.leavingShare > 0) left += (data[pose.leavingNext + k] - left) * pose.leavingShare
		value += (left - value) * pose.leavingWeight
	}
	return value
}

/**
 * The triangles of one unit tried against a ray: `begin`, then its model's (`mesh`) or its plain parts' (`solid`), then
 * `done`. One for all picks
 */
export class MeshPick {
	/** The ray's start, its way, and two ways across it */
	private readonly o = new Float64Array(3)
	private readonly d = new Float64Array(3)
	private readonly r = new Float64Array(3)
	private readonly u = new Float64Array(3)
	/** The nearest hit as one over how far (0: none), and the nearest edge's angle off the ray, squared, with how far along */
	private hit = 0
	private off = 0
	private along = 0
	/** Each point placed as the ray sees it: across, up, one over how far along (0 for one behind) */
	private seen = new Float64Array(3 * 4096)
	private placed = new Uint32Array(4096)
	/** Each joint's matrix in the world, as it is asked for */
	private readonly matrices = new Float64Array(256 * 12)
	private readonly known = new Uint32Array(256)
	private turn = 0

	/** A ray (its way of length 1), and how far off it an edge still counts, for each unit along it */
	begin(ray: PickRay, slack: number): void {
		const { o, d, r, u } = this
		o[0] = ray.origin.x
		o[1] = ray.origin.y
		o[2] = ray.origin.z
		d[0] = ray.direction.x
		d[1] = ray.direction.y
		d[2] = ray.direction.z
		// across: the axis the ray goes along the least, less what of it is along the ray
		const least = Math.abs(d[0]) < Math.abs(d[1]) ? (Math.abs(d[0]) < Math.abs(d[2]) ? 0 : 2) : Math.abs(d[1]) < Math.abs(d[2]) ? 1 : 2
		for (let k = 0; k < 3; k++) r[k] = (k === least ? 1 : 0) - d[least] * d[k]
		const long = Math.hypot(r[0], r[1], r[2])
		for (let k = 0; k < 3; k++) r[k] /= long
		u[0] = d[1] * r[2] - d[2] * r[1]
		u[1] = d[2] * r[0] - d[0] * r[2]
		u[2] = d[0] * r[1] - d[1] * r[0]
		this.hit = 0
		this.off = slack * slack
		this.along = 0
	}

	/** What was found since `begin` */
	done(out: MeshHit): void {
		out.distance = this.hit > 0 ? 1 / this.hit : -1
		out.off = this.along > 0 ? Math.sqrt(this.off) : Infinity
		out.along = this.along
	}

	/** Whether a ball may hold anything nearer the ray than what was found so far */
	private near(x: number, y: number, z: number, radius: number): boolean {
		const { o, d } = this
		const tx = x - o[0]
		const ty = y - o[1]
		const tz = z - o[2]
		const along = tx * d[0] + ty * d[1] + tz * d[2]
		if (along < -radius) return false
		// (hit already: nothing whose near side is past that)
		if (this.hit > 0 && along - radius > 1 / this.hit) return false
		const across = radius + (this.hit > 0 ? 0 : Math.sqrt(this.off) * (along + radius))
		return tx * tx + ty * ty + tz * tz - along * along <= across * across
	}

	/** A joint's matrix in the world: its row's, mixed as the shader mixes them, under the unit's */
	private joint(joint: number, pose: DrawnPose, model: Float32Array): number {
		const at = joint * 12
		if (this.known[joint] === this.turn) return at
		this.known[joint] = this.turn
		const { data } = pose
		const out = this.matrices
		for (let column = 0; column < 4; column++) {
			let x = column === 0 ? 1 : 0
			let y = column === 1 ? 1 : 0
			let z = column === 2 ? 1 : 0
			if (data) {
				const k = joint * 16 + column * 4
				x = mixed(data, pose, k)
				y = mixed(data, pose, k + 1)
				z = mixed(data, pose, k + 2)
			}
			for (let axis = 0; axis < 3; axis++)
				out[at + column * 3 + axis] = model[axis] * x + model[4 + axis] * y + model[8 + axis] * z + (column === 3 ? model[12 + axis] : 0)
		}
		return at
	}

	/** Room for so many points, none of them placed */
	private room(points: number): void {
		if (this.placed.length < points) {
			this.placed = new Uint32Array(points * 2)
			this.seen = new Float64Array(points * 6)
			this.known.fill(0)
			this.turn = 0
		}
		this.turn++
	}

	/** A point of the world as the ray sees it, kept as point `v` */
	private see(v: number, x: number, y: number, z: number): void {
		const { o, d, r, u, seen } = this
		const tx = x - o[0]
		const ty = y - o[1]
		const tz = z - o[2]
		const along = tx * d[0] + ty * d[1] + tz * d[2]
		this.placed[v] = this.turn
		const per = along > NEAR ? 1 / along : 0
		seen[v * 3] = (tx * r[0] + ty * r[1] + tz * r[2]) * per
		seen[v * 3 + 1] = (tx * u[0] + ty * u[1] + tz * u[2]) * per
		seen[v * 3 + 2] = per
	}

	/**
	 * A model's triangles as a unit has them now: its pose, and its model's matrix in the world. `said`: what of its
	 * parts, by their names, is not drawn
	 */
	mesh(mesh: DrawnMesh, pose: DrawnPose, model: Float32Array, said?: ReadonlyMap<string, { hidden?: boolean }>): void {
		const { positions, joints, weights, indices, starts, balls, moverStarts, movers, parts } = mesh
		const { matrices } = this
		this.room(positions.length / 3)
		for (let bunch = 0; bunch + 1 < starts.length; bunch++) {
			const part = parts?.[bunch]
			if (part !== undefined && said?.get(part)?.hidden) continue
			// where its joints carry its ball: a ball round those
			const b = bunch * 4
			const first = moverStarts[bunch]
			const last = moverStarts[bunch + 1]
			let cx = 0
			let cy = 0
			let cz = 0
			let gone = false
			for (let i = first; i < last; i++) {
				const m = this.joint(movers[i], pose, model)
				cx += balls[b] * matrices[m] + balls[b + 1] * matrices[m + 3] + balls[b + 2] * matrices[m + 6] + matrices[m + 9]
				cy += balls[b] * matrices[m + 1] + balls[b + 1] * matrices[m + 4] + balls[b + 2] * matrices[m + 7] + matrices[m + 10]
				cz += balls[b] * matrices[m + 2] + balls[b + 1] * matrices[m + 5] + balls[b + 2] * matrices[m + 8] + matrices[m + 11]
				// (a node not drawn, `Skeleton.show`: its joint is nothing, and what it moves is nowhere)
				if (matrices[m] === 0 && matrices[m + 1] === 0 && matrices[m + 2] === 0) gone = true
			}
			if (gone) continue
			const share = 1 / (last - first || 1)
			cx *= share
			cy *= share
			cz *= share
			let radius = 0
			for (let i = first; i < last; i++) {
				const m = movers[i] * 12
				const x = balls[b] * matrices[m] + balls[b + 1] * matrices[m + 3] + balls[b + 2] * matrices[m + 6] + matrices[m + 9] - cx
				const y = balls[b] * matrices[m + 1] + balls[b + 1] * matrices[m + 4] + balls[b + 2] * matrices[m + 7] + matrices[m + 10] - cy
				const z = balls[b] * matrices[m + 2] + balls[b + 1] * matrices[m + 5] + balls[b + 2] * matrices[m + 8] + matrices[m + 11] - cz
				const size = Math.max(
					matrices[m] * matrices[m] + matrices[m + 1] * matrices[m + 1] + matrices[m + 2] * matrices[m + 2],
					matrices[m + 3] * matrices[m + 3] + matrices[m + 4] * matrices[m + 4] + matrices[m + 5] * matrices[m + 5],
					matrices[m + 6] * matrices[m + 6] + matrices[m + 7] * matrices[m + 7] + matrices[m + 8] * matrices[m + 8]
				)
				radius = Math.max(radius, Math.sqrt(x * x + y * y + z * z) + balls[b + 3] * Math.sqrt(size))
			}
			// (a hair more: a weight in bytes is not quite the float's)
			if (!this.near(cx, cy, cz, radius * 1.01)) continue
			for (let i = starts[bunch]; i < starts[bunch + 1]; i++) {
				const v = indices[i]
				if (this.placed[v] === this.turn) continue
				const px = positions[v * 3]
				const py = positions[v * 3 + 1]
				const pz = positions[v * 3 + 2]
				let x = 0
				let y = 0
				let z = 0
				let sum = 0
				for (let k = v * 4; k < v * 4 + 4; k++) {
					const w = weights[k]
					if (!w) continue
					const m = joints[k] * 12
					x += w * (px * matrices[m] + py * matrices[m + 3] + pz * matrices[m + 6] + matrices[m + 9])
					y += w * (px * matrices[m + 1] + py * matrices[m + 4] + pz * matrices[m + 7] + matrices[m + 10])
					z += w * (px * matrices[m + 2] + py * matrices[m + 5] + pz * matrices[m + 8] + matrices[m + 11])
					sum += w
				}
				this.see(v, x / sum, y / sum, z / sum)
			}
			this.triangles(indices, starts[bunch], starts[bunch + 1])
		}
	}

	/** A plain solid's triangles (`solids.ts`) under one matrix in the world, sixteen floats from `at` */
	solid(positions: Float32Array, indices: Uint32Array, matrix: Float32Array, at = 0): void {
		const count = positions.length / 3
		this.room(count)
		for (let v = 0; v < count; v++) {
			const x = positions[v * 3]
			const y = positions[v * 3 + 1]
			const z = positions[v * 3 + 2]
			this.see(
				v,
				x * matrix[at] + y * matrix[at + 4] + z * matrix[at + 8] + matrix[at + 12],
				x * matrix[at + 1] + y * matrix[at + 5] + z * matrix[at + 9] + matrix[at + 13],
				x * matrix[at + 2] + y * matrix[at + 6] + z * matrix[at + 10] + matrix[at + 14]
			)
		}
		this.triangles(indices, 0, indices.length)
	}

	/** Triangles of points placed: the ray is at 0, 0 of what it sees */
	private triangles(indices: Uint32Array, from: number, to: number): void {
		const { seen } = this
		for (let i = from; i < to; i += 3) {
			const a = indices[i] * 3
			const b = indices[i + 1] * 3
			const c = indices[i + 2] * 3
			const az = seen[a + 2]
			const bz = seen[b + 2]
			const cz = seen[c + 2]
			if (az === 0 || bz === 0 || cz === 0) continue
			const ax = seen[a]
			const ay = seen[a + 1]
			const bx = seen[b]
			const by = seen[b + 1]
			const cx = seen[c]
			const cy = seen[c + 1]
			// twice the area of the ray with each side: all of one sign, and it is inside
			const ab = ax * by - ay * bx
			const bc = bx * cy - by * cx
			const ca = cx * ay - cy * ax
			const all = ab + bc + ca
			if (all !== 0 && ((ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0))) {
				const per = (az * bc + bz * ca + cz * ab) / all
				if (per > this.hit) this.hit = per
				continue
			}
			if (this.hit > 0) continue
			this.edge(ax, ay, az, bx, by, bz)
			this.edge(bx, by, bz, cx, cy, cz)
			this.edge(cx, cy, cz, ax, ay, az)
		}
	}

	/** How far off the ray a side passes: kept where it is the nearest yet */
	private edge(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
		const x = bx - ax
		const y = by - ay
		const long = x * x + y * y
		const t = long > 0 ? Math.min(Math.max(-(ax * x + ay * y) / long, 0), 1) : 0
		const px = ax + x * t
		const py = ay + y * t
		const off = px * px + py * py
		if (off >= this.off) return
		this.off = off
		this.along = 1 / (az + (bz - az) * t)
	}
}
