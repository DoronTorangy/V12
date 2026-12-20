import type { Project } from './project'
import type { ClientRuntime } from '@v12-engine/client'
import { type GameMap, type Rules, type MapPaletteGroup, type Registry } from '@v12-engine/engine'
import type { GameView } from '@v12-engine/client'
import type { EditorIcon } from './icons'
import type { EditorLayoutPreset } from './layout'
import { type EditorMenu } from './menus'
import type { EditorPanelDef, PanelClient } from './panels'
import type { EditorExtension } from './extensions'
import { type GameToolDef } from './tools'
import { type SearchSource } from './search'
import type { GameActions } from '@v12-engine/client'
import type { EditorClient } from './EditorClient'
import type { InspectorSectionDef } from './inspector'
import type { EditorFiles } from './gameFiles'
import type { MapKindDef } from './kinds'
import type { MapAreaDef } from './MapEditor'
import type { Tokens } from '@v12-engine/client'
import type { EditorTheme } from './prefs'
import type { EditorShell, ShellState } from './shell'
import type { EditorLiteStage } from '#editor/lite/parts'

/**
 * A theme of the game's own for its editor, picked in the editor's settings with its own (`EditorOptions.themes`):
 * values of the interface's variables (`Tokens`: `accent`, `panel`, `radius`...) over one of the editor's themes, or
 * worked out from that theme's values
 *
 * @beta
 */
export interface EditorThemeDef {
	/** What it is kept and set by (`editor.setPrefs({ theme: id })`): not one of the editor's own (`dark`, `light`...) */
	id: string
	/** What the settings call it */
	label: string
	/** The editor's theme it is made over: `dark` when left out */
	base?: EditorTheme
	/** Its values, over the base's; or a function of the base's values */
	tokens: Partial<Tokens> | ((base: Readonly<Tokens>) => Partial<Tokens>)
}

/**
 * Kinds of thing on a map, as the outliner groups them, and as they are hidden and locked: the editor's own, and a kind of the game's own by its id
 *
 * @beta
 */
export type OutlineGroup =
	| 'units'
	| 'buildings'
	| 'resources'
	| 'camps'
	| 'regions'
	| 'points'
	| 'paths'
	| 'doodads'
	| 'lights'
	| 'fx'
	| 'decals'
	| 'sounds'
	| 'waterfalls'
	| 'mist'
	| 'weather'
	| 'clouds'
	| 'picture'
	| (string & {})

/**
 * What a game sets its map editor up with, however the editor is opened (`EditorOptions` for the client,
 * `EditorAppProps` on a page, `EditorSceneDef` as a scene of an app, `OpenEditorOptions` from `openEditor`): its
 * palette, extensions, tools, panels, actions, icons, kinds, areas, files, Inspector sections, menus, search, themes,
 * the map it starts on, its guide and its layout. Each of those takes it whole and hands it on
 *
 * @beta
 */
