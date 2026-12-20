/**
 * Clips of one rig put on another's bones (E2E plan AN1): a clip on a renamed skeleton lands on the right bones. The proof
 * is in the world: with every bone mapped, each bone of the model points where the file's bone points, however differently
 * the two rigs' bones lie, whatever pose each was made in and however big they are. Then on the real rig: KayKit's own
 * clip, by way of a skeleton of Mixamo's names whose bones lie otherwise, comes back as it was; and a real rest change,
 * arms 45° off, which the first cut of this got 44.9° wrong
 */
import { readFileSync } from 'node:fs'
import { Document, type Node, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { describe, expect, it } from 'vitest'
import { readModel } from '#editor/gltfFiles'
import {
	clipBones,
	clipNames,
	clipsFilePath,
	emptyClipsFile,
	guessBones,
	makeClipsFile,
	MIXAMO_TO_KAYKIT,
	modelBones,
	RETARGET_PRESETS,
	retargetClips
} from '#editor/retarget'

type Q = [number, number, number, number]
const mul = (a: readonly number[], b: readonly number[]): Q => [
	a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
	a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
	a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
	a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
]
const inv = (a: readonly number[]): Q => [-a[0], -a[1], -a[2], a[3]]
const axis = (x: number, y: number, z: number, angle: number): Q => {
	const s = Math.sin(angle / 2)
	return [x * s, y * s, z * s, Math.cos(angle / 2)]
}
/** The same turn, whichever sign it is written with */
const closeTurn = (a: readonly number[], b: readonly number[], digits = 4) => {
	const dot = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])
	expect(dot).toBeCloseTo(1, digits)
}

/** A chain of bones: its nodes by name, the rest turn of each and a scale for the root */
function chain(document: Document, names: string[], rests: Q[], scale = 1, length = 1): Node[] {
	const nodes = names.map((name, i) =>
		document
			.createNode(name)
			.setRotation(rests[i])
			.setTranslation(i ? [0, length, 0] : [0, length * 2, 0])
	)
	const scene = document.createScene()
	const holder = document.createNode('Armature').setScale([scale, scale, scale])
	scene.addChild(holder)
	holder.addChild(nodes[0])
	for (let i = 1; i < nodes.length; i++) nodes[i - 1].addChild(nodes[i])
	return nodes
}

function clipOn(document: Document, name: string, tracks: { node: Node; path: 'rotation' | 'translation'; times: number[]; values: number[] }[]) {
	const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer()
	const clip = document.createAnimation(name)
	for (const { node, path, times, values } of tracks) {
		const sampler = document
			.createAnimationSampler()
			.setInput(document.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buffer))
			.setOutput(
				document
					.createAccessor()
					.setType(path === 'rotation' ? 'VEC4' : 'VEC3')
					.setArray(new Float32Array(values))
					.setBuffer(buffer)
			)
		clip.addSampler(sampler).addChannel(document.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler))
	}
	return clip
}

/** A bone's turn in the world, its chain's rests and what `at` says of each in place of its rest */
function worldTurn(bone: Node, at: (node: Node) => readonly number[]): Q {
	const parent = bone.getParentNode()
	return mul(parent ? worldTurn(parent, at) : [0, 0, 0, 1], at(bone))
}

/** What a clip gives a node at a key, its rest where it has no such channel */
const keyOf = (document: Document, clip: string, node: Node, key: number) => {
	const channel = document
		.getRoot()
		.listAnimations()
		.find((each) => each.getName() === clip)
		?.listChannels()
		.find((each) => each.getTargetNode() === node && each.getTargetPath() === 'rotation')
	return channel
		? channel
				.getSampler()!
				.getOutput()!
				.getElement(Math.min(key, channel.getSampler()!.getOutput()!.getCount() - 1), [0, 0, 0, 0])
		: node.getRotation()
}

const names = ['mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:LeftArm', 'mixamorig:LeftForeArm']
const theirs = ['hips', 'spine', 'upperarm.l', 'lowerarm.l']
const bones = Object.fromEntries(names.map((name, i) => [name, theirs[i]]))

