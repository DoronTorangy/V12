/**
 * Clips of one model's file put on another's bones (E2E plan AN1): by the bones' names, or a table where they differ
 * (`RETARGET_PRESETS`), the difference of their rest poses taken out, and written as a file of clips with the nodes of
 * the model and nothing it draws, as `scripts/clips.mjs` of `@v12-engine/assets` writes a rig's (`ModelDef.clipsFile`
 * names it). Moves bones only: there is no rigging here
 */
import type { Animation, Document, Node } from '@gltf-transform/core'
import type { AnimationKind, BoneMap, ClipDef, ModelDef } from '@v12-engine/client'
import { boundTurn, guessBones, retargetRig, type RigChannel, type RigNode } from '@v12-engine/client/internal-common'
import type { ClipEase, ClipKey, KeyedClip, KeyedTrack } from './clipEdit'
import { gltfTools, readModel } from './gltfFiles'

export type { BoneMap }
export { guessBones }

/**
 * A bone of a skeleton as a table lists it: its name, and how many bones it hangs from
 *
 * @beta
 */
export interface SkeletonBone {
	/** The bone's name in the skeleton */
	name: string
	/** How many bones it hangs from: 0 for a root */
	depth: number
}

/**
 * Mixamo's bones (without their `mixamorig:`) on KayKit's rigs. Where KayKit has one bone for Mixamo's several, the one
 * nearest the limb: its `chest` is Mixamo's upper spine, its `wrist` the hand
 *
 * @beta
 */
export const MIXAMO_TO_KAYKIT: Readonly<BoneMap> = {
	Hips: 'hips',
	Spine: 'spine',
	Spine2: 'chest',
	Head: 'head',
	LeftArm: 'upperarm.l',
	LeftForeArm: 'lowerarm.l',
	LeftHand: 'wrist.l',
	RightArm: 'upperarm.r',
	RightForeArm: 'lowerarm.r',
	RightHand: 'wrist.r',
	LeftUpLeg: 'upperleg.l',
	LeftLeg: 'lowerleg.l',
	LeftFoot: 'foot.l',
	LeftToeBase: 'toes.l',
	RightUpLeg: 'upperleg.r',
	RightLeg: 'lowerleg.r',
	RightFoot: 'foot.r',
	RightToeBase: 'toes.r'
}

/**
 * The tables of bones kept for who imports clips: a game adds its own to what it passes `guessBones`
 *
 * @beta
 */
export const RETARGET_PRESETS: readonly { id: string; name: string; bones: Readonly<BoneMap> }[] = [
	{ id: 'mixamo-kaykit', name: 'Mixamo → KayKit', bones: MIXAMO_TO_KAYKIT }
]

/** The nodes in the order of the file with how deep each is, a parent before what hangs from it */
function listed(document: Document, wanted: (node: Node) => boolean): SkeletonBone[] {
	const out: SkeletonBone[] = []
	const seen = new Set<Node>()
	const walk = (node: Node, depth: number) => {
		if (seen.has(node)) return
		seen.add(node)
		const shown = wanted(node)
		if (shown) out.push({ name: node.getName(), depth })
		for (const child of node.listChildren()) walk(child, depth + (shown ? 1 : 0))
	}
	const root = document.getRoot()
	for (const node of root.listNodes()) if (!node.getParentNode()) walk(node, 0)
	return out
}

/** The bones of its skins, where it has any */
const jointsOf = (document: Document) =>
	new Set(
		document
			.getRoot()
			.listSkins()
			.flatMap((skin) => skin.listJoints())
	)

/**
 * The bones of a model clips can be put on: those of its skins, or without one every node that draws nothing
 *
 * @beta
 */
export function modelBones(document: Document): SkeletonBone[] {
	const joints = jointsOf(document)
	return listed(document, (node) => (joints.size ? joints.has(node) : !node.getMesh()))
}

/**
 * The bones of a file of clips: those its clips move, and those of its skins
 *
 * @beta
 */
export function clipBones(document: Document): SkeletonBone[] {
	const joints = jointsOf(document)
	const moved = new Set(
		document
			.getRoot()
			.listAnimations()
			.flatMap((clip) => clip.listChannels())
			.map((channel) => channel.getTargetNode())
	)
	return listed(document, (node) => joints.has(node) || moved.has(node))
}

/** What a tool calls a clip when it has no name for it: the file's name says more */
const NAMELESS = /mixamo\.com|^take\s*\d*$|^animation\s*\d*$|^armature\|?$|^$/i

