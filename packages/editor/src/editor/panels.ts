import { createEffect, createRoot, createSignal, type JSX, untrack } from 'solid-js'
import type { BindingLike } from '@v12-engine/client'
import type { Own } from '@v12-engine/client'
import type { EditorClient } from './EditorClient'
import type { CinematicPreview } from './cinematicPreview'
import { createComponent } from 'solid-js/web'
import { errorFields } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'
import { EditorBus, type EditorEventName, type EditorEvents } from './bus'
import { KeptValues } from './kept'
import { fuzzyBy, kit, type SearchHit, type SearchOptions } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'
import type { EditorPanelInfo } from './actions'
import type { DockSide } from './layout'
import type { SearchEntry } from './search'
import type { PanelDrawing, PanelDrawOptions, PanelLines } from './parts/panelScene'
import type { MapPick, MapPickOptions } from './parts/pickRequests'
import type { PanelViewport, PanelViewportOptions } from './parts/viewports'

/*
 * A panel of the editor, its own or a game's, said one way (`EditorPanelDef`), and the handle each open panel is given
 * (`EditorPanel`): what it is called, a badge on its icon, whether it is showing and how big, and what it started,
 * taken away with it when it closes. The dock (`ui/editor/Dock.tsx`) draws the panels and makes the handles.
 */

/**
 * What each panel offers the others (`panel.provide`), by the panel's id: the editor's own, and a game's. A game adds
 * its own by declaration merging, as `EditorEvents`, so `editor.panels.api('td.waves')` and `panels.when('td.waves')`
 * know what the waves panel offers:
 *
 * ```ts
 * declare module '@v12-engine/editor' {
 * 	interface EditorPanelApis {
 * 		'td.waves': { pick(wave: number): void }
 * 	}
 * }
 * ```
 *
 * The editor's own: the Effects panel (`fx`) shows an effect by its name (`reveal`); the Assets panel (`assets`) takes
 * files in (`take`); the Cinematic panel (`cinematic`) opens a cinematic and does its actions
 *
 * @beta
 */
export interface EditorPanelApis {
	/** The Effects panel's API: `reveal(name)` shows an effect of the game by its name */
	fx: { reveal(name: string): void }
	/** The Assets panel: files taken in as if dropped on it, where it is set to put them; one alone is picked after @beta */
	assets: { take(files: FileList | readonly File[]): Promise<void> }
	/** The Unit HUD panel: a unit type's HUD shown, by its id (`*` for the default of every unit) @beta */
	unitHud: { reveal(type: string): void }
	/** The Words panel: a kind of floating words shown, by its name (`damage`, a game event's id) @beta */
	floats: { reveal(kind: string): void }
	/** The Cinematic panel's API: opens a cinematic by id at a time, runs a panel action, and gives the preview */
	cinematic: {
		/** Opens a cinematic of the game's by its id (`cinematics/<id>.json`), and moves the playhead to `at` seconds */
		open(id: string, at?: number): Promise<void>
		/**
		 * Does one of the panel's actions (`cinematic.split`, `cinematic.key`...) while the keyboard is in the panel:
		 * false when it is not, so the key is the editor's. `clicked`: wherever the keyboard is, as a button of the
		 * panel's does it
		 */
		run(action: string, clicked?: boolean): boolean
		/**
		 * The preview in the editor's view (`CinematicPreview`): its time, whether it plays, its rate and loop, the
		 * line it says; to play, pause, seek and move a line on from code, as the panel's transport does
		 */
		readonly preview: CinematicPreview
		/** Plays the cinematic open in the game played here (Play here, started for it where it is not yet) */
		playInGame(): void
	}
	/** The Animation panel: a model's clips as keys on its timeline, previewed on its stage @beta */
	animation: {
		/**
		 * Shows a unit type's look (`type`) or a model file (`src`: the type's whose look it is, where it is one's) on the
		 * panel's stage, and picks a clip of it (`clip`) once the stage has it. Set up as a unit's link does this. `apply`:
		 * an animation file (`animations/<name>.anim.glb`) offered to be applied to what is shown; empty, any of them
		 */
		open(what: { type?: string; src?: string; clip?: string; apply?: string }): Promise<void>
		/**
		 * Does one of the panel's actions (`animation.play`, `animation.mark`...) while the keyboard is in the panel:
		 * false when it is not, so the key is the editor's. `clicked`: wherever the keyboard is
		 */
		run(action: string, clicked?: boolean): boolean
	}
}

/**
 * What the panel of an id offers (`EditorPanelApis`), or whatever it is for one the game did not say
 *
 * @beta
 */
export type PanelApi<K extends string> = K extends keyof EditorPanelApis ? EditorPanelApis[K] : unknown

/**
 * One thing of a panel's content the palette finds (`EditorPanelDef.search`): as a `SearchEntry`, with the panel's
 * name for its kind and the panel's icon when it says neither. Picked, it opens the panel and tells it the entry's
 * id (`panel.onReveal`), then does what it says itself (`run`), where it does
 *
 * @beta
 */
export interface PanelSearchEntry extends Omit<SearchEntry, 'kind' | 'run'> {
	/** The kind the entry is listed under in the palette; the panel's name when left out */
	kind?: string
	/** Does something besides opening the panel when the entry is picked, given the editor */
	run?: (editor: EditorClient) => void | Promise<void>
}

/**
 * What the editor's own panels reach of it (the components of `ui/`): these, and nothing else of it. A panel of a
 * game's own is given the whole editor (`EditorPanelProps.editor`)
 *
 * @beta
 */