/** The file: Mixamo's names, a hundred times the size, its bones lying as they do */
function mixamoFile() {
	const document = new Document()
	const nodes = chain(document, names, [axis(0, 1, 0, 0.4), axis(1, 0, 0, 0.3), axis(0, 0, 1, -1.2), axis(0, 0, 1, 0.1)], 0.01, 100)
	const turns = [axis(1, 0, 0, 0.5), axis(0, 1, 0, 0.8), axis(0, 0, 1, 0.9), axis(1, 0, 0, -0.7)]
	clipOn(document, 'mixamo.com', [
		...nodes.map((node, i) => ({
			node,
			path: 'rotation' as const,
			times: [0, 1],
			values: [...node.getRotation(), ...mul(node.getRotation(), turns[i])]
		})),
		{ node: nodes[0], path: 'translation', times: [0, 1], values: [0, 200, 0, 100, 250, 0] },
		// a bone that is not the topmost: its place is the model's own
		{ node: nodes[2], path: 'translation', times: [0, 1], values: [5, 100, 0, 9, 100, 0] }
	])
	return { document, nodes }
}

/** The model: other names, other rests, its size */
function kayFile() {
	const document = new Document()
	const nodes = chain(document, theirs, [axis(0, 0, 0, 0), axis(0, 0, 1, 0.2), axis(1, 0, 0, 1.5), axis(0, 1, 0, -0.4)], 1, 0.5)
	const leg = document
		.createNode('upperleg.l')
		.setRotation(axis(1, 0, 0, 3))
		.setTranslation([0.1, 0, 0])
	nodes[0].addChild(leg)
	const skin = document.createSkin()
	for (const node of [...nodes, leg]) skin.addJoint(node)
	return { document, nodes, leg }
}

