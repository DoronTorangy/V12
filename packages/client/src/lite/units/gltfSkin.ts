/**
 * A model with a skeleton read from its file without Babylon: beside what `scenery/gltf.ts` reads of a binary glTF
 * (and through its reader: `openGlb`), the skin (its joints, their inverse binds, each vertex's four joints and
 * their weights), the nodes the joints hang from with the pose they rest in, and the file's animations as clips.
 *
 * What comes out is as the units draw it (`skeleton.ts`):
 * - the vertices of the skinned meshes as the file has them (a skinned mesh's own node does not move it), mirrored
 *   across x into the left-handed world, the mirror in the rig too; the parts of one material one piece (the
 *   client's `mergeSkinned`: the knight's nine meshes are one draw);
 * - a mesh that hangs rigid from a joint (a helmet on the head, a sword in a hand's slot) bound to that joint,
 *   weight 1, where its node puts it (the client's `boundToBone`): moved by the same skinning as the rest;
 * - the faces wound to face where their normals do in the pose the file is in (`facesOut`);
 * - clips with their keys as frames at 60 a second, as Babylon's loader counts them; a clip's keys that many
 *   tracks share kept once (`timelines`). A file of clips alone (a rig's: `asset.extras.clips`) is laid on a model's
 *   rig by its nodes' names (`clipsOnto`).
 *
 * A file with no skin (a building, a cart) can be read as one all the same (`rigid`): each node that carries a mesh
 * is a joint its mesh is bound to wholly, so the same shader draws it, a clip of the file moves its parts, and a
 * part can be left out by its node (`Skeleton.show`). With more such nodes than a pose's row has joints, the nodes
 * at the top are the joints and everything under each moves as one.
 *
 * One skin a file: the first (none of the games' models has two). No morph targets.
 */
import { computeNormals, type Gltf, type ModelImage, type ModelMaterial, nodeMatrix, openGlb, times } from '../scenery/gltf'
import { surfacesOf } from '../scenery/surfaces'
import { type Clip, CLIP_FPS, CUBIC, LINEAR, POSE_FLOATS, type Rig, ROTATION, SCALE, STEP, type Track, TRANSLATION } from './skeleton'

/** The triangles of one material of a skinned model, mirrored into the left-handed world, in the pose it was bound in */
export interface SkinnedPiece {
	material: ModelMaterial
	/** The node it is of, by its name, where its file is read with its parts by name (`SkinnedOptions.merge: false`) */
	part?: string
	positions: Float32Array
	normals: Float32Array
	uvs: Float32Array
	/** Four joints a vertex (as floats: the shader's streams are), and how much each moves it */
	joints: Float32Array
	weights: Float32Array
	indices: Uint32Array
	/** What of it is of which surface (`_SURFACE`, `scenery/surfaces.ts`), three floats a vertex: where its file says so alone */
	surfaces?: Float32Array
}

export interface SkinnedFile {
	rig: Rig
	pieces: SkinnedPiece[]
	images: ModelImage[]
	/** The file's own animations */
	clips: Clip[]
	/** The files of clips its rig is played with (`asset.extras.clips`), beside it */
	clipFiles: string[]
	/** The surfaces it says it is made of, by their names (`asset.extras.surfaces`): what its pieces' `surfaces` count */
	surfaces?: readonly string[]
	/**
	 * Every node of the file as it is written, the rig's and the others (a mesh's, a slot's): what an animation
	 * file is retargeted by (`animationFile.ts`), which reads a rig as its file has it
	 */
	nodes: FileNode[]
	/** The box around it in the pose the file is in */
	min: [number, number, number]
	max: [number, number, number]
	triangles: number
}

/** A node of a file as it is written: its name, the node it hangs from (-1: none), its place, turn and size, and its bind where a skin has one */
export interface FileNode {
	name: string
	parent: number
	pose: number[]
	inverseBind?: number[]
}

export interface SkinGltf extends Gltf {
	asset?: { extras?: { clips?: string[] } }
	nodes?: (NonNullable<Gltf['nodes']>[number] & { name?: string; skin?: number })[]
	skins?: { joints: number[]; inverseBindMatrices?: number; skeleton?: number }[]
	animations?: {
		name?: string
		channels: { sampler: number; target: { node?: number; path: string } }[]
		samplers: { input: number; output: number; interpolation?: string }[]
	}[]
}

