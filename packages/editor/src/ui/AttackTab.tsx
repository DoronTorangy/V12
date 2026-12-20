import { createEffect, createMemo, createSignal, For, on, Show, type JSX } from 'solid-js'
import type { AttackLook, CastLook, ShotDef, ShotFx } from '@v12-engine/client'
import { clientSums } from '#editor/editor/sides'
import { type AbilityDef, baseStats } from '@v12-engine/engine'
import { Button, ColorField, Label, NumberField, Select, Slider, TextField, Toggle } from '@v12-engine/client/kit'
import {
	damagePointAt,
	recoveryAt,
	swingPlan,
	type SwingPlan,
	timelineLength,
	timingFromClip,
	withAttackLook,
	withCastLook
} from '#editor/editor/attackModel'
import { AssetNameField } from './AssetNameField'
import { clipsOf, effectNames, type LookTabProps, Num, Origin, Pick, pointNames, usePreview, useField, Words } from './LookTabs'
import { Icon } from './icons'
import { addButton, chip, follow, h3, hex, note, row, rowName, sliderRow, unhex } from './shared'

/*
 * The Model view's Attack tab (items-and-spells plan, phase 9): each attack of a unit type played on the stage as a
 * game plays it, at an attack speed picked here, its clip fitted to its swing, the blow and the backswing as markers
 * on the timeline (dragged to set them, or From the clip), its shot flying to a dummy with its launch, impact and
 * sounds; then each of its abilities' casts. The timing (`AttackDef.damagePoint`, `recovery`, `projectileSpeed`,
 * `AbilityDef.castTime`) is the game's data, a change kept with the Data panel's Keep (data.json); the look
 * (`LooksEntry.attacks`, `casts`) is written into looks.json at once, as the other tabs write theirs.
 */

/** An effect of a look by its name, where it is one (the picker's), else none */
const fxName = (effect: ShotFx | false | undefined) => (typeof effect === 'string' ? effect : effect && typeof effect === 'object' && 'fx' in effect && typeof effect.fx === 'string' ? effect.fx : undefined)

/** The clips of a look as a list */
const clipList = (clip: string | readonly string[] | undefined): string[] => (clip === undefined ? [] : typeof clip === 'string' ? [clip] : [...clip])

/** A sound of the game's heard once, by its name */
function hearOf(props: LookTabProps): (sound: string) => void {
	return (sound) => {
		const assets = (props.client as unknown as { assets?: { soundUrl(name: string): string } }).assets
		if (!assets) return
		void new Audio(assets.soundUrl(sound)).play().catch(() => {})
	}
}

/** The clips of an attack or a cast: chips in their order, one more picked from the model's, and how they take turns */
function Clips(props: {
	value: string | readonly string[] | undefined
	order: string | undefined
	options: readonly string[]
	none: string
	onValue: (clips: string[] | undefined) => void
	onOrder: (order: 'turn' | 'random' | undefined) => void
}) {
	const list = () => clipList(props.value)
	return (
		<div class='mb-1.5' data-attack-clips>
			<div class='flex flex-wrap items-center gap-1'>
				<For each={list()}>
					{(clip) => (
						<span class='inline-flex items-center gap-1 rounded-full border border-border bg-panel-deep py-0.5 pr-1.5 pl-2.5 text-[12px]' data-attack-clip={clip}>
							{clip}
							<Button
								variant='bare'
								class='grid place-content-center text-muted-foreground hover:text-danger'
								aria-label={`Take ${clip} out`}
								onClick={() => {
									const next = list().filter((each) => each !== clip)
									props.onValue(next.length ? next : undefined)
								}}
							>
								<Icon name='close' size={12} />
							</Button>
						</span>
					)}
				</For>
				<Show when={!list().length}>
					<span class={`${note} mt-0`}>{props.none}</span>
				</Show>
			</div>
			<div class='mt-1 flex gap-1.5'>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value=''
					none='Add a clip…'
					options={props.options.filter((clip) => !list().includes(clip))}
					onValue={(clip) => clip && props.onValue([...list(), clip])}
					aria-label='Add a clip'
					data-attack-clip-add
				/>
				<Show when={list().length > 1}>
					<Select
						searchable={false}
						size='sm'
						class='w-[110px]'
						value={props.order ?? 'turn'}
						options={[
							{ value: 'turn', label: 'In turn' },
							{ value: 'random', label: 'At random' }
						]}
						onValue={(order) => props.onOrder(order === 'random' ? 'random' : undefined)}
						aria-label='How the clips take turns'
					/>
				</Show>
			</div>
		</div>
	)
}

