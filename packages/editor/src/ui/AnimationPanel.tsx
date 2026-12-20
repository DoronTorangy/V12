import { createEffect, createMemo, For, type JSX, lazy, onCleanup, onMount, Show } from 'solid-js'
import { makeModelStage } from '#editor/editor/modelStages'
import { formatTime, showForTests } from '@v12-engine/client/common'
import {
	Button,
	cn,
	NumberField,
	SearchSelect,
	type SearchOption,
	Select,
	Splitter,
	Tabs,
	TextField,
	type TimelineAction,
	timelineActions
} from '@v12-engine/client/kit'
import type { EditorAction } from '#editor/editor/actions'
import { type AnimationModel, createAnimationModel } from '#editor/editor/animationModel'
import { degreesOf, rotationOf } from '#editor/editor/keyframes'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelProps } from '#editor/editor/panels'
import { button, chosen, heading, note } from '#editor/ui/looks'
import { ClipTab, KeyframesTimeline, MarksTab, MarkStrip, Section } from './KeyframesTimeline'
import { Icon } from './icons'
import { createDoodadModels, iconButton } from './shared'

/*
 * The Animation panel (E2E plan AN4, made simple by AN7, laid out again by AN8), in the bottom drawer like the Cinematic
 * panel, floated or docked like any other: a model of the game's on a stage of its own (Model: any unit type's look, or
 * any model file), its clips listed at the left, the stage with its tools over it (Turn or Move the bone picked, the
 * gizmo, Key the whole pose), the timeline with its lanes named and a row above it that marks the playhead (Hit, Foot,
 * an Effect, a Sound, a word of your own), and an inspector at the right in tabs: Bone (the bone picked, by name, its
 * turn and place as numbers at the playhead, keyed as they are typed; put back, copied, pasted), Marks (every mark,
 * what each kind does, the attack's blow), Clip (length, loop, easing, the part of the body, blends) and Files (write
 * the clips, the look, save or apply a file, import clips). The first flow needs no reading: **New**, a bone clicked on
 * the model, the gizmo dragged (a key at the playhead by itself), the ruler clicked later, posed again, ▶, **Save**.
 * Ctrl+Z undoes every edit: they are steps of the editor's history.
 *
 * What it shows and does is its model (`createAnimationModel`); its keys are actions of the editor's
 * (`ANIMATION_ACTIONS`), heard while the keyboard is in the panel. Set up as a unit links here, at its model and clip
 * (`EditorPanelApis.animation.open`)
 */

/** Saving and applying animation files: fetched as it is first opened */
const AnimationFilesPane = lazy(() => import('./AnimationFilesPane').then(({ AnimationFilesPane }) => ({ default: AnimationFilesPane })))

const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')
/** A key with Ctrl, and with ⌘ for a keyboard that has it */
const command = (key: string): string[] => (apple ? [`Meta+${key}`, `Ctrl+${key}`] : [`Ctrl+${key}`, `Meta+${key}`])

/** The kit's timeline's keys, in the panel's words */
const TIMELINE_KEYS = timelineActions(command, {
	delete: 'Remove the keys and marks selected',
	'select-all': 'Select every key and mark of the clip',
	deselect: 'Select nothing of the clip',
	fit: 'Fit the whole clip in the timeline'
})
const timelineKey = (id: TimelineAction['id']) => TIMELINE_KEYS.find((action) => action.id === id)!

