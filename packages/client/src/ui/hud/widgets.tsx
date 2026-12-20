/**
 * The HUD's parts as one list (design review U5): the client's own (`clientWidgets`), each in a place of the layout
 * (`HudPlace`) at an order, and the game's (`GameView.hud.widgets`, `client.hud.widgets`), which add parts of their own or
 * change one of the client's by its id. The HUD draws, at each place, the parts there by their order
 * (`WidgetsAt`); the bars and the side are places too, and the top bar draws its three
 */
import { Key } from '@solid-primitives/keyed'
import { createContext, createMemo, type JSX, Show, useContext } from 'solid-js'
import { clientLog } from '#client/client/log'
import type { HudClient } from '#client/client/hudClient'
import type { HudWidgetDef, HudWidgetProps, HudPlace } from '#client/client/view'
import { Mounted } from '#client/ui/kit/Own.tsx'
import { cn } from '#client/ui/kit/cn'
import { HeroPanel, ShopWindow } from '#client/ui/HeroHud.tsx'
import { Allies } from './Allies'
import { Chat } from './Chat'
import { Choice } from './Choice'
import { Clock } from './Clock'
import { CommandCard } from './CommandCard'
import { ConnectionBanner } from './Connection'
import { Fullscreen, Mute, QuickCast } from './CornerButtons'
import { debugLazy } from './debugLazy'
import { DialogWidget, transmissionClear } from './Dialog'
import { overMap } from './pieces/looks'
import { GamePanel } from './GamePanel'
import { Groups } from './Groups'
import { Heroes, IdleWorkers } from './Heroes'
import { LegendButton, LegendPanel } from './Legend'
import { MessageLog } from './Log'
import { Minimap, MinimapButtons } from './Minimap'
import { Objectives, Timers } from './Objectives'
import { Outcome } from './Outcome'
import { heroPanelShown, isHidden, WidgetFrame } from './widget'
import { PausedBanner } from './Paused'
import { PauseMenuScreen } from './PauseMenu'
import { PingWheel } from './PingWheel'
import { KeyButton, SquareButton } from './pieces/Buttons'
import { Glyph } from './pieces/glyphs'
import { Resources } from './Resources'
import { Saves } from './Saves'
import { ScoreScreen } from './Score'
import { LayoutLayer, Section } from './sections'
import { SelectionPanel } from './SelectionPanel'
import { Stats } from './Stats'
import { Perf, Title } from './TopBar'
import { Button } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'
import { centered } from './console'


const DebugPanel = debugLazy('DebugPanel')

/** A part of the client's own: where it goes and what draws it, and what is drawn around it (a separator) */
interface ClientPart extends HudWidgetDef {
	place: HudPlace
	order: number
	component: (props: HudWidgetProps) => JSX.Element
	/** What is drawn around the part, outside it: there while the part is hidden too */
	around?: (part: JSX.Element) => JSX.Element
	/** Where it goes instead while the console is centred (`HudConsole`): the menu's button in the cluster at the top right */
	centered?: { place: HudPlace; order: number }
}

/** The order of a part of the game's that says none: after the client's own, at its place */
const GAME_ORDER = 500

/**
 * A part as it is drawn now: the client's changed by the game's of its id, or the game's own
 *
 * @beta
 */
export interface DrawnWidget {
	/** Its id: the client's part's (`HudWidget`), or the game's own */
	id: string
	/** Where it is drawn, and among the parts there (the least first) */
	place: HudPlace
	/** Among the parts of its place, the least first: the part's `order`, as the game or the client sets it */
	order: number
	/** A section the player moves (`undefined`), one in the flow of its place (`inline`), or none */
	section: 'inline' | false | undefined
	/** CSS for the element of a part of the game's own */
	style?: string
	/** Whether it is drawn now, as the client's and the game's say (read as a signal) */
	when: () => boolean
	/** The client's own, where it is one: what draws it where the game does not */
	client?: HudWidgetDef
	/** What the game draws in its place, or of its own */
	game?: Pick<HudWidgetDef, 'component' | 'mount'>
}

/**
 * The HUD's parts as the client draws them where the game changes nothing: each a def as a game's is, at a place
 * and an order (tens, so that a game's goes between), with what the client draws it with. What they may do
 * with where the game is played (leave it, start it over) is the client's: `client.menu.scene()`
 *
 * @beta
 */
