import { createEffect, createResource, createSignal, For, on, Show, type JSX } from 'solid-js'
import type { ConstructionLook, ConstructionStage, DamagedStage, DeathDef, DeathFx, ModelDef, RallyFlagLook, ShotDef, ShotFx, UnitLook } from '@v12-engine/client'
import { laidFile } from '@v12-engine/client/common'
import { upgradesOf } from '@v12-engine/engine'
import { LOOKS_FILE, type LooksEntry } from '@v12-engine/client/looks-file'
import type { PanelClient } from '#editor/editor/panels'
import type { ModelStage } from '#editor/editor/ModelStage'
import { Button, Label, TextField } from '@v12-engine/client/kit'
import { ColorField, NumberField, Select, Slider, Toggle } from '@v12-engine/client/kit'
import { assetDrop } from './assetDrop'
import { Icon } from './icons'
import { addButton, chip, chips, h3, hex, note, removeButton, row, rowName, sliderRow, unhex } from './shared'

/*
 * How a unit type dies, goes up and looks as it is hurt, played on the Model view's stage and set there (effects plan
 * F2): each tab shows the type's look as the game has it (its code, with its `looks.json` over it), plays it, and
 * writes what is changed into `looks.json` (`LooksEntry.death`, `construction`, `damaged`), over the code's.
 */

/** What every tab is given: the editor, the type, the stage and the model on it */
export interface LookTabProps {
	client: PanelClient
	type: string
	stage: () => ModelStage | undefined
	model: ModelDef
}

type Field = 'death' | 'construction' | 'damaged' | 'rallyFlag' | 'icon' | 'portrait' | 'sounds' | 'attacks' | 'casts'

/**
 * A type's look of one field as the tabs edit it: what the file says, else the code's where it is data, what the code
 * says in its place where it is code; written back a change at a time. `codeOf` is the code's where it is not of the
 * type's `UnitLook` (its icon, its sounds)
 *
 * @internal
 */
export function useField<T>(props: LookTabProps, field: Field, plain: (look: unknown) => T | undefined, codeOf?: () => unknown) {
	const [entry, { refetch }] = createResource(
		() => props.type,
		(type) => props.client.looksEntry(type)
	)
	const code = (): UnitLook | undefined => (laidFile(props.client.view, LOOKS_FILE)?.code.units?.looks ?? props.client.view.units.looks)[props.type]
	const [draft, setDraft] = createSignal<T>()
	/** Whether the file says it */
	const own = () => entry()?.[field] !== undefined
	// what it is, as the file and the code have it, each time the type or the file changes
	// (on its state as well: a type the file says nothing of reads as nothing before and after it is read)
	createEffect(
		on([() => entry.state, entry], ([state, read]) => {
			if (state !== 'ready' && state !== 'errored') return
			setDraft(() => (read?.[field] as T | undefined) ?? plain(codeOf ? codeOf() : code()?.[field as keyof UnitLook]))
		})
	)
	const save = async (next: T | undefined) => {
		setDraft(() => next)
		if (!props.client.project.has()) return
		await props.client.saveLook(props.type, { [field]: next } as LooksEntry)
		void refetch()
	}
	return { draft, setDraft: (next: T) => void save(next), own, asCode: () => void save(undefined), save, code, entry }
}

/** A list of names to pick from, or a word typed in: the game's effects, its points */
/** @internal */
export function Pick(props: {
	value: string | undefined
	options: readonly string[]
	none: string
	onValue: (value: string | undefined) => void
	tip?: string
}) {
	return (
		<Select
			size='sm'
			class='min-w-0 flex-1'
			value={props.value}
			none={props.none}
			options={props.options.includes(props.value ?? '') || !props.value ? props.options : [props.value, ...props.options]}
			onValue={(value) => props.onValue(value || undefined)}
			data-tip={props.tip}
		/>
	)
}

/** A number of a look: empty for what the game does when it says nothing */
/** @internal */
export function Num(props: {
	label: string
	value: number | undefined
	tip?: string
	step?: number
	onValue: (value: number | undefined) => void
	name?: string
}) {
	return (
		<Label class={row} data-tip={props.tip} data-look-field={props.name}>
			<span class={`${rowName} flex-1`}>{props.label}</span>
			<NumberField
				size='sm'
				class='w-[110px]'
				value={props.value}
				placeholder='as it does'
				step={props.step ?? 0.1}
				onValue={(value) => props.onValue(value)}
				onEmpty={() => props.onValue(undefined)}
			/>
		</Label>
	)
}