/** What the panel's keys do, by the action's id: told to the panel open (`EditorPanelApis.animation.run`) */
const ANIMATION_KEYS: { id: string; label: string; keys: string[]; repeat?: boolean }[] = [
	{ id: 'play', label: 'Play the clip from the playhead, or hold it', keys: ['Space'] },
	{ id: 'frame-back', label: 'The playhead a frame back', keys: ['ArrowLeft'], repeat: true },
	{ id: 'frame-on', label: 'The playhead a frame on', keys: ['ArrowRight'], repeat: true },
	{ id: 'prev-key', label: 'The playhead to the key before (of the bone picked, or of any bone)', keys: ['ArrowUp'], repeat: true },
	{ id: 'next-key', label: 'The playhead to the key after (of the bone picked, or of any bone)', keys: ['ArrowDown'], repeat: true },
	{ id: 'start', label: 'The playhead to the start of the clip', keys: ['Home'] },
	{ id: 'end', label: 'The playhead to the end of the clip', keys: ['End'] },
	{ id: 'new', label: 'A new animation of the model, named', keys: [] },
	{ id: 'save', label: 'Save the animation as a file of its own', keys: [] },
	{ id: 'in', label: 'The loop’s in point at the playhead', keys: ['KeyI'] },
	{ id: 'out', label: 'The loop’s out point at the playhead', keys: ['KeyO'] },
	{ id: 'clear-loop', label: 'The whole clip again: no loop', keys: command('Shift+KeyX') },
	{ id: 'turn', label: 'The gizmo turns the bone picked (rings)', keys: ['KeyE'] },
	{ id: 'move', label: 'The gizmo moves the bone picked (arrows)', keys: ['KeyW'] },
	{ id: 'pose', label: 'The gizmo on the bone picked, away or back', keys: ['KeyP'] },
	{ id: 'key-pose', label: 'Key every bone as it stands, at the playhead', keys: ['KeyK'] },
	{ id: 'reset-bone', label: 'Put the bone picked back as the file rests it, keyed at the playhead', keys: ['KeyR'] },
	{ id: 'copy-pose', label: 'Copy the pose at the playhead: of the bone picked, or of every bone', keys: command('KeyC') },
	{ id: 'paste-pose', label: 'Paste the pose copied, keyed at the playhead', keys: command('KeyV') },
	{ id: 'mark', label: 'A hit mark (where the blow lands) at the playhead', keys: ['KeyM'] },
	{ id: 'write', label: 'Write the clips changed to the model’s file of clips', keys: [] },
	timelineKey('delete'),
	timelineKey('select-all'),
	timelineKey('deselect'),
	timelineKey('zoom-in'),
	timelineKey('zoom-out'),
	timelineKey('fit')
]

/**
 * The Animation panel's actions (`animation.<what>`), in the list of every key under their own heading: each counts
 * while the keyboard is in the panel, and is the editor's key elsewhere
 *
 * @internal
 */
export const ANIMATION_ACTIONS: readonly EditorAction[] = ANIMATION_KEYS.map(({ id, label, keys, repeat }) => ({
	id: `animation.${id}`,
	label,
	words: 'animation clip keys timeline',
	group: 'The animation',
	when: 'animation',
	default: keys,
	...(repeat && { repeat }),
	run: (editor) => editor.panels.api('animation')?.run(id) ?? false
}))

/** What Model offers: a unit type (`type:<id>`) or a model file (`model:<src>`) */
const TYPE = 'type:'
const MODEL = 'model:'

/** The inspector's tabs */
type InspectorTab = 'bone' | 'marks' | 'clip' | 'files'

/**
 * The Animation panel: a model's clips as keys on a timeline, on a stage of its own
 *
 * @internal
 */