export interface EditorSetup {
	/**
	 * What keeps a map from being tried in the sandbox, in words, as the game the sandbox plays says: nothing for a
	 * map that can be. Asked before the sandbox is opened; every map can be, when left out
	 */
	sandboxCheck?: (map: GameMap) => string | undefined
	/** The groups of unit types to place. Units, heroes, buildings, resources and creeps when left out */
	palette?: (registry: Registry) => MapPaletteGroup[]
	/**
	 * Extensions of the editor (`EditorExtension`, `defineEditorExtension`): panels, tools, actions, menus, search,
	 * Inspector sections, kinds, icons, themes and layouts as one thing each, a package's or a mod's, put in after what
	 * the rest of these options say. `editor.extensions.add` in code
	 */
	extensions?: EditorExtension[]
	/** Tools and panels of the game's own (see `GameToolDef`, `EditorPanelDef`) */
	tools?: GameToolDef[]
	/** Panels of the game's own added to the editor (`EditorPanelDef`) */
	panels?: EditorPanelDef[]
	/**
	 * What the game says of the editor's actions and their keys (`editor.keys`): its own, asked before the editor's
	 * (`add`), those of the editor it leaves out (`hide`, by id) and those it changes (`change`: other keys to come
	 * with, other words, something else to do). In code: `editor.keys.define`, `forget`, `bind`
	 */
	actions?: GameActions<EditorClient>
	/**
	 * Icons of the game's own, by name: for its panels and tools, or in the place of the editor's (`save`, `terrain`…,
	 * see `EditorIcon`). The editor's own are Lucide's
	 */
	icons?: Record<string, EditorIcon>
	/** Where the editor's docs are (`https://…/docs`): a panel's help (`EditorPanelDef.docs`) links to its page there. No link when left out */
	docs?: string
	/**
	 * Kinds of thing of the game's own (`MapKindDef`): what its editor puts down that the engine's kinds do not say, kept
	 * in the map's data for its rules to read. Each has a tool, a look, a group of the Hierarchy and the Inspector. In
	 * code: `editor.kinds.add`, `remove`
	 */
	kinds?: MapKindDef[]
	/**
	 * Areas of the map editor of the game's own (`MapAreaDef`): made with the map editor of every map opened, and found
	 * by their ids (`editor.doc.area(id)`). In code: `editor.addMapArea`
	 */
	mapAreas?: MapAreaDef[]
	/**
	 * Where the game's own files its panels read and write are kept (`editor.files`): a store of the game's own
	 * (`EditorFiles`: an editor shipped to players, with downloads or a desktop shell). The project's through the dev
	 * server, or this browser's without one, when left out
	 */
	files?: EditorFiles
	/**
	 * Sections of the Inspector of the game's own, for what is selected (`InspectorSectionDef`): among the editor's own, or
	 * in the place of one of them. In code: `editor.inspector.add`, `remove`
	 */
	inspector?: InspectorSectionDef[]
	/** Menus of the game's own on the bar, before Window; one with the id of the editor's (`file`, `map`…) adds its lines to that one */
	menus?: EditorMenu[]
	/** Where the search (Ctrl+K) looks too, after the editor's own places (see `SearchSource`; `client.search.add` in code) */
	search?: SearchSource[]
	/**
	 * Themes of the game's own for its editor (`EditorThemeDef`), in its settings after the editor's own. `editor.addTheme`
	 * and `removeTheme` in code, `editor.setPrefs({ theme })` to put one on
	 */
	themes?: EditorThemeDef[]
	/**
	 * The map a new editor starts on, where nothing was kept, and File › New's first line: the game's own (a road
	 * already laid, its players). An empty one of 128 when left out. `editor.startMap` in code
	 */
	startMap?: GameMap | (() => GameMap)
	/**
	 * The map file of the project a new editor starts on, where nothing was kept, by its name (`road`, for
	 * `maps/road.vgmap.json`): opened as File › Open opens it, so Save writes it back. Where the dev server has the
	 * editor's plugin (`editorFiles`); `startMap` until it is read, and where there is no project or no such file.
	 * `editor.mapFiles.openFile(name)` in code
	 */
	startFile?: string
	/**
	 * Help › The guide: the address of the game's guide to its editor, or what opens it (given the editor: its project
	 * opens a file of the code, `editor.project.openInEditor`; and with F1 in a panel, the panel's page of the docs,
	 * `EditorPanelDef.docs`: `editor/play#use-cheats`). No line when left out
	 */
	guide?: string | ((editor: PanelClient, page?: string) => void)
	/**
	 * The layout the editor starts with, and Reset goes back to: one of the editor's by its id (`scene`, the scene
	 * alone, when left out; `terrain`, `objects`), or the game's own, said as the panels docked open
	 */
	layout?: string | EditorLayoutPreset
}

/**
 * A scene of the app the editor is a scene of (`EditorOptions.scenes`): what it is, and what of the game it shows, which
 * the Project panel opens in a tab of the editor
 *
 * @beta
 */
