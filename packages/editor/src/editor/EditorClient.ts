import type { AnimationKind, ClipDef } from '@v12-engine/client'
import type { KeyedClip } from '#editor/clipEdit'
import type { Own } from '@v12-engine/client'
import type { MessagesFile } from '@v12-engine/client'
import { CLIFF_LOOKS_LAYER } from '@v12-engine/client/common'
import { AssetIndex, kindOfPath } from './assets/index'
import { assetFieldValue } from './assets/drop'
import type { MapRefTarget } from '@v12-engine/engine'
import { findReferences, type Reference, referenceLabel, referenceTargets, type ReferenceUse } from './references'
import { type EditorGroup, EditorState } from './map/editorData'
import { prefabBehind } from './map/prefabs'
import type { SpreadShape } from './map/types'
import type { TerrainRules } from './map/terrainRules'
import { lookOfCopy, looksOfCopies, ownLooks } from '@v12-engine/client/common'
import { EditorIdle } from './parts/idle'
import { SizeFollow } from './parts/sizeFollow'
import type { Limits } from '@v12-engine/client'
import { limitsOf } from '@v12-engine/client/common'
import type { ClientRuntime } from '@v12-engine/client'
import { pageRuntime } from '@v12-engine/client/common'
import { createRegistry, type DataCellLayer, type DataKind, type Rules } from '@v12-engine/engine'
import type { ChangedFiles } from '@v12-engine/client'
import { hotTarget, LOOK_RULES } from '@v12-engine/client/common'
import { Assets } from '@v12-engine/client/common'
import type { AssetCategory, CategorizedFile } from '@v12-engine/client'
import { assetCategoryOf, categoryName, mergeCategories, withFileIn } from '@v12-engine/client/common'
import { CATEGORY_ID } from '@v12-engine/client/common'
import { mapPictureUrl } from '@v12-engine/client/common'
import type { WorldDetail } from '@v12-engine/client'
import type { EngineFace } from '#editor/lite/engineFace'
import type { LitePerf } from '#editor/lite/perf'
import { createSignal } from 'solid-js'
import { EditorChanges } from './changes'
import { ToolState } from './toolState'
import {
	type CellLayerDef,
	createMap,
	type GameMap,
	type MapPaletteGroup,
	cloneMap,
	type MapProblem,
	WATER_DEEP,
	heightsToPixels,
	type MapSides,
	type MapThing,
	type PlayerId,
	type Registry,
	type UnitTypeDef,
	type Vec2
} from '@v12-engine/engine'
import {
	createLogRing,
	errorFields,
	generateMap,
	type GeneratorOptions,
	type InspectTarget,
	type LogRing,
	type MapGenerator,
	type MapTile,
	rootLogger
} from '@v12-engine/engine'
import type { GameClient } from '@v12-engine/client'
import type { HoverLook, ModelDef, OutlineLook } from '@v12-engine/client'
import { clientLog } from '@v12-engine/client/common'
import { done, EditorError, type EditorResult, refused, whyOf } from './result'
import { Actions } from '@v12-engine/client/common'
import type { GameView, Rgb } from '@v12-engine/client'
import { EDITOR_PANELS, editorActionsOf, kindAction, panelActions, toolActions } from './actions'
import { type EditorPanelDef, EditorPanels, panelThrew } from './panels'
import { EditorBus, mapChangeOf } from './bus'
import { type EditorShared, type EditorSharedValues, type SharedOptions, SharedValues } from './shared'
import { defaultFiles, EditorGameFiles } from './gameFiles'
import { type ModelAnatomy, modelAnatomy } from '@v12-engine/client/common'
import type { RtsCamera } from '@v12-engine/client/lite-views'
import { type ModelFileData, modelFiles, readModel, stoodSaid } from '#editor/gltfFiles'
import { readClipSource } from '#editor/editor/clipImport'
import {
	type BoneMap,
	clipBones,
	animationFileFacts,
	animationFilePath,
	appliedLook,
	clipsFilePath,
	makeAnimationFile,
	readClip,
	guessBones,
	makeClipsFile,
	MIXAMO_TO_KAYKIT,
	modelBones,
	type RetargetedClip
} from '#editor/retarget'
import { averageColor } from './averageColor'
import { lookPicture, patternPicture } from './patternPicture'
import { seedOf } from '#editor/editor/clientValues'
import { TEXTURE_SIZE } from '@v12-engine/client/common'
import {
	byCollectionEntries,
	countedAll,
	idIn,
	kindCollection,
	idOf,
	kindOf,
	MapEditor,
	maxBrushRadius,
	type BrushTool,
	type Named,
	type PrefabFile,
	type PrefabInstance,
	type PrefabParts
} from './MapEditor'
import { type ViewOverlay } from './viewOverlays'
import type { EditorIcon } from './icons'
import { EditorLayouts, type EditorLayoutPreset } from './layout'
import { EditorExtensions } from './extensions'
import { EditorInspector } from './inspector'
import { ContextMenus, kindOfTarget } from './contextMenus'
import { EditorData } from './data'
import { EditorFoliageStyles, type GameStyleFiles } from './foliageStyles'
import { PlayedFoliageOverlay } from './foliageOverlays'
import { GrassBrush } from './playGrass'
import { EditorKinds } from './kinds'
import { defaultMenus, EditorMenus } from './menus'
import { BRUSH_GROUPS } from './toolNames'
import { OBJECT_DEFAULTS, OBJECT_PROPERTY_KEYS, RESETTABLE_MAP_FIELDS } from './inspectorValues'
import { type BrushPreset, EDITOR_THEMES, type EditorPrefs, type EditorTheme, keepKeys, keepPrefs, parsePrefs, readKeys, readPrefs } from './prefs'
import type { Tokens } from '@v12-engine/client'
import { themeNamed } from '@v12-engine/client/common'
import { defaultPalette, paletteOwner, placeableFor } from './palette'
import { createTools, EditorTools, type GameToolDef, type EditorTool, type Tool, type ToolHost } from './tools'
import { assetPathFor, Project } from './project'
import { preparedMap, storedMap } from '@v12-engine/client/common'
import type { Arrangement, ByCollection, MapClip, MapAreaDef, Symmetry } from './MapEditor'
import type { Draft } from '@v12-engine/client'
import type { MapPack } from '@v12-engine/client'
import { type LooksEntry, LOOKS_FILE } from '@v12-engine/client/looks-file'
import type { ViewFile } from '@v12-engine/client'
import { CELL_LAYERS_FILE, FLOATS_FILE, HUD_FILE, laidFile, PINGS_FILE, relayFile, SOUNDS_FILE } from '@v12-engine/client/common'
import type { FoliageLook } from '@v12-engine/client'
import { foliageLookOf } from '@v12-engine/client/common'
import type { PingDef } from '@v12-engine/client'
import { rgbOf } from '@v12-engine/client/common'
import { EditorSearch, editorSearchSources, panelSearchSource, settingEntriesOf } from './search'
import { ModelPictures } from './pictures'
import type { EditorDock } from './dock'
import type { EditorLiteStage } from '#editor/lite/parts'
import { type EditorShell, headlessShell, ShellState } from './shell'
import type { EditorMenuItem, EditorOptions, EditorSceneInfo, EditorThemeDef, OutlineGroup } from './options'
import { EditorChecks } from './parts/checks'
import type { CinematicCatalog } from './cinematicCatalog'
import { EditorLanes } from './lanes'
import { EditorClipboard } from './parts/clipboard'
import { EditorObjectives } from './parts/objectives'
import { EditorRules } from './parts/rules'
import { EditorSounds } from './parts/sounds'
import { EditorCampaign } from './parts/campaign'
import { EditorOverview } from './parts/overview'
import { EditorCode } from './parts/code'
import { EditorRun } from './parts/run'
import { EditorLanguages } from './parts/languages'
import { EditorStatistics } from './parts/statistics'
import { EditorVersions } from './parts/versions'
import { EditorTemplates } from './parts/templates'
import { EditorViewPicture } from './parts/viewPicture'
import type { EditorDrawing } from './parts/drawing'
import { EditorMapFiles, type FilesMark } from './parts/files'
import { EditorMapTabs } from './parts/tabs'
import { EditorRecentMaps, EditorRecentTiles } from './parts/recent'
import { EditorInput } from './parts/input'
import { EditorLines } from './parts/lines'
import { EditorFraming } from './parts/look'
import type { EditorPicking } from './parts/picking'
import { EditorPlaying } from './parts/playing'
import { EditorPanelScene } from './parts/panelScene'
import { LocalSession, type World } from '@v12-engine/engine'
import type { DebugViewKind } from '@v12-engine/client/lite-views'
import { EditorPickRequests } from './parts/pickRequests'
import { EditorScreen } from './parts/screen'
import type { EditorViewports } from './parts/viewports'
import { EditorHistory, type MapHistory } from './history'
import { byKind, EditorSelection } from './parts/selection'
import { EditorPin } from './parts/pin'
import { resizeLoop } from '@v12-engine/client/common'
import type { MapGroundLayer } from '@v12-engine/client'

export type { DockPanelState, EditorDock } from './dock'
export type { EditorMenuItem, EditorOptions, EditorSceneInfo, EditorSetup, EditorThemeDef, MapBeingEdited, OutlineGroup } from './options'

export type { EditorTool } from './tools'

export { VIEW_OVERLAYS, type ViewOverlay } from './viewOverlays'

const MAX_FRAME_TIME = 0.1
/** How long the view's size may go on changing before it is followed anyway, in milliseconds (`resizeSoon`): longer than a panel's slide */
const SIZE_AT_MOST = 400

/** What of the selection is not an object or a camp, by kind: the selection's sets themselves */
export type SelectedMarkers = ByCollection<Set<number>>

/** Milliseconds between ticks of a game played here said on the bus (`play.tick`), at the least */
/** A game played here as the editor tells it: a file laid again, a debug view (what its client takes so far) */
type PlayedTold = {
	takeFile(def: ViewFile<unknown>, view: GameView, before?: Partial<GameView>): void
	debugView(kind: DebugViewKind | null): Promise<void>
}
const told = (game: GameClient): PlayedTold => game as unknown as PlayedTold

const TICK_EVERY = 100

/**
 * A model the Inspector looks into: what it is drawn as (`ModelDef`), called what, and as what it is used
 *
 * @beta
 */
export interface InspectedModel {
	/** The model the Inspector shows */
	model: ModelDef
	/** The model's name shown as the Inspector's heading */
	title: string
	/** A unit type, scenery or a file alone: what its cost as the game draws it is said for first */
	as: 'unit' | 'scenery' | 'file'
	/** The unit type it is the model of, where it is one's: how it dies, goes up and looks hurt are shown with it */
	type?: string
}

/**
 * What a panel shows in the Inspector in the place of the map's selection (`editor.inspect`): the Cinematic panel's
 * keys and clips selected, a game's panel's own picked thing. Drawn by a component or into an element (`Own`), given
 * the editor; its `id` says whose it is, so that a panel takes back only its own
 *
 * @beta
 */
export interface Inspected extends Own<{ client: EditorClient }> {
	/** The id of the panel that shows it in the Inspector; a panel takes back only what is its own */
	id: string
	/** Its heading over what it draws */
	title?: string
}

/** The panel the keyboard is in, by its id: none outside of every panel */
const focusedPanel = (): string | undefined =>
	typeof document === 'undefined' ? undefined : (document.activeElement?.closest<HTMLElement>('[data-panel-root]')?.dataset.panelRoot ?? undefined)

/** The files a game played here takes again as it starts, as their panels have them: it was made of them as they were */
const TAKEN_AT_PLAY: readonly ViewFile<unknown>[] = [CELL_LAYERS_FILE, HUD_FILE, FLOATS_FILE, PINGS_FILE, SOUNDS_FILE]

/**
 * The map editor: shows a map the way the game would, and changes it with brushes and by putting things down.
 * It draws with the same pieces as the game, fed from the map instead of from a session.
 *
 * What a click does is the picked tool's business (see `Tool`): the editor holds the scene, the camera, the selection
 * and what is shown, and hands the tool the pointer, the keys and every frame.
 *
 * Everything the editor does is here by name. Much of it is done by its parts, a file each in `parts/`, which hold
 * what they need to themselves: what is drawn (`EditorDrawing`), the lines and names over it (`EditorLines`), the
 * screen and the map (`EditorPicking`), the pointer and the keys (`EditorInput`), the selection (`EditorSelection`),
 * copying (`EditorClipboard`), the map's files (`EditorMapFiles`), playing it (`EditorPlaying`), its checks
 * (`EditorChecks`) and where the view looks (`EditorFraming`). A part reaches the editor as `host`, and another part
 * through it
 *
 * @public
 */
export class EditorClient implements ToolHost {
	/** The loop, the clock and the canvas's size the editor draws by (`stage.engine`) */
	readonly engine: EngineFace
	/** The editor's stage (`EditorOptions.stage`): what draws the map, what picks on it, the handles, the panels' views */
	readonly stage: EditorLiteStage
	/** What the drawing reads a frame by (its stand-in of a scene: what runs after a frame, the live portraits' stage): the browser tests' */
	readonly scene: EditorDrawing['world']['scene']
	/** The camera that looks at the map */
	readonly camera: RtsCamera
	/** The map being edited, with its history */
	doc: MapEditor
	/** Id of the map in the browser's storage, once kept there */
	mapId: string | undefined
	/** The files the map brings with it (`MapPack`): what it uses that is not the game's. Kept with it, exported in a `.vgmap` */
	pack: MapPack = {}
	/**
	 * The map file of the project this map is, by its name without `.vgmap.json`: where saving it goes, while
	 * developing. None for a map that has not been saved to the project yet, and in a built editor
	 */
	file: string | undefined
	/** The names of the scenes the editor moves between: its own, the game played, the sandbox, and a function listing the scenes */
	readonly scenes: { editor: string; play?: string; sandbox?: string; list?: () => Promise<readonly EditorSceneInfo[]> }
	private readonly paletteOf?: EditorOptions['palette']
	/** Whether there is anything not saved: the map (`mapFiles.dirty`), or the game's files a panel wrote (`files`) */
	get unsaved(): boolean {
		return this.mapFiles.dirty || this.files.unsaved().length > 0
	}

	/**
	 * The tool picked and what it works with (`ToolState`): the brush, the facing, the handles, the measure, what the
	 * picking tools picked, the game's tools' options. A tool is picked with `setTool`
	 *
	 * @beta
	 */
	readonly tool: ToolState = new ToolState(this)
	/**
	 * Its dock, while its interface has one: open, close and arrange its panels (its layouts, its sides, pinning). The
	 * panels themselves are `panels`, there whether the dock is or not
	 */
	dock?: EditorDock
	/**
	 * What the editor's keys and the pointer's buttons do, by name (S33): its own actions (`EDITOR_ACTIONS`), the game's
	 * (`EditorOptions.actions`) and its tools' (`GameToolDef.key`, `actions`), each on the keys it comes with or on those
	 * the one who uses the editor gave it (`bind`, `add`, `remove`, `reset`), kept in the browser. One more as the editor
	 * goes with `define`, one less with `forget`; done in code with `press`; `key(id)` is what a menu's line shows
	 *
	 * @beta
	 */
	readonly keys: Actions<EditorClient>
	/**
	 * The right-click menu by what is clicked (`EditorMenus`): `contextMenus.for('object', (context) => [...])` adds lines
	 * for a kind (`object`, `doodad`, `camp`, `region`, `point`, `path`, `light`, `effect`, a game's own kind, `ground`, or
	 * `'*'`), the editor's own among them, and gives back what takes them away @beta
	 */
	readonly contextMenus = new ContextMenus()
	// what is selected, by kind: the selection's own sets (`selection.sets`, one a collection), each the same set for good
	/** The scenery of the map, drawn as it is */
	readonly doodads: EditorDrawing['doodads']
	/**
	 * The level each thing is drawn at by its distance (`WorldDetail`), as in play: the models', the game's
	 * (`GameView.world.detail`) and the map's (`MapEnvironment.detail`) say
	 *
	 * @beta
	 */
	get detail(): WorldDetail {
		return this.drawing.renderer.kit.detail
	}
	/** Where the files of the game are: its own folder, then the shared ones */
	readonly assets: Assets
	/** Something to tell the user, like why something could not go there */
	status = ''

	/**
	 * What of the editor changed, by its part (`EditorChangeKind`): what the panels follow (`changes.of('map',
	 * 'selection')`), and what each part says as it changes (`changes.mark('tool')`). In the middle of an operation made
	 * over time (a drag, a number dragged) a change is said a few times a second, and at once as it ends
	 *
	 * @beta
	 */
	readonly changes: EditorChanges = new EditorChanges(
		() => !!this.doc?.changing,
		() => this.idle?.wake()
	)

	/**
	 * The canvas the scene is drawn on
	 *
	 * @internal
	 */
	readonly canvas: HTMLCanvasElement
	/** What the box takes besides the rest: trees, which a box over a forest would otherwise take by the hundred, and doodads */
	readonly boxTakes = { trees: false, doodads: true }
	/** Kinds of thing not drawn, and kinds not picked, while working on the rest (see `OutlineGroup`) */
	readonly hidden = new Set<OutlineGroup>()
	/** The kinds of thing that are not picked */
	readonly locked = new Set<OutlineGroup>()
	/**
	 * The editor's own over the map (FC1): things hidden or locked by id and the groups, kept with the map under
	 * the map's editor table (`GameMap.editor`, no game reads it); what is isolated, not kept
	 *
	 * @beta
	 */
	readonly editorState: EditorState = new EditorState({
		map: () => this.map,
		changed: () => this.doc.changed(),
		redraw: () => this.hiddenChanged()
	})
	/** What is shown over the map of what the rules make of it (`ViewOverlay`) */
	readonly overlays = new Set<ViewOverlay>(['names'])
	/**
	 * Every file the editor knows, as one index: the map's, the game's folder, the project's shared folders and
	 * `@v12-engine/assets`, each with its place, kind, tags, credit and where it is used (`AssetIndex`)
	 *
	 * @beta
	 */
	readonly assetIndex: AssetIndex
	/** The game's prefabs' contents, by name: what `prefabFiles` holds, for what puts one down */
	prefabs = new Map<string, MapClip>()
	/**
	 * The game's prefabs, by name: from the project's files while developing, from this browser otherwise
	 *
	 * @beta
	 */
	prefabFiles = new Map<string, PrefabFile>()
	/** The ground under the pointer, for the status bar */
	hovered: Vec2 | null = null
	/** The drafts of maps from before, a map each, newer than what was saved of them: offered to be taken up again */
	drafts: Draft[] = []
	/** The panels are put away, to see the map alone */
	panelsHidden = false
	private readonly toolOf: Record<EditorTool['kind'], Tool>
	/**
	 * The tools of the game's own (`GameToolDef`): declared (`EditorOptions.tools`), an extension's, or added in code
	 * (`add(def)` gives back what takes it away, `remove(id)`, `get`, `list`). The strip of tools, the keys that pick
	 * each and its own keys follow
	 *
	 * @beta
	 */
	readonly tools: EditorTools = new EditorTools(undefined, () => this.changes.mark('registries'))
	/**
	 * Layouts of the game's or an extension's, in Window › Layouts after the editor's own (`add(preset)` gives back what
	 * takes it away)
	 *
	 * @beta
	 */
	readonly layouts: EditorLayouts = new EditorLayouts(() => this.changes.mark('registries'))
	/**
	 * The extensions in the editor (`EditorExtension`, `defineEditorExtension`): declared (`EditorOptions.extensions`) or
	 * added in code. `add(extension)` puts all it brings into the editor and gives back what takes all of it away again;
	 * `remove(id)`, `get`, `has`, `list`
	 *
	 * @beta
	 */
	readonly extensions: EditorExtensions = new EditorExtensions(this)
	private readonly disposers: (() => void)[] = []
	private readonly resizeObserver: ResizeObserver

