/**
 * An animation file on a model (`ModelDef.animationFiles`, a kind or a cast named by a path ending `.anim.glb`): the
 * client's `animationFile.ts` with no Babylon. The file's first clip, its bones and their rest as the file has them,
 * put on the model's bones by a table (`bones`), or by their names where the look gives none (`guessBones`), by the
 * one sum the client and the editor share (`retargetRig`: the model stood in the file's rest, each turn taken from
 * the file's rest and put on that, a bone's place the model's own but for the topmost, every other joint held at
 * rest so that a clip leaves nothing as the last one left it).
 *
 * What comes out is a clip of the model's rig (`skeleton.ts`), under the file's path, with the file's keys and their
 * interpolation; a channel on a node of the model that is not of its rig is passed by. Nothing where no bone of the
 * file is a bone of the model.
 *
 * A rig's own file of clips (`asset.extras.clips`, `ModelDef.clipsFile`) is not retargeted: it is of the same rig,
 * and is laid on the model's nodes by their names as it is (`clipsOnto`).
 */
import type { ClipDef } from '#client/client/looks'
import { type BoneMap, guessBones, retargetRig, type RigChannel, type RigNode } from '#client/client/retargetRig'
import { openGlb } from '../scenery/gltf'
import { type FileNode, fileNodes, type SkinGltf } from './gltfSkin'
import { type Clip, CLIP_FPS, CUBIC, LINEAR, ROTATION, STEP, type Rig, type Track, TRANSLATION } from './skeleton'

/** Whether a name of a clip is an animation file, by its path (the client's `isAnimationFile`) */
export const isAnimationFile = (name: string): boolean => /\.anim\.glb$/i.test(name)

interface Named extends RigNode {
	index: number
}

/** A file's nodes as the sum reads them */
function rigNodes(nodes: readonly FileNode[]): Named[] {
	const made: Named[] = nodes.map((node, index) => ({
		index,
		name: node.name,
		parent: null,
		translation: node.pose.slice(0, 3),
		rotation: node.pose.slice(3, 7),
		scale: node.pose.slice(7, 10),
		inverseBind: node.inverseBind
	}))
	nodes.forEach((node, index) => {
		if (node.parent >= 0) made[index].parent = made[node.parent]
	})
	return made
}

/**
 * What an animation file says of its clip (`asset.extras.animation.def`, the editor's: its marks, its loop), as the
 * client's library reads it: what a look that says nothing of the clip plays it with
 */
export function animationFileDef(file: ArrayBuffer): ClipDef | undefined {
	const { gltf } = openGlb(file)
	return (gltf as { asset?: { extras?: { animation?: { def?: ClipDef } } } }).asset?.extras?.animation?.def
}

/**
 * The clip of an animation file on a model's rig, under `name`: by `bones`, or by their names where it does not say.
 * `model`: the model's file's nodes as written (`SkinnedFile.nodes`). Nothing where no bone is the model's
 */
export function retargetedClip(file: ArrayBuffer, rig: Rig, model: readonly FileNode[], name: string, bones?: Readonly<BoneMap>): Clip | undefined {
	const { gltf: plain, read } = openGlb(file)
	const gltf = plain as SkinGltf
	const animation = gltf.animations?.[0]
	if (!animation) return undefined
	const source = rigNodes(fileNodes(gltf, read))
	const target = rigNodes(model)
	const joints = [...rig.joints].map((node) => target.find((each) => each.name === rig.names[node])).filter((each): each is Named => !!each)
	const channels: RigChannel<Named>[] = []
	let from = Infinity
	let to = -Infinity
	for (const channel of animation.channels) {
		const sampler = animation.samplers[channel.sampler]
		const seconds = read(sampler.input, true) as Float32Array
		// (a clip's span is of all its keys, as Babylon's group's)
		if (seconds.length) {
			from = Math.min(from, seconds[0] * CLIP_FPS)
			to = Math.max(to, seconds[seconds.length - 1] * CLIP_FPS)
		}
		const path = channel.target.path === 'rotation' ? 'rotation' : channel.target.path === 'translation' ? 'translation' : undefined
		const node = channel.target.node === undefined ? undefined : source[channel.target.node]
		if (!path || !node) continue
		const keys = new Float32Array(seconds.length)
		for (let i = 0; i < seconds.length; i++) keys[i] = seconds[i] * CLIP_FPS
		channels.push({
			node,
			path,
			keys,
			values: read(sampler.output, true) as Float32Array,
			interpolation: sampler.interpolation === 'STEP' ? 'STEP' : sampler.interpolation === 'CUBICSPLINE' ? 'CUBICSPLINE' : 'LINEAR'
		})
	}
	if (from === Infinity) from = to = 0
	const table =
		bones ??
		guessBones(
			[...new Set(channels.map(({ node }) => node.name))],
			joints.map((joint) => joint.name)
		)
	if (!channels.some(({ node }) => table[node.name] && target.some((each) => each.name === table[node.name]))) return undefined
	const length = to - from || CLIP_FPS
	const made = retargetRig(source, target, table, joints)(channels, length)
	// the channels as tracks of the rig: each list of keys once, a channel on a node the rig has not got passed by
	const rigNode = new Map(rig.names.map((each, node) => [each, node]))
	const timelines: Float32Array[] = []
	const timelineOf = new Map<ArrayLike<number>, number>()
	const tracks: Track[] = []
	for (const { node, path, keys, values, interpolation } of made.channels) {
		const at = rigNode.get(node.name)
		if (at === undefined) continue
		let timeline = timelineOf.get(keys)
		if (timeline === undefined) {
			timeline = timelines.push(Float32Array.from(keys)) - 1
			timelineOf.set(keys, timeline)
		}
		const turn = path === 'rotation'
		const size = turn ? 4 : 3
		const mode = interpolation === 'STEP' ? STEP : interpolation === 'CUBICSPLINE' ? CUBIC : LINEAR
		const stride = mode === CUBIC ? size * 3 : size
		const first = mode === CUBIC ? size : 0
		const floats = Float32Array.from(values)
		let constant = true
		for (let i = stride; i < floats.length && constant; i += stride) for (let k = 0; k < size; k++) if (floats[i + first + k] !== floats[first + k]) constant = false
		tracks.push({ node: at, path: turn ? ROTATION : TRANSLATION, timeline, values: floats, mode, constant })
	}
	return { name, from, to, timelines, tracks }
}
