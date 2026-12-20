import { createSignal } from 'solid-js'
import type { Document } from '@gltf-transform/core'
import type { Project } from '#editor/editor/project'
import type { ModelStage } from '#editor/editor/ModelStage'
import { modelFiles, readModel } from '#editor/gltfFiles'
import { type BoneMap, clipBones, clipNames, guessBones, makeClipsFile, modelBones, RETARGET_PRESETS, type SkeletonBone } from '#editor/retarget'

/*
 * The model of Model Setup's Import clips (E2E plan AN1): a file of clips brought, its bones against the model's in a
 * table (by name and the preset, the rest picked), its clips named, previewed on the model before anything is written,
 * written to the model's file of clips beside it. No JSX: `ModelSetupClips` draws it
 */

/** The name a preview's clips are laid under on the stage: no file's */
const PREVIEW = '#preview'

/**
 * A file brought for its clips, read as it is (not stood where a game stands a model: its rest is what is read): a GLB, a
 * glTF with what it names, or an FBX by way of the dev server's `fbx2gltf`
 *
 * @internal
 */
export async function readClipSource(
	files: readonly File[],
	project: Pick<Project, 'has' | 'convertFbx'>
): Promise<{ document: Document; name: string }> {
	const fbx = files.find((file) => /\.fbx$/i.test(file.name))
	if (fbx) {
		if (!project.has())
			throw new Error(`${fbx.name} is an FBX: the dev server converts one, with fbx2gltf. Without it, convert it to a GLB and bring that`)
		return { document: await readModel(await project.convertFbx(fbx)), name: fbx.name }
	}
	const { models, problems } = await modelFiles(files, { stand: false })
	if (!models.length)
		throw new Error(
			problems[0] ?? `${files.map((file) => file.name).join(', ')}: a file of clips is a GLB, a glTF with the files it names, or an FBX`
		)
	return { document: await readModel(models[0].data), name: models[0].name }
}

/**
 * What Import clips reaches of the editor
 *
 * @internal
 */
export interface ClipImportHost {
	writeClips(src: string, data: Uint8Array): Promise<string>
	modelBytes(src: string): Promise<ArrayBuffer>
	project: Pick<Project, 'has' | 'convertFbx'>
}

/**
 * What Import clips reaches of the dialog it is in
 *
 * @internal
 */
export interface ClipImportDialog {
	src: string
	stage: () => ModelStage | undefined
	clipsFile: () => string | undefined
	setClipsFile: (file: string) => void
	/** The model shown again, with the clips now laid on it */
	show: () => Promise<void>
	playClip: (name: string) => void
	say: (words: string) => void
}

/**
 * A clip of the file, as the table has it
 *
 * @internal
 */
export interface ClipRow {
	from: string
	name: string
	seconds: number
	on: boolean
}

/**
 * The model of Import clips
 *
 * @internal
 */
