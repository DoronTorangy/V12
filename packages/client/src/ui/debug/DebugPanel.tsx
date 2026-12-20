import { createSignal, For, type JSX, onCleanup, Show, type Signal, untrack } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Label, NumberField, Select, Toggle } from '#client/ui/kit/index'
import { face } from '#client/ui/hud/format'
import { ConsoleWindow, Entities, EventLog, Inspector } from './DevTools'
import { ScoreWindow } from '#client/ui/hud/Score.tsx'
import type { InspectTarget, SessionDebug } from '@v12-engine/engine'
import { DEBUG_PANEL_SECTIONS, type DebugPanelSection } from '#client/client/view'
import { cn } from '#client/ui/kit/cn'

/** The speeds the game can run at: paused, half, as it is, twice and four times */
const SPEEDS = [0, 0.5, 1, 2, 4]

/** A small button of the panel, laid out by the panel: the kit's colours, less room around the words */
const small = 'border px-1.5 py-1'

/** The panel's windows beside it, each open or not: the tools' (Entities, Inspect, Events), the console, the score */
interface DebugWindows {
	listing: Signal<boolean>
	inspecting: Signal<boolean>
	logging: Signal<boolean>
	console: Signal<boolean>
	score: Signal<boolean>
}

/**
 * What a section of the debug panel is given: the client, what the game leaves out of it (one switch, number, choice
 * or button by its id: `DebugPanelLook.hideItems`), what the simulation lets the debug tools see, and the panel's
 * windows
 */
interface SectionProps {
	client: HudClient
	shown: (id: string) => boolean
	inspect: SessionDebug | undefined
	windows: DebugWindows
}

/** A row of the panel that opens one of its windows */
function WindowButton(props: { open: Signal<boolean>; tip: string; children: string }) {
	const [open, setOpen] = props.open
	return (
		<Button
			size='sm'
			variant={open() ? 'chosen' : 'default'}
			aria-pressed={open() ? 'true' : 'false'}
			data-tip={props.tip}
			onClick={() => setOpen(!open())}
		>
			{props.children}
		</Button>
	)
}

/** What the debug tools say, read again whenever one of them changes */
const live = <T,>(client: HudClient, setting: { get(): T }) => {
	client.ui.debugVersion()
	return setting.get()
}

