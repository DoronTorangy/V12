/**
 * The room each figure of the trophy room takes as it stands there, measured off its model and off all it holds, in its
 * pose, in every state it has: how low its feet are, how wide it stands, how high and how far to a side it reaches, and its
 * outline all round at every height (`Shape.hull`), which its camera keeps out of. In cells, as large as it stands
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { type Accessor, type Animation, type Document, type Node, NodeIO, type vec3, type vec4 } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { AROUND, type Shape, STEP, UPWARDS, written } from '../src/menu/places/trophyHull'

const MODELS = join(import.meta.dirname, '../../../packages/folk/public/models/folk')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const files = new Map<string, Promise<Document>>()
const read = (name: string): Promise<Document> => {
	const kept = files.get(name)
	if (kept) return kept
	const made = io.read(join(MODELS, `${name}.glb`))
	files.set(name, made)
	return made
}
export const hasModel = (name: string): boolean => existsSync(join(MODELS, `${name}.glb`))

type Matrix = Float64Array
const multiply = (a: ArrayLike<number>, b: ArrayLike<number>): Matrix => {
	const out = new Float64Array(16)
	for (let column = 0; column < 4; column++)
		for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k]
	return out
}
const composed = ([x, y, z]: vec3, [qx, qy, qz, qw]: vec4, [sx, sy, sz]: vec3): Matrix =>
	Float64Array.from([
		(1 - 2 * (qy * qy + qz * qz)) * sx,
		2 * (qx * qy + qz * qw) * sx,
		2 * (qx * qz - qy * qw) * sx,
		0,
		2 * (qx * qy - qz * qw) * sy,
		(1 - 2 * (qx * qx + qz * qz)) * sy,
		2 * (qy * qz + qx * qw) * sy,
		0,
		2 * (qx * qz + qy * qw) * sz,
		2 * (qy * qz - qx * qw) * sz,
		(1 - 2 * (qx * qx + qy * qy)) * sz,
		0,
		x,
		y,
		z,
		1
	])

/** What a channel gives at a moment: straight between two keys, a turn the short way round */
function sampled(times: Accessor, values: Accessor, at: number, turns: boolean): number[] {
	const keys = times.getArray()!
	let next = 0
	while (next < keys.length && keys[next] < at) next++
	const [i, j] = [Math.max(0, next - 1), Math.min(keys.length - 1, next)]
	const [a, b]: [number[], number[]] = [[], []]
	values.getElement(i, a)
	values.getElement(j, b)
	const share = i === j ? 0 : (at - keys[i]) / (keys[j] - keys[i])
	const way = turns && a.reduce((sum, each, k) => sum + each * b[k], 0) < 0 ? -1 : 1
	const out = a.map((each, k) => each + (b[k] * way - each) * share)
	const long = turns ? Math.hypot(...out) : 1
	return out.map((each) => each / long)
}

/** Where every node of a model is at a moment of a clip, by its name */
function posed(document: Document, clip: Animation | undefined, at: number, turns: readonly { bone: string; angle: number }[]): Map<string, Matrix> {
	const moved = new Map<string, Partial<Record<string, number[]>>>()
	for (const channel of clip?.listChannels() ?? []) {
		const [node, path, sampler] = [channel.getTargetNode(), channel.getTargetPath(), channel.getSampler()]
		if (!node || !path || !sampler) continue
		const of = moved.get(node.getName()) ?? {}
		of[path] = sampled(sampler.getInput()!, sampler.getOutput()!, at, path === 'rotation')
		moved.set(node.getName(), of)
	}
	const out = new Map<string, Matrix>()
	const walk = (node: Node, parent: Matrix | undefined) => {
		const own = moved.get(node.getName()) ?? {}
		const local = composed(
			(own.translation as vec3) ?? node.getTranslation(),
			(own.rotation as vec4) ?? node.getRotation(),
			(own.scale as vec3) ?? node.getScale()
		)
		let world = parent ? multiply(parent, local) : local
		const turn = turns.find((each) => each.bone === node.getName())
		if (turn) {
			// (about the world's up, through the bone; a model's x is the world's turned round, and so is the turn)
			const spun = composed([0, 0, 0], [0, Math.sin(-turn.angle / 2), 0, Math.cos(turn.angle / 2)], [1, 1, 1])
			const [x, y, z] = [world[12], world[13], world[14]]
			world = multiply(spun, world)
			world.set([x, y, z], 12)
		}
		out.set(node.getName(), world)
		for (const child of node.listChildren()) walk(child, world)
	}
	for (const node of document.getRoot().getDefaultScene()?.listChildren() ?? document.getRoot().listScenes()[0].listChildren()) walk(node, undefined)
	return out
}