/** How fast a look plays its clip: a factor on the fitted pace, or its own pace (`fixed`) */
function ClipSpeed(props: { value: number | 'fixed' | undefined; onValue: (speed: number | 'fixed' | undefined) => void }) {
	return (
		<Label class={row} data-tip='A factor on the pace the clip is fitted to the swing with (1.2 a little faster), or its own pace, not fitted'>
			<span class={`${rowName} flex-1`}>Clip speed</span>
			<Show when={props.value !== 'fixed'}>
				<NumberField
					size='sm'
					class='w-[80px]'
					value={typeof props.value === 'number' ? props.value : undefined}
					placeholder='fitted'
					step={0.05}
					min={0.05}
					onValue={(value) => props.onValue(value)}
					onEmpty={() => props.onValue(undefined)}
				/>
			</Show>
			<Toggle on={props.value === 'fixed'} onValue={(fixed) => props.onValue(fixed ? 'fixed' : undefined)} label='Its own pace' />
			<span class='text-[12px] text-muted-foreground'>own pace</span>
		</Label>
	)
}

/**
 * The swing on a timeline: the clip as it is played, its own blow, and the simulation's blow and backswing as markers
 * to drag; what is playing as a line over it
 */
function Timeline(props: { plan: SwingPlan; now: number; onBlow: (at: number) => void; onBackswing: (at: number) => void }) {
	let bar!: HTMLDivElement
	const length = () => timelineLength(props.plan)
	const left = (seconds: number) => `${Math.min(Math.max(seconds / length(), 0), 1) * 100}%`
	const drag = (event: PointerEvent, set: (at: number) => void) => {
		event.preventDefault()
		const at = (move: PointerEvent) => {
			const box = bar.getBoundingClientRect()
			set(Math.min(Math.max((move.clientX - box.left) / box.width, 0), 1) * length())
		}
		const stop = () => {
			window.removeEventListener('pointermove', at)
			window.removeEventListener('pointerup', stop)
		}
		window.addEventListener('pointermove', at)
		window.addEventListener('pointerup', stop)
	}
	const marker = (seconds: number, color: string, label: string, set: ((at: number) => void) | undefined, name: string) => (
		<div
			class={`absolute top-0 bottom-0 w-[10px] -translate-x-1/2 ${set ? 'cursor-ew-resize' : ''}`}
			style={{ left: left(seconds) }}
			onPointerDown={set ? (event) => drag(event, set) : undefined}
			data-tip={label}
			data-attack-marker={name}
		>
			<div class='mx-auto h-full w-[3px] rounded' style={{ background: color }} />
		</div>
	)
	return (
		<div class='mb-2' data-attack-timeline>
			<div ref={bar} class='relative h-[34px] rounded border border-border bg-panel-deep'>
				{/* the swing to the next */}
				<div class='absolute top-[3px] h-[8px] rounded-sm bg-border-strong/60' style={{ left: '0', width: left(props.plan.period) }} />
				{/* the clip as it is played */}
				<Show when={props.plan.clip}>
					{(clip) => (
						<>
							<div
								class={`absolute top-[14px] h-[8px] rounded-sm ${clip().clamped ? 'bg-warning/70' : 'bg-accent/50'}`}
								style={{ left: '0', width: left(clip().end) }}
								data-attack-clip-bar
							/>
							<div class='absolute top-[12px] h-[12px] w-[2px] bg-foreground/70' style={{ left: left(clip().toHit) }} data-tip='The clip’s own blow (its hit mark)' />
						</>
					)}
				</Show>
				{/* the backswing's under the blow's, where there is none: the blow is what is dragged first */}
				{marker(props.plan.swing + props.plan.recovery, 'var(--vg-tone-magic)', 'The end of the backswing (recovery): drag it', props.onBackswing, 'backswing')}
				{marker(props.plan.swing, 'var(--vg-danger)', 'The blow (damage point): drag it', props.onBlow, 'blow')}
				<div class='pointer-events-none absolute top-0 bottom-0 w-px bg-foreground' style={{ left: left(props.now) }} />
			</div>
			<div class='mt-0.5 flex justify-between text-[11px] text-muted-foreground tabular-nums' data-attack-times>
				<span>blow {props.plan.swing.toFixed(2)} s</span>
				<span>backswing {props.plan.recovery.toFixed(2)} s</span>
				<span>next {props.plan.period.toFixed(2)} s</span>
			</div>
		</div>
	)
}

