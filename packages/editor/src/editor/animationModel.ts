import { createEffect, createSignal, untrack } from 'solid-js'
import type { ModelDef } from '@v12-engine/client'
import { timelineActionEdit } from '@v12-engine/client/kit'
import type { KeyedClip } from '#editor/clipEdit'
import type { EditorClient } from '#editor/editor/EditorClient'
import { createAnimationFiles } from '#editor/editor/animationFiles'
import { createKeyframes } from '#editor/editor/keyframes'
import type { BoneInfo, ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanel, EditorPanelApis } from '#editor/editor/panels'

/*
 * The model of the Animation panel (E2E plan AN4): a model of the game's on a stage of the panel's own (a unit type's
 * look, or any model file), its clips listed, one of them as its keys on the kit's Timeline with everything the keys'
 * editing does (`createKeyframes`: keys moved, eased, a bone posed with the gizmo, the clip trimmed, retimed, its loop
 * and its marks, the blends), the clips edited written to the model's file of clips, and what the look says of them
 * (marks, loop, blends) written to `looks.json` for the type whose look the model is. Opened at a model and a clip from
 * elsewhere (`EditorPanelApis.animation.open`: Set up as a unit's link). Its keys count while the keyboard is in the
 * panel (`run`). Its first flow (E2E plan AN7) is **New** (a clip of one key, named in a row under the bar), a bone
 * clicked on the model itself (the stage picks bones by hand, the skeleton drawn over the model), the gizmo dragged (a
 * key at the playhead, by the keys' model), and **Save** (the clip as an animation file of its own, named the first
 * time). No JSX: `AnimationPanel` draws it
 */

/**
 * What the Animation panel shows: a unit type (its look's model) or a model file. A file that is a type's look is that
 * type's, so what the look says of its clips is edited and written for it
 *
 * @internal
 */
export interface AnimationTarget {
	/** The unit type whose look it is, where it is one's */
	type?: string
	/** The model file */
	src: string
}

/**
 * What the Animation panel reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type AnimationHost = Pick<
	EditorClient,
	'registry' | 'view' | 'writeClips' | 'modelBytes' | 'saveLook' | 'say' | 'saveAnimation' | 'animationFiles'
> &
	Partial<Pick<EditorClient, 'assets' | 'inspectModel' | 'dock'>> & {
		/** The editor's history, for the keys' edits as steps of it (Ctrl+Z); without one they are not undone */
		history?: Pick<EditorClient['history'], 'step'>
	}

/** A clip laid from an animation file is named by the file's path: the name Save writes it under again */
const ANIMATION_FILE = /^animations\/(.+)\.anim\.glb$/

/** The actions of the panel the kit's timeline has keys for (`timelineActions`), as `run` takes them */
const TIMELINE_ACTIONS = ['delete', 'select-all', 'deselect', 'zoom-in', 'zoom-out', 'fit'] as const

/**
 * The model of the Animation panel, for the panel open
 *
 * @internal
 */