/** Words, between commas: nodes of a model */
/** @internal */
export function Words(props: { label: string; value: readonly string[] | undefined; placeholder?: string; onValue: (value: string[] | undefined) => void }) {
	return (
		<Label class={row}>
			<span class={rowName}>{props.label}</span>
			<TextField
				size='sm'
				class='min-w-0 flex-1'
				placeholder={props.placeholder}
				value={(props.value ?? []).join(', ')}
				onChange={(event) => {
					const words = event.currentTarget.value
						.split(',')
						.map((word) => word.trim())
						.filter(Boolean)
					props.onValue(words.length ? words : undefined)
				}}
			/>
		</Label>
	)
}

/**
 * Where the look comes from, and the way back to the code's
 *
 * @internal
 */
export function Origin(props: { own: boolean; code: boolean; inCode?: string; onAsCode: () => void; client: PanelClient }) {
	return (
		<div class='mb-1.5 flex items-center gap-2 text-[12px] text-faint-foreground'>
			<span class='flex-1'>
				{props.own
					? 'Set here, in looks.json, over the code'
					: props.inCode
						? props.inCode
						: props.code
							? "As the game's code says"
							: 'Not said: as the game does'}
				{props.client.project.has() ? '' : '. Without the game’s project it is shown, not written'}
			</span>
			<Show when={props.own}>
				<Button variant='bare' class={chip} onClick={props.onAsCode} data-look-as-code>
					As the code's
				</Button>
			</Show>
		</div>
	)
}

/** How a unit dies in a look's preview (`LookPreview.death`) */
interface PreviewDeath {
	how?: string
	/** Which way it was hit from, in radians around it: what topples it away and throws its pieces */
	from?: number
	building: boolean
	/** How big it is, for its dust */
	radius?: number
}

/**
 * An attack as the Attack tab plays it, over and over: its clip fitted to its swing as a game fits it, then at the
 * blow its launch, its shot flying to a dummy (or its blow striking it), its impact and its sounds
 */
interface PreviewAttack {
	clip?: string
	/** The swing, in seconds: to the next, to the blow, held after it (`swingPlan`) */
	plan: { period: number; swing: number; recovery: number }
	/** How fast the clip plays (`AttackLook.speed`) */
	speed?: number | 'fixed'
	launch?: ShotFx
	/** The point of the model the launch and the shot leave from */
	from?: string
	impact?: ShotFx | false
	/** What it shoots, for an attack that shoots: none for a blow */
	shot?: ShotDef
	/** How fast the shot flies, in cells a second (`AttackDef.projectileSpeed`) */
	projectileSpeed?: number
	sound?: string
	hitSound?: string
	/** How far off the dummy stands, in cells */
	distance: number
	/** Plays a sound of the game's, by its name */
	hear?: (sound: string) => void
	/** Told each frame how far into the swing it is, in seconds: the timeline's playhead */
	onTime?: (seconds: number) => void
}

/** A look played on the model stage: how a unit dies, attacks, casts, goes up, is called off, looks as it is hurt */
interface LookPreview {
	attack(attack: PreviewAttack): Promise<void>
	cast(cast: {
		clip?: string
		seconds: number
		speed?: number | 'fixed'
		fx?: ShotFx
		at?: string | readonly string[]
		sound?: string
		hear?: (sound: string) => void
		onTime?: (seconds: number) => void
	}): Promise<void>
	reset(): Promise<void>
	death(visual: UnitLook, death: PreviewDeath): Promise<void>
	construction(look: Omit<ConstructionLook, 'upgrade'>, progress: number, options?: { begun?: boolean }): Promise<void>
	build(look: Omit<ConstructionLook, 'upgrade'>, seconds: number, onProgress?: (progress: number) => void): Promise<void>
	cancel(look: ConstructionLook, visual: UnitLook, progress: number): Promise<void>
	health(stages: readonly DamagedStage[], share: number): Promise<void>
}

/**
 * The look's preview on the stage: not drawn yet (a copy of the model played through a death, a going up, a hurt
 * look), said once, and nothing played
 *
 * @internal
 */
