import { Match, onCleanup, onMount, Show, Switch } from 'solid-js'
import { makeModelStage, projectionOf } from '#editor/editor/modelStages'
import { showForTests } from '@v12-engine/client/common'
import type { HudFile } from '@v12-engine/client'
import { HUD_FILE } from '@v12-engine/client/common'
import { HudPreview } from '#editor/editor/hudPreview'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelProps, PanelClient, PanelSearchEntry } from '#editor/editor/panels'
import { createUnitHudModel, HUD_DEFAULT, HUD_ORIGIN_WORDS } from '#editor/editor/unitHudModel'
import { Button, ListPanel, SearchSelect } from '@v12-engine/client/kit'
import { chip, chips, note, rowName } from './shared'
import { UnitHudKnobs } from './UnitHudKnobs'
import { UnitHudPlates } from './UnitHudPlates'
import { usePanelFile } from './viewFile'

/*
 * The Unit HUD panel (indicators-plan U5): the plates over the game's units built by eye. A unit type picked (or the
 * default of every unit), its model on a stage at the camera's distance, and the client's own plate layer drawing
 * its HUD live over it for a stand-in whose state is knobs (hurt, mana, level, buffs, selected, under the pointer, whose
 * it is to who looks); the plates and their widgets as a tree, added, taken away and moved, every field a control of
 * the kit's (what is worked out in code shown as such); the def's rules (when each plate is the one, how far, at which
 * size, faded, for whom, drawn how). What is set is written into the game's `hud.json`, laid over its code
 * (`HUD_FILE`), saved with the map (Ctrl+S), undone with Ctrl+Z, and drawn at once in a game played here.
 *
 * What it shows and does is its model (`createUnitHudModel`, design review D18): this makes its stage and the HUD's
 * layer on canvases of their own, and puts the pieces together (`UnitHudKnobs`, `UnitHudPlates`)
 */

/** The search's entries: a unit type's HUD, the default's */
const entryOf = (type: string) => `unitHud:${type}`

/**
 * The panel's entries in the editor's search: the default HUD and each unit type's
 *
 * @beta
 */
export function unitHudSearch(editor: PanelClient): PanelSearchEntry[] {
	const looks = editor.view.units.looks
	return [
		{ id: entryOf(HUD_DEFAULT), label: 'Every unit’s HUD', detail: 'hud.json default', words: 'unit hud plate nameplate bar default' },
		...editor.registry.units
			.all()
			.filter((unit) => looks[unit.id])
			.map((unit) => ({ id: entryOf(unit.id), label: `${unit.name}’s HUD`, detail: unit.id, words: `unit hud plate nameplate bar ${unit.id}` }))
	]
}

