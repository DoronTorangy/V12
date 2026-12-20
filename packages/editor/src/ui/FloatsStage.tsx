import { For, onCleanup, onMount, Show } from 'solid-js'
import { makeModelStage, projectionOf } from '#editor/editor/modelStages'
import { showForTests } from '@v12-engine/client/common'
import { FloatPreview } from '#editor/editor/floatPreview'
import { FLOAT_SAMPLES } from '#editor/editor/stageValues'
import { floatKindName, type FloatsModel } from '#editor/editor/floatsModel'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelProps, PanelClient } from '#editor/editor/panels'
import { Button, Label, NumberField, SearchSelect, Slider, Toggle } from '@v12-engine/client/kit'
import { chip, chips, note, row, rowName, sliderRow } from './shared'

/*
 * The Words panel's stage (design review D18): a unit type's model on a stage of its own, the client's own floating
 * text drawn over it (on a canvas, and in the page for what is drawn there), fired by kind as the game floats its
 * events; what a frame costs; the amount, the plate under the words, the camera's distance. The stage is handed to the
 * model as it is made (`attach`)
 */

/** The quick buttons: a kind fired over the stand-in, as the game would float its event */
const QUICK: readonly { kind: string; label: string }[] = [
	{ kind: 'damage', label: 'Hit' },
	{ kind: 'damageTaken', label: 'Taken' },
	{ kind: 'crit', label: 'Crit' },
	{ kind: 'heal', label: 'Heal' },
	{ kind: 'xp', label: 'XP' },
	{ kind: 'mana', label: 'Mana' },
	{ kind: 'levelUp', label: 'Level up' }
]

/**
 * The Words panel's stage, what is fired over it, and its knobs
 *
 * @internal
 */
