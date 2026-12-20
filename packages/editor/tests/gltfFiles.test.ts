/**
 * Model files in the page: a glTF with the files it names made one GLB on the way in, each model stood where a game
 * stands one as it comes in, a part cut out as a model of its own (stood at the origin, with nothing the rest used),
 * and a glTF written whole
 */
import { Document, getBounds, type Node, NodeIO } from '@gltf-transform/core'
import { describe, expect, it } from 'vitest'
import { cutOut, fileNameOf, isAnimationOnly, modelFiles, nodesOf, readModel, stoodSaid } from '#editor/gltfFiles'
import { assetPathFor } from '#editor/editor/project'

/** A pack of two boxes under a root turned as Sketchfab turns a scene (Z up to Y up), each box with a material of its own */
function pack(): Document {
	const document = new Document()
	const buffer = document.createBuffer()
	const scene = document.createScene('Scene')
	const root = document.createNode('Sketchfab_model').setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2])
	scene.addChild(root)
	const box = (name: string, x: number) => {
		const position = document
			.createAccessor()
			.setType('VEC3')
			.setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]))
			.setBuffer(buffer)
		const indices = document
			.createAccessor()
			.setType('SCALAR')
			.setArray(new Uint16Array([0, 1, 2, 1, 3, 2]))
			.setBuffer(buffer)
		const material = document.createMaterial(`${name}-paint`).setBaseColorFactor([x, 0.5, 0.5, 1])
		const primitive = document.createPrimitive().setAttribute('POSITION', position).setIndices(indices).setMaterial(material)
		const node = document
			.createNode(name)
			.setMesh(document.createMesh(`${name}-mesh`).addPrimitive(primitive))
			.setTranslation([x, 0, 0])
		root.addChild(node)
		return node
	}
	box('Tree_0', 2)
	box('Rock_1', 5)
	return document
}

/**
 * A tree as a download from Sketchfab has it (`handpainted_pine_tree.glb`): Z up turned to Y up and back by two nodes,
 * made in centimetres (577 tall), and stood 765 from the origin of the scene it was made in
 */
function centimetreTree(): Document {
	const document = new Document()
	const buffer = document.createBuffer()
	const position = document
		.createAccessor()
		.setType('VEC3')
		.setArray(new Float32Array([-164, 0, -168, 171, 0, 167, 0, 577, 0]))
		.setBuffer(buffer)
	const mesh = document.createMesh('tree').addPrimitive(document.createPrimitive().setAttribute('POSITION', position))
	const tree = document.createNode('PineTree_001').setTranslation([765, 0, 0]).setMesh(mesh)
	const fbx = document.createNode('tree.fbx').setRotation([Math.SQRT1_2, 0, 0, Math.SQRT1_2]).addChild(tree)
	const root = document.createNode('Sketchfab_model').setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]).addChild(fbx)
	document.createScene('Scene').addChild(root)
	return document
}

/** Where a model stands, rounded: the middle of its footprint and its lowest point (x, y, z), and how tall it is */
function footOf(document: Document): { at: number[]; tall: number } {
	const { min, max } = getBounds(document.getRoot().listScenes()[0])
	const round = (n: number) => Math.round(n * 1000) / 1000 + 0
	return { at: [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2].map(round), tall: round(max[1] - min[1]) }
}

const io = new NodeIO()
const file = (name: string, data: Uint8Array | string) => new File([data as BlobPart], name)