/** The panel's sections, in the order of `DEBUG_PANEL_SECTIONS`: each one component, each left out by its name */
const SECTIONS: Record<DebugPanelSection, (props: SectionProps) => JSX.Element> = {
	speed: (props) => {
		const stats = () => props.client.ui.stats()
		return (
			<div class='mb-1 grid grid-cols-[1.5fr_repeat(4,1fr)] gap-0.5' role='group' aria-label='Game speed'>
				<For each={SPEEDS}>
					{(speed) => (
						<Button
							variant='bare'
							class={cn(small, face(stats().speed === speed ? 'chosen' : 'default'))}
							aria-pressed={stats().speed === speed ? 'true' : 'false'}
							onClick={() => (props.client.speed = speed)}
						>
							{speed === 0 ? 'Pause' : `${speed}x`}
						</Button>
					)}
				</For>
			</div>
		)
	},
	toggles: (props) => (
		<For each={props.client.debugTools.toggles.filter((toggle) => props.shown(toggle.id))}>
			{(toggle) => (
				<Label class='flex items-center gap-2'>
					<Toggle
						on={live(props.client, toggle)}
						onValue={(on) => {
							toggle.set(on)
							props.client.ui.touchDebug()
						}}
					/>
					{toggle.label}
				</Label>
			)}
		</For>
	),
	numbers: (props) => (
		<For each={props.client.debugTools.numbers.filter((number) => props.shown(number.id))}>
			{(setting) => (
				<Label class='flex items-center justify-between gap-2'>
					{setting.label}
					<span class='w-[62px]'>
						<NumberField
							size='sm'
							class='cursor-text'
							min={setting.min}
							max={setting.max}
							step={setting.step}
							value={live(props.client, setting)}
							onValue={(value) => {
								setting.set(value)
								props.client.ui.touchDebug()
							}}
						/>
					</span>
				</Label>
			)}
		</For>
	),
	choices: (props) => (
		<For each={props.client.debugTools.choices.filter((choice) => props.shown(choice.id))}>
			{(choice) => (
				<Label class='flex items-center justify-between gap-2'>
					{choice.label}
					<span class='w-[128px]'>
						<Select
							size='sm'
							aria-label={choice.label}
							value={live(props.client, choice)}
							options={choice.options}
							onValue={(value) => {
								choice.set(value)
								props.client.ui.touchDebug()
							}}
						/>
					</span>
				</Label>
			)}
		</For>
	),
	tools: (props) => (
		<Show when={props.inspect}>
			<div class='grid grid-cols-3 gap-[3px]'>
				<WindowButton open={props.windows.listing} tip='Everything in the world, by player and type, out of sight and hidden too'>
					Entities
				</WindowButton>
				<WindowButton open={props.windows.inspecting} tip='The selected unit, or what is opened from the list, as the rules have it, live'>
					Inspect
				</WindowButton>
				<WindowButton open={props.windows.logging} tip='The events and hooks of the last seconds, as they happen'>
					Events
				</WindowButton>
			</div>
		</Show>
	),
	console: (props) => (
		<WindowButton open={props.windows.console} tip='What the client and the game said: warnings, errors with their stacks'>
			Console
		</WindowButton>
	),
	score: (props) => (
		<Show when={props.client.score?.counted}>
			<WindowButton open={props.windows.score} tip='Every stat of the score, of every player, live'>
				Score
			</WindowButton>
		</Show>
	),
	spawn: (props) => <SpawnTool client={props.client} />,
	fx: (props) => <FxToolPanel client={props.client} />,
	actions: (props) => (
		<div class='mt-1 grid gap-[3px]'>
			<For each={props.client.debugTools.actions.filter((action) => props.shown(action.id))}>
				{(action) => (
					<Button variant='bare' class={cn(small, 'text-left', face())} onClick={() => action.run()}>
						{action.label}
					</Button>
				)}
			</For>
		</div>
	),
	tick: (props) => <p class='mt-0.5 text-[13px] text-muted-foreground tabular-nums'>Tick {props.client.ui.stats().tick}</p>
}

/**
 * The debug panel, where the player may use the debug tools (`client.debugTools.allowed`): the game's speed, the
 * switches and numbers of the tools, the windows (Entities, Inspect, Events, Console), the spawn tool, the buttons of
 * the scene's own and the tick, a section each (`DEBUG_PANEL_SECTIONS`). Up while `client.hud.showDebug` says (its
 * button on the top bar, Alt+Shift+D). What the game leaves out of it is its view's say: a section by its name
 * (`GameView.hud.debug.hide`), one switch, number, choice or button by its id (`GameView.hud.debug.hideItems`)
 *
 * @beta
 */