	/**
	 * What the editor was made with
	 */
	readonly options: EditorOptions
	/**
	 * What is open in the interface apart from the panels: a dialog, the list of keys, the tour, the palette, the tuning
	 * box. The page's own when it gave one (`EditorOptions.shellState`), else the editor's
	 *
	 * @beta
	 */
	readonly shellState: ShellState
	/**
	 * What the editor asks of the page that draws it: a menu opened, a dialog, whether changes may be lost, a file to
	 * open, playing the map here, the way out, a conflict with the file on disk. The page's own when it gave one
	 * (`EditorOptions.shell`), else one that asks nobody and plays nothing
	 *
	 * @beta
	 */
	readonly shell: EditorShell
	/**
	 * The game's own view, as the page has it (the editor draws a copy of it, `options.view`): what a game started from
	 * here (Play, the sandbox) is made of, so what a panel lays of a game's file (`fx.json`, `quality.json`,
	 * `cellLayers.json`) goes into it too
	 */
	private readonly gameView: GameView
	/** The game's caps (`GameView.world.limits`): the editor's scene draws as many lights, sounds, areas of mist as the game's does */
	readonly limits: Limits
	/** What the app runs with: where the editor keeps maps, drafts, prefabs and files in the browser (`runtime.storage`) */
	readonly runtime: ClientRuntime
	/** The project the editor keeps its maps and the game's files in, where there is one (`Project`): its own */
	readonly project: Project
	/**
	 * The parts the editor hands on to, a file each in `parts/`: what is drawn, the lines and names over it, the screen
	 * and the map, the pointer and the keys, the selection, the clipboard, the map's files, playing it, its checks,
	 * where the view looks
	 */
	readonly drawing: EditorDrawing
	/**
	 * How the frame is spent and what is drawn (the Metrics panel): the renderer's measures, and the editor's own work
	 * (`perf.client`). Measuring costs a little: on while someone looks (`perf.enabled`)
	 */
	readonly perf: LitePerf
	/**
	 * The lines and names drawn over the map
	 *
	 * @internal
	 */
	readonly lines: EditorLines = new EditorLines(this)
	/**
	 * The screen-to-map picking
	 *
	 * @internal
	 */
	// (the stage's: given in the constructor)
	readonly picking!: EditorPicking
	/**
	 * The pointer and the keys
	 *
	 * @internal
	 */
	readonly input: EditorInput = new EditorInput(this)
	/**
	 * What is selected, and what can be: picking a thing alone, everything, all of a type; hiding and locking kinds of
	 * thing; deleting what is selected
	 *
	 * @beta
	 */
	readonly selection: EditorSelection = new EditorSelection(this)
	/**
	 * The Inspector pinned to what is selected, to stay on it while others are picked (`pin()`, `unpin()`)
	 *
	 * @beta
	 */
	readonly pin: EditorPin = new EditorPin(this)
	/**
	 * Copying and pasting, here and between maps, duplicating what is selected, and the game's prefabs: saved, edited
	 * on their stage, placed and kept up with their files
	 *
	 * @beta
	 */
	readonly clipboard: EditorClipboard = new EditorClipboard(this)
	/**
	 * The map's objectives (campaign plan EQ3), kept in its data for the map objectives pack to give (`mapObjectives`):
	 * added, changed, moved and taken away, each a step of the history; their words in the view's, and the quest log
	 * they make (what the Objectives panel shows)
	 *
	 * @beta
	 */
	readonly objectives: EditorObjectives = new EditorObjectives(this)
	/**
	 * The map's rules (campaign plan MS1), kept in its data for the mission rules pack to run (`missionRules`): added,
	 * changed, moved and taken away, their actions too, each a step of the history; and the names a rule picks from
	 * (what the Rules panel shows)
	 *
	 * @beta
	 */
	readonly rules: EditorRules = new EditorRules(this)
	/**
	 * How the game's sounds are played (campaign plan EQ9), as its `sounds.json` says: each one's volume, pitch, reach,
	 * cutoff and bus, set as a step of the history, laid at once here and in a game played here, and played as it says
	 * (what the Sounds panel shows)
	 *
	 * @beta
	 */
	readonly sounds: EditorSounds = new EditorSounds(this)
	/**
	 * The game's campaign (campaign plan EQ8), as its `campaign.json` says it: its chapters, and its missions with their
	 * maps, pictures, briefing, loading screen, debrief and difficulty, each change a step of the history written into the
	 * file; a mission's map opened in a tab of its own (what the Campaign panel shows)
	 *
	 * @beta
	 */
	readonly campaign: EditorCampaign = new EditorCampaign(this)
	/**
	 * The game as a whole (E2E plan EDF4): the app's scenes, the game's maps, cinematics and campaign, what the project is
	 * and what its code imports, each opened in the editor, in the game or in the code editor (what the Project panel shows)
	 *
	 * @beta
	 */
	readonly overview: EditorOverview = new EditorOverview(this)
	/**
	 * The game's code, shown and not edited (E2E plan EDF6): its files with the definitions found in them, one read,
	 * searched, and opened in the code editor (what the Code panel shows)
	 *
	 * @beta
	 */
	readonly code: EditorCode = new EditorCode(this)
	/**
	 * The project run from the editor (E2E plan EDF5): its scripts started and stopped by the dev server, what they print,
	 * and the web game opened in a tab, watched and closed (what the Run panel shows)
	 *
	 * @beta
	 */
	readonly run: EditorRun = new EditorRun(this)
	/**
	 * The game's words in each of its languages (campaign plan LO2): every key and name with its source and its words in
	 * each language, stale where the source changed since; set as steps of the history into the game's
	 * `languages/<id>.json`, laid at once over the view and a game played here; out to CSV and back in (what the
	 * Languages panel shows)
	 *
	 * @beta
	 */
	readonly languages: EditorLanguages = new EditorLanguages(this)
	/**
	 * What is on the map, counted (campaign plan EQ7): each player's units, buildings and supply, the resources at each
	 * start, the shares of the ground walked and built on, the triangles drawn against the quality's budget; a count's
	 * things selected (what the Statistics panel shows)
	 *
	 * @beta
	 */
	readonly statistics: EditorStatistics = new EditorStatistics(this)
	/**
	 * Maps to start from (campaign plan EQ12): the map open now kept as a template without what stands or is painted on
	 * it, among the game's files (`templates/<name>.vgmap.json`), and a new map made of one (File › Save as template,
	 * File › New)
	 *
	 * @beta
	 */
	readonly templates: EditorTemplates = new EditorTemplates(this)
	/**
	 * Pictures of the view (campaign plan EQ13): what the camera looks at, at 1×, 2× or 4× its pixels, with nothing of the
	 * editor's in it, kept among the map's files (`images/<name>.png`) or made the map's preview (View › A picture of the
	 * view)
	 *
	 * @beta
	 */
	readonly viewPicture: EditorViewPicture = new EditorViewPicture(this)
	/**
	 * The versions of the map open (campaign plan EQ15): a snapshot of its file kept in this browser at each save, the
	 * last 20, what changed since one, one taken back as a change to save (what the Versions panel shows)
	 *
	 * @beta
	 */
	readonly versions: EditorVersions = new EditorVersions(this)
	/**
	 * Where the map is kept: saving it, opening another, importing and exporting, the files it brings, its drafts
	 *
	 * @beta
	 */
	readonly mapFiles: EditorMapFiles = new EditorMapFiles(this)
	/**
	 * Several maps open, pinned as tabs: each kept with its history and its files while another is open, and taken up
	 * again as it was
	 *
	 * @beta
	 */
	readonly tabs: EditorMapTabs = new EditorMapTabs(this)
	/**
	 * The maps opened last, for this game, kept in this browser (File › Open Recent): opened again, the one before, the
	 * list forgotten
	 *
	 * @beta
	 */
	readonly recent: EditorRecentMaps = new EditorRecentMaps(this)
	/**
	 * The tiles painted with last, for this game, kept in this browser: the Terrain panel's Recent row, to pick one again
	 *
	 * @beta
	 */
	readonly recentTiles: EditorRecentTiles = new EditorRecentTiles(this)
	/**
	 * The game's own files, as its panels read and write them (`waves.json`): in the game's folder of the project, this
	 * browser without one, or the game's own store (`EditorOptions.files`). What is written is a change until the map
	 * is saved (Ctrl+S), unless written `{ now: true }`
	 *
	 * @beta
	 */
	readonly files: EditorGameFiles
	/**
	 * Playing the map: here over the editor (Play here: paused, stepped, stopped), or in a scene of its own
	 *
	 * @beta
	 */
	readonly plays: EditorPlaying = new EditorPlaying(this)
	/**
	 * What the panels draw into the scene and do each frame (`panel.draw`, `panel.frame`, `editor.screen.onFrame`)
	 *
	 * @internal
	 */
	readonly panelScene: EditorPanelScene = new EditorPanelScene(this)
	/**
	 * The history, the map's steps and the game's own in one list (`EditorHistory`): `step(own)` makes a step of the
	 * game's own (a wave in `waves.json`, a tuned effect), undone and redone with the map's by Ctrl+Z and the History
	 * drawer; `begin`/`commit` make one step of several; `undo`, `redo`, `names`, `watch`. Follows the map's editor as
	 * another map is opened
	 */
	readonly history: EditorHistory = new EditorHistory(() => this.doc, {
		undo: (steps) => this.undo(steps),
		redo: (steps) => this.redo(steps),
		changed: () => this.changed()
	})

	/**
	 * The clicks in the scene a panel or code asked for (`pickFromScene`, `panel.pick`)
	 *
	 * @internal
	 */
	readonly pickRequests: EditorPickRequests = new EditorPickRequests(this)
	/**
	 * The scene the map is drawn in, as the editor shows it: what is under a point of the view, what a tool shows over
	 * the map, what is done each frame, pictures of models, the map's sounds and its hour
	 *
	 * @beta
	 */
	readonly screen: EditorScreen = new EditorScreen(this)
	/**
	 * The views of the panels (`panel.viewport`): looks at the scene from cameras of their own, and scenes of their own
	 *
	 * @internal
	 */
	// (the stage's: given in the constructor)
	readonly viewports!: EditorViewports
	/**
	 * What is wrong with the map (the Problems panel): shown, gone to, and kept quiet
	 *
	 * @beta
	 */
	readonly checks: EditorChecks = new EditorChecks(this)
	/**
	 * Where the view looks: at what is selected, straight down, closely, through a camera of the map
	 *
	 * @beta
	 */
	readonly framing: EditorFraming = new EditorFraming(this)

	constructor(options: EditorOptions) {
		// what is made before something fails is taken apart again: the engine and the window's listeners among it
		try {
			// the looks of the game's view in maps of the editor's own, copies made from its data looking as what they copy
			const view = ownLooks(options.view)
			looksOfCopies(view, options.registry)
			this.options = { ...options, view }
			this.shellState = options.shellState ?? new ShellState()
			this.shell = options.shell ?? headlessShell(this.shellState)
			this.gameView = options.view
			this.limits = limitsOf(view.world?.limits)
			const { canvas, registry } = options
			this.canvas = canvas
			this.scenes = {
				editor: options.scenes?.editor ?? 'editor',
				play: options.scenes?.play,
				sandbox: options.scenes?.sandbox,
				list: options.scenes?.list
			}
			this.paletteOf = options.palette
			this.runtime = options.runtime ?? pageRuntime
			this.prefs = readPrefs(this.runtime.storage)
			this.tool.gizmo.snap = this.prefs.snapByDefault
			this.project = options.project ?? new Project()
			// the console's places in a stack open in the code editor, while there is a project
			this.stopOfferingCode = this.project.offerCode(this.runtime)
			const stored = options.mapId ? preparedMap(options.mapId) : null
			const refusal = stored && this.mapFiles.refusal(stored)
			this.startMap = options.startMap
			this.startFile = options.startFile
			this.guide = options.guide
			const map = stored && !refusal ? stored : this.firstMap()
			this.mapId = map === stored ? options.mapId : undefined
			this.file = this.mapId ? storedMap(this.mapId, this.runtime.storage)?.file : undefined
			for (const kind of options.kinds ?? []) this.kinds.add(kind)
			for (const def of options.mapAreas ?? []) this.mapAreaDefs.set(def.id, def)
			for (const tool of options.tools ?? []) this.tools.add(tool)
			this.files = new EditorGameFiles(options.files ?? defaultFiles(options.rules.id, () => this.project.has(), this.runtime.storage), () =>
				this.changes.mark('files')
			)
			// the map's checks besides the engine's: what it looks like, the client's and the game view's own
			const rules = [...LOOK_RULES, ...(options.view.world?.mapRules ?? [])]
			this.doc = new MapEditor(map, registry, undefined, { kinds: this.kinds.list(), areas: this.mapAreas, rules })
			this.doc.historyLimit = this.prefs.historySteps
			// the cells picked with the Patch tool are of the map they were picked on
			this.doc.whenOpened(() => this.styles.clearSelection())
			this.watchEditor()
			Object.assign(this.icons, options.icons)
			for (const panel of options.panels ?? []) this.panels.add(panel)
			for (const menu of options.menus ?? []) this.menus.declare(menu)
			for (const source of options.search ?? []) this.search.add(source)
			for (const section of options.inspector ?? []) this.inspector.add(section)
			this.keys = new Actions(editorActionsOf(options))
			this.keys.context = this
			this.ownMenus()
			// the keys that pick the tools of the game's own kinds, with the editor's own tools' keys
			for (const kind of this.kinds.list()) this.keys.define(kindAction(kind), { before: 'put.turn-left' })
			// the keys that open and close the panels of the game's own (the editor's own have theirs): as they come and go
			const definePanel = (panel: EditorPanelDef) => {
				if (this.panels.isOwn(panel.id)) return
				for (const action of panelActions(panel, this.panels.actionsOf(panel.id).open.slice('open-'.length)))
					this.keys.define(action, { before: 'panels' })
			}
			for (const panel of this.panels.list()) if (!this.panels.isOwn(panel.id)) definePanel(panel)
			// and each panel's content in the search, as they come and go (a panel in the place of another: its own)
			const searchPanel = (panel: EditorPanelDef) => {
				this.search.remove(`panel:${panel.id}`)
				if (panel.search) this.search.add(panelSearchSource(panel))
			}
			for (const panel of this.panels.list()) searchPanel(panel)
			// the ticks of a game played here are followed only while something listens for them: as the first listener comes
			this.disposers.push(this.bus.whenListened('play.tick', () => this.watchTicks()))
			// the keys of the tools of the game's own added from here on (an extension's, code's): as they come and go
			this.disposers.push(
				this.tools.onAdded((def) => {
					const { own, pick, before } = toolActions(def)
					for (const action of own) this.keys.define(action, { before })
					this.keys.define(pick)
				}),
				this.tools.onRemoved((def) => {
					const { own, pick } = toolActions(def)
					for (const action of [...own, pick]) this.keys.forget(action.id)
				})
			)
			this.disposers.push(
				this.panels.onAdded(definePanel),
				this.panels.onAdded(searchPanel),
				this.panels.onRemoved((id) => {
					const { open, toggle } = this.panels.actionsOf(id)
					this.keys.forget(open)
					this.keys.forget(toggle)
					this.search.remove(`panel:${id}`)
				})
			)
			// the keys the one who uses the editor gave its actions, as they were kept; and kept again as they change
			this.keys.load(readKeys(this.runtime.storage))
			this.disposers.push(
				this.keys.onChange((kept) => {
					keepKeys(kept, this.runtime.storage)
					this.changes.mark('registries')
				})
			)
			if (this.mapId) this.mapFiles.loadPackOf(this.mapId)
			void this.clipboard.loadPrefabs()
			// the game's templates, for File › New to list at once
			void this.templates.list()
			// the maps opened last: the one open first, and each opened or saved from now on
			this.recent.note({ file: this.file, id: this.mapId })
			this.bus.on('file.opened', (event) => this.recent.note(event))
			this.bus.on('file.saved', (event) => this.recent.note(event))
			// a version of the map at each save, for the Versions panel
			this.bus.on('file.saved', () => void this.versions.keep())
			this.mapFiles.start()
			this.checks.start()
			this.tool.brush = {
				radius: 3,
				strength: 4,
				tile: 1,
				scatter: this.doc.info.scatterTypes()[0] ?? '',
				looks: [],
				variance: 0.2,
				shape: 'round',
				softness: 1,
				height: 1,
				step: 1,
				erase: 'everything'
			}

			const stage = (this.stage = options.stage)
			this.engine = stage.engine
			// the stage's parts: what picks, the panels' views
			Object.assign(this, { picking: stage.picking(this), viewports: stage.viewports(this) })
			// left alone, it draws as its setting says (OD2): as always, 15 a second, or not until woken
			this.idle = new EditorIdle({
				engine: this.engine,
				rule: () => this.prefs,
				mayIdle: () => !this.playing(),
				frame: () => this.frame()
			})
			this.assets = new Assets(options.view.files?.assets)
			// the world as a game draws it, and the editor's own over it: the scene and the camera are the world's
			this.drawing = stage.drawing(this)
			this.scene = this.drawing.world.scene
			this.camera = this.drawing.world.camera
			this.applyCameraSpeed()
			this.perf = stage.perf()
			this.drawing.world.times = this.perf.phases
			// the view is bordered by the editor's bars and panels: only the window's edges scroll it, where it reaches them
			this.camera.insideEdges = false
			// turned, it stays turned, as in Unity
			this.camera.springBack = false
			this.toolOf = createTools(this, this.tools)
			this.tools.attach(this)
			this.camera.lookAt({ x: map.width / 2, z: map.depth / 2 })
			this.assetIndex = new AssetIndex({
				folder: options.view.files?.assets,
				project: this.project,
				map: () => this.map,
				pack: () => Object.keys(this.pack),
				looks: () => this.view.units.looks as Readonly<Record<string, LooksEntry | undefined>>,
				icons: () => this.view.hud?.icons,
				tiles: () => this.view.ground?.tiles,
				cinematics: () => this.cinematics.defs(),
				prefabs: () => this.prefabFiles,
				uses: (asset) => this.view.files?.assetUses?.({ path: asset.path, kind: asset.kind }) ?? [],
				registry: this.registry
			})
			this.drawing.applyGraphics(this.prefs.graphics)
			this.engine.maxFPS = this.prefs.maxFps > 0 ? this.prefs.maxFps : undefined
			this.drawing.mergeScenery(this.prefs.mergeScenery)
			this.drawing.animateUnits = this.prefs.animateUnits
			this.drawing.renderer.kit.detail.full = this.prefs.fullDetail
			this.doodads = this.drawing.doodads
			this.perf.scenery = () => this.doodads.stats
			this.perf.detail = () => this.detail.stats
			this.perf.budget = () => this.drawing.renderer.kit.budget.sample()
			this.applyFrameBudget()

			this.input.attach()
			this.listen(window, 'beforeunload', (e) => {
				if (this.unsaved) e.preventDefault()
			})
			// back to the window: the map's file may have changed on disk meanwhile (a pull, another editor)
			this.listen(window, 'focus', () => void this.mapFiles.checkFile())
			// in full screen and out (by its button, its key, or the browser's Escape): the bar says which
			const fullScreen = () => this.changes.mark('view')
			document.addEventListener('fullscreenchange', fullScreen)
			this.disposers.push(() => document.removeEventListener('fullscreenchange', fullScreen))
			// the Console: everything said while the editor is open (its own, the client's, a game played here), and what the page did not catch
			this.disposers.push(rootLogger.to(this.logs.sink))
			// what the scripts run from the editor print goes to the Console, and the games opened from it are watched, with the Run panel closed too
			this.disposers.push(this.run.listen())
			// a new version of the game's files, saved while the editor is open in the dev server (hot reload)
			this.disposers.push(
				hotTarget({
					game: registry.game,
					module: () => registry.module,
					rules: (game) => this.takeRules(game),
					view: (view) => this.takeView(view),
					files: (changed) => this.takeFiles(changed)
				})
			)
			this.disposers.push(
				this.logs.onEntry((entry) => {
					if (entry.level === 'warn' || entry.level === 'error') this.changes.mark('status')
				})
			)
			// (one a panel's handler threw is the panel's, shown in it: the page says it no more)
			this.listen(window, 'error', (e) => {
				if (resizeLoop(e)) return
				if (panelThrew(e)) e.preventDefault()
				else clientLog.error('page', e.message || 'An error nobody caught', { error: errorFields(e.error ?? e.message) })
			})
			this.listen(window, 'unhandledrejection', (e) =>
				clientLog.error('page', `A promise failed and nobody caught it: ${errorFields(e.reason).message}`, { error: errorFields(e.reason) })
			)
			this.resizeObserver = new ResizeObserver(() => this.resizeSoon())
			this.resizeObserver.observe(canvas)
			this.resize()
			this.drawing.refresh()
			// the extensions last, with everything they add to there: the editor's own first, which draws its own panels
			// (where a game's of the same id took a panel's place, the game's stays)
			for (const extension of [options.editorExtension ?? [], options.extensions ?? []].flat()) this.extensions.add(extension)
			this.status = refusal || this.mapFiles.strangersNote()
			// the map as it was opened, whatever making the editor did to it: no changes yet
			this.mapFiles.saved()
		} catch (error) {
			this.dispose()
			throw error
		}
	}

	/** The map the game starts its editor on (`EditorOptions.startMap`): set in code too. An empty one of 128 when there is none */
	startMap?: GameMap | (() => GameMap)
	/**
	 * The map file of the project the editor starts on (`EditorOptions.startFile`), read as it opens. Later, in code:
	 * `openFile(name)`
	 */
	startFile?: string
	/** The game's guide to its editor, for Help: an address, or what opens it */
	guide?: EditorOptions['guide']

	/** A map to start on: the game's (a copy of it), or an empty one */
	firstMap(): GameMap {
		const given = typeof this.startMap === 'function' ? this.startMap() : this.startMap
		return given ? cloneMap(given) : this.newMap(128)
	}

	/**
	 * Opens the game's guide to its editor (`guide`): its address in a tab of its own, or what the game does, told the
	 * page of the docs asked for (`page`, a panel's: `editor/look#add-sounds-and-music-to-the-map`) where it is a function
	 */
	openGuide(page?: string): void {
		if (typeof this.guide === 'function') this.guide(this, page)
		else if (this.guide) window.open(this.guide, '_blank', 'noopener')
	}