/** What stands a file in the left-handed world: its x mirrored */
export const MIRROR = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** The inverse of a matrix by columns that has no perspective */
export function inverseOf(m: ArrayLike<number>): number[] {
	const a = m[0]
	const b = m[1]
	const c = m[2]
	const d = m[4]
	const e = m[5]
	const f = m[6]
	const g = m[8]
	const h = m[9]
	const i = m[10]
	const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e) || 1
	const out = new Array<number>(16).fill(0)
	out[0] = (e * i - f * h) / det
	out[1] = (c * h - b * i) / det
	out[2] = (b * f - c * e) / det
	out[4] = (f * g - d * i) / det
	out[5] = (a * i - c * g) / det
	out[6] = (c * d - a * f) / det
	out[8] = (d * h - e * g) / det
	out[9] = (b * g - a * h) / det
	out[10] = (a * e - b * d) / det
	out[12] = -(out[0] * m[12] + out[4] * m[13] + out[8] * m[14])
	out[13] = -(out[1] * m[12] + out[5] * m[13] + out[9] * m[14])
	out[14] = -(out[2] * m[12] + out[6] * m[13] + out[10] * m[14])
	out[15] = 1
	return out
}

/** A node's pose as written in a file: its place, its turn, its size (a node written as a matrix is taken apart) */
export function poseOf(node: NonNullable<Gltf['nodes']>[number]): number[] {
	if (!node.matrix) return [...(node.translation ?? [0, 0, 0]), ...(node.rotation ?? [0, 0, 0, 1]), ...(node.scale ?? [1, 1, 1])]
	const m = node.matrix
	const sx = Math.hypot(m[0], m[1], m[2])
	const sy = Math.hypot(m[4], m[5], m[6])
	const sz = Math.hypot(m[8], m[9], m[10])
	const [r00, r10, r20, r01, r11, r21, r02, r12, r22] = [
		m[0] / sx,
		m[1] / sx,
		m[2] / sx,
		m[4] / sy,
		m[5] / sy,
		m[6] / sy,
		m[8] / sz,
		m[9] / sz,
		m[10] / sz
	]
	const trace = r00 + r11 + r22
	let x: number
	let y: number
	let z: number
	let w: number
	if (trace > 0) {
		const s = Math.sqrt(trace + 1) * 2
		w = s / 4
		x = (r21 - r12) / s
		y = (r02 - r20) / s
		z = (r10 - r01) / s
	} else if (r00 > r11 && r00 > r22) {
		const s = Math.sqrt(1 + r00 - r11 - r22) * 2
		w = (r21 - r12) / s
		x = s / 4
		y = (r01 + r10) / s
		z = (r02 + r20) / s
	} else if (r11 > r22) {
		const s = Math.sqrt(1 + r11 - r00 - r22) * 2
		w = (r02 - r20) / s
		x = (r01 + r10) / s
		y = s / 4
		z = (r12 + r21) / s
	} else {
		const s = Math.sqrt(1 + r22 - r00 - r11) * 2
		w = (r10 - r01) / s
		x = (r02 + r20) / s
		y = (r12 + r21) / s
		z = s / 4
	}
	return [m[12], m[13], m[14], x, y, z, w, sx, sy, sz]
}

/** Every node of a file as it is written, each joint of its skins with its bind */
export function fileNodes(gltf: SkinGltf, read: (index: number, floats: boolean) => Float32Array | Uint32Array): FileNode[] {
	const nodes = gltf.nodes ?? []
	const made: FileNode[] = nodes.map((node, index) => ({ name: node.name ?? `node ${index}`, parent: -1, pose: poseOf(node) }))
	nodes.forEach((node, index) => {
		for (const child of node.children ?? []) made[child].parent = index
	})
	for (const skin of gltf.skins ?? []) {
		if (skin.inverseBindMatrices === undefined) continue
		const binds = read(skin.inverseBindMatrices, true) as Float32Array
		skin.joints.forEach((joint, at) => (made[joint].inverseBind ??= Array.from(binds.subarray(at * 16, at * 16 + 16))))
	}
	return made
}