export function DebugPanel(props: { client: HudClient }) {
	const look = untrack(() => props.client.view.hud?.debug)
	const hidden = new Set<string>(look?.hide ?? [])
	const items = new Set<string>(look?.hideItems ?? [])
	const stats = () => props.client.ui.stats()
	// what the simulation lets the debug tools see, when it does
	const inspect = untrack(() => props.client.session.can.inspect)
	const windows: DebugWindows = {
		listing: createSignal(false),
		inspecting: createSignal(false),
		logging: createSignal(false),
		console: createSignal(false),
		score: createSignal(false)
	}
	const [listing, setListing] = windows.listing
	const [inspecting, setInspecting] = windows.inspecting
	const [logging, setLogging] = windows.logging
	const [consoleOpen, setConsoleOpen] = windows.console
	const [scoreOpen, setScoreOpen] = windows.score
	/** What the inspector shows instead of the selection, once opened from the list or a link */
	const [pinned, setPinned] = createSignal<InspectTarget | null>(null)
	const openInInspector = (target: InspectTarget | null) => {
		setPinned(target)
		if (target) setInspecting(true)
	}
	const section: SectionProps = { client: props.client, shown: (id) => !items.has(id), inspect, windows }

	return (
		<>
			<aside
				class='panel scroll-thin absolute top-[110px] right-4 max-h-[calc(100%-350px)] w-[252px] overflow-y-auto text-[14px]'
				aria-label='Debug panel'
			>
				<header class='flex w-full items-baseline justify-between gap-2 px-3 pt-[7px] pb-1.5 font-display text-[16px] leading-[normal] font-bold'>
					<span class='truncate'>{props.client.menu.scene().name}</span>
					<span class='font-text text-[13px] leading-[normal] font-normal whitespace-nowrap text-muted-foreground tabular-nums'>
						{stats().fps} fps
						{/* over a wire: the time to the simulation and back */}
						<Show when={stats().ping !== undefined}>, {stats().ping} ms</Show>, {stats().entities} entities
					</span>
					<Button
						variant='bare'
						class='-mr-1 px-1 font-text text-[15px] leading-none font-normal text-muted-foreground hover:text-foreground'
						tip='Close the debug panel'
						data-tip-key={props.client.keys.key('debug.panel') || undefined}
						aria-label='Close the debug panel'
						onClick={() => props.client.hud.showDebug(false)}
					>
						×
					</Button>
				</header>
				<div class='grid gap-1.5 px-3 pt-0.5 pb-3'>
					<For each={DEBUG_PANEL_SECTIONS.filter((name) => !hidden.has(name))}>
						{(name) => {
							const Section = SECTIONS[name]
							return <Section {...section} />
						}}
					</For>
				</div>
			</aside>
			<Show when={consoleOpen() || scoreOpen() || (inspect && (listing() || inspecting() || logging()))}>
				{/* under the row of heroes */}
				<div class='absolute top-[110px] right-[276px] flex items-start gap-2.5'>
					<Show when={inspect && listing()}>
						<Entities client={props.client} debug={inspect!} open={openInInspector} onClose={() => setListing(false)} />
					</Show>
					<Show when={inspect && inspecting()}>
						<Inspector
							client={props.client}
							debug={inspect!}
							pinned={pinned()}
							open={openInInspector}
							onClose={() => {
								setInspecting(false)
								setPinned(null)
							}}
						/>
					</Show>
					<Show when={inspect && logging()}>
						<EventLog client={props.client} debug={inspect!} onClose={() => setLogging(false)} />
					</Show>
					<Show when={scoreOpen()}>
						<ScoreWindow client={props.client} onClose={() => setScoreOpen(false)} />
					</Show>
					<Show when={consoleOpen()}>
						<ConsoleWindow client={props.client} open={inspect ? openInInspector : undefined} onClose={() => setConsoleOpen(false)} />
					</Show>
				</div>
			</Show>
		</>
	)
}

const spawnButton = `min-w-0 ${small} ${face()}`

export function SpawnTool(props: { client: HudClient }) {
	// what can be spawned never changes while the game runs
	const options = untrack(() => props.client.debugTools.spawnOptions())
	if (!options) return null
	const [player, setPlayer] = createSignal(options.players.at(-1)?.id ?? 0)
	const [unitType, setUnitType] = createSignal(options.types[0]?.id ?? '')
	const [prefab, setPrefab] = createSignal(options.prefabs[0]?.id ?? '')
	const [count, setCount] = createSignal(5)
	const [radius, setRadius] = createSignal(4)
	const arm = () => props.client.debugTools.setSpawnTool({ player: player(), unitType: unitType(), count: count() })
	const brush = () => props.client.debugTools.setSpawnTool({ player: player(), unitType: unitType(), count: 1, brush: radius() })
	const armPrefab = () => props.client.debugTools.setSpawnTool({ player: player(), unitType: '', prefab: prefab(), count: 1 })

	return (
		<fieldset class='mt-1 grid grid-cols-[1fr_1fr] gap-[3px] border border-border px-2 pt-1.5 pb-2'>
			<legend class='px-1 text-muted-foreground'>Spawn</legend>
			<Select
				searchable
				size='sm'
				aria-label='Owner'
				value={String(player())}
				options={options.players.map((option) => ({ value: String(option.id), label: option.name }))}
				onValue={(value) => setPlayer(Number(value))}
			/>
			<Select
				searchable
				size='sm'
				aria-label='Type'
				value={unitType()}
				options={options.types.map((option) => ({ value: option.id, label: option.name }))}
				onValue={setUnitType}
			/>
			<NumberField size='sm' aria-label='How many' min={1} max={50} value={count()} onValue={setCount} />
			<Button variant='bare' class={spawnButton} onClick={arm}>
				Place on map
			</Button>
			<NumberField size='sm' aria-label='Brush radius' data-tip='Brush radius' min={1} max={20} value={radius()} onValue={setRadius} />
			<Button
				variant='bare'
				class={spawnButton}
				onClick={brush}
				tip='Drag over the map to fill a circle. For things that stand on the grid, like trees'
			>
				Paint with brush
			</Button>
			<Show when={options.prefabs.length}>
				<Select
					searchable
					size='sm'
					aria-label='Prefab'
					value={prefab()}
					options={options.prefabs.map((option) => ({ value: option.id, label: option.name }))}
					onValue={setPrefab}
				/>
				<Button variant='bare' class={spawnButton} onClick={armPrefab} tip='Puts the whole prefab down where the map is clicked, for the owner'>
					Place prefab
				</Button>
			</Show>
		</fieldset>
	)
}

