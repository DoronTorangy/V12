import type { GameSession, LogRing, PlayerId, PlayerPingKind, PlayerState, Vec2 } from '@v12-engine/engine'
import type { ClientRuntime } from './runtime'
import type { Actions } from './actions'
import type { ConnectionController } from './screens/connection'
import type { EndingsController } from './screens/endings'
import type { PauseMenu } from './screens/menu'
import type { LiteDebugTools as DebugTools } from '../lite/client/debugTools'
import type { DialogLook, DialogQueue } from './dialog'
import type { Portraits } from './cinematics/portrait'
import type { HudApi } from './game/hud'
import type { PingWheel } from './game/pingWheel'
import type { ClientScore } from './score'
import type { GameClient } from './GameClient'
import type { GameClientApi } from './clientApi'

import type { HudLayout } from './layout'
import type { Quality } from './qualityClass'
import type { SavesController } from './screens/saves'
import type { Words } from './language'
import type { Settings } from './settings'
import type { SoundPlayer } from './SoundPlayer'
import type { Ui } from './ui'
import type { GameView } from './view'

/*
 * What the HUD reads of the client and acts through (S20, U6): the documented part of `GameClient`, and nothing else.
 * The client's own HUD parts are given it (`ui/hud`, checked by `scripts/lint/layers.mjs`), and so is a game's own HUD
 * made of them: whatever one of them does, a game's code can do too. It is an object of its own (`GameClient.forHud`),
 * not the client under a narrower type: no renderer, no world, nothing to cast back to the client (`architecture.test`)
 */

/**
 * What a HUD does on the player's behalf: what a click on one of its buttons does. The player's hands
 * (`client.controller`), as far as a HUD goes
 *
 * @beta
 */
export interface PlayerActions {
	/** Selects these entities, or adds them to what is selected */
	select(ids: number[], options?: { add?: boolean }): void
	/** Whether clicks and boxes on the map leave the selection as it is: set from code, or by the player's key */
	readonly selectionLocked: boolean
	/** Locks or unlocks the selection against clicks and boxes */
	setSelectionLocked(on: boolean): void
	/** Selects a worker with nothing to do, the next each time; all of them with `all`. False when there is none */
	selectIdleWorker(all?: boolean): boolean
	/** Selects the player's hero by its place among theirs. False when there is none there */
	selectHero(index: number): boolean
	/** Makes the units of a type, among what is selected, the ones the command card is for */
	activateSubgroup(id: number): void
	/** Control groups: what is selected kept under a number, selected again (added with `add`), forgotten, moved */
	assignGroup(number: number): void
	/** Selects the control group with this number, adding to the selection with `add`; false when it is empty */
	recallGroup(number: number, add?: boolean): boolean
	/** Forgets the control group with this number */
	deleteGroup(number: number): void
	/** Moves a control group from one number to another */
	moveGroup(from: number, to: number): void
	/** Presses a button of the command card by its id, as a click does; queued after what is under way with `queue` */
	press(id: string, queue?: boolean): boolean
	/** Turns a button's casting by itself on or off */
	toggleAutocast(buttonId: string): void
	/** Takes a unit out of a building's queue by its place in it */
	cancelTraining(building: number, index: number): void
	/** Uses an item of the hero's by its slot, and picks one up to drop or hand over */
	useItem(item: number, queue?: boolean): void
	/** Puts an item a hero of the player's carries into another of its slots, from 0: what was there goes where it came from @beta */
	moveItem(hero: number, item: number, slot: number): void
	/** Picks up the item in this slot to drop or hand over */
	startDrop(item: number): void
	/** Quick cast: a key casts at the pointer at once, without a click to say where */
	readonly quickCast: boolean
	/** Turns quick cast on or off */
	setQuickCast(on: boolean): void
	/** Gives an ally some of a resource the player has */
	give(to: PlayerId, resource: string, amount: number): void
	/** Shares control of the player's units, or their team's sight, with an ally, or no longer */
	share(ally: PlayerId, what: { control?: boolean; vision?: boolean }): void
	/** Says a line of chat: to the player's side, or to everyone */
	chat(text: string, to?: 'allies' | 'all'): void
	/** Pings a spot of the map for the player's allies (or everyone): the minimap's button pings where the view looks @beta */
	ping(point: Vec2, kind?: PlayerPingKind, to?: 'allies' | 'all'): void
	/** The formation the player's orders to a point take, by id: the rules' when undefined @beta */
	readonly formation: string | undefined
	/** Sets the formation the player's orders take, by id; `undefined` for the rules' */
	setFormation(id: string | undefined): void
	/** The id of the button the pointer is over, for what the screen shows of it (its range on the ground): `hover(id)` as it comes over one, `hover(undefined)` as it leaves */
	readonly hovered: string | undefined
	/** Tells the HUD which command button the pointer is over, or none */
	hover(id: string | undefined): void
	/** Learns a hero's ability, by its id or its place among the hero's: false where it cannot be learned now */
	learn(ability: string | number): boolean
	/** Opens the shop the selection is at, or closes it: false where there is none */
	toggleShop(): boolean
	/** Buys an item of the shop that is open, and sells one of the hero's by its slot */
	buy(item: string): void
	/** Sells the hero's item in this slot */
	sell(item: number): void
	/** Takes the latest purchase of the hero the shop is open for back, or the one named (`ShopInfo.undo`, `ShopSettings.undo`) */
	undoBuy(purchase?: number): void
}