export function usePreview(props: LookTabProps): () => LookPreview | undefined {
	return () => {
		if (props.stage()) props.client.stage?.notYet('a look’s preview on the model stage (death, construction, health)')
		return undefined
	}
}

/** @internal */
export const effectNames = (client: PanelClient) => Object.keys(client.view.fx?.defs ?? {}).sort()
/** @internal */
export const pointNames = (model: ModelDef) => Object.keys(model.points ?? {})
/** @internal */
export const clipsOf = (stage: ModelStage | undefined) => stage?.shown?.character.animations.map((group) => group.name) ?? []

/** The look of a death the code has as a word, as data: what the tab starts from */
function deathOf(look: unknown): DeathDef | undefined {
	if (look === 'fall') return {}
	if (look === 'shatter') return { shatter: 12 }
	if (look === 'none') return { none: true }
	return typeof look === 'object' && look ? (look as DeathDef) : undefined
}

/** How it dies: its clip, effects, pieces, body or collapse, what it leaves; played as killed by a `how`, from a side */
export function DeathTab(props: LookTabProps) {
	const field = useField<DeathDef>(props, 'death', deathOf)
	const preview = usePreview(props)
	const building = () => props.client.registry.units.has(props.type) && props.client.registry.unit(props.type).kind === 'building'
	const [how, setHow] = createSignal<string>()
	const [from, setFrom] = createSignal(90)
	const death = () => field.draft() ?? {}
	const set = (change: Partial<DeathDef>) => {
		const next: Record<string, unknown> = { ...death(), ...change }
		for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
		field.setDraft(next as DeathDef)
	}
	const visual = (): UnitLook => ({
		...(props.client.view.units.looks[props.type] ?? { height: 1.4, shapes: [] }),
		death: death(),
		onDeath: field.own() ? undefined : field.code()?.onDeath
	})
	const play = () =>
		void preview()?.death(visual(), {
			building: building(),
			how: how(),
			from: (from() * Math.PI) / 180,
			radius: props.client.registry.units.has(props.type) ? props.client.registry.unit(props.type).radius : 1
		})
	createEffect(on([() => props.stage(), field.draft, how], () => props.stage() && play()))
	const effects = () => {
		const list = death().fx
		return (list === undefined ? [] : Array.isArray(list) ? list : [list]).map((each) => (typeof each === 'string' ? { fx: each } : each) as DeathFx)
	}
	const setEffects = (list: DeathFx[]) => set({ fx: list.length ? list : undefined })
	const collapse = () => {
		const c = death().collapse
		return typeof c === 'string' ? { look: c } : (c ?? {})
	}
	return (
		<div class='grid gap-[3px]' data-look-tab='death'>
			<Origin
				client={props.client}
				own={field.own()}
				code={!!field.code()?.death}
				inCode={field.code()?.onDeath && !field.own() ? 'Decided in code for each death (onDeath): set here, it is over it' : undefined}
				onAsCode={field.asCode}
			/>
			<div class={row}>
				<Button variant='bare' class={addButton} onClick={play} data-look-play>
					<Icon name='play' size={14} /> Play it
				</Button>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={how()}
					none='Killed: any how'
					options={Object.keys(death().how ?? {})}
					onValue={(value) => setHow(value || undefined)}
					data-tip="Played as its death of a how (the rules' word: burnt, crushed)"
				/>
			</div>
			<Label class={sliderRow} data-tip='Which way the blow came from: what it topples away from, its pieces fly from'>
				<span class='text-muted-foreground'>Hit from</span>
				<Slider min={0} max={359} step={15} value={from()} show={(value) => `${value}°`} onCommit={(value) => (setFrom(value), play())} />
			</Label>
			<div class={h3}>As it dies</div>
			<Show when={!building()}>
				<Label class={row}>
					<span class={rowName}>Clip</span>
					<Pick value={death().clip} options={clipsOf(props.stage())} none='Its death clip' onValue={(clip) => set({ clip })} />
				</Label>
			</Show>
			<For each={effects()}>
				{(each, i) => (
					<div class={row} data-look-death-fx={i()}>
						<Pick
							value={typeof each.fx === 'string' ? each.fx : undefined}
							options={effectNames(props.client)}
							none='An effect'
							onValue={(fx) => setEffects(effects().map((one, j) => (j === i() ? { ...one, fx: fx ?? '' } : one)))}
						/>
						<Pick
							value={each.point}
							options={pointNames(props.model)}
							none='Its feet'
							onValue={(point) => setEffects(effects().map((one, j) => (j === i() ? { ...one, point } : one)))}
						/>
						<NumberField
							size='sm'
							class='w-[70px]'
							value={each.delay}
							placeholder='0 s'
							step={0.1}
							onValue={(delay) => setEffects(effects().map((one, j) => (j === i() ? { ...one, delay } : one)))}
							onEmpty={() => setEffects(effects().map((one, j) => (j === i() ? { ...one, delay: undefined } : one)))}
						/>
						<Button variant='bare' class={removeButton} onClick={() => setEffects(effects().filter((_, j) => j !== i()))} tip='Take it away'>
							<Icon name='delete' size={14} />
						</Button>
					</div>
				)}
			</For>
			<Button
				variant='bare'
				class={addButton}
				onClick={() => setEffects([...effects(), { fx: effectNames(props.client)[0] ?? '' }])}
				data-look-add-fx
			>
				<Icon name='add' size={14} /> An effect as it dies
			</Button>
			<Num
				label='Breaks in pieces'
				name='shatter'
				step={1}
				value={death().shatter}
				tip='About this many pieces of itself, which fly and settle: none when left out'
				onValue={(shatter) => set({ shatter: shatter || undefined })}
			/>
			<Num label='How hard' value={death().strength} tip='1 a blow, 2 a blast' onValue={(strength) => set({ strength })} />
			<Show
				when={building()}
				fallback={
					<>
						<div class={h3}>Its body</div>
						<Num
							label='Lies (s)'
							value={death().corpse?.lie}
							tip='Seconds on the ground: 2.5'
							onValue={(lie) => set({ corpse: { ...death().corpse, lie } })}
						/>
						<Num
							label='Sinks (s)'
							value={death().corpse?.sink}
							tip='Seconds it sinks into the ground over: 1.5'
							onValue={(sink) => set({ corpse: { ...death().corpse, sink } })}
						/>
						<Num
							label='Fades (s)'
							value={death().corpse?.fade}
							tip='Fades out over these seconds, in place of sinking'
							onValue={(fade) => set({ corpse: { ...death().corpse, fade } })}
						/>
					</>
				}
			>
				<div class={h3}>How it comes down</div>
				<Label class={row}>
					<span class={rowName}>Comes down</span>
					<Select
						size='sm'
						class='min-w-0 flex-1'
						value={collapse().look ?? 'sink'}
						options={[
							{ value: 'sink', label: 'Sinks in one piece' },
							{ value: 'crumble', label: 'Crumbles where it stood' },
							{ value: 'explode', label: 'Is blown apart' },
							{ value: 'topple', label: 'Topples over' }
						]}
						onValue={(look) => set({ collapse: { ...collapse(), look: look as 'sink' } })}
						data-look-collapse
					/>
				</Label>
				<Num
					label='Over (s)'
					value={collapse().time}
					tip='Seconds it comes down over: 1.2'
					onValue={(time) => set({ collapse: { ...collapse(), time } })}
				/>
				<Label class={row}>
					<span class={`${rowName} flex-1`}>Dust</span>
					<Toggle on={!!collapse().dust} onValue={(dust) => set({ collapse: { ...collapse(), dust: dust || undefined } })} label='Dust' />
				</Label>
			</Show>
			<div class={h3}>What is left</div>
			<Label class={row} {...assetDrop(['model'], (model) => set({ remains: { ...death().remains, model } }))}>
				<span class={rowName}>Model</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder='ruins.glb, under models/'
					value={death().remains?.model ?? ''}
					onChange={(event) => {
						const model = event.currentTarget.value.trim()
						set({ remains: model ? { ...death().remains, model } : undefined })
					}}
				/>
			</Label>
			<Show when={death().remains}>
				<Num
					label='Lies (s)'
					value={death().remains?.time}
					tip='Seconds it lies there: 60'
					onValue={(time) => set({ remains: { ...death().remains!, time } })}
				/>
			</Show>
		</div>
	)
}