	/**
	 * The page of the docs of a panel (`EditorPanelDef.docs` under `EditorOptions.docs`): none where the editor is not
	 * told where its docs are, or the panel has no page
	 */
	panelDocs(id: string): string | undefined {
		const base = this.options.docs
		const page = this.panels.get(id)?.docs
		return base && page ? `${base.replace(/\/$/, '')}/${page}` : undefined
	}

	/**
	 * Opens the docs of a panel (campaign plan EQ14, F1): the one the keyboard is in when none is said, its page of the
	 * docs in a tab of its own (`panelDocs`), or the game's guide told the page (`openGuide`); the guide itself outside of
	 * a panel. False where there is nothing to open
	 */
	openPanelDocs(id: string | undefined = focusedPanel()): boolean {
		const url = id ? this.panelDocs(id) : undefined
		if (url) {
			window.open(url, '_blank', 'noopener')
			return true
		}
		if (!this.guide) return false
		this.openGuide(id ? this.panels.get(id)?.docs : undefined)
		return true
	}

	/** An empty map for the game this editor is on */
	newMap(size: number): GameMap {
		return createMap({ width: size, depth: size, game: this.options.rules.id, tileset: this.registry.tileIds })
	}

	/** The game's generator of maps (`Rules.generator`): what New map from a generator makes a map with. None, no such line */
	get generator(): MapGenerator | undefined {
		return this.options.rules.generator
	}

	/**
	 * A map made by the game's generator (`generateMap`), with what is wrong with it: not opened. What the dialog's
	 * preview shows; `openGenerated` opens one
	 */
	generate(options: GeneratorOptions): { map: GameMap; problems: MapProblem[]; seed: number } | undefined {
		const generator = this.generator
		return generator ? generateMap(generator, options, this.registry) : undefined
	}

	/**
	 * Makes a map with the game's generator and opens it, as a new map not saved yet: what the dialog's Make does. A map
	 * already made of the same options (the dialog's preview) is opened as it is. False where there is no generator, or
	 * the map open now is not to be let go
	 */
	async openGenerated(options: GeneratorOptions, made?: GameMap): Promise<boolean> {
		// a map as the generator made it is let go of without asking; one changed since, or another, asks
		if (!this.untouchedSinceGenerated && !(await this.mayDiscard())) return false
		return this.openMade(options, made)
	}

	/** Where the map was when the generator made it: a map no one changed since is let go of without asking (`regenerate`) */
	private generatedAt?: { map: GameMap; version: number; terrain: number }

	/** Makes and opens, asking nothing */
	private openMade(options: GeneratorOptions, made?: GameMap): boolean {
		const map = made ?? this.generate(options)?.map
		if (!map) return false
		this.open(cloneMap(map), undefined)
		this.generatedAt = { map: this.doc.map, version: this.doc.version, terrain: this.doc.terrainVersion }
		this.say(`${map.name}: made by the game's generator, seed ${map.generated?.seed}. Map › Regenerate makes another`)
		return true
	}

	/** Whether the map open now is as the generator made it: nothing changed since */
	get untouchedSinceGenerated(): boolean {
		const at = this.generatedAt
		return !!at && at.map === this.doc.map && at.version === this.doc.version && at.terrain === this.doc.terrainVersion
	}

	/**
	 * The map open now made again by the game's generator, of the options it was made with (`GameMap.generated`), with
	 * another seed (the next when not said): a new map, not saved. Asks before letting go of changes made since it was
	 * generated, and only then. False for a map no generator made
	 */
	async regenerate(seed?: number): Promise<boolean> {
		const made = this.map.generated
		if (!made || !this.generator) return false
		const options = { ...made.options, seed: seed ?? made.seed + 1, name: undefined }
		return this.openGenerated(options)
	}

	/**
	 * A picture of a map seen from above, as lists of maps show it (`mapPicture`, with the game's tiles), at most `size`
	 * across, as an address for the page: the map open now when none is given; its scenery as dots with `doodads`. With a
	 * `key` (what the map is known by and when it changed), it is kept, and not drawn again
	 */
	pictureOf(map: GameMap = this.map, size = 128, more: { doodads?: boolean } = {}, key?: string): string {
		return mapPictureUrl(map, this.registry, this.options.view, size, more, key)
	}

	/**
	 * What the ground can be painted with, for the palette: the game's tiles, then the map's own grounds (`own`, with the
	 * address of their picture), by their index in the paint
	 */
	/** The game's layers of cells, for the editor to paint (`Rules.cellLayers`) */
	get cellLayers(): readonly CellLayerDef[] {
		return this.options.rules.cellLayers ?? []
	}

	/**
	 * Picks the brush that paints one of the game's layers of cells, with a value: 0 takes the layer away under it. What
	 * the Layers buttons of the Terrain panel do
	 */
	paintCells(layer: string, value = 1): void {
		this.tool.brush.cellLayer = layer
		this.tool.brush.cellValue = value
		this.setTool({ kind: 'brush', brush: 'cells' })
		this.drawing.layOverlay()
	}

	/**
	 * Picks the brush that paints a look of the walls of cliffs on the map (`MapCliff.looks`, by its id), or takes the
	 * looks away with 0: the cells brush on the map's layer `CLIFF_LOOKS_LAYER`. What is painted shows while it is picked,
	 * each look in its colour (`cliffLookColor`)
	 */
	paintCliffLook(id: number): void {
		this.paintCells(CLIFF_LOOKS_LAYER, id)
	}

	/**
	 * Picks the brush that keeps things off the ground by hand (`GameMap.pathing`): `BLOCKS_BUILD` for no building,
	 * `BLOCKS_WALK` for an invisible wall, 0 to take either away. What the Pathing buttons of the Terrain panel do; what
	 * is kept off shows while it is picked
	 */
	paintPathing(value: number): void {
		this.tool.brush.pathing = value
		this.setTool({ kind: 'brush', brush: 'pathing' })
		this.drawing.layOverlay()
	}

	/** The ground's tiles of the map: its tileset in order, each with name, swatch colour, picture and its speed */
	get tiles(): {
		index: number
		id: string
		name: string
		color: Rgb
		own?: boolean
		picture?: string
		adjust?: MapTile['adjust']
		speed?: number
	}[] {
		const colors = this.drawing.tileColors()
		const { tileset } = this.map
		const game = this.registry.tiles.map((tile) => {
			// a tile shows on its swatch the picture the ground is painted with: its file, or its texture made in code
			const look = this.view.ground?.tiles?.[tile.id]
			const color = colors[tileset.indexOf(tile.id) + 1]
			const pattern =
				look?.pattern === undefined
					? 'plain'
					: typeof look.pattern === 'string'
						? (this.view.ground?.patterns?.[look.pattern] ?? look.pattern)
						: look.pattern
			const picture = look?.texture
				? this.assets.textureUrl(look.texture)
				: look?.mix
					? undefined
					: lookPicture(tile.id, pattern, look?.color ?? color, seedOf(tile.id), look?.recipe, 64, this.view.ground?.patterns)
			return {
				index: tileset.indexOf(tile.id) + 1,
				id: tile.id,
				name: tile.name,
				// how fast one walks over it, where the rules say (slow ground)
				...(tile.speed !== undefined && tile.speed !== 1 && { speed: tile.speed }),
				color,
				...(picture && { picture }),
				...(look?.adjust && { adjust: look.adjust as MapTile['adjust'] })
			}
		})
		const own = this.doc.look.ownTiles.map((tile) => ({
			index: tileset.indexOf(tile.id) + 1,
			id: tile.id,
			name: tile.name,
			color: colors[tileset.indexOf(tile.id) + 1] ?? tile.color,
			own: true,
			...(tile.texture
				? { picture: this.assets.textureUrl(tile.texture) }
				: tile.pattern && { picture: patternPicture(tile.pattern, tile.color, 64, this.view.ground?.patterns) }),
			...(tile.adjust && { adjust: tile.adjust })
		}))
		return [...game, ...own].filter((tile) => tile.index > 0)
	}

	/**
	 * A ground of the map's own made from a picture (PNG, JPEG or WebP): the picture is brought by the map (in its
	 * `textures/`), the ground is coloured as the picture is on average, named as the file is, and picked to paint
	 * with. Refused, saying why, where it cannot be
	 */
	async groundFromPicture(file: File, name = file.name.replace(/\.[^.]+$/, '')): Promise<EditorResult<MapTile>> {
		const picture = await this.takePicture(file)
		if (!picture.ok) return picture
		const tile = this.addGround(name, picture.value)
		if (!tile.ok) this.mapFiles.removeFromPack(`textures/${picture.value.texture}`)
		return tile
	}