export type PanelClient = Pick<
	EditorClient,
	| 'shared'
	| 'stage'
	| 'project'
	| 'overview'
	| 'code'
	| 'run'
	| 'addGroundLayer'
	| 'runtime'
	| 'applyEnvironment'
	| 'askPrefabName'
	| 'assetCategoryName'
	| 'assetCategoryOf'
	| 'assetIndex'
	| 'assets'
	| 'boxTakes'
	| 'camera'
	| 'campaign'
	| 'cellLayers'
	| 'changed'
	| 'changes'
	| 'checks'
	| 'cinematics'
	| 'clipboard'
	| 'data'
	| 'deleteModel'
	| 'detail'
	| 'dock'
	| 'doodads'
	| 'drafts'
	| 'drawing'
	| 'edit'
	| 'doc'
	| 'editorState'
	| 'engine'
	| 'file'
	| 'files'
	| 'find'
	| 'game'
	| 'gameTools'
	| 'generate'
	| 'generator'
	| 'groundFromMix'
	| 'groundFromPattern'
	| 'groundFromPicture'
	| 'groundFromTexture'
	| 'groundPatternToPicture'
	| 'groundPicture'
	| 'groupSelection'
	| 'grassBrush'
	| 'groupTargets'
	| 'heightmap'
	| 'hidden'
	| 'hideTargets'
	| 'history'
	| 'importMedia'
	| 'importModel'
	| 'inspectModel'
	| 'isolateSelection'
	| 'isolating'
	| 'keys'
	| 'kinds'
	| 'lockTargets'
	| 'locked'
	| 'logs'
	| 'framing'
	| 'looksEntry'
	| 'makeModelLevels'
	| 'map'
	| 'mapFieldChanged'
	| 'mapId'
	| 'mayDiscard'
	| 'modelAnatomy'
	| 'modelBytes'
	| 'modelFileOf'
	| 'moveGroundLayer'
	| 'movePaletteGroup'
	| 'objectives'
	| 'rules'
	| 'languages'
	| 'offsetMap'
	| 'open'
	| 'openAssets'
	| 'openDefinition'
	| 'openGenerated'
	| 'openMapFile'
	| 'options'
	| 'ownerFrom'
	| 'pack'
	| 'paintCells'
	| 'paintCliffLook'
	| 'paintPathing'
	| 'palette'
	| 'panels'
	| 'perf'
	| 'pictureOf'
	| 'pictures'
	| 'pingHere'
	| 'placeable'
	| 'playState'
	| 'playing'
	| 'played'
	| 'playedFoliage'
	| 'plays'
	| 'prefabFiles'
	| 'prefabs'
	| 'prefs'
	| 'previewPicture'
	| 'problems'
	| 'readHeightmap'
	| 'recentTiles'
	| 'redo'
	| 'registry'
	| 'removeGround'
	| 'removeGroundLayer'
	| 'removeModelLevels'
	| 'replaceTile'
	| 'terrainRules'
	| 'setTerrainRules'
	| 'applyTerrainRules'
	| 'replaceWith'
	| 'replaceable'
	| 'resetMapField'
	| 'resetSelectionField'
	| 'resizeMap'
	| 'revealEffect'
	| 'said'
	| 'saveLook'
	| 'say'
	| 'scatterLooks'
	| 'screen'
	| 'selectGroup'
	| 'selectTargets'
	| 'selectedTargets'
	| 'selection'
	| 'selectionFieldChanged'
	| 'setField'
	| 'setGround'
	| 'setGroundLayer'
	| 'setGroundMix'
	| 'setName'
	| 'setPrefs'
	| 'setScatterLooks'
	| 'setScatterType'
	| 'setScatterVariance'
	| 'setTool'
	| 'shellState'
	| 'sounds'
	| 'statistics'
	| 'styles'
	| 'templates'
	| 'versions'
	| 'viewPicture'
	| 'takeFile'
	| 'testComputer'
	| 'themeLook'
	| 'themes'
	| 'tiles'
	| 'tool'
	| 'tools'
	| 'undo'
	| 'view'
	| 'writeModels'
	| 'writeClips'
	| 'modelBytes'
>

/**
 * What a panel is given, drawn by a component or into an element (`EditorPanelDef`): the editor, and the panel's own
 * handle
 *
 * @beta
 */
export interface EditorPanelProps {
	/** The editor the panel belongs to */
	editor: EditorClient
	/** The panel's handle, to set its title and badge and to close it */
	panel: EditorPanel
}

/**
 * What a panel's icon has on it beside its name: a count or a few words, or either with a tone (`danger` for errors,
 * `warning`) and what its tooltip says
 *
 * @beta
 */
export type EditorPanelBadge = number | string | { value: number | string; tone?: 'danger' | 'warning'; tip?: string }

/**
 * A panel of the editor: one of its own, a game's (`EditorOptions.panels`) or one code adds (`editor.dock.add`). It
 * has an icon on a rail of the editor and opens beside that rail when the icon is clicked. Drawn by a component
 * (Solid, on the kit or not) or into an element of its own (`mount`: any HTML, any framework), which wins when both are
 * said. Each is given the editor and the panel's handle (`EditorPanel`)
 *
 * @public
 */
