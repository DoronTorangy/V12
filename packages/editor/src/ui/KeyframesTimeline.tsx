import { createSignal, For, type JSX, Show } from 'solid-js'
import { type KeyframesModel, MARK_KINDS, markKind } from '#editor/editor/keyframes'
import { button, chosen, field, heading, note } from '#editor/ui/looks'
import { formatTime } from '@v12-engine/client/common'
import { Button, cn, NumberField, SearchSelect, Select, TextField, Timeline } from '@v12-engine/client/kit'
import { Icon } from './icons'

/*
 * The Animation panel's timeline and the parts of its inspector that are the keys' (E2E plan AN2, moved into the panel
 * by AN4, laid out again by AN8): above the timeline a row that marks the playhead (Hit, Foot, an Effect, a Sound, a word
 * of your own), each kind in its colour; the timeline with its lanes named at the left (the marks on the ruler, every
 * bone's keys, the bone picked); and the inspector's Marks tab (every mark listed: its kind, name, time, go to it, take
 * it away; what each kind does; the attack's blow) and Clip tab (length, loop, trim, easing, the part of the body,
 * a clip of the pose held, the blends). What it does is the keys' model (`createKeyframes`)
 */

const small = `${button} px-1.5 py-0.5 text-[12px]`
/** The width of the lanes' names at the left of the timeline */
const NAMES = 84
const RULER = 28
const ROW = 26

/** A dot in a mark kind's colour */
function Dot(props: { color: string; class?: string }) {
	return <span class={cn('inline-block size-2 flex-none rounded-full', props.class)} style={{ background: props.color }} />
}

/**
 * The row that marks the playhead: the blow, a footstep, one of the game's effects or sounds, a word of your own
 *
 * @internal
 */
export function MarkStrip(props: { keys: KeyframesModel; effects: () => readonly string[]; sounds: () => readonly string[] }) {
	const k = props.keys
	const [custom, setCustom] = createSignal<string>()
	const disabled = () => !k.clip()
	const kindButton = (name: 'hit' | 'foot') => (
		<Button
			variant='bare'
			class={cn(small, 'flex items-center gap-1')}
			disabled={disabled()}
			onClick={() => k.markHere(name)}
			tip={`${MARK_KINDS[name].does}${name === 'hit' ? ' (M)' : ''}`}
			data-animation-mark-add={name}
		>
			<Dot color={MARK_KINDS[name].color} />
			{MARK_KINDS[name].label}
		</Button>
	)
	return (
		<div class='flex flex-none flex-wrap items-center gap-1 text-[12px]' data-animation-mark-strip>
			<span class={note} data-tip='A mark is a moment of the clip the game acts on as the animation reaches it'>
				Mark at {formatTime(k.playhead(), 60)}
			</span>
			{kindButton('hit')}
			{kindButton('foot')}
			<span class='flex items-center gap-1' data-animation-mark-fx>
				<Dot color={MARK_KINDS.fx.color} />
				<SearchSelect
					size='sm'
					class='w-[104px]'
					value={undefined}
					placeholder='Effect…'
					free='a new effect name'
					options={props.effects().map((name) => ({ value: name, label: name }))}
					onValue={(name) => name && k.markHere(`fx:${name}`)}
					aria-label='Mark an effect at the playhead'
					data-tip={`${MARK_KINDS.fx.does}: pick one of the game’s effects, or type a name`}
				/>
			</span>
			<span class='flex items-center gap-1' data-animation-mark-sound>
				<Dot color={MARK_KINDS.sound.color} />
				<SearchSelect
					size='sm'
					class='w-[104px]'
					value={undefined}
					placeholder='Sound…'
					free='a new sound name'
					options={props.sounds().map((name) => ({ value: name, label: name }))}
					onValue={(name) => name && k.markHere(`sound:${name}`)}
					aria-label='Mark a sound at the playhead'
					data-tip={`${MARK_KINDS.sound.does}: pick one of the game’s sounds, or type a name`}
				/>
			</span>
			<Show
				when={custom() !== undefined}
				fallback={
					<Button
						variant='bare'
						class={cn(small, 'flex items-center gap-1')}
						disabled={disabled()}
						onClick={() => setCustom('')}
						tip={MARK_KINDS.other.does}
						data-animation-mark-add='other'
					>
						<Dot color={MARK_KINDS.other.color} />
						Custom…
					</Button>
				}
			>
				<TextField
					variant='bare'
					class={`${field} w-[110px] cursor-text`}
					value={custom()}
					placeholder='a name, then ↵'
					aria-label='A mark of your own'
					autofocus
					onInput={(event) => setCustom(event.currentTarget.value)}
					onKeyDown={(event) => {
						if (event.key === 'Escape') setCustom(undefined)
						if (event.key !== 'Enter') return
						if (custom()?.trim()) k.markHere(custom()!.trim())
						setCustom(undefined)
					}}
					onBlur={() => setCustom(undefined)}
					data-animation-mark-custom
				/>
			</Show>
		</div>
	)
}