/** How a building goes up: its stages, clip, motion, what plays as builders work, when done, when called off */
export function ConstructionTab(props: LookTabProps) {
	const field = useField<ConstructionLook>(props, 'construction', (look) =>
		typeof look === 'object' && look ? (look as ConstructionLook) : undefined
	)
	const preview = usePreview(props)
	const [progress, setProgress] = createSignal(0.5)
	const [upgrade, setUpgrade] = createSignal(false)
	const look = () => field.draft() ?? {}
	/** What is shown: its construction, or its upgrade's */
	const shown = (): Omit<ConstructionLook, 'upgrade'> => (upgrade() ? (look().upgrade ?? {}) : look())
	const set = (change: Partial<ConstructionLook>) => {
		const base = upgrade() ? { ...look(), upgrade: { ...look().upgrade, ...change } } : { ...look(), ...change }
		field.setDraft(base as ConstructionLook)
	}
	const def = () => (props.client.registry.units.has(props.type) ? props.client.registry.unit(props.type) : undefined)
	const buildTime = () => def()?.buildTime ?? 5
	createEffect(
		on(
			[() => props.stage(), field.draft, upgrade],
			() =>
				props.stage() &&
				void preview()
					?.reset()
					.then(() => preview()?.construction(shown(), progress()))
		)
	)
	const stages = () => shown().stages ?? []
	const setStages = (list: ConstructionStage[]) => set({ stages: list.length ? [...list].sort((a, b) => a.at - b.at) : undefined })
	const setStage = (i: number, change: Partial<ConstructionStage>) =>
		setStages(stages().map((stage, j) => (j === i ? { ...stage, ...change } : stage)))
	const fx = () => effectNames(props.client)
	return (
		<div class='grid gap-[3px]' data-look-tab='construction'>
			<Origin
				client={props.client}
				own={field.own()}
				code={!!field.code()?.construction}
				inCode={typeof field.code()?.construction === 'function' ? 'Drawn in code every frame: set here, it is over it' : undefined}
				onAsCode={field.asCode}
			/>
			<Label class={sliderRow} data-tip='How far up it is'>
				<span class='text-muted-foreground'>Progress</span>
				<Slider
					min={0}
					max={1}
					step={0.01}
					value={progress()}
					show={(value) => `${Math.round(value * 100)}%`}
					onValue={(value) => {
						setProgress(value)
						void preview()?.construction(shown(), value, { begun: true })
					}}
					data-look-progress
				/>
			</Label>
			<div class={chips}>
				<Button variant='bare' class={chip} onClick={() => void preview()?.build(shown(), buildTime(), setProgress)} data-look-build>
					Put it up ({buildTime()} s)
				</Button>
				<Button
					variant='bare'
					class={chip}
					onClick={() => void preview()?.cancel(look(), props.client.view.units.looks[props.type] ?? { height: 1, shapes: [] }, progress())}
					data-look-cancel
				>
					Call it off
				</Button>
				<Show when={upgradesOf(def() ?? {}).length || look().upgrade}>
					<Label class='flex items-center gap-1 text-[12px] text-muted-foreground'>
						<Toggle on={upgrade()} onValue={setUpgrade} label='Its upgrade' />
						Its upgrade
					</Label>
				</Show>
			</div>
			<Label class={row}>
				<span class={rowName}>Comes up</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={shown().motion ?? 'grow'}
					options={[
						{ value: 'grow', label: 'Grows out of the ground' },
						{ value: 'rise', label: 'Rises out of it' },
						{ value: 'fade', label: 'Fades in' },
						{ value: 'reveal', label: 'Revealed from the ground up' },
						{ value: 'none', label: 'Stands as it will' }
					]}
					onValue={(motion) => set({ motion: motion as 'grow' })}
					data-look-motion
				/>
			</Label>
			<Show when={shown().motion === 'reveal'}>
				<Label class={row}>
					<span class={`${rowName} flex-1`}>Its edge</span>
					<ColorField value={hex(shown().revealColor ?? [1, 0.75, 0.35])} onCommit={(value) => set({ revealColor: unhex(value) })} />
				</Label>
			</Show>
			<Label class={row}>
				<span class={rowName}>Clip</span>
				<Pick value={shown().clip} options={clipsOf(props.stage())} none='None, scrubbed by progress' onValue={(clip) => set({ clip })} />
			</Label>
			<div class={h3}>Stages</div>
			<For each={stages()}>
				{(stage, i) => (
					<div class='mb-1 grid gap-[3px] rounded-md border border-border p-1.5' data-look-stage={i()}>
						<div class={row}>
							<span class={rowName}>From</span>
							<NumberField
								size='sm'
								class='w-[90px]'
								value={Math.round(stage.at * 100)}
								step={5}
								onValue={(at) => setStage(i(), { at: Math.min(1, Math.max(0, at / 100)) })}
							/>
							<span class='text-faint-foreground'>%</span>
							<Button
								variant='bare'
								class={`${removeButton} ml-auto`}
								onClick={() => setStages(stages().filter((_, j) => j !== i()))}
								tip='Take the stage away'
							>
								<Icon name='delete' size={14} />
							</Button>
						</div>
						<Label class={row} {...assetDrop(['model'], (model) => setStage(i(), { model }))}>
							<span class={rowName}>Model</span>
							<TextField
								size='sm'
								class='min-w-0 flex-1'
								placeholder='its own'
								value={typeof stage.model === 'string' ? stage.model : (stage.model?.src ?? '')}
								onChange={(event) => setStage(i(), { model: event.currentTarget.value.trim() || undefined })}
							/>
						</Label>
						<Words label='Shows' value={stage.show} placeholder='roof, door' onValue={(show) => setStage(i(), { show })} />
						<Words label='Hides' value={stage.hide} placeholder='scaffold' onValue={(hide) => setStage(i(), { hide })} />
						<div class={row}>
							<span class={rowName}>Effect</span>
							<Pick
								value={typeof stage.fx === 'string' ? stage.fx : undefined}
								options={fx()}
								none='None'
								onValue={(name) => setStage(i(), { fx: name })}
							/>
							<Pick value={stage.point} options={pointNames(props.model)} none='Its feet' onValue={(point) => setStage(i(), { point })} />
						</div>
					</div>
				)}
			</For>
			<Button variant='bare' class={addButton} onClick={() => setStages([...stages(), { at: Math.round(progress() * 20) / 20 }])} data-look-add-stage>
				<Icon name='add' size={14} /> A stage from {Math.round(progress() * 100)}%
			</Button>
			<div class={h3}>As it is worked on, done, called off</div>
			<div class={row}>
				<span class={rowName}>Working</span>
				<Pick
					value={typeof shown().working?.fx === 'string' ? (shown().working!.fx as string) : undefined}
					options={fx()}
					none='Nothing'
					onValue={(name) => set({ working: name ? { ...shown().working, fx: name } : undefined })}
				/>
				<Pick
					value={shown().working?.at}
					options={pointNames(props.model)}
					none='Its feet'
					onValue={(at) => set({ working: { ...shown().working, at } })}
					tip="The builder's point in a game (its hand); the building's here"
				/>
			</div>
			<div class={row}>
				<span class={rowName}>Done</span>
				<Pick
					value={typeof shown().done?.fx === 'string' ? (shown().done!.fx as string) : undefined}
					options={fx()}
					none='Nothing'
					onValue={(name) => set({ done: name ? { ...shown().done, fx: name } : undefined })}
				/>
			</div>
			<Show when={!upgrade()}>
				<div class={row}>
					<span class={rowName}>Called off</span>
					<Select
						size='sm'
						class='min-w-0 flex-1'
						value={typeof look().cancelled?.look === 'string' ? (look().cancelled!.look as string) : 'fold'}
						options={[
							{ value: 'fold', label: 'Folds into the ground' },
							{ value: 'sink', label: 'Sinks' },
							{ value: 'shatter', label: 'Breaks apart' }
						]}
						onValue={(value) => field.setDraft({ ...look(), cancelled: { ...look().cancelled, look: value as 'fold' } })}
					/>
					<Pick
						value={typeof look().cancelled?.fx === 'string' ? (look().cancelled!.fx as string) : undefined}
						options={fx()}
						none='No effect'
						onValue={(name) => field.setDraft({ ...look(), cancelled: { ...look().cancelled, fx: name } })}
					/>
				</div>
			</Show>
		</div>
	)
}

