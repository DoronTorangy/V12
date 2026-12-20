import { createMemo, For, onCleanup, onMount, Show } from 'solid-js'
import { makeModelStage } from '#editor/editor/modelStages'
import { showForTests } from '@v12-engine/client/common'
import { FX_ALONE, FX_ON_MODEL, FX_QUALITIES, FX_SPEEDS, type FxModel } from '#editor/editor/fxModel'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelProps, PanelClient } from '#editor/editor/panels'
import { Button, cn, Label, SearchSelect, type SearchOption, Select, Toggle } from '@v12-engine/client/kit'
import { FxOver } from './FxOver'
import { FxTimeline } from './FxTimeline'
import { Icon } from './icons'
import { createDoodadModels, follow, iconButton, labelButton, rowName } from './shared'

/*
 * The Effects panel's stage (design review D18): the effect played on a stage of its own on its canvas (by day or at
 * night, on a model of the game's at a point), held, looped, slowed, carried round; its timeline; what it costs as it
 * plays, and measured at each quality. The stage is handed to the model as it is made (`setStage`)
 */

/**
 * The Effects panel's stage, its transport, its timeline and what it costs
 *
 * @internal
 */
export function FxStage(props: {
	model: FxModel
	client: PanelClient
	panel: EditorPanelProps['panel']
	/** How wide the panel is, and whether that is wide enough for what is set to be beside the stage */
	panelWidth: () => number
	wide: () => boolean
}) {
	const { panel, model, wide, panelWidth } = props
	const { picked, night, loop, speed, quality, onType, point, moving, stage, setStage, params, time, paused, setPaused, stats, setStats } = model
	const { measured, measuring, part, setPart, restart, resolve, span, pointsOf, modelFailed, scrub, measure, parts, ownParts, setPartTiming } = model
	const { clip, clipPlayed, clips, marks, length, setPartField, setPartOver, overChannel, setOverChannel, overKey, setOverKey } = model
	const client = follow(props.client, 'files')
	/** The part picked, where it has an emitter of its own to key */
	const keyed = () => {
		const each = part() === undefined ? undefined : parts()[part()!]
		return each && 'particles' in each && !(each.particles as { make?: unknown }).make ? each : undefined
	}
	let canvas!: HTMLCanvasElement
	let frame!: HTMLDivElement
	/** The stage's size as its corner was dragged to, kept with the panel */
	const kept = panel.state<{ width?: number; height?: number }>('stage', {})
	const frameWidth = () => kept().width ?? Math.round(panelWidth() * 0.5)
	let keeping: ReturnType<typeof setTimeout> | undefined
	const keepSize = () => {
		clearTimeout(keeping)
		keeping = setTimeout(() => {
			const height = parseFloat(frame.style.height) || undefined
			const width = wide() ? parseFloat(frame.style.width) || undefined : kept().width
			if (height === kept().height && width === kept().width) return
			if (!height && !width) return
			kept.set({ width, height: height ?? kept().height })
		}, 300)
	}

	// what it can be played on: a unit type's model, or a model of the scenery (a torch, a chimney), by its file
	const scenery = createDoodadModels(() => client())
	const models = createMemo((): SearchOption[] => {
		const looks = props.client.view.units.looks
		const units = props.client.registry.units
			.all()
			.filter((unit) => looks[unit.id]?.model)
			.map((unit) => ({ value: unit.id, label: unit.name, detail: unit.kind === 'building' ? 'Building' : 'Unit', words: unit.id }))
		return [
			{ value: FX_ALONE, label: 'Nothing: the effect alone', detail: 'No ground' },
			...units,
			...scenery().map((src) => ({ value: `${FX_ON_MODEL}${src}`, label: src, detail: 'Scenery' }))
		]
	})

	onMount(() => {
		let gone = false
		let resized: ResizeObserver | undefined
		void makeModelStage(props.client, canvas, { onDemand: true, wheel: 'zooms', effects: true }, () => gone).then((stageMade) => {
			if (!stageMade) return
			const made = stageMade.stage
			made.setGuides(false)
			// near enough to see a torch's flame, far enough for an explosion's fireball
			made.camera.radius = 5.5
			made.camera.target.y = 0.9
			setStage(made)
			if (props.client.runtime.dev) (window as unknown as { fxStage?: ModelStage }).fxStage = made
			showForTests('fxStage', made)
			// behind another tab or put away: not drawn at all, whatever plays
			made.suspend(!panel.shown())
			resized = new ResizeObserver(() => {
				stageMade.resize()
				made.invalidate()
				keepSize()
			})
			resized.observe(canvas)
		})
		// what it costs, a couple of times a second while it shows (the GPU's part only as it is measured, which costs)
		const sampling = setInterval(() => {
			const shown = stage()
			if (!shown || !panel.shown()) return
			setStats({ ...shown.effects().stats(), frame: shown.frameMs, gpu: undefined })
		}, 500)
		const stopShown = panel.onShown((shown) => stage()?.suspend(!shown))
		onCleanup(() => {
			gone = true
			clearTimeout(keeping)
			clearInterval(sampling)
			stopShown()
			resized?.disconnect()
			stage()?.dispose()
		})
	})

	return (
		<div class={cn('min-w-0', { 'flex-none': wide() })} style={{ width: wide() ? `${frameWidth()}px` : undefined }}>
			<div
				ref={frame}
				class={cn('relative w-full flex-none overflow-hidden rounded-md border border-border bg-black', wide() ? 'resize' : 'resize-y', {
					'aspect-[16/10]': !kept().height
				})}
				style={{
					height: kept().height ? `${kept().height}px` : undefined,
					width: wide() ? `${frameWidth()}px` : undefined,
					'min-height': '140px',
					'min-width': wide() ? '260px' : undefined,
					'max-width': wide() ? `${Math.max(260, panelWidth() - 340)}px` : undefined
				}}
				data-fx-frame
			>
				<canvas ref={canvas} class='block size-full outline-none' data-fx-stage />
				<Show when={!picked()}>
					<p class='absolute inset-0 grid place-content-center text-faint-foreground'>Pick an effect to see it</p>
				</Show>
			</div>
			<div class='mt-1.5 flex items-center gap-1'>
				<Button variant='bare' class={iconButton} tip='From the start' onClick={restart} disabled={!picked()} data-fx-restart>
					<Icon name='restart' size={16} />
				</Button>
				<Button
					variant='bare'
					class={iconButton}
					tip={paused() ? 'Play' : 'Hold'}
					onClick={() => setPaused(!paused())}
					disabled={!picked()}
					data-fx-pause
				>
					<Icon name={paused() ? 'play' : 'pause'} size={16} />
				</Button>
				<Label class='flex items-center gap-1 text-[12px] text-muted-foreground' data-tip='Again as it ends'>
					<Toggle on={loop()} onValue={(value) => loop.set(value)} label='Loop' disabled={!picked()} />
					Loop
				</Label>
				<Select
					size='sm'
					class='w-[72px]'
					wide={false}
					value={speed()}
					onValue={(value) => speed.set(value)}
					disabled={!picked()}
					options={FX_SPEEDS.map((value) => ({ value, label: `${value}×` }))}
					data-tip='How fast: slow motion under 1'
				/>
				<Label
					class='ml-auto flex items-center gap-1 text-[12px] text-muted-foreground'
					data-tip='Carried round a circle, as a unit walking or a shot flying: what it leaves behind shows'
				>
					<Toggle on={moving()} onValue={(value) => moving.set(value)} label='Move' disabled={!picked()} data-fx-moving />
					Move
				</Label>
				<Label class='flex items-center gap-1 text-[12px] text-muted-foreground' data-tip='The stage at night: what is lit darkens, lights show'>
					<Toggle on={night()} onValue={(value) => night.set(value)} label='Night' />
					Night
				</Label>
			</div>
			<FxTimeline
				idle={!picked()}
				parts={parts()}
				params={params()}
				span={span()}
				time={time()}
				marks={marks()}
				resolve={resolve}
				picked={part()}
				onPick={setPart}
				onScrub={scrub}
				editable={ownParts()}
				onTiming={setPartTiming}
				length={length()}
				channel={overChannel()}
				onKey={(_, channel, key) => {
					setOverChannel(channel)
					setOverKey(key)
				}}
				onOver={(index, channel, value) => setPartOver(index, channel, value)}
			/>
			<Show when={keyed()}>
				{(each) => (
					<FxOver
						part={each()}
						params={params()}
						length={length()}
						time={time()}
						marks={marks()}
						editable={ownParts()}
						channel={overChannel()}
						onChannel={(channel) => {
							setOverChannel(channel)
							setOverKey(undefined)
						}}
						picked={overKey()}
						onSet={(channel, value, merge) => setPartOver(part()!, channel, value, merge)}
						onLife={(seconds) => setPartField(part()!, ['for'], seconds)}
					/>
				)}
			</Show>
			<div class='mt-1 flex items-center gap-1.5'>
				<span class={rowName}>On</span>
				<SearchSelect
					size='sm'
					class='min-w-0 flex-1'
					value={onType() || undefined}
					none='The ground'
					onValue={(value) => {
						onType.set(value)
						point.set('')
					}}
					options={models()}
					aria-label='Played on'
					data-tip="Played on a model of the game, a unit's or the scenery's, at one of its points: type to find one"
				/>
				<Show when={onType() && pointsOf().length}>
					<Select
						size='sm'
						class='w-[110px]'
						wide={false}
						value={point() || undefined}
						none='Its feet'
						onValue={(value) => point.set(value)}
						options={pointsOf()}
					/>
				</Show>
			</div>
			<Show when={onType() && onType() !== FX_ALONE && clips().length}>
				<div class='mt-1 flex items-center gap-1.5' data-fx-clip-row>
					<span class={rowName}>Clip</span>
					<SearchSelect
						size='sm'
						class='min-w-0 flex-1'
						value={clipPlayed() || undefined}
						none='No clip'
						onValue={(value) => clip.set(value)}
						options={[
							{ value: 'attack', label: 'Attack', detail: 'The model’s attack clip', words: 'attack hit swing' },
							{ value: 'cast', label: 'Cast', detail: 'The model’s cast clip', words: 'cast spell' },
							...clips().map((name) => ({ value: name, label: name, detail: 'Clip' }))
						]}
						aria-label='Clip played'
						data-tip='A clip of the model played with the effect, from its start: a part that waits for a mark of it (hit) starts when the clip reaches it'
						data-fx-clip
					/>
				</div>
				<Show when={Object.keys(marks()).length}>
					<p class='mt-0.5 font-mono text-[11px] text-faint-foreground tabular-nums' data-fx-marks>
						<For each={Object.entries(marks())}>{([name, at], i) => `${i() ? ', ' : ''}${name} at ${at.toFixed(2)} s`}</For>
					</p>
				</Show>
			</Show>
			<Show when={modelFailed()}>
				<p class='mt-0.5 text-[12px] text-[#e9a35b]' data-model-failed>
					That model did not load: {modelFailed()}
				</p>
			</Show>
			<div
				class='mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-faint-foreground tabular-nums'
				data-fx-stats
				data-tip='The effect as it plays here. The GPU’s part is measured by Measure alone: timing it every frame costs too much'
			>
				<span>{stats().particles} particles</span>
				<span>{stats().systems} systems</span>
				<span>{stats().lights} lights</span>
				<span>{stats().frame.toFixed(1)} ms</span>
				<Show when={stats().gpu !== undefined}>
					<span>GPU {stats().gpu!.toFixed(2)} ms</span>
				</Show>
			</div>
			<div class='mt-1 flex items-center gap-1.5'>
				<span class={rowName}>Quality</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					wide={false}
					value={quality()}
					onValue={(value) => quality.set(value)}
					options={FX_QUALITIES.map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) }))}
					data-tip="The quality's effects: how many of what it says there are"
				/>
				<Button
					variant='bare'
					class={labelButton}
					disabled={!picked() || measuring()}
					onClick={() => void measure()}
					data-fx-measure
					tip='Plays it at each quality and measures what it costs: its particles, systems, the frame, the GPU'
				>
					{measuring() ? 'Measuring…' : 'Measure'}
				</Button>
			</div>
			<Show when={measured()}>
				{(rows) => (
					<table class='mt-1 w-full font-mono text-[11px] tabular-nums' data-fx-measured>
						<thead class='text-faint-foreground'>
							<tr>
								<th class='text-left font-normal'>quality</th>
								<th class='text-right font-normal'>particles</th>
								<th class='text-right font-normal'>systems</th>
								<th class='text-right font-normal'>scene ms</th>
								<th class='text-right font-normal' data-tip='Measured here only: timing the GPU every frame costs too much'>
									GPU ms
								</th>
							</tr>
						</thead>
						<tbody>
							<For each={rows()}>
								{(each) => (
									<tr>
										<td>{each.quality}</td>
										<td class='text-right'>{each.particles}</td>
										<td class='text-right'>{each.systems}</td>
										<td class='text-right'>{each.frame.toFixed(2)}</td>
										<td class='text-right'>{each.gpu === undefined ? '–' : each.gpu.toFixed(2)}</td>
									</tr>
								)}
							</For>
						</tbody>
					</table>
				)}
			</Show>
		</div>
	)
}