/**
 * The timeline of the Animation panel: its lanes named at the left, the marks on the ruler in their kinds' colours
 *
 * @internal
 */
export function KeyframesTimeline(props: { keys: KeyframesModel; above?: JSX.Element }) {
	const k = props.keys
	const names = () =>
		k
			.lanes()
			.map((lane) =>
				lane.id === 'all'
					? { name: 'All bones', tip: 'Every key of the clip, of any bone: drag to move the whole pose in time' }
					: { name: lane.id.slice(5), tip: `The keys of ${lane.id.slice(5)}, the bone picked` }
			)
	return (
		<div class='flex h-full min-h-0 flex-col gap-1 overflow-hidden' data-animation-keys>
			<Show when={k.problem()}>
				<p data-animation-problem>{k.problem()}</p>
			</Show>
			{props.above}
			<div class='min-h-0 flex-1' data-animation-timeline>
				<Show
					when={k.clip()}
					fallback={
						<p class={note}>
							{k.clipNames().length
								? 'Pick a clip at the left, or press New for a new animation: its keys go here'
								: 'Press New for a new animation: its keys go here, one wherever you pose a bone'}
						</p>
					}
				>
					<div class='flex h-full min-h-0'>
						<div class='flex-none overflow-hidden border-r border-border text-[11px]' style={{ width: `${NAMES}px` }} data-animation-lane-names>
							<div
								class='flex items-center px-1.5 text-faint-foreground'
								style={{ height: `${RULER}px` }}
								data-tip='The ruler: click to put the playhead there. The marks sit on it in their colours: drag one to move it'
							>
								Marks
							</div>
							<For each={names()}>
								{(lane) => (
									<div class='flex items-center truncate px-1.5' style={{ height: `${ROW}px` }} data-tip={lane.tip}>
										<span class='truncate'>{lane.name}</span>
									</div>
								)}
							</For>
						</div>
						<div class='min-w-0 flex-1'>
							<Timeline
								lanes={k.lanes()}
								span={k.span()}
								pps={k.pps()}
								fps={60}
								playhead={k.playhead()}
								markers={k.markers()}
								inOut={k.inOut()}
								selection={k.selection()}
								onEdit={k.edit}
								onZoom={(pps) => k.setZoom(pps)}
								onView={k.setView}
								rowHeight={ROW}
								rulerHeight={RULER}
								rulerTip='Click to put the playhead here, past the end too: the next pose is keyed where it is. Drag a mark to move it; the wheel zooms'
								markerTip={(marker) => `${marker.name} at ${formatTime(marker.at, 60)}: ${MARK_KINDS[markKind(marker.name)].does}. Drag to move it`}
								inOutTip={() => 'The part of the clip that is looped'}
							/>
						</div>
					</div>
				</Show>
			</div>
		</div>
	)
}

/**
 * The inspector's Marks tab: what each kind does, every mark of the clip listed (its name, its time, go to it, take it
 * away), and where the look keeps them
 *
 * @internal
 */