/**
 * A file's clips with the names they will have on the model: a clip with a name a tool gave it (Mixamo's are all
 * `mixamo.com`) by the file's, each name once
 *
 * @beta
 */
export function clipNames(document: Document, fileName: string): { from: string; name: string; seconds: number }[] {
	const stem = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || 'clip'
	const used = new Set<string>()
	return document
		.getRoot()
		.listAnimations()
		.map((clip) => {
			const wanted = NAMELESS.test(clip.getName()) ? stem : clip.getName()
			let name = wanted
			for (let i = 2; used.has(name); i++) name = `${wanted}_${i}`
			used.add(name)
			return { from: clip.getName(), name, seconds: lengthOf(clip) }
		})
}

const lengthOf = (clip: Animation) => Math.max(0, ...clip.listSamplers().map((sampler) => sampler.getInput()?.getMax([])[0] ?? 0))

/** A rig node of a document's node */
interface DocumentRigNode extends RigNode {
	of: Node
}

/** A document's nodes as the sum reads them, each with what its skin binds it to */
function rigOfDocument(document: Document): { nodes: DocumentRigNode[]; of: Map<Node, DocumentRigNode> } {
	const bound = new Map<Node, ArrayLike<number>>()
	for (const skin of document.getRoot().listSkins()) {
		const inverses = skin.getInverseBindMatrices()
		if (!inverses) continue
		skin.listJoints().forEach((joint, i) => bound.set(joint, inverses.getElement(i, new Array<number>(16))))
	}
	const of = new Map<Node, DocumentRigNode>()
	const made = (node: Node): DocumentRigNode => {
		let known = of.get(node)
		if (known) return known
		const parent = node.getParentNode()
		known = {
			of: node,
			name: node.getName(),
			parent: parent ? made(parent) : null,
			rotation: node.getRotation(),
			translation: node.getTranslation(),
			scale: node.getScale(),
			inverseBind: bound.get(node)
		}
		of.set(node, known)
		return known
	}
	return { nodes: document.getRoot().listNodes().map(made), of }
}

/**
 * How to put clips on a model: which of its bones each of the file's is (`guessBones`), and which clips by which names
 * (`clipNames`; those named here alone, where it says). `into` is the document the clips are added to
 *
 * @beta
 */
export interface RetargetOptions {
	/** Which bone of the model each bone of the file maps to */
	bones: Readonly<BoneMap>
	/** The file's clips to put on it, each with the name it gets. All of them, by `clipNames`, when left out */
	clips?: readonly { from: string; name: string }[]
	/** The file's name, which names the clips a tool gave no name of their own */
	fileName?: string
}

/**
 * A clip as it came out
 *
 * @beta
 */
export interface RetargetedClip {
	/** The clip's name in the model */
	name: string
	/** How long the clip is, in seconds */
	seconds: number
	/** The model's bones it moves */
	bones: string[]
}

/** The buffer to write into */
const bufferOf = (document: Document) => document.getRoot().listBuffers()[0] ?? document.createBuffer()

/** A clip's channel made in a document: keys at `input`, values `output` of the type `path` has */
function addChannel(
	document: Document,
	clip: Animation,
	node: Node,
	path: 'rotation' | 'translation',
	input: ArrayLike<number>,
	output: ArrayLike<number>,
	interpolation: 'LINEAR' | 'STEP' | 'CUBICSPLINE'
) {
	const buffer = bufferOf(document)
	const times = document.createAccessor().setType('SCALAR').setArray(new Float32Array(input)).setBuffer(buffer)
	const values = document
		.createAccessor()
		.setType(path === 'rotation' ? 'VEC4' : 'VEC3')
		.setArray(new Float32Array(output))
		.setBuffer(buffer)
	const sampler = document.createAnimationSampler().setInput(times).setOutput(values).setInterpolation(interpolation)
	clip.addSampler(sampler).addChannel(document.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler))
}

/**
 * Clips of `source` put on the bones of `target`, added to `into` (a document with the model's nodes, by their names;
 * the model's own, or what `emptyClipsFile` makes of it). A pose reads the same on both: for a bone at the end of a chain
 * of bones mapped, it points in the world where the file's bone points, however each rig's bones lie and whatever pose
 * each was made in (arms straight out onto arms hanging: the clip's keys are poses, and are kept). The model is first
 * stood in the file's rest (`restInFile`), and a turn is taken from the file's rest and put on that. So a key at the
 * file's rest is the model's own rest only where their bones point alike at rest; on a model of another rest, it is the
 * file's pose. A bone's place stays the model's own, so its proportions stay; only the topmost bones mapped go where the
 * clip takes them (a walk's bounce), as far as the model is big against the file's. What sizes a bone is left out. Every
 * other bone hangs as it does at rest, so that a clip leaves nothing as the last one left it. Both skeletons are to
 * face the same way in their files.
 *
 * @beta
 */
