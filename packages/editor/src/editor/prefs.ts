import { bool, type Check, number, object, oneOf, text } from '@v12-engine/engine'
import type { KeptStorage } from '@v12-engine/client'
import type { KeptBindings } from '@v12-engine/client'
import type { QualityKnobs, QualityPreset } from '@v12-engine/client'
import { ANTIALIAS, PRESETS, QUALITY_PRESETS } from '@v12-engine/client/common'
import { HISTORY_LIMIT } from './history'
import { keptRecord, listOf, orElse, recordOf, within } from './kept'
import type { WhenIdle } from './parts/idle'

/**
 * What the one who uses the editor set it to, kept in the browser for every map and every game: not the map's, not
 * the layout's (see `layout.ts`)
 *
 * @beta
 */
export interface EditorPrefs {
	/** The Inspector opens by itself when something is selected. Yes when nothing was said */
	inspectorOnSelect: boolean
	/** How many steps the history keeps (undo). 200 when nothing was said */
	historySteps: number
	/**
	 * How fast the camera goes by its keys and the view's edges, and turns, times as it is made: from half to twice
	 * (`CAMERA_SPEEDS`). As made when nothing was said
	 */
	cameraSpeed: number
	/**
	 * How big the editor's bars, rails, panels and tool strip are drawn, times as made (campaign plan EQ17): from 0.8 to
	 * 1.4 (`UI_SCALES`), as the CSS variable `--editor-ui-scale` on the editor's element. As made when nothing was said
	 */
	uiScale: number
	/**
	 * The order the Hierarchy lists each kind's things in (`HierarchySort`): as the map has them, or by name, type or
	 * owner. As the map has them when nothing was said
	 */
	hierarchySort: HierarchySort
	/** What drawing the editor's view costs (`EditorGraphics`): as a game's high preset when nothing was said */
	graphics: EditorGraphics
	/**
	 * The most frames a second the editor's view is drawn at, 0 for as many as the screen shows (`capFrames`): a cap
	 * spares the GPU, a battery and the fans while a map is edited. No cap when nothing was said
	 */
	maxFps: number
	/**
	 * Milliseconds a frame the work done in pieces may take all together in the editor's view (`FrameBudget.total`: the
	 * switches of level, the scenery's merging, the units' skeletons, debris), from `FRAME_BUDGETS`; 0 for no limit.
	 * The game's own (`GameView.world.frameBudget`) in a game played here. 6 when nothing was said
	 */
	frameBudget: number
	/** Whether the minimap is shown over the scene, and in which of its bottom corners. Shown, at the right, when nothing was said */
	minimap: boolean
	/** The bottom corner of the scene the minimap is in */
	minimapCorner: 'left' | 'right'
	/** Whether the view cube (a face to click to look from it, `ViewFace`) is shown in the scene's corner. Shown when nothing was said */
	viewCube: boolean
	/** A line around what the pointer is over in the scene (`EditorOptions`' look, `hoverLook`). Yes when nothing was said */
	hoverOutline: boolean
	/** A line around the objects selected in the scene (`EditorClient.selectLook`), beside the Inspector's say. Yes when nothing was said */
	selectionOutline: boolean
	/**
	 * Units on the map play their idle (View › Animate units): off, each holds still in the first frame of it, the same at
	 * any distance. Never a walk, whatever moves them; a game played here and a cinematic's world draw as in play. Off when
	 * nothing was said
	 */
	animateUnits: boolean
	/**
	 * The scenery merged by chunks, as in a game (`GameView.world.sceneryBatching`): off draws every model as copies of its
	 * mesh. Only where the game merges it. Yes when nothing was said
	 */
	mergeScenery: boolean
	/**
	 * Everything drawn at full detail, as made, whatever the game and the map say of levels (View › Full detail): off
	 * draws by levels as in play (`WorldDetail.full`). Off when nothing was said
	 */
	fullDetail: boolean
	/**
	 * How the editor looks, by a theme's id: its own (dark, light, the classic wood and gold, orange), whose variables are in
	 * the stylesheet (`[data-editor-theme]`) and in code (`editorTheme`, `editorLightTheme`...), or one of the game's
	 * (`EditorOptions.themes`). Dark when nothing was said, and for a theme the editor does not have
	 */
	theme: string
	/**
	 * Snapping (FC3): what places, turns and sizes step by while the handles snap, in cells, degrees and a part of the
	 * size (`GRID_STEPS`, `ANGLE_STEPS`, `SCALE_STEPS`), and whether they snap from the start (Ctrl held inverts it as
	 * something is put down). Half a cell, 15 degrees, a tenth, and not from the start, when nothing was said
	 */
	grid: GridStep
	/** The step rotating things snaps to, in degrees: 5, 15 or 45 */
	angleStep: AngleStep
	/** The step scaling things snaps to, as a fraction of the size: 0.05, 0.1 or 0.25 */
	scaleStep: ScaleStep
	/** Whether placing and moving snap to the steps from the start; Ctrl held inverts it */
	snapByDefault: boolean
	/**
	 * How big the Inspector's Model view draws the model, in pixels, as its corner was dragged: how tall, and how wide
	 * where the panel is wide enough for what it is made of to be beside it. As the panel is wide when nothing was said
	 */
	modelView?: { width?: number; height?: number }
	/**
	 * The order the Place panel's groups were dragged into, by game id: the groups' names (master plan OC2). A group not
	 * named comes after, as the game gives it
	 */
	paletteOrder?: Record<string, string[]>
	/**
	 * How it draws when left alone a few seconds (OD2): every frame (`full`, the default), 15 a second (`slow`), or not
	 * until a hand or a change wakes it (`stop`)
	 */
	whenIdle: WhenIdle
	/**
	 * Every how many seconds a draft of the map is kept in this browser while it has changes not saved (ED3), to be
	 * offered again if the page goes before they are saved: 0 keeps none. 20 when nothing was said
	 */
	draftEvery: DraftEvery
	/**
	 * Brushes kept by name (EQ5): a brush and its size, strength, softness and shape, to pick again from the bar of
	 * the tool (`editor.useBrushPreset`). None when nothing was said
	 */
	brushes?: BrushPreset[]
	/**
	 * The brushes that draw on the ground clear what stands in their way as they go (Clear scenery and grass,
	 * `BrushOptions.clears`): the trees and doodads under the brush taken away, the grass and bushes under it cut to
	 * nothing, in the stroke's one step. Off when nothing was said
	 */
	clearUnderBrush: boolean
}