export function createClipImport(editor: ClipImportHost, dialog: ClipImportDialog) {
	const [source, setSource] = createSignal<{ document: Document; name: string; model: Document }>()
	const [sourceBones, setSourceBones] = createSignal<SkeletonBone[]>([])
	const [targetBones, setTargetBones] = createSignal<SkeletonBone[]>([])
	const [bones, setBones] = createSignal<BoneMap>({})
	const [preset, setPreset] = createSignal(RETARGET_PRESETS[0].id)
	const [clips, setClips] = createSignal<ClipRow[]>([])
	const [working, setWorking] = createSignal(false)
	const [problem, setProblem] = createSignal('')
	/** Whether what is shown on the model is the table as it is now */
	const [previewed, setPreviewed] = createSignal<string[]>([])

	const tableOf = (id: string) => RETARGET_PRESETS.find((each) => each.id === id)?.bones ?? {}
	const guess = (id: string) =>
		guessBones(
			sourceBones().map((bone) => bone.name),
			targetBones().map((bone) => bone.name),
			tableOf(id)
		)
	const mine = async <T>(work: () => Promise<T>): Promise<T | undefined> => {
		setWorking(true)
		setProblem('')
		try {
			return await work()
		} catch (error) {
			setProblem(error instanceof Error ? error.message : String(error))
			return undefined
		} finally {
			setWorking(false)
		}
	}
	/** Takes back from the stage what was shown of the table */
	const unpreview = async () => {
		if (!previewed().length) return
		setPreviewed([])
		await dialog.stage()?.setClips(dialog.src, PREVIEW, null)
		await dialog.show()
	}
	/** The clips of the file on the model, as bytes, after those of the file it has now */
	const made = async () => {
		const brought = source()
		if (!brought) throw new Error('Bring a file of clips first')
		const wanted = clips().filter((clip) => clip.on)
		if (!wanted.length) throw new Error('Pick the clips to bring')
		if (!Object.keys(bones()).length) throw new Error('No bone of the file is a bone of the model: pick which is which')
		const file = dialog.clipsFile()
		const existing = file ? new Uint8Array(await editor.modelBytes(file)) : undefined
		return makeClipsFile(brought.document, brought.model, { bones: bones(), clips: wanted, fileName: brought.name, existing })
	}

	return {
		source,
		sourceBones,
		targetBones,
		bones,
		preset,
		clips,
		working,
		problem,
		previewed,
		presets: RETARGET_PRESETS,
		/** A file brought: its bones matched to the model's, its clips listed. Refused for one with no clips */
		bring: (files: readonly File[]) =>
			mine(async () => {
				const { document, name } = await readClipSource(files, editor.project)
				if (!document.getRoot().listAnimations().length) throw new Error(`${name} has no clips`)
				const model = await readModel(new Uint8Array(await editor.modelBytes(dialog.src)))
				await unpreview()
				setSource({ document, name, model })
				setSourceBones(clipBones(document))
				setTargetBones(modelBones(model))
				setBones(guess(preset()))
				setClips(clipNames(document, name).map((clip) => ({ ...clip, on: true })))
			}),
		/** A table chosen: every bone matched again by it */
		pickPreset: (id: string) => {
			setPreset(id)
			setBones(guess(id))
		},
		/** Which bone of the model a bone of the file is: taken from whichever had it. Nothing for not used */
		setBone: (name: string, bone: string) => {
			const next = Object.fromEntries(Object.entries(bones()).filter(([key, value]) => key !== name && value !== bone))
			if (bone) next[name] = bone
			setBones(next)
		},
		setClip: (from: string, change: Partial<Pick<ClipRow, 'name' | 'on'>>) =>
			setClips(clips().map((clip) => (clip.from === from ? { ...clip, ...change } : clip))),
		/** The clips as the table says, on the model, written nowhere: the first played. Another click shows it as it is then */
		preview: () =>
			mine(async () => {
				const { data, clips: out } = await made()
				await dialog.stage()?.setClips(dialog.src, PREVIEW, data)
				await dialog.show()
				setPreviewed(out.map((clip) => clip.name))
				if (out[0]) dialog.playClip(out[0].name)
			}),
		play: (name: string) => dialog.playClip(name),
		/** Written beside the model: its look names the file as the dialog's Write it does */
		write: () =>
			mine(async () => {
				const { data, clips: out, kept } = await made()
				const file = await editor.writeClips(dialog.src, data)
				const stage = dialog.stage()
				await stage?.setClips(dialog.src, PREVIEW, null)
				await stage?.setClips(dialog.src, file)
				setPreviewed([])
				dialog.setClipsFile(file)
				await dialog.show()
				if (out[0]) dialog.playClip(out[0].name)
				setSource(undefined)
				dialog.say(
					`${out.length} clips in ${file}${kept.length ? `, with the ${kept.length} it had` : ''}. Write it for the type below keeps the look naming it`
				)
			}),
		/** Put away: nothing written, nothing left on the model */
		cancel: () =>
			mine(async () => {
				await unpreview()
				setSource(undefined)
			})
	}
}

/**
 * The model of Import clips (`createClipImport`)
 *
 * @internal
 */
export type ClipImportModel = ReturnType<typeof createClipImport>