export interface EditorSceneInfo {
	/** The scene's id, which the Project panel and `EditorOptions.scenes` name it by */
	id: string
	/** What the scene is called in the Project panel */
	name: string
	/** What the scene is: a menu, a game, the editor or a screen */
	kind: 'menu' | 'game' | 'editor' | 'screen'
	/** The map file it plays */
	map?: string
	/** The cinematic it is */
	cinematic?: string
}

/**
 * What the editor's client is made with: the page's canvas and engine, the game, and how the game sets its editor up
 * (`EditorSetup`)
 *
 * @beta
 *
 */
export interface EditorOptions extends EditorSetup {
	/** What the app runs with (`ClientRuntime`): where the editor keeps maps, drafts and files in the browser. The page's when left out */
	runtime?: ClientRuntime
	/**
	 * The project the editor keeps its maps and the game's files in (`Project`), asked of the dev server already
	 * (`find`), as `EditorApp` does before it makes the editor. One of its own, which knows of none, when left out
	 */
	project?: Project
	/** The canvas the editor draws on */
	canvas: HTMLCanvasElement
	/**
	 * The editor's stage on the canvas (`createEditorStage` of `@v12-engine/editor/lite`, made by `EditorApp`): the
	 * editor takes what draws the map, what picks on it, the handles and the panels' views from it, and its loop and
	 * clock (`stage.engine`). The editor disposes of it
	 *
	 * @beta
	 */
	stage: EditorLiteStage
	/** The canvas drawn over the scene for the editor's overlays (lines, names, gizmos) */
	overlay: HTMLCanvasElement
	/** The game's rules module, whose definitions the map is made of */
	rules: Rules
	/** The registry of the game's definitions, built from its rules */
	registry: Registry
	/** How the game looks: the client side of its game module */
	view: GameView
	/** Id of the stored map to open. A new map when left out */
	mapId?: string
	/**
	 * What is open in the interface apart from the panels (`ShellState`): the page that draws the editor owns it, to read
	 * it. One of the editor's own when left out
	 */
	shellState?: ShellState
	/**
	 * What the editor asks of the page that draws it (`EditorShell`): menus, dialogs, the question before changes are
	 * lost, a file to open, playing the map here, the way out, a file changed on disk. One that asks nobody and plays
	 * nothing when left out. It opens its dialogs in `shellState`
	 */
	shell?: EditorShell
	/**
	 * Opens another scene of an app: a game on the map, the sandbox on it. An editor that is no scene of an app has
	 * none, and plays its maps over itself (Play here)
	 */
	goTo?: (scene?: string, args?: { map?: string }) => void
	/**
	 * The scene this editor is, `editor` when left out, and those it opens to play the map and to try it out. A game
	 * without them has no Play or Sandbox button. `list` is every scene of the app, as it is now (asked for as it may fetch
	 * those that do not say what they are): what the Project panel shows. None in an editor that is no scene of one
	 */
	scenes?: { editor?: string; play?: string; sandbox?: string; list?: () => Promise<readonly EditorSceneInfo[]> }
	/**
	 * The editor's own extension, which draws its own panels (`EDITOR_EXTENSION`): put in first. None for an editor with
	 * no screen
	 *
	 * @internal
	 */
	editorExtension?: EditorExtension
}

/**
 * A line of a menu of the editor (see `EditorClient.contextMenu`)
 *
 * @beta
 */
export interface EditorMenuItem {
	/** The text of the line */
	label: string
	/** A key it is also on, shown with it */
	key?: string
	/** Does what the line is for when it is picked */
	run?: () => void
	/** Whether the line is shown but cannot be picked */
	disabled?: boolean
	/** Whether the line is drawn as a dangerous one, such as a delete */
	danger?: boolean
	/** A line before it */
	separator?: boolean
	/** A line that is on or off: a tick before it while it is */
	checked?: boolean
}

export type { MapBeingEdited } from '@v12-engine/client'