export function retargetClips(source: Document, target: Document, into: Document, options: RetargetOptions): RetargetedClip[] {
	const from = rigOfDocument(source)
	const to = rigOfDocument(target)
	const inInto = new Map(
		into
			.getRoot()
			.listNodes()
			.map((node) => [node.getName(), node])
	)
	const byName = new Map(to.nodes.map((node) => [node.name, node]))
	const joints = modelBones(target).map(({ name }) => byName.get(name)!)
	const onto = retargetRig(from.nodes, to.nodes, options.bones, joints)
	const wanted = options.clips ?? clipNames(source, options.fileName ?? 'clip')
	const made: RetargetedClip[] = []
	for (const { from: clipName, name } of wanted) {
		const clip = source
			.getRoot()
			.listAnimations()
			.find((each) => each.getName() === clipName)
		if (!clip) continue
		const out = into.createAnimation(name)
		const seconds = lengthOf(clip)
		const channels: RigChannel<DocumentRigNode>[] = []
		for (const channel of clip.listChannels()) {
			const node = channel.getTargetNode()
			const path = channel.getTargetPath()
			const sampler = channel.getSampler()
			const input = sampler?.getInput()
			const output = sampler?.getOutput()
			if (!node || !sampler || !input || !output || (path !== 'rotation' && path !== 'translation')) continue
			const size = path === 'rotation' ? 4 : 3
			const values = new Float32Array(output.getCount() * size)
			for (let i = 0; i < output.getCount(); i++) values.set(output.getElement(i, new Array<number>(size)), i * size)
			channels.push({
				node: from.of.get(node)!,
				path,
				keys: input.getArray() ?? new Float32Array(),
				values,
				interpolation: sampler.getInterpolation() as RigChannel['interpolation']
			})
		}
		const result = onto(channels, seconds || 1, (bone) => inInto.has(bone.name))
		for (const { node, path, keys, values, interpolation } of result.channels)
			addChannel(into, out, inInto.get(node.name)!, path, keys, values, interpolation)
		made.push({ name, seconds, bones: result.bones.map((bone) => bone.name) })
	}
	return made
}

/**
 * A model's document made a file of clips: its nodes, by their names, and nothing it draws or plays (`clips.mjs` of
 * `@v12-engine/assets` makes a rig's so). What `retargetClips` adds to
 *
 * @beta
 */
export async function emptyClipsFile(model: Document): Promise<Document> {
	const { cloneDocument } = await gltfTools()
	const document = cloneDocument(model)
	const root = document.getRoot()
	for (const clip of root.listAnimations()) {
		for (const sampler of clip.listSamplers()) sampler.dispose()
		for (const channel of clip.listChannels()) channel.dispose()
		clip.dispose()
	}
	for (const node of root.listNodes()) node.setMesh(null).setSkin(null)
	for (const property of [...root.listMeshes(), ...root.listSkins(), ...root.listMaterials(), ...root.listTextures()]) property.dispose()
	for (const extension of root.listExtensionsUsed()) extension.dispose()
	const asset = root.getAsset()
	const { clips: _clips, ...extras } = (asset.extras ?? {}) as Record<string, unknown>
	asset.extras = extras
	return document
}

/** A clip of a file of clips, copied key for key to another document with the same nodes */
function copyClip(clip: Animation, into: Document) {
	const nodes = new Map(
		into
			.getRoot()
			.listNodes()
			.map((node) => [node.getName(), node])
	)
	const out = into.createAnimation(clip.getName())
	for (const channel of clip.listChannels()) {
		const sampler = channel.getSampler()
		const node = nodes.get(channel.getTargetNode()?.getName() ?? '')
		const path = channel.getTargetPath()
		if (!sampler || !node || (path !== 'rotation' && path !== 'translation')) continue
		const count = sampler.getOutput()!.getCount()
		const size = path === 'rotation' ? 4 : 3
		const values = new Float32Array(count * size)
		for (let i = 0; i < count; i++) values.set(sampler.getOutput()!.getElement(i, new Array<number>(size)), i * size)
		const input = sampler.getInput()!
		const keys = new Float32Array(input.getCount())
		for (let i = 0; i < keys.length; i++) keys[i] = input.getElement(i, [0])[0]
		addChannel(into, out, node, path, keys, values, sampler.getInterpolation() as 'LINEAR')
	}
}