/** How it looks as it is hurt: looks under shares of its health, each on and off as health goes down and up */
export function DamageTab(props: LookTabProps) {
	const field = useField<DamagedStage[]>(props, 'damaged', (look) => (Array.isArray(look) ? (look as DamagedStage[]) : undefined))
	const preview = usePreview(props)
	const [health, setHealth] = createSignal(0.4)
	const stages = () => field.draft() ?? []
	const setStages = (list: DamagedStage[]) => field.setDraft([...list].sort((a, b) => b.below - a.below))
	const setStage = (i: number, change: Partial<DamagedStage>) => setStages(stages().map((stage, j) => (j === i ? { ...stage, ...change } : stage)))
	createEffect(
		on(
			[() => props.stage(), field.draft],
			() =>
				props.stage() &&
				void preview()
					?.reset()
					.then(() => preview()?.health(stages(), health()))
		)
	)
	const atOf = (stage: DamagedStage) => (stage.at === undefined ? undefined : typeof stage.at === 'string' ? stage.at : stage.at[0])
	return (
		<div class='grid gap-[3px]' data-look-tab='damage'>
			<Origin
				client={props.client}
				own={field.own()}
				code={!!field.code()?.damaged}
				inCode={typeof field.code()?.damaged === 'function' ? 'Decided in code: set here, it is over it' : undefined}
				onAsCode={field.asCode}
			/>
			<Label class={sliderRow} data-tip='Its health, of all of it: the looks under it come on'>
				<span class='text-muted-foreground'>Health</span>
				<Slider
					min={0}
					max={1}
					step={0.01}
					value={health()}
					show={(value) => `${Math.round(value * 100)}%`}
					onValue={(value) => {
						setHealth(value)
						void preview()?.health(stages(), value)
					}}
					data-look-health
				/>
			</Label>
			<For each={stages()}>
				{(stage, i) => (
					<div class='mb-1 grid gap-[3px] rounded-md border border-border p-1.5' data-look-damaged={i()}>
						<div class={row}>
							<span class={rowName}>Under</span>
							<NumberField
								size='sm'
								class='w-[90px]'
								value={Math.round(stage.below * 100)}
								step={5}
								onValue={(below) => setStage(i(), { below: Math.min(1, Math.max(0, below / 100)) })}
							/>
							<span class='text-faint-foreground'>% health</span>
							<Button
								variant='bare'
								class={`${removeButton} ml-auto`}
								onClick={() => setStages(stages().filter((_, j) => j !== i()))}
								tip='Take the look away'
							>
								<Icon name='delete' size={14} />
							</Button>
						</div>
						<div class={row}>
							<span class={rowName}>Effect</span>
							<Pick
								value={typeof stage.fx === 'string' ? stage.fx : undefined}
								options={effectNames(props.client)}
								none='None'
								onValue={(fx) => setStage(i(), { fx })}
							/>
							<Pick value={atOf(stage)} options={pointNames(props.model)} none='Its middle' onValue={(at) => setStage(i(), { at })} />
						</div>
						<Label class={row}>
							<span class={rowName}>Clip</span>
							<Pick value={stage.clip} options={clipsOf(props.stage())} none='None' onValue={(clip) => setStage(i(), { clip })} />
						</Label>
						<Label
							class={row}
							{...assetDrop(['model'], (src) => setStage(i(), { model: { src, scale: props.model.scale, turn: props.model.turn } }))}
						>
							<span class={rowName}>Model</span>
							<TextField
								size='sm'
								class='min-w-0 flex-1'
								placeholder='its own'
								value={stage.model?.src ?? ''}
								onChange={(event) => {
									const src = event.currentTarget.value.trim()
									setStage(i(), { model: src ? { src, scale: props.model.scale, turn: props.model.turn } : undefined })
								}}
							/>
						</Label>
					</div>
				)}
			</For>
			<Button
				variant='bare'
				class={addButton}
				onClick={() =>
					setStages([
						...stages(),
						{ below: Math.max(0.05, Math.round(health() * 20) / 20 + 0.05), fx: effectNames(props.client).find((name) => /smoke/.test(name)) }
					])
				}
				data-look-add-damaged
			>
				<Icon name='add' size={14} /> A look under {Math.round(Math.max(0.05, Math.round(health() * 20) / 20 + 0.05) * 100)}%
			</Button>
			<Show when={!effectNames(props.client).length}>
				<p class={note}>The game has no effects to pick: take some in the Effects panel.</p>
			</Show>
		</div>
	)
}

