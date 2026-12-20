import { createSignal } from 'solid-js'
import type { AnimationKind, ClipDef, ModelDef } from '@v12-engine/client'
import type { Document } from '@gltf-transform/core'
import type { KeyedClip } from '#editor/clipEdit'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { ModelStage } from '#editor/editor/ModelStage'
import { readModel } from '#editor/gltfFiles'
import {
	type AnimationFileFacts,
	animationFileFacts,
	appliedLook,
	type BoneMap,
	clipBones,
	guessBones,
	makeClipsFile,
	modelBones,
	RETARGET_PRESETS,
	type SkeletonBone
} from '#editor/retarget'

/*
 * The Animation panel's animation files (E2E plan AN5): a clip saved as it is to a file of the game's that no model owns,
 * and such a file applied to the model shown: its bones against the model's in a table (by name and the preset, the rest
 * picked), previewed on the model before anything is written, written to the look of the type whose model it is
 * (`ModelDef.animationFiles`, and `animations` for what plays it), or baked into the model's file of clips for a model of
 * no type's. No JSX: `AnimationFilesPane` draws it
 */

/**
 * What the animation files reach of the Animation panel they are in
 *
 * @internal
 */
export interface AnimationFilesSubject {
	src: () => string | undefined
	type: () => string | undefined
	stage: () => ModelStage | undefined
	model: () => ModelDef | undefined
	patch: (model: ModelDef) => void
	/** The model shown again, with the clips now laid on it */
	show: () => Promise<void>
	clip: () => string | undefined
	/** The clips of the model, in the order listed */
	clips: () => readonly string[]
	/** A clip as its keys, with what was edited */
	keyed: (name: string) => KeyedClip | undefined
	play: (name: string) => void
	say: (words: string) => void
}

/**
 * The model of the Animation panel's animation files
 *
 * @internal
 */