export interface EditorPanelDef {
	/** The panel: what it is called in a layout and in code (`editor.dock.open(id)`). One panel of each id */
	id: string
	/** What its tab, its icon's tooltip and the Window menu call it. Its id when left out */
	name?: string
	/** What it is called, as panels added in code said it: `name` is the same, and wins */
	title?: string
	/** Its icon on its rail, by name in the editor's table of icons (`EditorOptions.icons` adds to it). A puzzle piece when left out */
	icon?: string
	/** The rail its icon is on, and the side it opens on: the right when left out */
	side?: DockSide
	/**
	 * Whether it opens over the scene, until one goes back to the scene, and not docked into the layout: what the
	 * panels of the bottom do when nothing is said, and those of the sides do not. The one who uses the editor pins
	 * and unpins each
	 */
	over?: boolean
	/** How big it opens: pixels wide, or high at the bottom */
	size?: number
	/** How small and how big it can be made, docked: pixels wide, or high at the bottom */
	minSize?: number
	/** The most the panel can be made when docked, in pixels wide, or high at the bottom */
	maxSize?: number
	/** The panel it goes in with, as a tab, when that one is open */
	beside?: string
	/**
	 * The key that opens and closes it (`'Shift+W'`, `'KeyW'`): the action `toggle-<id>`, in the list of every key, where
	 * the one who uses the editor can put it elsewhere. No key when left out; `open-<id>` opens it, on no key
	 */
	key?: BindingLike
	/** A component that draws it, given the editor and its handle */
	component?: (props: EditorPanelProps) => JSX.Element
	/**
	 * Puts the panel into `element`, with whatever it likes to draw with, given the editor and its handle. Returns what
	 * takes it away again (or nothing: what it started on the handle goes with the panel)
	 */
	mount?: (element: HTMLElement, editor: EditorClient, panel: EditorPanel) => (() => void) | void
	/**
	 * When there is such a panel: while the map is edited, while it is played here (a live counter of waves), or both
	 * (when left out). One that is open when that ends is closed, and its icon is not on its rail meanwhile. A panel of
	 * Play here that was open as it last stopped opens by itself as it starts again (`editor.shared('play.panels')`)
	 */
	when?: 'edit' | 'play' | 'always'
	/**
	 * The box it is drawn in: the editor's (`panel`, when left out: padded, scrolling, in the colours and the size of
	 * words of the panels) or none (`bare`), for one that draws from edge to edge and scrolls by itself
	 */
	frame?: 'panel' | 'bare'
	/**
	 * What the panel is for, in a few lines: shown by the `?` in its header (FC2), with a link to its page of the docs
	 * (`docs`, a path under `EditorOptions.docs`) when there is one. Words, or a component for more
	 */
	help?: string | (() => JSX.Element)
	/** The page of the docs about it, as a path under `EditorOptions.docs` */
	docs?: string
	/** Buttons of its own in its title bar, before the editor's (a refresh, a lock, a menu): a component, or an element */
	header?: Own<{ editor: EditorClient; panel: EditorPanel }>
	/**
	 * What its icon has on it while it is closed too, worked out as the rails are drawn (the Problems panel's count).
	 * What the panel says with `panel.setBadge` while it is open comes first
	 */
	badge?: (editor: EditorClient) => EditorPanelBadge | undefined
	/**
	 * Its content, for the search of everything (Ctrl+K): asked as the search opens, the panel open or closed (a
	 * promise, for what is fetched). An entry picked opens the panel and tells it the entry's id (`panel.onReveal`).
	 * The Map settings' and Look's folds are theirs this way
	 */
	search?: (editor: EditorClient) => PanelSearchEntry[] | Promise<PanelSearchEntry[]>
	/** A first character typed in the search that searches its content alone (`'w'`: "w boss"), as `>` searches what the editor does */
	prefix?: string
	/** Whether a typo finds its content in the search of everything (`SearchSource.fuzzy`): yes when left out */
	searchFuzzy?: boolean
}

/**
 * A panel open in the editor, as it is given to what draws it (`EditorPanelProps.panel`, `mount`'s third argument):
 * made as it opens, done with as it closes. Its reads (`title`, `badge`, `shown`, `size`) follow in Solid. What is
 * started through it (`onShown`, `onClose`) is taken away when it closes
 *
 * @beta
 */