export function clientWidgets(): readonly HudWidgetDef[] {
	return clientPartsOf()
}

function clientPartsOf(): ClientPart[] {
	const keys = (props: HudWidgetProps) => props.client.keys
	const words = (props: HudWidgetProps) => props.client.words
	return [
		// ---- under the HUD: the screen blacked out, as a cinematic or the game left it: drawn by the renderer in the
		// picture itself (`client.screen`), so the part is a place for a game's own over it
		{ id: 'fade', place: 'backdrop', order: 10, section: false, component: () => <></> },

		// ---- over the map, each placing itself; the bars and the side are places of their own, drawn among them
		{ id: 'console', place: 'over-map', order: 10, section: false, component: (props) => <Console client={props.client} /> },
		{ id: 'topBar', place: 'over-map', order: 20, section: false, component: (props) => <TopBar client={props.client} /> },
		{ id: 'legend', place: 'over-map', order: 40, section: false, component: (props) => <LegendPanel client={props.client} /> },
		{ id: 'log', place: 'over-map', order: 50, section: false, component: (props) => <MessageLog client={props.client} /> },
		{ id: 'status', place: 'over-map', order: 60, component: (props) => <GamePanel client={props.client} /> },
		// where the player may use the debug tools, while it is up (its button on the top bar, Alt+Shift+D): fetched the first time
		// it is, with the rest of the debug tools (`@v12-engine/client/debug`)
		{
			id: 'debug',
			place: 'over-map',
			order: 80,
			when: (client) => client.debugTools.allowed && client.ui.debugOpen(),
			component: (props) => <DebugPanel client={props.client} />
		},
		{ id: 'messages', place: 'over-map', order: 90, component: (props) => <Messages client={props.client} /> },
		{ id: 'lock', place: 'over-map', order: 100, component: (props) => <Lock client={props.client} /> },
		{ id: 'chat', place: 'over-map', order: 110, component: (props) => <Chat client={props.client} /> },
		{ id: 'minimap', place: 'over-map', order: 120, component: (props) => <Minimap client={props.client} /> },
		{ id: 'minimapButtons', place: 'over-map', order: 130, component: (props) => <MinimapButtons client={props.client} /> },
		{ id: 'groups', place: 'over-map', order: 140, component: (props) => <Groups client={props.client} /> },
		{
			id: 'outcome',
			place: 'over-map',
			order: 150,
			component: (props) => <Outcome client={props.client} restart={(from) => props.client.menu.scene().restart?.(from)} />
		},
		{ id: 'objectives', place: 'over-map', order: 160, component: (props) => <Objectives client={props.client} /> },
		// the rules' timers the player is shown (CP5), at the top of the map
		{ id: 'timers', place: 'top', order: 40, component: (props) => <Timers client={props.client} /> },
		// a hero alone has a panel of its own; what is selected else in the middle of the bottom bar
		{
			id: 'heroPanel',
			place: 'over-map',
			order: 170,
			when: (client) => !!client.ui.slot('hero'),
			component: (props) => <Show when={props.client.ui.slot('hero')}>{(hero) => <HeroPanel client={props.client} hero={hero()} />}</Show>
		},
		{
			id: 'shop',
			place: 'over-map',
			order: 190,
			component: (props) => <Show when={props.client.ui.slot('shop')}>{(shop) => <ShopWindow client={props.client} shop={shop()} />}</Show>
		},
		{ id: 'layout', place: 'over-map', order: 1000, section: false, component: (props) => <LayoutLayer client={props.client} /> },

		// ---- the bar along the top: on the left the menu and the quests with their keys and what the game is
		{
			id: 'menuButton',
			place: 'top-bar-left',
			order: 10,
			section: 'inline',
			component: (props) => (
				<KeyButton
					label={words(props).text('ui.menu.title')}
					hotkey={keys(props).key('menu') || keys(props).key('back') || undefined}
					tip={words(props).text(props.client.menu.pauses ? 'ui.hud.menu.waits' : 'ui.hud.menu')}
					aria-haspopup='dialog'
					onPress={() => props.client.menu.show()}
				/>
			)
		},
		{
			id: 'objectivesButton',
			place: 'top-bar-left',
			order: 20,
			section: 'inline',
			when: (client) => client.ui.objectives().length > 0,
			component: (props) => (
				<KeyButton
					label={words(props).text('ui.hud.quests')}
					hotkey={keys(props).key('objectives') || undefined}
					tip={words(props).text('ui.hud.quests.tip')}
					pressed={!props.client.ui.hiddenParts().has('objectives')}
					onPress={() => props.client.hud.hide('objectives', !props.client.ui.hiddenParts().has('objectives'))}
				/>
			)
		},
		{
			id: 'logButton',
			place: 'top-bar-left',
			order: 30,
			section: 'inline',
			component: (props) => (
				<KeyButton
					label={words(props).text('ui.log.title')}
					hotkey={keys(props).key('log') || undefined}
					tip={words(props).text('ui.hud.log.tip')}
					pressed={props.client.ui.logOpen()}
					aria-haspopup='dialog'
					onPress={() => props.client.ui.setLogOpen(!props.client.ui.logOpen())}
				/>
			)
		},
		{ id: 'title', place: 'top-bar-left', order: 40, section: 'inline', component: (props) => <Title client={props.client} /> },
		// the clock hanging from its middle
		{ id: 'clock', place: 'top-bar-center', order: 10, section: 'inline', component: (props) => <Clock client={props.client} /> },
		// on the right what the player has, the frames a second, and the allies, the chat, the sound and the settings
		{ id: 'resources', place: 'top-bar-right', order: 10, section: 'inline', component: (props) => <Resources client={props.client} /> },
		{
			id: 'perf',
			place: 'top-bar-right',
			order: 20,
			section: 'inline',
			component: (props) => <Perf client={props.client} />,
			// the frames a second where the bar has the room: not on a small screen
			around: (part) => <div class='@max-[1500px]:hidden'>{part}</div>
		},
		{ id: 'allies', place: 'top-bar-right', order: 30, section: 'inline', component: (props) => <Allies client={props.client} /> },
		{
			id: 'chatButton',
			place: 'top-bar-right',
			order: 40,
			section: 'inline',
			component: (props) => (
				<SquareButton
					glyph='chat'
					label={words(props).text('ui.hud.chat')}
					hotkey={keys(props).key('chat.allies') || undefined}
					pressed={!!props.client.ui.chatOpen()}
					onPress={(event) => props.client.ui.setChatOpen(props.client.ui.chatOpen() ? null : event.shiftKey ? 'all' : 'allies')}
				/>
			)
		},
		{ id: 'sound', place: 'top-bar-right', order: 50, section: 'inline', component: (props) => <Mute client={props.client} /> },
		{
			id: 'settingsButton',
			place: 'top-bar-right',
			order: 60,
			section: 'inline',
			component: (props) => (
				<SquareButton
					glyph='settings'
					label={words(props).text('ui.menu.settings')}
					aria-haspopup='dialog'
					onPress={() => {
						props.client.menu.show()
						props.client.menu.go('settings')
					}}
				/>
			)
		},

		// ---- the client's other buttons, in a row under the bar's right end: the first at the right
		{ id: 'fullscreen', place: 'tray', order: 10, section: 'inline', component: (props) => <Fullscreen root={props.client.root} /> },
		{
			id: 'stats',
			place: 'tray',
			order: 20,
			section: 'inline',
			component: (props) => <Stats client={props.client} restart={() => props.client.menu.scene().restart?.()} />
		},
		// quick cast is for a game with abilities to cast
		{
			id: 'quickCast',
			place: 'tray',
			order: 30,
			section: 'inline',
			when: (client) => client.session.registry.abilities.all().length > 0,
			component: (props) => <QuickCast client={props.client} />
		},
		{ id: 'legendButton', place: 'tray', order: 40, section: 'inline', component: (props) => <LegendButton client={props.client} /> },
		{
			id: 'layoutButton',
			place: 'tray',
			order: 50,
			section: 'inline',
			component: (props) => (
				<TrayButton
					glyph='layout'
					tip={words(props).text('ui.hud.layout')}
					hotkey={keys(props).key('layout.edit')}
					pressed={props.client.layout.editing()}
					onPress={() => props.client.layout.edit()}
				/>
			)
		},
		{
			id: 'debugButton',
			place: 'tray',
			order: 60,
			section: 'inline',
			when: (client) => client.debugTools.allowed,
			component: (props) => (
				<TrayButton
					glyph='debug'
					tip={words(props).text(props.client.ui.debugOpen() ? 'ui.hud.debug.close' : 'ui.hud.debug.open')}
					hotkey={keys(props).key('debug.panel')}
					pressed={props.client.ui.debugOpen()}
					onPress={() => props.client.hud.showDebug()}
				/>
			)
		},
		{
			id: 'saves',
			place: 'tray',
			order: 70,
			section: 'inline',
			when: (client) => !!client.saves,
			component: (props) => <Show when={props.client.saves}>{(saves) => <Saves saves={saves()} />}</Show>
		},
		{
			id: 'leave',
			place: 'tray',
			order: 80,
			section: 'inline',
			when: (client) => !!client.menu.scene().leave,
			component: (props) => (
				<Show when={props.client.menu.scene().leave}>
					{(leave) => (
						<Button variant='face' size='sm' tip={words(props).text('ui.hud.leave')} onClick={() => leave().run()}>
							<Glyph name='leave' size={15} />
							{words(props).text(leave().label)}
						</Button>
					)}
				</Show>
			)
		},

		// ---- down the left under the bar: the heroes, the idle workers under them
		{ id: 'heroes', place: 'side', order: 10, section: 'inline', component: (props) => <Heroes client={props.client} /> },
		{ id: 'idle', place: 'side', order: 20, section: 'inline', component: (props) => <IdleWorkers client={props.client} /> },

		// ---- on the bottom bar: what is selected in its middle (but beside a hero's panel), the card in its corner
		{
			id: 'selection',
			place: 'bottom-bar-center',
			order: 10,
			section: 'inline',
			when: (client) => !heroPanelShown(client),
			component: (props) => (
				<Show when={props.client.ui.selection().length}>
					<SelectionPanel client={props.client} />
				</Show>
			)
		},
		{ id: 'card', place: 'bottom-bar-right', order: 10, section: 'inline', component: (props) => <CommandCard client={props.client} /> },

		// ---- over all of it, there while the HUD is hidden for a cinematic too
		{
			id: 'cinematic',
			place: 'overlay',
			order: 10,
			section: false,
			component: (props) => (
				<Show when={props.client.ui.cinematic()}>
					<CinematicFrame client={props.client} />
				</Show>
			)
		},
		{ id: 'dialog', place: 'overlay', order: 20, section: false, component: (props) => <DialogWidget client={props.client} /> },
		{ id: 'choice', place: 'overlay', order: 30, section: false, component: (props) => <Choice client={props.client} /> },
		{ id: 'paused', place: 'overlay', order: 40, section: false, component: (props) => <PausedBanner client={props.client} /> },
		{ id: 'connection', place: 'overlay', order: 50, section: false, component: (props) => <ConnectionBanner client={props.client} /> },
		{ id: 'menu', place: 'overlay', order: 60, section: false, component: (props) => <PauseMenuScreen client={props.client} /> },
		// the score screen, while it is open (`client.score.show()`): from the end of the game, or in code
		{
			id: 'score',
			place: 'overlay',
			order: 70,
			section: false,
			component: (props) => (
				<Show when={props.client.score?.counted}>
					<ScoreScreen client={props.client} />
				</Show>
			)
		},
		// the wheel of pings, while it is held open (`client.pingWheel`)
		{ id: 'pingWheel', place: 'overlay', order: 80, section: false, component: (props) => <PingWheel client={props.client} /> }
	]
}