export function createAnimationModel(editor: AnimationHost, panel: EditorPanel) {
	const { registry } = editor
	const looks = () => editor.view.units.looks
	/** The unit types that have a model: what the panel previews a look's clips on */
	const units = () => registry.units.all().filter((unit) => (unit.kind === 'unit' || unit.kind === 'building') && looks()[unit.id]?.model)
	let stage: ModelStage | undefined
	const [staged, setStaged] = createSignal<ModelStage>()
	const [target, setTarget] = createSignal<AnimationTarget>()
	/** The def of the model shown, as the look has it, with what the keys say of its clips since */
	const [model, setModel] = createSignal<ModelDef>()
	const [clips, setClips] = createSignal<string[]>([])
	const [bones, setBones] = createSignal<BoneInfo[]>([])
	const [bone, setBone] = createSignal<string>()
	const [message, setMessage] = createSignal('')
	const [loading, setLoading] = createSignal(false)
	/** A name asked for, in a row under the bar: of a new animation, or of the file Save writes the first time */
	const [asking, setAsking] = createSignal<{ what: 'new' | 'save'; name: string }>()
	/** What the look says of the clips (marks, loops, blends) changed here and not yet written to looks.json */
	const [lookChanged, setLookChanged] = createSignal(false)
	/** The game's sounds, by name, once the assets know them: what a sound mark is offered */
	const [sounds, setSounds] = createSignal<string[]>([])
	void editor.assets?.ready.then(() => setSounds(editor.assets!.soundNames().sort()))
	/** The file each clip was saved to here (by the clip's name), so Save writes there again without asking */
	const savedAs = panel.state<Record<string, string>>('savedAs', {})
	let stopPicking: (() => void) | undefined
	/** The clip asked for with the model, picked once the stage has the model's clips */
	let wanted: string | undefined
	/** The model file the camera was last fitted to */
	let framed: string | undefined
	/** Whether the keyboard is in the panel: its keys count then */
	let keyboard = () => false
	/** What it showed last, kept with the panel: shown again as the panel is made anew (opened again, floated, docked) */
	const kept = panel.state<{ type?: string; src?: string; clip?: string } | undefined>('shown', undefined)
	/** The edits not yet written, kept with the panel the same way, for the model they are of */
	const keptEdits = panel.state<{ src: string; edits: Record<string, KeyedClip>; added: string[] } | undefined>('edits', undefined)

	/** The type whose look a model file is, where there is one */
	const typeOf = (src: string): string | undefined => units().find((unit) => looks()[unit.id]?.model?.src === src)?.id

	/** The model shown on the stage as its def says now: its clips and bones known after */
	const show = async () => {
		const def = model()
		if (!stage || !def) return
		setLoading(true)
		try {
			const found = await stage.setModel(def)
			if (stage.gone) return
			// the camera where it sees all of it, as another model comes
			if (framed !== def.src) stage.frame()
			framed = def.src
			// (a clip of the file of clips plays ahead of the file's own of the same name: one name in the list)
			setClips([...new Set(found.animations)])
			setBones(stage.bones())
			stage.pickBone(bone())
			// the clips edited here, back on the model made anew
			keyframes.shown()
			if (wanted && found.animations.includes(wanted)) keyframes.pick(wanted)
			else if (!keyframes.clip() || !found.animations.includes(keyframes.clip()!)) {
				if (found.animations[0]) keyframes.pick(found.animations[0])
			}
			wanted = undefined
		} catch (error) {
			setMessage(`The model did not load: ${error instanceof Error ? error.message : error}`)
		} finally {
			setLoading(false)
		}
	}

	/**
	 * The panel opened at a unit type (its look's model) or a model file (the type's whose look it is, where it is one's),
	 * and at a clip of it once the stage has it
	 */
	/**
	 * What to show, taken in before the stage shows it: the target and its def, the clip wanted, the edits kept for it.
	 * Says whether there is something to show
	 */
	const aim = (what: { type?: string; src?: string; clip?: string }): boolean => {
		const type = what.type ?? (what.src ? typeOf(what.src) : undefined)
		const look = type ? looks()[type]?.model : undefined
		const src = look?.src ?? what.src
		if (!src) {
			setMessage(type ? `${registry.units.has(type) ? registry.unit(type).name : type} has no model to animate` : 'Nothing to show')
			return false
		}
		// the clips edited for the model before are let go of with it
		if (target()?.src !== src) keyframes.forget()
		setTarget({ src, ...(type && look?.src === src && { type }) })
		setModel(look && look.src === src ? { ...look } : { src, scale: 1 })
		wanted = what.clip ?? (keptEdits()?.src === src ? kept()?.clip : undefined)
		kept.set({ ...(type && look?.src === src && { type }), src, clip: wanted })
		const saved = keptEdits()
		if (saved && saved.src === src && !Object.keys(keyframes.edits()).length) keyframes.restore(saved)
		setBone(undefined)
		setMessage('')
		setLookChanged(false)
		return true
	}
	const open = async (what: { type?: string; src?: string; clip?: string; apply?: string }): Promise<void> => {
		const shown = what.type || what.src ? aim(what) : !!target()
		if (what.type || what.src) {
			if (shown) await show()
		}
		if (what.apply !== undefined) {
			if (!shown) setMessage(`Pick what to preview on, to apply ${what.apply || 'an animation'} to it`)
			wantedFile = what.apply || undefined
			await files.toggle(true, shown ? wantedFile : undefined)
		}
	}

	/** The stage it draws on, once made: the skeleton drawn over the model, its bones picked by a click; what was asked for shown */
	const attach = async (made: ModelStage) => {
		stage = made
		made.setShowBones(true, { seeThrough: false })
		made.setBonePicking(true)
		stopPicking?.()
		stopPicking = made.onBonePicked((name) => markBone(name))
		setStaged(made)
		await show()
	}
	/** A clip picked in the list: shown as its keys, and kept as what the panel shows */
	const pickClip = (name: string) => {
		keyframes.pick(name)
		kept.set({ ...kept(), src: target()?.src, clip: name })
	}

	const markBone = (name: string | undefined) => {
		setBone(name)
		stage?.pickBone(name)
	}

	// ---- the keys of the clip picked

	const keyframes = createKeyframes(
		{
			writeClips: (src, data) => editor.writeClips(src, data),
			modelBytes: (src) => editor.modelBytes(src),
			...(editor.history && { step: (step) => editor.history!.step(step) })
		},
		{
			get src() {
				return target()?.src ?? ''
			},
			stage: staged,
			clips,
			bones,
			model: () => model() ?? { src: '', scale: 1 },
			patch: (next) => {
				setModel(next)
				setLookChanged(true)
			},
			clipsFile: () => model()?.clipsFile,
			setClipsFile: (file) => {
				const def = model()
				if (def) setModel({ ...def, clipsFile: file })
			},
			show,
			bone,
			pickBone: markBone,
			say: setMessage
		}
	)

	// ---- the first flow: New, and Save (E2E plan AN7)

	/** **New** asked: a name, in the row under the bar; the animation is made as it is given (`named`) */
	const newAnimation = (): void => {
		if (!target()) return void setMessage('Pick a model first: a unit type, or a model file')
		if (!bones().length) return void setMessage('This model has no bones to animate')
		setAsking({ what: 'new', name: '' })
	}
	/**
	 * **Save**: the clip picked, with every edit, as an animation file of its own (`animations/<name>.anim.glb`, AN5's),
	 * played on any model after. The first time it asks the file's name; after, it writes the same file again (a clip
	 * laid from a file goes back to its file)
	 */
	const save = async (name?: string): Promise<void> => {
		const src = target()?.src
		const clip = keyframes.clip()
		const keyed = keyframes.keyed()
		if (!src || !clip || !keyed) return void setMessage('Nothing to save yet: press New to make an animation')
		const file = name?.trim() || savedAs()[clip] || ANIMATION_FILE.exec(clip)?.[1]
		if (!file) return void setAsking({ what: 'save', name: clip })
		setMessage('Saving…')
		const def = model()?.clips?.[clip]
		const made = await editor.saveAnimation(src, keyed, { name: file, ...(def && { def }) })
		if (!made.ok) return void setMessage(made.why)
		savedAs.set({ ...savedAs(), [clip]: file })
		setMessage(`Saved as ${made.value.file}: an animation of its own, for any model. Save again writes it there again`)
	}
	/** The name asked for given: the new animation made under it, or the file saved under it */
	const named = (name: string): void => {
		const asked = asking()
		const trimmed = name.trim()
		if (!asked) return
		if (!trimmed) return void setMessage('A name, please')
		setAsking(undefined)
		if (asked.what === 'new') keyframes.newClip(trimmed)
		else void save(trimmed)
	}

	/** A file asked to be applied as nothing was shown yet: picked once something is */
	let wantedFile: string | undefined
	const files = createAnimationFiles(editor, {
		src: () => target()?.src,
		type: () => target()?.type,
		stage: staged,
		model,
		patch: (next) => setModel(next),
		show,
		clip: () => keyframes.clip(),
		clips: () => keyframes.clipNames(),
		keyed: (name) => staged()?.clipOf(name),
		play: (name) => {
			setClips((was) => (was.includes(name) ? was : [...was, name]))
			keyframes.pick(name)
			keyframes.play()
		},
		say: setMessage
	})

	/**
	 * What the look says of the model's clips (marks, loops, blends, its file of clips) written into `looks.json` for the
	 * type whose look it is: as Set up as a unit writes the look, the model's def alone
	 */
	const writeLook = async () => {
		const type = target()?.type
		const def = model()
		if (!type || !def) return setMessage('Marks, loops and blends are a unit type’s look: pick a unit type to write them')
		try {
			await editor.saveLook(type, { model: def })
			setLookChanged(false)
			setMessage(`${registry.units.has(type) ? registry.unit(type).name : type}’s look names the clips, with their marks, loops and blends`)
		} catch (error) {
			setMessage(error instanceof Error ? error.message : String(error))
		}
	}

	/**
	 * Clips of another file (a GLB, or Mixamo's FBX) are brought in by Model Setup's Import clips, with its table of bones:
	 * the model shown opened there
	 */
	const importClips = () => {
		const on = target()
		const def = model()
		if (!on || !def || !editor.inspectModel) return
		const title = on.type && registry.units.has(on.type) ? registry.unit(on.type).name : on.src.slice(on.src.lastIndexOf('/') + 1)
		editor.inspectModel({ model: def, title, as: on.type ? 'unit' : 'file' })
		editor.dock?.open('inspector')
		setMessage('Model Setup is open: its Clips tab › Import clips… brings a GLB or an FBX in, bones matched')
	}

	// ---- what the keys do

	/**
	 * Does one of the panel's actions by its id, while the keyboard is in the panel (`clicked`: wherever it is): false
	 * when it is not its to do, so the key is the editor's
	 */
	const run = (action: string, clicked = false): boolean => {
		if ((!clicked && !keyboard()) || panel.closed) return false
		const k = keyframes
		const frame = 1 / 60
		switch (action) {
			case 'play':
				return k.clip() ? (k.playing() ? k.pause() : k.play(), true) : false
			case 'frame-back':
				return (k.seek(k.playhead() - frame), true)
			case 'frame-on':
				return (k.seek(k.playhead() + frame), true)
			case 'start':
				return (k.seek(0), true)
			case 'end':
				return (k.seek(k.length()), true)
			case 'in':
				return k.clip() ? (k.setLoop('from'), true) : false
			case 'out':
				return k.clip() ? (k.setLoop('to'), true) : false
			case 'clear-loop':
				return k.clip() ? (k.clearLoop(), true) : false
			case 'pose':
				return bone() && k.clip() ? (k.setPosing(!k.posing()), true) : false
			case 'turn':
			case 'move':
				return bone() && k.clip() ? (k.setHow(action), k.setPosing(true), true) : false
			case 'prev-key':
				return k.clip() ? (k.seekKey(-1), true) : false
			case 'next-key':
				return k.clip() ? (k.seekKey(1), true) : false
			case 'key-pose':
				return k.clip() ? (k.keyPose(), true) : false
			case 'reset-bone':
				return bone() && k.clip() ? (k.resetBone(bone()!), true) : false
			case 'copy-pose':
				return k.clip() ? (k.copyPose(bone()), true) : false
			case 'paste-pose':
				return k.clip() && k.copied() ? (k.pastePose(), true) : false
			case 'mark':
				return k.clip() ? (k.markHere(), true) : false
			case 'write':
				return Object.keys(k.edits()).length ? (void k.write(), true) : false
			case 'new':
				return target() ? (newAnimation(), true) : false
			case 'save':
				return k.clip() ? (void save(), true) : false
		}
		if ((TIMELINE_ACTIONS as readonly string[]).includes(action)) {
			k.edit(timelineActionEdit(action as (typeof TIMELINE_ACTIONS)[number], { playhead: k.playhead(), selection: k.selection() }))
			return true
		}
		return false
	}

	// what it showed last, shown again: the panel made anew (the dock does so as it floats or docks)
	if (kept()?.src) aim(kept()!)
	// the edits not yet written, kept with the panel as they are made
	createEffect(() => {
		const edits = keyframes.edits()
		const added = keyframes.added()
		const src = untrack(() => target()?.src)
		if (!src) return
		keptEdits.set(Object.keys(edits).length ? { src, edits, added } : undefined)
	})
	// the panel's keys and what it offers the other panels: opened at a model and a clip
	panel.provide({ open, run } satisfies EditorPanelApis['animation'])
	// behind another tab or put away: the gizmo and what it hears go, and the stage is not drawn
	panel.onShown((shown) => {
		keyframes.setOpen(shown)
		stage?.suspend(!shown)
	})
	keyframes.setOpen(panel.shown())

	return {
		/** The unit types with a model, to preview a look's clips on */
		units,
		target,
		model,
		staged,
		attach,
		clips,
		bones,
		bone,
		markBone,
		message,
		loading,
		open,
		typeOf,
		keyframes,
		files,
		/** Something else previewed on: an animation file wanted, or picked, is against that one now */
		async previewOn(what: { type?: string; src?: string }) {
			await open(what)
			if (files.open()) await files.pick(wantedFile ?? files.file())
			wantedFile = undefined
		},
		pickClip,
		writeLook,
		lookChanged,
		sounds,
		/** The game's effects, by name: what an effect mark is offered */
		effects: () => Object.keys(editor.view.fx?.defs ?? {}).sort(),
		importClips,
		canImport: () => !!editor.inspectModel,
		/** New and Save, the panel's first flow; `asking` is the name wanted, `named` gives it */
		newAnimation,
		save,
		asking,
		setAsking,
		cancelAsking: (): void => void setAsking(undefined),
		named,
		run,
		/** Says whether the keyboard is in the panel: its keys count then */
		keys(inPanel: () => boolean) {
			keyboard = inPanel
		}
	}
}

/**
 * The Animation panel's model (`createAnimationModel`)
 *
 * @internal
 */
export type AnimationModel = ReturnType<typeof createAnimationModel>