export interface EditorPanel<A = unknown> {
	/** The panel's id, as `EditorPanelDef.id` has it */
	readonly id: string
	/** The editor the panel is open in */
	readonly editor: EditorClient
	/**
	 * What it offers the other panels (`provide`), for `editor.panels.api(id)` and `panels.when(id)`: the waves panel's
	 * `pick(wave)`, which the preview panel calls. Nothing until it provides
	 */
	readonly api: A | undefined
	/** Offers the other panels what it can do, from now on while it is open: an object of functions, typed by `EditorPanelApis` */
	provide(api: A): void
	/** What its tab and its icon say now: its definition's name, or what it set */
	title(): string
	/** What its tab and its icon say, from now on while it is open; its definition's name again with none */
	setTitle(title?: string): void
	/** What its icon has on it now: what it set, else what its definition works out */
	badge(): EditorPanelBadge | undefined
	/** What its icon has on it while it is open (a count, a few words); none takes it away */
	setBadge(badge?: EditorPanelBadge): void
	/**
	 * Whether it can be seen now: open and in front, over the scene or floating. Not while another's tab is in front
	 * of it, while the panels are put away (the scene alone), nor while it slides out
	 */
	shown(): boolean
	/** Told each time it is shown or hidden. Gives back what stops it */
	onShown(listener: (shown: boolean) => void): () => void
	/** How big its room is, in CSS pixels */
	size(): { width: number; height: number }
	/** Brings it to the front, and the keyboard into it */
	focus(): void
	/** Closes the panel */
	close(): void
	/** Something to do when it closes (what it started, taken away). Gives back what stops it */
	onClose(listener: () => void): () => void
	/** Whether it is closed: the handle of a panel that was, and is no more */
	readonly closed: boolean
	/**
	 * Hears of an event of the editor's bus (`editor.bus.on`), as long as the panel is open: what it registers goes
	 * with it when it closes. One that throws is said in the Console with the panel's name. Gives back what stops it
	 */
	on<K extends EditorEventName>(name: K, listener: (data: EditorEvents[K]) => void): () => void
	/** Hears of an event of the bus that has no entry in `EditorEvents`, while the panel is open; gives back what stops it */
	on(name: string, listener: (data: unknown) => void): () => void
	/**
	 * What the panel searches its own list by: the words typed in a search field of the kit's, and the field itself
	 * (`PanelFilter`). One per panel, made the first time; empty each time the panel opens. `fuzzy: false` makes its
	 * `find` take the words as typed, a typo finding nothing
	 */
	filter(options?: { placeholder?: string; fuzzy?: boolean }): PanelFilter
	/**
	 * Told the id of one of its entries picked in the search of everything (`EditorPanelDef.search`), or asked for in
	 * code (`editor.panels.reveal`): shows it, scrolled to and picked. Gives back what stops it
	 */
	onReveal(listener: (id: string) => void): () => void
	/**
	 * A value of its own, kept in this browser for the next time it opens (a filter, a tab, what is picked): read as a
	 * function (it follows in Solid) or `get()`, changed with `set`. What it was last set to, or `initial`. Written a
	 * moment after it changes, not on every change; per game and per panel, not shared with the team
	 */
	state<T>(key: string, initial: T): EditorPanelState<T>
	/**
	 * Draws something of the panel's into the editor's view (the rings of a wave's spawns, a lane): `make` is given
	 * lines to draw with (`PanelLines`: `line`, `path`, `circle`), said once as it is made, and gives back something to
	 * dispose, or nothing. Made as the panel shows, hidden while it cannot be seen, taken away as it closes, and made
	 * again on the map's changes where asked (`again`). Unlit and never picked; in the world unless the options say
	 * (`onTop`). Gives back what takes it away sooner
	 */
	draw(make: (lines: PanelLines, editor: EditorClient) => PanelDrawing, options?: PanelDrawOptions): () => void
	/**
	 * Something to do before each frame the editor draws, while the panel shows, with the seconds since the last: what
	 * moves what the panel drew. One that throws is taken out and said in the Console, and the editor draws on. Gives
	 * back what stops it
	 */
	frame(run: (dt: number, editor: EditorClient) => void): () => void
	/**
	 * Asks for the next click in the scene (or every one, `many`): it goes to the panel with the ground under it, its
	 * cell and what stands there (`MapPick`), not to the picked tool, and the pointer is told of meanwhile (`hover`).
	 * Escape stops asking, as does the panel going behind another or closing (`cancelled`). The status line says
	 * `hint` while it asks. A panel that wants a whole tool declares one (`GameToolDef`) and picks it
	 * (`editor.setTool({ kind: 'custom', id })`). Gives back what stops asking
	 */
	pick(options: MapPickOptions | ((at: MapPick) => void)): () => void
	/**
	 * A view of the panel's own on a canvas of the panel's: another look at the editor's map, from over its middle.
	 * Drawn while the panel shows, at the canvas's size and the window's pixel ratio, not at the low graphics preset
	 * unless it says (`always`): `every` draws it less often, `maxWidth` smaller. Taken away with the panel, or sooner (`dispose`)
	 */
	viewport(canvas: HTMLCanvasElement, options?: PanelViewportOptions): PanelViewport
	/**
	 * Says a failure of the panel's, as one it threw would be: in the Console with its id, and over the panel with
	 * Reload (what went wrong, where, its stack). The editor goes on
	 */
	failed(error: unknown, where: string): void
	/** Runs something as the panel's: what it throws is the panel's failure (`failed`), and it gives back nothing then */
	guard<T>(where: string, run: () => T): T | undefined
	/**
	 * Waits for something of the panel's: what it rejects with is the panel's failure (`failed`), said in the Console
	 * and over the panel with Reload, and it gives back nothing then. Without it a promise that fails is nobody's
	 */
	run<T>(where: string, promise: Promise<T>): Promise<T | undefined>
}

/**
 * What a panel searches its own list by (`panel.filter()`): the words typed, read as a function (it follows in
 * Solid) or `get()`, set from code, and the field itself, as a component (`Field`) or an element (`element()`),
 * which Ctrl+F or `/` puts the keyboard in while the panel has it. `find(items, keys)` is the matching, the best
 * first and a typo's nearest last (the kit's `fuzzyBy`); `filterBy(items, filter(), textOf)` where the list's order
 * is to be kept; `Highlight` marks the letters found in a row
 *
 * @beta
 */
export interface PanelFilter {
	/** The words typed now, read as a function so that Solid follows it */
	(): string
	/** The words typed now */
	get(): string
	/** Sets the words typed */
	set(query: string): void
	/** Empties the words typed */
	clear(): void
	/**
	 * The items the words typed find, the best first, with the letters that matched (the kit's `fuzzyBy`, over
	 * `keys`: property names, or keys with weights): every item, as it came, with nothing typed. A typo finds, unless
	 * the filter was made with `fuzzy: false`
	 */
	find<T>(items: readonly T[], keys: SearchOptions<T>['keys'], options?: { threshold?: number; limit?: number }): SearchHit<T>[]
	/** The field, drawn by a component: `<filter.Field />` */
	Field: () => JSX.Element
	/** The field, as an element to put where the panel likes: made once, the same each time */
	element(): HTMLElement
}

/**
 * A value a panel keeps (`panel.state`): `value()` or `value.get()` reads it, `value.set(next)` (or a function of what
 * it was) changes it
 *
 * @beta
 */
export interface EditorPanelState<T> {
	/** The value now, read as a function so that Solid follows it */
	(): T
	/** The value now */
	get(): T
	/** Sets the value, or a function of the value it was */
	set(value: T | ((was: T) => T)): void
}

/**
 * What a panel's failure says, as it is shown in the panel: where in the panel it was (`mount`, `component`, `frame
 * hook`, `listener to map.changed`, `event`), the error's message and its stack
 *
 * @beta
 */