/**
 * What the HUD stands on, in the theme's colours and nothing to click. Where the console is centred (`HudConsole`):
 * nothing, its three frames stand on the map by themselves. In the corners: a band along the bottom that the minimap,
 * what is selected and the card sit on, the map fading into it
 */
function Console(props: { client: HudClient }) {
	return (
		<Show when={!centered(props.client)}>
			<div class='absolute inset-x-0 bottom-0 h-(--vg-hud-bottom-bar) bg-[linear-gradient(to_top,var(--vg-frame-face)_0%,color-mix(in_srgb,var(--vg-frame-face)_80%,transparent)_55%,transparent_100%)]' />
		</Show>
	)
}

/**
 * Over the view while a cinematic plays: how to skip it. The bars are the picture's own, drawn by the renderer
 * (`client.screen`), and the hint sits inside them (`ui.screenBox`)
 */
function CinematicFrame(props: { client: HudClient }) {
	const info = () => props.client.ui.cinematic()
	const box = () => props.client.ui.screenBox()
	const words = useWords()
	return (
		<div
			class='pointer-events-none absolute'
			data-cinematic-frame
			style={{ left: `${box().x * 100}%`, top: `${box().y * 100}%`, width: `${box().w * 100}%`, height: `${box().h * 100}%` }}
		>
			<Show when={info()?.skippable}>
				<Button
					variant='bare'
					class='pointer-events-auto absolute end-4 bottom-3 font-text text-[13px] text-muted-foreground hover:text-foreground'
					onClick={() => props.client.skipCinematic()}
				>
					{props.client.keys.key('back')
						? words.text('ui.cinematic.skip.key', { key: props.client.keys.key('back') })
						: words.text('ui.cinematic.skip')}
				</Button>
			</Show>
		</div>
	)
}