/** A colour of a look (red, green, blue 0..1), or the game's */
function Colour(props: { label: string; value: readonly number[] | undefined; tip?: string; onValue: (color: [number, number, number] | undefined) => void }) {
	return (
		<Label class={row} data-tip={props.tip}>
			<span class={`${rowName} flex-1`}>{props.label}</span>
			<Show when={props.value}>
				<Button variant='bare' class={chip} onClick={() => props.onValue(undefined)}>
					As it is
				</Button>
			</Show>
			<ColorField value={hex(props.value ?? [0.9, 0.85, 0.6])} onCommit={(value) => props.onValue(unhex(value))} />
		</Label>
	)
}

/** An effect picked from the game's by name, or none */
function Effect(props: { client: LookTabProps['client']; label: string; value: ShotFx | false | undefined; tip?: string; none?: string; onValue: (fx: string | undefined) => void }) {
	return (
		<Label class={row} data-tip={props.tip}>
			<span class={rowName}>{props.label}</span>
			<Pick value={fxName(props.value)} options={effectNames(props.client)} none={props.none ?? 'None'} onValue={props.onValue} />
		</Label>
	)
}

/**
 * The Attack tab: a unit type's attacks and casts on the stage, timed and looked as a game has them, each part set here
 */
export function AttackTab(props: LookTabProps): JSX.Element {
	const client = follow(props.client, 'data', 'registries')
	const data = () => client().data
	const def = () => (client().registry.units.has(props.type) ? client().registry.unit(props.type) : undefined)
	const attacks = () => def()?.attacks ?? []
	const looks = useField<AttackLook[]>(props, 'attacks', (look) => look as AttackLook[] | undefined)
	const casts = useField<Record<string, CastLook>>(props, 'casts', (look) => look as Record<string, CastLook> | undefined)
	const preview = usePreview(props)
	const hear = hearOf(props)
	const [place, setPlace] = createSignal(0)
	const [faster, setFaster] = createSignal(1)
	const [distance, setDistance] = createSignal(3)
	const [now, setNow] = createSignal(0)
	const [said, setSaid] = createSignal('')
	const attack = () => attacks()[place()]
	const look = (): AttackLook => looks.draft()?.[place()] ?? {}
	const base = () => (def() ? (baseStats(def()!, client().registry)[attack()?.stats?.speed ?? 'attackSpeed'] ?? 0) : 0)
	const firstClip = () => clipList(look().clip)[0] ?? props.model.animations?.attack ?? clipsOf(props.stage()).find((clip) => /attack/i.test(clip))
	const plan = createMemo(() => {
		const a = attack()
		if (!a) return undefined
		const clip = firstClip()
		const length = clip ? props.stage()?.length(clip) : undefined
		return swingPlan({
			damagePoint: a.damagePoint,
			recovery: a.recovery,
			base: base(),
			speed: base() * faster(),
			length: length || undefined,
			hitAt: clip ? clientSums().hitAtOf(props.model, clip) : undefined,
			lookSpeed: look().speed
		})
	})
	const setLook = (change: Parameters<typeof withAttackLook>[2]) => looks.setDraft(withAttackLook(looks.draft(), place(), change) as AttackLook[])
	/** A field of the attack's data (`attacks.<place>.<path>`): a change of the game's data, kept with Keep */
	const setData = (path: string, value: unknown) => {
		const result = data().set('units', props.type, `attacks.${place()}.${path}`, value)
		setSaid(result.ok ? 'Changed in the game’s data: the Data panel’s Keep writes it into data.json' : result.why)
	}
	const fromClip = () => {
		const clip = firstClip()
		const stage = props.stage()
		if (!clip || !stage) return setSaid('There is no clip to take the blow from')
		const timing = timingFromClip(props.model, clip, stage.length(clip), look().speed)
		setData('damagePoint', timing.damagePoint)
		setData('recovery', timing.recovery)
		setSaid(`From ${clip}: the blow at ${timing.damagePoint} s, the backswing ${timing.recovery} s (data.json with Keep)`)
	}
	const shot = (): ShotDef => look().shot ?? {}
	/** How far the attack reaches, in cells, as the type is made: the dummy stands no nearer */
	const reach = () => (def() ? (baseStats(def()!, client().registry)[attack()?.stats?.range ?? 'range'] ?? 1) : 1)
	const play = () => {
		const p = plan()
		const a = attack()
		if (!p || !a) return
		const code = looks.code()
		void preview()?.attack({
			clip: firstClip(),
			plan: p,
			speed: look().speed,
			launch: look().launch,
			from: look().from,
			impact: look().impact,
			shot: a.projectileSpeed ? { ...code?.shot, ...shot() } : undefined,
			projectileSpeed: a.projectileSpeed,
			sound: look().sound,
			hitSound: look().hitSound,
			distance: Math.max(distance(), reach()),
			hear,
			onTime: setNow
		})
	}
	createEffect(on([() => props.stage(), plan, looks.draft, distance], () => props.stage() && plan() && play()))
	const clipOptions = () => clipsOf(props.stage())
	return (
		<div class='grid gap-[3px]' data-look-tab='attack'>
			<Show when={attacks().length} fallback={<p class={note}>It does not attack.</p>}>
				<Origin client={props.client} own={looks.own()} code={!!looks.code()?.attacks} onAsCode={looks.asCode} />
				<Show when={attacks().length > 1}>
					<Select
						searchable={false}
						size='sm'
						value={String(place())}
						options={attacks().map((each, i) => ({ value: String(i), label: `Attack ${i + 1}: ${each.projectileSpeed ? 'shoots' : 'strikes'}` }))}
						onValue={(value) => setPlace(Number(value) || 0)}
						aria-label='Which attack'
						data-attack-place
					/>
				</Show>
				<div class={row}>
					<Button variant='bare' class={addButton} onClick={play} data-attack-play>
						<Icon name='play' size={14} /> Play it
					</Button>
					<Button
						variant='bare'
						class={addButton}
						onClick={fromClip}
						tip='The blow where the clip’s hit mark is, the backswing the rest of it: written into the game’s data (Keep)'
						data-attack-from-clip
					>
						From the clip
					</Button>
				</div>
				<Label class={sliderRow} data-tip='How fast it attacks as it is seen here: a unit made faster by items and buffs swings faster, its clip fitted to it'>
					<span class='text-muted-foreground'>Attack speed</span>
					<Slider min={0.5} max={3} step={0.05} value={faster()} show={(value) => `${value.toFixed(2)}× (${(base() * value).toFixed(2)}/s)`} onCommit={setFaster} />
				</Label>
				<Show when={plan()}>
					{(p) => (
						<>
							<Timeline
								plan={p()}
								now={now()}
								onBlow={(at) => setData('damagePoint', damagePointAt(Math.min(at, p().period), base(), base() * faster()))}
								onBackswing={(at) => setData('recovery', recoveryAt(at, p(), base(), base() * faster()))}
							/>
							<Show when={p().clip?.clamped}>
								<p class={`${note} mt-0 text-warning`} data-attack-clamped>
									The clip cannot be fitted to this swing: it plays at most four times faster or slower, so its blow on the screen is off the game’s.
								</p>
							</Show>
						</>
					)}
				</Show>
				<div class={h3}>Its clips</div>
				<Clips
					value={look().clip}
					order={look().order}
					options={clipOptions()}
					none='The model’s attack clip'
					onValue={(clip) => setLook({ clip })}
					onOrder={(order) => setLook({ order })}
				/>
				<Label class={row} data-tip='The clip of a critical strike: the swing goes on as it, from its own blow'>
					<span class={rowName}>Critical</span>
					<Pick value={look().crit} options={clipOptions()} none='Its own clip' onValue={(crit) => setLook({ crit })} />
				</Label>
				<ClipSpeed value={look().speed} onValue={(speed) => setLook({ speed })} />
				<div class={h3}>Effects and sounds</div>
				<Effect client={props.client} label='Launch' value={look().launch} tip='At the point it shoots from as the shot leaves, or as the blow lands' onValue={(launch) => setLook({ launch })} />
				<Label class={row} data-tip='The point of the model the launch and the shot leave from'>
					<span class={rowName}>From</span>
					<Pick value={look().from} options={pointNames(props.model)} none='Its launch point, or its middle' onValue={(from) => setLook({ from })} />
				</Label>
				<Effect client={props.client} label='Impact' value={look().impact} tip='Where it strikes: on what a blow struck, or where a shot lands' onValue={(impact) => setLook({ impact })} />
				<div class={row} data-tip='A sound of the game’s as it swings or shoots: the unit’s attack sound when left out'>
					<span class={rowName}>Swing sound</span>
					<AssetNameField editor={props.client} kind='sound' label='Swing sound' optional value={look().sound} onValue={(sound) => setLook({ sound })} />
				</div>
				<div class={row} data-tip='A sound of the game’s as its blow lands or its shot arrives: the unit’s hit sound when left out'>
					<span class={rowName}>Hit sound</span>
					<AssetNameField editor={props.client} kind='sound' label='Hit sound' optional value={look().hitSound} onValue={(hitSound) => setLook({ hitSound })} />
				</div>
				<Show when={!attack()?.projectileSpeed}>
					<Label class={row} data-tip='A streak behind the swing: the game’s when left out'>
						<span class={`${rowName} flex-1`}>Swing trail</span>
						<Toggle on={look().trail !== false} onValue={(on) => void setLook({ trail: on ? undefined : false })} label='A streak behind the swing' />
					</Label>
					<Show when={look().trail !== false}>
						<Colour
							label='Trail colour'
							value={typeof look().trail === 'object' ? (look().trail as { color?: number[] }).color : undefined}
							onValue={(color) => setLook({ trail: color ? { ...(typeof look().trail === 'object' ? (look().trail as object) : {}), color } : undefined })}
						/>
					</Show>
				</Show>
				<Show when={attack()?.projectileSpeed !== undefined}>
					<div class={h3}>What it shoots</div>
					<Num label='Speed' value={attack()?.projectileSpeed} tip='How fast the shot flies, in cells a second (the game’s data, Keep)' step={1} onValue={(speed) => speed && setData('projectileSpeed', speed)} name='attack-projectile-speed' />
					<Label class={row} data-tip='A model under public/models in the place of the ball, one unit long, pointing ahead (props/arrow.glb)'>
						<span class={rowName}>Model</span>
						<TextField
							size='sm'
							class='min-w-0 flex-1'
							placeholder='a ball'
							value={shot().model ?? ''}
							onChange={(event) => setLook({ shot: { model: event.currentTarget.value.trim() || undefined } })}
						/>
					</Label>
					<Colour label='Colour' value={shot().color} onValue={(color) => setLook({ shot: { color } })} />
					<Num label='Size' value={shot().size} tip='How big the ball is, or how long the model' step={0.05} onValue={(size) => setLook({ shot: { size } })} name='attack-shot-size' />
					<Num label='Arc' value={shot().arc} tip='How high it rises, a part of how far it goes' step={0.05} onValue={(arc) => setLook({ shot: { arc } })} name='attack-shot-arc' />
					<Label class={row} data-tip='The point of the model it leaves from'>
						<span class={rowName}>Leaves from</span>
						<Pick value={shot().from} options={pointNames(props.model)} none='Its launch point' onValue={(from) => setLook({ shot: { from } })} />
					</Label>
					<Colour
						label='Trail'
						value={shot().trail?.color}
						tip='Sparks left behind as it flies'
						onValue={(color) => setLook({ shot: { trail: color ? { count: shot().trail?.count ?? 30, ...shot().trail, color } : undefined } })}
					/>
					<Effect client={props.client} label='On it' value={shot().fx} tip='An effect that flies with it' onValue={(fx) => setLook({ shot: { fx } })} />
					<Effect client={props.client} label='Where it lands' value={shot().impact} tip='Where it lands: the attack’s impact when left out' onValue={(impact) => setLook({ shot: { impact } })} />
				</Show>
				<Label class={sliderRow} data-tip='How far off the dummy stands, in cells: its reach at least'>
					<span class='text-muted-foreground'>Dummy</span>
					<Slider min={1} max={12} step={0.5} value={distance()} show={(value) => `${value} cells`} onCommit={setDistance} />
				</Label>
				<Show when={said()}>
					<p class={`${note} mt-0`} data-attack-said>
						{said()}
					</p>
				</Show>
			</Show>
			<CastsPart {...props} casts={casts} hear={hear} />
		</div>
	)
}