export interface PanelFailure {
	/** Where in the panel it failed: `mount`, `component`, `frame hook`, `listener to map.changed` or `event` */
	where: string
	/** The failure's error message */
	message: string
	/** The error's stack, where it has one */
	stack?: string
}

/** The event in a panel being dispatched now, and the panel's handle */
let panelEvent: { event: Event; handle: PanelHandle } | undefined

/**
 * An event in a panel is being dispatched (the dock hears of each first): a handler that throws meanwhile is the panel's
 *
 * @internal
 */
export function inPanelEvent(event: Event, handle: PanelHandle): void {
	panelEvent = { event, handle }
}

/**
 * What the page did not catch, thrown by a handler of a panel's while an event in the panel was dispatched: the
 * panel's failure (`PanelHandle.failed`), and true. False for anything else
 */
export function panelThrew(event: ErrorEvent): boolean {
	const now = panelEvent
	if (!now || now.event.eventPhase === Event.NONE || now.handle.closed) return false
	panelEvent = undefined
	now.handle.failed(event.error ?? event.message, `handler of ${now.event.type}`)
	return true
}

/** The definitions of the editor's own panels, as its own extension says them (`editorOwn`) */
const OWN_DEFS = new WeakSet<EditorPanelDef>()

/**
 * A definition of one of the editor's own panels, drawn as a game's are (its component, given `{ editor, panel }`): what
 * the editor's own extension says, over what `EDITOR_PANELS` says of it (its name, icon, rail), and it stays the
 * editor's own
 *
 * @internal
 */
export function editorOwn(def: Pick<EditorPanelDef, 'id'> & Partial<EditorPanelDef>): EditorPanelDef {
	OWN_DEFS.add(def as EditorPanelDef)
	return def as EditorPanelDef
}

/** What a panel is called: its name, its title as code had it, else its id */
export const panelName = (def: Pick<EditorPanelDef, 'id' | 'name' | 'title'>): string => def.name ?? def.title ?? def.id

/** Whether there is such a panel now: while the map is edited, while it is played here, or both */
export const panelFits = (def: Pick<EditorPanelDef, 'when'>, editor: Pick<EditorClient, 'played'>): boolean =>
	!def.when || def.when === 'always' || (def.when === 'play') === !!editor.played

/** What a badge says, and its tone and tooltip, whichever way it was given */
export function badgeParts(badge: EditorPanelBadge | undefined): { text: string; tone?: 'danger' | 'warning'; tip?: string } | undefined {
	if (badge === undefined || badge === '') return undefined
	if (typeof badge === 'object') return badge.value === '' ? undefined : { text: String(badge.value), tone: badge.tone, tip: badge.tip }
	return { text: String(badge) }
}

/**
 * The handle of an open panel, and what the dock tells it (whether it shows, how big it is). The truth is the plain
 * fields: a Solid signal written outside a flush reads as it was until the flush, and what is told of a change must
 * read it as it is
 *
 * @internal
 */
export class PanelHandle implements EditorPanel {
	closed = false
	api: unknown
	private ownTitle: string | undefined
	private ownBadge: EditorPanelBadge | undefined
	private isShown = false
	private room = { width: 0, height: 0 }
	private readonly version = createSignal(0, { equals: false })
	private readonly shownListeners = new Set<(shown: boolean) => void>()
	private readonly closeListeners = new Set<() => void>()
	private readonly revealListeners = new Set<(id: string) => void>()
	/** What stops each listener it put on the bus */
	private readonly offs = new Set<() => void>()

	constructor(
		readonly def: EditorPanelDef,
		readonly editor: EditorClient,
		private readonly dock: {
			focus(id: string): void
			close(id: string): void
			retitle(id: string, title: string): void
			/** Something of the panel's threw: shown in it, with Reload */
			failed?(id: string, failure: PanelFailure): void
		}
	) {}

	/**
	 * Something of the panel's threw (its mount, its component, a frame hook, a listener, a handler of its own): said
	 * in the Console with the panel's id, and shown in the panel with Reload. The editor goes on
	 */
	failed(error: unknown, where: string): void {
		const fields = errorFields(error)
		clientLog.error('editor', `the ${this.title()} panel failed in its ${where}: ${fields.message}`, { panel: this.id, where, error: fields })
		if (!this.closed) this.dock.failed?.(this.id, { where, message: fields.message, stack: fields.stack })
	}
	/** Runs something of the panel's: what it throws is the panel's failure (`failed`), not the editor's */
	guard<T>(where: string, run: () => T): T | undefined {
		try {
			return run()
		} catch (error) {
			this.failed(error, where)
			return undefined
		}
	}

	run<T>(where: string, promise: Promise<T>): Promise<T | undefined> {
		return promise.catch((error: unknown) => {
			this.failed(error, where)
			return undefined
		})
	}

	get id(): string {
		return this.def.id
	}

	title(): string {
		this.version[0]()
		return this.ownTitle ?? panelName(this.def)
	}
	setTitle(title?: string): void {
		if (this.closed || title === this.ownTitle) return
		this.ownTitle = title
		this.dock.retitle(this.id, this.ownTitle ?? panelName(this.def))
		this.changed()
	}

	badge(): EditorPanelBadge | undefined {
		this.version[0]()
		return this.ownBadge ?? this.def.badge?.(this.editor)
	}
	setBadge(badge?: EditorPanelBadge): void {
		// the same again (a panel that sets it each time the editor changes) is no change, nor a reason to tell everyone
		if (this.closed || JSON.stringify(badgeParts(badge)) === JSON.stringify(badgeParts(this.ownBadge))) return
		this.ownBadge = badge
		this.changed()
	}