export function AnimationPanel(props: EditorPanelProps) {
	const { editor, panel } = props
	let root!: HTMLDivElement
	const model = createAnimationModel(editor, panel)
	// the panel's keys while the keyboard is in it; the editor's elsewhere (a button of the panel's is its own)
	model.keys(() => !!root?.contains(document.activeElement) && !isTyping())
	const focus = () => root.focus({ preventScroll: true })
	/** How the room is shared between the clips, the stage, the timeline and the inspector, kept with the panel */
	const shares = panel.state<number[]>('shares4', [11, 27, 36, 26])
	/** The inspector's tab, kept with the panel */
	const tab = panel.state<InspectorTab>('tab', 'bone')

	return (
		<div
			ref={root}
			tabindex='0'
			class='flex h-full min-h-0 flex-col bg-panel text-[13px] text-foreground outline-none'
			data-animation-panel
			onPointerDown={(event) => {
				// the keys are the panel's once it is pressed, but in a field; the stage's canvas keeps the keyboard it takes (it is
				// in the panel, so the keys count there too): taking it away blurs the canvas, and Babylon reads a blur as every
				// button let go of, which ended a gizmo's drag the moment it began
				const target = event.target as HTMLElement
				if (!target.closest('input, textarea, [contenteditable], button, [role="combobox"], canvas')) focus()
			}}
		>
			<AnimationBar model={model} editor={editor} />
			<Show when={model.asking()}>
				{(asked) => (
					<form
						class='flex flex-none items-center gap-1.5 border-b border-border px-2 py-1'
						data-animation-ask={asked().what}
						onSubmit={(event) => {
							event.preventDefault()
							model.named(asked().name)
						}}
					>
						<span class={note}>{asked().what === 'new' ? 'Name the new animation' : 'Save it as animations/'}</span>
						<TextField
							size='sm'
							class='w-56'
							value={asked().name}
							onValue={(name) => model.setAsking({ ...asked(), name })}
							placeholder={asked().what === 'new' ? 'walk, wave, bow…' : 'a file name'}
							aria-label={asked().what === 'new' ? 'The new animation’s name' : 'The file’s name'}
							autofocus
							data-animation-ask-name
						/>
						<Show when={asked().what === 'save'}>
							<span class={note}>.anim.glb</span>
						</Show>
						<Button variant='bare' class={`${control} border-accent-line!`} type='submit' tip='Done' data-animation-ask-ok>
							OK
						</Button>
						<Button variant='bare' class={iconButton} onClick={model.cancelAsking} tip='Never mind' aria-label='Cancel'>
							<Icon name='close' size={14} />
						</Button>
					</form>
				)}
			</Show>
			<Show
				when={model.target()}
				fallback={
					<div class='grid gap-1 p-3' data-animation-empty>
						<p>Pick a model in the bar: a unit type (its look), or any model file of the game.</p>
						<p class={note}>
							Then: <b>New</b>, name it · click a bone on the model, drag the rings to turn it (E) or the arrows to move it (W), and a key is made
							where the playhead is · click later on the timeline, pose again · <b>▶</b> plays between the keys · mark the moments the game acts on
							(Hit, Foot, an Effect, a Sound) above the timeline · <b>Save</b> keeps it as an animation of its own. Ctrl+Z undoes.
						</p>
					</div>
				}
			>
				<Splitter.Root
					panels={[
						{ id: 'clips', minSize: 8 },
						{ id: 'stage', minSize: 12 },
						{ id: 'keys', minSize: 24 },
						{ id: 'inspector', minSize: 14 }
					]}
					defaultSize={shares()}
					onResizeEnd={(details) => shares.set(details.size)}
					class='min-h-0 flex-1'
				>
					<Splitter.Panel id='clips' class='flex flex-col overflow-hidden!'>
						<AnimationClips model={model} />
					</Splitter.Panel>
					<Splitter.ResizeTrigger id='clips:stage' aria-label='Share the room between the clips and the stage' />
					<Splitter.Panel id='stage' class='overflow-hidden!'>
						<AnimationStage model={model} editor={editor} panel={panel} />
					</Splitter.Panel>
					<Splitter.ResizeTrigger id='stage:keys' aria-label='Share the room between the stage and the timeline' />
					<Splitter.Panel id='keys' class='overflow-hidden! px-2 pt-1 pb-2'>
						<Show
							when={model.files.open()}
							fallback={
								<KeyframesTimeline
									keys={model.keyframes}
									above={<MarkStrip keys={model.keyframes} effects={model.effects} sounds={model.sounds} />}
								/>
							}
						>
							<AnimationFilesPane files={model.files} clip={model.keyframes.clip} type={() => model.target()?.type} />
						</Show>
					</Splitter.Panel>
					<Splitter.ResizeTrigger id='keys:inspector' aria-label='Share the room between the timeline and the inspector' />
					<Splitter.Panel id='inspector' class='flex flex-col overflow-hidden! border-l border-border'>
						<div class='min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-2' data-animation-inspector>
							<Tabs<InspectorTab>
								value={tab()}
								onValue={(id) => tab.set(id)}
								tabs={[
									{
										id: 'bone',
										label: 'Bone',
										tip: 'The bone picked: its turn and place as numbers, put back, copied, pasted; the whole pose keyed'
									},
									{
										id: 'marks',
										label: `Marks${model.keyframes.def()?.marks?.length ? ` ${model.keyframes.def()!.marks!.length}` : ''}`,
										tip: 'Every mark of the clip: hit, foot, effects, sounds'
									},
									{ id: 'clip', label: 'Clip', tip: 'Length, loop, trimming, easing, the part of the body, blends' },
									{ id: 'files', label: 'Files', tip: 'Write the clips and the look, save or apply a file, import clips' }
								]}
							>
								{(id) => (
									<>
										<Show when={id === 'bone'}>
											<BoneTab model={model} />
										</Show>
										<Show when={id === 'marks'}>
											<MarksTab
												keys={model.keyframes}
												lookChanged={model.lookChanged()}
												canWriteLook={!!model.target()?.type}
												writeLook={() => void model.writeLook()}
											/>
										</Show>
										<Show when={id === 'clip'}>
											<ClipTab keys={model.keyframes} />
										</Show>
										<Show when={id === 'files'}>
											<FilesTab model={model} />
										</Show>
									</>
								)}
							</Tabs>
						</div>
					</Splitter.Panel>
				</Splitter.Root>
			</Show>
		</div>
	)
}

