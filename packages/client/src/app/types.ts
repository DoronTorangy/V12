import type { AutosaveOptions } from '#client/client/autosave'
import type { GameClient, LoadedGame } from '#client/client/index'
import type { ClientRuntime } from '#client/client/runtime'
import type { GameMap, GeneratorOptions, NavigationBuilds, WorldSave } from '@v12-engine/engine'
import type { MapBeingEdited } from '#client/client/maps/editing'
import type { LoadingLook } from '#client/ui/GameMount.tsx'
import type { ErrorLook } from '#client/ui/ErrorScreen.tsx'
import type { CrashReport } from '#client/client/crash'
import type { GameRunContext, ReplayChoice } from '#client/client/run'
import type { Own } from '#client/client/own'
import type { Scenes } from './scenes'
import type { JSX } from 'solid-js'

/**
 * What any scene may be opened with (`SceneArgs`): a map, mods, a save to go on from, a map to generate, the map being
 * edited. What is a scene's own (a mission, a replay, a server's address) is its args' type (`SceneRef<A>`)
 *
 * @beta
 */
export type SharedSceneArgs = {
	/** A map kept in the browser by the editor, by its id; for the game of `appScenes`, a name of its `maps` */
	map?: string
	/** Mods to play the game with, by id */
	mods?: string[]
	/** A save to go on from, instead of a new game: a checkpoint, for "Retry from wave 6" */
	from?: WorldSave
	/**
	 * A map to make with the game's generator (`Rules.generator`), in place of the scene's own: what a random
	 * map's scene (`randomMapScene`) hands its game. The same options make the same map
	 */
	generated?: GeneratorOptions
	/**
	 * A map handed over as it is, by the editor's own Play: in place of one kept in the browser (`map`), with the files
	 * it brings, who plays, where the view starts and whether everything is seen
	 */
	editing?: MapBeingEdited
}

/**
 * What a scene is opened with: what any scene may be (`SharedSceneArgs`), and its own (`A`: `{ mission: string }`)
 *
 * @beta
 */
export type SceneArgs<A extends object = {}> = SharedSceneArgs & A

/**
 * A scene by its id, with what it is opened with (`A`): what names a scene to go to (`goTo`, `exit.scene`, a menu's
 * button, the list's line, the editor's Play) takes one. Every scene is one, so a scene is named by the scene itself;
 * `sceneRef(id)` names one made further on, or in another module. `startApp` checks once, as it starts, that every one
 * an app names is one of its scenes (U2)
 *
 * @beta
 */
export interface SceneRef<A extends object = {}> {
	/** The scene's id, by which `goTo`, a menu's button and the page's address name it */
	readonly id: string
	/** What it is opened with, as a type alone: never set */
	readonly opens?: A
}

/**
 * A scene named by its id, before it is there to name itself (one made further on, or in another module): `A` is
 * what it is opened with
 *
 * @public
 */
export const sceneRef = <A extends object = {}>(id: string): SceneRef<A> => ({ id })

/**
 * Opens a scene, ending the one shown as it comes in (`SceneTransition`), with what it takes. With no scene, the one the app starts with (`startApp`'s
 * `start`: a game's start screen), or the list of scenes where it starts with none
 *
 * @beta
 */
export interface GoTo {
	/** Opens the scene `scene` names with `args`, typed by the scene's own arguments */
	<A extends object>(scene?: SceneRef<A>, args?: SceneArgs<A>): void
	/** Opens one by its id alone, as the page's address or a save names it: what it is opened with is not checked */
	(scene?: string, args?: SceneArgs<Record<string, unknown>>): void
}

/**
 * What a game scene is loaded with (`GameScene.load`): what every scene is given (what it was opened with, the way to
 * others, the app's scenes, its runtime and the builder of its worlds' navigations: as `SceneOpenContext`), and the
 * canvases the game is drawn on
 *
 * @beta
 */
export interface SceneContext<A extends object = {}> extends Omit<SceneOpenContext<A>, 'render' | 'hold'> {
	/** The canvas the game's world is drawn on */
	canvas: HTMLCanvasElement
	/** The canvas drawn over the world's (the 2D layer of markers and effects) */
	overlay: HTMLCanvasElement
	/** The game's element, with the canvases in it */
	root: HTMLElement
	/**
	 * What the scene's run asks of the client it makes (its saves, what it comes to when its rules throw): for
	 * `assembleClient`, as it is (`{ ...context.client, canvas, overlay, view }`)
	 */
	client: GameRunContext['client']
	/** How far the game is in being got ready, for the loading screen (`GameSource.progress`) */
	progress?: GameRunContext['progress']
}