/** The messages over the map, above the bottom bar: what was said to the player, and what the mode asks for */
function Messages(props: { client: HudClient }) {
	const ui = () => props.client.ui
	return (
		<div
			class={`absolute bottom-(--vg-hud-above-console) left-1/2 grid -translate-x-1/2 justify-items-center gap-1 text-center ${overMap}`}
			// over a transmission up now, not under it (`transmissionClear`)
			style={{ bottom: transmissionClear(props.client) }}
			data-hud-messages
		>
			<Key each={ui().messages()} by={(message) => message.id}>
				{(message) => (
					<p
						// in, a while, and out before it goes: as long as it is shown
						class={cn(
							'animate-message font-display text-[19px] leading-[normal] font-bold',
							message().kind === 'info' ? 'text-foreground' : message().kind === 'hint' ? 'text-accent' : 'text-danger'
						)}
						style={{ 'animation-duration': `${message().seconds}s` }}
					>
						{message().text}
					</p>
				)}
			</Key>
			<Show when={ui().mode().hint}>{(hint) => <p class='text-[16px] text-accent'>{hint()}</p>}</Show>
		</div>
	)
}

/** The lock of what is selected, on the card: clicks on the map leave the selection as it is */
function Lock(props: { client: HudClient }) {
	const ui = () => props.client.ui
	const words = useWords()
	return (
		<Show when={ui().selection().length}>
			<Button
				variant='bare'
				class={`vg-plate absolute end-(--vg-hud-console-end) bottom-[calc(var(--vg-hud-card-height)+24px)] flex h-[24px] items-center px-2 text-[11px] font-semibold ${ui().selectionLocked() ? 'text-key-letter' : 'text-muted-foreground'}`}
				tip={
					props.client.keys.key('selection.lock')
						? words.text('ui.lock.tip.key', { key: props.client.keys.key('selection.lock') })
						: words.text('ui.lock.tip')
				}
				aria-pressed={ui().selectionLocked() ? 'true' : 'false'}
				data-lock
				onClick={() => props.client.controller.setSelectionLocked(!props.client.controller.selectionLocked)}
			>
				{ui().selectionLocked() ? `🔒 ${words.text('ui.lock.locked')}` : `🔓 ${words.text('ui.lock.lock')}`}
			</Button>
		</Show>
	)
}