/** Whether the keyboard is in a field: the panel's letter keys are left to it */
const isTyping = () => {
	const active = document.activeElement as HTMLElement | null
	return !!active?.closest('input, textarea, [contenteditable]')
}

const control = `${button} px-2 py-1`
const small = `${button} px-1.5 py-0.5 text-[12px]`

/** The bar along the top: the model, New, the transport, Undo and Redo, the look changed, Save */
function AnimationBar(props: { model: AnimationModel; editor: EditorPanelProps['editor'] }) {
	const { model, editor } = props
	const k = model.keyframes
	// what it can be previewed on: a unit type's look, or a model of the scenery (any model file the project lists)
	const scenery = createDoodadModels(() => editor)
	const options = createMemo((): SearchOption[] => {
		const looks = editor.view.units.looks
		return [
			...model.units().map((unit) => ({
				value: `${TYPE}${unit.id}`,
				label: unit.name,
				detail: unit.kind === 'building' ? 'Building' : 'Unit',
				words: `${unit.id} ${looks[unit.id]?.model?.src ?? ''}`
			})),
			...scenery()
				.filter((src) => !model.typeOf(src))
				.map((src) => ({ value: `${MODEL}${src}`, label: src, detail: 'Model' }))
		]
	})
	const value = () => {
		const on = model.target()
		return on ? (on.type ? `${TYPE}${on.type}` : `${MODEL}${on.src}`) : undefined
	}
	const keyTip = (words: string, action: string) => {
		editor.changes.of('registries')
		const key = editor.keys.key(`animation.${action}`)
		return key ? `${words} (${key})` : words
	}
	const run = (action: string) => model.run(action, true)
	const noClip = () => !k.clip()
	return (
		<div class='flex flex-none items-center gap-1 overflow-hidden border-b border-border px-2 py-1 whitespace-nowrap' data-animation-bar>
			<span class={note}>Model</span>
			<SearchSelect
				size='sm'
				class='w-[170px] flex-none'
				value={value()}
				none='A unit type or a model file'
				onValue={(picked) => {
					if (!picked) return
					if (picked.startsWith(TYPE)) void model.previewOn({ type: picked.slice(TYPE.length) })
					else if (picked.startsWith(MODEL)) void model.previewOn({ src: picked.slice(MODEL.length) })
				}}
				options={options()}
				aria-label='Model'
				data-tip='The model to animate: a unit type’s look, or any model file of the game. Type to find one'
			/>
			<Button
				variant='bare'
				class={`${control} flex flex-none items-center gap-1`}
				disabled={!model.target()}
				onClick={model.newAnimation}
				tip={keyTip('A new animation of this model, from the pose it holds now: name it, then click a bone and pose it', 'new')}
				data-animation-new
			>
				<Icon name='add' size={14} />
				New
			</Button>
			<span class='mx-1 h-4 w-px flex-none bg-border' />
			<Button
				variant='bare'
				class={iconButton}
				disabled={noClip()}
				onClick={() => run('start')}
				tip={keyTip('To the start', 'start')}
				aria-label='To the start'
			>
				<Icon name='to-start' size={15} />
			</Button>
			<Button
				variant='bare'
				class={iconButton}
				disabled={noClip()}
				onClick={() => run('prev-key')}
				tip={keyTip('To the key before: of the bone picked, or of any bone', 'prev-key')}
				aria-label='To the key before'
				data-animation-prev-key
			>
				<Icon name='step-back' size={15} />
			</Button>
			<Button
				variant='bare'
				class={iconButton}
				disabled={!k.clip() || !k.length()}
				onClick={() => (k.playing() ? k.pause() : k.play())}
				tip={keyTip(k.playing() ? 'Hold it where it is' : 'Play the animation between its keys (the loop alone where one is set)', 'play')}
				aria-label={k.playing() ? 'Hold it' : 'Play'}
				data-animation-play
			>
				<Icon name={k.playing() ? 'pause' : 'play'} size={16} />
			</Button>
			<Button
				variant='bare'
				class={iconButton}
				disabled={noClip()}
				onClick={() => run('next-key')}
				tip={keyTip('To the key after: of the bone picked, or of any bone', 'next-key')}
				aria-label='To the key after'
				data-animation-next-key
			>
				<Icon name='step' size={15} />
			</Button>
			<span
				class={`${note} min-w-[88px] font-mono tabular-nums`}
				data-tip='Where the playhead is, and how long the animation lasts: to its last key'
				data-animation-time
			>
				{formatTime(k.playhead(), 60)} · {k.length().toFixed(2)} s
			</span>
			<span class='min-w-2 flex-1' />
			<Show when={model.message()}>
				<span class={`${note} min-w-0 max-w-[40%] shrink truncate`} title={model.message()} data-animation-message>
					{model.message()}
				</span>
			</Show>
			<Show when={model.lookChanged() && model.target()?.type}>
				<Button
					variant='bare'
					class={cn(small, chosen, 'flex-none')}
					onClick={() => void model.writeLook()}
					tip='Marks, loops or blends changed here: write them into looks.json for this unit type, so the game uses them'
					data-animation-look-changed
				>
					Write the look •
				</Button>
			</Show>
			<Button
				variant='bare'
				class={iconButton}
				onClick={() => editor.undo()}
				tip='Undo the last change, here or on the map (Ctrl+Z)'
				aria-label='Undo'
				data-animation-undo
			>
				<Icon name='undo' size={16} />
			</Button>
			<Button variant='bare' class={iconButton} onClick={() => editor.redo()} tip='Redo (Ctrl+Shift+Z)' aria-label='Redo' data-animation-redo>
				<Icon name='redo' size={16} />
			</Button>
			<Button
				variant='bare'
				class={`${control} flex flex-none items-center gap-1 border-accent-line!`}
				disabled={!k.clip()}
				onClick={() => void model.save()}
				tip={keyTip(
					'Save this animation as a file of its own (animations/<name>.anim.glb) that any model can play; the first time asks its name',
					'save'
				)}
				data-animation-save
			>
				<Icon name='save' size={14} />
				Save
			</Button>
		</div>
	)
}