/**
 * The bytes of a model's file of clips: the clips of `source` on its bones (`retargetClips`), after those of the file it
 * has now (`existing`), which it keeps but for those of the same names. Written in the page with glTF Transform, as the
 * editor writes a model it cuts out; nothing of it goes to a game's page
 *
 * @beta
 */
export async function makeClipsFile(
	source: Document,
	model: Document,
	options: RetargetOptions & { existing?: Uint8Array }
): Promise<{ data: Uint8Array; clips: RetargetedClip[]; kept: string[] }> {
	const { io, prune } = await gltfTools()
	const document = await emptyClipsFile(model)
	const wanted = options.clips ?? clipNames(source, options.fileName ?? 'clip')
	const kept: string[] = []
	if (options.existing) {
		const before = await readModel(options.existing)
		for (const clip of before.getRoot().listAnimations()) {
			if (wanted.some(({ name }) => name === clip.getName())) continue
			copyClip(clip, document)
			kept.push(clip.getName())
		}
	}
	const clips = retargetClips(source, model, document, { ...options, clips: wanted })
	await document.transform(prune({ keepLeaves: true }))
	return { data: await io.writeBinary(document), clips, kept }
}

/**
 * Where a model's file of clips goes: beside it, `<model>.clips.glb`, by the path a `ModelDef.clipsFile` gives it
 *
 * @beta
 */
export const clipsFilePath = (src: string): string => `${src.replace(/\.(glb|gltf)$/i, '')}.clips.glb`

/** A number as a key keeps it: to the sixth place */
const tidy = (value: number) => Math.round(value * 1e6) / 1e6

/**
 * A clip of a document as its keys (`KeyedClip`, E2E plan AN2): each channel of a bone's turn or place a track, its
 * sampler's way between keys its ease (`STEP` held, `CUBICSPLINE` smooth with the file's tangents kept, else straight).
 * Channels of a bone's size are left out, as `retargetClips` leaves them. Nothing for a clip the document has not
 *
 * @beta
 */
export function readClip(document: Document, name: string): KeyedClip | undefined {
	const clip = document
		.getRoot()
		.listAnimations()
		.find((each) => each.getName() === name)
	if (!clip) return undefined
	const tracks: KeyedTrack[] = []
	for (const channel of clip.listChannels()) {
		const node = channel.getTargetNode()
		const path = channel.getTargetPath()
		const sampler = channel.getSampler()
		const input = sampler?.getInput()
		const output = sampler?.getOutput()
		if (!node || !sampler || !input || !output || (path !== 'rotation' && path !== 'translation')) continue
		const size = path === 'rotation' ? 4 : 3
		const interpolation = sampler.getInterpolation()
		const ease: ClipEase = interpolation === 'STEP' ? 'hold' : interpolation === 'CUBICSPLINE' ? 'smooth' : 'linear'
		const keys: ClipKey[] = []
		// (the file keeps single floats: read to the sixth place, as the keys are kept, so a clip written and read back is equal)
		const element = (i: number) => output.getElement(i, new Array<number>(size)).map(tidy)
		for (let i = 0; i < input.getCount(); i++) {
			const at = tidy(input.getElement(i, [0])[0])
			if (ease === 'smooth') keys.push({ at, inTangent: element(i * 3), value: element(i * 3 + 1), outTangent: element(i * 3 + 2) })
			else keys.push({ at, value: element(i) })
		}
		tracks.push({ bone: node.getName(), path, ease, keys: keys.sort((a, b) => a.at - b.at) })
	}
	return { name, tracks }
}

/** A keyed clip added to a document with the model's nodes: a track a channel, on the node of its bone's name */
function addKeyedClip(document: Document, clip: KeyedClip): void {
	const nodes = new Map(
		document
			.getRoot()
			.listNodes()
			.map((node) => [node.getName(), node])
	)
	const out = document.createAnimation(clip.name)
	for (const track of clip.tracks) {
		const node = nodes.get(track.bone)
		if (!node || !track.keys.length) continue
		const size = track.path === 'rotation' ? 4 : 3
		const times = track.keys.map((key) => key.at)
		const flat = new Array<number>(size).fill(0)
		if (track.ease === 'smooth') {
			const values = track.keys.flatMap((key) => [...(key.inTangent ?? flat), ...key.value, ...(key.outTangent ?? flat)])
			addChannel(document, out, node, track.path, times, values, 'CUBICSPLINE')
		} else
			addChannel(
				document,
				out,
				node,
				track.path,
				times,
				track.keys.flatMap((key) => key.value),
				track.ease === 'hold' ? 'STEP' : 'LINEAR'
			)
	}
}