/** A file's animations as clips on a rig: `nodeOf` says which of the rig's nodes a node of the file is (nothing: not of it) */
export function clipsOf(
	gltf: SkinGltf,
	read: (index: number, floats: boolean) => Float32Array | Uint32Array,
	nodeOf: (node: number) => number | undefined
): Clip[] {
	return (gltf.animations ?? []).map((animation, index) => {
		const timelines: Float32Array[] = []
		const timelineOf = new Map<number, number>()
		const tracks: Track[] = []
		let from = Infinity
		let to = -Infinity
		for (const channel of animation.channels) {
			const sampler = animation.samplers[channel.sampler]
			const path =
				channel.target.path === 'translation'
					? TRANSLATION
					: channel.target.path === 'rotation'
						? ROTATION
						: channel.target.path === 'scale'
							? SCALE
							: -1
			if (path < 0 || channel.target.node === undefined) continue
			// (a clip's span is of all its keys, a track on a node the rig has not got among them: as Babylon's group's)
			let timeline = timelineOf.get(sampler.input)
			if (timeline === undefined) {
				const seconds = read(sampler.input, true) as Float32Array
				const keys = new Float32Array(seconds.length)
				for (let i = 0; i < seconds.length; i++) keys[i] = seconds[i] * CLIP_FPS
				timeline = timelines.push(keys) - 1
				timelineOf.set(sampler.input, timeline)
				if (keys.length) {
					from = Math.min(from, keys[0])
					to = Math.max(to, keys[keys.length - 1])
				}
			}
			const node = nodeOf(channel.target.node)
			if (node === undefined) continue
			const values = read(sampler.output, true) as Float32Array
			const mode = sampler.interpolation === 'STEP' ? STEP : sampler.interpolation === 'CUBICSPLINE' ? CUBIC : LINEAR
			const size = path === ROTATION ? 4 : 3
			const stride = mode === CUBIC ? size * 3 : size
			const first = mode === CUBIC ? size : 0
			let constant = true
			for (let i = stride; i < values.length && constant; i += stride)
				for (let k = 0; k < size; k++) if (values[i + first + k] !== values[first + k]) constant = false
			tracks.push({ node, path, timeline, values, mode, constant })
		}
		if (from === Infinity) from = to = 0
		return { name: animation.name ?? `clip ${index}`, from, to, timelines, tracks }
	})
}

/** What a file is read with */
export interface SkinnedOptions {
	/**
	 * A file with no skin is read as one, each node with a mesh a joint: with this many joints at most (the nodes at
	 * the top where there are more). Left out, a file with no skin is not a model with a skeleton
	 */
	rigid?: number
	/** Nodes left out with their meshes, by name (`ModelDef.hide`: a character's file comes with every weapon it could hold) */
	hide?: readonly string[]
	/**
	 * Its meshes of one material made one piece (true, as drawn), or each node's its own piece by the node's name
	 * (`false`: `ModelDef.merge`, a copy with its parts by name, what an editor picks a part of)
	 */
	merge?: boolean
}

/** The nodes of a file with nothing in them under the rig's: no pose is worked out for them, only their places are known (`pointOn`) */
function emptiesOf(nodes: NonNullable<SkinGltf['nodes']>, parentOf: Int32Array, rigOf: Int32Array): NonNullable<Rig['empties']> {
	const empties = new Map<string, { node: number; place: number[] }>()
	nodes.forEach((node, index) => {
		if (!node.name || rigOf[index] >= 0 || node.mesh !== undefined) return
		let place = nodeMatrix(node)
		let above = parentOf[index]
		for (; above >= 0 && rigOf[above] < 0; above = parentOf[above]) place = times(nodeMatrix(nodes[above]), place)
		if (above >= 0) empties.set(node.name, { node: rigOf[above], place })
	})
	return empties
}