/** The model's clips, one picked; • on one changed and not yet saved or written */
function AnimationClips(props: { model: AnimationModel }) {
	const k = props.model.keyframes
	return (
		<div class='flex min-h-0 flex-col' data-animation-clips>
			<p
				class={`${note} px-2 pt-1 pb-0.5`}
				data-tip='The model’s animations: the file’s own, its file of clips’, and those made here. Click one to edit it'
			>
				Clips
			</p>
			<div class='min-h-0 flex-1 overflow-y-auto px-1 pb-1'>
				<Show
					when={k.clipNames().length}
					fallback={<p class={`${note} px-1`}>{props.model.loading() ? 'Loading…' : 'No animation yet: press New'}</p>}
				>
					<For each={k.clipNames()}>
						{(name) => (
							<button
								type='button'
								// the one picked in view, as it is picked from elsewhere (Set up as a unit's link, the panel made anew)
								ref={(el) => createEffect(() => k.clip() === name && el.scrollIntoView({ block: 'nearest' }))}
								class={cn('flex w-full items-center gap-1 rounded-panel px-1.5 py-0.5 text-left text-[12px] hover:bg-panel-raised', {
									'bg-accent-soft text-accent': k.clip() === name
								})}
								onClick={() => props.model.pickClip(name)}
								data-tip={`${name}: its keys on the timeline, the model posed as it says`}
								data-animation-clip={name}
								data-picked={k.clip() === name || undefined}
							>
								<span class='min-w-0 flex-1 truncate'>{name}</span>
								<Show when={props.model.model()?.clips?.[name]?.marks?.length}>
									<span class={note} title='Marks on this clip'>
										◆{props.model.model()!.clips![name].marks!.length}
									</span>
								</Show>
								<Show when={name in k.edits()}>
									<span title='Changed here, not yet saved or written'>•</span>
								</Show>
							</button>
						)}
					</For>
				</Show>
			</div>
		</div>
	)
}