/** A small square of the tray */
function TrayButton(props: { glyph: string; tip: string; hotkey?: string; pressed?: boolean; onPress: () => void }) {
	return (
		<Button
			variant='face'
			size='square-sm'
			class='leading-none'
			tip={props.tip}
			data-tip-key={props.hotkey || undefined}
			aria-label={props.tip}
			aria-pressed={props.pressed ? 'true' : 'false'}
			onClick={() => props.onPress()}
		>
			<Glyph name={props.glyph} size={16} />
		</Button>
	)
}

// ---- the parts as they are drawn: the client's changed by the game's, and the game's own

/**
 * The parts as they are drawn now: the client's, each changed by the game's parts of its id (the last one's say for
 * what it says), and the game's own, which must say their place. A signal
 *
 * @internal
 */
export function drawnWidgets(client: HudClient, own: readonly HudWidgetDef[]): () => DrawnWidget[] {
	const builtIn = own as readonly ClientPart[]
	return createMemo(() => {
		const games = client.hud.widgets.list()
		const byId = new Map<string, HudWidgetDef[]>()
		for (const part of games) byId.set(part.id, [...(byId.get(part.id) ?? []), part])
		const merged = (changes: readonly HudWidgetDef[]) => Object.assign({}, ...changes.map((change) => withoutUndefined(change))) as HudWidgetDef
		// the client's own parts where the console puts them (`HudConsole`)
		const centred = centered(client)
		const drawn: DrawnWidget[] = builtIn.map((base) => {
			const change = merged(byId.get(base.id) ?? [])
			byId.delete(base.id)
			// (where the game puts it itself, at the client's own order there)
			const own = (centred && !change.place && base.centered) || base
			return {
				id: base.id,
				place: change.place ?? own.place,
				order: change.order ?? own.order,
				section: 'section' in change ? change.section : base.section,
				style: change.style ?? base.style,
				// the client's own say (a debug panel where it may be used) and the game's, both
				when: () => (!base.when || base.when(client)) && (!change.when || change.when(client)),
				client: base,
				game: change.component || change.mount ? { component: change.component, mount: change.mount } : undefined
			}
		})
		let index = 0
		for (const [id, changes] of byId) {
			const part = merged(changes)
			if (!part.place) {
				clientLog.warn('hud', `the HUD part ${id} says no place (HudWidgetDef.place): put over the map`)
			}
			drawn.push({
				id,
				place: part.place ?? 'over-map',
				order: part.order ?? GAME_ORDER + index++ / 1000,
				section: part.section,
				style: part.style,
				when: () => !part.when || part.when(client),
				game: { component: part.component, mount: part.mount }
			})
		}
		return drawn
	})
}

