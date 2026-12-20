import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { makeModelStage } from '#editor/editor/modelStages'
import { showForTests } from '@v12-engine/client/common'
import type { InspectedModel } from '#editor/editor/EditorClient'
import type { ModelStage } from '#editor/editor/ModelStage'
import { createModelViewModel } from '#editor/editor/modelViewModel'
import type { PanelClient } from '#editor/editor/panels'
import { Button, Checkbox, cn, Label, pickFiles, Select, Slider, useOverlays } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { makeModelLevels } from './ModelDetail'
import { ModelSplit } from './ModelSplit'
import { ModelViewTabs } from './ModelViewTabs'
import { iconButton, note, row, selectionPanel, sliderRow, subject } from './shared'

/** From this wide (pixels), the Model view puts what the model is made of beside its view */
const WIDE = 760

/**
 * The Inspector's Model view: a model picked in Content or the Assets panel, drawn to look into (turned, its edges,
 * vertices, UVs, normals, a colour for each part or material, one part outlined or alone, its bones, its clips), with
 * what it is made of read from its file (`modelAnatomy`) and what it costs as the game draws it. What it shows and does
 * is its model (`createModelViewModel`, design review D18): this draws its stage on a canvas of its own, and its tabs
 * (`ModelViewTabs`)
 */