export function createAnimationFiles(
	editor: Pick<EditorClient, 'saveAnimation' | 'animationFiles' | 'modelBytes' | 'writeClips' | 'saveLook'>,
	subject: AnimationFilesSubject
) {
	const [open, setOpen] = createSignal(false)
	const [files, setFiles] = createSignal<string[]>([])
	const [file, setFile] = createSignal<string>()
	const [name, setName] = createSignal('')
	const [as, setAs] = createSignal<AnimationKind | ''>('')
	const [sourceBones, setSourceBones] = createSignal<SkeletonBone[]>([])
	const [targetBones, setTargetBones] = createSignal<SkeletonBone[]>([])
	const [bones, setBones] = createSignal<BoneMap>({})
	const [preset, setPreset] = createSignal(RETARGET_PRESETS[0].id)
	const [working, setWorking] = createSignal(false)
	const [problem, setProblem] = createSignal('')
	const [previewed, setPreviewed] = createSignal<string>()
	let source: { document: Document; facts: AnimationFileFacts; model: Document } | undefined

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
	const guess = (id: string) =>
		guessBones(
			sourceBones().map((bone) => bone.name),
			targetBones().map((bone) => bone.name),
			RETARGET_PRESETS.find((each) => each.id === id)?.bones ?? {}
		)
	const refresh = async () => setFiles(await editor.animationFiles())
	/** Takes back from the stage what was shown of the table: the look's own, where it names the file */
	const unpreview = async () => {
		const shown = previewed()
		const src = subject.src()
		if (!shown || !src) return
		setPreviewed(undefined)
		await subject.stage()?.setAnimation(src, shown, subject.model()?.animationFiles?.[shown] ?? null)
		await subject.show()
	}
	const pick = (path: string | undefined) =>
		mine(async () => {
			await unpreview()
			setFile(path)
			source = undefined
			setSourceBones([])
			setTargetBones([])
			setBones({})
			const src = subject.src()
			if (!path || !src) return
			const document = await readModel(new Uint8Array(await editor.modelBytes(path)))
			if (!document.getRoot().listAnimations().length) throw new Error(`${path} has no clip`)
			const model = await readModel(new Uint8Array(await editor.modelBytes(src)))
			source = { document, facts: animationFileFacts(document), model }
			setSourceBones(clipBones(document))
			setTargetBones(modelBones(model))
			setBones(subject.model()?.animationFiles?.[path]?.bones ?? guess(preset()))
		})
	/** The file and the table, as what is to be done with them wants them */
	const chosen = () => {
		const path = file()
		if (!path || !source) throw new Error('Pick an animation file first')
		if (!Object.keys(bones()).length) throw new Error('No bone of the file is a bone of the model: pick which is which')
		return { path, facts: source.facts, document: source.document, model: source.model }
	}

	return {
		open,
		files,
		file,
		name,
		setName,
		as,
		setAs,
		sourceBones,
		targetBones,
		bones,
		preset,
		presets: RETARGET_PRESETS,
		working,
		problem,
		previewed,
		pick,
		/** Shown, or put away with nothing left on the model. `path`: an animation file to apply */
		async toggle(shown: boolean, path?: string) {
			if (!shown) {
				await mine(unpreview)
				setOpen(false)
				return
			}
			setOpen(true)
			setName(subject.clip() ?? '')
			await mine(refresh)
			if (path) await pick(path)
		},
		/** The clip picked saved as it is, or every clip of the model, each under its own name */
		save: (all = false) =>
			mine(async () => {
				const src = subject.src()
				if (!src) throw new Error('Pick what to preview on first')
				const names = all ? [...subject.clips()] : [subject.clip()].filter((each): each is string => !!each)
				if (!names.length) throw new Error('Pick a clip first')
				const saved: string[] = []
				for (const each of names) {
					const keyed = subject.keyed(each)
					if (!keyed) throw new Error(`${each} is not on the stage`)
					const def: ClipDef | undefined = subject.model()?.clips?.[each]
					const made = await editor.saveAnimation(src, keyed, { name: all ? each : name() || each, ...(def && { def }) })
					if (!made.ok) throw new Error(made.why)
					saved.push(made.value.file)
				}
				await refresh()
				if (saved.length === 1) await pick(saved[0])
				subject.say(
					saved.length === 1
						? `Saved as ${saved[0]}: no model owns it. Apply it to any model`
						: `${saved.length} clips saved under animations/: no model owns them`
				)
			}),
		pickPreset: (id: string) => {
			setPreset(id)
			setBones(guess(id))
		},
		/** Which bone of the model a bone of the file is: taken from whichever had it. Nothing for not used */
		setBone: (from: string, to: string) => {
			const next = Object.fromEntries(Object.entries(bones()).filter(([key, value]) => key !== from && value !== to))
			if (to) next[from] = to
			setBones(next)
		},
		/** On the model as the table says, written nowhere, and played. Another click shows it as it is then */
		preview: () =>
			mine(async () => {
				const { path } = chosen()
				const src = subject.src()!
				await subject.stage()?.setAnimation(src, path, { bones: bones() })
				setPreviewed(path)
				await subject.show()
				subject.play(path)
			}),
		/** Written to the look of the type the model is: the table, its marks and loop, and what plays it */
		writeLook: () =>
			mine(async () => {
				const { path, facts } = chosen()
				const type = subject.type()
				const look = subject.model()
				if (!type || !look) throw new Error('A file of no type’s has no look: bake it into its file of clips, or pick a unit type')
				const next = appliedLook(look, path, bones(), facts.def, as() || undefined)
				await editor.saveLook(type, { model: next })
				await subject.stage()?.setAnimation(look.src, path, { bones: bones() })
				setPreviewed(undefined)
				subject.patch(next)
				await subject.show()
				subject.play(path)
				subject.say(`${path} applied to ${type}’s look${as() ? `, as its ${as()}` : ''}, in looks.json`)
			}),
		/** Baked into the model's file of clips, for any model: a copy on its bones, under the file's name, that needs the file no more */
		bake: () =>
			mine(async () => {
				const { path, facts, document, model } = chosen()
				const src = subject.src()!
				const look = subject.model()
				const baked = path.replace(/^.*\//, '').replace(/\.anim\.glb$/i, '')
				const existing = look?.clipsFile ? new Uint8Array(await editor.modelBytes(look.clipsFile)) : undefined
				const clips = [{ from: document.getRoot().listAnimations()[0].getName(), name: baked }]
				const { data } = await makeClipsFile(document, model, { bones: bones(), clips, existing })
				await unpreview()
				const written = await editor.writeClips(src, data)
				await subject.stage()?.setClips(src, written)
				if (look) subject.patch({ ...look, clipsFile: written, ...(facts.def && { clips: { ...look.clips, [baked]: facts.def } }) })
				await subject.show()
				subject.play(baked)
				subject.say(`${baked} in ${written}, on this model’s bones${subject.type() ? ': Write the look keeps the look naming it' : ''}`)
			})
	}
}

/**
 * The model of the Animation panel's animation files
 *
 * @internal
 */
export type AnimationFilesModel = ReturnType<typeof createAnimationFiles>