/**
 * What a HUD reads of the session the game is played through: what the game is, who plays, how fast it goes, where to
 * start over from, and what the debug tools see where the player may use them
 *
 * @beta
 */
export interface HudSession extends Pick<GameSession, 'registry' | 'playerId' | 'tickRate' | 'can'> {}

/**
 * The client, as a HUD has it (`client` of each of the HUD's parts, and of what a game draws in them): the HUD's state
 * (`ui`), the player's hands (`controller`), the keys, settings, menus, saves and the rest of what is documented.
 * Made by `GameClient.forHud()`; a test makes one of its own (`testHudClient` of `@v12-engine/client/testing`)
 *
 * @public
 */
export interface HudClient {
	/** What the player sees, as signals */
	readonly ui: Ui
	/** The player's hands, as far as a HUD goes */
	readonly controller: PlayerActions
	/** The session the HUD reads: the registry, who plays, the tick rate and what the player can do */
	readonly session: HudSession
	/** Where the view looks: a HUD's button that shows something moves it there */
	readonly camera: {
		lookAt(point: Vec2): void
		/** Where the view looks, on the ground @beta */
		readonly focus: Vec2
	}
	/**
	 * What the client knows of the world, to read: what the rules report (`RuleSettings.report`: a game's own part draws
	 * it), the players (their names, colours, resources), and how many entities, for the numbers of the debug tools
	 */
	readonly state: {
		readonly report: Readonly<Record<string, unknown>>
		readonly players: ReadonlyMap<PlayerId, PlayerState>
		readonly entities: { readonly size: number }
	}
	/** The keys and what they do (the game's own actions are run with the whole client: they are the game's code) */
	readonly keys: Actions<GameClientApi>
	/** Where the player moved and scaled the HUD's parts (the layout mode) */
	readonly layout: HudLayout
	/** The game's view: what it says of its HUD, its looks */
	readonly view: GameView
	/** The pause menu: its pages, its lines (`menu.run` runs one) */
	readonly menu: PauseMenu
	/** The saves of where the game is played, where it has any */
	readonly saves?: SavesController
	/** The page's element the game is drawn in */
	readonly root: HTMLElement
	/** Giving up, a pause on a server */
	readonly endings: EndingsController
	/** The player's settings: read, set, put back */
	readonly settings: Settings
	/** What the client says things in: the player's language, the words of a key, a message or a name in it */
	readonly words: Words
	/** The HUD's own: its events, its parts, what is hidden */
	readonly hud: HudApi
	/** The connection to a server, where the game is played on one */
	readonly connection: ConnectionController
	/** How much is asked of the graphics card */
	readonly quality: Quality
	/** What a button of an ability says of it */
	abilityTip: GameClient['abilityTip']
	/** How fast the game goes, 0 paused; set where the player may */
	speed: number
	/**
	 * Holds the picture still, as the pause menu does, until what it gives back is called: units, effects and weather stay where they are. For a
	 * screen of the game's own over the world (its end); the game itself is held with `speed`
	 */
	freeze(): () => void
	/** What the game is heard through */
	readonly sounds: SoundPlayer
	/** The talk: its lines, the next, its look */
	readonly dialog: DialogQueue
	/** Moves the talk on: the line typed out at once, or the next */
	skipLine(): void
	/** Changes how the talk is drawn while the game runs; `null` puts the view's back */
	setDialogLook(look: Partial<DialogLook> | null): void
	/** The portraits: a box of the HUD's (the selection's, a speaker's), a line's face */
	readonly portraits: Portraits
	/** Skips the cinematic playing, where it may be skipped */
	skipCinematic(): void
	/** Runs one of the game's actions (`GameView.hud.actions`) by its id */
	runAction(id: string): void
	/** What the client logged, for the debug panel's log */
	readonly logs: LogRing
	/** Draws the minimap into a canvas of the HUD's; gives back what stops it */
	attachMinimap(canvas: HTMLCanvasElement): () => void
	/** The debug tools: their switches, numbers, buttons and measures, where the player may use them */
	readonly debugTools: DebugTools
	/** The ping wheel's state */
	readonly pingWheel: PingWheel
	/** The score: its stats, the players counted */
	readonly score: ClientScore
	/** What the app runs with: where it keeps things in the browser */
	readonly runtime: ClientRuntime
}