/**
 * A brush kept by name in the editor's settings (`EditorPrefs.brushes`): which brush, and how it is set
 *
 * @beta
 */
export interface BrushPreset {
	/** What it is called: what picks it again */
	name: string
	/** The brush (`BrushTool`): `raise`, `smooth`, `paint`… */
	kind: string
	/** How far it reaches from its middle, in cells (`BrushOptions.radius`) */
	size: number
	/** How much a stroke does each moment it is held (`BrushOptions.strength`) */
	strength: number
	/** How soft its edge is, 0 to 1 (`BrushOptions.softness`) */
	softness: number
	/** Round, or square (`BrushOptions.shape`) */
	shape: 'round' | 'square'
}

/** What the drafts can be kept every, in seconds: 0 for never */
export const DRAFT_EVERY = [0, 10, 20, 60, 300] as const
export type DraftEvery = (typeof DRAFT_EVERY)[number]

/** What places snap to, in cells; what turns snap to, in degrees; what sizes snap to, as a part of the size */
export const GRID_STEPS = [0.25, 0.5, 1] as const
export const ANGLE_STEPS = [5, 15, 45] as const
export const SCALE_STEPS = [0.05, 0.1, 0.25] as const
export type GridStep = (typeof GRID_STEPS)[number]
export type AngleStep = (typeof ANGLE_STEPS)[number]
export type ScaleStep = (typeof SCALE_STEPS)[number]

/** The editor's own themes, by what its settings call them */
export const EDITOR_THEMES = ['dark', 'light', 'classic', 'orange'] as const
/**
 * One of the editor's own themes, by the name its settings call it
 *
 * @beta
 */
export type EditorTheme = (typeof EDITOR_THEMES)[number]

/**
 * What drawing the editor's view costs, as a game's quality says it (`QualityKnobs`): the sun's shadows, the part of the
 * screen's pixels drawn, and how edges are smoothed (MSAA from when the editor opens again: it is asked as the engine is made)
 *
 * @beta
 */
export type EditorGraphics = Pick<QualityKnobs, 'shadows' | 'renderScale' | 'antialias' | 'lights' | 'glow' | 'picture' | 'occlusion'>

