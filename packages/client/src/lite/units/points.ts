/**
 * The places on a model by name (`ModelDef.points`: where its shots leave from, a hand, the top of its head), and
 * the nodes of its file by theirs (`handslot.r`): where one is in the world now, for what is drawn on a unit or from
 * it (the client's `kit.point`).
 *
 * A place is kept as a joint and a point bound to it: where the place is in the pose the rig was bound in, as a
 * vertex of the skin would be. Where it is now is then the joint's matrix of the unit's pose times that point, which
 * is read from the row the unit is drawn from: its own row of the poses' texture, or the row of its model's bake it
 * shows. So a baked copy's hand is where its frame has it, with no skeleton made for the asking (the client
 * answers a copy from its model's rest, or gives it a skeleton for a while).
 *
 * A place on no node, or on one no joint is above, stands on the model as it rests.
 */
import type { ModelDef } from '#client/client/looks'
import { times } from '../scenery/gltf'
import { inverseOf, restMatrix } from './gltfSkin'
import type { Rig } from './skeleton'

/**
 * A place on a model: the joint that carries it (-1: none, it stands on the model), and where it is bound to it
 *
 * @beta
 */
export interface ModelPoint {
	/** The joint that carries it, in the rig's joints: -1 for none */
	joint: number
	/** In the space the skin's vertices are in (the model's, mirrored as it stands); for no joint, in the model's own */
	at: [number, number, number]
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const MIRROR = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

const through = (m: ArrayLike<number>, v: readonly number[]): [number, number, number] => [
	m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
	m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
	m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]
]

/**
 * A place of a model by its name: a point its look declares, else a node of its file. Nothing where it is neither.
 * `further`: so much more from there in the node's own units, along its own axes as the model turns it (a streak's
 * `offset` toward a blade's tip: the client's offset through the node's world matrix)
 *
 * @beta
 */
export function pointOn(rig: Rig, def: Pick<ModelDef, 'points'>, name: string, further?: readonly [number, number, number]): ModelPoint | undefined {
	const declared = def.points?.[name]
	const own = declared?.offset ?? [0, 0, 0]
	const offset = further ? [own[0] + further[0], own[1] + further[1], own[2] + further[2]] : own
	const wanted = declared ? (declared.at ?? '') : name
	const found = rig.names.indexOf(wanted)
	const empty = found < 0 ? rig.empties?.get(wanted) : undefined
	const node = empty ? empty.node : found
	// on no node of the rig: on the model itself, at its feet (a point so declared; a name that is no node is no place)
	if (node < 0) return declared ? { joint: -1, at: [offset[0], offset[1], offset[2]] } : undefined
	const jointOf = new Map<number, number>()
	rig.joints.forEach((each, joint) => jointOf.set(each, joint))
	// the nearest joint at or above the node, and the node's place under it at rest
	let under: number[] = empty ? empty.place : IDENTITY
	let above = node
	while (above >= 0 && !jointOf.has(above)) {
		under = times(restMatrix(rig, above), under)
		above = rig.parents[above]
	}
	if (above < 0) return { joint: -1, at: through(times(MIRROR, under), offset) }
	const joint = jointOf.get(above)!
	const bind = Array.from(rig.inverseBind.subarray(joint * 16, joint * 16 + 16))
	return { joint, at: through(times(inverseOf(bind), under), offset) }
}

/**
 * Where a place is in the world: by its joint's matrix in a row of poses (`row`: sixteen floats a joint from `at`),
 * then the model's own matrix in the world (`model`, a point a row before it). Into `out`
 *
 * @beta
 */
export function pointInto(
	point: ModelPoint,
	row: Float32Array | undefined,
	at: number,
	model: Float32Array,
	out: { x: number; y: number; z: number }
): void {
	let [x, y, z] = point.at
	if (point.joint >= 0 && row) {
		const m = at + point.joint * 16
		const px = row[m] * x + row[m + 4] * y + row[m + 8] * z + row[m + 12]
		const py = row[m + 1] * x + row[m + 5] * y + row[m + 9] * z + row[m + 13]
		const pz = row[m + 2] * x + row[m + 6] * y + row[m + 10] * z + row[m + 14]
		x = px
		y = py
		z = pz
	}
	out.x = x * model[0] + y * model[4] + z * model[8] + model[12]
	out.y = x * model[1] + y * model[5] + z * model[9] + model[13]
	out.z = x * model[2] + y * model[6] + z * model[10] + model[14]
}