/** Reads a model with a skeleton. Throws where the file has no skin, unless it is read as rigid */
export function parseSkinnedGlb(file: ArrayBuffer, options: SkinnedOptions = {}): SkinnedFile {
	const { gltf: plain, read, images, materials, blank } = openGlb(file)
	const gltf = plain as SkinGltf
	const nodes = gltf.nodes ?? []
	const left = new Set(options.hide ?? [])
	// who hangs from whom; the nodes of the rig: the joints and what they hang from, parents first
	const parentOf = new Int32Array(nodes.length).fill(-1)
	nodes.forEach((node, index) => {
		for (const child of node.children ?? []) parentOf[child] = index
	})
	let skin = gltf.skins?.[0]
	if (!skin?.joints.length && options.rigid) {
		// no skin: the nodes that carry meshes are the joints, or the nodes at the top they hang from where they are too many
		let carrying: number[] = []
		nodes.forEach((node, index) => {
			if (node.mesh !== undefined && !left.has(node.name ?? '')) carrying.push(index)
		})
		if (carrying.length > options.rigid) {
			const top = (index: number): number => (parentOf[index] < 0 ? index : top(parentOf[index]))
			carrying = [...new Set(carrying.map(top))]
		}
		if (carrying.length && carrying.length <= options.rigid) skin = { joints: carrying }
	}
	if (!skin?.joints.length) throw new Error('the file has no skin: not a model with a skeleton')
	const found = skin
	const inRig = new Uint8Array(nodes.length)
	for (const joint of found.joints) for (let at = joint; at >= 0 && !inRig[at]; at = parentOf[at]) inRig[at] = 1
	const order: number[] = []
	const rigOf = new Int32Array(nodes.length).fill(-1)
	const visit = (index: number): void => {
		if (!inRig[index]) return
		rigOf[index] = order.push(index) - 1
		for (const child of nodes[index].children ?? []) visit(child)
	}
	nodes.forEach((_, index) => {
		if (parentOf[index] < 0) visit(index)
	})
	const rest = new Float32Array(order.length * POSE_FLOATS)
	order.forEach((index, at) => rest.set(poseOf(nodes[index]), at * POSE_FLOATS))
	const binds = found.inverseBindMatrices === undefined ? undefined : (read(found.inverseBindMatrices, true) as Float32Array)
	// each node's matrix in the file's own space, in the pose the file is in: what a rigid mesh is bound by, and a
	// joint's bind where the file gives none
	const worldOf = new Map<number, number[]>()
	const world = (index: number): number[] => {
		let made = worldOf.get(index)
		if (!made) {
			const own = nodeMatrix(nodes[index])
			made = parentOf[index] < 0 ? own : times(world(parentOf[index]), own)
			worldOf.set(index, made)
		}
		return made
	}
	const inverseBind = new Float32Array(found.joints.length * 16)
	const bindOf: number[][] = []
	found.joints.forEach((joint, at) => {
		const bind = binds ? Array.from(binds.subarray(at * 16, at * 16 + 16)) : inverseOf(world(joint))
		bindOf.push(bind)
		// (a mirrored vertex back into the file's space, then into the joint's)
		inverseBind.set(times(bind, MIRROR), at * 16)
	})
	const jointOf = new Map(found.joints.map((joint, at) => [joint, at]))
	const rig: Rig = {
		names: order.map((index) => nodes[index].name ?? `node ${index}`),
		parents: Int16Array.from(order, (index) => (parentOf[index] < 0 ? -1 : rigOf[parentOf[index]])),
		rest,
		joints: Int16Array.from(found.joints, (joint) => rigOf[joint]),
		inverseBind,
		base: Float32Array.from(MIRROR),
		empties: emptiesOf(nodes, parentOf, rigOf)
	}

	// every mesh of the file by material: the skinned as they are, the rigid under a joint bound to it
	interface Gathered {
		material: ModelMaterial
		part?: string
		positions: number[]
		normals: number[]
		uvs: number[]
		joints: number[]
		weights: number[]
		indices: number[]
		surfaces?: number[]
	}
	const surfaces = surfacesOf(gltf.asset?.extras)
	// (by material; by node and material where its parts are kept by name)
	const gathered = new Map<unknown, Gathered>()
	const byPart = options.merge === false
	nodes.forEach((node, index) => {
		if (node.mesh === undefined || left.has(node.name ?? '')) return
		const skinned = node.skin !== undefined
		// a rigid mesh: the joint it hangs from (the nearest above it), and where it is in that joint's space as bound
		let bound = -1
		let place: number[] | undefined
		if (!skinned) {
			let above = index
			while (above >= 0 && !jointOf.has(above)) above = parentOf[above]
			if (above < 0) return
			bound = jointOf.get(above)!
			// the pose the file is in: the vertex in the file's space, which the joint's bind takes into the joint's
			// (bind⁻¹ puts a point of the joint's space where the joint was bound; the file's pose may be another)
			place = times(inverseOf(bindOf[bound]), times(inverseOf(world(above)), world(index)))
		}
		for (const primitive of gltf.meshes?.[node.mesh]?.primitives ?? []) {
			if ((primitive.mode ?? 4) !== 4 || primitive.attributes.POSITION === undefined) continue
			if (skinned && (primitive.attributes.JOINTS_0 === undefined || primitive.attributes.WEIGHTS_0 === undefined)) continue
			const material = primitive.material === undefined ? blank : materials[primitive.material]
			const key = byPart ? `${index}|${primitive.material ?? -1}` : material
			let into = gathered.get(key)
			if (!into)
				gathered.set(
					key,
					(into = {
						material,
						...(byPart && { part: node.name ?? `node ${index}` }),
						positions: [],
						normals: [],
						uvs: [],
						joints: [],
						weights: [],
						indices: []
					})
				)
			const positions = read(primitive.attributes.POSITION, true) as Float32Array
			const count = positions.length / 3
			const first = into.positions.length / 3
			const indices =
				primitive.indices === undefined ? Uint32Array.from({ length: count }, (_, i) => i) : (read(primitive.indices, false) as Uint32Array)
			const normals =
				primitive.attributes.NORMAL === undefined ? computeNormals(positions, indices) : (read(primitive.attributes.NORMAL, true) as Float32Array)
			const uvs = primitive.attributes.TEXCOORD_0 === undefined ? undefined : read(primitive.attributes.TEXCOORD_0, true)
			// (what of it is of which surface; the parts before it of none)
			const surfaceAt = surfaces ? primitive.attributes._SURFACE : undefined
			const laid = surfaceAt === undefined ? undefined : read(surfaceAt, true)
			const wide = laid ? laid.length / count : 0
			if (laid && !into.surfaces) into.surfaces = Array.from({ length: first }, () => [0, 0, -1]).flat()
			const joints = skinned ? read(primitive.attributes.JOINTS_0, false) : undefined
			const weights = skinned ? read(primitive.attributes.WEIGHTS_0, true) : undefined
			for (let i = 0; i < count; i++) {
				let x = positions[i * 3]
				let y = positions[i * 3 + 1]
				let z = positions[i * 3 + 2]
				let nx = normals[i * 3]
				let ny = normals[i * 3 + 1]
				let nz = normals[i * 3 + 2]
				if (place) {
					const m = place
					;[x, y, z] = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
					;[nx, ny, nz] = [m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz]
					const length = Math.hypot(nx, ny, nz) || 1
					nx /= length
					ny /= length
					nz /= length
				}
				// (mirrored across x, as the model stands in the world)
				into.positions.push(-x, y, z)
				into.normals.push(-nx, ny, nz)
				into.uvs.push(uvs ? uvs[i * 2] : 0, uvs ? uvs[i * 2 + 1] : 0)
				if (laid) into.surfaces!.push(laid[i * wide] / surfaces!.per, laid[i * wide + 1] / surfaces!.per, laid[i * wide + 2])
				else into.surfaces?.push(0, 0, -1)
				if (joints && weights) {
					// its four joints, their weights made to sum to one
					const sum = weights[i * 4] + weights[i * 4 + 1] + weights[i * 4 + 2] + weights[i * 4 + 3] || 1
					for (let k = 0; k < 4; k++) {
						into.joints.push(joints[i * 4 + k])
						into.weights.push(weights[i * 4 + k] / sum)
					}
				} else {
					into.joints.push(bound, 0, 0, 0)
					into.weights.push(1, 0, 0, 0)
				}
			}
			for (let t = 0; t + 2 < indices.length; t += 3) into.indices.push(first + indices[t], first + indices[t + 1], first + indices[t + 2])
		}
	})
	const pieces: SkinnedPiece[] = [...gathered.values()]
		.filter((each) => each.indices.length)
		.map((each) => ({
			material: each.material,
			...(each.part !== undefined && { part: each.part }),
			positions: Float32Array.from(each.positions),
			normals: Float32Array.from(each.normals),
			uvs: Float32Array.from(each.uvs),
			joints: Float32Array.from(each.joints),
			weights: Float32Array.from(each.weights),
			indices: Uint32Array.from(each.indices),
			...(each.surfaces && { surfaces: Float32Array.from(each.surfaces) })
		}))
	faceOut(pieces)
	const min: [number, number, number] = [Infinity, Infinity, Infinity]
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
	let triangles = 0
	for (const { positions, indices } of pieces) {
		triangles += indices.length / 3
		for (let i = 0; i < positions.length; i++) {
			const axis = i % 3
			if (positions[i] < min[axis]) min[axis] = positions[i]
			if (positions[i] > max[axis]) max[axis] = positions[i]
		}
	}
	if (!pieces.length) {
		min.fill(0)
		max.fill(0)
	}
	return {
		rig,
		nodes: fileNodes(gltf, read),
		pieces,
		images,
		clips: clipsOf(gltf, read, (node) => (rigOf[node] >= 0 ? rigOf[node] : undefined)),
		clipFiles: gltf.asset?.extras?.clips ?? [],
		...(surfaces && { surfaces: surfaces.names }),
		min,
		max,
		triangles
	}
}