const graphicsOf = (preset: QualityPreset): EditorGraphics => {
	const { shadows, renderScale, antialias, lights, glow, picture, occlusion } = PRESETS[preset]
	return { shadows, renderScale, antialias, lights, glow, picture, occlusion }
}

/**
 * The preset the graphics are, as a game's are named, or `custom` where they are set apart from every one
 *
 * @beta
 */
export function graphicsPreset(graphics: EditorGraphics): QualityPreset | 'custom' {
	return (
		QUALITY_PRESETS.find((name) => {
			const preset = graphicsOf(name)
			return (
				preset.shadows === graphics.shadows &&
				preset.renderScale === graphics.renderScale &&
				preset.antialias === graphics.antialias &&
				preset.lights === graphics.lights &&
				preset.glow === graphics.glow &&
				preset.picture === graphics.picture &&
				preset.occlusion === graphics.occlusion
			)
		}) ?? 'custom'
	)
}

/**
 * The graphics of a preset
 *
 * @beta
 */
export const presetGraphics = graphicsOf

export const DEFAULT_PREFS: EditorPrefs = {
	inspectorOnSelect: true,
	historySteps: HISTORY_LIMIT,
	cameraSpeed: 1,
	uiScale: 1,
	hierarchySort: 'map',
	graphics: graphicsOf('high'),
	maxFps: 0,
	frameBudget: 6,
	minimap: true,
	minimapCorner: 'right',
	viewCube: true,
	hoverOutline: true,
	selectionOutline: true,
	animateUnits: false,
	mergeScenery: true,
	fullDetail: false,
	theme: 'dark',
	grid: 0.5,
	angleStep: 15,
	scaleStep: 0.1,
	snapByDefault: false,
	whenIdle: 'full',
	draftEvery: 20,
	clearUnderBrush: false
}

/**
 * The camera's speeds the settings offer, times as it is made (`EditorPrefs.cameraSpeed`)
 *
 * @beta
 */
export const CAMERA_SPEEDS = [0.5, 0.75, 1, 1.5, 2] as const

/**
 * The sizes of the editor's interface the settings offer, times as made (`EditorPrefs.uiScale`)
 *
 * @beta
 */
export const UI_SCALES = [0.8, 0.9, 1, 1.1, 1.25, 1.4] as const

/**
 * The orders the Hierarchy lists each kind's things in (`EditorPrefs.hierarchySort`): as the map has them (the order
 * they were put down in), by name (what each row says, numbers in their order), by type (then name), by owner (the
 * map's players in their order, then neutral and the creeps; then name)
 *
 * @beta
 */
export type HierarchySort = 'map' | 'name' | 'type' | 'owner'

/**
 * The Hierarchy's orders, as its menu lists them (`HierarchySort`)
 *
 * @beta
 */
export const HIERARCHY_SORTS: readonly HierarchySort[] = ['map', 'name', 'type', 'owner']

/**
 * The frame budgets the settings offer, in milliseconds (`EditorPrefs.frameBudget`): 0 for no limit
 *
 * @beta
 */
export const FRAME_BUDGETS = [0, 2, 4, 6, 8, 12, 16] as const

/** The least and the most steps the history can be set to keep */
export const HISTORY_STEPS = { min: 10, max: 5000 }

const D = DEFAULT_PREFS
const flag = (fallback: boolean) => orElse(bool, fallback)
/** A size of the Model view in pixels, from 80 to 4000; none for what is not a number */
const pixels = orElse<number | undefined>(within(80, 4000, true), undefined)