	shown(): boolean {
		this.version[0]()
		return this.isShown
	}
	onShown(listener: (shown: boolean) => void): () => void {
		this.shownListeners.add(listener)
		return () => void this.shownListeners.delete(listener)
	}

	size(): { width: number; height: number } {
		this.version[0]()
		return this.room
	}

	focus(): void {
		if (!this.closed) this.dock.focus(this.id)
	}

	provide(api: unknown): void {
		if (this.closed) return
		this.api = api
		this.editor.panels.provided(this)
	}

	onReveal(listener: (id: string) => void): () => void {
		this.revealListeners.add(listener)
		return () => void this.revealListeners.delete(listener)
	}
	/** One of its entries was picked: whoever listens shows it */
	revealed(id: string): void {
		if (this.closed) return
		for (const listener of [...this.revealListeners]) {
			this.guard(`listener to reveal ${id}`, () => listener(id))
		}
	}

	filter(options: { placeholder?: string; fuzzy?: boolean } = {}): PanelFilter {
		if (this.ownFilter) return this.ownFilter
		const [query, setQuery] = createSignal('')
		const placeholder = options.placeholder ?? 'Search'
		const filter = (() => query()) as PanelFilter
		filter.get = query
		filter.set = setQuery
		filter.clear = () => setQuery('')
		filter.find = (items, keys, more = {}) => fuzzyBy(items, query(), keys, { ...more, fuzzy: options.fuzzy })
		filter.Field = () =>
			createComponent(SearchField, {
				get value() {
					return query()
				},
				onValue: setQuery,
				placeholder,
				'data-panel-filter': this.id
			} as Parameters<typeof SearchField>[0])
		let element: (HTMLElement & { set(value: string): void }) | undefined
		filter.element = () => {
			if (!element) {
				element = kit.searchField(setQuery, { placeholder })
				element.dataset.panelFilter = this.id
				// (what code sets shows in the field too)
				createRoot((dispose) => {
					createEffect(() => element!.set(query()))
					this.onClose(dispose)
				})
			}
			return element
		}
		return (this.ownFilter = filter)
	}
	private ownFilter: PanelFilter | undefined

	state<T>(key: string, initial: T): EditorPanelState<T> {
		const kept = (this.kept ??= KeptValues.of(`editor-panel:${this.editor.game}:${this.id}`, this.editor.runtime.storage))
		const get = (): T => {
			kept.version[0]()
			return key in kept.values ? (kept.values[key] as T) : initial
		}
		const value = (() => get()) as EditorPanelState<T>
		value.get = get
		value.set = (next) => kept.set(key, typeof next === 'function' ? (next as (was: T) => T)(untrack(get)) : next)
		return value
	}
	private kept: KeptValues | undefined
	draw(make: (lines: PanelLines, editor: EditorClient) => PanelDrawing, options?: PanelDrawOptions): () => void {
		if (this.closed) return () => {}
		return this.editor.panelScene.draw(this, (lines) => make(lines, this.editor), options)
	}
	frame(run: (dt: number, editor: EditorClient) => void): () => void {
		if (this.closed) return () => {}
		return this.editor.panelScene.frame(this, (dt) => run(dt, this.editor))
	}
	pick(options: MapPickOptions | ((at: MapPick) => void)): () => void {
		if (this.closed) return () => {}
		const said = typeof options === 'function' ? { pick: options } : options
		// what it is told of, as anything of the panel's: what throws there is the panel's failure
		const asked: MapPickOptions = {
			...said,
			pick: (at) => void this.guard('pick', () => said.pick(at)),
			hover: said.hover && ((at) => void this.guard('hover', () => said.hover!(at))),
			cancelled: said.cancelled && (() => void this.guard('cancelled pick', () => said.cancelled!()))
		}
		const stop = this.editor.pickRequests.ask(asked)
		const active = this.editor.pickRequests.active
		// the asking goes as the panel cannot be seen, or closes: told it was, as Escape would
		const done = () => {
			offShown()
			offClose()
		}
		const cancel = () => {
			done()
			if (this.editor.pickRequests.active === active) this.editor.pickRequests.cancel()
		}
		const offShown = this.onShown((shown) => void (shown || cancel()))
		const offClose = this.onClose(cancel)
		return () => {
			done()
			stop()
		}
	}
	viewport(canvas: HTMLCanvasElement, options?: PanelViewportOptions): PanelViewport {
		if (this.closed) throw new Error(`The ${this.title()} panel is closed: no view can be made for it`)
		return this.editor.viewports.make(this, canvas, options)
	}
	close(): void {
		if (!this.closed) this.dock.close(this.id)
	}
	onClose(listener: () => void): () => void {
		if (this.closed) {
			listener()
			return () => {}
		}
		this.closeListeners.add(listener)
		return () => void this.closeListeners.delete(listener)
	}

	on<K extends EditorEventName>(name: K, listener: (data: EditorEvents[K]) => void): () => void
	on(name: string, listener: (data: unknown) => void): () => void
	on(name: string, listener: (data: never) => void): () => void {
		if (this.closed) return () => {}
		const off = this.editor.bus.on(name, (data: unknown) => void this.guard(`listener to ${name}`, () => listener(data as never)))
		const stop = () => {
			off()
			this.offs.delete(stop)
		}
		this.offs.add(stop)
		return stop
	}