export function MarksTab(props: { keys: KeyframesModel; lookChanged: boolean; canWriteLook: boolean; writeLook: () => void }) {
	const k = props.keys
	const marks = () => k.def()?.marks ?? []
	const hit = () => marks().find((mark) => mark.name === 'hit')
	const picked = (index: number) => k.selection().markers.includes(index)
	return (
		<div class='grid gap-2 text-[12px]' data-animation-marks>
			<Show when={k.clip()} fallback={<p class={note}>Pick a clip to mark it</p>}>
				<Show when={!marks().length}>
					<p class={note}>
						No marks yet. Put the playhead where something happens, then press a kind above the timeline (Hit, Foot, Effect, Sound or Custom).
					</p>
				</Show>
				<div class='grid gap-0.5' data-animation-mark-list>
					<For each={marks()}>
						{(mark, index) => (
							<div class={cn('grid gap-0.5 rounded-panel px-1 py-1', { 'bg-accent-soft': picked(index()) })} data-animation-mark-row={mark.name}>
								<div class='flex min-w-0 items-center gap-1'>
									<Dot color={MARK_KINDS[markKind(mark.name)].color} />
									<TextField
										variant='bare'
										class={`${field} min-w-0 flex-1 cursor-text py-0.5!`}
										value={mark.name}
										aria-label='The mark’s name'
										data-tip={MARK_KINDS[markKind(mark.name)].does}
										onChange={(event) => k.renameMark(index(), event.currentTarget.value)}
										data-animation-mark-name
									/>
									<Button
										variant='bare'
										class={`${small} flex-none px-1!`}
										onClick={() => {
											k.seek(mark.at * k.length())
											k.setSelection({ items: [], markers: [index()] })
										}}
										tip='The playhead to it'
										aria-label='Go to the mark'
									>
										<Icon name='locate' size={12} />
									</Button>
									<Button
										variant='bare'
										class={`${small} flex-none px-1!`}
										onClick={() => k.removeMark(index())}
										tip='Take the mark away'
										aria-label='Remove the mark'
									>
										<Icon name='close' size={12} />
									</Button>
								</div>
								<div class='flex items-center gap-1 pl-3'>
									<NumberField
										size='sm'
										value={Math.round(mark.at * k.length() * 100) / 100}
										min={0}
										max={Math.max(k.length(), 0.01)}
										step={0.01}
										onValue={(seconds) => k.moveMark(index(), seconds)}
										aria-label='Seconds into the clip'
										class='w-[72px]'
									/>
									<span
										class={note}
										data-tip='Where it is, as a share of the clip: what the look keeps, so it stays in place as the clip is fitted to an attack'
									>
										s · {Math.round(mark.at * 100)}% of the clip
									</span>
								</div>
							</div>
						)}
					</For>
				</div>
				<Show when={hit()}>
					{(blow) => (
						<p class={note} data-animation-hit-note>
							The blow lands at {Math.round(blow().at * 100)}% ({formatTime(blow().at * k.length(), 60)}). In the game this clip is stretched so the
							blow lands on the attack’s <code>damagePoint</code>. Model view › Attack › <b>From the clip</b> sets the damage point from it.
						</p>
					)}
				</Show>
				<Show when={props.canWriteLook}>
					<div class='grid gap-1'>
						<span class={note}>
							{props.lookChanged ? 'Marks changed: the unit’s look keeps them once written.' : 'Marks are kept in the unit’s look (looks.json).'}
						</span>
						<Button
							variant='bare'
							class={cn(small, 'justify-self-start', { [chosen]: props.lookChanged })}
							onClick={props.writeLook}
							tip='Write the marks, loops and blends into looks.json for this unit type'
							data-animation-marks-write
						>
							Write the look
						</Button>
					</div>
				</Show>
			</Show>
			<div class='grid gap-0.5 border-t border-border pt-1.5'>
				<p class={heading}>What each kind does</p>
				<For each={Object.values(MARK_KINDS)}>
					{(kind) => (
						<p class='flex items-start gap-1.5'>
							<Dot color={kind.color} class='mt-1' />
							<span>
								<b>{kind.label}</b> <span class={note}>{kind.does}</span>
							</span>
						</p>
					)}
				</For>
			</div>
		</div>
	)
}

/**
 * The inspector's Clip tab: the length, the loop, trimming, how keys ease, the part of the body, a clip of the pose held,
 * the blends
 *
 * @internal
 */