/** The stage: the model on a canvas of its own with its skeleton over it, its bones picked by a click, the gizmo on the one picked, its tools over it */
function AnimationStage(props: { model: AnimationModel; editor: EditorPanelProps['editor']; panel: EditorPanelProps['panel'] }) {
	const { model, panel } = props
	const k = model.keyframes
	let canvas!: HTMLCanvasElement
	onMount(() => {
		let gone = false
		let resized: ResizeObserver | undefined
		let stage: ModelStage | undefined
		void makeModelStage(props.editor, canvas, { onDemand: true, wheel: 'zooms' }, () => gone).then(async (stageMade) => {
			if (!stageMade) return
			stage = stageMade.stage
			stage.setGuides(false)
			stage.suspend(!panel.shown())
			showForTests('animationStage', stage)
			resized = new ResizeObserver(() => {
				stageMade.resize()
				stage?.invalidate()
			})
			resized.observe(canvas)
			await model.attach(stage)
		})
		onCleanup(() => {
			gone = true
			resized?.disconnect()
			showForTests('animationStage', undefined, stage)
			stage?.dispose()
		})
	})
	const hint = () => {
		if (!k.clip()) return 'Press New to make an animation of this model'
		const bone = model.bone()
		if (!bone) return 'Click a bone on the model to pose it. Drag elsewhere to turn the view, wheel to come closer'
		if (!k.posing()) return `${bone} picked, the gizmo put away: P brings it back`
		return `Drag the ${k.how() === 'turn' ? 'rings to turn' : 'arrows to move'} ${bone}: a key is made at ${formatTime(k.playhead(), 60)}`
	}
	const tool = (how: 'turn' | 'move', label: string, key: string) => (
		<Button
			variant='bare'
			class={cn(small, 'bg-[#000a]', { [chosen]: k.posing() && k.how() === how })}
			disabled={!model.bone() || !k.clip()}
			onClick={() => model.run(how, true)}
			tip={`${how === 'turn' ? 'Turn the bone picked: drag the rings' : 'Move the bone picked: drag the arrows'} (${key})`}
			aria-pressed={k.posing() && k.how() === how}
			data-animation-how={how}
		>
			{label} <span class='opacity-60'>{key}</span>
		</Button>
	)
	return (
		<div class='relative h-full min-h-0 bg-black' data-animation-frame>
			<canvas ref={canvas} class='block size-full outline-none' data-animation-stage />
			<Show when={k.clip()}>
				<div class='absolute top-1 left-1 flex flex-wrap items-center gap-1' data-animation-tools>
					{tool('turn', 'Turn', 'E')}
					{tool('move', 'Move', 'W')}
					<Button
						variant='bare'
						class={cn(small, 'bg-[#000a]')}
						onClick={() => model.run('key-pose', true)}
						tip='Key every bone as it stands, at the playhead (K)'
						data-animation-key-pose
					>
						Key pose <span class='opacity-60'>K</span>
					</Button>
				</div>
			</Show>
			<Show when={model.bone()}>
				<span
					class='absolute top-1 right-1 flex items-center gap-0.5 rounded-panel bg-accent-soft px-1.5 text-[12px] text-accent'
					data-animation-bone-name
				>
					<span data-tip='The bone picked. Click another bone on the model to pick that one'>{model.bone()}</span>
					<Button
						variant='bare'
						class={`${iconButton} size-4!`}
						onClick={() => model.markBone(undefined)}
						tip='Let the bone go: no gizmo'
						aria-label='Let the bone go'
					>
						<Icon name='close' size={12} />
					</Button>
				</span>
			</Show>
			<p class={`${note} pointer-events-none absolute right-2 bottom-1 left-2 truncate bg-[#0008] px-1.5`} data-animation-hint>
				{hint()}
			</p>
		</div>
	)
}

/** Three numbers in a row, x y z, each keyed as it is typed */
function Triple(props: { label: string; values: readonly number[]; step: number; tip: string; onValue: (values: number[]) => void; testId: string }) {
	return (
		<div class='flex items-center gap-1' data-animation-triple={props.testId}>
			<span class={`${note} w-[44px] flex-none`} data-tip={props.tip}>
				{props.label}
			</span>
			<For each={['x', 'y', 'z']}>
				{(axis, index) => (
					<NumberField
						size='sm'
						value={props.values[index()]}
						step={props.step}
						onValue={(value) => {
							const next = [...props.values]
							next[index()] = value
							props.onValue(next)
						}}
						aria-label={`${props.label} ${axis}`}
						class='min-w-0 flex-1'
					/>
				)}
			</For>
		</div>
	)
}

