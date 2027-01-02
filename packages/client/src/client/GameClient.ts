/**
 * What a game's client is made with (`GameClientOptions`), how its first frames are got ready (`PrepareOptions`), and
 * the client itself by its public name: the client on the renderer (`LiteGameClient`, `lite/client`), which
 * `assembleClient` makes. Types alone here: what names the client's type fetches nothing of it
 */
import type { ErrorPolicy, GameSession, LocalSession, Logger, Vec2 } from '@v12-engine/engine'
import type { AppMixer } from './AppMixer'
import type { Assets, MapPack } from './assets'
import type { ClientRuntime } from './runtime'
import type { QualityPreset } from './quality'
import type { Reconnect } from './screens/connection'
import type { SaveControls } from './screens/saves'
import type { SettingsStore } from './settings'
import type { GameView } from './view'
import type { WarmLook } from './warmLook'
import type { LiteGameClient } from '../lite/client/LiteGameClient'

/**
 * A game shown and played: what `assembleClient` makes and a scene, a game's hooks and the HUD hold. It knows the game
 * through its session only: snapshots of what the player may see come in, commands go out
 *
 * @public
 */
export type GameClient = LiteGameClient

/**
 * How the first frames are got ready behind the loading screen (`client.prepare`): for the warm-up, the scene it is
 * played in (what `GameView.world.warm` decides by, where it is a function) and the scene's own say of it, over the
 * map's and the game's
 *
 * @beta
 */
export interface PrepareOptions {
	/** The scene the game is played in, by name (`runGame`'s) */
	scene?: string
	/** The warm-up for this scene: `false` for none, or what (`WarmLook`) laid over the map's and the game's */
	warm?: false | WarmLook
}

/**
 * What a game's client is made with: the canvas, the player's session and the rest of what it draws and plays
 * through. The renderer is made on the canvas as the client is (`createLiteClient`)
 *
 * @beta
 */
export interface GameClientOptions {
	/** The canvas the client draws the game on */
	canvas: HTMLCanvasElement
	/** 2D canvas stacked on top of the main one */
	overlay: HTMLCanvasElement
	/** The player's seat in the game. Everything the client knows and does goes through it */
	session: GameSession
	/**
	 * Direct access to the simulation, for the debug tools. Only there when the game runs
	 * in the page itself: nothing the player needs may depend on it. `true` for the session itself, when it is one
	 * played in the page: no need to hand the same session over twice
	 */
	debug?: LocalSession | boolean
	/** The logger the client's own is made under (`client.log`): the page's, a tool's. The client's shared one when left out */
	log?: Logger
	/** What the app runs with (`ClientRuntime`): where it keeps things in the browser. The page's when left out */
	runtime?: ClientRuntime
	/** The app's sound, which this game's attaches to: the runtime's (`ClientRuntime.mixer`) in an app, one of its own elsewhere */
	mixer?: AppMixer
	/** The music playing goes on, and this game starts none: a game behind a menu that has music of its own (`MenuDef.music`) */
	keepsMusic?: boolean
	/** The game only plays behind a menu, whose the controller is: from the start, its loading too (`ClientPad.enabled`) */
	behind?: boolean
	/** How the game looks and sounds: the client side of the game module */
	view: GameView
	/** Where the camera starts */
	lookAt?: Vec2
	/** Where the camera starts, by the name of a view of the map (`MapCamera`): over `lookAt` when the map has it */
	startView?: string
	/** The files the map brings with it, looked up before the game's (see `MapPack`) */
	pack?: MapPack
	/**
	 * The game's element on the page, with the canvas and the HUD in it: its theme is put on it, and keys pressed with
	 * the focus elsewhere of the page are not the game's. The canvas's parent when left out
	 */
	root?: HTMLElement
	/**
	 * Where the game's files are: the address the shared folders and the game's own (`GameView.files.assets`) are under, the
	 * app's base when left out (`/`, or what it is deployed under); or the `Assets` to find them with, made by the game
	 */
	assets?: { base?: string } | Assets
	/** Where what the player sets is kept: the browser's when left out (`SettingsStore`) */
	settingsStore?: SettingsStore
	/**
	 * How a dropped connection to a server is got back (`client.connection`): what made the session says, the lobby
	 * (`LobbyController.reconnect`). A drop is lost at once without
	 */
	reconnect?: Reconnect
	/** Whether the picture is drawn with anti-aliasing: as the settings say when left out */
	antialias?: boolean
	/** The quality preset to start at where nothing was set (see `QualityParts.start`) */
	qualityStart?: QualityPreset
	/** Whether the player kept a quality before (`QualityParts.kept`) */
	qualityKept?: boolean
	/**
	 * Saving and loading where the game is played (`SaveControls`): the client's saves are made of it (`client.saves`).
	 * None without
	 */
	saves?: SaveControls
	/**
	 * What a game played in the page comes to when its rules throw, where its rules say nothing (`Rules.onError`):
	 * `'end'` ends it there, and the player is told (`Failure`). The world's own (it throws) when left out
	 */
	errorPolicy?: ErrorPolicy
}

export type { SpawnTool } from './debug/tools'
