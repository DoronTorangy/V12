import { createEffect, createMemo, createResource, createSignal, on } from 'solid-js'
import type { ModelAnatomy } from '@v12-engine/client/common'
import type { EditorClient, InspectedModel } from '#editor/editor/EditorClient'
import type { DrawnCost, ModelStage, StageLook } from '#editor/editor/ModelStage'
import { PLAIN_LOOK } from '#editor/editor/stageValues'
import { drawnAs, findParts, openAtFirst, type PartNode, partsById, partsOf, pathTo as pathToPart } from '#editor/editor/modelParts'

/*
 * The model of the Inspector's Model view (design review D18): a model picked in Content or the Assets panel, looked
 * into on a stage handed to it (`setStage`): what its file is made of (`modelAnatomy`) and what it costs as the game
 * draws it; how it is drawn (faces, edges or vertices, coloured as made, by UVs, by material or part, its normals,
 * boxes, bones, night, a lamp); its parts as a tree, found by words, one picked (in the tree, the legend or the view)
 * and outlined or alone; its clips played; its file imported, its levels made, split, deleted. No JSX: the view
 * (`ModelView`) draws it
 */

/**
 * Over these, a model is said to be heavy for a game seen from above with many on the screen (as the Assets panel says)
 *
 * @internal
 */
export const MODEL_BUDGET = { triangles: 15000, bones: 80, bytes: 3 * 1024 * 1024, draws: 4 }

/**
 * A count as it is read: with its thousands marked
 *
 * @beta
 */
export const countOf = (n: number) => n.toLocaleString('en-US')

/**
 * A size in bytes as it is read: B, kB or MB
 *
 * @beta
 */
export const bytesOf = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} kB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/**
 * What the Model view's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type ModelViewHost = Pick<
	EditorClient,
	| 'assets'
	| 'changes'
	| 'deleteModel'
	| 'importModel'
	| 'inspectModel'
	| 'modelAnatomy'
	| 'modelFileOf'
	| 'prefs'
	| 'project'
	| 'said'
	| 'say'
	| 'setPrefs'
>

/**
 * The Model view's model, of the model inspected (read again as another is)
 *
 * @internal
 */