export function FloatsStage(props: { client: PanelClient; model: FloatsModel; panel: EditorPanelProps['panel'] }) {
	const { panel, model } = props
	const { picked, onType, unitTypes, shownType, distance, plateShown, amount, setAmount, said, setSaid, stage, stats, setStats, modelFailed } = model
	const { eases, fire, fireFast } = model
	let canvas!: HTMLCanvasElement
	let overlayCanvas!: HTMLCanvasElement
	let domLayer!: HTMLDivElement

	onMount(() => {
		let gone = false
		let resized: ResizeObserver | undefined
		let made: ModelStage | undefined
		let shown: FloatPreview | undefined
		void makeModelStage(props.client, canvas, { onDemand: true, wheel: 'zooms' }, () => gone).then((stageMade) => {
			if (!stageMade) return
			const stage = stageMade.stage
			made = stage
			stage.setGuides(false)
			const layer = new FloatPreview(props.client.registry, {
				canvas: overlayCanvas,
				layer: () => domLayer,
				scene: () => stage.scene,
				icons: props.client.view.hud?.icons,
				look: props.client.view.units.hud?.look,
				camera: () => stage.camera.globalPosition,
				height: () => props.client.view.units.looks[shownType()]?.height ?? 1.6,
				eases: (ease) => eases().of(ease),
				fail: (part, error) => setSaid(`${part}: ${error instanceof Error ? error.message : String(error)}`)
			})
			shown = layer
			const project = projectionOf(stageMade, canvas)
			// drawn after each frame of the stage: the words' own work timed apart from the scene's
			let wordsMs = 0
			let last = performance.now()
			let up = 0
			stage.scene.onAfterRenderObservable.add(() => {
				const start = performance.now()
				const dt = Math.min((start - last) / 1000, 1 / 20)
				last = start
				const drawn = layer.draw(project, canvas.clientWidth, canvas.clientHeight, dt, plateShown())
				wordsMs += (performance.now() - start - wordsMs) * 0.1
				up = drawn.texts.count
			})
			const sampling = setInterval(() => {
				if (panel.shown()) setStats({ stage: stage.frameMs, words: wordsMs, up })
			}, 500)
			onCleanup(() => clearInterval(sampling))
			stage.camera.onViewMatrixChangedObservable.add(() => {
				const radius = Math.round(stage.camera.radius * 10) / 10
				if (Math.abs(radius - distance()) >= 0.5) distance.set(radius)
			})
			model.attach(stage, layer)
			if (props.client.runtime.dev) Object.assign(window as object, { floatsStage: stage, floatsPreview: layer })
			showForTests('floatsStage', stage)
			showForTests('floatsPreview', layer)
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
		<>
			<div class='mt-1 flex items-center gap-1.5'>
				<span class={rowName}>Over</span>
				<SearchSelect
					size='sm'
					class='min-w-0 flex-1'
					value={shownType() || undefined}
					onValue={(value) => onType.set(value)}
					options={unitTypes().map((unit) => ({ value: unit.id, label: unit.name, words: unit.id }))}
					aria-label='Over'
					data-tip='The unit type the words float over'
				/>
			</div>
			{/* (held at the top as the panel scrolls: what is set is seen on it, and fired from it) */}
			<div class='sticky top-0 z-10 bg-panel pb-1' data-floats-sticky>
				<div
					class='relative mt-1.5 aspect-[16/10] min-h-[160px] w-full flex-none resize-y overflow-hidden rounded-md border border-border bg-black'
					data-floats-frame
				>
					<canvas ref={canvas} class='block size-full outline-none' data-floats-stage />
					<canvas ref={overlayCanvas} class='pointer-events-none absolute inset-0 size-full' data-floats-overlay />
					<div ref={domLayer} class='pointer-events-none absolute inset-0 overflow-hidden' data-floats-dom />
				</div>
				<Show when={modelFailed()}>
					<p class='mt-0.5 text-[12px] text-[#e9a35b]'>That model did not load: {modelFailed()}</p>
				</Show>
				<div
					class='mt-1 flex flex-wrap gap-x-3 font-mono text-[11px] text-faint-foreground tabular-nums'
					data-floats-stats
					data-tip='What a frame of the stage costs, the words drawn over it, and how many are up'
				>
					<span>stage {stats().stage.toFixed(2)} ms</span>
					<span>words {stats().words.toFixed(3)} ms</span>
					<span data-floats-up={stats().up}>{stats().up} up</span>
				</div>
				<div class={`${chips} mt-1`} data-floats-fire>
					<Button variant='bare' class={chip} onClick={() => fire(picked())} data-floats-hit tip='This kind, once, over the unit'>
						Float {floatKindName(picked()).toLowerCase()}
					</Button>
					<Button
						variant='bare'
						class={chip}
						onClick={() => fireFast(picked())}
						data-floats-fast
						tip='This kind ten times, a tenth of a second apart'
					>
						×10 fast
					</Button>
					<For each={QUICK.filter((quick) => quick.kind !== picked())}>
						{(quick) => (
							<Button
								variant='bare'
								class={chip}
								onClick={() => fire(quick.kind)}
								data-floats-quick={quick.kind}
								tip={`${quick.label} words, once, over the unit: as they float now`}
							>
								{quick.label}
							</Button>
						)}
					</For>
				</div>
			</div>
			<Show when={said()}>
				<p class={note} data-floats-said>
					{said()}
				</p>
			</Show>
			<div class='grid gap-[3px] rounded-md border border-border p-2' data-floats-knobs>
				<div class={row}>
					<span class={rowName}>Amount</span>
					<NumberField
						size='sm'
						class='w-[100px]'
						value={amount()}
						placeholder={String(FLOAT_SAMPLES[picked()] ?? 10)}
						onValue={setAmount}
						onEmpty={() => setAmount(undefined)}
						aria-label='Amount'
						data-tip='The number floated: the kind’s sample when left empty'
					/>
					<Label class='ml-auto flex items-center gap-1 text-[12px] text-muted-foreground' data-tip='The unit’s plate under the words'>
						<Toggle on={plateShown()} onValue={(on) => plateShown.set(on)} label='Plate' />
						Plate
					</Label>
				</div>
				<Label class={sliderRow} data-tip='Cells from the camera: the wheel over the view too'>
					<span class='text-muted-foreground'>Distance</span>
					<Slider
						min={2}
						max={80}
						step={0.5}
						value={distance()}
						show={(value) => `${value}`}
						onValue={(value) => distance.set(value)}
						data-floats-knob='distance'
					/>
				</Label>
			</div>
		</>
	)
}