/** A change of a part without what it leaves out: what it says, and nothing over what another said */
const withoutUndefined = (part: HudWidgetDef): Partial<HudWidgetDef> =>
	Object.fromEntries(Object.entries(part).filter(([, value]) => value !== undefined)) as Partial<HudWidgetDef>

/**
 * The parts of the HUD as its places draw them (`WidgetsAt`), and whether one is drawn now
 *
 * @beta
 */
export interface HudWidgetsAccess {
	/** The parts at a place, by their order */
	at(place: HudPlace): DrawnWidget[]
	/** Whether a part is drawn now: it is there, its `when` says so, and it is not hidden */
	shown(id: string): boolean
}

const PartsContext = createContext<HudWidgetsAccess>()

/**
 * Gives the HUD's places the parts as they are drawn: the client's (`clientWidgets`) changed by the game's. What the
 * client's HUD puts around its parts; a game's own HUD made of the client's bars puts one around them too
 *
 * @beta
 */
export function HudWidgets(props: { client: HudClient; parts: readonly HudWidgetDef[]; children: JSX.Element }) {
	const drawn = drawnWidgets(props.client, props.parts)
	const byPlace = createMemo(() => {
		const places = new Map<HudPlace, DrawnWidget[]>()
		for (const part of drawn()) places.set(part.place, [...(places.get(part.place) ?? []), part])
		for (const parts of places.values()) parts.sort((a, b) => a.order - b.order)
		return places
	})
	const access: HudWidgetsAccess = {
		at: (place) => byPlace().get(place) ?? [],
		shown: (id) => {
			const part = drawn().find((each) => each.id === id)
			return !!part && part.when() && !isHidden(props.client, id)
		}
	}
	return <PartsContext.Provider value={access}>{props.children}</PartsContext.Provider>
}

/**
 * The parts of the HUD as the places around draw them: those of `HudWidgets`, or the client's own with the game's
 *
 * @beta
 */
export function useHudWidgets(client: HudClient): HudWidgetsAccess {
	const given = useContext(PartsContext)
	if (given) return given
	// drawn alone (a game's own HUD with one of the client's bars in it): the client's parts, as the HUD would have them
	const drawn = drawnWidgets(client, clientPartsOf())
	return {
		at: (place) =>
			drawn()
				.filter((part) => part.place === place)
				.sort((a, b) => a.order - b.order),
		shown: (id) => !!drawn().find((part) => part.id === id && part.when()) && !isHidden(client, id)
	}
}