describe('a clip on a renamed skeleton', () => {
	it('points each bone of the model where the file’s bone points, in the world', async () => {
		const source = mixamoFile()
		const target = kayFile()
		const into = await emptyClipsFile(target.document)
		const [clip] = retargetClips(source.document, target.document, into, { bones, fileName: 'Walking.glb' })
		expect(clip.name).toBe('Walking')
		expect(clip.seconds).toBe(1)
		expect(clip.bones.sort()).toEqual([...theirs].sort())

		// each bone points where the file's bone points, at every key: down the chain, though its bones lie otherwise
		const placed = new Map(
			into
				.getRoot()
				.listNodes()
				.map((node) => [node.getName(), node])
		)
		const direction = (q: readonly number[], v: readonly number[]) => {
			const [x, y, z] = mul(mul(q, [v[0], v[1], v[2], 0]), inv(q))
			const length = Math.hypot(x, y, z)
			return [x / length, y / length, z / length]
		}
		for (const key of [0, 1]) {
			const atSource = (node: Node) => keyOf(source.document, 'mixamo.com', node, key)
			const atTarget = (node: Node) => keyOf(into, 'Walking', node, key)
			for (let i = 0; i + 1 < source.nodes.length; i++) {
				const theirs = direction(worldTurn(source.nodes[i], atSource), source.nodes[i + 1].getTranslation())
				const copy = placed.get(target.nodes[i].getName())!
				const mine = direction(worldTurn(copy, atTarget), target.nodes[i + 1].getTranslation())
				for (const each of [0, 1, 2]) expect(mine[each]).toBeCloseTo(theirs[each], 4)
			}
		}
	})

	it('moves the topmost bone as far as the model is big against the file, and no other', async () => {
		const source = mixamoFile()
		const target = kayFile()
		const into = await emptyClipsFile(target.document)
		retargetClips(source.document, target.document, into, { bones })
		const clip = into.getRoot().listAnimations()[0]
		const places = clip.listChannels().filter((each) => each.getTargetPath() === 'translation')
		const hips = places
			.find((each) => each.getTargetNode()?.getName() === 'hips')!
			.getSampler()!
			.getOutput()!
		expect(hips.getElement(0, [0, 0, 0]).map((v) => +v.toFixed(5))).toEqual([0, 1, 0])
		// the file's world move (1 across, 0.5 up) by how far its farthest bone is from the topmost, the model's against the file's
		const span = (nodes: Node[]) => {
			const top = nodes[0].getWorldTranslation()
			return Math.max(...nodes.map((node) => Math.hypot(...node.getWorldTranslation().map((value, i) => value - top[i]))))
		}
		const ratio = span(target.nodes) / span(source.nodes)
		expect(ratio).toBeGreaterThan(0.3)
		expect(ratio).toBeLessThan(0.7)
		const moved = hips.getElement(1, [0, 0, 0])
		expect(moved[0]).toBeCloseTo(ratio, 5)
		expect(moved[1]).toBeCloseTo(1 + 0.5 * ratio, 5)
		// the arm's place is its own: held there, whatever the file's did
		const arm = places
			.find((each) => each.getTargetNode()?.getName() === 'upperarm.l')!
			.getSampler()!
			.getOutput()!
		expect(arm.getElement(1, [0, 0, 0]).map((v) => +v.toFixed(5))).toEqual([0, 0.5, 0])
	})

	it('holds every other bone at its rest, and moves nothing it was not told to', async () => {
		const source = mixamoFile()
		const target = kayFile()
		const into = await emptyClipsFile(target.document)
		// the arm not mapped: it and the leg stay at rest, the bone below it turns from the rests above it
		const { 'mixamorig:LeftArm': _, ...some } = bones
		const [clip] = retargetClips(source.document, target.document, into, { bones: some })
		expect(clip.bones).not.toContain('upperarm.l')
		const animation = into.getRoot().listAnimations()[0]
		for (const name of ['upperarm.l', 'upperleg.l']) {
			const channel = animation.listChannels().find((each) => each.getTargetNode()?.getName() === name && each.getTargetPath() === 'rotation')!
			const node = target.document
				.getRoot()
				.listNodes()
				.find((each) => each.getName() === name)!
			closeTurn(channel.getSampler()!.getOutput()!.getElement(0, [0, 0, 0, 0]), node.getRotation())
			closeTurn(channel.getSampler()!.getOutput()!.getElement(1, [0, 0, 0, 0]), node.getRotation())
		}
	})

	it('turns a cubic clip’s tangents with its values', async () => {
		const source = new Document()
		const [bone] = chain(source, ['a'], [axis(0, 1, 0, 0.5)])
		const buffer = source.createBuffer()
		const clip = source.createAnimation('c')
		const q = bone.getRotation()
		const sampler = source
			.createAnimationSampler()
			.setInterpolation('CUBICSPLINE')
			.setInput(
				source
					.createAccessor()
					.setType('SCALAR')
					.setArray(new Float32Array([0, 1]))
					.setBuffer(buffer)
			)
			.setOutput(
				source
					.createAccessor()
					.setType('VEC4')
					.setArray(new Float32Array([0, 0, 0, 0, ...q, 1, 0, 0, 0, 0, 1, 0, 0, ...q, 0, 0, 0, 0]))
					.setBuffer(buffer)
			)
		clip.addSampler(sampler).addChannel(source.createAnimationChannel().setTargetNode(bone).setTargetPath('rotation').setSampler(sampler))
		const target = new Document()
		const [other] = chain(target, ['b'], [axis(1, 0, 0, 1)])
		const into = await emptyClipsFile(target)
		retargetClips(source, target, into, { bones: { a: 'b' }, clips: [{ from: 'c', name: 'c' }] })
		const out = into
			.getRoot()
			.listAnimations()[0]
			.listChannels()
			.find((each) => each.getTargetPath() === 'rotation')!
			.getSampler()!
		expect(out.getInterpolation()).toBe('CUBICSPLINE')
		expect(out.getOutput()!.getCount()).toBe(6)
		// a tangent of nothing stays nothing, the rest key is the model's rest, a tangent keeps its length
		expect([...out.getOutput()!.getElement(0, [0, 0, 0, 0])]).toEqual([0, 0, 0, 0])
		closeTurn(out.getOutput()!.getElement(1, [0, 0, 0, 0]), other.getRotation())
		expect(Math.hypot(...out.getOutput()!.getElement(2, [0, 0, 0, 0]))).toBeCloseTo(1, 5)
	})
})