/**
 * Something the app shows, one at a time (U2): every scene is this shape, whatever it shows. It draws itself into the
 * element it is given (`open`) and gives back what takes it away again: going to another scene ends the one shown,
 * a game disposed with everything it holds (its engine, its canvas, its sounds, its listeners), once the next one is
 * ready and has come in over it (`SceneOpenContext.hold`, `SceneTransition`). A scene of a game's own (a campaign map, a lobby, a hero draft) is one as it is; a game, a menu and a
 * scene fetched as it opens are ones their makers build (`gameScene`, `menuScene`, `lazyScene`), with more on them
 *
 * @public
 */
export interface Scene<A extends object = any> extends SceneRef<A> {
	/** The scene's id, by which `goTo`, a menu's button and the page's address name it */
	readonly id: string
	/** Said where it is named (its button, the list, while it loads); the app may give it another after */
	name: string
	/**
	 * Draws the scene into `element`, as it is opened with `context`. Gives back what takes it away again, as another
	 * scene opens. `context.render` draws a Solid component there under the app's own (its overlays)
	 */
	open(element: HTMLElement, context: SceneOpenContext<A>): () => void
	/** What it is, where it cannot be told from it (a scene fetched as it opens): `sceneKind` tells the rest */
	readonly kind?: SceneKind
	/** What of the game it shows, for what opens that elsewhere: the map it plays, the cinematic it is (the editor's Project panel) */
	readonly shows?: SceneShows
	/**
	 * The scenes it names (its way out, a menu's buttons, the scene it plays): what `startApp` checks the app has, as it
	 * starts (`missingScenes`). A scene fetched as it opens is given them as it is made, so they are checked before
	 */
	readonly names?: readonly SceneRef<any>[]
	/** How it comes in over the scene before (`SceneTransition`): as the app says when left out */
	transition?: SceneTransition
	/**
	 * Fetches the scene's files ahead of its opening, with nothing drawn (`app.warm`, `MenuDef.warm`): what the client's game
	 * scenes do of themselves. Its code is fetched before: this is for what its code says. What fails here is said and forgotten
	 */
	warmFiles?(context: { args: SceneArgs<A>; runtime: ClientRuntime }): Promise<void>
}

/**
 * How a scene comes in over the one before, once it is ready: `fade` (the default: `--animate-scene-in`, as long as
 * `--vg-motion` says), `slide` (in from the side as it fades: `--animate-scene-slide`, what the scene before has of
 * `classes.motion.leaves` sliding off under it), `cut`, or a component of the game's own (`SceneTransitionProps`).
 * Where the player or the system asks for no motion, every one of them is a cut
 *
 * @beta
 */
export type SceneTransition = 'fade' | 'slide' | 'cut' | ((props: SceneTransitionProps) => JSX.Element)

/**
 * What a transition of a game's own is given: the two scenes' elements, the new one over the old and shown (hiding it
 * first and moving either is the transition's), and what it calls as it is over, which ends the scene before. What it
 * draws is over both, and goes then
 *
 * @beta
 */
export interface SceneTransitionProps {
	/** The element of the scene being left, under the new one */
	from: HTMLElement
	/** The element of the scene coming in, shown over the old one */
	to: HTMLElement
	/** Called when the transition is over, which ends the scene before */
	done: () => void
}

/**
 * What a scene is: a menu of buttons, a game played, the map editor, or any other screen
 *
 * @beta
 */
export type SceneKind = 'menu' | 'game' | 'editor' | 'screen'

/**
 * What of a game a scene shows, by name (`Scene.shows`): the map file it plays, the cinematic it is
 *
 * @beta
 */
export interface SceneShows {
	/** The name of the map file the scene plays */
	map?: string
	/** The id of the cinematic the scene plays */
	cinematic?: string
}

/**
 * What a scene is opened with (`Scene.open`): what it was opened with (`args`), the way to the others (`goTo`), the
 * app's scenes, what the app runs with, who builds the navigations of the worlds it makes, and a way to draw a Solid
 * component in an element under the app's own (its overlays: tooltips, menus, dialogs)
 *
 * @beta
 */
