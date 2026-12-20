/**
 * Model Setup's Import clips (E2E plan AN1), with no page and a stand-in for its stage: a file brought and its bones
 * matched, a bone moved by hand, a preview on the model that writes nothing, written beside it with the look naming it,
 * put away leaving nothing, and what is refused
 */
import { createRoot } from 'solid-js'
import { Document, NodeIO } from '@gltf-transform/core'
import { describe, expect, it } from 'vitest'
import { type ClipImportHost, createClipImport } from '#editor/editor/clipImport'
import { readModel } from '#editor/gltfFiles'
import type { ModelStage } from '#editor/editor/ModelStage'

const io = new NodeIO()

async function glb(document: Document) {
	return io.writeBinary(document)
}

/** A chain of bones by these names, with a skin, and a clip where it says */
async function rig(names: string[], clip?: string) {
	const document = new Document()
	document.createBuffer()
	const nodes = names.map((name) => document.createNode(name))
	const scene = document.createScene()
	scene.addChild(nodes[0])
	for (let i = 1; i < nodes.length; i++) nodes[i - 1].addChild(nodes[i])
	const skin = document.createSkin()
	for (const node of nodes) skin.addJoint(node)
	if (clip) {
		const buffer = document.getRoot().listBuffers()[0]
		const animation = document.createAnimation(clip)
		for (const node of nodes) {
			const sampler = document
				.createAnimationSampler()
				.setInput(
					document
						.createAccessor()
						.setType('SCALAR')
						.setArray(new Float32Array([0, 2]))
						.setBuffer(buffer)
				)
				.setOutput(
					document
						.createAccessor()
						.setType('VEC4')
						.setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]))
						.setBuffer(buffer)
				)
			animation.addSampler(sampler).addChannel(document.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(sampler))
		}
	}
	return glb(document)
}

async function setup(host: Partial<ClipImportHost> = {}) {
	const model = await rig(['hips', 'upperarm.l', 'wrist.l'])
	const did: string[] = []
	const written: { src: string; data: Uint8Array }[] = []
	let clipsFile: string | undefined
	const stage = {
		setClips: async (src: string, file: string, data?: Uint8Array | null) => {
			did.push(`clips ${src} ${file} ${data === null ? 'none' : data ? 'bytes' : 'file'}`)
		}
	} as unknown as ModelStage
	const imports = createRoot(() =>
		createClipImport(
			{
				writeClips: async (src, data) => {
					written.push({ src, data })
					return 'knight.clips.glb'
				},
				modelBytes: async () => model.buffer.slice(model.byteOffset, model.byteOffset + model.byteLength) as ArrayBuffer,
				project: { has: () => false, convertFbx: async () => new Uint8Array() },
				...host
			},
			{
				src: 'knight.glb',
				stage: () => stage,
				clipsFile: () => clipsFile,
				setClipsFile: (file) => (clipsFile = file),
				show: async () => void did.push('show'),
				playClip: (name) => void did.push(`play ${name}`),
				say: (words) => void did.push(`say ${words}`)
			}
		)
	)
	return { imports, did, written, clipsFile: () => clipsFile }
}

const mixamo = async () =>
	new File(
		[(await rig(['mixamorig:Hips', 'mixamorig:LeftArm', 'mixamorig:Neck', 'mixamorig:LeftHand'], 'mixamo.com')) as BlobPart],
		'Sword Slash.glb'
	)

describe('Import clips', () => {
	it('matches the bones by the preset and lists the clips under the file’s name', async () => {
		const { imports } = await setup()
		await imports.bring([await mixamo()])
		expect(imports.problem()).toBe('')
		expect(imports.bones()).toEqual({ 'mixamorig:Hips': 'hips', 'mixamorig:LeftArm': 'upperarm.l', 'mixamorig:LeftHand': 'wrist.l' })
		expect(imports.clips()).toEqual([{ from: 'mixamo.com', name: 'Sword Slash', seconds: 2, on: true }])
	})

	it('takes a bone of the model from whichever had it, and matches by name alone without the table', async () => {
		const { imports } = await setup()
		await imports.bring([await mixamo()])
		imports.setBone('mixamorig:Neck', 'wrist.l')
		expect(imports.bones()['mixamorig:Neck']).toBe('wrist.l')
		expect(imports.bones()['mixamorig:LeftHand']).toBeUndefined()
		imports.setBone('mixamorig:Neck', '')
		expect(imports.bones()['mixamorig:Neck']).toBeUndefined()
		imports.pickPreset('')
		expect(imports.bones()).toEqual({ 'mixamorig:Hips': 'hips' })
		imports.pickPreset('mixamo-kaykit')
		expect(Object.keys(imports.bones())).toHaveLength(3)
	})

	it('previews on the model writing nothing, and writes beside it, the look to name it', async () => {
		const { imports, did, written, clipsFile } = await setup()
		await imports.bring([await mixamo()])
		imports.setClip('mixamo.com', { name: 'Slash' })
		await imports.preview()
		expect(written).toEqual([])
		expect(did).toEqual(['clips knight.glb #preview bytes', 'show', 'play Slash'])
		expect(imports.previewed()).toEqual(['Slash'])
		expect(clipsFile()).toBeUndefined()

		did.length = 0
		await imports.write()
		expect(written).toHaveLength(1)
		expect(written[0].src).toBe('knight.glb')
		const file = (await readModel(written[0].data)).getRoot()
		expect(file.listAnimations().map((clip) => clip.getName())).toEqual(['Slash'])
		expect(file.listSkins()).toEqual([])
		expect(clipsFile()).toBe('knight.clips.glb')
		// the preview gone, the file as written laid in its place, the model shown again and the clip played
		expect(did.slice(0, 4)).toEqual(['clips knight.glb #preview none', 'clips knight.glb knight.clips.glb file', 'show', 'play Slash'])
		expect(did[4]).toContain('1 clips in knight.clips.glb')
		expect(imports.source()).toBeUndefined()
	})

	it('put away leaves nothing on the model', async () => {
		const { imports, did } = await setup()
		await imports.bring([await mixamo()])
		await imports.preview()
		did.length = 0
		await imports.cancel()
		expect(did).toEqual(['clips knight.glb #preview none', 'show'])
		expect(imports.source()).toBeUndefined()
	})

	it('refuses a file with no clips, one that is no model, an FBX without the dev server, and writing without bones or clips', async () => {
		const { imports } = await setup()
		await imports.bring([new File([(await rig(['a'])) as BlobPart], 'still.glb')])
		expect(imports.problem()).toContain('still.glb has no clips')
		await imports.bring([new File(['x'], 'notes.txt')])
		expect(imports.problem()).toContain('a file of clips is a GLB')
		await imports.bring([new File(['x'], 'walk.fbx')])
		expect(imports.problem()).toContain('fbx2gltf')

		await imports.bring([await mixamo()])
		imports.setClip('mixamo.com', { on: false })
		await imports.write()
		expect(imports.problem()).toContain('Pick the clips')
		imports.setClip('mixamo.com', { on: true })
		for (const name of Object.keys(imports.bones())) imports.setBone(name, '')
		await imports.preview()
		expect(imports.problem()).toContain('No bone of the file')
	})

	it('takes an FBX by way of the dev server', async () => {
		const bytes = await rig(['mixamorig:Hips'], 'mixamo.com')
		const { imports } = await setup({ project: { has: () => true, convertFbx: async () => bytes } })
		await imports.bring([new File(['fbx'], 'Run.fbx')])
		expect(imports.clips()[0].name).toBe('Run')
		expect(imports.bones()).toEqual({ 'mixamorig:Hips': 'hips' })
	})
})