describe('the table of bones', () => {
	const target = ['root', 'hips', 'spine', 'chest', 'upperarm.l', 'wrist.l', 'head', 'UpperLeg_R']
	it('takes the same name, then the preset’s, then the same but for spelling, each bone of the model once', () => {
		const source = [
			'root',
			'mixamorig:Hips',
			'mixamorig1_Spine',
			'mixamorigSpine1',
			'mixamorig:Spine2',
			'mixamorig:LeftArm',
			'mixamorig:LeftHand',
			'mixamorig:Neck',
			'upperleg.r',
			'HEAD'
		]
		expect(guessBones(source, target, MIXAMO_TO_KAYKIT)).toEqual({
			root: 'root',
			'mixamorig:Hips': 'hips',
			mixamorig1_Spine: 'spine',
			'mixamorig:Spine2': 'chest',
			'mixamorig:LeftArm': 'upperarm.l',
			'mixamorig:LeftHand': 'wrist.l',
			'upperleg.r': 'UpperLeg_R',
			HEAD: 'head'
		})
	})
	it('without a table, by the names alone', () => {
		expect(guessBones(['hips', 'mixamorig:Spine', 'mixamorig:LeftArm'], target)).toEqual({ hips: 'hips', 'mixamorig:Spine': 'spine' })
	})
	it('keeps the preset under its name', () => {
		expect(RETARGET_PRESETS.find((each) => each.id === 'mixamo-kaykit')?.bones).toBe(MIXAMO_TO_KAYKIT)
		expect(new Set(Object.values(MIXAMO_TO_KAYKIT)).size).toBe(Object.keys(MIXAMO_TO_KAYKIT).length)
	})
	it('names what a tool gave no name by the file, each once', () => {
		const document = new Document()
		document.createAnimation('mixamo.com')
		document.createAnimation('mixamo.com')
		document.createAnimation('Wave')
		expect(clipNames(document, 'folder/Sword Slash.glb').map(({ name }) => name)).toEqual(['Sword Slash', 'Sword Slash_2', 'Wave'])
	})
	it('lists a model’s bones and a file’s by what they are', () => {
		const model = kayFile()
		expect(modelBones(model.document).map(({ name }) => name)).toEqual(['hips', 'spine', 'upperarm.l', 'lowerarm.l', 'upperleg.l'])
		expect(modelBones(model.document).find(({ name }) => name === 'lowerarm.l')?.depth).toBe(3)
		expect(clipBones(mixamoFile().document).map(({ name }) => name)).toEqual(names)
	})
	it('puts the file beside the model', () => {
		expect(clipsFilePath('characters/knight.glb')).toBe('characters/knight.clips.glb')
		expect(clipsFilePath('tree.gltf')).toBe('tree.clips.glb')
	})
})

describe('a rest the skin says otherwise than the nodes', () => {
	it('takes the bind where the file is saved in another pose', async () => {
		const source = new Document()
		const [a, b] = chain(source, ['a', 'b'], [axis(0, 0, 0, 0), axis(0, 0, 1, 0)])
		// saved with b turned, bound with it straight: the clip's first key is the bind's
		const buffer = source.createBuffer()
		const skin = source.createSkin().addJoint(a).addJoint(b)
		const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
		skin.setInverseBindMatrices(
			source
				.createAccessor()
				.setType('MAT4')
				.setArray(new Float32Array([...identity, ...identity]))
				.setBuffer(buffer)
		)
		b.setRotation(axis(0, 0, 1, 1))
		clipOn(source, 'c', [{ node: b, path: 'rotation', times: [0, 1], values: [0, 0, 0, 1, ...axis(1, 0, 0, 0.5)] }])
		const target = new Document()
		chain(target, ['a', 'b'], [axis(0, 0, 0, 0), axis(0, 0, 0, 0)])
		const into = await emptyClipsFile(target)
		retargetClips(source, target, into, { bones: { a: 'a', b: 'b' }, clips: [{ from: 'c', name: 'c' }] })
		const out = into
			.getRoot()
			.listAnimations()[0]
			.listChannels()
			.find((each) => each.getTargetNode()?.getName() === 'b' && each.getTargetPath() === 'rotation')!
		closeTurn(out.getSampler()!.getOutput()!.getElement(0, [0, 0, 0, 0]), [0, 0, 0, 1])
		closeTurn(out.getSampler()!.getOutput()!.getElement(1, [0, 0, 0, 0]), axis(1, 0, 0, 0.5))
	})
})