/** The settings' shape: each field what it can be, and as at first where it is not */
const PREFS: Check<EditorPrefs> = orElse(
	object({
		inspectorOnSelect: flag(D.inspectorOnSelect),
		historySteps: orElse(within(HISTORY_STEPS.min, HISTORY_STEPS.max, true), D.historySteps),
		cameraSpeed: orElse(within(CAMERA_SPEEDS[0], CAMERA_SPEEDS.at(-1)!), D.cameraSpeed),
		uiScale: orElse(within(UI_SCALES[0], UI_SCALES.at(-1)!), D.uiScale),
		hierarchySort: orElse(oneOf(...HIERARCHY_SORTS), D.hierarchySort),
		graphics: orElse(
			object({
				shadows: orElse(oneOf('off', 'low', 'medium', 'high'), D.graphics.shadows),
				renderScale: orElse(within(0.25, 1), D.graphics.renderScale),
				antialias: orElse(oneOf(...ANTIALIAS), D.graphics.antialias),
				lights: orElse(oneOf('off', 'low', 'high'), D.graphics.lights),
				glow: orElse(oneOf('off', 'low', 'high'), D.graphics.glow),
				picture: orElse(oneOf('off', 'on'), D.graphics.picture),
				occlusion: orElse(oneOf('off', 'low', 'high'), D.graphics.occlusion)
			}),
			D.graphics
		),
		// 0, or what is not above it, is no cap
		maxFps: orElse((value, path) => {
			const fps = number(value, path)
			return fps > 0 ? Math.min(Math.round(fps), 1000) : 0
		}, D.maxFps),
		frameBudget: orElse(within(0, 100), D.frameBudget),
		minimap: flag(D.minimap),
		minimapCorner: orElse(oneOf('left', 'right'), D.minimapCorner),
		viewCube: flag(D.viewCube),
		hoverOutline: flag(D.hoverOutline),
		selectionOutline: flag(D.selectionOutline),
		animateUnits: flag(D.animateUnits),
		mergeScenery: flag(D.mergeScenery),
		fullDetail: flag(D.fullDetail),
		// a game's theme is kept too: the editor that has it shows it
		theme: orElse((value, path) => {
			const theme = text(value, path)
			return theme && theme.length <= 64 ? theme : D.theme
		}, D.theme),
		grid: orElse(oneOf(...GRID_STEPS), D.grid),
		angleStep: orElse(oneOf(...ANGLE_STEPS), D.angleStep),
		scaleStep: orElse(oneOf(...SCALE_STEPS), D.scaleStep),
		snapByDefault: flag(D.snapByDefault),
		modelView: orElse<EditorPrefs['modelView']>((value, path) => {
			const size = object({ width: pixels, height: pixels })(value, path)
			return size.width === undefined && size.height === undefined ? undefined : { width: size.width, height: size.height }
		}, undefined),
		paletteOrder: orElse<EditorPrefs['paletteOrder']>((value, path) => {
			const orders = recordOf(listOf(text, 200))(value, path)
			return Object.keys(orders).length ? orders : undefined
		}, undefined),
		whenIdle: orElse(oneOf('full', 'slow', 'stop'), D.whenIdle),
		brushes: orElse<EditorPrefs['brushes']>((value, path) => {
			const preset = object({
				name: text,
				kind: text,
				size: within(0.5, 1024),
				strength: within(0, 100),
				softness: orElse(within(0, 1), 1),
				shape: orElse(oneOf('round', 'square'), 'round')
			})
			const kept = listOf(preset, 100)(value, path).filter((each) => !!each.name.trim() && !!each.kind)
			return kept.length ? kept : undefined
		}, undefined),
		draftEvery: orElse(oneOf(...DRAFT_EVERY), D.draftEvery),
		clearUnderBrush: flag(D.clearUnderBrush)
	}),
	D
)

const PREFS_KEPT = keptRecord('editor-prefs', PREFS, () => ({ ...DEFAULT_PREFS }), 'the settings')

/** What a kept record says, as far as it can be read: the rest as when nothing was said */
export const parsePrefs = (text: string | null): EditorPrefs => PREFS_KEPT.parse(text)

/** The editor's settings as they were kept in its app's storage (`runtime.storage`) */
export const readPrefs = (storage: KeptStorage): EditorPrefs => PREFS_KEPT.read(storage)

export const keepPrefs = (prefs: EditorPrefs, storage: KeptStorage): void => PREFS_KEPT.write(prefs, storage)

/** The keys the one who uses the editor gave its actions (`editor.keys`), by action: the lists of what reads as a key */
const KEYS_KEPT = keptRecord<KeptBindings | undefined>('editor-keys', recordOf(listOf(text)), () => undefined, 'the keys')

/** The keys the one who uses the editor gave its actions (`editor.keys`), as they were kept in the browser: none where nothing was */
export const readKeys = (storage: KeptStorage): KeptBindings | undefined => KEYS_KEPT.read(storage)

export const keepKeys = (kept: KeptBindings, storage: KeptStorage): void => KEYS_KEPT.write(kept, storage)
