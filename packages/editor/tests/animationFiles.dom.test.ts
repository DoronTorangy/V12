/**
 * The Animation panel's animation files (E2E plan AN5), its model with real GLBs and a stage that says what it is told:
 * the clip picked saved with its marks; a file's bones against the model's by name and by hand; a preview written
 * nowhere and put away; written to the look for a type, refused for a file of no type's, baked for any
 */
import { createRoot } from 'solid-js'
import type { ModelDef } from '@v12-engine/client'
import { Document, NodeIO } from '@gltf-transform/core'
import { describe, expect, it } from 'vitest'
import type { KeyedClip } from '#editor/clipEdit'
import { type AnimationFilesSubject, createAnimationFiles } from '#editor/editor/animationFiles'
import type { ModelStage } from '#editor/editor/ModelStage'
import { makeAnimationFile } from '#editor/retarget'

function rig(names: [string, string]) {
	const document = new Document()
	document.createBuffer()
	const [a, b] = names.map((name) => document.createNode(name))
	a.addChild(b)
	b.setTranslation([0, 1, 0])
	document.createScene().addChild(a)
	return document
}

const swing: KeyedClip = {
	name: 'Swing',
	tracks: [
		{
			bone: 'arm',
			path: 'rotation',
			ease: 'linear',
			keys: [
				{ at: 0, value: [0, 0, 0, 1] },
				{ at: 1, value: [0.7071068, 0, 0, 0.7071068] }
			]
		}
	]
}
const FILE = 'animations/swing.anim.glb'

async function setup(type: string | undefined, names: [string, string] = ['Body', 'Limb']) {
	const bytes: Record<string, Uint8Array> = {
		'other.glb': await new NodeIO().writeBinary(rig(names)),
		[FILE]: await makeAnimationFile(rig(['body', 'arm']), swing, { def: { marks: [{ name: 'hit', at: 0.5 }] } })
	}
	const did: string[] = []
	const saved: { src: string; clip: unknown; options: unknown }[] = []
	const looks: { type: string; entry: { model: ModelDef } }[] = []
	let model: ModelDef = { src: 'other.glb', scale: 1 }
	const stage = {
		setAnimation: async (src: string, file: string, how: unknown) => void did.push(`lay ${src} ${file} ${JSON.stringify(how)}`),
		setClips: async (src: string, file: string) => void did.push(`clips ${src} ${file}`)
	} as unknown as ModelStage
	const subject: AnimationFilesSubject = {
		src: () => 'other.glb',
		type: () => type,
		stage: () => stage,
		model: () => model,
		patch: (next) => (model = next),
		show: async () => void did.push('show'),
		clip: () => 'Swing',
		clips: () => ['Swing', 'Idle'],
		keyed: (name) => ({ ...swing, name }),
		play: (name) => void did.push(`play ${name}`),
		say: (words) => void did.push(`say ${words}`)
	}
	const editor = {
		saveAnimation: async (src: string, clip: unknown, options: { name?: string }) => {
			saved.push({ src, clip, options })
			return { ok: true as const, value: { file: `animations/${options.name}.anim.glb` } }
		},
		animationFiles: async () => [FILE],
		modelBytes: async (path: string) => {
			if (!bytes[path]) throw new Error(`no ${path}`)
			return bytes[path].slice().buffer
		},
		writeClips: async (src: string, data: Uint8Array) => {
			bytes['other.clips.glb'] = data
			return src.replace(/\.glb$/, '.clips.glb')
		},
		saveLook: async (of: string, entry: { model?: ModelDef }) => void looks.push({ type: of, entry: entry as { model: ModelDef } })
	}
	const files = createRoot(() => createAnimationFiles(editor as never, subject))
	return { files, did, saved, looks, bytes, model: () => model }
}

describe('The Animation panel’s animation files', () => {
	it('saves the clip picked under the name typed, and every clip under its own', async () => {
		const { files, saved, did } = await setup('footman')
		await files.toggle(true)
		expect(files.name()).toBe('Swing')
		files.setName('Chop')
		await files.save()
		expect(saved[0]).toMatchObject({ src: 'other.glb', options: { name: 'Chop' } })
		expect(did.at(-1)).toContain('Saved as animations/Chop.anim.glb')
		await files.save(true)
		expect(saved.slice(1).map((each) => (each.options as { name: string }).name)).toEqual(['Swing', 'Idle'])
	})

	it('matches what it can, says what it cannot, previews nothing written, and takes the preview back', async () => {
		const { files, did, looks } = await setup('footman')
		await files.toggle(true, FILE)
		expect(files.sourceBones().map((bone) => bone.name)).toEqual(['arm'])
		expect(files.targetBones().map((bone) => bone.name)).toEqual(['Body', 'Limb'])
		expect(files.bones()).toEqual({})
		await files.preview()
		expect(files.problem()).toContain('pick which is which')
		files.setBone('arm', 'Limb')
		expect(files.bones()).toEqual({ arm: 'Limb' })
		await files.preview()
		expect(files.problem()).toBe('')
		expect(did).toContain(`lay other.glb ${FILE} {"bones":{"arm":"Limb"}}`)
		expect(did).toContain(`play ${FILE}`)
		expect(looks).toEqual([])
		await files.toggle(false)
		expect(did.at(-2)).toBe(`lay other.glb ${FILE} null`)
		expect(files.open()).toBe(false)
	})

	it('finds the bones by their names where they are the same', async () => {
		const { files } = await setup('footman', ['body', 'arm'])
		await files.pick(FILE)
		expect(files.bones()).toEqual({ arm: 'arm' })
	})

	it('writes the file, its table, what plays it and its marks to the type’s look', async () => {
		const { files, looks, did, model } = await setup('footman')
		await files.pick(FILE)
		files.setBone('arm', 'Limb')
		files.setAs('walk')
		await files.writeLook()
		expect(looks[0].type).toBe('footman')
		expect(looks[0].entry.model).toMatchObject({
			animations: { walk: FILE },
			animationFiles: { [FILE]: { bones: { arm: 'Limb' } } },
			clips: { [FILE]: { marks: [{ name: 'hit', at: 0.5 }] } }
		})
		expect(model().animationFiles?.[FILE]).toEqual({ bones: { arm: 'Limb' } })
		expect(did.at(-1)).toContain('as its walk')
	})

	it('refuses a look for a file of no type’s in words, and bakes it into its file of clips instead', async () => {
		const { files, looks, bytes, model } = await setup(undefined)
		await files.pick(FILE)
		files.setBone('arm', 'Limb')
		await files.writeLook()
		expect(files.problem()).toContain('no look')
		expect(looks).toEqual([])
		await files.bake()
		expect(files.problem()).toBe('')
		const baked = await new NodeIO().readBinary(bytes['other.clips.glb'])
		const [clip] = baked.getRoot().listAnimations()
		expect(clip.getName()).toBe('swing')
		expect(clip.listChannels().map((channel) => channel.getTargetNode()?.getName())).toContain('Limb')
		expect(model().clipsFile).toBe('other.clips.glb')
	})
})