describe('the real rig', () => {
	const models = new URL('../../assets/groups/characters/models/characters/', import.meta.url)
	const read = async (file: string) => {
		await MeshoptDecoder.ready
		return new NodeIO()
			.registerExtensions(ALL_EXTENSIONS)
			.registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
			.readBinary(readFileSync(new URL(file, models)))
	}

	it('comes back as it was: KayKit’s walk by way of Mixamo’s names and other rests, and written and read back', async () => {
		const knight = await read('knight.glb')
		const original = await read('rig_medium_clips.glb')
		const walk = original
			.getRoot()
			.listAnimations()
			.find((clip) => /walk/i.test(clip.getName()))!
		const clipName = walk.getName()

		// the rig renamed as Mixamo's would be, its bones lying otherwise and the clip's turns the same in the world
		const toMixamo = Object.fromEntries(Object.entries(MIXAMO_TO_KAYKIT).map(([a, b]) => [b, `mixamorig:${a}`]))
		const source = await read('rig_medium_clips.glb')
		const root = source.getRoot()
		for (const clip of root.listAnimations()) if (clip.getName() !== clipName) clip.dispose()
		const nodes = root.listNodes()
		const before = new Map(nodes.map((node) => [node, node.getRotation()]))
		for (const node of nodes) if (toMixamo[node.getName()]) node.setName(toMixamo[node.getName()])
		// each bone's rest turned by its own extra: what the keys hold, and what hangs under it, keep to the world
		const extra = new Map(nodes.map((node, i) => [node, axis(0, 1, 0, 0.3 + i * 0.1)]))
		const twist = (node: Node | null): Q => (node ? extra.get(node)! : [0, 0, 0, 1])
		for (const node of nodes) {
			const parent = node.getParentNode()
			node.setRotation(mul(mul(inv(twist(parent)), before.get(node)!), twist(node)))
			const [x, y, z] = mul(mul(inv(twist(parent)), [...node.getTranslation(), 0]), twist(parent))
			node.setTranslation([x, y, z])
		}
		for (const channel of root.listAnimations()[0].listChannels()) {
			if (channel.getTargetPath() !== 'rotation') continue
			const node = channel.getTargetNode()!
			const output = channel.getSampler()!.getOutput()!
			const copy = source
				.createAccessor()
				.setType('VEC4')
				.setArray(new Float32Array(output.getCount() * 4))
				.setBuffer(root.listBuffers()[0])
			for (let i = 0; i < output.getCount(); i++)
				copy.setElement(i, mul(mul(inv(twist(node.getParentNode())), output.getElement(i, [0, 0, 0, 0])), twist(node)))
			channel.getSampler()!.setOutput(copy)
		}

		const table = guessBones(
			clipBones(source).map(({ name }) => name),
			modelBones(knight).map(({ name }) => name),
			MIXAMO_TO_KAYKIT
		)
		for (const name of Object.values(toMixamo)) expect(table[name]).toBe(MIXAMO_TO_KAYKIT[name.slice('mixamorig:'.length)])

		const { data, clips } = await makeClipsFile(source, knight, { bones: table, clips: [{ from: clipName, name: 'Imported' }] })
		expect(clips[0].bones).toEqual(expect.arrayContaining(Object.values(MIXAMO_TO_KAYKIT)))

		const written = await readModel(data)
		const out = written.getRoot()
		expect(out.listMeshes().length + out.listSkins().length + out.listMaterials().length + out.listTextures().length).toBe(0)
		const imported = out.listAnimations().find((clip) => clip.getName() === 'Imported')!
		expect(imported).toBeTruthy()

		// every mapped bone's turn at every key the same as in the original clip
		let compared = 0
		for (const channel of walk.listChannels()) {
			if (channel.getTargetPath() !== 'rotation') continue
			const name = channel.getTargetNode()!.getName()
			if (!Object.values(MIXAMO_TO_KAYKIT).includes(name)) continue
			const mine = imported.listChannels().find((each) => each.getTargetNode()?.getName() === name && each.getTargetPath() === 'rotation')!
			const theirKeys = channel.getSampler()!.getOutput()!
			const myKeys = mine.getSampler()!.getOutput()!
			expect(myKeys.getCount()).toBe(theirKeys.getCount())
			for (let i = 0; i < theirKeys.getCount(); i++) {
				closeTurn(myKeys.getElement(i, [0, 0, 0, 0]), theirKeys.getElement(i, [0, 0, 0, 0]), 3)
				compared++
			}
		}
		expect(compared).toBeGreaterThan(100)
	}, 60000)

	it('keeps the clips the file has, but those of the same names', async () => {
		const knight = await read('knight.glb')
		const source = mixamoFile().document
		const first = await makeClipsFile(source, knight, { bones: {}, clips: [{ from: 'mixamo.com', name: 'A' }] })
		const second = await makeClipsFile(source, knight, { bones: {}, clips: [{ from: 'mixamo.com', name: 'B' }], existing: first.data })
		expect(second.kept).toEqual(['A'])
		expect(
			(await readModel(second.data))
				.getRoot()
				.listAnimations()
				.map((clip) => clip.getName())
		).toEqual(['A', 'B'])
		const third = await makeClipsFile(source, knight, { bones: {}, clips: [{ from: 'mixamo.com', name: 'A' }], existing: second.data })
		expect(third.kept).toEqual(['B'])
		expect(
			(await readModel(third.data))
				.getRoot()
				.listAnimations()
				.map((clip) => clip.getName())
		).toEqual(['B', 'A'])
	}, 60000)
})

