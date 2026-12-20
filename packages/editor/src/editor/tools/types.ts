import type { EditorChanges } from '#editor/editor/changes'
import type { EditorPrefs } from '#editor/editor/prefs'
import type { AreaShape, MapFieldDef, MapThing, PlayerId, Registry, Vec2 } from '@v12-engine/engine'
import type { ActionDef, BindingLike } from '@v12-engine/client'
import type { Own } from '@v12-engine/client'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { EditorScreen } from '#editor/editor/parts/screen'
import type { EditorSelection } from '#editor/editor/parts/selection'
import type { EditorClipboard } from '#editor/editor/parts/clipboard'
import type { EditorRecentTiles } from '#editor/editor/parts/recent'
import type { EditorSounds } from '#editor/editor/parts/sounds'
import type { BrushTool, MapEditor } from '#editor/editor/MapEditor'

import type { EditorResult } from '#editor/editor/result'
import type { EditorFoliageStyles } from '#editor/editor/foliageStyles'
import type { ToolState } from '#editor/editor/toolState'
import type { EditorLiteStage } from '#editor/lite/parts'

/**
 * Which tool is picked, and with what
 *
 * @beta
 */
export type EditorTool =
	| { kind: 'select' }
	| { kind: 'place'; type: string; owner: PlayerId }
	| { kind: 'camp'; units: string[] }
	| { kind: 'start'; player: PlayerId }
	| { kind: 'brush'; brush: BrushTool }
	/** Regions of the map: new ones get this shape */
	| { kind: 'region'; shape: AreaShape['kind']; cinematic?: string }
	/** Areas of the map that are no region (`AreaFor`): mist in places. Drawn, picked, moved and resized as regions are */
	| { kind: 'area'; shape: AreaShape['kind']; for: AreaFor }
	/** Points the rules know by name */
	| { kind: 'point' }
	/** Lights standing on the map (`MapLightSource`): new ones are put down as the last one set */
	| { kind: 'light' }
	/** Effects playing at places of the map (`MapFx`): new ones play what the last one set does */
	| { kind: 'effect' }
	/** Paths the rules know by name */
	| { kind: 'path' }
	/** Sounds that keep playing at places of the map: new ones play this */
	| { kind: 'sound'; sound: string }
	/** Waterfalls put down by hand (`MapWaterfall`): new ones face the way `[` and `]` turned the next one */
	| { kind: 'waterfall' }
	/**
	 * Marks laid on the ground (`MapDecal`): new ones are of this look, a decal look of the game's by its id
	 * (`GameView.ground.decals`) or a picture by its path in `textures/`, as big as the look says
	 */
	| { kind: 'decal'; look: string }
	/** Scenery: new doodads are of this model, by its path in `models/` */
	| { kind: 'doodad'; model: string }
	/** A tool of the game's own (`GameToolDef`), by its id */
	| { kind: 'custom'; id: string }
	/** Measures between two clicks: straight, and on foot */
	| { kind: 'measure' }
	/** A prefab of the game's, put down where it is clicked, by its name */
	| { kind: 'prefab'; name: string }
	/** A thing of a kind of the game's own (`MapKindDef`), put down where it is clicked, by the kind's id */
	| { kind: 'thing'; thing: string }
	/**
	 * Cells of a layer of grass or bushes picked to change together (`editor.styles.selection`): by a rectangle, a circle
	 * or a polygon, the patch under the pointer (`wand`, of its style or of `any`), or every cell of the style under it
	 * (`style`). Shift adds, Alt takes away
	 */
	| { kind: 'patch'; layer: string; shape: PatchShape; any?: boolean }

/**
 * How the Patch tool picks cells: a rectangle, a circle or a polygon marked out, the patch under the pointer (`wand`),
 * or every cell of the style under it (`style`)
 *
 * @beta
 */
export type PatchShape = 'rect' | 'circle' | 'polygon' | 'wand' | 'style'

/**
 * What an area drawn with the area tool is for, besides a region of the map: mist in places (`MapMist.areas`), weather
 * in places (`MapWeather.areas`), patches of the cloud layer (`MapCloudLayer.patches`), zones of the picture
 * (`MapEnvironment.pictureZones`). Every kind is `AreaRef`: a shape of its own, or a region by name
 *
 * @beta
 */
export type AreaFor = 'mist' | 'weather' | 'clouds' | 'picture'

/**
 * The collection of the places an area tool marks out (`AreaFor`): the mist's, the weather's, the cloud layer's, the picture's
 *
 * @beta
 */