export function ClipTab(props: { keys: KeyframesModel }) {
	const k = props.keys
	const picked = () => k.selection()
	return (
		<div class='grid gap-2.5 text-[12px]' data-animation-clip-tab>
			<Show when={k.clip()} fallback={<p class={note}>Pick a clip</p>}>
				<Section title='Length' tip='How long the clip lasts: typing another length moves every key in step'>
					<NumberField
						size='sm'
						value={Math.round(k.length() * 100) / 100}
						min={0.05}
						step={0.1}
						onValue={(seconds) => k.retime(seconds)}
						aria-label='Seconds the clip lasts'
						class='w-[80px]'
						data-animation-retime
					/>
					<span class={note}>s, every key moved in step</span>
				</Section>
				<Section title='Loop' tip='The part of the clip played over and over in the game (an idle, a walk); the whole clip where none is set'>
					<Button variant='bare' class={small} onClick={() => k.setLoop('from')} tip='The loop starts where the playhead is (I)' data-animation-in>
						In here
					</Button>
					<Button variant='bare' class={small} onClick={() => k.setLoop('to')} tip='The loop ends where the playhead is (O)' data-animation-out>
						Out here
					</Button>
					<Button
						variant='bare'
						class={small}
						disabled={!k.def()?.loop}
						onClick={k.clearLoop}
						tip='No loop: the whole clip plays'
						data-animation-loop-clear
					>
						Whole clip
					</Button>
					<Button
						variant='bare'
						class={small}
						disabled={!k.def()?.loop}
						onClick={k.trim}
						tip='Cut the clip down to its in and out: what is outside goes, the marks with it'
						data-animation-trim
					>
						Trim to it
					</Button>
				</Section>
				<Section title='Between keys' tip='How the bones go from one key to the next: of the bones whose keys are selected, or every bone'>
					<For
						each={
							[
								['linear', 'Straight', 'The bones go at one speed from key to key'],
								['hold', 'Held', 'The bones hold each key until the next, then jump'],
								['smooth', 'Eased', 'The bones slow into each key and out of it']
							] as const
						}
					>
						{([ease, label, tip]) => (
							<Button
								variant='bare'
								class={small}
								onClick={() => k.ease(ease)}
								tip={`${tip}: the bones selected, every bone with none`}
								data-animation-ease={ease}
							>
								{label}
							</Button>
						)}
					</For>
					<Button
						variant='bare'
						class={small}
						disabled={!picked().items.length && !picked().markers.length}
						onClick={k.removeSelected}
						tip='Take away the keys and marks selected on the timeline (Delete)'
						data-animation-remove
					>
						Remove selected
					</Button>
				</Section>
				<AnimationMask keys={k} />
				<Section title='A clip of this pose' tip='A new clip that holds the pose on the stage for a second: a still, to start another animation from'>
					<TextField
						variant='bare'
						class={`${field} w-[150px] cursor-text`}
						placeholder='A name, then ↵'
						aria-label='The held clip’s name'
						data-tip='Name it and press Enter: a clip of one second holding the pose on the stage'
						onKeyDown={(event) => {
							if (event.key !== 'Enter') return
							k.newFromPose(event.currentTarget.value)
							event.currentTarget.value = ''
						}}
						data-animation-new-pose
					/>
				</Section>
			</Show>
			<AnimationBlends keys={k} />
		</div>
	)
}

/** A titled group of a tab */
export function Section(props: { title: string; tip?: string; children: JSX.Element }) {
	return (
		<div class='grid gap-1'>
			<p class={heading} data-tip={props.tip}>
				{props.title}
			</p>
			<div class='flex flex-wrap items-center gap-1'>{props.children}</div>
		</div>
	)
}

/** What the mask offers: the whole body, a part, or bones by name */
const MASK_KINDS = [
	{ value: 'whole', label: 'Whole body' },
	{ value: 'upper', label: 'Upper body' },
	{ value: 'lower', label: 'Lower body' },
	{ value: 'bones', label: 'Bones…' }
]

/**
 * The part of the body the clip plays on (`ClipDef.mask`): the whole of it, the upper body (the spine and what hangs from
 * it: a swing over a walk), the lower, or bones by name, each with what hangs from it; and a preview of the clip layered
 * over the walk, as a game plays it
 */