	/**
	 * A ground of the map's own made of a texture there is already, by its path in `textures/`: the map's own files
	 * first, then the game's and the shared ones (as `Assets.textureUrl` finds it). Coloured as it is on average, named
	 * as its file is, and picked to paint with. A texture taken in by the Assets panel is painted with this way
	 */
	async groundFromTexture(texture: string, name = texture.replace(/^.*\//, '').replace(/\.[^.]+$/, '')): Promise<EditorResult<MapTile>> {
		const known = this.doc.look.ownTiles.find((tile) => tile.texture === texture)
		if (known) {
			// a ground of it there is already: that one is picked
			this.tool.brush.tile = this.map.tileset.indexOf(known.id) + 1
			this.say(`${known.name} is a ground of the map's already: picked to paint with`)
			return done(known)
		}
		let color: Rgb
		try {
			const response = await fetch(this.assets.textureUrl(texture))
			if (!response.ok) throw new Error(`${response.status}`)
			color = await averageColor(await response.blob())
		} catch (error) {
			clientLog.debug('editor', 'a texture could not be read as a picture', { texture, error: errorFields(error) })
			return refused(`The texture ${texture} could not be read as a picture`)
		}
		return this.addGround(name, { texture, color })
	}

	/** A ground of the map's own, picked to paint with. Refused where the map holds as many as it can */
	private addGround(
		name: string,
		picture: { texture?: string; color: Rgb; pattern?: MapTile['pattern']; mix?: MapTile['mix'] }
	): EditorResult<MapTile> {
		const made: { tile: MapTile | null } = { tile: null }
		this.edit((editor) => (made.tile = editor.look.addTile({ name, ...picture })))
		const { tile } = made
		if (!tile) return refused('The map holds as many grounds as it can')
		this.tool.brush.tile = this.map.tileset.indexOf(tile.id) + 1
		this.setTool({ kind: 'brush', brush: 'paint' })
		this.say(`${name}: a ground of the map's own, to paint with`)
		return done(tile)
	}

	/**
	 * A ground of the map's own made in code (`MapTile.pattern`): a pattern of the client's or of the game's own
	 * (`GameView.ground.patterns`, by id) in a colour, with a seed of its own, picked to paint with. Grass in a meadow's green
	 * when nothing is said
	 */
	groundFromPattern(
		name = 'Pattern',
		pattern: NonNullable<MapTile['pattern']> = { kind: 'grass' },
		color: Rgb = [0.36, 0.56, 0.24]
	): EditorResult<MapTile> {
		return this.addGround(name, { color, pattern: { ...pattern, seed: pattern.seed ?? this.doc.rng.int(1, 99999) } })
	}

	/**
	 * A ground of the map's own mixed of two others, by id (the game's tiles or the map's own), in patches of a noise
	 * (`MapTile.mix`): half of each, in a colour between theirs, picked to paint with
	 */
	groundFromMix(first: string, second: string, name = 'Mix'): EditorResult<MapTile> {
		const mix: NonNullable<MapTile['mix']> = { first, second, seed: this.doc.rng.int(1, 99999) }
		return this.addGround(name, { color: this.mixColor(mix), mix })
	}

	/** Changes how a mixed ground is mixed: what of, how much of each, its patches. Its colour follows */
	setGroundMix(id: string, change: Partial<NonNullable<MapTile['mix']>>): void {
		const tile = this.doc.look.ownTiles.find((each) => each.id === id)
		if (!tile?.mix) return
		const mix = { ...tile.mix, ...change }
		this.setGround(id, { mix, color: this.mixColor(mix) })
	}

	/** The colour of a mix: between its two grounds', as much of the second as it has */
	private mixColor(mix: NonNullable<MapTile['mix']>): Rgb {
		const colorOf = (id: string) => this.tiles.find((tile) => tile.id === id)?.color ?? ([0.5, 0.5, 0.5] as Rgb)
		const [a, b] = [colorOf(mix.first), colorOf(mix.second)]
		const k = mix.balance ?? 0.5
		return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
	}

	/**
	 * A ground made in code made a picture: drawn as its texture is, kept among the map's files (`textures/`), and the
	 * ground the picture from then on. For a picture to work on further. Refused for a ground that is no pattern
	 */
	groundPatternToPicture(id: string): EditorResult<string> {
		const tile = this.doc.look.ownTiles.find((each) => each.id === id)
		if (!tile?.pattern) return refused('That ground is not made in code: it has no pattern to draw')
		const url = patternPicture(tile.pattern, tile.color, TEXTURE_SIZE, this.view.ground?.patterns)
		const data = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))
		const base = `${tile.id.replace(/^map-/, '')}.png`
		let texture = base
		for (let n = 2; `textures/${texture}` in this.pack; n++) texture = base.replace(/\.png$/, `-${n}.png`)
		this.mapFiles.addToPack(`textures/${texture}`, data)
		this.setGround(id, { texture, pattern: undefined })
		return done(texture)
	}

	/** Another picture for a ground of the map's own: brought by the map, and the ground coloured as it is */
	async groundPicture(id: string, file: File): Promise<EditorResult> {
		const picture = await this.takePicture(file)
		if (!picture.ok) return picture
		this.setGround(id, picture.value)
		return done()
	}

	/** A picture taken into the map's files as a texture, with its colour on average. Refused where it is none */
	private async takePicture(file: File): Promise<EditorResult<{ texture: string; color: Rgb }>> {
		if (!/\.(png|jpe?g|webp)$/i.test(file.name)) return refused(`${file.name}: a ground is made of a PNG, JPEG or WebP picture`)
		const data = new Uint8Array(await file.arrayBuffer())
		let color: Rgb
		try {
			color = await averageColor(new Blob([data], { type: file.type || 'image/png' }))
		} catch (error) {
			clientLog.debug('editor', 'a picture could not be read', { file: file.name, error: errorFields(error) })
			return refused(`${file.name} could not be read as a picture`)
		}
		// its own name in the map's files: another picture of the same name is not replaced
		const base = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')
		let texture = base
		for (let n = 2; `textures/${texture}` in this.pack; n++) texture = base.replace(/(\.[^.]+)$/, `-${n}$1`)
		this.mapFiles.addToPack(`textures/${texture}`, data)
		return done({ texture, color })
	}

	/**
	 * Lays a layer over a ground of the map's own (`MapTile.layers`, `MapGroundLayer`), last: moss in patches when
	 * nothing is said, with a seed of its own. A step of the history; the layer's place among them, or -1 for no ground
	 */
	addGroundLayer(id: string, layer?: MapGroundLayer): number {
		const tile = this.doc.look.ownTiles.find((each) => each.id === id)
		if (!tile) return -1
		const made: MapGroundLayer = layer ?? {
			pattern: { kind: 'moss', color: [0.3, 0.45, 0.2], seed: this.doc.rng.int(1, 99999) },
			mask: { kind: 'patches', balance: 0.35, seed: this.doc.rng.int(1, 99999) }
		}
		const layers = [...(tile.layers ?? []), made]
		this.setGround(id, { layers })
		return layers.length - 1
	}

	/** Changes a layer of a ground of the map's own: what is said of it over what it was (`undefined` takes a field away) */
	setGroundLayer(id: string, index: number, change: Partial<MapGroundLayer>): void {
		const tile = this.doc.look.ownTiles.find((each) => each.id === id)
		const layers = [...(tile?.layers ?? [])]
		if (!tile || !layers[index]) return
		const next = { ...layers[index], ...change }
		for (const key of Object.keys(next) as (keyof MapGroundLayer)[]) if (next[key] === undefined) delete next[key]
		layers[index] = next
		this.setGround(id, { layers })
	}

	/** Takes a layer of a ground of the map's own away */
	removeGroundLayer(id: string, index: number): void {
		const tile = this.doc.look.ownTiles.find((each) => each.id === id)
		if (!tile?.layers?.[index]) return
		const layers = tile.layers.filter((_, i) => i !== index)
		this.setGround(id, { layers: layers.length ? layers : undefined })
	}

	/** Moves a layer of a ground of the map's own to another place among them: later is over more of them */
	moveGroundLayer(id: string, from: number, to: number): void {
		const tile = this.doc.look.ownTiles.find((each) => each.id === id)
		const layers = [...(tile?.layers ?? [])]
		if (!tile || !layers[from] || to < 0 || to >= layers.length || to === from) return
		const [moved] = layers.splice(from, 1)
		layers.splice(to, 0, moved)
		this.setGround(id, { layers })
	}

	/**
	 * Plays the map here to try a computer player (master plan OC4): the game played here, the Inspector on that seat
	 * (what it is thinking, its goals and decisions) and the game's AI overlay on where its view has one. Whether it
	 * could be played (the editor's interface plays it, and the map has no error) @beta
	 */
	testComputer(player: PlayerId): boolean {
		// (as Play here would not: the map has an error, or a game is played already)
		if (!this.shell.playHere || this.playing() || this.problems.some((problem) => problem.error)) return false
		const off = this.bus.on('play.started', (game) => {
			off()
			this.inspecting = { player }
			this.dock?.open('inspector')
			game.debugTools.aiOverlay = true
			this.changes.mark('play')
		})
		this.shell.playHere()
		return true
	}

	/** Changes a ground of the map's own (`MapTile`): its name, picture or colour */
	setGround(id: string, change: Partial<Omit<MapTile, 'id'>>): void {
		this.edit((editor) => editor.look.setTile(id, change))
	}

	/** Takes a ground of the map's own away: where it was painted is unpainted. Its picture stays among the map's files */
	removeGround(id: string): void {
		const index = this.map.tileset.indexOf(id) + 1
		this.edit((editor) => editor.look.removeTile(id))
		if (this.tool.brush.tile === index) this.tool.brush.tile = 0
	}

	/** Whether the map can be played, and tried out in the sandbox, from here: there are scenes for that */
	get canPlay(): boolean {
		return this.scenes.play !== undefined
	}

	/** Whether the map can be tried out in the sandbox from here */
	get canSandbox(): boolean {
		return this.scenes.sandbox !== undefined
	}

	/**
	 * Listens to something until the editor is taken apart
	 *
	 * @internal
	 */
	listen<K extends keyof WindowEventMap>(
		target: EventTarget,
		type: K,
		handler: (event: WindowEventMap[K]) => void,
		options?: AddEventListenerOptions
	): void {
		target.addEventListener(type, handler as EventListener, options)
		this.disposers.push(() => target.removeEventListener(type, handler as EventListener, options))
	}

	/** The map being edited */
	get map(): GameMap {
		return this.doc.map
	}

	/**
	 * The map being edited, for the Data panel's scope "This map" (`editor.data.scope = 'map'`, campaign plan RC8): its
	 * own definitions, set as a step of its history
	 *
	 * @internal
	 */
	readonly mapData = {
		definitions: () => this.doc.map.definitions,
		setDefinitions: (definitions: GameMap['definitions']) => this.edit((editor) => editor.info.setDefinitions(definitions))
	}

	/** The game's registry of unit types, items, tiles and so on */
	get registry(): Registry {
		return this.options.registry
	}

	/** Whether the editor fills the screen (the browser's full screen, `toggleFullScreen`) */
	get fullScreen(): boolean {
		return !!document.fullscreenElement
	}

	/** Has the editor fill the screen, its element alone, or back in its page */
	toggleFullScreen(): void {
		if (document.fullscreenElement) return void document.exitFullscreen()
		const element = this.shell.element?.() ?? document.documentElement
		element.requestFullscreen().catch((error: Error) => this.say(`The browser would not fill the screen: ${error.message}`))
	}

	/** Starts the editor's frames, and its idle watch */
	start(): void {
		this.idle.start()
	}

	/**
	 * When the editor is left alone (`EditorPrefs.whenIdle`): whether it is idle now, and `wake()` to draw as always
	 * again @beta
	 */
	readonly idle!: EditorIdle

	/**
	 * Fits the view to its canvas once its size stops changing, at the start of a frame, just before it is drawn.
	 * Resizing a canvas clears it, and a resize between a frame and the page being painted (where a ResizeObserver is
	 * told) shows that cleared canvas for a moment: as a window is dragged bigger, a flicker every step. And a panel
	 * sliding open or shut changes the view's size every frame of its slide (some 28 sizes in a quarter of a second at
	 * 120 frames a second): resized each time, Chrome showed the view black for the whole slide (reported by the owner),
	 * though each frame was drawn whole. So the size is followed only once it holds from one frame to the next, or
	 * every `SIZE_AT_MOST` while it goes on changing (a window dragged); until then the last picture is shown cropped
	 * to the view (`object-fit: cover`, `pageView`)
	 */
	resizeSoon(): void {
		this.sizeChanged = true
		this.idle?.wake()
	}

	private sizeChanged = false
	/** When the size, once changed, is followed (`resizeSoon`) */
	private readonly sizeFollow = new SizeFollow(SIZE_AT_MOST)

	/** Fits the view to the size of its canvas, now: `resizeSoon` is what keeps it from flickering */
	resize(): void {
		this.engine.resize()
		this.drawing.overlay.resize(this.canvas.clientWidth, this.canvas.clientHeight)
	}

	/**
	 * The tool that is picked
	 *
	 * @internal
	 */
	get active(): Tool {
		return this.toolOf[this.tool.picked.kind]
	}

	/**
	 * Tells the user something for a moment, over the editor (the page's toast: `EditorShell.toast`), and in the status
	 * line besides: a file taken in, what went wrong with it. `undo` puts an Undo on it (campaign plan EQ17), for what
	 * was just done as one step (Delete, Replace with): it undoes that step while it is still the last, and says so
	 * where something was done since
	 *
	 * @beta
	 */
	toast(text: string, options: { tone?: 'default' | 'success' | 'danger'; seconds?: number; undo?: boolean } = {}): void {
		this.say(text)
		const { undo, ...rest } = options
		const after = this.doc.history.position
		const action = undo && this.doc.canUndo ? { label: 'Undo', run: () => this.undoFromToast(after) } : undefined
		this.shell.toast?.(text, action ? { seconds: 8, ...rest, action } : rest)
	}

	/** A toast's Undo: the step it told of undone, while nothing was done or undone since */
	private undoFromToast(after: number): void {
		if (this.doc.history.position !== after) return this.say('Something was done since: undo it from Edit or the History')
		this.undo()
	}

	/** Tells the user something, in the status line */
	say(text: string): void {
		if (text === this.status) return
		if (text) clientLog.info('editor', text)
		this.status = text
		this.changes.mark('status')
	}

	/**
	 * Says why an operation was refused (`EditorResult.why`), in the status line, and gives the result back: how the
	 * editor's own panels, menus and keys call an operation, for the person who asked to read why. Code reads `why`
	 * itself. Nothing is said of one that was done
	 *
	 *     editor.said(editor.setName(target, name))
	 *     const made = editor.said(await editor.groundFromPicture(file))
	 */
	said<T>(result: EditorResult<T>): EditorResult<T> {
		if (!result.ok) this.say(result.why)
		return result
	}

	/** Picks what the scatter brush puts down, with none of its kinds chosen: the game's mix */
	setScatterType(type: string): void {
		this.tool.brush.scatter = type
		this.tool.brush.looks = []
		this.changes.mark('tool')
	}

	/** The kinds of what the scatter brush puts down: the looks of its type, like the kinds of tree */
	get scatterLooks(): string[] {
		// sorted: numbers as names come first in an object, whatever their order
		return Object.keys(this.options.view.units.looks[this.tool.brush.scatter]?.looks ?? {}).sort()
	}

	/** Picks the kinds the scatter brush puts down. None: the game picks from its mix */
	setScatterLooks(looks: string[]): void {
		this.tool.brush.looks = looks
		this.changes.mark('tool')
	}

	/** How much the size of what is scattered varies, 0..1 */
	setScatterVariance(variance: number): void {
		this.tool.brush.variance = variance
		this.changes.mark('tool')
	}

	/**
	 * The game's categories of asset files: those its view declares (`GameView.files.assetCategories`), then those of its
	 * folder's `assets.json`. A folder or a group of `@v12-engine/assets` is a category too, without being declared
	 */
	assetCategories(): AssetCategory[] {
		return mergeCategories(this.view.files?.assetCategories, this.assets.categories)
	}

	/** The category of a file, by its id, as the game says it (see `assetCategoryOf`): nothing for none */
	assetCategoryOf(file: CategorizedFile): string | undefined {
		return assetCategoryOf(file, { categories: this.assetCategories(), categoryOf: this.view.files?.assetCategory })
	}

	/** What a category is called where it is shown: as declared, as its group of `@v12-engine/assets` is, or its id in words */
	assetCategoryName(id: string, groupName?: string): string {
		return categoryName(id, this.assetCategories(), groupName)
	}

	/**
	 * Puts a file into a category (`to`, by id; made, called `name`, when the game has none of it), or out of the one
	 * its folder's `assets.json` listed it in (nothing): written into that `assets.json` through the dev server. Only
	 * while developing, for a game with a folder of its own (`GameView.files.assets`). A category is made empty with no `path`
	 */
	async putInCategory(path: string | undefined, to: string | undefined, name?: string): Promise<void> {
		const folder = this.assets.folder
		if (!folder || !this.project.has())
			throw new Error("Categories are kept in the game's folder (GameView.files.assets), while developing (npm run dev)")
		if (to !== undefined && !CATEGORY_ID.test(to)) throw new Error(`"${to}" cannot be a category: lower case, numbers, - and _`)
		let record = this.assets.manifest.categories
		if (path) record = withFileIn(record, path, to, name)
		else if (to && !record[to]) record = { ...record, [to]: name ? { name } : {} }
		const { manifest } = await this.project.saveAssetCategories(folder, record)
		this.assets.setManifest(manifest)
		this.changes.mark('assets')
	}

	/**
	 * What a model of the game's folder or the shared one is made of, read from its file: its nodes and their parts,
	 * vertices and triangles, materials, textures, skeleton, clips and what it costs (`modelAnatomy`). A character whose
	 * clips are its rig's, in files beside it (`file.clipsIn`), has those clips first, as it plays them
	 *
	 * @beta
	 */
	async modelAnatomy(src: string): Promise<ModelAnatomy> {
		const anatomy = modelAnatomy(await this.modelBytes(src))
		if (!anatomy.file.clipsIn?.length) return anatomy
		const folder = src.slice(0, src.lastIndexOf('/') + 1)
		const rigs = await Promise.all(
			anatomy.file.clipsIn
				.map(async (file) => modelAnatomy(await this.modelBytes(`${folder}${file}`)).animations)
				.map((clips) => clips.catch(() => []))
		)
		const animations = [...rigs.flat(), ...anatomy.animations]
		return { ...anatomy, animations, totals: { ...anatomy.totals, animations: animations.length } }
	}

	// ---- frame

	/**
	 * A frame: the picked tool's, then what is drawn
	 *
	 * @internal
	 */
	frame(): void {
		this.frameWanted = false
		if (this.sizeChanged && this.sizeFollow.settled(this.canvas.clientWidth, this.canvas.clientHeight, performance.now())) {
			this.sizeChanged = false
			this.resize()
		}
		const dt = Math.min(this.engine.getDeltaTime() / 1000, MAX_FRAME_TIME)
		// the editor's own work, apart from the renderer's drawing, which measures itself (around it, in `draw`)
		this.perf.client.fetchNewFrame()
		this.perf.client.beginMonitoring()
		// the phases of this frame, each timed while the Metrics panel looks (`perf.phases`)
		const times = this.perf.phases
		times.frame()
		let t = times.stamp()
		const { pointer } = this.input
		const ground = pointer ? this.picking.groundAt(pointer.x, pointer.y) : null
		// what the tool does while the button is held, and what it shows
		const changing = this.active.frame?.(ground, dt) ?? undefined
		if (changing) {
			this.mapFiles.changed()
			this.idle.wake()
		}
		t = times.lap('tool', t)
		// what the panels do each frame, those that show (`panel.frame`), and the hooks of no panel's (`onFrame`)
		this.panelScene.tick(dt)
		this.outlineHovered(pointer)
		this.outlineSelection()
		this.drawing.refresh(changing)
		t = times.lap('panels', t)
		const { focus, distance, yaw, pitch } = this.camera
		const was = `${focus.x}|${focus.z}|${distance}|${yaw}|${pitch}`
		this.camera.update(dt)
		// the camera gliding, or turned by keys: not left alone
		if (`${focus.x}|${focus.z}|${this.camera.distance}|${this.camera.yaw}|${this.camera.pitch}` !== was) this.idle.wake()
		t = times.lap('camera', t)
		this.drawing.draw(dt)
		// a debug view goes on looking: what is picked moves, the fog eases
		if (this.drawing.debugView.shown) this.idle.wake()
		t = times.stamp()
		// the panels' looks at the scene, drawn with it, read back onto their canvases
		this.viewports.tick()
		t = times.lap('viewports', t)
		// a panel asking for a click shows it, over the tool's
		const cursor = this.camera.dragging
			? 'pan'
			: (this.pickRequests.active?.cursor ?? (this.pickRequests.active && !this.pickRequests.active.grab ? 'target' : this.active.cursor))
		// written when it changes only: a write is a change of the page's, even of the same value
		if (this.canvas.dataset.cursor !== cursor) this.canvas.dataset.cursor = cursor
		this.perf.client.endMonitoring()
		this.idle.check()
	}

	/**
	 * Asks for a frame to be drawn, for what a panel changed in the scene to be seen. The editor draws every frame
	 * while it is shown, so there is nothing to ask for today: here for a page that draws it on demand, where what a
	 * panel changes between frames would otherwise wait for the next hand on the view. Nothing while a game is played
	 * over the editor, which draws in its place
	 */
	redraw(): void {
		this.frameWanted = true
		this.idle.wake()
	}
	/** Whether a frame was asked for (`redraw`) since the last was drawn */
	frameWanted = false

	/** How the line around what the pointer is over in the scene looks (`EditorPrefs.hoverOutline` turns it off) */
	hoverLook: HoverLook = { color: [1, 0.82, 0.35], width: 2 }
	/** How the line around the objects selected looks (`EditorPrefs.selectionOutline` turns it off): the theme's blue, thin */
	selectLook: OutlineLook = { color: [0.45, 0.75, 1], width: 1.5 }
	/** The outlines of the objects selected, by their ids (`outlineSelection`) */
	private readonly selectionOutlines = new Map<number, { remove(): void; set(look: OutlineLook): void }>()

	/** A line around each object selected in the scene, as `selectLook` says, and none around what no longer is */
	private outlineSelection(): void {
		const { kit } = this.drawing.renderer
		const wanted = this.prefs.selectionOutline ? this.selection.ids('objects') : undefined
		for (const [id, handle] of this.selectionOutlines) {
			if (wanted?.has(id) && this.drawing.state.get(id)) continue
			handle.remove()
			this.selectionOutlines.delete(id)
		}
		if (!wanted) return
		for (const id of wanted)
			if (!this.selectionOutlines.has(id) && this.drawing.state.get(id)) this.selectionOutlines.set(id, kit.outline(id, this.selectLook))
	}
	/** Where the pointer was when what it is over was last asked: asked again only once it moves */
	private hoverAt = ''

	/** Draws the line around the object the pointer is over, as `hoverLook` says; none while a button is held */
	private outlineHovered(pointer: { x: number; y: number } | null | undefined): void {
		const at = pointer && this.prefs.hoverOutline && !this.camera.dragging ? `${pointer.x},${pointer.y}` : ''
		if (at === this.hoverAt) return
		this.hoverAt = at
		const picked = at && pointer ? this.screen.pickAt(pointer.x, pointer.y) : null
		const id = idIn(picked || undefined, 'objects')
		this.drawing.renderer.kit.hover(id, id === undefined ? undefined : this.hoverLook)
	}

	/**
	 * The menu of a right click: opened at `screen` (the page's pixels), about what is at `view` (the view's pixels).
	 * What is there is selected first (alone, unless it already was), then the menu has what can be done with what is
	 * selected, or on the ground there (`ground`); and the lines games and code add
	 */
	contextMenu(screen: { x: number; y: number }, view: { x: number; y: number }, ground: Vec2 | null): void {
		const picked = this.screen.pickAt(view.x, view.y)
		if (picked) {
			if (!this.selection.has(picked)) this.selection.replace({ [kindOf(picked)]: [idOf(picked)] })
		}
		// the editor's own lines and a game's, by the kind of what was clicked (`contextMenus`)
		const items = this.contextMenus.itemsFor({ target: picked, kind: kindOfTarget(picked), ground })
		if (items.length) this.shell.openMenu(screen, items)
	}

	/** The editor's own lines of the right-click menu, by kind, as a game's are added (`contextMenus`) */
	private ownMenus(): void {
		// each line is an action of the editor's, with the key it is on now
		const line = (id: string, label: string, more: Partial<EditorMenuItem> = {}): EditorMenuItem => ({
			label,
			key: this.keys.key(id) || undefined,
			run: () => void this.keys.press(id),
			...more
		})
		const things = ['object', 'camp', 'region', 'point', 'path', 'doodad', 'light', 'effect', ...this.kinds.list().map((kind) => kind.id)]
		const menus = this.contextMenus
		// what anything selected can have done to it
		menus.for(things, () => [
			line('frame', 'Look at it'),
			line('duplicate', 'Duplicate'),
			line('copy', 'Copy'),
			line('cut', 'Cut'),
			line('delete', 'Delete', { danger: true })
		])
		// what is placed: kept where it is, out of sight, alone in view, together, on the ground, turned
		menus.for(['object', 'doodad'], () => [
			line('hide-selection', 'Hide'),
			line('lock-selection', 'Lock'),
			line('isolate', 'Isolate'),
			line('group', 'Group'),
			line('snap-ground', 'Snap to ground'),
			line('face-toward', 'Face toward…'),
			line('mirror-selection', 'Mirror'),
			line('flip-selection', 'Flip in place')
		])
		// an object: the others of its type, where its type is named, what else it could be
		menus.for('object', ({ target }) => {
			const id = idIn(target, 'objects')
			const object = id === undefined ? undefined : this.doc.objects.object(id)
			if (!object) return []
			const name = this.registry.units.has(object.type) ? this.registry.unit(object.type).name : object.type
			return [
				{ label: `Select every ${name}`, run: () => this.selection.selectAllOf(object.type) },
				{ label: `Find where ${name} is named`, run: () => void this.showReferences({ type: object.type }) }
			]
		})
		menus.for('doodad', ({ target }) => {
			const id = idIn(target, 'doodads')
			const doodad = id === undefined ? undefined : this.doc.markers.doodad(id)
			if (!doodad) return []
			return [{ label: 'Find where its model is used', run: () => void this.showReferences({ model: doodad.model }) }]
		})
		// a part of a prefab's instance: the instance's own
		menus.for('*', ({ target }) => {
			const instance = target && this.doc.prefabs.instanceOf(target)
			if (!instance) return []
			const file = this.prefabFiles.get(instance.prefab)
			return [
				{ label: `Select the prefab ${instance.prefab}`, run: () => this.clipboard.selectPrefabInstance(instance.id) },
				{ label: `Select every ${instance.prefab}`, run: () => this.clipboard.selectPrefabInstances(instance.prefab) },
				...(file && prefabBehind(instance, file)
					? [{ label: `Update to version ${file.version}`, run: () => void this.said(this.clipboard.updatePrefabInstance(instance.id)) }]
					: []),
				{ label: 'Unpack the prefab', run: () => void this.said(this.clipboard.unpackPrefabInstance(instance.id)) }
			]
		})
		// the ground: what is copied, all of it, and the view
		menus.for('ground', () => [line('paste', 'Paste here'), line('select-all', 'Select everything')])
		menus.for('ground', () => [
			line('frame', 'Look at all of the map'),
			line('top-view', 'Look straight down'),
			line('slant-view', 'Look at the usual slant'),
			line('reset-view', 'Reset the view')
		])
	}

	/**
	 * Puts something down where it is dropped from a palette, as Unity does: what `tool` puts down (a unit, a doodad,
	 * a prefab) at a point of the page, done the tool's own way (mirrored, snapped, one step to undo); then the tool it
	 * was is back, and what was put down is selected. Whether anything was
	 */
	dropAt(tool: EditorTool, x: number, y: number): boolean {
		const bounds = this.canvas.getBoundingClientRect()
		const at = { x: x - bounds.left, y: y - bounds.top }
		// dropped on the game played here, over the editor: where it fell on the game's ground, put on the map there and
		// so into the game (EQ10)
		const game = this.played && !this.plays.mapShown ? this.played : undefined
		const ground = game ? game.groundAt(at.x, at.y) : this.picking.groundAt(at.x, at.y)
		if (!ground) return false
		const before = { objects: new Set(this.map.objects.map((object) => object.id)), doodads: new Set(this.map.doodads.map((doodad) => doodad.id)) }
		// (a thing of a kind of the game's own is selected by what puts it down: only how many there are is asked)
		const things = () => this.kinds.list().reduce((sum, kind) => sum + this.doc.things.of(kind.id).length, 0)
		const thingsBefore = things()
		// (and a decal, which its tool selects)
		const decalsBefore = this.doc.look.decals.length
		const was = this.tool.picked
		this.setTool(tool)
		const pointer = { ...at, ground, shift: false }
		this.active.pointerDown?.(pointer)
		this.active.pointerUp?.(pointer)
		this.setTool(was)
		const made = {
			objects: this.map.objects.filter((object) => !before.objects.has(object.id)),
			doodads: this.map.doodads.filter((doodad) => !before.doodads.has(doodad.id))
		}
		if (!made.objects.length && !made.doodads.length) return things() > thingsBefore || this.doc.look.decals.length > decalsBefore
		this.selection.replace({ objects: made.objects.map((object) => object.id), doodads: made.doodads.map((doodad) => doodad.id) })
		return true
	}

	// ---- actions, for the keyboard and the panels

	/** Tells the editor the map changed: marks the file unsaved, redraws and pushes the edit to the game played here; `settled` marks a finished step */
	changed(settled = false): void {
		this.mapFiles.changed(settled)
		this.status = ''
		this.drawing.refresh()
		// what was changed of the map, into the game played here (EQ10)
		this.plays.pushEdits()
		// the history has a step more or less, even when the map looks the same
		this.changes.mark('map', 'status')
	}

	/** Picks a tool; cancels what the one before was doing, clears the status and says it on the bus (`tool`) */
	setTool(tool: EditorTool): void {
		this.active.cancel?.()
		this.tool.picked = tool
		this.status = ''
		// a layer of cells shows while its brush is picked, and goes with it
		this.drawing?.layOverlay()
		if (tool.kind !== 'measure') this.tool.measurement = null
		// what the tool picks among the selection (S27): a region, a point or a path selected alone is what its tool starts on
		this.selection.toolPicked(tool)
		this.changes.mark('tool', 'status')
		this.bus.emit('tool', tool)
	}

	/** Takes back the last operations, `steps` of them. What a tool is in the middle of is taken back instead, as one */
	undo(steps = 1): void {
		if (this.active.busy) {
			this.active.cancel?.()
			return
		}
		let undone = false
		for (let i = 0; i < steps; i++) undone = !!this.doc.undo() || undone
		if (undone) this.changed()
	}

	/** Redoes the last undone operations, `steps` of them; does nothing while a tool is busy */
	redo(steps = 1): void {
		if (this.active.busy) return
		let redone = false
		for (let i = 0; i < steps; i++) redone = !!this.doc.redo() || redone
		if (redone) this.changed()
	}

	// ---- many at once

	/**
	 * The game's themes for its editor, in its settings after the editor's own (`EditorOptions.themes`)
	 *
	 * @beta
	 */
	get themes(): readonly EditorThemeDef[] {
		return (this.ownThemes ??= [...(this.options.themes ?? [])])
	}
	private ownThemes?: EditorThemeDef[]

	/**
	 * Adds a theme of the game's, or changes the one of its id: in the settings at once, and on the page if it is the
	 * one the editor is in
	 *
	 * @beta
	 */
	addTheme(theme: EditorThemeDef): void {
		if ((EDITOR_THEMES as readonly string[]).includes(theme.id))
			throw new Error(`"${theme.id}" is one of the editor's own themes: a game's needs an id of its own`)
		this.ownThemes = [...this.themes.filter((other) => other.id !== theme.id), theme]
		this.changes.mark('prefs')
	}

	/**
	 * Takes a theme of the game's away: the editor in it goes back to Dark
	 *
	 * @beta
	 */
	removeTheme(id: string): void {
		this.ownThemes = this.themes.filter((other) => other.id !== id)
		this.changes.mark('prefs')
	}

	/**
	 * The theme the editor is in, as its settings say: one of its own (the stylesheet's variables for it), or a game's (its
	 * values, over the one of the editor's it is made over). Dark for a theme it does not have
	 *
	 * @beta
	 */
	themeLook(): { base: EditorTheme; tokens?: Partial<Tokens> } {
		const id = this.prefs.theme
		if ((EDITOR_THEMES as readonly string[]).includes(id)) return { base: id as EditorTheme }
		const theme = this.themes.find((each) => each.id === id)
		if (!theme) return { base: 'dark' }
		const base = theme.base ?? 'dark'
		const over = themeNamed(base === 'dark' ? 'editor' : `editor-${base}`)
		return { base, tokens: typeof theme.tokens === 'function' ? theme.tokens(over) : theme.tokens }
	}

	/**
	 * The model the Inspector looks into (its Model view): what it is made of, drawn to look at, part by part. Picked in
	 * Content or the Assets panel; gone when something on the map is selected
	 *
	 * @beta
	 */
	inspectedModel?: InspectedModel

	/**
	 * What a panel shows in the Inspector now in the place of the map's selection (`inspect`): gone when something on the
	 * map is selected
	 *
	 * @beta
	 */
	inspected?: Inspected

	/**
	 * Shows a panel's part in the Inspector in the place of the map's selection (the Cinematic panel's keys and clips),
	 * or none (`undefined`); with an id, takes away only that one. Opens the Inspector where `open`
	 *
	 * @beta
	 */
	inspect(part: Inspected | undefined, options: { open?: boolean; id?: string } = {}): void {
		if (!part && options.id !== undefined && this.inspected?.id !== options.id) return
		if (part === this.inspected) return
		this.inspected = part
		if (part) this.inspectedModel = undefined
		if (part && options.open) this.dock?.open('inspector')
		this.changes.mark('inspected')
	}

	/**
	 * Looks into a model in the Inspector, and opens the Inspector for it. Nothing closes the Model view
	 *
	 * @beta
	 */
	inspectModel(inspected: InspectedModel | undefined): void {
		this.inspectedModel = inspected
		if (inspected) this.inspected = undefined
		if (inspected) this.dock?.open('inspector')
		this.changes.mark('inspected')
	}

	/**
	 * Looks into the model a doodad of the map or a unit type is drawn with, in the Inspector: the model, not the one
	 * copy of it. False where there is none (no such doodad, a type with no model). A type drawn in kinds (`looks`):
	 * the kind named, or its first
	 *
	 * @beta
	 */
	inspectModelOf(of: { doodad: number } | { type: string; look?: string }): boolean {
		if ('doodad' in of) {
			const doodad = this.doc.markers.doodad(of.doodad)
			if (!doodad) return false
			const scenery = this.view.ground?.scenery?.[doodad.model]
			const model: ModelDef = { src: doodad.model, scale: 1, lights: scenery?.lights, glow: scenery?.glow, detail: scenery?.detail }
			this.inspectModel({ model, title: doodad.model.slice(doodad.model.lastIndexOf('/') + 1), as: 'scenery' })
			return true
		}
		const model = this.modelOfType(of.type, of.look)
		if (!model) return false
		this.inspectModel({ model, title: this.registry.units.has(of.type) ? this.registry.unit(of.type).name : of.type, as: 'unit', type: of.type })
		return true
	}

	/**
	 * The model a unit type is drawn with (`UnitLook.model`), or the kind it comes in (`looks`: the one named, or the
	 * first of them). Nothing for a type drawn as parts alone
	 *
	 * @beta
	 */
	modelOfType(type: string, look?: string): ModelDef | undefined {
		const visual = this.view.units.looks[type]
		if (!visual) return undefined
		if (visual.model) return visual.model
		const looks = visual.looks ?? {}
		return (look && looks[look]) || Object.values(looks)[0]
	}

	/**
	 * Where a model's file is, by the path a `ModelDef.src` gives it: brought by the map, in the game's folder (its
	 * own), or shared (`@v12-engine/assets`, and the files of other packages), which the editor does not change
	 *
	 * @beta
	 */
	modelFileOf(src: string): 'map' | 'game' | 'shared' {
		if (this.pack[`models/${src}`]) return 'map'
		return this.assets.folder && this.assets.manifest.models.includes(src) ? 'game' : 'shared'
	}

	/**
	 * Takes a model in: a GLB, or a glTF with the files it names (`scene.bin`, its pictures) given with it, made one GLB
	 * (`modelFiles`). Into the game's folder while the project is open (made smaller on the way in, as the Assets panel
	 * does), or into the files the map brings, as `into` says (the game's where it can). Gives back the path a
	 * `ModelDef.src` gives it: the first model's, where several were given
	 *
	 * @beta
	 */
	async importModel(
		file: File | readonly File[],
		into: 'game' | 'map' = this.project.has() && this.assets.folder ? 'game' : 'map'
	): Promise<EditorResult<string>> {
		const files = Array.isArray(file) ? (file as File[]) : [file as File]
		const { models, problems } = await modelFiles(files)
		if (!models.length)
			return refused(problems[0] ?? `${files.map((each) => each.name).join(', ')}: not a model. A model is a GLB, or a glTF with the files it names`)
		const paths: string[] = []
		try {
			for (const model of models) paths.push(await this.takeModel(model, into))
		} catch (error) {
			return refused(whyOf(error))
		}
		// some of what was given was no model: said, the rest taken; and a model stood where a game stands one, said
		const said = [...problems, ...stoodSaid(models)]
		if (said.length) this.say(said.join('. '))
		return done(paths[0])
	}

	/**
	 * Takes a sound, a music track or a video in: an MP3 into `sounds/` or `sounds/music/`, an MP4 or a WebM into
	 * `videos/` (what the game plays, as it is), where `importModel` puts a model (the game's folder while the project is
	 * open, else the files the map brings). Gives back the name a field gives it (`assetFieldValue`): a sound by its name
	 * (`hit` of `sounds/hit_2.mp3`, one more take of it where the game has a `hit`), a track by its name in
	 * `sounds/music/`, a video by its path in `videos/`
	 *
	 * @beta
	 */
	async importMedia(
		file: File,
		as: 'sound' | 'music' | 'video',
		into: 'game' | 'map' = this.project.has() && this.assets.folder ? 'game' : 'map'
	): Promise<EditorResult<string>> {
		const path = assetPathFor(file.name, as === 'music' ? 'music' : undefined)
		if (!path || kindOfPath(path) !== as)
			return refused(`${file.name}: not a kind the game reads. ${as === 'video' ? 'A video is an MP4 or a WebM' : 'A sound or a track is an MP3'}`)
		try {
			if (into === 'map' || !this.project.has() || !this.assets.folder) {
				this.mapFiles.addToPack(path, new Uint8Array(await file.arrayBuffer()))
				this.changes.mark('assets')
				return done(assetFieldValue(path))
			}
			const taken = await this.project.importAsset(this.assets.folder, path, file)
			this.assets.setManifest(taken.manifest)
			this.changes.mark('assets')
			// the Assets panel's list, and the fields that list the files from it, with it
			void this.assetIndex.refresh().catch(() => undefined)
			return done(assetFieldValue(taken.path))
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/** Writes a model's bytes where models go, as `importModel` says: the path a `ModelDef.src` gives it */
	private async takeModel(model: ModelFileData, into: 'game' | 'map'): Promise<string> {
		const path = assetPathFor(model.name)
		if (!path?.startsWith('models/')) throw new Error(`${model.name} is not a model: a model is a GLB or a glTF file`)
		if (into === 'map' || !this.project.has() || !this.assets.folder) {
			this.mapFiles.addToPack(path, model.data)
			this.changes.mark('assets')
			return path.slice('models/'.length)
		}
		const done = await this.project.importAsset(this.assets.folder, path, new Blob([model.data as BlobPart]))
		this.assets.setManifest(done.manifest)
		this.changes.mark('assets')
		return done.path.slice('models/'.length)
	}

	/**
	 * Writes models cut out of one (the Split dialog: `cutOut`), each by its file name (`tree.glb`, `rock.gltf`), where
	 * `importModel` puts them: the paths a `ModelDef.src` gives them
	 *
	 * @beta
	 */
	async writeModels(
		models: readonly ModelFileData[],
		into: 'game' | 'map' = this.project.has() && this.assets.folder ? 'game' : 'map'
	): Promise<string[]> {
		const paths: string[] = []
		for (const model of models) paths.push(await this.takeModel(model, into))
		return paths
	}

	/**
	 * Writes a model's file of clips beside it (`clipsFilePath`: `<model>.clips.glb`), where `importModel` puts a model: the
	 * path a `ModelDef.clipsFile` gives it. What draws the model now has its clips again
	 *
	 * @beta
	 */
	async writeClips(src: string, data: Uint8Array, into: 'game' | 'map' = this.project.has() && this.assets.folder ? 'game' : 'map'): Promise<string> {
		const path = `models/${clipsFilePath(src)}`
		if (into === 'map' || !this.project.has() || !this.assets.folder) this.mapFiles.addToPack(path, data)
		else this.assets.setManifest((await this.project.importAsset(this.assets.folder, path, new Blob([data as BlobPart]))).manifest)
		this.changes.mark('assets')
		const file = path.slice('models/'.length)
		await (this.detail.models as { clipsChanged?(src: string, file: unknown): Promise<void> } | undefined)?.clipsChanged?.(src, file)
		this.drawing.invalidate('things')
		this.drawing.refresh()
		return file
	}

	/**
	 * Clips of another model's file put on a model and written beside it, in code what Model Setup's Import clips does: a
	 * GLB (or a glTF with what it names, an FBX where the dev server has `fbx2gltf`), its bones matched to the model's by
	 * name and by `table` (`RETARGET_PRESETS`; `bones` says which outright), its clips retargeted (`makeClipsFile`). Gives
	 * back the path to put in the model's `ModelDef.clipsFile`, and what came out; a look that names it is the caller's
	 * to write (`saveLook`)
	 *
	 * @beta
	 */
	async importClips(
		src: string,
		files: File | readonly File[],
		options: { bones?: BoneMap; table?: Readonly<BoneMap>; clips?: readonly { from: string; name: string }[]; existing?: string } = {}
	): Promise<EditorResult<{ clipsFile: string; clips: RetargetedClip[]; kept: string[] }>> {
		try {
			const { document, name } = await readClipSource(Array.isArray(files) ? (files as File[]) : [files as File], this.project)
			const model = await readModel(new Uint8Array(await this.modelBytes(src)))
			const bones =
				options.bones ??
				guessBones(
					clipBones(document).map((bone) => bone.name),
					modelBones(model).map((bone) => bone.name),
					options.table ?? MIXAMO_TO_KAYKIT
				)
			if (!Object.keys(bones).length) return refused(`No bone of ${name} goes by the name of a bone of ${src}: say which is which (bones)`)
			const existing = options.existing ? new Uint8Array(await this.modelBytes(options.existing)) : undefined
			const made = await makeClipsFile(document, model, { bones, clips: options.clips, fileName: name, existing })
			return done({ clipsFile: await this.writeClips(src, made.data), clips: made.clips, kept: made.kept })
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/**
	 * Saves a clip as it is as an animation file (`animations/<name>.anim.glb`, E2E plan AN5): a thing of its own in the
	 * game's folder (the map's without one), with the bones and rest of the model it is on, its marks and loop (`def`),
	 * owned by no model. `clip` is a clip of the model's own file, of its file of clips (`clipsFile`), by its name, or as
	 * its keys (`KeyedClip`: the Animation panel's, with what was edited). Gives back its path. The same name writes it again
	 *
	 * @beta
	 */
	async saveAnimation(
		src: string,
		clip: string | KeyedClip,
		options: { name?: string; def?: ClipDef; clipsFile?: string; into?: 'game' | 'map' } = {}
	): Promise<EditorResult<{ file: string }>> {
		try {
			const model = await readModel(new Uint8Array(await this.modelBytes(src)))
			let keyed = typeof clip === 'string' ? readClip(model, clip) : clip
			if (!keyed && options.clipsFile) keyed = readClip(await readModel(new Uint8Array(await this.modelBytes(options.clipsFile))), clip as string)
			if (!keyed) return refused(`${src} has no clip ${String(clip)}`)
			const file = animationFilePath(options.name ?? keyed.name)
			const data = await makeAnimationFile(model, keyed, { from: src, def: options.def })
			const path = `models/${file}`
			const into = options.into ?? (this.project.has() && this.assets.folder ? 'game' : 'map')
			if (into === 'map' || !this.project.has() || !this.assets.folder) this.mapFiles.addToPack(path, data)
			else this.assets.setManifest((await this.project.importAsset(this.assets.folder, path, new Blob([data as BlobPart]))).manifest)
			this.changes.mark('assets')
			return done({ file })
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/**
	 * The animation files of the game and the map (`animations/<name>.anim.glb`), by the paths a `ModelDef.animationFiles`
	 * gives them
	 *
	 * @beta
	 */
	async animationFiles(): Promise<string[]> {
		const files = new Set(
			Object.keys(this.pack)
				.filter((path) => kindOfPath(path) === 'animation')
				.map((path) => path.slice('models/'.length))
		)
		if (this.project.has()) {
			const { own, shared } = await this.project.listAssets(this.assets.folder)
			for (const asset of [...own, ...shared]) if (asset.kind === 'animation') files.add(asset.path.slice('models/'.length))
		}
		return [...files].sort()
	}

	/**
	 * Applies an animation file to a unit type's look, in code what the Animation panel's Apply does: written to its
	 * `looks.json` as `ModelDef.animationFiles` with the table of bones (`bones`; else as `guessBones` tells, by name and by
	 * `table`), and as what the type plays for `as` (`walk`, `attack`...), with the file's marks and loop. Gives back the table
	 *
	 * @beta
	 */
	async applyAnimation(
		type: string,
		file: string,
		options: { as?: AnimationKind; bones?: BoneMap; table?: Readonly<BoneMap> } = {}
	): Promise<EditorResult<{ bones: BoneMap }>> {
		try {
			const look = this.view.units.looks[type]?.model
			if (!look) return refused(`${type} has no model to apply an animation to`)
			const clips = await readModel(new Uint8Array(await this.modelBytes(file)))
			const model = await readModel(new Uint8Array(await this.modelBytes(look.src)))
			const bones =
				options.bones ??
				guessBones(
					clipBones(clips).map((bone) => bone.name),
					modelBones(model).map((bone) => bone.name),
					options.table ?? MIXAMO_TO_KAYKIT
				)
			if (!Object.keys(bones).length) return refused(`No bone of ${file} goes by the name of a bone of ${look.src}: say which is which (bones)`)
			await this.saveLook(type, { model: appliedLook(look, file, bones, animationFileFacts(clips).def, options.as) })
			await (this.detail.models as { animationChanged?(src: string, file: unknown, options: { bones: unknown }): Promise<void> } | undefined)?.animationChanged?.(look.src, file, { bones })
			return done({ bones })
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/**
	 * A model's file as its bytes, by the path a `ModelDef.src` gives it: from what the map brings, the game's folder or
	 * the shared files
	 *
	 * @beta
	 */
	async modelBytes(src: string): Promise<ArrayBuffer> {
		const file = await this.assets.fileAt(this.assets.modelUrl(src))
		try {
			const response = await fetch(file.url)
			if (!response.ok) throw new Error(`${src}: ${response.status}`)
			return await response.arrayBuffer()
		} finally {
			file.done()
		}
	}

	/**
	 * Takes a model's file away, with its levels (`<model>.lod1.glb`...) and its file of clips: out of the files the map brings, or deleted
	 * from the game's folder (through the dev server). A shared one is not: refused. What still names it (a unit's
	 * look, a doodad of a map) draws a box instead; `assetUses` says what does, before
	 *
	 * @beta
	 */
	async deleteModel(src: string): Promise<EditorResult> {
		const where = this.modelFileOf(src)
		if (where === 'shared') return refused(`${src} is one of the shared models: it is not this game's to delete`)
		if (this.inspectedModel?.model.src === src) this.inspectModel(undefined)
		if (where === 'map') {
			this.mapFiles.removeFromPack(`models/${src}`)
			for (const path of Object.keys(this.pack)) if (path.startsWith(`models/${src.replace(/\.glb$/i, '')}.lod`)) this.mapFiles.removeFromPack(path)
			this.mapFiles.removeFromPack(`models/${clipsFilePath(src)}`)
			this.changes.mark('assets')
			return done()
		}
		const folder = this.assets.folder!
		try {
			if (this.assets.levelsOf(src)?.length) this.assets.setManifest((await this.project.removeLevels(folder, `models/${src}`)).manifest!)
			this.assets.setManifest((await this.project.deleteAsset(folder, `models/${src}`)).manifest)
			// its clips go with it
			if (this.assets.manifest.models.includes(clipsFilePath(src)))
				this.assets.setManifest((await this.project.deleteAsset(folder, `models/${clipsFilePath(src)}`)).manifest)
		} catch (error) {
			return refused(whyOf(error))
		}
		this.changes.mark('assets')
		return done()
	}

	/**
	 * Makes a model's lighter levels (`npm run lod`, through the dev server), each a part of its triangles (`ratios`,
	 * 40% and 15% when left out); drawn with them from far at once. A model of the game's folder has them beside it; a
	 * shared one (the project's own under `public`, or `@v12-engine/assets`'s) has them made into the project's own
	 * `public/models`, beside where it is served. Not for a model the map brings (`modelFileOf`): import it first
	 *
	 * @beta
	 */
	async makeModelLevels(src: string, ratios?: number[]): Promise<{ full: number; levels: { path: string; triangles: number }[] }> {
		const where = this.modelFileOf(src)
		if (where === 'map') throw new Error(`${src} is brought by the map: its levels are made once it is imported into the game's folder`)
		if (!this.project.has()) throw new Error(`${src}: its levels are made through the dev server, or with npm run lod`)
		const answer = await this.project.makeLevels(where === 'game' ? this.assets.folder! : '', `models/${src}`, ratios)
		await this.leveled(src, answer.manifest)
		return { full: answer.full, levels: answer.levels }
	}

	/**
	 * Takes away the lighter levels made of a model: from beside it in the game's folder, or the ones of a shared model
	 * made into the project's own `public/models`
	 *
	 * @beta
	 */
	async removeModelLevels(src: string): Promise<void> {
		const where = this.modelFileOf(src)
		if (where === 'map') throw new Error(`${src} is brought by the map: it has no levels made`)
		if (!this.project.has()) throw new Error(`${src}: its levels are taken away through the dev server`)
		await this.leveled(src, (await this.project.removeLevels(where === 'game' ? this.assets.folder! : '', `models/${src}`)).manifest)
	}

	/** A model's levels made or taken away: the client knows (the game's manifest, or the shared list), and draws by them */
	private async leveled(_src: string, manifest: Record<string, unknown> | undefined): Promise<void> {
		if (manifest) this.assets.setManifest(manifest)
		else await this.assets.reloadSharedLevels()
		this.detail.models?.forget()
		this.detail.relevel()
		this.changes.mark('assets')
	}

	/**
	 * Opens the Assets panel: at a file, picked and in view, when one is said (its path: `sounds/hit.mp3`, the map's
	 * own first, then the game's, the shared ones)
	 */
	openAssets(file?: string): void {
		this.shellState.assetsFocus = file
		if (file) void this.panels.reveal('assets', file)
		else this.panels.open('assets')
		this.changes.mark('assets')
	}
	/**
	 * Takes files in (models, pictures, sounds) as the Assets panel does when they are dropped on it: the panel opened
	 * and brought to the front, so what was taken in is seen there, one file alone picked. Where they go is the panel's
	 * to say (the map, or the game's folder while developing). What the search's Import files and a drop on the page do
	 */
	importFiles(files: FileList | readonly File[]): void {
		if (!files.length) return
		void this.panels
			.when('assets', { open: true })
			.then((panel) => {
				panel.focus()
				return panel.api?.take(files)
			})
			.catch((error: Error) => this.say(error.message))
	}
	/**
	 * The prefab open on a stage of its own (`editPrefab`), while one is: its name, the prefab's ids of its parts to the
	 * stage's, the map that was open (back with `leavePrefab`), and where the prefab's middle is on the stage
	 *
	 * @beta
	 */
	prefabEditing?: {
		name: string
		parts: PrefabParts
		kept: { map: GameMap; id: string | undefined; file: string | undefined; pack: MapPack; history: MapHistory; files: FilesMark }
		at: Vec2
		/** Each part's chance to be placed (0..1), by kind and the stage's id of it; 1 where not said */
		chance: Record<string, Record<number, number>>
		/** How placements turn, as the file says */
		turn?: 'random' | 'quarters'
		/** The prefabs inside it, as instances on the stage: the stage's id of each instance to the prefab's id of it */
		nested?: Record<number, number>
	}
	/**
	 * Picks a tool of the strip by its id there (`point`, `family.height`): a family's picks the one of it used last, and
	 * its next one when it is the one picked, as the tools' keys do. False for no tool of it, and where there is no strip
	 */
	pickStripTool(id: string): boolean {
		return this.shellState.strip?.(id) ?? false
	}
	/**
	 * The game played here, once it is on (S30): what the bar's pause, step and stop speak to, and what the Hierarchy
	 * and the Inspector look at while it runs. Set by the editor's interface; the bus says `play.started` and
	 * `play.stopped` as it is
	 */
	get played(): GameClient | undefined {
		return this.playedGame
	}
	set played(game: GameClient | undefined) {
		if (game === this.playedGame) return
		const was = this.playedGame
		this.playedGame = game
		this.setPlaying(!!game)
		// the layers' looks, the HUD over units, the floating words, the pings and the sounds as their panels have them now, before
		// they are saved: the game was made of the files as they were
		if (game) for (const def of TAKEN_AT_PLAY) if (laidFile(this.options.view, def)) told(game).takeFile(def, this.options.view)
		// what is changed of the map from here on goes into it (EQ10); stopped, the map is the editor's alone again
		if (!game) this.plays.mapShown = false
		this.plays.followEdits()
		this.playedFoliage.update()
		// a brush of the game that was, let go
		if (!game || was) this.grassBrush.arm(undefined)
		this.watchTicks()
		if (was) this.bus.emit('play.stopped', was)
		// (one that cannot be shown there, played on a server, is left out)
		const shown = this.drawing.debugView.shown
		if (game && shown && game.debugTools.view.can(shown)) void told(game).debugView(shown)
		if (game) this.bus.emit('play.started', game)
	}
	private playedGame?: GameClient
	private readonly playingSignal = createSignal(false)
	private get setPlaying() {
		return this.playingSignal[1]
	}
	/**
	 * Whether the map is played here now (Play here), as a signal: read in Solid, it follows as the game starts and
	 * stops. The bus says `play.started` and `play.stopped` too
	 */
	playing(): boolean {
		return this.playingSignal[0]()
	}
	/**
	 * The world of the game played here (`played`, its `GameClient`), while it is played in this page (a
	 * `LocalSession`): the simulation itself, to read (`world.entities`, `world.tick`), as the Hierarchy and the
	 * Inspector do. None while nothing is played, or while the game runs elsewhere (a worker, a server): then
	 * `played.session` is all there is, as for a player. To change the game, send commands through `played.session`,
	 * so that what a panel does in Play here is what a player could do
	 */
	get world(): World | undefined {
		const session = this.playedGame?.session
		return session instanceof LocalSession ? session.world : undefined
	}
	/** Stops following the ticks of the game played here */
	private tickWatch?: () => void

	/**
	 * The ticks of the game played here, said on the bus (`play.tick`) a few times a second at most, and only while
	 * something listens: followed after each frame it draws
	 */
	private watchTicks(): void {
		this.tickWatch?.()
		this.tickWatch = undefined
		const game = this.playedGame
		if (!game || !this.bus.listens('play.tick')) return
		let last = -1
		let at = -Infinity
		// after each frame the game's renderer draws
		this.tickWatch = game.lite.onFrame(() => {
			const tick = game.state.tick
			const now = performance.now()
			if (tick === last || now - at < TICK_EVERY) return
			last = tick
			at = now
			this.bus.emit('play.tick', { tick, game })
		})
	}

	/** What the map's editor does to the map, of every map opened, is said on the bus (`map.changed`, `undo`, `redo`) */
	private watchEditor(): void {
		this.doc.onOperation((operation, how) => {
			if (this.bus.listens('map.changed')) this.bus.emit('map.changed', mapChangeOf(operation, how))
			if (how === 'undone') this.bus.emit('undo', operation)
			else if (how === 'redone') this.bus.emit('redo', operation)
		})
	}
	/** What the Inspector shows of the game played here, in the place of what is selected in it: opened from the Hierarchy */
	inspecting?: InspectTarget | null

	/** Where Play here is: no game, one being made, one running, one paused */
	get playState(): 'stopped' | 'starting' | 'running' | 'paused' {
		return this.plays.playState
	}

	/** Who plays a game played here (as the game says, without), and whether all of the map is seen */
	get playAs(): PlayerId | undefined {
		return this.playAsShared() as PlayerId | undefined
	}
	set playAs(player: PlayerId | undefined) {
		this.playAsShared.set(player)
	}
	/** Whether the whole map is seen in a game played here, fog and shroud included */
	get playRevealed(): boolean {
		return this.playRevealedShared()
	}
	set playRevealed(revealed: boolean) {
		this.playRevealedShared.set(revealed)
	}
	// (asked for as they are first read: the shared values come after these in the class, and the kept one needs the game's name)
	private get playAsShared(): EditorShared<PlayerId | undefined> {
		return (this.playAsValue ??= this.shared('play.as', undefined))
	}
	private playAsValue?: EditorShared<PlayerId | undefined>
	private get playRevealedShared(): EditorShared<boolean> {
		return (this.playRevealedValue ??= this.shared('play.revealed', false, { keep: true }))
	}
	private playRevealedValue?: EditorShared<boolean>

	/**
	 * Whether the map can be left for another: nothing is unsaved (the map, or a game file a panel wrote), or the person
	 * said so when asked (the kit's question, which holds nothing of the page while it waits, RV65)
	 */
	async mayDiscard(): Promise<boolean> {
		// a map pinned as a tab loses nothing: it is kept, changes and all
		return !this.unsaved || this.tabs.keepsOpen || (await this.shell.confirmDiscard())
	}

	/**
	 * The last 1000 things said while the editor is open, for its Console: the editor's own lines (`say`), the
	 * client's, a game's played here, errors nobody caught. Everything under `rootLogger`, from `info` up
	 */
	readonly logs: LogRing = createLogRing(1000)

	private picturesMade?: ModelPictures
	/** Pictures of models, for the Content drawer: made one at a time as they are asked for, and kept in the browser (S29) */
	get pictures(): ModelPictures {
		return (this.picturesMade ??= new ModelPictures(this.assets, { draw: this.stage.pictures(this) }))
	}

	/**
	 * Its bus: events with data, by name, between the panels and from the editor (`EditorEvents`: `selection`,
	 * `map.changed` with which parts, `tool`, `file.opened`, `file.saved`, `undo`, `redo`, `play.started`,
	 * `play.stopped`, `play.tick`, `panel.opened`, `panel.closed`). `on(name, listener)`, `once`, `emit(name, data)`
	 *
	 * @beta
	 */
	readonly bus: EditorBus = new EditorBus()

	/** The menus of the bar: the editor's own, and what the game or code adds (`menus.add`, `menus.addMenu`) */
	// (a game's menus are declared as the editor is made, before there is anything to tell)
	/**
	 * Its panels, there as long as the editor is (with its dock or not): `add`, `remove`, `get`, `list`, `open`,
	 * `close`, `handle(id)` for one open. The editor's own, then the game's (`EditorOptions.panels`)
	 *
	 * @beta
	 */
	readonly panels: EditorPanels = new EditorPanels(
		// (the Map settings' and Look's folds are their content for the search)
		EDITOR_PANELS.map((panel) => (panel.id === 'map' || panel.id === 'look' ? { ...panel, search: settingEntriesOf(panel.id) } : panel)),
		() => this.changes.mark('registries'),
		this.bus
	)

	/** The values the panels share (`shared`); the game's name is read as one is kept, once the editor has it */
	private readonly sharedValues: SharedValues = new SharedValues(
		() => this.game,
		() => this.runtime.storage
	)

	/**
	 * A value two panels both follow (`EditorShared`): the picked wave, a filter by player. One of each key, made the
	 * first time it is asked for as `initial`; read as a function (it follows in Solid) or `get()`, changed with
	 * `set`, followed with `subscribe`. Kept in this browser per game with `{ keep: true }`, as a panel's state is.
	 * Typed by `EditorSharedValues`, which a game adds to
	 *
	 * @beta
	 */
	shared<K extends keyof EditorSharedValues>(key: K, initial: EditorSharedValues[K], options?: SharedOptions): EditorShared<EditorSharedValues[K]>
	/** A value shared between the editor's parts and the person's panels, by key, with its initial value; keyed values of `EditorSharedValues` are typed */
	shared<T>(key: string, initial: T, options?: SharedOptions): EditorShared<T>
	shared<T>(key: string, initial: T, options?: SharedOptions): EditorShared<T> {
		return this.sharedValues.shared(key, initial, options)
	}
	/** The menus of the editor, by id, with the game's and extensions' lines */
	readonly menus: EditorMenus = new EditorMenus(defaultMenus(), () => this.changes.mark('registries'))

	/**
	 * Search everything (Ctrl+K, the field in the bar): where it looks, the editor's own places and a game's
	 * (`EditorOptions.search`, `search.add`), and what was used last
	 */
	readonly search: EditorSearch = new EditorSearch(
		editorSearchSources(),
		() => this.changes.mark('registries'),
		() => this.runtime.storage
	)

	/**
	 * The kinds of thing of the game's own (S33): from `EditorOptions.kinds`, and in code (`kinds.add(kind)`, `remove`).
	 * Each has a tool on the strip (the action `tool.thing.<id>` picks it), a group of the Hierarchy, the Inspector, and
	 * a place in the selection, the clipboard and the history, as the editor's own kinds have
	 *
	 * @beta
	 */
	readonly kinds: EditorKinds = new EditorKinds((kind, there) => {
		// the map's own editor names and counts its things, and the key that picks its tool is an action as the rest are
		if (this.doc) this.doc.kinds = this.kinds.list()
		if (this.keys) {
			if (there) this.keys.define(kindAction(kind), { before: 'put.turn-left' })
			else this.keys.forget(kindAction(kind).id)
		}
		if (!there) (this.selection as EditorSelection | undefined)?.dropKind(kindCollection(kind.id))
		this.changes.mark('registries')
	})

	/** The map editor's areas of the game's own, by id (`MapAreaDef`) */
	private readonly mapAreaDefs = new Map<string, MapAreaDef>()

	/** The map editor's areas of the game's own (`MapAreaDef`): made with the map editor of every map opened */
	get mapAreas(): readonly MapAreaDef[] {
		return [...this.mapAreaDefs.values()]
	}

	/**
	 * Adds an area of the game's own to the map editor (`MapAreaDef`): made now with the map's editor, and with the
	 * editor of every map opened after. One of the same id is in the place of the one before. Gives back what takes it away
	 *
	 * @beta
	 */
	addMapArea(def: MapAreaDef): () => void {
		// (none yet while the editor is being made: the map's editor is made with it then)
		const editor = this.doc as MapEditor | undefined
		editor?.removeArea(def.id)
		this.mapAreaDefs.set(def.id, def)
		editor?.addArea(def)
		return () => {
			if (this.mapAreaDefs.get(def.id) !== def) return
			this.mapAreaDefs.delete(def.id)
			this.doc.removeArea(def.id)
		}
	}

	/**
	 * The Inspector's sections of the game's own, and the editor's own it leaves out (S33): from `EditorOptions.inspector`,
	 * and in code (`inspector.add(section, { before })`, `remove`, `restore`)
	 */
	readonly inspector: EditorInspector = new EditorInspector(() => this.changes.mark('registries'))

	/**
	 * The game's data (S61): the fields of its definitions it lets be changed (`Rules.editable`), changed here and
	 * in a game played here at once, and kept in its `data.json` (`data.keep()`). What the Data panel draws
	 */
	readonly data: EditorData = new EditorData(this, () => this.changes.mark('data'))

	/**
	 * The styles of the game's layers of grass and bushes on this map (the Terrain panel's Patch tool and Styles): the
	 * cells picked with the Patch tool (`styles.selection`, never saved), the layer's styles (the game's values with the
	 * map's own), and every change to them as a step of the map's history. A style's name, colour and rules go to the
	 * map's definitions or the game's `data.json`; its look to the map's `environment.bushes` or the game's
	 * `cellLayers.json`
	 */
	readonly styles: EditorFoliageStyles = this.makeStyles()

	/** The styles, made with what they reach of the editor, read as they are asked for */
	private makeStyles(): EditorFoliageStyles {
		const client = this
		return new EditorFoliageStyles({
			get doc() {
				return client.doc
			},
			get cellLayers() {
				return client.cellLayers
			},
			get gameFiles() {
				return client.gameStyleFiles()
			},
			get packs() {
				return client.options.rules.packs
			},
			codeLook: (layer) => client.codeLookOf(layer),
			changed: () => client.changed(),
			selected: () => {
				client.drawing?.layOverlay()
				client.changes.mark('tool')
			}
		})
	}

	/** The look the game's code gives a layer of cells, under its `cellLayers.json`: its foliage part */
	private codeLookOf(layer: string): FoliageLook | undefined {
		const view = this.options.view
		const looks = laidFile(view, CELL_LAYERS_FILE)?.code.ground?.cellLayers ?? view.ground?.cellLayers
		const look = looks?.[layer]
		for (const part of !look ? [] : typeof look === 'function' ? [look] : look) {
			const found = foliageLookOf(part)
			if (found) return found
		}
		return undefined
	}

	/** What the game's data file says of its layers of cells (`GameData.cellLayers`): read once, as written here since */
	private styleData: Record<string, DataCellLayer> | undefined
	private readingStyleData = false

	/**
	 * The game's files a style is kept in for every map (`GameStyleFiles`): its `data.json` (through the project,
	 * `saveSection`) and its `cellLayers.json`. None until the data file was read, nor without a project
	 */
	private gameStyleFiles(): GameStyleFiles | undefined {
		if (!this.project.has()) return undefined
		if (!this.styleData) {
			if (!this.readingStyleData) {
				this.readingStyleData = true
				// (asked of the project, which says `{}` for a game with no data.json: a read of the file would be a 404)
				void this.project
					.loadData(this.game)
					.catch(() => undefined)
					.then((data) => {
						this.styleData = { ...data?.cellLayers }
						this.changes.mark('map')
					})
			}
			return undefined
		}
		const data = this.styleData
		const cells = () => laidFile(this.options.view, CELL_LAYERS_FILE)?.file ?? {}
		return {
			data: (layer) => data[layer],
			setData: (layer, entry) => {
				if (entry) data[layer] = entry
				else delete data[layer]
				this.project.saveSection(this.game, 'cellLayers', layer, entry ?? null).catch((error) => this.say(`data.json: ${whyOf(error)}`))
				this.changes.mark('data')
			},
			look: (layer) => cells()[layer],
			setLook: (layer, entry) => {
				const next = { ...cells() }
				if (entry === undefined) delete next[layer]
				else next[layer] = entry
				this.takeFile(CELL_LAYERS_FILE, next)
				void this.files.write(CELL_LAYERS_FILE.name, CELL_LAYERS_FILE.text(next))
			}
		}
	}

	/** Icons of the game's own, by name, over the editor's: from `EditorOptions.icons`, and `setIcon` */
	readonly icons: Record<string, EditorIcon> = {}

	/** Gives an icon by a name: one of the game's own, or in the place of the editor's of that name */
	setIcon(name: string, icon: EditorIcon): void {
		this.icons[name] = icon
		this.changes.mark('registries')
	}

	/** What the one who uses the editor set it to, kept in the browser, in its app's storage (`EditorPrefs`) */
	prefs!: EditorPrefs

	/** How fast the camera goes as made, before the setting's times (`EditorPrefs.cameraSpeed`) */
	private cameraBase?: { pan: number; rotate: number }

	/** The camera as fast as the settings say (`EditorPrefs.cameraSpeed`): its keys, its edges and its turning */
	private applyCameraSpeed(): void {
		const camera = this.camera
		if (!camera) return
		const base = (this.cameraBase ??= { pan: camera.panSpeed, rotate: camera.rotateSpeed })
		camera.panSpeed = base.pan * this.prefs.cameraSpeed
		camera.rotateSpeed = base.rotate * this.prefs.cameraSpeed
	}

	/** The view's frame budget as the settings say (`EditorPrefs.frameBudget`: 0 for no limit) */
	private applyFrameBudget(): void {
		const ms = this.prefs.frameBudget
		this.drawing.renderer.kit.budget.total = ms > 0 ? ms : Infinity
	}

	/** Changes the editor's settings, and keeps them */
	setPrefs(change: Partial<EditorPrefs>): void {
		this.prefs = parsePrefs(JSON.stringify({ ...this.prefs, ...change }))
		keepPrefs(this.prefs, this.runtime.storage)
		this.doc.historyLimit = this.prefs.historySteps
		this.drawing.applyGraphics(this.prefs.graphics)
		this.engine.maxFPS = this.prefs.maxFps > 0 ? this.prefs.maxFps : undefined
		this.applyFrameBudget()
		this.applyCameraSpeed()
		this.drawing.mergeScenery(this.prefs.mergeScenery)
		this.drawing.animateUnits = this.prefs.animateUnits
		this.detail.full = this.prefs.fullDetail
		this.mapFiles.keepDrafts()
		this.idle.wake()
		this.changes.mark('prefs')
	}

	// ---- brushes kept by name (EQ5), in the settings

	/** The brushes kept by name (`EditorPrefs.brushes`), in the order they were kept */
	brushPresets(): BrushPreset[] {
		return [...(this.prefs.brushes ?? [])]
	}

	/**
	 * Keeps the brush picked as it is set (its size, strength, softness, shape) by a name, in the place of one of that
	 * name: `Brush n` when none is given. Nothing with no brush picked
	 */
	saveBrushPreset(name?: string): BrushPreset | undefined {
		const { picked, brush } = this.tool
		if (picked.kind !== 'brush') {
			this.say('Pick a brush to keep first')
			return undefined
		}
		const presets = this.brushPresets()
		const preset: BrushPreset = {
			name: name?.trim() || `Brush ${presets.length + 1}`,
			kind: picked.brush,
			size: brush.radius,
			strength: brush.strength,
			softness: brush.softness ?? 1,
			shape: brush.shape ?? 'round'
		}
		const at = presets.findIndex((each) => each.name === preset.name)
		this.setPrefs({ brushes: at < 0 ? [...presets, preset] : presets.map((each, i) => (i === at ? preset : each)) })
		this.say(`${preset.name} is kept: Tool options picks it again`)
		return preset
	}

	/** Picks a brush kept, by its name: the brush, set as it was kept. False where none is of that name, or its brush is not the editor's */
	useBrushPreset(name: string): boolean {
		const preset = this.brushPresets().find((each) => each.name === name)
		if (!preset || !BRUSH_GROUPS.some((group) => group.brushes.some((button) => button.brush === preset.kind))) return false
		this.setTool({ kind: 'brush', brush: preset.kind as BrushTool })
		Object.assign(this.tool.brush, {
			radius: Math.min(Math.max(preset.size, 0.5), maxBrushRadius(this.map.width, this.map.depth)),
			strength: preset.strength,
			softness: preset.softness,
			shape: preset.shape
		})
		this.changes.mark('tool')
		return true
	}

	/** Forgets a brush kept, by its name */
	forgetBrushPreset(name: string): void {
		const presets = this.brushPresets()
		if (presets.some((each) => each.name === name)) this.setPrefs({ brushes: presets.filter((each) => each.name !== name) })
	}

	/** The layout the editor starts with, as the game says (`EditorOptions.layout`) */
	get startLayout(): string | EditorLayoutPreset | undefined {
		return this.options.layout
	}

	/** What the status bar says: the cell under the pointer, what is selected, how much is on the map */
	get statusInfo(): {
		cell?: { x: number; z: number; height: number; level: number; tile: string; water: string }
		selected: number
		objects: number
		doodads: number
		/** Frames a second the scene is drawn at, and what draws it: WebGPU */
		fps: number
		renderer: string
	} {
		const { terrain } = this.doc
		const at = this.hovered
		const { engine } = this
		const info = {
			selected: this.selection.count(),
			objects: this.map.objects.length,
			doodads: this.map.doodads.length,
			fps: Math.round(engine.getFps()),
			renderer: 'WebGPU'
		}
		if (!at || !terrain.contains(at.x, at.z)) return info
		const cx = Math.min(Math.floor(at.x), terrain.width - 1)
		const cz = Math.min(Math.floor(at.z), terrain.depth - 1)
		const c = cz * terrain.width + cx
		const paint = terrain.tiles[c]
		const water = terrain.water[c]
		return {
			...info,
			cell: {
				x: cx,
				z: cz,
				height: Math.round(terrain.heightAt(at.x, at.z) * 100) / 100,
				level: terrain.levels[c],
				tile: paint ? (this.map.tileset[paint - 1] ?? `tile ${paint}`) : 'bare',
				water: water === WATER_DEEP ? 'deep water' : water ? 'shallows' : ''
			}
		}
	}

	/** The debug view the scene is drawn as (`debugView`), or null */
	get debugViewShown(): DebugViewKind | null {
		return this.drawing.debugView.shown
	}

	/**
	 * Draws the scene to look into it (View › Debug view), and a game played here with it: a debug view, one at a time, or
	 * none (`null`). Nothing of the map changes, and it is not kept
	 */
	async debugView(kind: DebugViewKind | null): Promise<void> {
		await Promise.all([this.drawing.showDebugView(kind), this.played && told(this.played).debugView(kind)])
		this.changes.mark('view')
		this.redraw()
	}

	/** Shows or hides what is shown over the map of what the rules make of it */
	toggleOverlay(overlay: ViewOverlay, on = !this.overlays.has(overlay)): void {
		if (on) this.overlays.add(overlay)
		else this.overlays.delete(overlay)
		this.drawing.layOverlay()
		// and over the game played here, for those of the grass as its rules have it
		this.playedFoliage.update()
		this.changes.mark('view')
	}

	/**
	 * The overlays of grass and bushes as the rules have them (View › Grass state, Hiding patches) over the ground of
	 * the game played here, laid again as it plays (`PlayedFoliageOverlay`): what they found last is `counts`
	 */
	readonly playedFoliage: PlayedFoliageOverlay = new PlayedFoliageOverlay(this)

	/**
	 * The grass brush of Play here (the Cheats panel's Grass): Ignite, Extinguish, Cut or Regrow armed on the game played
	 * here, done where its map is clicked and dragged over (`debug.foliage`)
	 */
	readonly grassBrush: GrassBrush = new GrassBrush(this)

	private hiddenChanged(): void {
		this.drawing.invalidate('things', 'doodads')
		this.drawing.refresh()
		this.changes.mark('map')
	}

	/** Hides things by id, or shows them again: kept with the map. What is hidden is selected no more */
	hideTargets(targets: Iterable<Named>, hidden = true): void {
		const list = [...targets]
		this.editorState.setHidden(list, hidden)
		if (hidden) this.dropFromSelection(list)
	}

	/** Locks things by id, or lets them go: kept with the map. What is locked is selected no more */
	lockTargets(targets: Iterable<Named>, locked = true): void {
		const list = [...targets]
		this.editorState.setLocked(list, locked)
		if (locked) this.dropFromSelection(list)
	}

	private dropFromSelection(targets: readonly Named[]): void {
		this.selection.remove(byKind(targets))
	}

	/** Everything selected, as targets, kind by kind */
	selectedTargets(): Named[] {
		return this.selection.targets()
	}

	/** Hides, or shows again, everything selected */
	hideSelection(hidden = true): void {
		this.hideTargets(this.selectedTargets(), hidden)
	}

	/** Locks, or unlocks, everything selected */
	lockSelection(locked = true): void {
		this.lockTargets(this.selectedTargets(), locked)
	}

	/** Shows and unlocks everything: every kind, every thing hidden or locked by id, and what was isolated */
	showEverything(): void {
		for (const group of [...this.hidden]) this.selection.setHidden(group, false)
		for (const group of [...this.locked]) this.selection.setLocked(group, false)
		this.editorState.setHidden(this.editorState.hidden(), false)
		this.editorState.setLocked(this.editorState.locked(), false)
		this.editorState.stopIsolating()
	}

	/** Whether everything but the isolated is hidden now (`isolateSelection`) */
	get isolating(): boolean {
		return this.editorState.isolating
	}

	/** Hides everything but what is selected (and the kinds stay as they are), until `stopIsolating` or Escape */
	isolateSelection(): void {
		const targets = this.selectedTargets()
		if (!targets.length) return this.say('Select what to isolate first')
		this.editorState.isolate(targets)
		this.say(`Isolating ${targets.length === 1 ? 'one thing' : `${targets.length} things`}: Escape shows everything again`)
	}

	/** Selects the things of a group (and of the groups in it) */
	selectGroup(id: number): void {
		this.selectTargets(this.editorState.membersOf(id, true))
	}

	/** Selects these things alone, with the select tool */
	selectTargets(targets: Iterable<Named>): void {
		this.setTool({ kind: 'select' })
		this.selection.replace(byKind(targets))
	}

	/** Makes a group of what is selected (`Group n` when no name is said), kept with the map; nothing for an empty selection */
	groupSelection(name?: string): EditorGroup | undefined {
		return this.groupTargets(this.selectedTargets(), { name })
	}

	/** Makes a group of things: under another when said (one level only) */
	groupTargets(targets: Iterable<Named>, options: { name?: string; parent?: number } = {}): EditorGroup | undefined {
		const list = [...targets]
		if (!list.length) {
			this.say('Select what to group first')
			return undefined
		}
		const group = this.editorState.createGroup(list, options)
		this.say(`${group.name}: ${list.length === 1 ? 'one thing' : `${list.length} things`}, in the Hierarchy`)
		return group
	}

	/** Takes away the groups of what is selected */
	ungroupSelection(): void {
		const ids = new Set(this.selectedTargets().flatMap((target) => this.editorState.groupOf(target)?.id ?? []))
		for (const id of ids) this.editorState.ungroup(id)
		if (!ids.size) this.say('Nothing selected is in a group')
	}

	// ---- find references, replace with (FB4)

	/**
	 * Where a thing is named: on the map (placed objects, camps and their @groups, random groups, the game's fields on
	 * objects, camps, regions and the kinds' things), in the prefabs, in the cinematics, and as the game says
	 * (`MapEditorDef.references`); a file's uses are the asset index's (`AssetIndex.usesOf`). Each with what names it
	 * and where, and what a click selects on the map
	 *
	 * @beta
	 */
	find(ref: Reference): ReferenceUse[] {
		if ('asset' in ref) {
			const asset = this.assetIndex.find(ref.asset)
			return asset
				? this.assetIndex
						.usesOf(asset)
						.map((use) => ({ what: use.what, where: use.where, ...(use.select && { select: use.select, target: use.select as MapRefTarget }) }))
				: []
		}
		return findReferences(ref, {
			map: this.map,
			registry: this.registry,
			kinds: this.kinds.list(),
			things: (kind) => this.doc.things.of(kind),
			prefabs: this.prefabFiles,
			cinematics: this.cinematics.defs(),
			game: this.registry.module?.editor?.references
		})
	}

	/**
	 * Selects every use of a thing on the map, and says how many there are and where else it is named. How many uses
	 *
	 * @beta
	 */
	showReferences(ref: Reference): number {
		const uses = this.find(ref)
		const targets = referenceTargets(uses)
		this.setTool({ kind: 'select' })
		this.selection.replace(byKind(targets))
		const label = referenceLabel(ref, this.registry)
		const elsewhere = [...new Set(uses.filter((use) => !use.select).map((use) => `${use.what} ${use.where}`))]
		if (!uses.length) this.say(`Nothing names ${label}`)
		else this.say(`${label}: ${targets.length} on the map, selected${elsewhere.length ? `; named by ${elsewhere.join(', ')}` : ''}`)
		return uses.length
	}

	/** The ids of what would be replaced: the objects of the type, the doodads of the model, the instances of the prefab, on the selection or everywhere */
	replaceable(ref: Extract<Reference, { type: string } | { model: string } | { prefab: string }>, where: 'selection' | 'everywhere'): number[] {
		const selection = where === 'selection'
		if ('type' in ref)
			return this.map.objects
				.filter((object) => object.type === ref.type && (!selection || this.selection.ids('objects').has(object.id)))
				.map((object) => object.id)
		if ('model' in ref)
			return this.map.doodads
				.filter((doodad) => doodad.model === ref.model && (!selection || this.selection.ids('doodads').has(doodad.id)))
				.map((doodad) => doodad.id)
		const selected = new Set(
			[
				...[...this.selection.ids('objects')].map((id) => this.doc.prefabs.instanceOf({ object: id })),
				...[...this.selection.ids('doodads')].map((id) => this.doc.prefabs.instanceOf({ doodad: id }))
			]
				.filter((instance): instance is PrefabInstance => !!instance)
				.map((instance) => instance.id)
		)
		return this.doc.prefabs
			.prefabInstancesOf(ref.prefab)
			.filter((instance) => !selection || selected.has(instance.id))
			.map((instance) => instance.id)
	}

	/**
	 * Replaces a type with another on the selection or everywhere (place, owner, facing, name and fields kept; refused
	 * where the new footprint does not fit, and said), a doodad's model with another (turn and size kept), or a prefab
	 * with another (its instances placed anew where they stand): one step to undo (`MapEditor.replaceType`,
	 * `replaceModel`, `replacePrefabInstances`). How many were, and which were refused and why
	 *
	 * @beta
	 */
	replaceWith(
		ref: Extract<Reference, { type: string } | { model: string } | { prefab: string }>,
		to: string,
		where: 'selection' | 'everywhere' = 'everywhere'
	): { replaced: number; refused: { id: number; why: string }[] } {
		const ids = this.replaceable(ref, where)
		let result: { replaced: number; refused: { id: number; why: string }[] }
		if ('type' in ref) {
			const done = this.doc.objects.replaceType(ids, to)
			result = { replaced: done.replaced.length, refused: done.refused }
		} else if ('model' in ref) result = { replaced: this.doc.markers.replaceModel(ids, to), refused: [] }
		else {
			const file = this.prefabFiles.get(to)
			if (!file) throw new EditorError(`There is no prefab ${to} to put in the place of the others`)
			result = { replaced: this.doc.prefabs.replacePrefabInstances(ids, file), refused: [] }
		}
		this.changed()
		const label = referenceLabel(ref, this.registry)
		const toLabel = 'type' in ref ? referenceLabel({ type: to }, this.registry) : to
		const why = [...new Set(result.refused.map((each) => each.why))].join(', ')
		const told = `${result.replaced} of ${label} replaced with ${toLabel}${result.refused.length ? `; ${result.refused.length} left as ${result.refused.length === 1 ? 'it was' : 'they were'}: ${why}` : ''}`
		if (result.replaced) this.toast(told, { undo: true })
		else this.say(told)
		return result
	}

	/** Opens the Replace with dialog for a type, a doodad's model or a prefab: on the selection, or everywhere on the map */
	askReplace(
		ref: Extract<Reference, { type: string } | { model: string } | { prefab: string }>,
		where: 'selection' | 'everywhere' = 'everywhere'
	): void {
		this.shell.openDialog('replace', { ref, where })
		this.changes.mark('dialog')
	}

	/** On a prefab's stage: a part's chance to be placed (0..1) set, by kind and the stage's id; kept with the prefab as it is saved */
	setPrefabChance(kind: string, id: number, chance: number): void {
		if (!this.prefabEditing) return
		const chances = (this.prefabEditing.chance[kind] ??= {})
		if (chance >= 1) delete chances[id]
		else chances[id] = Math.max(0, Math.round(chance * 100) / 100)
		this.mapFiles.changedUnrecorded()
		this.changes.mark('tool')
	}

	/** On a prefab's stage: how placements turn, kept with the prefab as it is saved */
	setPrefabTurn(turn: 'random' | 'quarters' | undefined): void {
		if (!this.prefabEditing) return
		this.prefabEditing.turn = turn
		this.mapFiles.changedUnrecorded()
		this.changes.mark('tool')
	}

	/** The prefab-name dialog opened, to rename (and tag) a prefab, copy it under another name or make a variant of it */
	askPrefabName(purpose: 'rename' | 'duplicate' | 'variant', name: string): void {
		this.shell.openDialog('prefab-name', { purpose, name })
		this.changes.mark('dialog')
	}

	/** Lines what is selected up, or spreads it out evenly (see `Arrangement`) */
	arrange(how: Arrangement): void {
		this.doc.batch.arrange(this.selection.selectionIds(), how)
		this.changed()
	}

	// ---- arranging (FC3)

	/** Turns what is selected toward a point of the map, or away from it, each where it stands: one step */
	faceToward(point: Vec2, away = false): void {
		const turned = this.doc.batch.faceToward(this.selection.selectionIds(), point, away)
		this.changed()
		this.say(
			turned
				? `${turned === 1 ? 'One thing faces' : `${turned} things face`} ${away ? 'away from' : 'toward'} the point`
				: 'Nothing selected faces a way'
		)
	}

	/** Asks for a click in the scene, then turns what is selected toward it (Shift held: away from it) */
	askFaceToward(away = false): void {
		if (!this.selectedTargets().length) return this.say('Select what should turn first')
		this.pickRequests.ask({
			hint: away ? 'Click where they should face away from' : 'Click where they should face (Shift: away from it)',
			pick: (at) => {
				if (at.ground) this.faceToward(at.ground, away || at.shift)
			}
		})
	}

	/** Turns what is selected along a path, each the way the path goes nearest it: the path given, the selected one, or one clicked */
	faceAlong(pathId?: number): void {
		const id = pathId ?? [...this.selection.ids('paths')][0]
		if (id === undefined) {
			if (!this.selectedTargets().length) return this.say('Select what should turn first')
			this.pickRequests.ask({
				hint: 'Click the path they should face along',
				pick: (at) => {
					const path = idIn(at.picked, 'paths')
					if (path !== undefined) this.faceAlong(path)
					else this.say('That is no path')
				}
			})
			return
		}
		const turned = this.doc.batch.faceAlong(this.selection.selectionIds(), id)
		this.changed()
		this.say(
			turned
				? `${turned === 1 ? 'One thing faces' : `${turned} things face`} along the path`
				: 'Nothing selected faces a way, or the path is too short'
		)
	}

	/** Spreads what is selected evenly along the line between its two farthest things, or round a circle: one step */
	spreadAlong(shape: SpreadShape): void {
		const moved = this.doc.batch.spreadAlong(this.selection.selectionIds(), shape)
		this.changed()
		if (!moved) this.say('Select three things or more to spread')
	}

	/** Puts what is selected and was lifted off the ground back on it: one step */
	snapToGround(): void {
		const down = this.doc.batch.snapToGround(this.selection.selectionIds())
		this.changed()
		this.say(down ? `${down === 1 ? 'One doodad' : `${down} doodads`} back on the ground` : 'Nothing selected is off the ground')
	}

	/** Copies of what is selected where the map's symmetry mirrors it (Map › Symmetry): one step */
	mirrorSelection(): void {
		if (this.symmetry === 'none') return this.say('The map has no symmetry: set one under Map')
		const made = this.doc.batch.mirrorSelection(this.selection.selectionIds())
		this.changed()
		this.say(made ? `${made === 1 ? 'One copy' : `${made} copies`} made across the symmetry` : 'Nothing selected to mirror')
	}

	/**
	 * Flips what is selected where it stands, as the map's symmetry mirrors or turns it (across x on a map with none),
	 * its middle kept: one step (`MapEditor.batch.flipInPlace`, campaign plan EQ17)
	 *
	 * @beta
	 */
	flipSelection(): void {
		const flipped = this.doc.batch.flipInPlace(this.selection.selectionIds())
		this.changed()
		if (!flipped) this.say('Nothing selected to flip')
	}

	/**
	 * Gives what is selected a turn and a size of its own each, at random: any way round and within the Place panel's
	 * random size (a tenth when that is off) unless a range is given (`turn` in radians either way, `size` as a part)
	 */
	randomiseSelection(range: { turn?: number; size?: number } = { turn: Math.PI, size: this.tool.placing.randomSize || 0.1 }): void {
		const changed = this.doc.batch.randomise(this.selection.selectionIds(), range)
		this.changed()
		if (!changed) this.say('Nothing selected turns or sizes')
	}

	/** How the map is kept fair while it is made: what brushes do and what is put down is done again mirrored or turned */
	get symmetry(): Symmetry {
		return this.doc.symmetry
	}

	set symmetry(symmetry: Symmetry) {
		this.doc.symmetry = symmetry
		this.changes.mark('tool')
	}

	/** Names something on the map, or takes its name away with none. Refused, saying why, where it cannot have that name */
	setName(target: Named, name: string | undefined): EditorResult {
		const refusal = this.doc.names.setName(target, name)
		if (refusal) return refused(refusal)
		this.changed()
		return done()
	}

	/** Turns, scales or faces the selected objects by the change: `facing` sets their facing, `turn` adds to it, `scale` sets their size */
	transformSelection(change: { facing?: number; turn?: number; scale?: number }): void {
		if (!this.selection.ids('objects').size) return
		this.doc.objects.transform(this.selection.ids('objects'), change)
		this.changed()
	}

	/** Sets the owner of the selected objects to the player */
	setSelectionOwner(owner: PlayerId): void {
		if (!this.selection.ids('objects').size) return
		this.doc.objects.setOwner(this.selection.ids('objects'), owner)
		this.changed()
	}

	/** Whether the arrows are moving what is selected now, as one step until the key is let go of (`nudgeSelection`) */
	private nudging = false

	/**
	 * Moves everything selected by so far over the ground (EQ5: the arrows, a cell, Shift a quarter, Alt ten), as one
	 * step of the history; with `run`, one step for every move until `endNudge` (a key held, or pressed again and again
	 * before it is let go of, as a drag is one). False with nothing selected or a tool in the middle of something
	 */
	nudgeSelection(by: Vec2, options: { run?: boolean } = {}): boolean {
		if (!this.selection.count() || this.active.busy) return false
		const ids = this.selection.selectionIds()
		if (options.run && !(this.nudging && this.doc.changing)) {
			this.doc.begin(`Move ${countedAll(byCollectionEntries(ids).map(([kind, of]) => [this.doc.collections.get(kind), of.size]))}`)
			this.nudging = true
		}
		if (!this.doc.batch.moveBy(ids, by)) this.say('Something is in the way')
		this.changed()
		return true
	}

	/** The arrows' run of moves (`nudgeSelection` with `run`) ended: one step of the history, if it moved anything */
	endNudge(): void {
		if (!this.nudging) return
		this.nudging = false
		if (this.doc.changing) this.doc.commit()
		this.changed()
	}

	/** Moves the selected objects to a point given in numbers. Refused, saying why, where they cannot go there */
	moveSelectionTo(point: Partial<Vec2>): EditorResult {
		const [id] = this.selection.ids('objects')
		const object = id !== undefined ? this.doc.objects.object(id) : undefined
		if (!object) return refused('No object is selected')
		const dx = (point.x ?? object.x) - object.x
		const dz = (point.z ?? object.z) - object.z
		const moves = [...this.selection.ids('objects')].flatMap((other) => {
			const o = this.doc.objects.object(other)
			return o ? [{ id: other, type: o.type, x: o.x + dx, z: o.z + dz }] : []
		})
		if (this.doc.objects.moveObjects(moves)) {
			this.changed()
			return done()
		}
		const moving = new Set(moves.map((move) => move.id))
		// nothing in their way but each other
		return refused(moves.map((move) => this.doc.objects.whyNot(move.type, move, moving)).find((why) => why) ?? 'Something is in the way')
	}

	/** Sets what the selected objects start as: hurt, at a level, with items (see `MapEditor.setProperties`) */
	setProperties(change: Parameters<MapEditor['objects']['setProperties']>[1]): void {
		if (!this.selection.ids('objects').size) return
		this.doc.objects.setProperties(this.selection.ids('objects'), change)
		this.changed()
	}

	// ---- fields back to their defaults (EQ6): the Inspector's and the Map settings' dots

	/**
	 * What a field of the map is on a new map of its size (`createMap`): the default a reset takes it back to. The
	 * fields the Map settings have a dot for (`RESETTABLE_MAP_FIELDS`), and the game's own as `data.<id>` (nothing kept:
	 * the field's default)
	 */
	mapFieldDefault(field: string): unknown {
		if (field.startsWith('data.')) return undefined
		return (createMap({ width: this.map.width, depth: this.map.depth }) as unknown as Record<string, unknown>)[field]
	}

	/** Whether a field of the map is set apart from its default (`mapFieldDefault`): what the dot beside it says */
	mapFieldChanged(field: string): boolean {
		if (!field.startsWith('data.') && !(RESETTABLE_MAP_FIELDS as readonly string[]).includes(field)) return false
		const now = field.startsWith('data.') ? this.map.data[field.slice('data.'.length)] : (this.map as unknown as Record<string, unknown>)[field]
		const was = this.mapFieldDefault(field)
		// (no words is none)
		return (now ?? '') !== (was ?? '') && JSON.stringify(now) !== JSON.stringify(was)
	}

	/** Takes a field of the map back to its default (`mapFieldDefault`), as one step: nothing for one that is at it, or has no dot */
	resetMapField(field: string): EditorResult {
		if (!this.mapFieldChanged(field)) return done()
		const was = this.mapFieldDefault(field)
		if (field.startsWith('data.')) this.doc.info.setData(field.slice('data.'.length), undefined)
		else if (field === 'cliffHeight') this.doc.info.setCliffHeight(was as number)
		else if (field === 'description') this.doc.info.describe({ description: (was as string | undefined) ?? '' })
		else this.doc.info.setMapInfo({ [field]: was }, `Set the map's ${field} back as at first`)
		this.changed()
		return done()
	}

	/**
	 * Whether a field of the things selected is set apart from its default on any of them: an object's `facing` (0)
	 * and `scale` (1), what it starts as (`ObjectProperty`: nothing set, as its type), the game's own as `data.<id>` on
	 * the objects, camps and regions selected (nothing kept: the field's default)
	 */
	selectionFieldChanged(field: string): boolean {
		const objects = this.doc.objects.objectsOf(this.selection.ids('objects'))
		if (field.startsWith('data.')) {
			const id = field.slice('data.'.length)
			const things: { data?: Record<string, unknown> }[] = [
				...objects,
				...this.map.camps.filter((camp) => this.selection.ids('camps').has(camp.id)),
				...this.map.regions.filter((region) => this.selection.ids('regions').has(region.id))
			]
			return things.some((thing) => thing.data?.[id] !== undefined)
		}
		const fallback = (OBJECT_DEFAULTS as Record<string, unknown>)[field]
		if (fallback === undefined && !(OBJECT_PROPERTY_KEYS as readonly string[]).includes(field)) return false
		return objects.some((object) => {
			const value = (object as unknown as Record<string, unknown>)[field]
			return fallback === undefined ? value !== undefined : value !== undefined && value !== fallback
		})
	}

	/** Takes a field of the things selected back to its default (`selectionFieldChanged`), on every one, as one step: nothing where none is set apart */
	resetSelectionField(field: string): EditorResult {
		if (!this.selectionFieldChanged(field)) return done()
		if (field.startsWith('data.')) return this.setField(field.slice('data.'.length), undefined)
		const ids = this.selection.ids('objects')
		if (field === 'facing' || field === 'scale') this.doc.objects.transform(ids, { [field]: OBJECT_DEFAULTS[field] })
		else this.doc.objects.setProperties(ids, { [field]: undefined })
		this.changed()
		return done()
	}

	/** Sets a field of the game's own on what is selected. Refused, saying why, where it cannot be that */
	setField(id: string, value: unknown): EditorResult {
		// the selection, which the region tool's pick is part of
		const regions = this.selection.ids('regions')
		const targets =
			this.tool.picked.kind === 'region' ? { regions } : { objects: this.selection.ids('objects'), camps: this.selection.ids('camps'), regions }
		const refusal = this.doc.names.setField(targets, id, value)
		if (refusal) return refused(refusal)
		this.changed()
		return done()
	}

	/** Sets the units of a camp, by the camp's object id, as one step of the history */
	setCampUnits(id: number, units: string[]): void {
		this.doc.objects.setCampUnits(id, units)
		this.changed()
	}

	/**
	 * Ends the step begun by `beginEdit`: one step of the history, where anything changed
	 *
	 * @beta
	 */
	endEdit(): void {
		this.doc.commit()
		this.changed()
	}

	/** Changes to the map as a whole or its players, from the panels: whatever `action` does is one operation, under `name` when it is given one */
	edit(action: (editor: MapEditor) => void, name?: string): void {
		if (name) this.doc.run(name, () => action(this.doc))
		else action(this.doc)
		this.changed()
	}

	/** Grows or cuts the map (`MapEditor.resize`). Refused, saying why, where it cannot be that size */
	resizeMap(sides: MapSides): EditorResult {
		try {
			this.edit((editor) => editor.ground.resize(sides))
		} catch (error) {
			return refused(whyOf(error))
		}
		this.say(`The map is ${this.map.width} × ${this.map.depth}`)
		return done()
	}

	/**
	 * Moves everything of the map over by whole cells, its size kept (`MapEditor.ground.offset`, campaign plan EQ17):
	 * what goes past an edge is gone. Refused, saying why, where it would move everything off
	 *
	 * @beta
	 */
	offsetMap(by: Vec2): EditorResult {
		try {
			this.edit((editor) => editor.ground.offset(by))
		} catch (error) {
			return refused(whyOf(error))
		}
		this.say(`The map moved by ${Math.round(by.x)}, ${Math.round(by.z)} cells`)
		return done()
	}

	/** Reads a picture into the ground: dark at `low`, light at `high`. Refused where it is no picture that can be read */
	async readHeightmap(file: Blob, low: number, high: number): Promise<EditorResult> {
		try {
			const image = await createImageBitmap(file)
			const canvas = new OffscreenCanvas(image.width, image.height)
			const context = canvas.getContext('2d')!
			context.drawImage(image, 0, 0)
			const { data } = context.getImageData(0, 0, image.width, image.height)
			this.edit((editor) => editor.ground.readHeightmap(data, image.width, image.height, low, high))
			this.say(`Read a heightmap of ${image.width} × ${image.height}`)
			return done()
		} catch (error) {
			clientLog.debug('editor', 'a heightmap could not be read', { error: errorFields(error) })
			return refused('That is not a picture that can be read')
		}
	}

	/** The ground as a picture, a pixel a corner, the lowest black and the highest white: a PNG, and how low and high that is */
	async heightmap(): Promise<{ png: Blob; low: number; high: number }> {
		const { width, depth, heights } = this.doc.terrain
		const { pixels, low, high } = heightsToPixels(heights, width, depth)
		const canvas = new OffscreenCanvas(width + 1, depth + 1)
		canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width + 1, depth + 1), 0, 0)
		return { png: await canvas.convertToBlob({ type: 'image/png' }), low, high }
	}

	/** The game's own tools and panels (`EditorScene.tools`, `panels`) */
	get gameTools(): readonly GameToolDef[] {
		return this.tools.list()
	}

	/** Puts down a thing of a map kind at a point, as one step; selects what was made and gives it back (none when the kind is unknown) */
	placeThing(kind: string, at: Vec2): MapThing[] {
		const def = this.kinds.get(kind)
		if (!def) return []
		const init = def.create ? def.create(at, this) : {}
		if (init === null) return []
		const facing = init.facing ?? this.tool.facing
		// again where the map is kept fair, each facing as it would there: one step
		const made = this.doc.run(`Put down ${init.name ?? `a ${def.name.toLowerCase()}`}`, () =>
			this.doc.batch.mirrors({ ...at, facing }).flatMap((mirror, index) => {
				// a name is one thing's: the mirrored ones get names of their own
				const name = init.name === undefined ? undefined : index ? this.doc.names.freeName(init.name) : init.name
				return this.doc.things.addThing(kind, mirror, { ...init, facing: mirror.facing, ...(name !== undefined && { name }) }) ?? []
			})
		)
		if (!made.length) return []
		this.selection.replace({ [kindCollection(kind)]: made.map((thing) => thing.id) })
		this.changed()
		return made
	}

	/** Opens where something of the game is defined, in the code editor (see `openDefinition`). While developing */
	openDefinition(id: string, key?: string): void {
		if (!this.project.has()) return
		this.project.openDefinition(this.game, id, key).catch((error: Error) => this.say(error.message))
	}

	/** Opens the map's own file in the code editor, when it is a file of the project */
	openMapFile(): void {
		if (this.project.has() && this.file) void this.project.openInEditor(`${this.project.folder(this.game)}/maps/${this.file}.vgmap.json`)
	}

	/** How the game looks and sounds, as its view says */
	get view(): GameView {
		return this.options.view
	}

	/**
	 * Writes what a unit type looks like into the game's `looks.json` (the editor's model setup), and draws what is
	 * on the map with it at once: the game's view has it over its own from now on in this page, and from the file after
	 */
	/**
	 * Takes a new version of the game's rules (hot reload, `hotRules`): its definitions into the editor's registry, the
	 * Data panel's changes over them again, and everything drawn anew
	 *
	 * @internal
	 */
	takeRules(game: Rules): void {
		this.registry.takeFrom(createRegistry(game))
		this.data.reapply()
		looksOfCopies(this.options.view, this.registry)
		this.drawing.invalidate('things')
		this.drawing.refresh()
		this.say(`Took the new version of ${game.name ?? game.id}`)
	}

	/**
	 * Takes models and textures saved on disk while the editor is open (`hotFiles`): the map is drawn from them as they are
	 * (the ground too, where a texture changed), the pictures of the models drawn again, and the status line says so
	 *
	 * @internal
	 */
	async takeFiles(changed: ChangedFiles): Promise<void> {
		await this.drawing.world.reloadFiles(changed, { environment: this.map.environment, tileset: this.map.tileset })
		for (const src of changed.models) this.picturesMade?.changed(src)
		this.drawing.invalidate('things')
		this.drawing.refresh()
		const names = [...changed.models, ...changed.textures]
		this.say(`Loaded ${names.length === 1 ? names[0] : `${names.length} changed files`} again`)
	}

	/**
	 * Takes a new version of the game's view (hot reload, `hotView`): what its types look like, are pictured as and say,
	 * and everything drawn anew
	 *
	 * @internal
	 */
	takeView(next: GameView): void {
		const own = ownLooks(next)
		const view = this.options.view
		Object.assign(view.units.looks, own.units.looks)
		view.hud = { ...view.hud, icons: own.hud?.icons }
		view.units.items = own.units.items
		view.hud = { ...view.hud, messages: own.hud?.messages }
		// its effects, with what the FX panel wrote over them
		if (next.fx?.defs) {
			view.fx = { ...view.fx, defs: next.fx?.defs }
			this.drawing.renderer.kit.fx.defs = next.fx?.defs
			if (this.played) this.played.fx.defs = next.fx?.defs
		}
		// its decal looks: the map's decals drawn again as they say (the game played here takes them itself)
		if (next.ground?.decals !== view.ground?.decals) {
			view.ground = { ...view.ground, decals: next.ground?.decals }
			this.drawing.environment.mapDecals?.setLooks(() => view.ground?.decals)
		}
		looksOfCopies(view, this.registry)
		this.drawing.invalidate('things')
		this.drawing.refresh()
	}

	/**
	 * A copy made from the Data panel (`data.copy`): drawn, heard and pictured as what it is a copy of, here and in the
	 * game played here
	 *
	 * @internal
	 */
	copied(kind: DataKind, id: string): void {
		lookOfCopy(this.options.view, this.registry, kind, id)
		this.played?.copied(kind, id)
		this.drawing.invalidate('things')
		this.drawing.refresh()
	}

	/**
	 * A file of the game's as a panel writes it (`hud.json`, `fx.json`, `quality.json`...), laid again over what the code
	 * says (`relayFile`) at once: drawn here and played in the game played here, before it is saved. In the game's own
	 * view too: a game started from here (Play) plays it, not the file as the page was loaded with
	 */
	takeFile<T>(def: ViewFile<T>, file: T): void {
		// a file the game's rules read too (`Rules.files`, of the same name): read again for them, here and in a game played here
		const read = this.registry.fileDef(def.name)
		if (read) {
			const value = read.read(JSON.parse(def.text(file)))
			this.registry.setFile(read, value)
			this.world?.registry.setFile(read, read.read(JSON.parse(def.text(file))))
		}
		const view = this.options.view
		const before = relayFile(view, def, file)
		relayFile(this.gameView, def, file)
		// copies made from the game's data look as what they copy, in the looks laid again
		if (def.fields.includes('units')) looksOfCopies(view, this.registry)
		def.world?.(this.drawing.world as unknown as Parameters<NonNullable<typeof def.world>>[0], view, before, this.map.environment ?? {})
		if (this.played) told(this.played).takeFile(def, view, before)
		this.changes.mark('files')
	}

	/**
	 * A language's table as the Languages panel writes it (`editor.languages`): in the place of the view's here and in
	 * the game's own view (a game started from here says it), and said at once in a game played here
	 *
	 * @internal
	 */
	takeLanguage(id: string, table: MessagesFile): void {
		for (const view of new Set([this.options.view, this.gameView]))
			if (view.languages && id in view.languages) view.languages = { ...view.languages, [id]: table }
		this.played?.words.lay(id, table)
		this.changes.mark('files')
	}

	/**
	 * Pings a kind (`PingDef`, as the Pings fold shows it) at a spot, or where the camera looks: while the map is played
	 * here, sent as the player (`client.pings.send`: through the rules, to its audience; false where they refuse it); else
	 * its mark and its effect drawn on the editor's scene for its seconds, a look at it and nothing sent
	 */
	pingHere(def: PingDef, at?: Vec2): boolean {
		const game = this.played
		if (game) return game.pings.send(def.id, at ?? { x: game.camera.focus.x, z: game.camera.focus.z })
		const point = at ?? { x: this.camera.focus.x, z: this.camera.focus.z }
		const color = def.color ?? '#ffffff'
		const { kit } = this.drawing.renderer
		if (typeof def.fx === 'string' || (def.fx && typeof def.fx === 'object')) kit.fx.play(def.fx, { at: point, params: { color } })
		else {
			const rgb = rgbOf(color) ?? [1, 1, 1]
			kit.ring(point.x, point.z, rgb, 0.4, 3)
			kit.ring(point.x, point.z, rgb, 0.2, 1.6)
		}
		if ((def.render ?? 'scene') === 'scene') this.stage.notYet("a ping's own mark in the world (its rings and its effect are drawn)")
		this.redraw()
		return true
	}

	/** What the game's `looks.json` says of a unit type now: nothing where it says nothing, or there is no project */
	async looksEntry(type: string): Promise<LooksEntry | undefined> {
		if (!this.project.has()) return undefined
		return (await this.project.loadLooks(this.game).catch(() => ({}) as Record<string, LooksEntry>))[type]
	}

	/** Opens the FX panel at an effect, by its name (a ready-made one's as `preset:<name>`): what the panel offers (`reveal`) */
	revealEffect(name: string): void {
		void this.panels.when('fx', { open: true }).then(
			(panel) => panel.api?.reveal(name),
			(error: Error) => this.say(error.message)
		)
	}

	/**
	 * Writes what a unit type looks like into the game's `looks.json` (the model setup, the Model view's Death, Going
	 * up and Damage tabs), field by field over what the file has (a field given as `undefined` is taken out of it), and
	 * draws it at once: the game's view has it over its code's from now on in this page, and from the file after
	 */
	async saveLook(type: string, entry: LooksEntry): Promise<void> {
		const next: Record<string, unknown> = { ...(await this.looksEntry(type)), ...entry }
		for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
		const written = Object.keys(next).length ? (next as LooksEntry) : undefined
		await this.project.saveLook(this.game, type, written)
		// laid again over the code's looks, the type as written now: a field taken out of the file is the code's again, and
		// its HUD as hud.json says over it (the game played here too)
		const laid = laidFile(this.options.view, LOOKS_FILE)?.file ?? {}
		const { [type]: _, ...others } = laid
		this.takeFile(LOOKS_FILE, written ? { ...others, [type]: written } : others)
		this.drawing.invalidate('things')
		this.drawing.refresh()
		this.say(
			`${this.registry.units.has(type) ? this.registry.unit(type).name : type} looks as set up, in ${this.project.folder(this.game)}/looks.json`
		)
	}

	/**
	 * A picture of the ground for lists of maps: its paint, its water and its slopes lit from one side, a pixel a cell
	 * or less, as a PNG data URL of at most `size` across
	 */
	previewPicture(size = 128): string {
		// the same picture `npm run map picture` writes (`mapPicture`), made smaller
		return this.pictureOf(this.map, size)
	}

	// ---- files

	/** The id of the game this editor makes maps for */
	get game(): string {
		return this.options.rules.id
	}

	/**
	 * Saves the map: to its file in the project while developing, in the browser otherwise. Resolves to false when it
	 * could not be saved, with the reason in the status line. A file changed on disk since it was opened is not written
	 * over without asking (`shell.resolveConflict`)
	 */
	async save(options: { force?: boolean } = {}): Promise<boolean> {
		const map = await this.mapFiles.save(options)
		// and the game's files the panels wrote, with it
		const { failed } = await this.files.save(options)
		for (const { path, error } of failed) {
			clientLog.error('editor', `${path} could not be saved`, { error: errorFields(error) })
			this.say(`${path} could not be saved: ${error.message}`)
		}
		return map && !failed.length
	}

	/**
	 * Starts afresh on another map. False when it cannot be opened here, with the reason in the status line.
	 * `id` is where the browser keeps it, `file` the map file of the project it is, when it comes from either
	 */
	open(
		map: GameMap,
		id: string | undefined,
		file: string | undefined = id ? storedMap(id, this.runtime.storage)?.file : undefined,
		pack?: MapPack
	): boolean {
		this.editorState.stopIsolating()
		return this.mapFiles.open(map, id, file, pack)
	}

	/**
	 * What is wrong with the map now (`checkMap`), and doodads of models there is no file of. Worked out again when the
	 * map changed, at most twice a second: a map of thousands of objects takes a moment
	 */
	get problems(): MapProblem[] {
		return this.checks.problems
	}

	/**
	 * The lanes of cinematics the editor knows: the client's own, the game's view's, and those of the editor's
	 * extensions (`defineEditorExtension({ lanes })`) or added in code (`editor.lanes.add`)
	 *
	 * @beta
	 */
	get lanes(): EditorLanes {
		return (this.lanesKnown ??= new EditorLanes(this))
	}
	private lanesKnown?: EditorLanes

	/**
	 * The game's cinematics, every file of `cinematics/` read and kept as it changes (`defs()`, `ids()`, `failed()`):
	 * what the Problems panel checks against the map's names, the search finds, and Content lists
	 *
	 * @beta
	 */
	get cinematics(): CinematicCatalog {
		return this.checks.cinematics
	}

	/**
	 * Puts one of the game's named looks on the map (`GameView.world.environments`), by its name: every part of its look at
	 * once, one step to undo. False where the game has none of that name
	 */
	applyEnvironment(name: string): boolean {
		const preset = this.view.world?.environments?.[name]
		if (!preset) return false
		this.edit((editor) => editor.look.applyEnvironment(preset, `Make it ${name}`))
		return true
	}

	/**
	 * Opens a panel at one of its folds, by the fold's title: the fold opened, scrolled to and shown for a moment. What
	 * the search does with a setting (`SETTING_PLACES`)
	 */
	showSetting(panel: string, fold?: string): void {
		this.dock?.open(panel)
		if (fold) this.shell.revealFold(fold)
	}

	/** Paints every cell of one tile with another, all over the map: the paint panel's Replace */
	replaceTile(from: number, to: number): void {
		const count = this.doc.ground.replaceTile(from, to)
		this.changed()
		this.say(count ? `Painted ${count} cells again` : 'Nothing is painted with that')
	}

	/** The map's terrain rule (MF6): the bands that paint the tiles by height and slope, and whether they are kept live */
	terrainRules(): TerrainRules {
		return this.doc.terrainRules.rules()
	}

	/** Sets the terrain rule of the map (kept with it, no step of the history); a rule kept live paints at once */
	setTerrainRules(rules: TerrainRules): void {
		this.doc.terrainRules.set(rules)
		this.changed()
	}

	/** Paints the tiles by the bands once: one step of the history. Says how many cells changed */
	applyTerrainRules(): number {
		const count = this.doc.terrainRules.apply()
		this.changed()
		this.say(count ? `Painted ${count} cells by height and slope` : 'Nothing to paint: the cells are painted by the bands already, or no band holds')
		return count
	}

	/**
	 * Unit types for the palette, grouped the way the editor shows them, each group saying whose what it puts down is
	 * and whether it makes camps: the page's (`EditorOptions.palette`), the game's (`MapEditorDef.palette`), or today's
	 */
	palette(): MapPaletteGroup[] {
		const groups = (this.paletteOf ?? this.registry.module?.editor?.palette ?? defaultPalette)(this.registry)
		// in the order they were dragged into (`movePaletteGroup`), the others after as they come
		const order = this.prefs.paletteOrder?.[this.registry.game]
		if (!order?.length) return groups
		const at = (group: MapPaletteGroup) => {
			const index = order.indexOf(group.name)
			return index < 0 ? order.length : index
		}
		return groups
			.map((group, index) => ({ group, index }))
			.sort((a, b) => at(a.group) - at(b.group) || a.index - b.index)
			.map(({ group }) => group)
	}

	/**
	 * Moves a group of the palette to another place among them (the Place panel's, as they are shown): kept with the
	 * editor's prefs for this game, not the map's @beta
	 */
	movePaletteGroup(from: number, to: number): void {
		const names = this.palette().map((group) => group.name)
		if (from === to || !names[from] || to < 0 || to >= names.length) return
		names.splice(to, 0, ...names.splice(from, 1))
		this.setPrefs({ paletteOrder: { ...this.prefs.paletteOrder, [this.registry.game]: names } })
	}

	/**
	 * What of a group of the palette can be put down for the player picked (`placing.owner`): what their race may have,
	 * where the map fixes it (`MapPlayer.race`), and what is nobody's
	 */
	placeable(group: MapPaletteGroup): UnitTypeDef[] {
		return placeableFor(group, this.map.players.find((player) => player.id === this.tool.placing.owner)?.race)
	}

	/** Whose what is put down from a group of the palette is: the group's, nobody's for a resource, or the one picked */
	ownerFrom(group: MapPaletteGroup, def: UnitTypeDef, picked: number): number {
		return paletteOwner(group, def, picked)
	}

	/** Whether it was disposed: what it started loading lets it be */
	get disposed(): boolean {
		return this.wasDisposed
	}
	private wasDisposed = false
	/** Takes the console's way to the code away again (`offerCode`) */
	private stopOfferingCode?: () => void

	/**
	 * Takes everything apart. Safe at any moment, halfway through being made too, and twice: each step is taken
	 * whatever the one before did
	 */
	dispose(): void {
		if (this.wasDisposed) return
		this.wasDisposed = true
		const steps: (() => void)[] = [
			() => this.stopOfferingCode?.(),
			() => this.mapFiles?.dispose(),
			() => this.files?.dispose(),
			() => this.checks?.dispose(),
			() => this.tickWatch?.(),
			() => this.extensions?.dispose(),
			() => this.sharedValues?.flush(),
			() => this.bus?.clear(),
			() => this.picturesMade?.dispose(),
			() => this.idle?.dispose(),
			() => this.engine?.stopRenderLoop(),
			() => this.resizeObserver?.disconnect(),
			...(this.disposers ?? []).splice(0),
			...Object.values(this.toolOf ?? {}).map((tool) => () => tool.dispose?.()),
			() => this.panelScene?.dispose(),
			() => this.viewports?.dispose(),
			() => this.camera?.dispose(),
			() => this.perf?.dispose(),
			// the editor's own over the world, then the world and its scene
			...(this.drawing?.disposing() ?? []),
			() => this.stage.dispose(),
			() => this.assets?.dispose()
		]
		for (const step of steps) {
			try {
				step()
			} catch (error) {
				clientLog.error('editor', 'a part of the map editor could not be disposed', { error: errorFields(error) })
			}
		}
	}
}