export function createModelViewModel(editor: ModelViewHost, inspected: () => InspectedModel) {
	const [stage, setStage] = createSignal<ModelStage>()
	const src = () => inspected().model.src
	const [anatomy] = createResource(src, (path) => editor.modelAnatomy(path))
	const [drawn, setDrawn] = createSignal<DrawnCost>()
	const [failed, setFailed] = createSignal('')
	const [look, setLook] = createSignal<StageLook>(PLAIN_LOOK)
	const [legend, setLegend] = createSignal<{ label: string; color: string; meshes: string[] }[]>([])
	const [picked, setPicked] = createSignal<string>()
	const [isolate, setIsolate] = createSignal(false)
	const [bones, setBones] = createSignal(false)
	/** The stage dimmed, to see the lights the model gives (`ModelDef.lights`) */
	const [night, setNight] = createSignal(false)
	/** How bright the lamp on the camera is: none at 0 */
	const [lamp, setLamp] = createSignal(0)
	const [clip, setClip] = createSignal<string>()
	const [clips, setClips] = createSignal<string[]>([])
	const [expanded, setExpanded] = createSignal<string[]>([])

	const parts = createMemo(() => (anatomy() ? partsOf(anatomy()!) : []))
	// the nodes that hold meshes open, the bones folded: what draws is in sight at once
	createEffect(on(parts, (all) => setExpanded(openAtFirst(all))))
	/** What is typed to find a part, or a clip */
	const [words, setWords] = createSignal('')
	const [clipWords, setClipWords] = createSignal('')
	const found = createMemo(() => findParts(parts(), words()))
	const byId = createMemo(() => partsById(parts()))
	/** The part picked, and what of the stage is outlined for it */
	const pickedPart = () => (picked() ? byId().get(picked()!) : undefined)
	const outlined = (part: PartNode | undefined): string[] => drawnAs(part)
	/** A mesh of the stage picked (in the view, or the legend): the tree opened down to its part, which is picked; nothing for none */
	const pickMesh = (mesh: string | undefined) => {
		if (!mesh) return setPicked(undefined)
		const path = pathToPart(parts(), mesh)
		if (!path.length) return
		setExpanded([...new Set([...expanded(), ...path.slice(0, -1)])])
		setPicked(path[path.length - 1])
	}

	/** The view's size as its corner was dragged, kept with the editor's settings */
	const kept = () => {
		editor.changes.of('prefs')
		return editor.prefs.modelView ?? {}
	}
	/** The view's size kept, as its corner was dragged: what is kept already is not again */
	const keepSize = (width: number | undefined, height: number | undefined) => {
		if (height === kept().height && width === kept().width) return
		if (!height && !width) return
		editor.setPrefs({ modelView: { width, height: height ?? kept().height } })
	}

	// ---- its file: where it is, and what can be done with it here (imported, its levels made, deleted)

	const where = () => {
		editor.changes.of('assets')
		return editor.modelFileOf(src())
	}
	const levelsMade = () => {
		editor.changes.of('assets')
		return !!editor.assets.levelsOf(src())?.length
	}
	/** Whether its levels can be made here: through the dev server, of a GLB of the game's folder or a shared one */
	const canLevel = () => editor.project.has() && where() !== 'map' && /\.glb$/i.test(src())
	/** Split into models of its parts: the dialog open on it */
	const [splitting, setSplitting] = createSignal(false)
	const levelsTip = () =>
		where() === 'shared'
			? levelsMade()
				? 'Make its lighter levels again, into the project’s public/models (npm run lod)'
				: 'Make its lighter levels, 40% and 15% of its triangles, into the project’s public/models: drawn with them from far (npm run lod)'
			: levelsMade()
				? 'Make its lighter levels again (npm run lod)'
				: 'Make its lighter levels: 40% and 15% of its triangles (npm run lod)'
	const importTip = () =>
		editor.project.has() && editor.assets.folder
			? `Import a GLB, or a glTF with the files it names, into ${editor.assets.folder}, and look into it`
			: 'Import a GLB, or a glTF with the files it names, into the files the map brings, and look into it'
	const [working, setWorking] = createSignal(false)
	/** Work on its file, one at a time: what goes wrong said in the status line */
	const run = async (work: () => Promise<void>) => {
		setWorking(true)
		try {
			await work()
		} catch (error) {
			editor.say(error instanceof Error ? error.message : String(error))
		} finally {
			setWorking(false)
		}
	}
	/** Files imported, and the model of them looked into */
	const importModel = (files: File[]) =>
		run(async () => {
			const made = editor.said(await editor.importModel(files))
			if (!made.ok) return
			const imported = made.value
			editor.inspectModel({ model: { src: imported, scale: 1 }, title: imported.split('/').pop() ?? imported, as: 'file' })
			editor.say(`Imported ${imported}`)
		})
	/** Its file deleted, once `confirm` says yes to what it is asked (what names it, said) */
	const remove = async (confirm: (ask: { title: string; message: string }) => Promise<boolean>) => {
		const file = src()
		const uses = where() === 'game' ? await editor.project.assetUses(editor.assets.folder!, `models/${file}`).catch(() => []) : []
		const sure = await confirm({
			title: `Delete ${file.split('/').pop()}?`,
			message:
				(where() === 'map' ? 'The map will no longer bring it.' : `Its file and its levels are deleted from ${editor.assets.folder}.`) +
				(uses.length ? ` Named in: ${uses.join(', ')}; those draw a box instead.` : '')
		})
		if (!sure) return
		await run(async () => {
			if (editor.said(await editor.deleteModel(file)).ok) editor.say(`Deleted ${file}`)
		})
	}

	// ---- the stage

	/** The model shown on the stage as it is looked into now; then what it costs as the game draws it */
	const show = async () => {
		const shown = stage()
		if (!shown) return
		setFailed('')
		try {
			// every part, the hidden ones too: what is looked into is the file
			const made = await shown.setModel({ ...inspected().model, hide: [] })
			setClips(made.animations)
			shown.frame()
			setLegend(shown.setLook(look()))
			shown.outline(outlined(pickedPart()), isolate())
			shown.setShowBones(bones())
			if (clip()) shown.play(clip())
		} catch (error) {
			setFailed(error instanceof Error ? error.message : String(error))
			return
		}
		// what it costs as the game draws it: as a unit, as scenery (where it can be)
		setDrawn(await shown.drawn(inspected().model).catch(() => undefined))
	}
	// another model picked: the stage shows it, from the start
	createEffect(
		on([stage, src], () => {
			setPicked(undefined)
			setClip(undefined)
			setDrawn(undefined)
			void show()
		})
	)
	createEffect(on(picked, () => stage()?.outline(outlined(pickedPart()), isolate()), { defer: true }))
	createEffect(on(isolate, (alone) => stage()?.outline(outlined(pickedPart()), alone), { defer: true }))
	createEffect(on(look, (next) => setLegend(stage()?.setLook(next) ?? []), { defer: true }))
	createEffect(
		on(
			bones,
			(shown) => {
				stage()?.setShowBones(shown)
				stage()?.invalidate()
			},
			{ defer: true }
		)
	)
	createEffect(on(clip, (name) => stage()?.play(name), { defer: true }))
	createEffect(on([stage, lamp], ([shown, bright]) => shown?.setLamp(bright)))

	const changeLook = (next: Partial<StageLook>) => setLook({ ...look(), ...next })
	/** The stage at night, or by day */
	const nightOn = (on: boolean) => {
		setNight(on)
		stage()?.setNight(on)
	}
	/** What of its file is over the budget, said */
	const heavy = (facts: ModelAnatomy) => ({
		triangles: facts.totals.triangles > MODEL_BUDGET.triangles && `${countOf(facts.totals.triangles)} triangles is many for a unit seen from above`,
		bones: facts.totals.bones > MODEL_BUDGET.bones && `${facts.totals.bones} bones is many`,
		bytes: facts.file.bytes > MODEL_BUDGET.bytes && `${bytesOf(facts.file.bytes)} is big to load`
	})

	return {
		src,
		stage,
		setStage,
		show,
		anatomy,
		drawn,
		failed,
		look,
		changeLook,
		legend,
		picked,
		setPicked,
		pickedPart,
		outlined,
		pickMesh,
		isolate,
		setIsolate,
		bones,
		setBones,
		night,
		nightOn,
		lamp,
		setLamp,
		clip,
		setClip,
		clips,
		expanded,
		setExpanded,
		words,
		setWords,
		clipWords,
		setClipWords,
		found,
		kept,
		keepSize,
		where,
		canLevel,
		levelsTip,
		importTip,
		splitting,
		setSplitting,
		working,
		run,
		importModel,
		remove,
		heavy
	}
}

/**
 * The Model view's model (`createModelViewModel`)
 *
 * @internal
 */
export type ModelViewModel = ReturnType<typeof createModelViewModel>
