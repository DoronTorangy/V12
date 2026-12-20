/**
 * Clips of one skeleton put on another's bones (E2E plan AN1, AN5), as plain data: by the bones' names or a table where
 * they differ, the difference of their rest poses taken out. What the editor's `retargetClips` does to a file's nodes
 * and what a model's animation file (`ModelDef.animationFiles`) does to a loaded model at run time are this one sum. It
 * knows nothing of glTF Transform or of Babylon, and a game's page loads it only with an animation file (`animationFile`)
 */

/**
 * Which bone of the model each bone of the file is, by their names: a bone not in it is not used
 *
 * @beta
 */
export type BoneMap = Record<string, string>

/**
 * A node of a skeleton as the sum reads it: as the file has it, its parent's the file's too
 *
 * @internal
 */
export interface RigNode {
	/** The node's name in the file, such as `mixamorig:Hips` */
	name: string
	/** The node it hangs from, or null for a root */
	parent: RigNode | null
	/** x, y, z, w */
	rotation: readonly number[]
	/** Its position relative to its parent: x, y, z */
	translation: readonly number[]
	/** Its size relative to its parent: x, y, z */
	scale: readonly number[]
	/** The inverse of its bind, by columns, where a skin binds it (a file may be saved in another pose than it was bound in) */
	inverseBind?: ArrayLike<number>
}

/**
 * A clip's channel: keys in any unit of time, values flat. A cubic key is an in-tangent, the value and an out-tangent
 *
 * @internal
 */
export interface RigChannel<N extends RigNode = RigNode> {
	/** The node the channel moves */
	node: N
	/** What it moves: the node's `rotation` (quaternion keys) or its `translation` */
	path: 'rotation' | 'translation'
	/** The times of the keys, in the clip's unit of time */
	keys: ArrayLike<number>
	/** The values at the keys, flat: 4 numbers per key for a rotation, 3 for a translation (three times that for a cubic spline) */
	values: ArrayLike<number>
	/** How values between keys are found: straight (`LINEAR`), held (`STEP`) or a cubic spline (`CUBICSPLINE`) */
	interpolation: 'LINEAR' | 'STEP' | 'CUBICSPLINE'
}

/** A bone's name without what the tool that wrote it adds: `mixamorig:Hips`, `mixamorig1_Hips`, `Armature|Hips` */
const bare = (name: string) => name.replace(/^.*[|/]/, '').replace(/^mixamorig\d*[:_]?/i, '')
/** A name as two tools may spell it differently: `UpperArm_L`, `upperarm.l` */
const plain = (name: string) =>
	bare(name)
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '')

/**
 * Which bone of the model each bone of a file is, as far as can be told: the same name, then the table's, then the
 * same but for how it is spelled. A bone of the model goes to one bone of the file at most
 *
 * @beta
 */
export function guessBones(from: readonly string[], to: readonly string[], table: Readonly<BoneMap> = {}): BoneMap {
	const left = new Set(to)
	const bones: BoneMap = {}
	const take = (rule: (name: string) => string | undefined) => {
		for (const name of from) {
			if (bones[name]) continue
			const found = rule(name)
			if (found === undefined || !left.has(found)) continue
			bones[name] = found
			left.delete(found)
		}
	}
	take((name) => name)
	take((name) => table[bare(name)] ?? table[name])
	take((name) => to.find((bone) => left.has(bone) && plain(bone) === plain(name)))
	return bones
}

/** A turn, as glTF has one: x, y, z, w */
type Turn = [number, number, number, number]
type Place = [number, number, number]

const times = (a: readonly number[], b: readonly number[]): Turn => [
	a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
	a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
	a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
	a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
]
const inverse = (a: readonly number[]): Turn => [-a[0], -a[1], -a[2], a[3]]
const turned = (turn: readonly number[], v: ArrayLike<number>): Place => {
	const [x, y, z] = times(times(turn, [v[0], v[1], v[2], 0]), inverse(turn))
	return [x, y, z]
}