describe('a rest in another pose: arms straight out on arms 45° down (T onto A, and A onto T)', () => {
	const models = new URL('../../assets/groups/characters/models/characters/', import.meta.url)
	const read = async (file: string) => {
		await MeshoptDecoder.ready
		return new NodeIO()
			.registerExtensions(ALL_EXTENSIONS)
			.registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
			.readBinary(readFileSync(new URL(file, models)))
	}
	const named = (document: Document, name: string) =>
		document
			.getRoot()
			.listNodes()
			.find((node) => node.getName() === name)!
	/** What a clip gives a node's turn at a time, its rest where it does not move it */
	const turnAt = (document: Document, clip: string, node: Node, time: number): number[] => {
		const channel = document
			.getRoot()
			.listAnimations()
			.find((each) => each.getName() === clip)!
			.listChannels()
			.find((each) => each.getTargetNode() === node && each.getTargetPath() === 'rotation')
		if (!channel) return node.getRotation()
		const input = channel.getSampler()!.getInput()!
		const output = channel.getSampler()!.getOutput()!
		let i = 0
		while (i < input.getCount() - 2 && input.getElement(i + 1, [0])[0] <= time) i++
		if (input.getCount() < 2) return output.getElement(0, [0, 0, 0, 0])
		const [from, to] = [input.getElement(i, [0])[0], input.getElement(i + 1, [0])[0]]
		const t = Math.min(Math.max((time - from) / (to - from || 1), 0), 1)
		const a = output.getElement(i, [0, 0, 0, 0])
		let b = output.getElement(i + 1, [0, 0, 0, 0])
		if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) b = b.map((value) => -value)
		const mixed = a.map((value, axis) => value + (b[axis] - value) * t)
		const length = Math.hypot(...mixed)
		return mixed.map((value) => value / length)
	}
	const worldAt = (document: Document, clip: string, node: Node, time: number): Q => {
		const parent = node.getParentNode()
		return mul(parent ? worldAt(document, clip, parent, time) : [0, 0, 0, 1], turnAt(document, clip, node, time))
	}
	const rotate = (q: readonly number[], v: readonly number[]) => {
		const [x, y, z] = mul(mul(q, [v[0], v[1], v[2], 0]), inv(q))
		const length = Math.hypot(x, y, z)
		return [x / length, y / length, z / length]
	}
	/** Which way a bone points at a time of a clip: to the bone that hangs from it */
	const pointing = (document: Document, clip: string, bone: string, child: string, time: number) =>
		rotate(worldAt(document, clip, named(document, bone), time), named(document, child).getTranslation())
	const degrees = (a: number[], b: number[]) => (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI
	/** Bones with the one they point at, in the rig */
	const LIMBS = [
		['upperarm.l', 'lowerarm.l'],
		['lowerarm.l', 'wrist.l'],
		['upperarm.r', 'lowerarm.r'],
		['lowerarm.r', 'wrist.r'],
		['upperleg.l', 'lowerleg.l'],
		['lowerleg.l', 'foot.l'],
		['upperleg.r', 'lowerleg.r'],
		['lowerleg.r', 'foot.r'],
		['spine', 'chest']
	]
	const restPointing = (document: Document, bone: string, child: string) => {
		const world = (node: Node | null): Q => (node ? mul(world(node.getParentNode()), node.getRotation()) : [0, 0, 0, 1])
		return rotate(world(named(document, bone)), named(document, child).getTranslation())
	}

	/**
	 * The rig as a file of another rest: the keys as they were, so that a pose is the same pose; its arms at rest turned
	 * `angle` in the world about the way it faces, each its own way, and renamed as Mixamo's
	 */
	const otherRest = async (angle: number, twisted = false) => {
		const source = await read('rig_medium_clips.glb')
		const root = source.getRoot()
		const clip = root.listAnimations().find((each) => /attack|slash|chop/i.test(each.getName()))!
		for (const other of root.listAnimations()) if (other !== clip) other.dispose()
		if (twisted) {
			// its bones' own axes lying otherwise too: the keys and places written for them, the same pose in the world
			const nodes = root.listNodes()
			const extra = new Map(nodes.map((node, i) => [node, axis(0.6, 0.64, 0.48, 0.3 + i * 0.13)]))
			const twist = (node: Node | null): Q => (node ? extra.get(node)! : [0, 0, 0, 1])
			for (const channel of clip.listChannels()) {
				if (channel.getTargetPath() !== 'rotation') continue
				const node = channel.getTargetNode()!
				const output = channel.getSampler()!.getOutput()!
				const copy = source
					.createAccessor()
					.setType('VEC4')
					.setArray(new Float32Array(output.getCount() * 4))
					.setBuffer(root.listBuffers()[0])
				for (let i = 0; i < output.getCount(); i++)
					copy.setElement(i, mul(mul(inv(twist(node.getParentNode())), output.getElement(i, [0, 0, 0, 0])), twist(node)))
				channel.getSampler()!.setOutput(copy)
			}
			for (const node of nodes) {
				const parent = node.getParentNode()
				node.setRotation(mul(mul(inv(twist(parent)), node.getRotation()), twist(node)))
				const [x, y, z] = mul(mul(inv(twist(parent)), [...node.getTranslation(), 0]), twist(parent))
				node.setTranslation([x, y, z])
			}
		}
		for (const [name, side] of [
			['upperarm.l', 1],
			['upperarm.r', -1]
		] as const) {
			const arm = named(source, name)
			const world = (node: Node | null): Q => (node ? mul(world(node.getParentNode()), node.getRotation()) : [0, 0, 0, 1])
			const turn = axis(0, 0, 1, angle * side)
			const parent = world(arm.getParentNode())
			arm.setRotation(mul(mul(inv(parent), turn), world(arm)))
		}
		const toMixamo = Object.fromEntries(Object.entries(MIXAMO_TO_KAYKIT).map(([a, b]) => [b, `mixamorig:${a}`]))
		for (const node of root.listNodes()) if (toMixamo[node.getName()]) node.setName(toMixamo[node.getName()])
		return { source, clip: clip.getName(), toMixamo }
	}

	it.each([
		['45° one way', Math.PI / 4, false],
		['45° the other', -Math.PI / 4, false],
		['45° with its bones’ axes lying otherwise', Math.PI / 4, true]
	] as const)(
		'reads the same pose on both, every limb within 1°: %s',
		async (_, angle, twisted) => {
			const knight = await read('knight.glb')
			const { source, clip, toMixamo } = await otherRest(angle, twisted)
			const into = await emptyClipsFile(knight)
			const table = guessBones(
				clipBones(source).map(({ name }) => name),
				modelBones(knight).map(({ name }) => name),
				MIXAMO_TO_KAYKIT
			)
			const [made] = retargetClips(source, knight, into, { bones: table, clips: [{ from: clip, name: 'C' }] })
			let worst = 0
			for (let i = 0; i <= 20; i++) {
				const time = (made.seconds * i) / 20
				for (const [bone, child] of LIMBS) {
					const theirs = pointing(source, clip, toMixamo[bone], toMixamo[child], time)
					const mine = pointing(into, 'C', bone, child, time)
					worst = Math.max(worst, degrees(theirs, mine))
				}
			}
			expect(worst).toBeLessThan(1)
		},
		60000
	)

	it('holds the file’s rest as the file has it: its arm where its arm is, whatever the model’s rest', async () => {
		const knight = await read('knight.glb')
		const { source, toMixamo } = await otherRest(Math.PI / 4)
		const into = await emptyClipsFile(knight)
		const rest = source.createAnimation('rest')
		const buffer = source.getRoot().listBuffers()[0]
		for (const node of source.getRoot().listNodes()) {
			const sampler = source
				.createAnimationSampler()
				.setInput(
					source
						.createAccessor()
						.setType('SCALAR')
						.setArray(new Float32Array([0, 1]))
						.setBuffer(buffer)
				)
				.setOutput(
					source
						.createAccessor()
						.setType('VEC4')
						.setArray(new Float32Array([...node.getRotation(), ...node.getRotation()]))
						.setBuffer(buffer)
				)
			rest.addSampler(sampler).addChannel(source.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(sampler))
		}
		const table = guessBones(
			clipBones(source).map(({ name }) => name),
			modelBones(knight).map(({ name }) => name),
			MIXAMO_TO_KAYKIT
		)
		retargetClips(source, knight, into, { bones: table, clips: [{ from: 'rest', name: 'R' }] })
		const arm = pointing(into, 'R', 'upperarm.l', 'lowerarm.l', 0)
		expect(degrees(arm, restPointing(source, toMixamo['upperarm.l'], toMixamo['lowerarm.l']))).toBeLessThan(0.5)
		expect(degrees(arm, restPointing(knight, 'upperarm.l', 'lowerarm.l'))).toBeGreaterThan(40)
	}, 60000)

	it('where the bones point alike at rest, a key at the file’s rest is the model’s rest', async () => {
		const knight = await read('knight.glb')
		const { source } = await otherRest(0)
		const into = await emptyClipsFile(knight)
		const rest = source.createAnimation('rest')
		const buffer = source.getRoot().listBuffers()[0]
		for (const node of source.getRoot().listNodes()) {
			const sampler = source
				.createAnimationSampler()
				.setInput(
					source
						.createAccessor()
						.setType('SCALAR')
						.setArray(new Float32Array([0, 1]))
						.setBuffer(buffer)
				)
				.setOutput(
					source
						.createAccessor()
						.setType('VEC4')
						.setArray(new Float32Array([...node.getRotation(), ...node.getRotation()]))
						.setBuffer(buffer)
				)
			rest.addSampler(sampler).addChannel(source.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(sampler))
		}
		const table = guessBones(
			clipBones(source).map(({ name }) => name),
			modelBones(knight).map(({ name }) => name),
			MIXAMO_TO_KAYKIT
		)
		retargetClips(source, knight, into, { bones: table, clips: [{ from: 'rest', name: 'R' }] })
		for (const name of Object.values(MIXAMO_TO_KAYKIT)) closeTurn(turnAt(into, 'R', named(into, name), 0), named(knight, name).getRotation(), 4)
	}, 60000)

	it('KayKit’s own rest is a T-pose', async () => {
		const knight = await read('knight.glb')
		// (as read: arms 0.998 along x, 3.3° back; legs 2° from straight down)
		for (const [bone, side] of [
			['upperarm.l', 1],
			['upperarm.r', -1]
		] as const)
			expect(degrees(restPointing(knight, bone, bone.replace('upper', 'lower')), [side, 0, 0])).toBeLessThan(5)
		for (const bone of ['upperleg.l', 'upperleg.r'])
			expect(degrees(restPointing(knight, bone, bone.replace('upper', 'lower')), [0, -1, 0])).toBeLessThan(5)
	})
})