/** The inspector's Bone tab: the bone picked, by name; how the gizmo poses it; its turn and place as numbers; keyed, put back, copied, pasted */
function BoneTab(props: { model: AnimationModel }) {
	const { model } = props
	const k = model.keyframes
	const pose = createMemo(() => {
		const bone = model.bone()
		// (read so the numbers follow the playhead and the keys)
		k.playhead()
		k.keyed()
		return bone ? k.poseAt(bone) : undefined
	})
	const round = (values: readonly number[]) => values.map((value) => Math.round(value * 1000) / 1000)
	return (
		<div class='grid gap-2.5 text-[12px]' data-animation-bone-tab>
			<Section title='Bone' tip='Click a bone on the model, or pick one by its name'>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value={model.bone() ?? ''}
					none='None picked'
					options={model.bones().map((bone) => ({ value: bone.name, label: bone.name }))}
					onValue={(name) => model.markBone(name || undefined)}
					aria-label='A bone, by its name'
					data-tip='Pick a bone by its name instead of clicking it on the model: its own lane of keys, and the gizmo'
				/>
			</Section>
			<Show
				when={model.bone()}
				fallback={
					<p class={note} data-animation-no-bone>
						Click a bone on the model (or pick one above) to pose it, with the gizmo or by numbers.
					</p>
				}
			>
				{(bone) => (
					<>
						<Section title='The gizmo' tip='What dragging the gizmo on the stage does to the bone'>
							<Button
								variant='bare'
								class={cn(small, { [chosen]: k.posing() && k.how() === 'turn' })}
								disabled={!k.clip()}
								onClick={() => model.run('turn', true)}
								tip='Drag the rings to turn the bone (E)'
								data-animation-gizmo='turn'
							>
								Turn (E)
							</Button>
							<Button
								variant='bare'
								class={cn(small, { [chosen]: k.posing() && k.how() === 'move' })}
								disabled={!k.clip()}
								onClick={() => model.run('move', true)}
								tip='Drag the arrows to move the bone (W)'
								data-animation-gizmo='move'
							>
								Move (W)
							</Button>
							<Button
								variant='bare'
								class={cn(small, { [chosen]: !k.posing() })}
								disabled={!k.clip()}
								onClick={() => k.setPosing(!k.posing())}
								tip='Put the gizmo away, to see the model clean, or back (P)'
								data-animation-pose
							>
								Hide
							</Button>
						</Section>
						<Show when={k.clip() ? pose() : undefined}>
							{(now) => (
								<div class='grid gap-1'>
									<p class={heading}>
										At {formatTime(k.playhead(), 60)}{' '}
										<span class={cn('normal-case', k.keyedHere(bone()) ? 'text-accent' : 'text-faint-foreground')} data-animation-keyed-here>
											{k.keyedHere(bone()) ? '◆ keyed here' : '◇ not keyed here'}
										</span>
									</p>
									<Triple
										label='Turn °'
										values={degreesOf(now().rotation)}
										step={1}
										tip='The bone’s turn about its own x, y and z, in degrees: typing keys it at the playhead'
										onValue={(degrees) => k.keyBone(bone(), { rotation: rotationOf(degrees) }, `Turn ${bone()}`)}
										testId='turn'
									/>
									<Triple
										label='Place'
										values={round(now().translation)}
										step={0.01}
										tip='The bone’s place in its parent’s frame: typing keys it at the playhead'
										onValue={(place) => k.keyBone(bone(), { translation: place }, `Move ${bone()}`)}
										testId='place'
									/>
								</div>
							)}
						</Show>
						<Section title='This bone' tip='At the playhead'>
							<Button
								variant='bare'
								class={small}
								disabled={!k.clip()}
								onClick={() => {
									const now = pose()
									if (now) k.keyBone(bone(), { rotation: now.rotation }, `Key ${bone()}`)
								}}
								tip='Key the bone as it stands now, at the playhead'
								data-animation-key-bone
							>
								Key it
							</Button>
							<Button
								variant='bare'
								class={small}
								disabled={!k.keyedHere(bone())}
								onClick={() => k.removeKeyHere(bone())}
								tip='Take away this bone’s key at the playhead'
								data-animation-unkey-bone
							>
								Remove its key
							</Button>
							<Button
								variant='bare'
								class={small}
								disabled={!k.clip()}
								onClick={() => k.resetBone(bone())}
								tip='Put the bone back as the model rests it, keyed at the playhead (R)'
								data-animation-reset-bone
							>
								Put back
							</Button>
							<Button
								variant='bare'
								class={small}
								disabled={!k.clip()}
								onClick={() => k.copyPose(bone())}
								tip='Copy this bone’s pose at the playhead (Ctrl+C)'
							>
								Copy
							</Button>
							<Button
								variant='bare'
								class={small}
								disabled={!k.clip() || !k.copied()}
								onClick={() => k.pastePose()}
								tip={
									k.copied()?.bone ? `Paste ${k.copied()!.bone}’s pose at the playhead (Ctrl+V)` : 'Paste the pose copied at the playhead (Ctrl+V)'
								}
							>
								Paste
							</Button>
						</Section>
					</>
				)}
			</Show>
			<Section title='The whole pose' tip='Every bone, at the playhead'>
				<Button variant='bare' class={small} disabled={!k.clip()} onClick={() => k.keyPose()} tip='Key every bone as it stands, at the playhead (K)'>
					Key every bone
				</Button>
				<Button
					variant='bare'
					class={small}
					disabled={!k.keyedHere()}
					onClick={() => k.removeKeyHere()}
					tip='Take away every bone’s key at the playhead'
				>
					Remove keys here
				</Button>
				<Button variant='bare' class={small} disabled={!k.clip()} onClick={() => k.copyPose()} tip='Copy every bone’s pose at the playhead'>
					Copy pose
				</Button>
			</Section>
		</div>
	)
}