describe('model files in the page', () => {
	it('make a glTF with the files it names one GLB, say what is missing, and take a GLB', async () => {
		const { json, resources } = await io.writeJSON(pack(), { basename: 'trees' })
		const bin = resources['trees.bin']
		expect(bin).toBeTruthy()
		const gltf = file('trees.gltf', JSON.stringify(json))
		const glb = file('other.glb', await io.writeBinary(pack()))
		const taken = await modelFiles([gltf, file('trees.bin', bin), glb, file('notes.txt', 'x')])
		expect(taken.models.map((model) => model.name)).toEqual(['trees.glb', 'other.glb'])
		expect(taken.rest.map((each) => each.name)).toEqual(['notes.txt'])
		expect(taken.problems).toEqual([])
		const read = await io.readBinary(taken.models[0].data)
		expect(
			read
				.getRoot()
				.listNodes()
				.map((node) => node.getName())
		).toEqual(['Sketchfab_model', 'Tree_0', 'Rock_1'])
		// without its bin: said, and the glTF not taken
		const alone = await modelFiles([gltf])
		expect(alone.models).toEqual([])
		expect(alone.problems[0]).toMatch(/trees\.gltf names trees\.bin: drop them with it/)
	})

	it('stand a model where a game stands one as it comes in: its middle at its origin, a hundredth of its size if made in centimetres', async () => {
		const before = footOf(centimetreTree())
		expect(before).toEqual({ at: [768.5, 0, -0.5], tall: 577 })
		const { models } = await modelFiles([file('pine.glb', await io.writeBinary(centimetreTree()))])
		const stood = await io.readBinary(models[0].data)
		expect(footOf(stood)).toEqual({ at: [0, 0, 0], tall: 5.77 })
		// its nodes as they were, the root moved and sized: Babylon's way round of it comes from them as before
		expect(nodesOf(stood).map((node) => node.getName())).toEqual(['PineTree_001', 'tree.fbx', 'Sketchfab_model'])
		const { off, size, scale } = models[0].stood!
		const round = (each: number[]) => each.map((n) => Math.round(n * 1000) / 1000 + 0)
		expect({ off: round(off), size: round(size), scale }).toEqual({ off: [768.5, 0, -0.5], size: [335, 577, 335], scale: 0.01 })
		expect(stoodSaid(models)).toEqual([
			'pine.glb: its middle put at its origin (it was 768.5, 0, -0.5 off), and made a hundredth of its size, being 335 × 577 × 335: it was made in centimetres'
		])
		// one already where a game stands it is taken as it came, byte for byte
		const standing = await io.writeBinary(stood)
		const again = await modelFiles([file('pine.glb', standing)])
		expect(again.models[0].stood).toBeUndefined()
		expect(again.models[0].data).toEqual(standing)
		expect(stoodSaid(again.models)).toEqual([])
	})

	it('stand a model whose root a clip moves by a node that holds it, so the clip does not undo it', async () => {
		const document = centimetreTree()
		const root = document.getRoot().listScenes()[0].listChildren()[0]
		const times = document
			.createAccessor()
			.setType('SCALAR')
			.setArray(new Float32Array([0, 1]))
		const places = document
			.createAccessor()
			.setType('VEC3')
			.setArray(new Float32Array([0, 0, 0, 0, 10, 0]))
		const sampler = document.createAnimationSampler().setInput(times).setOutput(places)
		const channel = document.createAnimationChannel().setTargetNode(root).setTargetPath('translation').setSampler(sampler)
		document.createAnimation('bob').addSampler(sampler).addChannel(channel)
		const { models } = await modelFiles([file('bobbing.glb', await io.writeBinary(document))])
		const stood = await io.readBinary(models[0].data)
		const [holder] = stood.getRoot().listScenes()[0].listChildren()
		expect(holder.getName()).toBe('Scene')
		expect(holder.listChildren().map((node) => node.getName())).toEqual(['Sketchfab_model'])
		// the root as the clip has it, the holder moved and sized
		expect(holder.listChildren()[0].getTranslation()).toEqual([0, 0, 0])
		expect(holder.getScale()).toEqual([0.01, 0.01, 0.01])
		expect(footOf(stood)).toEqual({ at: [0, 0, 0], tall: 5.77 })
	})

	it('takes a file of clips and bones with no mesh (a Mixamo clip out of Blender) as an animation file, not a model', async () => {
		const document = new Document()
		document.createBuffer()
		const hips = document.createNode('mixamorig:Hips').setTranslation([0, 100, 0])
		const spine = document.createNode('mixamorig:Spine')
		hips.addChild(spine)
		const armature = document.createNode('Armature').setScale([0.01, 0.01, 0.01]).addChild(hips)
		document.createScene('Scene').addChild(armature)
		document.createSkin().addJoint(hips).addJoint(spine)
		const times = document
			.createAccessor()
			.setType('SCALAR')
			.setArray(new Float32Array([0, 1]))
		const turns = document
			.createAccessor()
			.setType('VEC4')
			.setArray(new Float32Array([0, 0, 0, 1, 0, 0.38, 0, 0.92]))
		const sampler = document.createAnimationSampler().setInput(times).setOutput(turns)
		const channel = document.createAnimationChannel().setTargetNode(spine).setTargetPath('rotation').setSampler(sampler)
		document.createAnimation('mixamo.com').addSampler(sampler).addChannel(channel)
		expect(isAnimationOnly(document)).toBe(true)
		const bytes = await io.writeBinary(document)
		const { models } = await modelFiles([file('Untitled.glb', bytes)])
		expect(models[0].name).toBe('Untitled.anim.glb')
		expect(models[0].animation).toBe(true)
		// not stood: its bytes as they came
		expect(models[0].stood).toBeUndefined()
		expect(models[0].data).toEqual(bytes)
		expect(stoodSaid(models)).toEqual([
			'Untitled.anim.glb: an animation (clips, no mesh), brought in as an animation file. Open it to apply it to a model'
		])
		// where it goes: with the animations the editor saves
		expect(assetPathFor(models[0].name)).toBe('models/animations/untitled.anim.glb')
		// a model with clips is still a model
		expect(isAnimationOnly(pack())).toBe(false)
	})

	it('cut a part out as a model of its own: its node at the origin as it stood, nothing the rest used, as a GLB or a glTF', async () => {
		const whole = await readModel(await io.writeBinary(pack()))
		expect(nodesOf(whole).map((node) => node.getName())).toEqual(['Sketchfab_model', 'Tree_0', 'Rock_1'])
		const glb = await cutOut(whole, 2, 'glb', 'rock')
		const piece = (await io.readBinary(glb)).getRoot()
		expect(piece.listNodes().map((node) => node.getName())).toEqual(['Rock_1'])
		expect(piece.listMeshes().map((mesh) => mesh.getName())).toEqual(['Rock_1-mesh'])
		expect(piece.listMaterials().map((material) => material.getName())).toEqual(['Rock_1-paint'])
		expect(piece.listScenes().map((scene) => scene.getName())).toEqual(['rock'])
		const node = piece.listNodes()[0]
		expect(node.getTranslation()).toEqual([0, 0, 0])
		// its parent's turn baked into it: as it stood in the pack
		expect(node.getRotation().map((n) => Math.round(n * 1000) / 1000)).toEqual([-0.707, 0, 0, 0.707])
		// the whole is as it was
		expect(nodesOf(whole)).toHaveLength(3)
		// as a glTF: one file, its buffer inside it, read back
		const gltf = await cutOut(whole, 1, 'gltf', 'tree')
		const json = JSON.parse(new TextDecoder().decode(gltf)) as { buffers: { uri: string }[]; nodes: { name: string }[] }
		expect(json.buffers[0].uri).toMatch(/^data:application\/octet-stream;base64,/)
		expect(json.nodes.map((each) => each.name)).toEqual(['Tree_0'])
		expect(nodesOf(await readModel(gltf)).map((each) => each.getName())).toEqual(['Tree_0'])
	})

	it('cut several parts out as one model: as they stood to each other, stood together on the ground; or joined into one mesh', async () => {
		const whole = await readModel(await io.writeBinary(pack()))
		const both = (await io.readBinary(await cutOut(whole, [1, 2], 'glb', 'grove'))).getRoot()
		expect(both.listNodes().map((node) => node.getName())).toEqual(['Tree_0', 'Rock_1'])
		expect(both.listMaterials()).toHaveLength(2)
		const [tree, rock] = both.listNodes()
		// the pack's root turned them: x stays x, y became z. 3 apart on x as in the pack; the group's middle at 0 on x and z
		const at = (node: Node) => node.getTranslation().map((n) => Math.round(n * 1000) / 1000)
		expect(at(rock)[0] - at(tree)[0]).toBe(3)
		expect(at(tree)[0]).toBe(-2)
		expect(at(rock)[0]).toBe(1)
		// each face is in the plane z = 0 of its box, turned to y = 0: the lowest point of the group on the ground, the middle across at 0
		expect(at(tree)[1]).toBe(0)
		expect(Math.abs(at(tree)[2])).toBeLessThanOrEqual(0.5)
		// joined: one node, one mesh of two primitives (a material each), their places baked into the vertices
		const joined = (await io.readBinary(await cutOut(whole, [1, 2], 'glb', 'grove', { merge: true }))).getRoot()
		expect(joined.listNodes()).toHaveLength(1)
		expect(joined.listMeshes()).toHaveLength(1)
		expect(joined.listMeshes()[0].listPrimitives()).toHaveLength(2)
		expect(joined.listNodes()[0].getTranslation()).toEqual([0, 0, 0])
		const xs = joined
			.listMeshes()[0]
			.listPrimitives()
			.map((primitive) => primitive.getAttribute('POSITION')!.getMin([])[0])
			.sort((a, b) => a - b)
		expect(xs.map((x) => Math.round(x * 1000) / 1000)).toEqual([-2, 1])
	})

	it('name a file from a node', () => {
		expect(fileNameOf('ArvoreOval.001_7')).toBe('arvoreoval.001_7')
		expect(fileNameOf('  Big Tree (old) ')).toBe('big-tree-old')
		expect(fileNameOf('***')).toBe('part')
	})
})