/** Where the panel plays an effect, as the player picks it */
const FX_WHERE = [
	{ value: 'selected', label: 'On the selected' },
	{ value: 'focus', label: 'Where the camera looks' },
	{ value: 'click', label: 'Where I click' }
]

/**
 * The effects tool of the debug panel: any of the game's effects, or any ready-made one, played on the units selected
 * (following them), where the camera looks, or where the map is clicked (a projectile flies there from the selected);
 * what it played stopped at once, and what is alive of the effects counted
 */
export function FxToolPanel(props: { client: HudClient }) {
	const tools = props.client.debugTools
	const options = untrack(() => tools.fxOptions())
	if (!options.length) return null
	const [effect, setEffect] = createSignal(options.find((option) => option.label === 'heal')?.value ?? options[0].value)
	const [where, setWhere] = createSignal<'selected' | 'focus' | 'click'>('selected')
	const [alive, setAlive] = createSignal({ effects: 0, particles: 0, playing: 0 })
	const timer = setInterval(() => {
		const stats = tools.fxStats() as { effects: number; particles: number } | undefined
		if (stats) setAlive({ effects: stats.effects, particles: stats.particles, playing: tools.fxPlaying.length })
	}, 500)
	onCleanup(() => clearInterval(timer))
	const play = () => {
		const at = where()
		if (at === 'click') tools.setFxTool({ fx: effect() })
		else tools.playFx(effect(), at)
	}
	return (
		<fieldset class='mt-1 grid grid-cols-[1fr_1fr] gap-[3px] border border-border px-2 pt-1.5 pb-2' data-debug-effects>
			<legend class='px-1 text-muted-foreground'>Effects</legend>
			<span class='col-span-2'>
				<Select
					searchable
					size='sm'
					aria-label='Effect'
					value={effect()}
					options={options.map((option) => ({ value: option.value, label: option.label, detail: option.detail, words: option.words }))}
					onValue={setEffect}
				/>
			</span>
			<span class='col-span-2'>
				<Select
					size='sm'
					aria-label='Where'
					value={where()}
					options={FX_WHERE}
					onValue={(value) => setWhere(value as 'selected' | 'focus' | 'click')}
				/>
			</span>
			<Button
				variant='bare'
				class={spawnButton}
				onClick={play}
				tip='On the selected it follows them; where you click, a projectile flies there from the selected'
				data-debug-fx-play
			>
				Play
			</Button>
			<Button variant='bare' class={spawnButton} onClick={() => tools.stopFx()} tip='Stops at once every effect played from here' data-debug-fx-stop>
				Stop all
			</Button>
			<p class='col-span-2 text-[12px] text-muted-foreground tabular-nums' data-debug-fx-stats>
				{alive().playing} from here, {alive().effects} effects, {alive().particles} particles
			</p>
		</fieldset>
	)
}