/**
 * The faces of pieces wound to face where their normals do, all of them alike (the client's `facesOut`), as the
 * renderer takes a front face: (b - a) x (c - a) away from the normal in this left-handed world, as the scenery's
 * `parseGlb` winds them. (The client's rule keeps the other winding: Babylon draws the file under a mirror kept in the
 * mesh's matrix, whose negative determinant turns the culled side; here the mirror is in the vertices. Wound the
 * client's way every face was a back face: a one-sided model drawn inside out, a two-sided one lit by its far side)
 */
export function faceOut(pieces: readonly { positions: Float32Array; normals: Float32Array; indices: Uint32Array }[]): void {
	let agree = 0
	for (const { positions, normals, indices } of pieces)
		for (let t = 0; t + 2 < indices.length; t += 3) {
			const a = indices[t] * 3
			const b = indices[t + 1] * 3
			const c = indices[t + 2] * 3
			const e1x = positions[b] - positions[a]
			const e1y = positions[b + 1] - positions[a + 1]
			const e1z = positions[b + 2] - positions[a + 2]
			const e2x = positions[c] - positions[a]
			const e2y = positions[c + 1] - positions[a + 1]
			const e2z = positions[c + 2] - positions[a + 2]
			agree += Math.sign((e1y * e2z - e1z * e2y) * normals[a] + (e1z * e2x - e1x * e2z) * normals[a + 1] + (e1x * e2y - e1y * e2x) * normals[a + 2])
		}
	if (agree <= 0) return
	for (const { indices } of pieces)
		for (let t = 0; t + 2 < indices.length; t += 3) {
			const second = indices[t + 1]
			indices[t + 1] = indices[t + 2]
			indices[t + 2] = second
		}
}