/** The casts of the type's abilities: each ability's clip, wind-up, effect and sound, played on the stage */
function CastsPart(props: LookTabProps & { casts: ReturnType<typeof useField<Record<string, CastLook>>>; hear: (sound: string) => void }) {
	const client = follow(props.client, 'data', 'registries')
	const preview = usePreview(props)
	const abilities = createMemo((): AbilityDef[] => {
		const def = client().registry.units.has(props.type) ? client().registry.unit(props.type) : undefined
		const ids = [...new Set([...(def?.abilities ?? []), ...(def?.hero?.learns ?? []), ...(def?.hero?.spells ?? [])])]
		return ids.flatMap((id) => (client().registry.abilities.has(id) ? [client().registry.ability(id)] : [])).filter((ability) => ability.target !== 'passive')
	})
	const [picked, setPicked] = createSignal<string>()
	const ability = () => abilities().find((each) => each.id === picked()) ?? abilities()[0]
	const cast = (): CastLook => (ability() ? (props.casts.draft()?.[ability()!.id] ?? {}) : {})
	const set = (change: Partial<CastLook>) => ability() && props.casts.setDraft(withCastLook(props.casts.draft(), ability()!.id, change) as Record<string, CastLook>)
	const castTime = () => (ability() ? (client().data.value('abilities', ability()!.id, 'castTime') as number | undefined) : undefined)
	const [said, setSaid] = createSignal('')
	const play = () =>
		ability() &&
		void preview()?.cast({ clip: clipList(cast().clip)[0], seconds: castTime() ?? 0.6, speed: cast().speed, fx: cast().fx, at: cast().at, sound: cast().sound, hear: props.hear })
	return (
		<Show when={abilities().length}>
			<div class={h3}>Its casts</div>
			<Select
				searchable
				size='sm'
				value={ability()?.id}
				options={abilities().map((each) => ({ value: each.id, label: each.name }))}
				onValue={(id) => setPicked(id)}
				aria-label='Which ability'
				data-attack-cast-ability
			/>
			<div class={row}>
				<Button variant='bare' class={addButton} onClick={play} data-attack-cast-play>
					<Icon name='play' size={14} /> Cast it
				</Button>
			</div>
			<Clips value={cast().clip} order={cast().order} options={clipsOf(props.stage())} none='The model’s cast clip' onValue={(clip) => set({ clip })} onOrder={(order) => set({ order })} />
			<ClipSpeed value={cast().speed} onValue={(speed) => set({ speed })} />
			<Num
				label='Cast time'
				value={castTime()}
				tip='Seconds of its wind-up, from the order to its going off: the ability’s, for every unit (the game’s data, Keep)'
				step={0.05}
				onValue={(seconds) => {
					const result = client().data.set('abilities', ability()!.id, 'castTime', seconds ?? 0)
					setSaid(result.ok ? 'Changed in the game’s data: Keep writes it into data.json' : result.why)
				}}
				name='attack-cast-time'
			/>
			<Effect client={props.client} label='On its hands' value={cast().fx} tip='An effect while it winds up, at the points below' onValue={(fx) => set({ fx })} />
			<Words label='At' value={cast().at === undefined ? undefined : clipList(cast().at)} placeholder='its middle: handslot.r, handslot.l' onValue={(at) => set({ at })} />
			<div class={row} data-tip='A sound of the game’s as it begins to cast'>
				<span class={rowName}>Sound</span>
				<AssetNameField editor={props.client} kind='sound' label='Cast sound' optional value={cast().sound} onValue={(sound) => set({ sound })} />
			</div>
			<Show when={said()}>
				<p class={`${note} mt-0`}>{said()}</p>
			</Show>
			<p class={note}>Its clip, effect and sound are this unit’s (looks.json); its cast time is the ability’s, for every unit that has it.</p>
		</Show>
	)
}