export function UnitHudPanel(props: EditorPanelProps) {
	const { panel } = props
	// the file, as it is and as it changes on disk; written as a step of the history
	const hudFile = usePanelFile<HudFile>(props.editor, HUD_FILE, {})
	const fileError = hudFile.error
	const model = createUnitHudModel(props.editor, panel, hudFile)
	const { picked, onType, knobs, setKnob, distance, readsFile, codeOf, fileOf, originOf, types, listed, shownType, shownHud, shownDef } = model
	const { editable, dropped, nameOf, makeOwn, asCode, copyAsJson, stage, stats, setStats, modelFailed, buffs } = model
	let canvas!: HTMLCanvasElement
	let overlayCanvas!: HTMLCanvasElement

	onMount(() => {
		let gone = false
		let resized: ResizeObserver | undefined
		let made: ModelStage | undefined
		let shown: HudPreview | undefined
		void makeModelStage(props.editor, canvas, { onDemand: true, wheel: 'zooms' }, () => gone).then((stageMade) => {
			if (!stageMade) return
			const stage = stageMade.stage
			made = stage
			stage.setGuides(false)
			const layer = new HudPreview(props.editor.registry, {
				canvas: overlayCanvas,
				icons: props.editor.view.hud?.icons,
				look: props.editor.view.units.hud?.look,
				camera: () => stage.camera.globalPosition,
				height: () => props.editor.view.units.looks[shownType()]?.height ?? 1.6
			})
			shown = layer
			const project = projectionOf(stageMade, canvas)
			// drawn after each frame of the stage: the layer's own work timed apart from the scene's
			let plateMs = 0
			let drawn = 0
			stage.scene.onAfterRenderObservable.add(() => {
				const start = performance.now()
				const ops = layer.draw(project, canvas.clientWidth, canvas.clientHeight)
				plateMs += (performance.now() - start - plateMs) * 0.1
				drawn = ops.count
			})
			const sampling = setInterval(() => {
				if (panel.shown()) setStats({ stage: stage.frameMs, plate: plateMs, ops: drawn })
			}, 500)
			onCleanup(() => clearInterval(sampling))
			// the camera moved by a hand on the view: the distance it is at is the knob's
			stage.camera.onViewMatrixChangedObservable.add(() => {
				const radius = Math.round(stage.camera.radius * 10) / 10
				if (Math.abs(radius - distance()) >= 0.5) distance.set(radius)
			})
			model.attach(stage, layer)
			if (props.editor.runtime.dev) Object.assign(window as object, { hudStage: stage, hudPreview: layer })
			showForTests('hudStage', stage)
			showForTests('hudPreview', layer)
			stage.suspend(!panel.shown())
			resized = new ResizeObserver(() => {
				stageMade.resize()
				stage.invalidate()
			})
			resized.observe(canvas)
		})
		const stopShown = panel.onShown((on) => stage()?.suspend(!on))
		onCleanup(() => {
			gone = true
			stopShown()
			resized?.disconnect()
			shown?.dispose()
			made?.dispose()
		})
	})

	return (
		<aside
			class='relative flex h-full min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-panel px-3 pt-2 pb-3 text-[13px] text-foreground'
			data-unit-hud-panel
		>
			<ListPanel
				items={listed()}
				id={(item) => item.id}
				label={(item) => item.name}
				words={(item) => item.words}
				search
				placeholder='Find a unit type'
				value={[picked()]}
				onValue={(ids) => ids[0] && picked.set(ids[0])}
				render={(item) => (
					<span class='flex min-w-0 flex-1 items-baseline gap-2' data-unit-hud-type={item.id}>
						<span class='truncate'>{item.name}</span>
						<span class='ml-auto flex-none text-[11px] text-faint-foreground'>{fileOf(item.id) ? 'hud.json' : codeOf(item.id) ? 'code' : ''}</span>
					</span>
				)}
				class='h-[200px] min-h-[96px] flex-none resize-y overflow-hidden'
				aria-label='The unit types'
			/>
			<Show when={fileError()}>{(error) => <p class={`${note} text-danger!`}>hud.json: {error()}</p>}</Show>
			<Show when={!readsFile()}>
				<p class={note} data-unit-hud-unread>
					The game's view does not read hud.json yet: what is set here is drawn here and in a game played here, and in its games once the view says{' '}
					<code>layFiles(view, [[HUD_FILE, hudFile]])</code>.
				</p>
			</Show>
			<div class='mt-2 flex items-baseline gap-2'>
				<h3 class='m-0 truncate font-display text-[17px] font-bold text-accent' data-unit-hud-name>
					{picked() === HUD_DEFAULT ? 'Every unit' : nameOf(picked())}
				</h3>
				<span class='text-[11px] text-faint-foreground' data-unit-hud-origin={originOf(picked())}>
					{HUD_ORIGIN_WORDS[originOf(picked())]}
				</span>
			</div>
			<div class={`${chips} mt-1`}>
				<Show when={!editable()}>
					<Button variant='bare' class={chip} onClick={makeOwn} data-unit-hud-own tip='Copied into hud.json as it is drawn now, to change'>
						Make its own
					</Button>
				</Show>
				<Show when={editable()}>
					<Button variant='bare' class={chip} onClick={asCode} data-unit-hud-as-code tip='Takes away what hud.json says of it'>
						{codeOf(picked()) ? "As the code's" : picked() === HUD_DEFAULT ? "The client's own" : 'As the default'}
					</Button>
				</Show>
				<Button variant='bare' class={chip} onClick={copyAsJson} tip='This HUD as JSON on the clipboard: for hud.json, or code'>
					Copy as JSON
				</Button>
			</div>
			<Show when={!editable() && dropped().length}>
				<p class={note} data-unit-hud-code>
					Worked out in code: {dropped().join(', ')}. Made its own, those are left out.
				</p>
			</Show>

			<Show when={picked() === HUD_DEFAULT}>
				<div class='mt-1 flex items-center gap-1.5'>
					<span class={rowName}>Shown on</span>
					<SearchSelect
						size='sm'
						class='min-w-0 flex-1'
						value={shownType() || undefined}
						onValue={(value) => onType.set(value)}
						options={types().map((unit) => ({ value: unit.id, label: unit.name, words: unit.id }))}
						aria-label='Shown on'
						data-tip='The unit type the default is drawn over'
					/>
				</div>
			</Show>
			{/* (held at the top as the panel scrolls: what is set is seen on it) */}
			<div class='sticky top-0 z-10 flex-none bg-panel pb-1' data-unit-hud-sticky>
				<div
					class='relative mt-1.5 aspect-[16/10] min-h-[160px] w-full flex-none resize-y overflow-hidden rounded-md border border-border bg-black'
					data-unit-hud-frame
				>
					<canvas ref={canvas} class='block size-full outline-none' data-unit-hud-stage />
					<canvas ref={overlayCanvas} class='pointer-events-none absolute inset-0 size-full' data-unit-hud-overlay />
				</div>
				<Show when={modelFailed()}>
					<p class='mt-0.5 text-[12px] text-[#e9a35b]'>That model did not load: {modelFailed()}</p>
				</Show>
				<div
					class='mt-1 flex flex-wrap gap-x-3 font-mono text-[11px] text-faint-foreground tabular-nums'
					data-unit-hud-stats
					data-tip='What a frame of the stage costs, and the plate drawn over it'
				>
					<span>stage {stats().stage.toFixed(2)} ms</span>
					<span>plate {stats().plate.toFixed(3)} ms</span>
					<span>{stats().ops} ops</span>
				</div>
			</div>

			<UnitHudKnobs knobs={knobs()} set={setKnob} buffs={buffs()} distance={distance()} onDistance={(value) => distance.set(value)} />

			<Switch>
				<Match when={shownHud() === undefined && !editable()}>
					<p class={note} data-unit-hud-client>
						{picked() === HUD_DEFAULT
							? "The game says nothing of its units' HUD: each has the client's own plate (a hero's level and name, its health, its mana where it is selected)."
							: "Neither its type nor the game says what is over it: it has the client's own plate."}{' '}
						Make it its own to change it.
					</p>
				</Match>
				<Match when={typeof shownHud() === 'function'}>
					<p class={note} data-unit-hud-function>
						Worked out in code for each unit: make it its own to set it here, from what it draws now.
					</p>
				</Match>
				<Match when={shownDef()}>{(def) => <UnitHudPlates client={props.editor} model={model} def={def()} />}</Match>
			</Switch>
		</aside>
	)
}