/** The turn of a matrix, by columns, its scale taken out */
function turnOf(m: ArrayLike<number>): Turn {
	const size = (i: number) => Math.hypot(m[i], m[i + 1], m[i + 2]) || 1
	const [sx, sy, sz] = [size(0), size(4), size(8)]
	const [a, b, c, d, e, f, g, h, i] = [m[0] / sx, m[4] / sy, m[8] / sz, m[1] / sx, m[5] / sy, m[9] / sz, m[2] / sx, m[6] / sy, m[10] / sz]
	const trace = a + e + i
	let turn: Turn
	if (trace > 0) {
		const s = Math.sqrt(trace + 1) * 2
		turn = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]
	} else if (a > e && a > i) {
		const s = Math.sqrt(1 + a - e - i) * 2
		turn = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]
	} else if (e > i) {
		const s = Math.sqrt(1 + e - a - i) * 2
		turn = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]
	} else {
		const s = Math.sqrt(1 + i - a - e) * 2
		turn = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]
	}
	const length = Math.hypot(...turn)
	return turn.map((value) => value / length) as Turn
}

/**
 * A bone's turn on the bone it hangs from as their skin binds them, by the inverses of their binds
 *
 * @internal
 */
export function boundTurn(parentInverse: ArrayLike<number>, inverseBind: ArrayLike<number>): [number, number, number, number] {
	return times(turnOf(parentInverse), inverse(turnOf(inverseBind)))
}

/** A skeleton at rest: each node's turn in the world, how much bigger it is drawn there than it was made, and where it is */
interface Rest {
	turn: (node: RigNode | null) => Turn
	scale: (node: RigNode | null) => number
	place: (node: RigNode | null) => Place
}

/**
 * A skeleton at rest. A bone's rest turn is what its skin's bind says, where it and the bone it hangs from are bound (a
 * file may be saved in another pose than the one it was bound in): its nodes' otherwise
 */
function restOf(): Rest {
	const turns = new Map<RigNode, Turn>()
	const scales = new Map<RigNode, number>()
	const boundOf = (node: RigNode | null) => (node?.inverseBind ? inverse(turnOf(node.inverseBind)) : undefined)
	const turn = (node: RigNode | null): Turn => {
		if (!node) return [0, 0, 0, 1]
		let known = turns.get(node)
		if (known) return known
		const bind = boundOf(node)
		const parentBind = boundOf(node.parent)
		known = times(turn(node.parent), bind && parentBind ? times(inverse(parentBind), bind) : node.rotation)
		turns.set(node, known)
		return known
	}
	const scale = (node: RigNode | null): number => {
		if (!node) return 1
		let known = scales.get(node)
		if (known === undefined) {
			const [x, y, z] = node.scale
			known = (scale(node.parent) * (Math.abs(x) + Math.abs(y) + Math.abs(z))) / 3
			scales.set(node, known)
		}
		return known
	}
	const place = (node: RigNode | null): Place => {
		if (!node) return [0, 0, 0]
		const from = place(node.parent)
		const off = turned(turn(node.parent), node.translation)
		const size = scale(node.parent)
		return [from[0] + off[0] * size, from[1] + off[1] * size, from[2] + off[2] * size]
	}
	return { turn, scale, place }
}

/** Where a node is in the world as the file's nodes say, its bind aside: how big a skeleton is */
function worldOf(node: RigNode): { place: Place; turn: readonly number[]; scale: readonly number[] } {
	if (!node.parent) return { place: [...node.translation] as Place, turn: node.rotation, scale: node.scale }
	const up = worldOf(node.parent)
	const off = turned(up.turn, [node.translation[0] * up.scale[0], node.translation[1] * up.scale[1], node.translation[2] * up.scale[2]])
	return {
		place: [up.place[0] + off[0], up.place[1] + off[1], up.place[2] + off[2]],
		turn: times(up.turn, node.rotation),
		scale: [up.scale[0] * node.scale[0], up.scale[1] * node.scale[1], up.scale[2] * node.scale[2]]
	}
}