/**
 * The animations of a file laid on a model's rig by its nodes' names (a rig's file of clips, `asset.extras.clips`,
 * `ModelDef.clipsFile`): a track on a node the rig has not got is passed by
 *
 * @beta
 */
export function clipsOnto(file: ArrayBuffer, rig: Rig): Clip[] {
	return layClips(namedClipsOf(file), rig)
}

/**
 * A file's clips by its own nodes' names, laid on no rig yet (`layClips`): read once a file, so that every rig it is
 * laid on plays the same keys (one copy of a clip's keys for the models of a rig whose nodes are in another order, as
 * the client's `ModelLibrary.shareKeys`)
 */
export interface NamedClips {
	/** The file's nodes' names, by their index: what a track's `node` is here */
	readonly names: readonly (string | undefined)[]
	readonly clips: readonly Clip[]
}

/** A file's clips by its nodes' names (`NamedClips`) */
export function namedClipsOf(file: ArrayBuffer): NamedClips {
	const { gltf, read } = openGlb(file)
	const nodes = (gltf as SkinGltf).nodes ?? []
	return { names: nodes.map((node) => node?.name), clips: clipsOf(gltf as SkinGltf, read, (node) => node) }
}

/** A file's clips laid on a rig's nodes by their names: each a clip of its own, its keys and timelines the file's (shared) */
export function layClips(named: NamedClips, rig: Rig): Clip[] {
	const at = new Map(rig.names.map((name, node) => [name, node]))
	return named.clips.map((clip) => ({
		...clip,
		tracks: clip.tracks.flatMap((track) => {
			const node = at.get(named.names[track.node] ?? '')
			return node === undefined ? [] : [{ ...track, node }]
		})
	}))
}