/** Every place of a model's surface, close enough together that none of its edges is stepped over: as it is posed, or hung on a joint */
function surface(
	document: Document,
	nodes: Map<string, Matrix>,
	hung: Matrix | undefined,
	each: (x: number, y: number, z: number, loose: boolean) => void
): void {
	for (const node of document.getRoot().listNodes()) {
		const mesh = node.getMesh()
		if (!mesh) continue
		const skin = hung ? null : node.getSkin()
		const joints = skin?.listJoints().map((joint, index) => {
			const inverse: number[] = []
			skin.getInverseBindMatrices()!.getElement(index, inverse)
			return multiply(nodes.get(joint.getName())!, inverse)
		})
		const names = skin?.listJoints().map((joint) => joint.getName()) ?? []
		const still = hung ? multiply(hung, node.getWorldMatrix()) : nodes.get(node.getName())!
		for (const part of mesh.listPrimitives()) {
			const place = part.getAttribute('POSITION')!
			const [bones, weights] = [part.getAttribute('JOINTS_0'), part.getAttribute('WEIGHTS_0')]
			const at = new Float64Array(place.getCount() * 3)
			// (what trails off it as smoke: nobody stands on that)
			const loose = new Uint8Array(place.getCount())
			const [p, b, w]: [number[], number[], number[]] = [[], [], []]
			for (let index = 0; index < place.getCount(); index++) {
				place.getElement(index, p)
				const add = (matrix: Matrix, share: number) => {
					for (let axis = 0; axis < 3; axis++)
						at[index * 3 + axis] += (matrix[axis] * p[0] + matrix[4 + axis] * p[1] + matrix[8 + axis] * p[2] + matrix[12 + axis]) * share
				}
				if (!joints || !bones || !weights) add(still, 1)
				else {
					bones.getElement(index, b)
					weights.getElement(index, w)
					const all = w[0] + w[1] + w[2] + w[3] || 1
					loose[index] = names[b[w.indexOf(Math.max(...w))]].startsWith('smoke') ? 1 : 0
					for (let k = 0; k < 4; k++) if (w[k]) add(joints[b[k]], w[k] / all)
				}
			}
			const order = part.getIndices()?.getArray()
			const count = order?.length ?? place.getCount()
			for (let corner = 0; corner < count; corner++) {
				const from = (order ? order[corner] : corner) * 3
				const next = corner % 3 === 2 ? corner - 2 : corner + 1
				const to = (order ? order[next] : next) * 3
				const long = Math.hypot(at[to] - at[from], at[to + 1] - at[from + 1], at[to + 2] - at[from + 2])
				const steps = Math.min(200, Math.max(1, Math.ceil(long / 0.08)))
				for (let step = 0; step < steps; step++) {
					const share = step / steps
					each(
						at[from] + (at[to] - at[from]) * share,
						at[from + 1] + (at[to + 1] - at[from + 1]) * share,
						at[from + 2] + (at[to + 2] - at[from + 2]) * share,
						!!loose[from / 3]
					)
				}
			}
		}
	}
}

export interface Posed {
	/** Its model's file, and the files of what it holds in each state, by the joint they hang on */
	model: string
	hold: readonly { src: string; at: string }[]
}

