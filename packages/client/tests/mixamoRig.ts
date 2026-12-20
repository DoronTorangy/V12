/**
 * An animation file of a Mixamo-named rig, made here, for the tests that lay a clip of another rig onto the shared art's
 * (`retargetedClip`): Mixamo's bone names (`mixamorig:Hips`…) and their tree, its armature at a hundredth (centimetres,
 * as Mixamo's files are), a skin of its joints and no mesh, and one clip of 3.4 seconds at 60 keys a second in which
 * every bone turns (a wave of the arms, a sway of the body, steps of the legs) and the hips rise and fall. The repository
 * carries no file of Mixamo's (Adobe's terms let a game carry them, not a source tree): this one is the repository's own
 */

/** Each bone: its parent, and where it sits under it, in centimetres */
const BONES: [name: string, parent: string | undefined, at: [number, number, number]][] = [
	['Hips', undefined, [0, 100, 0]],
	['Spine', 'Hips', [0, 10, 0]],
	['Spine1', 'Spine', [0, 12, 0]],
	['Spine2', 'Spine1', [0, 13, 0]],
	['Neck', 'Spine2', [0, 15, 0]],
	['Head', 'Neck', [0, 10, 0]],
	['HeadTop_End', 'Head', [0, 18, 0]],
	['LeftShoulder', 'Spine2', [6, 12, 0]],
	['LeftArm', 'LeftShoulder', [0, 12, 0]],
	['LeftForeArm', 'LeftArm', [0, 27, 0]],
	['LeftHand', 'LeftForeArm', [0, 25, 0]],
	['RightShoulder', 'Spine2', [-6, 12, 0]],
	['RightArm', 'RightShoulder', [0, 12, 0]],
	['RightForeArm', 'RightArm', [0, 27, 0]],
	['RightHand', 'RightForeArm', [0, 25, 0]],
	['LeftUpLeg', 'Hips', [9, -6, 0]],
	['LeftLeg', 'LeftUpLeg', [0, -42, 0]],
	['LeftFoot', 'LeftLeg', [0, -40, 0]],
	['LeftToeBase', 'LeftFoot', [0, -8, 12]],
	['LeftToe_End', 'LeftToeBase', [0, 0, 8]],
	['RightUpLeg', 'Hips', [-9, -6, 0]],
	['RightLeg', 'RightUpLeg', [0, -42, 0]],
	['RightFoot', 'RightLeg', [0, -40, 0]],
	['RightToeBase', 'RightFoot', [0, -8, 12]],
	['RightToe_End', 'RightToeBase', [0, 0, 8]]
]

/** The bones that do not move: the ends Mixamo's tool adds */
const STILL = new Set(['HeadTop_End', 'LeftToe_End', 'RightToe_End'])

const KEYS = 206
const STEP = 1 / 60