/** The inspector's Files tab: the model's files (write the clips, write the look, save or apply a file, import clips, revert) */
function FilesTab(props: { model: AnimationModel }) {
	const { model } = props
	const k = model.keyframes
	const row = (button: () => JSX.Element, words: string) => (
		<div class='grid gap-0.5'>
			{button()}
			<p class={note}>{words}</p>
		</div>
	)
	return (
		<div class='grid gap-2.5 text-[12px]' data-animation-files-row>
			{row(
				() => (
					<Button
						variant='bare'
						class={small}
						disabled={!model.target()}
						onClick={() => void model.save()}
						tip='Save this animation as a file of its own (animations/<name>.anim.glb)'
					>
						Save as an animation file
					</Button>
				),
				'The clip picked as animations/<name>.anim.glb, which any model can play. The bar’s Save does the same.'
			)}
			{row(
				() => (
					<Button
						variant='bare'
						class={small}
						disabled={k.working() || !Object.keys(k.edits()).length}
						onClick={() => void k.write()}
						tip='Write every clip changed here (• in the list) into the model’s own file of clips beside it (<model>.clips.glb)'
						data-animation-write
					>
						Write the clips into the model
					</Button>
				),
				'Every clip changed here (• in the list) into <model>.clips.glb beside the model, so the model has them.'
			)}
			{row(
				() => (
					<Button
						variant='bare'
						class={cn(small, { [chosen]: model.lookChanged() })}
						disabled={!model.target()?.type}
						onClick={() => void model.writeLook()}
						tip='Write the marks, loops, blends and the file of clips into looks.json for the unit type this model is'
						data-animation-write-look
					>
						Write the look{model.lookChanged() ? ' •' : ''}
					</Button>
				),
				model.target()?.type
					? 'Marks, loops and blends belong to the unit’s look: written into looks.json.'
					: 'Marks, loops and blends belong to a unit type’s look: pick a unit type under Model to write them.'
			)}
			{row(
				() => (
					<Button
						variant='bare'
						class={cn(small, { [chosen]: model.files.open() })}
						disabled={!model.target()}
						onClick={() => void model.files.toggle(!model.files.open())}
						tip='Save every clip as a file, or apply an animation file to this model, with a table of bones where the names differ'
						data-animation-files-open
					>
						Save or apply a file…
					</Button>
				),
				'Apply an animation file of the game (made here or brought in) to this model, matching bones by name.'
			)}
			<Show when={model.canImport()}>
				{row(
					() => (
						<Button
							variant='bare'
							class={small}
							disabled={!model.target()}
							onClick={model.importClips}
							tip='Bring clips in from a GLB or an FBX (Mixamo): opens Model Setup’s Clips tab, with its table of bones'
							data-animation-import
						>
							Import clips (GLB, FBX)…
						</Button>
					),
					'From another file, such as a Mixamo download: opens Model Setup › Clips › Import clips. An FBX needs fbx2gltf on this machine (npm i -g fbx2gltf).'
				)}
			</Show>
			{row(
				() => (
					<Button
						variant='bare'
						class={small}
						disabled={!k.dirty()}
						onClick={k.revert}
						tip='Give up every change to this clip: as the file has it (Ctrl+Z brings them back)'
						data-animation-revert
					>
						Revert this clip
					</Button>
				),
				'Back to the clip as the file has it. Ctrl+Z brings the changes back.'
			)}
		</div>
	)
}