/**
 * The client as a HUD has it, of a `GameClient`: each member read through to the client's as it is now (the saves come
 * later, the speed changes), nothing else of it reachable. `GameClient.forHud()` keeps the one it made
 *
 * @internal
 */
export function hudClientOf(client: GameClientApi & Pick<GameClient, 'attachMinimap'>): HudClient {
	return {
		get ui() {
			return client.ui
		},
		get controller() {
			return client.controller
		},
		get session() {
			return client.session
		},
		get camera() {
			return client.camera
		},
		get state() {
			return client.state
		},
		get keys() {
			return client.keys
		},
		get layout() {
			return client.layout
		},
		get view() {
			return client.view
		},
		get menu() {
			return client.menu
		},
		get saves() {
			return client.saves
		},
		get root() {
			return client.root
		},
		get runtime() {
			return client.runtime
		},
		get endings() {
			return client.endings
		},
		get settings() {
			return client.settings
		},
		get words() {
			return client.words
		},
		get hud() {
			return client.hud
		},
		get connection() {
			return client.connection
		},
		get quality() {
			return client.quality
		},
		abilityTip: (...args) => client.abilityTip(...args),
		get speed() {
			return client.speed
		},
		set speed(value) {
			client.speed = value
		},
		get sounds() {
			return client.sounds
		},
		get dialog() {
			return client.dialog
		},
		skipLine: () => client.skipLine(),
		setDialogLook: (look) => client.setDialogLook(look),
		get portraits() {
			return client.portraits
		},
		freeze: () => client.freeze(),
		skipCinematic: () => client.skipCinematic(),
		runAction: (id) => client.runAction(id),
		get logs() {
			return client.logs
		},
		attachMinimap: (canvas) => client.attachMinimap(canvas),
		get debugTools() {
			return client.debugTools
		},
		get pingWheel() {
			return client.pingWheel
		},
		get score() {
			return client.score
		}
	}
}