	/** The dock says whether it can be seen now */
	show(shown: boolean): void {
		if (this.closed || shown === this.isShown) return
		this.isShown = shown
		this.changed()
		// what it drew into the scene shows with it (a handle made with no editor, in a test, has nothing to show)
		this.editor.panelScene?.shown(this)
		this.editor.viewports?.shown(this)
		for (const listener of [...this.shownListeners]) this.guard('listener to onShown', () => listener(shown))
	}
	/** The dock says how big its room is */
	resize(width: number, height: number): void {
		if (this.closed || (width === this.room.width && height === this.room.height)) return
		this.room = { width, height }
		// (read through `size()` alone: the rest of the editor has nothing to read again)
		this.version[1](0)
	}
	/** It is closed: hidden, and what it started taken away, the last first */
	dispose(): void {
		if (this.closed) return
		this.show(false)
		this.closed = true
		this.editor.panelScene?.closed(this)
		this.editor.viewports?.closed(this)
		this.kept?.flush()
		this.shownListeners.clear()
		this.revealListeners.clear()
		for (const listener of [...this.closeListeners].reverse()) this.guard('listener to onClose', listener)
		this.closeListeners.clear()
		for (const stop of [...this.offs]) stop()
		this.api = undefined
		this.changed()
		this.editor.panels.closed(this.id)
	}

	private changed(): void {
		this.version[1](0)
		this.editor.changes.mark('dock')
	}
}

/** What the icons of the editor's own panels have on them, while they are closed too: the problems found, what the Console said that matters */
const OWN_BADGES: Record<string, (editor: EditorClient) => EditorPanelBadge | undefined> = {
	problems(editor) {
		const problems = editor.problems
		if (!problems.length) return undefined
		return { value: problems.length, tone: problems.some((problem) => problem.error) ? 'danger' : undefined }
	},
	console(editor) {
		let errors = 0
		let warnings = 0
		for (const entry of editor.logs.entries()) {
			if (entry.level === 'error') errors++
			else if (entry.level === 'warn') warnings++
		}
		if (errors) return { value: errors, tone: 'danger', tip: 'Errors' }
		return warnings ? { value: warnings, tip: 'Warnings' } : undefined
	}
}

/**
 * What the dock does for the panels while it is there (`ui/editor/Dock.tsx`): opens and closes them, and has the
 * handles of those open
 *
 * @internal
 */
export interface PanelsDrawer {
	open(id: string, options?: { over?: boolean }): void
	close(id: string): void
	panel(id: string): EditorPanel | undefined
	/** A panel was added, or one in the place of another of its id: drawn again where it is open */
	added(def: EditorPanelDef): void
	/** A panel was taken away: closed, and out of the layout */
	removed(id: string): void
}

/**
 * The editor's panels (`editor.panels`), there as long as the editor is, with its dock or not: their definitions,
 * the editor's own (`EDITOR_PANELS`), the game's (`EditorOptions.panels`) and those added in code, in that order.
 * The dock draws what is here, whenever it is there: a panel added, or opened, before the dock is, is drawn (and
 * opened) when it is. What is about the dock itself (its layouts, its sides, pinning) is `editor.dock`
 *
 * @beta
 */
export class EditorPanels {
	private readonly defs = new Map<string, EditorPanelDef>()
	private readonly addedListeners = new Set<(def: EditorPanelDef) => void>()
	private readonly removedListeners = new Set<(id: string) => void>()
	/** The dock, while it is there; and what was asked to open before it was */
	private drawer: PanelsDrawer | undefined
	private waiting = new Map<string, { over?: boolean }>()
	/** The names the editor's own panels' actions have where it is not their id (`open-map-settings`) */
	private readonly actionNames = new Map<string, string>()
	/** The editor's own panels, as long as nothing took their place */
	private readonly own: Set<string>
	/** What the editor says of each of its own panels, under what draws it */
	private readonly ownBase = new Map<string, EditorPanelDef>()
	/** Who waits for a panel to be open (`when`), by its id */
	private readonly waiters = new Map<string, { resolve: (panel: EditorPanel) => void; reject: (error: Error) => void }[]>()

	constructor(
		own: readonly (EditorPanelInfo & { search?: EditorPanelDef['search'] })[],
		private readonly changed: () => void,
		/** The editor's bus, told as panels open and close */
		private readonly bus: EditorBus = new EditorBus()
	) {
		for (const panel of own) if (panel.action) this.actionNames.set(panel.id, panel.action)
		this.own = new Set(own.map((panel) => panel.id))
		// the editor's own: what draws each is the dock's (a definition with neither a component nor a mount)
		for (const panel of own) {
			const def: EditorPanelDef = {
				id: panel.id,
				name: panel.title,
				icon: panel.icon,
				side: panel.side,
				frame: 'bare',
				badge: OWN_BADGES[panel.id],
				search: panel.search,
				...(panel.help && { help: panel.help }),
				...(panel.docs && { docs: panel.docs }),
				...(panel.size !== undefined && { size: panel.size }),
				...(panel.minSize !== undefined && { minSize: panel.minSize }),
				...(panel.prefix && { prefix: panel.prefix }),
				...(panel.when && { when: panel.when })
			}
			this.defs.set(panel.id, def)
			this.ownBase.set(panel.id, def)
		}
	}