/** The shortest turn that takes one way to another; none where either is no way at all */
function turnBetween(from: readonly number[], to: readonly number[]): Turn {
	const [a, b] = [Math.hypot(...from), Math.hypot(...to)]
	if (a < 1e-9 || b < 1e-9) return [0, 0, 0, 1]
	const [ax, ay, az] = from.map((value) => value / a)
	const [bx, by, bz] = to.map((value) => value / b)
	const dot = ax * bx + ay * by + az * bz
	if (dot < -0.999999) {
		// opposite ways: half way round anything square to it
		const [x, y, z] = Math.abs(ax) < 0.9 ? [0, -az, ay] : [az, 0, -ax]
		const length = Math.hypot(x, y, z)
		return [x / length, y / length, z / length, 0]
	}
	const turn: Turn = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx, 1 + dot]
	const length = Math.hypot(...turn)
	return turn.map((value) => value / length) as Turn
}

/**
 * The model's skeleton as it stands in the file's rest pose, each node's turn in the world: each bone mapped turned the
 * shortest way until it points as the file's bone points at rest (at the one bone mapped that hangs from it; a bone with
 * several, or none, as the bone above it was turned), each other bone carried by the one it hangs from. This is what a
 * key at the file's rest looks like on the model: arms straight out where the file's are, whatever its own rest
 */
function restInFile(sourceRest: Rest, targetRest: Rest, mapped: ReadonlyMap<RigNode, RigNode>): (node: RigNode | null) => Turn {
	const sourceOf = new Map([...mapped].map(([source, target]) => [target, source]))
	const above = (node: RigNode) => {
		for (let up = node.parent; up; up = up.parent) if (mapped.has(up)) return up
		return null
	}
	const hanging = new Map<RigNode, RigNode[]>()
	for (const node of mapped.keys()) {
		const up = above(node)
		if (up) hanging.set(up, [...(hanging.get(up) ?? []), node])
	}
	const way = (rest: Rest, from: RigNode, to: RigNode) => {
		const [a, b] = [rest.place(from), rest.place(to)]
		return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
	}
	const aligned = new Map<RigNode, Turn>()
	const align = (source: RigNode | null): Turn => {
		if (!source) return [0, 0, 0, 1]
		let known = aligned.get(source)
		if (known) return known
		const children = hanging.get(source) ?? []
		if (children.length === 1) {
			const target = mapped.get(source)!
			known = turnBetween(way(targetRest, target, mapped.get(children[0])!), way(sourceRest, source, children[0]))
		} else known = align(above(source))
		aligned.set(source, known)
		return known
	}
	const turns = new Map<RigNode, Turn>()
	const turn = (node: RigNode | null): Turn => {
		if (!node) return [0, 0, 0, 1]
		let known = turns.get(node)
		if (known) return known
		const source = sourceOf.get(node)
		known = source
			? times(align(source), targetRest.turn(node))
			: times(turn(node.parent), times(inverse(targetRest.turn(node.parent)), targetRest.turn(node)))
		turns.set(node, known)
		return known
	}
	return turn
}

/**
 * What puts clips of one skeleton on another: `source`'s nodes and `target`'s, each listed once, `joints` the target's
 * bones a clip holds that it does not move. Gives a function of a clip's channels and its length (in the keys' unit) to
 * the channels on the target's bones. A pose reads the same on both: for a bone at the end of a chain of bones mapped, it
 * points in the world where the file's bone points, however each rig's bones lie and whatever pose each was made in
 * (arms straight out onto arms hanging: the clip's keys are poses, and are kept). The model is first stood in the file's
 * rest (`restInFile`), and a turn is taken from the file's rest and put on that. A bone's place stays the model's own,
 * so its proportions stay; only the topmost bones mapped go where the clip takes them, as far as the model is big
 * against the file's. Every other bone hangs as it does at rest, so that a clip leaves nothing as the last one left it
 *
 * @internal
 */
