/**
 * `@v12-engine/client/hud`: the HUD's parts, given out (S18). Each is a Solid component that takes the client and nothing
 * else (`{ client }`), drawing what the client's HUD draws in its place: a game puts its own HUD together from them,
 * wraps one (`hud.widgets: [{ id: 'card', component: (props) => <Frame>{props.children}</Frame> }]`), or uses one where it
 * likes. What a part needs besides the client it reads from it: where the game is played (`client.menu.scene()`: its
 * name, leaving it, starting over), the saves (`client.saves`), what is selected (`client.ui`). Where they are put is
 * the game's: the client's own HUD puts them by its named places (`HudPlaces`, `client.hud.places`)
 */
import { type JSX, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { HeroPanel as ClientHeroPanel, ShopWindow as ClientShopWindow } from '#client/ui/HeroHud.tsx'
import { Fullscreen as ClientFullscreen } from './CornerButtons'
import { Hud as ClientHud } from './Hud'
import { Outcome as ClientOutcome } from './Outcome'
import { Saves as ClientSaves } from './Saves'
import { Stats as ClientStats } from './Stats'
import { TopBar as ClientTopBar } from './widgets'

/**
 * What every part is given: the client, and nothing else
 *
 * @beta
 */
export interface WidgetProps {
	/** The client around the HUD: its model, commands and settings */
	client: HudClient
}

export { Allies } from './Allies'
export { Chat } from './Chat'
export { Clock } from './Clock'
export { Perf, Title } from './TopBar'
export { MessageLog } from './Log'
export { CommandCard } from './CommandCard'
export { ConnectionBanner } from './Connection'
export { Mute, QuickCast } from './CornerButtons'
export { DialogWidget } from './Dialog'
export { Choice } from './Choice'
export { GamePanel as Status } from './GamePanel'
export { Groups } from './Groups'
export { Heroes, IdleWorkers } from './Heroes'
export { Legend } from './Legend'
export { Minimap, MinimapButtons } from './Minimap'
export { Objectives, QuestLog } from './Objectives'
export { PausedBanner } from './Paused'
export { PauseMenuScreen, SettingsList } from './PauseMenu'
export { Resources } from './Resources'
export { ScoreBoard, ScoreGraph, ScoreScreen as Score, ScoreTable, ScoreWindow } from './Score'
export { SelectionPanel } from './SelectionPanel'
export { heroPanelShown, isHidden, WidgetFrame } from './widget'
/** The HUD's parts as one list: the client's own, the game's, drawn at the places of its layout */
export { clientWidgets, type DrawnWidget, drawnWidgets, HudWidgets, type HudWidgetsAccess, WidgetsAt, useHudWidgets } from './widgets'
/** The pieces the parts are made of, which know nothing of the client: for a game's own HUD */
export * from './pieces'
/** The HUD's model and events for a Solid component of a game's own: what the client's parts are made with */
export { type HudFocus, type HudModelAccess, onHudEvent, useHud } from './use'
export { KeysList } from './Keys'
// what draws a game's run (`runGame`), as the app's: here too, for the map editor's Play here, which knows no app
export { GameMount } from '#client/ui/GameMount.tsx'
export { GeneratorForm, type GeneratorFormState, treesOf, trianglesOf } from '#client/ui/GeneratorForm.tsx'

/**
 * The whole HUD of the client's, as the game's element draws it
 *
 * @beta
 */
export function Hud(props: WidgetProps): JSX.Element {
	return <ClientHud client={props.client} />
}

/**
 * The end of the game: Victory or Defeat, and its buttons (Play again starts the place it is played in over)
 *
 * @beta
 */
export function OutcomeWidget(props: WidgetProps): JSX.Element {
	return <ClientOutcome client={props.client} restart={(from) => props.client.menu.scene().restart?.(from)} />
}

/**
 * The bar along the top: the menu, the title, the clock, what the player has, the buttons (`topBar`). Its three places
 * (`top-bar-left`, `top-bar-center`, `top-bar-right`) have the client's parts and the game's, as the HUD has them
 *
 * @beta
 */
export function TopBar(props: WidgetProps): JSX.Element {
	return <ClientTopBar client={props.client} />
}

/**
 * The window of the frame's times and the renderer (📊), whose switch starts the game over
 *
 * @beta
 */
export function FrameStats(props: WidgetProps): JSX.Element {
	return <ClientStats client={props.client} restart={() => props.client.menu.scene().restart?.()} />
}

/**
 * The saves' button and window, where the game can be saved (`client.saves`): nothing where it cannot
 *
 * @beta
 */
export function Saves(props: WidgetProps): JSX.Element {
	return <Show when={props.client.saves}>{(saves) => <ClientSaves saves={saves()} />}</Show>
}

/**
 * Full screen for the game's element (`client.root`)
 *
 * @beta
 */
export function Fullscreen(props: WidgetProps): JSX.Element {
	return <ClientFullscreen root={props.client.root} />
}

/**
 * The panel of a hero selected alone, while there is one (`client.ui.slot('hero')`)
 *
 * @beta
 */
export function HeroPanel(props: WidgetProps): JSX.Element {
	return <Show when={props.client.ui.slot('hero')}>{(hero) => <ClientHeroPanel client={props.client} hero={hero()} />}</Show>
}

/**
 * The shop's window, while one is open (`client.ui.slot('shop')`)
 *
 * @beta
 */
export function ShopWindow(props: WidgetProps): JSX.Element {
	return <Show when={props.client.ui.slot('shop')}>{(shop) => <ClientShopWindow client={props.client} shop={shop()} />}</Show>
}