/** The shape of one as it stands: `states` its models, whole first; `size` how large it stands; `tall` how high it is */
export async function shapeOf(
	states: readonly Posed[],
	pose: { clip: string; at: number; turn?: number; poise?: readonly { bone: string; angle: number }[] },
	strikes: readonly { clip: string; seconds: number }[],
	size: number,
	tall: number,
	flies: boolean
): Promise<Shape> {
	const whole = await read(states[0].model)
	const clipOf = (document: Document, name: string) =>
		[document, whole].flatMap((each) => each.getRoot().listAnimations()).find((each) => each.getName() === name)
	let [foot, top, reach, stands] = [Infinity, 0, 0, 0]
	const every: [x: number, y: number, z: number][] = []
	const near = (low: number) => low + tall * 0.05
	for (const [index, state] of states.entries()) {
		const document = await read(state.model)
		const nodes = posed(document, clipOf(document, pose.clip), pose.at, pose.poise ?? [])
		const [body, firm]: [[number, number, number][], [number, number, number][]] = [[], []]
		surface(document, nodes, undefined, (x, y, z, loose) => {
			body.push([-x * size, y * size, z * size])
			if (!loose) firm.push(body[body.length - 1])
		})
		const low = firm.reduce((least, [, y]) => Math.min(least, y), Infinity)
		if (!index) foot = low
		for (const [x, y, z] of firm) if (y < near(low)) stands = Math.max(stands, Math.hypot(x, z))
		for (const each of body) every.push(each)
		for (const held of state.hold) {
			const joint = nodes.get(held.at)
			if (joint) surface(await read(held.src), nodes, joint, (x, y, z) => void every.push([-x * size, y * size, z * size]))
		}
	}
	// (its feet on the stone: who is not in the air is put down, or up, by as much as its pose has them off it)
	const drop = flies ? 0 : foot
	const turn = pose.turn ?? 0
	for (const [x, y, z] of every) {
		top = Math.max(top, y - drop)
		reach = Math.max(reach, x * Math.cos(turn) + z * Math.sin(turn))
	}
	let fore = 0
	for (const [x, y, z] of every) if (y - drop > top / 2) fore = Math.max(fore, z * Math.cos(turn) - x * Math.sin(turn))
	const hull = new Float64Array(AROUND * UPWARDS)
	for (const [x, y, z] of every) {
		const up = Math.min(UPWARDS - 1, Math.max(0, Math.floor(((y - drop) / top) * UPWARDS)))
		const round = Math.floor((((Math.atan2(x, z) / (Math.PI * 2)) % 1) + 1) * AROUND) % AROUND
		hull[up * AROUND + round] = Math.max(hull[up * AROUND + round], Math.hypot(x, z))
	}
	// the blow: how far out it comes all round, at any height, over the whole of it
	const swing = new Float64Array(AROUND)
	for (let moment = 0; moment < strikes.length * 15; moment++) {
		const strike = strikes[Math.floor(moment / 15)]
		const nodes = posed(whole, clipOf(whole, strike.clip), (strike.seconds * (moment % 15)) / 14, [])
		const out = (x: number, _y: number, z: number) => {
			const round = Math.floor((((Math.atan2(-x, z) / (Math.PI * 2)) % 1) + 1) * AROUND) % AROUND
			swing[round] = Math.max(swing[round], Math.hypot(x, z) * size)
		}
		surface(whole, nodes, undefined, out)
		for (const held of states[0].hold) if (nodes.has(held.at)) surface(await read(held.src), nodes, nodes.get(held.at), out)
	}
	const round = (value: number) => Math.round(value * 100) / 100
	return {
		drop: round(drop),
		stands: flies ? 0 : round(stands),
		top: round(top),
		reach: round(reach),
		fore: round(fore),
		hull: written(hull, STEP),
		swing: written(swing, STEP)
	}
}