/**
 * The bytes of a model's file of clips with these clips in it as their keys (E2E plan AN2): after those of the file it
 * has now (`existing`), which it keeps but for those of the same names. A clip of the model's own file, or of its rig's,
 * edited here goes into the model's file of clips under its name, and plays ahead of the one it came from
 * (`ModelDef.clipsFile`); the file it came from is not touched. Written in the page with glTF Transform, as
 * `makeClipsFile` writes an import
 *
 * @beta
 */
export async function writeClipsFile(
	model: Document,
	options: { existing?: Uint8Array; clips: readonly KeyedClip[] }
): Promise<{ data: Uint8Array; kept: string[] }> {
	const { io, prune } = await gltfTools()
	const document = await emptyClipsFile(model)
	const kept: string[] = []
	if (options.existing) {
		const before = await readModel(options.existing)
		for (const clip of before.getRoot().listAnimations()) {
			if (options.clips.some(({ name }) => name === clip.getName())) continue
			copyClip(clip, document)
			kept.push(clip.getName())
		}
	}
	for (const clip of options.clips) addKeyedClip(document, clip)
	await document.transform(prune({ keepLeaves: true }))
	return { data: await io.writeBinary(document), kept }
}

/**
 * Where an animation file of this name goes, by the path a `ModelDef.animationFiles` gives it: `animations/<name>.anim.glb`
 *
 * @beta
 */
export const animationFilePath = (name: string): string =>
	`animations/${
		name
			.replace(/^.*[|/\\]/, '')
			.replace(/\.anim\.glb$/i, '')
			.replace(/[^\p{L}\p{N}_ -]+/gu, '_')
			.trim() || 'animation'
	}.anim.glb`

/**
 * What an animation file says of itself besides its clip (`asset.extras.animation`)
 *
 * @beta
 */
export interface AnimationFileFacts {
	/** The clip's name on the model it was saved from */
	clip: string
	/** The model it was saved from */
	from?: string
	/** Its marks and loop as they were, laid on any model it is applied to */
	def?: ClipDef
}

/**
 * The bytes of an animation file (E2E plan AN5): a clip as it is, a thing of its own that no model owns, with the bones
 * and rest of the skeleton it was made on (a bone's bind folded into its node's turn, so that the file needs no skin) and
 * nothing that skeleton draws. Applied to a model by `retargetClips` or at run time (`ModelDef.animationFiles`)
 *
 * @beta
 */
export async function makeAnimationFile(model: Document, clip: KeyedClip, facts: { from?: string; def?: ClipDef } = {}): Promise<Uint8Array> {
	const { io, prune } = await gltfTools()
	const { nodes } = rigOfDocument(model)
	const document = await emptyClipsFile(model)
	const inFile = new Map(
		document
			.getRoot()
			.listNodes()
			.map((node) => [node.getName(), node])
	)
	// the rest as the skin binds it, where one does
	for (const node of nodes)
		if (node.inverseBind && node.parent?.inverseBind) inFile.get(node.name)?.setRotation(boundTurn(node.parent.inverseBind, node.inverseBind))
	addKeyedClip(document, clip)
	await document.transform(prune({ keepLeaves: true }))
	const asset = document.getRoot().getAsset()
	const animation: AnimationFileFacts = { clip: clip.name, ...(facts.from && { from: facts.from }), ...(facts.def && { def: facts.def }) }
	asset.extras = { ...(asset.extras as Record<string, unknown> | undefined), animation }
	return io.writeBinary(document)
}

/**
 * What an animation file says of itself: its clip's first, for a file made elsewhere
 *
 * @beta
 */
export function animationFileFacts(document: Document): AnimationFileFacts {
	const extras = (document.getRoot().getAsset().extras as { animation?: AnimationFileFacts } | undefined)?.animation
	return extras ?? { clip: document.getRoot().listAnimations()[0]?.getName() ?? '' }
}

/**
 * A model's def with an animation file applied (`ModelDef.animationFiles`): its table of bones, its marks and loop where the
 * look says none, and what plays it (`as`). What the Animation panel's Apply and `editor.applyAnimation` write for a type
 *
 * @beta
 */
export function appliedLook(look: ModelDef, file: string, bones: Readonly<BoneMap>, def?: ClipDef, as?: AnimationKind): ModelDef {
	return {
		...look,
		animationFiles: { ...look.animationFiles, [file]: { bones: { ...bones } } },
		...(as && { animations: { ...look.animations, [as]: file } }),
		...(def && !look.clips?.[file] && { clips: { ...look.clips, [file]: def } })
	}
}