function AnimationMask(props: { keys: KeyframesModel }) {
	const k = props.keys
	const kind = () => {
		const mask = k.mask()
		return !mask ? 'whole' : Array.isArray(mask) ? 'bones' : mask
	}
	const bones = () => {
		const mask = k.mask()
		return Array.isArray(mask) ? mask : []
	}
	return (
		<div data-animation-mask-row>
			<Section
				title='Plays on'
				tip='The part of the body the clip plays on, the rest left to what the unit keeps doing: an attack on the upper body plays over the walk, and the legs keep walking'
			>
				<Select
					size='sm'
					wide={false}
					class='w-[112px]'
					value={kind()}
					options={MASK_KINDS}
					onValue={(picked) =>
						k.setMask(
							picked === 'whole'
								? undefined
								: picked === 'bones'
									? bones().length
										? bones()
										: [k.pickedBone() ?? 'Spine']
									: (picked as 'upper' | 'lower')
						)
					}
					aria-label='The part of the body the clip plays on'
					data-tip='Whole body: as the clip was made. Upper body: the spine and everything on it (arms, head, what the hands hold). Lower body: the hips and legs. Bones…: named ones, each with what hangs from it'
				/>
				<Button
					variant='bare'
					class={cn(small, { [chosen]: k.layering() })}
					disabled={!k.clip()}
					onClick={k.previewMask}
					tip='Play the clip over the model’s walk on the part of the body it says, as a game does: the rest keeps walking. Press again to stop'
					data-animation-mask-preview
				>
					{k.layering() ? 'Stop the preview' : 'Preview over the walk'}
				</Button>
			</Section>
			<Show when={kind() === 'bones'}>
				<div class='mt-1 flex flex-wrap items-center gap-1'>
					<TextField
						variant='bare'
						class={`${field} w-[200px] cursor-text`}
						value={bones().join(', ')}
						placeholder='Spine, UpperArm_R…'
						aria-label='The bones the clip plays on'
						data-tip='The bones, by name as the model spells them, with a comma between: each with everything that hangs from it'
						onChange={(event) => {
							const names = event.currentTarget.value
								.split(',')
								.map((name) => name.trim())
								.filter(Boolean)
							k.setMask(names.length ? names : undefined)
						}}
						data-animation-mask-bones
					/>
					<Button
						variant='bare'
						class={small}
						disabled={!k.pickedBone() || bones().includes(k.pickedBone()!)}
						onClick={() => k.addMaskBone(k.pickedBone()!)}
						tip='Add the bone picked on the model (or by name) to the bones the clip plays on'
						data-animation-mask-add
					>
						+ picked bone
					</Button>
				</div>
			</Show>
		</div>
	)
}

/** The blends between clips: seconds one gives way to another, by the two (`ModelDef.blends`) */
function AnimationBlends(props: { keys: KeyframesModel }) {
	const k = props.keys
	const words = () => ['idle', 'walk', 'attack', 'cast', 'channel', 'work', 'death', 'sleep', ...k.clipNames()]
	const options = () => words().map((word) => ({ value: word, label: word }))
	const set = (index: number, change: { from?: string; to?: string; seconds?: number }) =>
		k.setBlends(
			k.blends().map((blend, i) => {
				if (i !== index) return blend
				const next = { ...blend, ...change }
				if (!next.from) delete next.from
				if (!next.to) delete next.to
				return next
			})
		)
	return (
		<div class='grid flex-none gap-1 text-[12px]' data-animation-blends>
			<p
				class={heading}
				data-tip='Seconds a clip takes to give way to another in the game: 0.16 where none says; from and to a clip or a kind, either for any; the row naming the most wins'
			>
				Blends
			</p>
			<div class='flex items-center gap-1'>
				<span class={`${note} min-w-0 flex-1`}>
					Seconds one clip takes to give way to another{k.blends().length ? '' : ' (0.16 where none says)'}
				</span>
				<Button
					variant='bare'
					class={small}
					onClick={() => k.setBlends([...k.blends(), { seconds: 0.16 }])}
					tip='Another row: from which clip or kind, to which, and how many seconds the change takes'
					data-animation-blends-add
				>
					Add a blend
				</Button>
			</div>
			<For each={k.blends()}>
				{(blend, index) => (
					<div class='flex items-center gap-1' data-animation-blend={index()}>
						<Select
							searchable
							size='sm'
							class='min-w-0 flex-1'
							value={blend.from ?? ''}
							none='From any'
							options={options()}
							onValue={(from) => set(index(), { from })}
							aria-label='From'
							data-tip='The clip or kind that gives way; any where none is picked'
						/>
						<span class={note}>→</span>
						<Select
							searchable
							size='sm'
							class='min-w-0 flex-1'
							value={blend.to ?? ''}
							none='To any'
							options={options()}
							onValue={(to) => set(index(), { to })}
							aria-label='To'
							data-tip='The clip or kind that takes over; any where none is picked'
						/>
						<NumberField
							size='sm'
							value={blend.seconds}
							min={0}
							max={5}
							step={0.02}
							onValue={(seconds) => set(index(), { seconds })}
							aria-label='Seconds'
							class='w-[64px]'
							data-tip='Seconds the change between the two takes'
						/>
						<Button variant='bare' class={small} onClick={() => k.setBlends(k.blends().filter((_, i) => i !== index()))} tip='Take this row away'>
							×
						</Button>
					</div>
				)}
			</For>
		</div>
	)
}