export type AreaKind = 'mistAreas' | 'weatherAreas' | 'cloudPatches' | 'pictureZones'

/**
 * The collection of each kind of area the area tool marks out
 *
 * @internal
 */
export const AREA_KINDS: Readonly<Record<AreaFor, AreaKind>> = {
	mist: 'mistAreas',
	weather: 'weatherAreas',
	clouds: 'cloudPatches',
	picture: 'pictureZones'
}

/**
 * The handles on the selection: none, arrows to move it, a ring to turn it, a cube to resize it
 *
 * @beta
 */
export type GizmoMode = 'none' | 'move' | 'turn' | 'size'

export interface GizmoOptions {
	mode: GizmoMode
	/** The handles go in steps: half a cell, 15 degrees, a tenth of the size */
	snap: boolean
	/** The arrows point the way a single selected object faces, not along the map */
	local: boolean
}

/** A point of the map, or a path and maybe one of its points, picked with their tools */
export type PickedMarker = { point: number; path?: undefined } | { path: number; vertex?: number; point?: undefined }

/**
 * Where the pointer is: on the canvas, and on the ground under it when it is over the map
 *
 * @beta
 */
export interface ToolPointer {
	/** The pointer's x on the canvas, in pixels */
	x: number
	/** The pointer's y on the canvas, in pixels */
	y: number
	/** The point of the ground under the pointer; none when it is not over the map */
	ground: Vec2 | null
	/** Shift held */
	shift: boolean
	/** Alt held: a part of a prefab's instance picked alone, not the instance */
	alt?: boolean
	/** Ctrl (or ⌘) held: what is put down snaps the other way round from the handles' setting */
	ctrl?: boolean
	/** The lasso's button pressed (`select.lasso`, Alt+Shift and the left one): the select tool draws a lasso, not a box */
	lasso?: boolean
}

/**
 * What a click on the map does while it is picked: selecting, putting things down, a brush. The editor has one of
 * each kind, hands the picked one the main button, the keys nothing else took, and every frame, and knows nothing
 * of what it does with them. A tool changes the map through the `MapEditor` only, so that everything it does can be
 * undone
 *
 * @beta
 */
export interface Tool {
	/** What the pointer looks like over the map */
	readonly cursor: 'arrow' | 'target'
	/** In the middle of something: a drag, a stroke. The pointer is the tool's until it ends */
	readonly busy?: boolean
	/** The main button went down */
	pointerDown?(pointer: ToolPointer): void
	/** The pointer moved, whether or not the button is down */
	pointerMove?(pointer: ToolPointer): void
	/** The main button was let go */
	pointerUp?(pointer: ToolPointer): void
	/**
	 * A key that is none of the editor's actions (`editor.keys`), nor one of this tool's own (`GameToolDef.actions`, which
	 * are asked first and are the way to give a tool keys the user can see and move). True when the tool took it
	 */
	key?(event: KeyboardEvent): boolean
	/**
	 * Every frame, with the ground under the pointer and the seconds since the last one: what goes on while the
	 * button is held, and what the tool shows. Returns where it is changing the ground just now, if it is
	 */
	frame?(ground: Vec2 | null, dt: number): { point: Vec2; radius: number } | void
	/**
	 * Stops: the pointer was taken away, Escape, undo, another tool was picked. What was in the middle of being
	 * done is put back, and what the tool shows is taken away
	 */
	cancel?(): void
	/** Escape, when nothing is in the middle of being done: true when the tool took it, to let go of what it picked */
	escape?(): boolean
	/** The editor is closed: what the tool made in the scene goes with it */
	dispose?(): void
}

/**
 * What the editor is to a tool
 *
 * @beta
 */