export function retargetRig<S extends RigNode, T extends RigNode>(
	source: readonly S[],
	target: readonly T[],
	bones: Readonly<BoneMap>,
	joints: readonly T[]
): (channels: readonly RigChannel<S>[], length: number, keep?: (bone: T) => boolean) => { channels: RigChannel<T>[]; bones: T[] } {
	const from = new Map<string, RigNode>(source.map((node) => [node.name, node]))
	const to = new Map<string, RigNode>(target.map((node) => [node.name, node]))
	/** The file's bones mapped to a bone of the model, by node */
	const mapped = new Map<RigNode, RigNode>()
	for (const [name, bone] of Object.entries(bones)) {
		const a = from.get(name)
		const b = to.get(bone)
		if (a && b) mapped.set(a, b)
	}
	const sourceRest = restOf()
	const targetRest = restOf()
	const standing = restInFile(sourceRest, targetRest, mapped)
	const hasMappedAbove = (node: RigNode) => {
		for (let up = node.parent; up; up = up.parent) if (mapped.has(up)) return true
		return false
	}
	// how big the model is against the file: the farthest bone mapped from the topmost, in each
	const span = (nodes: readonly RigNode[]) => {
		const top = nodes[0] && worldOf(nodes[0]).place
		return top ? Math.max(...nodes.map((node) => Math.hypot(...worldOf(node).place.map((value, i) => value - top[i])))) : 0
	}
	const sources = [...mapped.keys()].sort((a, b) => Number(hasMappedAbove(a)) - Number(hasMappedAbove(b)))
	const sourceSpan = span(sources)
	const targetSpan = span(sources.map((node) => mapped.get(node)!))
	const ratio = sourceSpan > 1e-6 && targetSpan > 1e-6 ? targetSpan / sourceSpan : 1

	return (channels, length, keep = () => true) => {
		const out: RigChannel<T>[] = []
		const moved = new Set<RigNode>()
		const turnedBones = new Set<RigNode>()
		const placed = new Set<RigNode>()
		for (const { node, path, keys, values, interpolation } of channels) {
			const bone = mapped.get(node) as T | undefined
			if (!bone || !keep(bone)) continue
			// (what is done to a turn is linear in its parts, so to a cubic key's tangents too)
			const isValue = (i: number) => interpolation !== 'CUBICSPLINE' || i % 3 === 1
			if (path === 'rotation') {
				// from the file's bone's turn to the model's: in by the parents as each stands in the file's rest, out by the bones
				const before = times(inverse(standing(bone.parent)), sourceRest.turn(node.parent))
				const after = times(inverse(sourceRest.turn(node)), standing(bone))
				const made = new Float32Array(values.length)
				for (let i = 0; i < values.length / 4; i++) {
					const at = i * 4
					made.set(times(times(before, [values[at], values[at + 1], values[at + 2], values[at + 3]]), after), at)
				}
				out.push({ node: bone, path, keys, values: made, interpolation })
				moved.add(bone)
				turnedBones.add(bone)
			} else if (!hasMappedAbove(node)) {
				const rest = node.translation
				const home = bone.translation
				const fromScale = sourceRest.scale(node.parent)
				const toScale = targetRest.scale(bone.parent)
				const fromTurn = sourceRest.turn(node.parent)
				const toTurn = inverse(standing(bone.parent))
				const made = new Float32Array(values.length)
				for (let i = 0; i < values.length / 3; i++) {
					const at = i * 3
					const value = [values[at], values[at + 1], values[at + 2]]
					const off = isValue(i) ? value.map((each, axis) => each - rest[axis]) : value
					const world = turned(fromTurn, off).map((each) => (each * fromScale * ratio) / toScale)
					const back = turned(toTurn, world)
					made.set(isValue(i) ? back.map((each, axis) => each + home[axis]) : back, at)
				}
				out.push({ node: bone, path, keys, values: made, interpolation })
				moved.add(bone)
				placed.add(bone)
			}
		}
		// the rest of the skeleton held: bones the last clip moved do not stay where it left them
		for (const joint of joints) {
			if (!keep(joint)) continue
			const whole = [0, length]
			if (!turnedBones.has(joint)) {
				const [x, y, z, w] = times(inverse(standing(joint.parent)), standing(joint))
				out.push({ node: joint, path: 'rotation', keys: whole, values: [x, y, z, w, x, y, z, w], interpolation: 'LINEAR' })
			}
			if (!placed.has(joint)) {
				const [x, y, z] = joint.translation
				out.push({ node: joint, path: 'translation', keys: whole, values: [x, y, z, x, y, z], interpolation: 'LINEAR' })
			}
		}
		return { channels: out, bones: [...moved] as T[] }
	}
}