/** A turn about an axis, as a quaternion */
function turn(axis: [number, number, number], angle: number): [number, number, number, number] {
	const s = Math.sin(angle / 2)
	return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

/** How each bone turns at a time, by its name: the arms wave, the legs step, the body sways */
function poseOf(name: string, index: number, t: number): [number, number, number, number] {
	const phase = index * 0.37
	if (name.includes('Arm')) return turn([0, 0, name.startsWith('Left') ? 1 : -1], 0.9 + 0.6 * Math.sin(t * 4 + phase))
	if (name.includes('Leg') || name.includes('Foot')) return turn([1, 0, 0], 0.45 * Math.sin(t * 3 + (name.startsWith('Left') ? 0 : Math.PI)))
	if (name.includes('Hand') || name.includes('Shoulder')) return turn([0, 1, 0], 0.3 * Math.sin(t * 5 + phase))
	return turn([0, 1, 0], 0.15 * Math.sin(t * 2 + phase))
}

/** The file's bytes: a GLB of the rig, its skin and its clip */
export function mixamoRigClip(): ArrayBuffer {
	const names = BONES.map(([name]) => name)
	const moving = BONES.filter(([name]) => !STILL.has(name))
	const times = Float32Array.from({ length: KEYS }, (_, i) => (i + 1) * STEP)
	const chunks: Float32Array[] = [times]
	const accessors: object[] = [{ bufferView: 0, componentType: 5126, count: KEYS, type: 'SCALAR', min: [times[0]], max: [times[KEYS - 1]] }]
	const channels: object[] = []
	const samplers: object[] = []
	const add = (values: Float32Array, type: 'VEC3' | 'VEC4', node: number, path: 'rotation' | 'translation') => {
		chunks.push(values)
		accessors.push({ bufferView: chunks.length - 1, componentType: 5126, count: KEYS, type })
		samplers.push({ input: 0, output: accessors.length - 1, interpolation: 'LINEAR' })
		channels.push({ sampler: samplers.length - 1, target: { node, path } })
	}
	moving.forEach(([name], index) => {
		const values = new Float32Array(KEYS * 4)
		for (let i = 0; i < KEYS; i++) values.set(poseOf(name, index, times[i]), i * 4)
		add(values, 'VEC4', names.indexOf(name), 'rotation')
	})
	// the hips rise and fall as it steps
	const hips = new Float32Array(KEYS * 3)
	for (let i = 0; i < KEYS; i++) hips.set([0, 100 + 3 * Math.sin(times[i] * 6), 0], i * 3)
	add(hips, 'VEC3', 0, 'translation')
	// the skin's inverse binds: each joint's place in the armature, undone (no turns at rest)
	const world = new Map<string, [number, number, number]>()
	const binds = new Float32Array(names.length * 16)
	BONES.forEach(([name, parent, at], i) => {
		const base = parent ? world.get(parent)! : [0, 0, 0]
		const here: [number, number, number] = [base[0] + at[0], base[1] + at[1], base[2] + at[2]]
		world.set(name, here)
		binds.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -here[0], -here[1], -here[2], 1], i * 16)
	})
	chunks.push(binds)
	accessors.push({ bufferView: chunks.length - 1, componentType: 5126, count: names.length, type: 'MAT4' })

	const armature = names.length
	const nodes = [
		...BONES.map(([name, , at]) => ({
			name: `mixamorig:${name}`,
			translation: at,
			rotation: [0, 0, 0, 1],
			...(BONES.some(([, parent]) => parent === name) && { children: BONES.flatMap(([, parent], i) => (parent === name ? [i] : [])) })
		})),
		{ name: 'Armature', children: [0], scale: [0.01, 0.01, 0.01] }
	]
	let offset = 0
	const bufferViews = chunks.map((chunk) => {
		const view = { buffer: 0, byteOffset: offset, byteLength: chunk.byteLength }
		offset += chunk.byteLength
		return view
	})
	const gltf = {
		asset: { version: '2.0', generator: 'v12 tests (mixamoRig.ts)' },
		scene: 0,
		scenes: [{ nodes: [armature] }],
		nodes,
		skins: [{ joints: names.map((_, i) => i), skeleton: 0, inverseBindMatrices: accessors.length - 1 }],
		animations: [{ name: 'wave', channels, samplers }],
		accessors,
		bufferViews,
		buffers: [{ byteLength: offset }]
	}
	const json = new TextEncoder().encode(JSON.stringify(gltf))
	const jsonLength = Math.ceil(json.length / 4) * 4
	const binLength = Math.ceil(offset / 4) * 4
	const out = new ArrayBuffer(12 + 8 + jsonLength + 8 + binLength)
	const view = new DataView(out)
	const bytes = new Uint8Array(out)
	view.setUint32(0, 0x46546c67, true)
	view.setUint32(4, 2, true)
	view.setUint32(8, out.byteLength, true)
	view.setUint32(12, jsonLength, true)
	view.setUint32(16, 0x4e4f534a, true)
	bytes.fill(0x20, 20, 20 + jsonLength)
	bytes.set(json, 20)
	view.setUint32(20 + jsonLength, binLength, true)
	view.setUint32(24 + jsonLength, 0x004e4942, true)
	let at = 28 + jsonLength
	for (const chunk of chunks) {
		bytes.set(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength), at)
		at += chunk.byteLength
	}
	return out
}