export interface ToolHost {
	/** The map's editor, through which a tool changes the map as steps that can be undone */
	readonly doc: MapEditor
	/** The game's types, which a tool looks units and other things up in */
	readonly registry: Registry
	/** The editor's stage: what makes the handles on the selection @beta */
	readonly stage: Pick<EditorLiteStage, 'gizmo'>
	/** What is under a point of the view, and what a tool shows over the map while it works: a box, a brush, a ghost, a draft */
	readonly screen: EditorScreen
	/** What is selected, and selecting: the sets by kind (`ids`), a region, light, effect, area, point or path alone, nothing */
	readonly selection: EditorSelection
	/** The game's prefabs: as saved (`prefab`, `prefabFile`), put down as an instance (`placePrefab`), an instance selected */
	readonly clipboard: EditorClipboard
	/** The tool picked and what it works with: the brush, the facing, the handles, what the picking tools picked… */
	readonly tool: ToolState
	/** What the one who uses the editor set it to: what snapping steps by (`grid`, `angleStep`, `scaleStep`) */
	readonly prefs: EditorPrefs
	/** The tiles painted with last (`EditorRecentTiles`): a stroke of paint or fill notes its tile there */
	readonly recentTiles?: Pick<EditorRecentTiles, 'used'>
	/** How the game's sounds are played (`EditorSounds.defs`): a sound put down on the map starts at its reach and volume */
	readonly sounds?: Pick<EditorSounds, 'defs'>
	/**
	 * The styles of the layers of grass and bushes, and the cells the Patch tool picks (`EditorFoliageStyles`); which
	 * layers are grass and bushes, for a brush that clears them
	 */
	readonly styles?: Pick<EditorFoliageStyles, 'select' | 'selection' | 'clearSelection' | 'layers' | 'isFoliage'>
	/** Picks a tool in place of the one picked now */
	setTool(tool: EditorTool): void
	/** Tells the user something, in the status line */
	say(text: string): void
	/** Says why an operation was refused, in the status line, and gives it back (`EditorClient.said`) */
	said<T>(result: EditorResult<T>): EditorResult<T>
	/**
	 * After the map changed: it has changes to save, and is shown as it is now. `settled` says an operation just ended
	 * or was cancelled: if it left no step in the history, nothing changed (a stroke that did nothing)
	 */
	changed(settled?: boolean): void
	/** What of the editor changed, said by the tools as they change it (the brush, the facing, the measure) */
	readonly changes: EditorChanges
	/** Turns the selection by `turn` radians, sets its facing to `facing` and scales it by `scale`, each for those given */
	transformSelection(change: { facing?: number; turn?: number; scale?: number }): void
	/**
	 * Puts a thing of a kind of the game's own down at a place, as its kind says a new one is (`MapKindDef.create`), and
	 * again where the map's symmetry says: one step, the new ones selected. None when the kind refuses the place
	 */
	placeThing(kind: string, at: Vec2): MapThing[]
}

/**
 * A tool of a game's own, next to the editor's (`EditorScene.tools`): lanes for a MOBA, the spawn of a wave. Made once
 * with the editor, and handed the pointer and the keys while it is picked. It changes the map through `host.editor`
 * only, so that what it does undoes like the rest
 *
 * @beta
 */
export interface GameToolDef {
	/** The tool's id, unique among the game's tools */
	id: string
	/** What its button says, and a line more for the pointer resting on it */
	name: string
	/** A line more for the pointer resting on its button */
	hint?: string
	/** Its icon on the strip of tools, by name in the editor's table of icons (`EditorOptions.icons`). A wrench when left out */
	icon?: string
	/**
	 * The key that picks it, by its place on the keyboard (`'KeyO'`, or `'O'`, `'Shift+R'`): on its icon's tooltip and in
	 * the list of every key, where the one who uses the editor can put it elsewhere (the action `tool.custom.<id>`). No
	 * key when left out
	 */
	key?: BindingLike
	/**
	 * Keys of its own: actions that count while it is picked, asked before the editor's (so it can take any key then),
	 * listed with the editor's keys under the heading each says (`group`) and the user's to move. `run` is handed the
	 * editor
	 */
	actions?: ActionDef<EditorClient>[]
	/**
	 * What it can be set to, on the bar over the scene while it is picked: fields as a game's own on a map are (a
	 * number, words, a toggle, one of a few, a unit type…), drawn by the editor and kept by it while it is open. The
	 * tool reads them (`host.tool.optionsOf(id)`), code sets them (`editor.tool.setOption`)
	 */
	options?: ToolOptionDef[]
	/**
	 * A piece of the game's own on that bar, after its options: a component, or an element it draws into (`mount`),
	 * given the editor
	 */
	panel?: Own<{ client: EditorClient }>
	/** Makes the tool once the editor is there, given what the editor is to a tool */
	make(host: ToolHost): Tool
}

/**
 * Something a tool of a game's own can be set to (`GameToolDef.options`): a field, as a game's own on a map
 * (`MapFieldDef`), of the tool
 *
 * @beta
 */
export type ToolOptionDef = Omit<MapFieldDef, 'for'>

/** What was measured between two places (the measure tool) */
export interface Measurement {
	from: Vec2
	to?: Vec2
	/** The way on foot, when there is one: its length and the points it goes through */
	walk?: { length: number; points: Vec2[] }
	/** Whether a way on foot was looked for and there is none */
	noWay?: boolean
}
