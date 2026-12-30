/**
 * Bones turned by a game after the clips have posed them (the examples' look and reach, `custom-animation-look-at`,
 * `-reach`): on Babylon a game turns its model's nodes once the scene's animations have run
 * (`scene.onAfterAnimationsObservable`, `TransformNode.rotate(axis, angle, Space.WORLD)`); on the renderer of our own
 * it is handed a unit's bones each frame between its clips and its row of the poses' texture (`UnitsView.afterClips`):
 * clips, then the game's turns, then the pose drawn.
 *
 * A turn is laid over the clips' pose of that frame, not over the last frame's turns: the skeleton keeps the pose the
 * clips left (`Skeleton.turning`) and starts from it again the next frame, so what is turned each frame by the same
 * amount stays turned by that amount, clip or no clip (a frozen game), as a game turning Babylon's nodes animated by a
 * clip sees. Where the game stops, the clips' pose is all there is again.
 *
 * Places and ways are the world's (left-handed, y up, as the game's are); the model's space (mirrored across x, as a
 * file stands in the world) and the unit's matrix are under them.
 */
import { POSE_FLOATS, posedWorlds, type Skeleton } from './skeleton'

/**
 * A place or a way of the world, as a game hands it to a unit's bones and is handed it back
 *
 * @beta
 */
export interface BonePoint {
	/** Across */
	x: number
	/** Up */
	y: number
	/** Deep */
	z: number
}

/**
 * A unit's bones as a game turns them, for a frame (`UnitsView.afterClips`)
 *
 * @beta
 */
export interface LiteBones {
	/** The rig's nodes by their names in the file, parents first */
	readonly names: readonly string[]
	/** Which way the unit faces, about the world's up (radians: its model's root's `rotation.y` on Babylon) */
	readonly facing: number
	/**
	 * A node by its name in the file, or by what it ends with after a `.` or a `_` (`'head'` finds `Knight_head`, as the
	 * examples' `boneOf` finds a node of Babylon's): -1 where there is none
	 */
	find(name: string): number
	/** Where a node is in the world now, the turns of this frame so far taken in: into `out` (a new point where left out) */
	worldOf(node: number, out?: BonePoint): BonePoint
	/**
	 * Which way a node's own axis points in the world now, of length 1 (`across`, `up` or `deep`, its file's x, y and z: a
	 * joint of a rig made with none turned has its left, its up and its front there): into `out`
	 */
	wayOf(node: number, axis: 'across' | 'up' | 'deep', out?: BonePoint): BonePoint
	/** Turns a node by `angle` radians about a way of the world through it (Babylon's `rotate(axis, angle, Space.WORLD)`); what hangs from it turns with it */
	rotate(node: number, axis: BonePoint, angle: number): void
}

/** The world's matrix of the model's nodes as posed now: the unit's matrix (16, by columns) over the model's space */
function worldMatrixOf(skeleton: Skeleton, unit: Float32Array, node: number, out: Float32Array): Float32Array {
	const posed = posedWorlds(skeleton.rig, skeleton.pose)
	const at = node * 16
	for (let column = 0; column < 4; column++) {
		const x = posed[at + column * 4]
		const y = posed[at + column * 4 + 1]
		const z = posed[at + column * 4 + 2]
		const w = column === 3 ? 1 : 0
		for (let row = 0; row < 3; row++) out[column * 4 + row] = unit[row] * x + unit[4 + row] * y + unit[8 + row] * z + unit[12 + row] * w
		out[column * 4 + 3] = w
	}
	return out
}

const PARENT = new Float32Array(16)

/**
 * A unit's bones for a frame: its skeleton, the unit's matrix (`unit`, the model's own in the world) and which way it
 * faces. Made by the units' view where a game asked for them; valid while its hook runs
 */
export class BoneHandle implements LiteBones {
	facing = 0
	private readonly found = new Map<string, number>()

	constructor(
		readonly skeleton: Skeleton,
		readonly unit: Float32Array
	) {}

	get names(): readonly string[] {
		return this.skeleton.rig.names
	}

	find(name: string): number {
		let node = this.found.get(name)
		if (node === undefined) {
			const { names } = this.skeleton.rig
			node = names.indexOf(name)
			if (node < 0) node = names.findIndex((each) => each.endsWith(`.${name}`) || each.endsWith(`_${name}`))
			this.found.set(name, node)
		}
		return node
	}