	/** Adds a panel, or one in the place of the panel of its id (the editor's own too). Gives back what takes it away */
	add(def: EditorPanelDef): () => void {
		// the editor's own, drawn: over what the editor says of it, and its own still; or nothing, where a game's took its place
		const base = OWN_DEFS.has(def) ? this.ownBase.get(def.id) : undefined
		if (base && !this.own.has(def.id)) return () => {}
		if (base) {
			def = { ...base, ...def }
			this.defs.set(def.id, def)
		} else {
			this.defs.set(def.id, def)
			this.own.delete(def.id)
		}
		this.drawer?.added(def)
		for (const listener of [...this.addedListeners]) listener(def)
		this.changed()
		return () => {
			if (this.defs.get(def.id) === def) this.remove(def.id)
		}
	}
	/** Takes a panel away for good, one of the editor's own too: closed, and its icon gone */
	remove(id: string): void {
		if (!this.defs.has(id)) return
		this.drawer?.removed(id)
		this.defs.delete(id)
		this.own.delete(id)
		this.waiting.delete(id)
		for (const waiter of this.waiters.get(id) ?? []) waiter.reject(new Error(`The panel ${id} was taken away`))
		this.waiters.delete(id)
		for (const listener of [...this.removedListeners]) listener(id)
		this.changed()
	}
	/** A panel's definition, by its id */
	get(id: string): EditorPanelDef | undefined {
		return this.defs.get(id)
	}
	/** Every panel there is, open or not, in the order they were made known */
	list(): EditorPanelDef[] {
		return [...this.defs.values()]
	}
	/** Whether there is a panel of that id */
	has(id: string): boolean {
		return this.defs.has(id)
	}
	/** Whether the panel of an id is the editor's own, as it comes (nothing put in its place) */
	isOwn(id: string): boolean {
		return this.own.has(id)
	}
	/** The handle of a panel that is open (`EditorPanel`). None while it is closed, or while there is no dock */
	handle<K extends string>(id: K): EditorPanel<PanelApi<K>> | undefined {
		return this.drawer?.panel(id) as EditorPanel<PanelApi<K>> | undefined
	}
	/** What a panel offers the others (`panel.provide`), while it is open and has: typed by `EditorPanelApis` */
	api<K extends string>(id: K): PanelApi<K> | undefined {
		return this.drawer?.panel(id)?.api as PanelApi<K> | undefined
	}
	/**
	 * The handle of a panel once it is open, and what it offers with it: now, or as soon as it opens. With `open`, it
	 * is opened (rejected when there is no such panel); without, it waits for whoever opens it
	 */
	when<K extends string>(id: K, options: { open?: boolean } = {}): Promise<EditorPanel<PanelApi<K>>> {
		const open = this.handle(id)
		if (open) return Promise.resolve(open)
		if (options.open && !this.defs.has(id)) return Promise.reject(new Error(`There is no panel called ${id}`))
		const promise = new Promise<EditorPanel>((resolve, reject) => {
			const waiting = this.waiters.get(id) ?? []
			waiting.push({ resolve, reject })
			this.waiters.set(id, waiting)
		}) as Promise<EditorPanel<PanelApi<K>>>
		if (options.open) this.open(id)
		return promise
	}
	/**
	 * The names of the actions that open a panel and that open or close it (`open-<id>`, `toggle-<id>`), in
	 * `editor.keys`: for a menu's line, a button, a key
	 */
	actionsOf(id: string): { open: string; toggle: string } {
		const name = this.actionNames.get(id) ?? id
		return { open: `open-${name}`, toggle: `toggle-${name}` }
	}
	/** The panel an action opens or opens and closes (`actionsOf`), by the action's name */
	panelOf(action: string): EditorPanelDef | undefined {
		const match = /^(?:open|toggle)-(.+)$/.exec(action)
		if (!match) return undefined
		const own = [...this.actionNames].find((entry) => entry[1] === match[1])
		if (own) return this.defs.get(own[0])
		// (a panel whose actions are called otherwise is not found by its id: `open-map` opens a map, not Map settings)
		return this.actionNames.has(match[1]) ? undefined : this.defs.get(match[1])
	}
	/** Opens a panel: now, or as soon as the dock is there */
	open(id: string, options?: { over?: boolean }): void {
		if (this.drawer) this.drawer.open(id, options)
		else if (this.defs.has(id)) {
			this.waiting.set(id, options ?? {})
			this.changed()
		}
	}
	/** Closes a panel; or, before the dock is there, does not open it after all */
	close(id: string): void {
		if (this.drawer) this.drawer.close(id)
		else this.waiting.delete(id)
	}
	/** Told of each panel added (or in the place of another). Gives back what stops it */
	onAdded(listener: (def: EditorPanelDef) => void): () => void {
		this.addedListeners.add(listener)
		return () => void this.addedListeners.delete(listener)
	}
	/** Told of each panel taken away, by its id. Gives back what stops it */
	onRemoved(listener: (id: string) => void): () => void {
		this.removedListeners.add(listener)
		return () => void this.removedListeners.delete(listener)
	}

	/**
	 * Shows one of a panel's entries (`EditorPanelDef.search`, by the entry's id): the panel opened and brought to the
	 * front, then told the id (`panel.onReveal`). What picking the entry in the search does
	 */
	async reveal(id: string, entry: string): Promise<void> {
		const panel = (await this.when(id, { open: true })) as PanelHandle
		panel.focus()
		panel.revealed(entry)
	}
	/**
	 * The dock drew a panel, open: whoever waited for it has its handle, and the bus says so
	 *
	 * @internal
	 */
	opened(panel: EditorPanel): void {
		const waiting = this.waiters.get(panel.id)
		this.waiters.delete(panel.id)
		for (const waiter of waiting ?? []) waiter.resolve(panel)
		this.bus.emit('panel.opened', { id: panel.id })
	}
	/**
	 * A panel closed: the bus says so
	 *
	 * @internal
	 */
	closed(id: string): void {
		this.bus.emit('panel.closed', { id })
	}
	/**
	 * A panel offered the others something (`panel.provide`): whoever reads it through the editor reads again
	 *
	 * @internal
	 */
	provided(_panel: EditorPanel): void {
		this.changed()
	}

	/**
	 * The dock is there (or none, gone): it draws the panels from here on, and opens those that were asked to open
	 *
	 * @internal
	 */
	attach(drawer: PanelsDrawer | undefined): void {
		this.drawer = drawer
		if (!drawer) return
		const waiting = [...this.waiting]
		this.waiting.clear()
		for (const [id, options] of waiting) if (this.defs.has(id)) drawer.open(id, options)
	}
}