export interface SceneOpenContext<A extends object = {}> {
	/** What the scene was opened with (`goTo`, the page's address): the shared arguments and its own */
	args: SceneArgs<A>
	/** For a scene that sends the player elsewhere: to the editor, to another map */
	goTo: GoTo
	/** The scenes of the app, to find another by its id (`find`) */
	scenes: Scenes
	/** What the app runs with (`ClientRuntime`): where it keeps things in the browser. The page's outside an app */
	runtime: ClientRuntime
	/**
	 * Who builds the navigation of the worlds the scene makes, and where what was built is kept: the app's worker
	 * (`StartAppOptions.navigationWorker`), for `prepareGame` (`GameSource.navigation`). This thread when left out
	 */
	navigation?: NavigationBuilds
	/**
	 * Draws a Solid component into an element under the app's own tree, so that what it draws has the app's overlays
	 * and the rest of what the app gives its pieces. Gives back what takes it away. A scene of plain DOM needs none of it
	 */
	render(element: HTMLElement, component: () => JSX.Element): () => void
	/** Fetches a scene ahead of its opening (`app.warm`): what a screen of the game's own says as the pointer comes over its button. In an app's scenes */
	warm?(scene: string | SceneRef<any>, args?: SceneArgs<any>): Promise<void>
	/**
	 * Holds the scene before on the page until what this gives back is called, for a scene not ready as it has opened: its
	 * files to come, a fetch. Called while it opens; a scene that never calls it is ready as `open` returns. One not ready
	 * in time comes in as it is (`StartAppOptions.patience`). The client's own scenes do this by themselves
	 */
	hold(): () => void
}

/**
 * A scene that plays a game (`asGameScene` makes one, `gameScene` puts one together): which game module, which map,
 * who plays. The rules live in the engine and the game modules, never here. Shown by the app as every scene is
 * (`open`: `playScene`, run with its HUD); its client made by what plays games itself with `load` (the editor's Play
 * here, in canvases it keeps over the editor)
 *
 * @beta
 */
export interface GameScene<A extends object = {}> extends Scene<A> {
	/** Makes the game's client in the canvases of `context`, and resolves when it is ready to play */
	load(context: SceneContext<A>): Promise<GameClient>
	/** Where the HUD's button out of the game goes, like back to a menu. The list of scenes when not said */
	exit?: SceneExit
	/**
	 * Whether a game played in the page is recorded and kept as a replay (`ReplayChoice`: in this browser, with
	 * checkpoints, handed elsewhere). Yes, in this browser, when left out. Decided in code for each game, from what the
	 * scene was opened with: not a tutorial, not a game loaded to try something
	 */
	replays?: ReplayChoice | ((args: SceneArgs<A>) => ReplayChoice)
	/**
	 * Whether the game can be saved and loaded from its HUD (see `saveGame`): a save opens this scene again from it
	 * (`SceneArgs.from`), which the scene loads as it was. `name` is what a save is called before the time in the game
	 * is added, from what the scene was opened with. `autosave`: the game saves by itself, every so many seconds of it
	 * (`AutosaveOptions`). No saving when left out
	 */
	saves?: { name?: (args: SceneArgs<A>) => string; autosave?: AutosaveOptions }
	/**
	 * The screen while the game loads: words of its own, a background (CSS), or all of it drawn by the game (`mount`,
	 * told how far the files are as they come). A scene that says one comes in at once showing it. Without, the scene
	 * before is held until the game is on, and the client's is seen where there was none before, or past `patience`
	 */
	loading?: LoadingLook | ((args: SceneArgs<A>) => LoadingLook | undefined)
	/** The screen when the game could not be loaded or stopped (see `ErrorLook`). The client's when left out */
	error?: ErrorLook
	/** Told when the game could not be loaded or stopped, with what is known of it: for a crash report (`CrashReport`) */
	onCrash?: (report: CrashReport) => void
}

/**
 * The map editor's scene as the app's scenes make it (`appScenes`): its id and name, the game, the map it starts on,
 * the scene that plays its maps and where its way out goes. What the editor's `editorScene` takes, and more
 *
 * @public
 */
export interface AppEditorScene {
	/** The editor scene's id, by which `goTo` opens it */
	id: string
	/** What the editor scene is called in the list of scenes */
	name: string
	/** The game whose maps, rules and view the editor edits with */
	game: LoadedGame
	/** The map it starts on where nothing was kept: the game's first, as a file of the project (`startFile`) */
	startMap: () => GameMap
	/** The project file of that first map, which the editor saves to */
	startFile: string
	/** The scene its Play and Play here open the map in */
	play: SceneRef
	/** Where the editor's way out goes */
	exit: SceneExit
}

/**
 * A button of a menu (`MenuScene.buttons`): where it goes, with what, or what it does (`run`)
 *
 * @beta
 */
export interface MenuChoice {
	/** The button's words */
	label: string
	/** The scene it opens */
	scene?: SceneRef<any>
	/** What that scene is opened with */
	args?: SceneArgs<Record<string, unknown>>
	/** What it does instead of opening a scene, given `goTo` to reach others */
	run?: (goTo: GoTo) => void
	/** Whether it shows, asked as the menu opens (`exitButton`: in a desktop shell alone). Always when left out; a menu drawn by the game's own `mount` asks it itself */
	shown?: () => boolean
}