	worldOf(node: number, out: BonePoint = { x: 0, y: 0, z: 0 }): BonePoint {
		const m = worldMatrixOf(this.skeleton, this.unit, node, PARENT)
		out.x = m[12]
		out.y = m[13]
		out.z = m[14]
		return out
	}

	wayOf(node: number, axis: 'across' | 'up' | 'deep', out: BonePoint = { x: 0, y: 0, z: 0 }): BonePoint {
		const m = worldMatrixOf(this.skeleton, this.unit, node, PARENT)
		const at = axis === 'across' ? 0 : axis === 'up' ? 4 : 8
		const length = Math.hypot(m[at], m[at + 1], m[at + 2]) || 1
		out.x = m[at] / length
		out.y = m[at + 1] / length
		out.z = m[at + 2] / length
		return out
	}

	rotate(node: number, axis: BonePoint, angle: number): void {
		this.turn(node, axis, angle, false)
	}

	/** As `rotate`, about where the node rests: how far a clip has moved it from there (a gun's kick) turns with it */
	rotateAboutRest(node: number, axis: BonePoint, angle: number): void {
		this.turn(node, axis, angle, true)
	}

	private turn(node: number, axis: BonePoint, angle: number, aboutRest: boolean): void {
		const { skeleton } = this
		if (node < 0 || node >= skeleton.rig.names.length || !angle) return
		// the way in the parent's space (what the node's own turn is in): the parent's matrix in the world undone, its
		// size taken out; a mirror between (the model's, across x) turns the other way round
		const parent = skeleton.rig.parents[node]
		let m: Float32Array
		if (parent >= 0) m = worldMatrixOf(skeleton, this.unit, parent, PARENT)
		else {
			// a node at the top stands under the rig's base, under the unit
			const base = skeleton.rig.base
			m = PARENT
			for (let column = 0; column < 3; column++)
				for (let row = 0; row < 3; row++)
					m[column * 4 + row] = this.unit[row] * base[column * 4] + this.unit[4 + row] * base[column * 4 + 1] + this.unit[8 + row] * base[column * 4 + 2]
		}
		// the inverse of the parent's 3×3 applied to the way: the cofactors over the determinant
		const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]
		const A = e * i - f * h
		const B = f * g - d * i
		const C = d * h - e * g
		const det = a * A + b * B + c * C
		if (!det) return
		const x = (A * axis.x + (c * h - b * i) * axis.y + (b * f - c * e) * axis.z) / det
		const y = (B * axis.x + (a * i - c * g) * axis.y + (c * d - a * f) * axis.z) / det
		const z = (C * axis.x + (b * g - a * h) * axis.y + (a * e - b * d) * axis.z) / det
		const length = Math.hypot(x, y, z)
		if (length < 1e-9) return
		const turn = (det < 0 ? -angle : angle) / 2
		const s = Math.sin(turn) / length
		const qx = x * s
		const qy = y * s
		const qz = z * s
		const qw = Math.cos(turn)
		// the turn before the node's own: q times its rotation
		const pose = skeleton.pose
		const at = node * POSE_FLOATS + 3
		const rx = pose[at]
		const ry = pose[at + 1]
		const rz = pose[at + 2]
		const rw = pose[at + 3]
		pose[at] = qw * rx + qx * rw + qy * rz - qz * ry
		pose[at + 1] = qw * ry - qx * rz + qy * rw + qz * rx
		pose[at + 2] = qw * rz + qx * ry - qy * rx + qz * rw
		pose[at + 3] = qw * rw - qx * rx - qy * ry - qz * rz
		if (aboutRest) {
			const { rest } = skeleton.rig
			const [dx, dy, dz] = [pose[at - 3] - rest[at - 3], pose[at - 2] - rest[at - 2], pose[at - 1] - rest[at - 1]]
			// (a point turned by a turn: p + 2 q × (q × p + w p))
			const cx = qy * dz - qz * dy + qw * dx
			const cy = qz * dx - qx * dz + qw * dy
			const cz = qx * dy - qy * dx + qw * dz
			pose[at - 3] = rest[at - 3] + dx + 2 * (qy * cz - qz * cy)
			pose[at - 2] = rest[at - 2] + dy + 2 * (qz * cx - qx * cz)
			pose[at - 1] = rest[at - 1] + dz + 2 * (qx * cy - qy * cx)
		}
		skeleton.changed = true
	}
}