/**
 * The parts at a place of the HUD, by their order: each the client's own (drawn as the game changed it) or the game's.
 * `only` draws the one of that id alone
 *
 * @beta
 */
export function WidgetsAt(props: { client: HudClient; place: HudPlace; only?: string }) {
	const parts = useHudWidgets(props.client)
	const shown = () => parts.at(props.place).filter((part) => props.only === undefined || part.id === props.only)
	return (
		<Key each={shown()} by={(part) => part.id}>
			{(part) => <DrawHudWidget client={props.client} widget={part()} />}
		</Key>
	)
}

/** A widget as it is drawn: the client's, through `WidgetFrame` (hidden, or the game's in its place); the game's own, in an element of its own */
function DrawHudWidget(props: { client: HudClient; widget: DrawnWidget }) {
	const part = () => props.widget
	const own = part().client as ClientPart | undefined
	if (own) {
		const drawn = () => (
			<Show when={part().when()}>
				<WidgetFrame client={props.client} name={part().id} section={part().section}>
					{own.component({ client: props.client, widget: own.id })}
				</WidgetFrame>
			</Show>
		)
		return own.around ? own.around(drawn()) : drawn()
	}
	const free = part().place === 'over-map'
	const content = () => {
		const game = part().game!
		const element = (inner: JSX.Element | undefined, mount?: (element: HTMLElement) => () => void) =>
			mount ? (
				<Mounted class={cn('pointer-events-auto', free && 'absolute')} style={part().style} data-hud-part={part().id} mount={mount} />
			) : (
				<div class={cn('pointer-events-auto', free && 'absolute')} style={part().style} data-hud-part={part().id}>
					{inner}
				</div>
			)
		if (game.mount) return element(undefined, (target) => game.mount!(target, props.client))
		return element(game.component?.({ client: props.client, widget: part().id }))
	}
	return (
		<Show when={part().when() && !isHidden(props.client, part().id)}>
			{part().section === false ? (
				content()
			) : (
				// a section the player moves and scales (see `client.layout`): in the flow of a place's row or column
				<Section client={props.client} id={part().id} inline={part().section === 'inline' || !free}>
					{content()}
				</Section>
			)}
		</Show>
	)
}

/**
 * The bar along the top (the part `topBar`), the way the RTS HUD design has it: three plaques of the skin's metal
 * hanging from the top. On the left plaque the menu and the quests with their keys and what the game is (`title`); the
 * clock in a crest hanging from the middle (`clock`); on the right plaque what the player has (`resources`), the
 * frames a second (`perf`), and the allies, the chat, the sound and the settings. Its three are places of the HUD
 * (`top-bar-left`, `top-bar-center`, `top-bar-right`): what is in each is parts of their own, by their order, the
 * game's among them; a plaque with nothing on it is not drawn. The client's other buttons are in the tray under the
 * right plaque (`tray`)
 */
export function TopBar(props: { client: HudClient }): JSX.Element {
	const parts = useHudWidgets(props.client)
	const any = (place: HudPlace) => parts.at(place).some((part) => part.when())
	return (
		<div class='@container pointer-events-none absolute inset-x-0 top-0 h-0' data-top-bar>
			<Show when={any('top-bar-left')}>
				<div class='vg-plaque absolute start-0 top-0 max-w-[calc(50%-120px)]' data-plaque='start'>
					<div class='vg-plaque-content min-w-0 gap-[5px] ps-3 pe-[46px]' data-hud-place='top-bar-left'>
						<WidgetsAt client={props.client} place='top-bar-left' />
					</div>
				</div>
			</Show>
			<div class='absolute top-0 left-1/2 -translate-x-1/2' data-hud-place='top-bar-center'>
				<WidgetsAt client={props.client} place='top-bar-center' />
			</div>
			<Show when={any('top-bar-right')}>
				<div class='vg-plaque absolute end-0 top-0 max-w-[calc(50%-120px)]' data-plaque='end' data-hud-top-right>
					<div class='vg-plaque-content min-w-0 justify-end gap-[15px] ps-[50px] pe-2.5 @max-[1500px]:gap-2.5' data-hud-place='top-bar-right'>
						<WidgetsAt client={props.client} place='top-bar-right' />
					</div>
				</div>
			</Show>
		</div>
	)
}