export function ModelView(props: { client: PanelClient; inspected: InspectedModel }) {
	const model = createModelViewModel(props.client, () => props.inspected)
	const { src, stage, setStage, anatomy, failed, look, changeLook, legend, picked, pickedPart, outlined, pickMesh, isolate, setIsolate } = model
	const { bones, setBones, night, nightOn, lamp, setLamp, clip, setClip, clips, kept, keepSize: keep, where, canLevel, levelsTip, importTip } = model
	const { splitting, setSplitting, working, run, importModel, remove } = model
	const overlays = useOverlays()
	let canvas!: HTMLCanvasElement
	let panel!: HTMLElement
	let frame!: HTMLDivElement
	/** How wide the panel is: wide enough, what the model is made of goes beside its view rather than under it */
	const [panelWidth, setPanelWidth] = createSignal(0)
	const wide = () => panelWidth() >= WIDE
	/**
	 * Its corner dragged: the browser writes the size on the frame, which is kept (a moment after, once it stops). What
	 * the panel's width does to it is not
	 */
	let keeping: ReturnType<typeof setTimeout> | undefined
	const keepSize = () => {
		clearTimeout(keeping)
		keeping = setTimeout(
			() => keep(wide() ? parseFloat(frame.style.width) || undefined : kept().width, parseFloat(frame.style.height) || undefined),
			300
		)
	}

	onMount(() => {
		let gone = false
		// drawn only when something changed, and the wheel over it comes closer rather than scrolling the panel
		void makeModelStage(props.client, canvas, { onDemand: true, wheel: 'zooms' }, () => gone).then((stageMade) => {
			if (!stageMade) return
			const made = stageMade.stage
			made.setGuides(false)
			made.onPick(pickMesh)
			setStage(made)
			// for a look from the console, and the browser tests
			if (props.client.runtime.dev) (window as unknown as { modelStage?: ModelStage }).modelStage = made
			showForTests('modelStage', made)
			// the panel made wider or narrower: drawn at its new size, not stretched
			resized = new ResizeObserver(() => {
				stageMade.resize()
				made.invalidate()
				keepSize()
			})
			resized.observe(canvas)
		})
		let resized: ResizeObserver | undefined
		// the panel made wider or narrower: the details beside the view, or under it
		const panelResized = new ResizeObserver(() => setPanelWidth(panel.clientWidth))
		panelResized.observe(panel)
		setPanelWidth(panel.clientWidth)
		onCleanup(() => {
			panelResized.disconnect()
			clearTimeout(keeping)
		})
		onCleanup(() => {
			gone = true
			resized?.disconnect()
			stage()?.dispose()
		})
	})

	return (
		<aside ref={panel} class={selectionPanel} data-model-view={src()}>
			<div class='flex items-center gap-1'>
				<h3 class={cn(subject, 'min-w-0 flex-1 truncate')} data-tip={src()}>
					{props.inspected.title}
				</h3>
				<Button
					variant='bare'
					class={cn(iconButton, 'cursor-pointer')}
					tip={importTip()}
					aria-label='Import a model'
					data-model-import
					onClick={() =>
						void pickFiles({ accept: '.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp', multiple: true }).then((files) => {
							if (files.length) void importModel(files)
						})
					}
				>
					<Icon name='add' size={15} />
				</Button>
				<Show when={canLevel()}>
					<Button
						variant='bare'
						class={iconButton}
						tip={levelsTip()}
						aria-label='Make its levels'
						data-model-make-levels
						disabled={working()}
						onClick={() => void run(() => makeModelLevels(props.client, src()))}
					>
						<Icon name='look.detail' size={15} />
					</Button>
				</Show>
				<Show when={where() !== 'shared'}>
					<Button
						variant='bare'
						class={iconButton}
						tip={where() === 'map' ? 'Take it out of the files the map brings' : "Delete its file, and its levels, from the game's folder"}
						aria-label='Delete the model'
						data-model-delete
						disabled={working()}
						onClick={() => void remove((ask) => overlays.confirm({ ...ask, yes: 'Delete', danger: true }))}
					>
						<Icon name='delete' size={15} />
					</Button>
				</Show>
				<Button
					variant='bare'
					class={iconButton}
					tip='Split it into models of its parts: a part picked, named and written as a GLB or a glTF of its own'
					aria-label='Split into models'
					data-model-split
					onClick={() => setSplitting(true)}
				>
					<Icon name='split' size={15} />
				</Button>
				<Button variant='bare' class={iconButton} tip='See all of it' aria-label='See all of it' onClick={() => stage()?.frame()}>
					<Icon name='locate' size={15} />
				</Button>
				<Button
					variant='bare'
					class={iconButton}
					tip='Close the model'
					aria-label='Close the model'
					onClick={() => props.client.inspectModel(undefined)}
				>
					<Icon name='close' size={15} />
				</Button>
			</div>
			<p class={cn(note, 'mt-0 mb-2 truncate')}>{src()}</p>
			<Show when={splitting()}>
				<ModelSplit client={props.client} src={src()} onClose={() => setSplitting(false)} />
			</Show>

			<div class={cn('min-w-0', { 'flex items-start gap-3': wide() })} data-model-layout={wide() ? 'beside' : 'under'}>
				<div class={cn('min-w-0', { 'flex-none': wide() })}>
					<div
						ref={frame}
						class={cn('relative w-full overflow-hidden rounded-panel border border-border bg-panel-deep', wide() ? 'resize' : 'resize-y', {
							'aspect-[4/3]': !kept().height
						})}
						style={{
							height: kept().height ? `${kept().height}px` : undefined,
							width: wide() ? `${kept().width ?? Math.round(panelWidth() * 0.55)}px` : undefined,
							'min-height': '120px',
							'min-width': wide() ? '200px' : undefined,
							'max-width': wide() ? `${Math.max(200, panelWidth() - 260)}px` : undefined
						}}
						data-model-frame
					>
						<canvas ref={canvas} class='block size-full touch-none outline-none' aria-label={`${props.inspected.title}, drawn`} />
						<Show when={failed()}>
							<p class='absolute inset-0 grid place-content-center p-3 text-center text-[12px] text-[#e9a35b]'>It did not load: {failed()}</p>
						</Show>
					</div>
					<Show when={legend().length}>
						<div class='mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px]'>
							<For each={legend()}>
								{(entry) => (
									<Button
										variant='bare'
										class={cn('flex min-w-0 items-center gap-1 hover:text-accent', {
											'text-accent': entry.meshes.some((mesh) => outlined(pickedPart()).includes(mesh))
										})}
										tip={entry.meshes.join(', ')}
										onClick={() => pickMesh(entry.meshes[0])}
									>
										<span class='size-2.5 flex-none rounded-[2px]' style={{ background: entry.color }} />
										<span class='truncate'>{entry.label}</span>
									</Button>
								)}
							</For>
						</div>
					</Show>
					<p class={note}>Drag to turn it, the wheel to come closer, a click picks a part; its corner makes the view bigger.</p>

					<div class='mt-2 grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-1.5'>
						<Select
							size='sm'
							aria-label='Drawn as'
							data-tip='Its faces, its edges alone, or its vertices alone'
							value={look().fill}
							onValue={(fill) => changeLook({ fill })}
							options={[
								{ value: 'solid', label: 'Faces' },
								{ value: 'wireframe', label: 'Wireframe' },
								{ value: 'points', label: 'Vertices' }
							]}
						/>
						<Select
							size='sm'
							aria-label='Coloured by'
							data-tip='As it was made; a checked picture over its UVs; a colour for each material, or each part'
							value={look().colour}
							onValue={(colour) => changeLook({ colour })}
							options={[
								{ value: 'as made', label: 'As made' },
								{ value: 'uv', label: 'UV checker' },
								{ value: 'material', label: 'By material' },
								{ value: 'part', label: 'By part' }
							]}
						/>
					</div>
					<div class='mt-1.5 flex flex-wrap gap-x-3 gap-y-1'>
						<Checkbox checked={look().normals} onValue={(normals) => changeLook({ normals })}>
							Normals
						</Checkbox>
						<Checkbox checked={look().bounds} onValue={(bounds) => changeLook({ bounds })}>
							Boxes
						</Checkbox>
						<Checkbox checked={night()} onValue={nightOn}>
							Night
						</Checkbox>
						<Checkbox
							checked={lamp() > 0}
							onValue={(on) => setLamp(on ? 1 : 0)}
							data-tip='A lamp where the camera is, shining where it looks: to see into what is dark'
							data-model-lamp
						>
							Lamp
						</Checkbox>
						<Checkbox checked={bones()} onValue={setBones} disabled={!anatomy()?.totals.bones}>
							Bones
						</Checkbox>
						<Checkbox checked={isolate()} onValue={setIsolate} disabled={!picked()}>
							Picked alone
						</Checkbox>
					</div>
					<Show when={lamp() > 0}>
						<Label class={cn(sliderRow, 'mt-1')}>
							<span class='truncate text-muted-foreground'>Lamp</span>
							<Slider show={(value) => `${value.toFixed(1)}×`} min={0.1} max={4} step={0.1} value={lamp()} onValue={setLamp} />
						</Label>
					</Show>
					<Show when={clips().length}>
						<div class={cn(row, 'mt-1.5')}>
							<Button
								variant='bare'
								class={iconButton}
								tip={clip() ? 'Stop' : 'Play the first'}
								aria-label={clip() ? 'Stop' : 'Play'}
								onClick={() => setClip(clip() ? undefined : clips()[0])}
							>
								<Icon name={clip() ? 'stop' : 'play'} size={15} />
							</Button>
							<Select
								searchable
								size='sm'
								aria-label='Clip'
								value={clip()}
								none='Still'
								placeholder='Still'
								onValue={(name) => setClip(name || undefined)}
								options={clips()}
							/>
						</div>
					</Show>
					<Button
						variant='bare'
						class={cn(row, 'mt-1 text-left text-[12px] underline')}
						tip='Save its clips as files of their own, or apply an animation file to it by a table of bones, in the Animation panel'
						onClick={() => void props.client.panels.when('animation', { open: true }).then((panel) => panel.api?.open({ src: src(), apply: '' }))}
						data-model-view-animations
					>
						Save or apply animations…
					</Button>
				</div>
				<div class='min-w-0 flex-1'>
					<Show when={anatomy.error}>
						<p class='mt-2 text-[12px] text-[#e9a35b]'>Its file could not be read: {String(anatomy.error?.message ?? anatomy.error)}</p>
					</Show>
					<ModelViewTabs client={props.client} inspected={props.inspected} model={model} wide={wide} />
				</div>
			</div>
		</aside>
	)
}