/**
 * A building's own rally flag (RV64, `UnitLook.rallyFlag`): as the game's view has it, one of its own (the pole and
 * cloth, or a model, in a colour, of a size), or none; written into `looks.json`
 */
export function RallyFlagTab(props: LookTabProps) {
	const field = useField<RallyFlagLook | false>(props, 'rallyFlag', (look) =>
		look === false || (look && typeof look === 'object') ? (look as RallyFlagLook | false) : undefined
	)
	const flag = () => field.draft()
	const own = (): RallyFlagLook => (flag() || {}) as RallyFlagLook
	const set = (change: Partial<RallyFlagLook>) => {
		const next: RallyFlagLook = { ...own(), ...change }
		for (const key of Object.keys(next) as (keyof RallyFlagLook)[]) if (next[key] === undefined) delete next[key]
		field.setDraft(next)
	}
	return (
		<div class='grid gap-[3px]' data-look-tab='rallyFlag'>
			<Origin client={props.client} own={field.own()} code={field.code()?.rallyFlag !== undefined} onAsCode={field.asCode} />
			<Label class={row} data-tip='The flag where the building sends what it makes, while it is selected'>
				<span class={`${rowName} flex-1`}>Its flag</span>
				<Select
					size='sm'
					class='w-[150px]'
					value={flag() === false ? 'none' : flag() ? 'own' : 'game'}
					options={[
						{ value: 'game', label: 'As the game’s' },
						{ value: 'own', label: 'Its own' },
						{ value: 'none', label: 'None' }
					]}
					onValue={(value) => (value === 'none' ? field.setDraft(false) : value === 'own' ? set({}) : field.asCode())}
				/>
			</Label>
			<Show when={flag()}>
				<Label class={row} data-tip='A model of the game’s in the place of the pole and cloth, by its file: empty for the pole and cloth'>
					<span class={rowName}>Model</span>
					<TextField
						size='sm'
						class='min-w-0 flex-1'
						placeholder='the pole and cloth'
						value={own().model?.src ?? ''}
						onChange={(event) => {
							const src = event.currentTarget.value.trim()
							set({ model: src ? { ...own().model, src, scale: own().model?.scale ?? 1 } : undefined })
						}}
					/>
				</Label>
				<Num
					label='Size'
					value={own().scale}
					tip='Times as it is made'
					onValue={(scale) => set({ scale: scale && scale > 0 ? scale : undefined })}
					name='rally-scale'
				/>
				<Label class={row} data-tip='The cloth’s colour, or the model’s: the owner’s when left as it is'>
					<span class={`${rowName} flex-1`}>Colour</span>
					<Show when={own().color}>
						<Button variant='bare' class={chip} onClick={() => set({ color: undefined })}>
							The owner’s
						</Button>
					</Show>
					<ColorField value={hex(own().color ?? [0.85, 0.85, 0.85])} onCommit={(value) => set({ color: unhex(value) })} />
				</Label>
			</Show>
			<p class={note}>Shown while the building is selected, where its rally point is: in a game, not on this stage.</p>
		</div>
	)
}

/**
 * The tabs a unit type's model has besides its own facts: how it dies, goes up and sends its units (a building), looks
 * hurt, is pictured (`IconTab`), is shown in a portrait box (`PortraitTab`) and sounds (`SoundsTab`); how it attacks and
 * casts (`AttackTab`), where it does
 */
export function lookTabs(client: PanelClient, type: string | undefined): { id: string; label: JSX.Element }[] {
	if (!type || !client.registry.units.has(type)) return []
	const building = client.registry.unit(type).kind === 'building'
	const attacks = !!client.registry.unit(type).attacks?.length
	const casts = (client.registry.unit(type).abilities?.length ?? 0) + (client.registry.unit(type).hero?.learns?.length ?? 0) > 0
	return [
		...(attacks || casts ? [{ id: 'attack', label: 'Attack' }] : []),
		{ id: 'death', label: 'Death' },
		...(building ? [{ id: 'construction', label: 'Going up' }] : []),
		{ id: 'damage', label: 'Damage' },
		...(building ? [{ id: 'rallyFlag', label: 'Rally flag' }] : []),
		{ id: 'icon', label: 'Icon' },
		{ id: 'portrait', label: 'Portrait' },
		{ id: 'sounds', label: 'Sounds' }
	]
}