/**
 * A screen before or between games, as it is declared (`menuScene` makes the scene of it): a title and buttons, each
 * going to a scene, or to the list of scenes with none. Each way takes more of it over than the last:
 * - **declared**: its title, its buttons and where each goes, its background
 * - **in code**: what a button does (`run`, given the way to other scenes)
 * - **a component** in the place of the client's (`MenuScreen`, which it can wrap)
 * - **an element** of the game's own (`mount`): any HTML, any framework
 *
 * @beta
 */
export interface MenuDef extends Own<MenuProps> {
	/** The menu's id, by which `goTo` opens it */
	readonly id: string
	/** What the menu is called in the list of scenes and on loading screens */
	name: string
	/** The heading shown over the menu, normally the game's name */
	title: string
	/** A few words under the title: what the game is */
	description?: string
	/** Facts about the game under them, each a label and its value: its version, its maps, how many play */
	details?: { label: string; value: string }[]
	/** What each goes to, with what (`args`), or what it does (`run`, given the way to other scenes) */
	buttons: MenuChoice[]
	/** CSS for the background of the menu */
	background?: string
	/**
	 * Its music, by the addresses of its files, one after the other, over and over, through the app's mixer
	 * (`ClientRuntime.mixer`): crossfaded from what plays, and it goes on past the menu until a scene says otherwise; a
	 * game that plays the same files carries it on as it is. `null` fades out what plays; left out, what plays goes on.
	 * A game behind the menu (`behind`) starts none of its own under it
	 */
	music?: string | readonly string[] | null
	/**
	 * Scenes to fetch ahead once the menu is drawn, by id or themselves (`app.warm`): their code and the files they start with,
	 * so that a button goes there at once
	 */
	warm?: readonly (string | SceneRef<any>)[]
	/**
	 * A game scene played behind the menu's buttons, the menu's background clear over it: a cinematic that loops
	 * (`cinematicScene` with a def's `loop`, `then` doing nothing), a fly-over of a map. It shows no loading screen: it
	 * eases in once the game is on. `{ scene, loading }` gives it one of its own (`LoadingLook`). The app keeps it by the
	 * scene's id from menu to menu, asleep where no menu shows it: gone as a game opens, or after a minute unused @beta
	 */
	behind?: GameScene<any> | { scene: GameScene<any>; loading?: LoadingLook }
	/**
	 * The pointer goes through the menu's screen to the game behind it (`behind`), but where a part of the screen takes
	 * it (CSS `pointer-events: auto`, Tailwind's `pointer-events-auto`): a menu drawn in the game's world, whose buttons
	 * are the game's to point at (`KitCopy.on`). A screen of the menu's own (`component`, `element`) is then the one
	 * that says which of its parts take the pointer @beta
	 */
	pointerThrough?: boolean
	/** How it comes in over the scene before (`SceneTransition`): as the app says when left out */
	transition?: SceneTransition
}

/**
 * A menu (`menuScene`): a scene, with what it was declared with (`MenuDef`)
 *
 * @beta
 */
export interface MenuScene extends MenuDef, Scene {}

/**
 * What a menu's screen is given: the menu as it was declared, and the way to other scenes
 *
 * @beta
 */
export interface MenuProps {
	/** The menu scene being shown, with its title, buttons and background as declared */
	scene: MenuScene
	/** Opens another scene, ending the menu */
	goTo: GoTo
	/** The scenes of the app, to find another by its id */
	scenes: Scenes
}

/**
 * A scene whose code is fetched when it is first opened: an `import()` of the module that makes it. The list of scenes
 * and a menu fetch none of the game it plays, its engine or its art's code. The scene it fetches has the same id, and
 * is kept for the next time it is opened; what it names is said as it is made (`names`), checked before it is fetched.
 * `lazyScene` makes one
 *
 *     lazyScene('dev', 'Dev sandbox', () => import('./dev').then((module) => module.devScene))
 *
 * @beta
 */
export interface LazyScene<A extends object = {}> extends Scene<A> {
	/** The scene itself: what the module fetched makes */
	fetch(): Promise<Scene<A>>
}

/**
 * Where a scene's way out goes (the HUD's Leave, a cinematic's Skip): its words, and the scene, opened with nothing
 *
 * @beta
 */
export interface SceneExit {
	/** The line's words in the list of scenes */
	label: string
	/** The scene the line opens */
	scene: SceneRef
}

/**
 * A line of the list of scenes the app starts with: a scene, and what it is opened with
 *
 * @beta
 */
export interface SceneEntry {
	/** The line's words in the list of scenes */
	label: string
	/** A few words under the label saying what the scene is; none when left out */
	description?: string
	/** The scene the line opens */
	scene: SceneRef<any>
	/** What that scene is opened with */
	args?: SceneArgs<Record<string, unknown>>
}