/**
 * Something held rigid by a node of a rig (`ModelDef.hold`: a sword in `handslot.r`): the pieces of its own file as
 * the scenery's reader gives them (in the left-handed world, as the client hangs a held model's own mirrored root
 * under the hand), bound to the node's joint, where the node has them in the pose the rig was bound in. Nothing
 * where the rig has no such node, or none of its joints is at or above it
 */
export function boundTo(
	rig: Rig,
	at: string,
	pieces: readonly { material: ModelMaterial; positions: Float32Array; normals: Float32Array; uvs?: Float32Array; indices: Uint32Array }[]
): SkinnedPiece[] | undefined {
	const node = rig.names.indexOf(at)
	if (node < 0) return undefined
	// the nearest joint at or above the node, and the node's place under it at rest
	const jointOfNode = new Map<number, number>()
	rig.joints.forEach((each, joint) => jointOfNode.set(each, joint))
	let under: number[] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	let above = node
	while (above >= 0 && !jointOfNode.has(above)) {
		under = times(restMatrix(rig, above), under)
		above = rig.parents[above]
	}
	if (above < 0) return undefined
	const joint = jointOfNode.get(above)!
	// a point of the held thing: mirrored back into its file's right-handed way under the node, into the joint's
	// space, and by the joint's bind (the mirror in it) to where a mirrored vertex bound to the joint is
	const bind = Array.from(rig.inverseBind.subarray(joint * 16, joint * 16 + 16))
	const place = times(inverseOf(bind), under)
	const bound = pieces.map((piece) => {
		const count = piece.positions.length / 3
		const positions = new Float32Array(count * 3)
		const normals = new Float32Array(count * 3)
		const joints = new Float32Array(count * 4)
		const weights = new Float32Array(count * 4)
		const m = place
		for (let i = 0; i < count; i++) {
			const x = piece.positions[i * 3]
			const y = piece.positions[i * 3 + 1]
			const z = piece.positions[i * 3 + 2]
			positions[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]
			positions[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
			positions[i * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
			const nx = piece.normals[i * 3]
			const ny = piece.normals[i * 3 + 1]
			const nz = piece.normals[i * 3 + 2]
			const ox = m[0] * nx + m[4] * ny + m[8] * nz
			const oy = m[1] * nx + m[5] * ny + m[9] * nz
			const oz = m[2] * nx + m[6] * ny + m[10] * nz
			const length = Math.hypot(ox, oy, oz) || 1
			normals[i * 3] = ox / length
			normals[i * 3 + 1] = oy / length
			normals[i * 3 + 2] = oz / length
			joints[i * 4] = joint
			weights[i * 4] = 1
		}
		return {
			material: piece.material,
			positions,
			normals,
			uvs: piece.uvs ?? new Float32Array(count * 2),
			joints,
			weights,
			indices: piece.indices.slice()
		}
	})
	faceOut(bound)
	return bound
}

/** A node's matrix at rest, by columns */
export function restMatrix(rig: Rig, node: number): number[] {
	const at = node * POSE_FLOATS
	return nodeMatrix({
		translation: Array.from(rig.rest.subarray(at, at + 3)),
		rotation: Array.from(rig.rest.subarray(at + 3, at + 7)),
		scale: Array.from(rig.rest.subarray(at + 7, at + 10))
	})
}
