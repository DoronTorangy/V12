import { For, type JSX, onCleanup, onMount, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import { makeModelStage } from '#editor/editor/modelStages'
import { KeptValues } from '#editor/editor/kept'
import { createModelSetupModel } from '#editor/editor/modelSetupModel'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { PanelClient } from '#editor/editor/panels'
import { button, chosen, heading, note } from '#editor/ui/looks'
import { Button, cn, Collapsible, Dialog, Label, Select, Slider, Splitter, Tabs, useOverlayMount } from '@v12-engine/client/kit'
import { overLeaving } from './Lingering'
import { ConstructionTab, DamageTab, DeathTab, lookTabs, RallyFlagTab } from './LookTabs'
import { IconTab, SoundsTab } from './LookAssetTabs'
import { PortraitTab } from './PortraitTab'
import { ModelSetupGlow, ModelSetupMeshes, ModelSetupTeam } from './ModelSetupLooks'
import { ModelSetupBones, ModelSetupMotion, ModelSetupTiming } from './ModelSetupMotion'
import { ModelSetupLights, ModelSetupPoints } from './ModelSetupPoints'

/*
 * The Set up dialog: a model file made what a unit type looks like. What it shows and does is its model
 * (`createModelSetupModel`, design review D18): this draws its stage on a canvas of its own and puts the pieces together
 * (`ModelSetupMotion`, `ModelSetupPoints`, `ModelSetupLooks`' pieces). The clips' keys, marks and loops are the Animation panel's
 * (E2E plan AN4): the Clips section links there, at this model and its attack clip.
 *
 * Laid out for a first look (E2E plan AN6): a splitter between the stage and the controls; at the first look what a unit
 * needs (its type, size, facing, clips by what they are played for, team colour); all the rest folded, each fold saying
 * what it holds; the title and Write held in place as the middle scrolls. What is shared and what is open is kept
 */

const control = `${button} px-2 py-1`
const label = 'grid gap-0.5'

/** What the dialog keeps from one opening to the next: how the room is shared, and which folds are open */
type SetupKept = { open: (id: string) => boolean; setOpen: (id: string, open: boolean) => void }

/** One section folded away under its title, with a word of what it holds beside it. An open one takes the whole width */
function Fold(props: { id: string; title: string; hint?: string; kept: SetupKept; children: JSX.Element }) {
	return (
		<Collapsible.Root
			open={props.kept.open(props.id)}
			onOpenChange={(details) => props.kept.setOpen(props.id, details.open)}
			class='min-w-0 rounded border border-[#fff1] data-[state=open]:col-span-full'
			data-setup-fold={props.id}
		>
			<Collapsible.Trigger class='px-2 py-0.5'>
				<Collapsible.Indicator>▶</Collapsible.Indicator>
				<span class='min-w-0 flex-1 truncate'>{props.title}</span>
				<Show when={props.hint}>
					<span class={`${note} shrink-0`}>{props.hint}</span>
				</Show>
			</Collapsible.Trigger>
			<Collapsible.Content>
				<div class='grid gap-2 px-2 pt-1 pb-2'>{props.children}</div>
			</Collapsible.Content>
		</Collapsible.Root>
	)
}

/**
 * Where a model becomes what a unit type looks like: the model alone under a free camera, next to a unit of the game
 * for its size, with what a `ModelDef` and a `UnitLook` hold as controls. Writes the game's `looks.json`
 *
 * @beta
 */
export function ModelSetup(props: { client: PanelClient; src: string; onClose: () => void }) {
	// (the model it is set up for is the dialog's: a keyed Show makes another dialog for another model)
	const setup = createModelSetupModel(props.client, props.src)
	const { units, looks, staged, type, pickType, reference, pickReference, model, change, height, setBar, fileUp, turnUpright } = setup
	const { copies, setCopies, near, setNear, levels, setLevels, message, save, hitAt, bones, points, lights, glow, meshes } = setup
	const { registry } = props.client
	const keep = KeptValues.of(`editor-model-setup:${props.client.game}`, props.client.runtime.storage)
	const kept: SetupKept = {
		open: (id) => {
			keep.version[0]()
			return !!(keep.values.open as Record<string, boolean> | undefined)?.[id]
		},
		setOpen: (id, open) => keep.set('open', { ...(keep.values.open as Record<string, boolean> | undefined), [id]: open })
	}
	let canvas!: HTMLCanvasElement
	let closer!: HTMLButtonElement

	onMount(() => {
		let gone = false
		let stage: ModelStage | undefined
		let resized: ResizeObserver | undefined
		void makeModelStage(props.client, canvas, {}, () => gone).then(async (stageMade) => {
			if (!stageMade) return
			stage = stageMade.stage
			// the splitter dragged: the canvas's new size is the picture's
			resized = new ResizeObserver(() => stageMade.resize())
			resized.observe(canvas)
			await setup.attach(stage)
		})
		// closed: the stage and its engine go
		onCleanup(() => {
			gone = true
			resized?.disconnect()
			stage?.dispose()
		})
	})

	return (
		// a dialog of its own, over what opened it (the Assets panel, Content): Escape and a press outside close it
		<Dialog.Root
			open
			lazyMount
			unmountOnExit
			onOpenChange={(details) => !details.open && props.onClose()}
			onRequestDismiss={overLeaving}
			initialFocusEl={() => closer}
		>
			<Portal mount={useOverlayMount()}>
				<Dialog.Backdrop />
				<Dialog.Positioner>
					<Dialog.Content
						size='xl'
						class='grid! h-[min(94vh,820px)] w-[min(96vw,1240px)] max-w-[min(96vw,1240px)]! grid-rows-[minmax(0,1fr)] p-3! text-[13px]'
						data-model-setup
					>
						<Splitter.Root
							panels={[
								{ id: 'stage', minSize: 25 },
								{ id: 'controls', minSize: 26 }
							]}
							defaultSize={(keep.values.shares as number[] | undefined) ?? [64, 36]}
							onResizeEnd={(details) => keep.set('shares', details.size)}
							class='min-h-0 min-w-0'
						>
							<Splitter.Panel id='stage' class='overflow-hidden!'>
								<div class='relative h-full min-h-0'>
									<canvas ref={canvas} class='block size-full outline-none' data-setup-stage />
									<p class={`${note} absolute right-2 bottom-2 left-2 w-fit bg-[#0008] px-2`}>
										Drag to turn, wheel to come closer. The arrow is its front, the green line its health bar; on the left a {reference() || 'unit'}{' '}
										for size
									</p>
								</div>
							</Splitter.Panel>
							<Splitter.ResizeTrigger id='stage:controls' aria-label='Share the room between the stage and the controls' data-setup-split />
							<Splitter.Panel id='controls' class='overflow-hidden!'>
								<div class='flex h-full min-h-0 flex-col gap-2 pl-3'>
									<div class='flex items-center justify-between'>
										<Dialog.Title class={`${heading} min-w-0 flex-1 truncate`} data-tip={props.src}>
											Set up {props.src}
										</Dialog.Title>
										<Button ref={closer} variant='bare' class={control} onClick={() => props.onClose()} tip='Close (Esc)'>
											×
										</Button>
									</div>

									<div class='@container grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto pr-1' data-setup-scroll>
										<div class='grid gap-2 @sm:grid-cols-2'>
											<Label class={label}>
												<span class={note}>Unit type</span>
												<Select
													searchable
													size='sm'
													value={type()}
													options={[...units.map((unit) => ({ value: unit.id, label: unit.name }))]}
													onValue={pickType}
												/>
											</Label>
											<Label class={label} data-tip='Another unit of the game, stood on its left to judge its size by'>
												<span class={note}>Compare its size with</span>
												<Select
													searchable
													size='sm'
													value={reference()}
													none='Nothing'
													options={[...units.filter((unit) => looks[unit.id]?.model).map((unit) => ({ value: unit.id, label: unit.name }))]}
													onValue={pickReference}
												/>
											</Label>
										</div>

										<div class='grid gap-x-3 gap-y-2 @sm:grid-cols-2'>
											<div class='grid content-start gap-1'>
												<Label class={label}>
													<span>Scale {model().scale.toFixed(2)}</span>
													<Slider show={false} min={0.05} max={4} step={0.01} value={model().scale} onValue={(value) => change({ scale: value })} />
												</Label>
												<Label class={label}>
													<span>Health bar at {height().toFixed(2)}</span>
													<Slider show={false} min={0.2} max={8} step={0.05} value={height()} onValue={setBar} />
												</Label>
												<div class='grid gap-0.5' data-setup-facing>
													<span>Facing {Math.round(((model().turn ?? 0) * 180) / Math.PI)}°</span>
													<div class='flex flex-wrap gap-1'>
														<For each={[0, 90, 180, 270]}>
															{(degrees) => (
																<Button
																	variant='bare'
																	class={cn(control, 'flex-1 px-1!', { [chosen]: Math.abs((model().turn ?? 0) - (degrees * Math.PI) / 180) < 1e-3 })}
																	onClick={() => change({ turn: degrees ? (degrees * Math.PI) / 180 : undefined })}
																>
																	{degrees}°
																</Button>
															)}
														</For>
													</div>
												</div>
												<div class='grid gap-0.5' data-setup-upright>
													<Button
														variant='bare'
														class={cn(control, { [chosen]: model().up === 'z' })}
														onClick={turnUpright}
														tip={
															model().up === 'z'
																? 'Turned upright (made Z-up)'
																: fileUp() === 'z'
																	? 'Looks Z-up: lying on its back?'
																	: 'Up is Y, as glTF has it'
														}
													>
														Turn upright
													</Button>
													<Show when={model().up === 'z' || fileUp() === 'z'}>
														<span class={note}>{model().up === 'z' ? 'Turned upright (made Z-up)' : 'Looks Z-up: lying on its back?'}</span>
													</Show>
												</div>
											</div>
											<ModelSetupTeam model={setup} />
										</div>

										<ModelSetupMotion
											model={setup}
											openAnimation={(clip) => {
												// the keys, marks and loops are the Animation panel's: opened at this model (the type's look, as picked here) and clip
												const { src } = props
												const of = type()
												void props.client.panels.when('animation', { open: true }).then(
													(panel) => panel.api?.open({ src, ...(of && looks[of]?.model?.src === src && { type: of }), clip }),
													(error: Error) => props.client.say(error.message)
												)
												props.onClose()
											}}
										/>

										<div class='grid grid-flow-dense items-start gap-1 @sm:grid-cols-2' data-setup-folds>
											<Fold id='timing' title='Walk and attack timing' hint={`hit ${Math.round(hitAt() * 100)}%`} kept={kept}>
												<ModelSetupTiming model={setup} />
											</Fold>
											<Fold id='bones' title='Bones' hint={String(bones().length)} kept={kept}>
												<ModelSetupBones model={setup} />
											</Fold>
											<Fold id='points' title='Points' hint={String(points().length)} kept={kept}>
												<ModelSetupPoints model={setup} />
											</Fold>
											<Fold id='lights' title='Lights' hint={String(lights().length)} kept={kept}>
												<ModelSetupLights model={setup} />
											</Fold>
											<Fold id='glow' title='Glow' hint={glow().on ? 'on' : 'off'} kept={kept}>
												<ModelSetupGlow model={setup} />
											</Fold>
											<Show when={meshes().length > 1}>
												<Fold
													id='meshes'
													title='Parts shown'
													hint={`${meshes().length - (model().hide?.length ?? 0)} of ${meshes().length}`}
													kept={kept}
												>
													<ModelSetupMeshes model={setup} />
												</Fold>
											</Show>
											<Fold id='far' title='Drawn far away' kept={kept}>
												<Label class={label} data-setup-copies>
													<span>Far off</span>
													<Select
														size='sm'
														value={copies()}
														options={[
															{ value: 'default', label: 'As the game has it' },
															{ value: 'copies', label: 'Copies of one mesh' },
															{ value: 'own', label: 'Its own skeleton' }
														]}
														onValue={(value) => setCopies(value as 'default' | 'copies' | 'own')}
													/>
													<span class={note}>
														Armies of them: drawn as copies of one mesh, their animations baked into a texture, past a distance of the camera. The
														game has every type so unless it says otherwise
													</span>
												</Label>
												<Show when={copies() === 'copies'}>
													<Label class={label} data-setup-near>
														<span>Its own skeleton within {near()} cells</span>
														<Slider show={false} min={0} max={80} step={1} value={near()} onValue={(value) => setNear(value)} />
													</Label>
												</Show>
												<Label class={label} data-setup-levels>
													<span>By its distance</span>
													<Select
														size='sm'
														value={levels()}
														options={[
															{ value: 'game', label: 'As the game and the map say' },
															{ value: 'lighter', label: 'Lighter files (40% from 40, 15% from 80)' },
															{ value: 'full', label: 'At full always' }
														]}
														onValue={(value) => setLevels(value as 'game' | 'lighter' | 'full')}
													/>
													<span class={note}>
														How much of it is drawn from far off. Lighter files are made in the Model view's Detail tab (Make levels); without them it
														is drawn at full all the same
													</span>
												</Label>
											</Fold>
											<Show when={type() && lookTabs(props.client, type()).length && staged()}>
												<Fold id='look' title='Death, damage, icon, portrait, sounds' kept={kept}>
													<p class={note}>
														How it dies, goes up, looks hurt and sends its units. Played here on the model; each change is written into looks.json at
														once.
													</p>
													<Tabs tabs={lookTabs(props.client, type())}>
														{(tab) => (
															<>
																<Show when={tab === 'death'}>
																	<DeathTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
																<Show when={tab === 'construction'}>
																	<ConstructionTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
																<Show when={tab === 'damage'}>
																	<DamageTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
																<Show when={tab === 'rallyFlag'}>
																	<RallyFlagTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
																<Show when={tab === 'icon'}>
																	<IconTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
																<Show when={tab === 'portrait'}>
																	<PortraitTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
																<Show when={tab === 'sounds'}>
																	<SoundsTab client={props.client} type={type()} stage={staged} model={model()} />
																</Show>
															</>
														)}
													</Tabs>
												</Fold>
											</Show>
										</div>
									</div>

									<div class='grid gap-1 border-t border-border pt-2' data-setup-write>
										<Button
											variant='bare'
											class={`${button} border-accent-line! px-3 py-1.5 font-bold`}
											onClick={() => void save()}
											tip={`Into src/games/${props.client.game}/looks.json, which the game's view lays over its own looks`}
										>
											Write it for {registry.units.has(type()) ? registry.unit(type()).name : type()}
										</Button>
										<Show when={message()}>
											<p>{message()}</p>
										</Show>
									</div>
								</div>
							</Splitter.Panel>
						</Splitter.Root>
					</Dialog.Content>
				</Dialog.Positioner>
			</Portal>
		</Dialog.Root>
	)
}
