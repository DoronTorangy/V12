/**
 * `@v12-engine/editor`: the map editor of a game. `openEditor` puts it on a page; the rest is what a game brings to
 * it (tools and panels of its own), and its parts for a page that puts it together another way.
 *
 * Apart from `@v12-engine/client`, so that a game that ships without an editor ships without its code
 */
export type { OpenedEditor, OpenEditorOptions } from './ui/open'
export { openEditor } from './ui/open'
export type { EditorAppProps, PlayHereContext } from './ui/EditorApp'
export { EditorApp } from './ui/lazyEditor'
export { editorScene, type EditorSceneDef } from './ui/editorScene'
/** The dock as state (`editor.dock`), and what draws it is asked (`DockHost`): drawn by the editor's own, or a test's */
export { DOCK_SIZES, type DockClient, type DockHost, DockModel } from './editor/dock'
export {
	type ConflictChoice,
	type EditorShell,
	headlessShell,
	type ShellDialogArgs,
	type ShellDialogId,
	type ShellDialogs,
	ShellState
} from './editor/shell'
export type {
	DockPanelState,
	EditorDock,
	EditorMenuItem,
	EditorOptions,
	EditorSceneInfo,
	EditorSetup,
	EditorThemeDef,
	EditorTool,
	InspectedModel,
	Inspected,
	OutlineGroup
} from './editor/EditorClient'
export { type ContentHost, typePicture } from './editor/content'
/**
 * Prefabs with a source: a prefab's file (`PrefabFile`, a copy of what was selected with a name and a version), an
 * instance of one on a map (`PrefabInstance`, kept in what the editor keeps with the map, `EditorMapData.prefabs`, its parts the map's own
 * things), where it stands (`PrefabPose`), and a file read (`readPrefabFile`: the first files were a bare copy)
 */
export { type PrefabFile, type PrefabGround, type PrefabInstance, type PrefabParts, type PrefabPose, readPrefabFile } from './editor/MapEditor'
/**
 * Prefabs inside prefabs and variants (EQ18): a file's prefabs inside it (`NestedPrefab`) and a variant's source
 * (`PrefabVariant`, its `PrefabOverrides`), read through as a file is placed (`resolvePrefab`, `resolvePrefabs`), what
 * one is made of (`prefabsWithin`), what a copy sets apart from its source (`overridesOf`, `overridden`), whether an
 * instance is behind (`prefabBehind`), and what is wrong with the files (`prefabFileProblems`)
 */
export {
	type NestedPrefab,
	overridden,
	overridesOf,
	ownParts,
	prefabBehind,
	prefabFileProblems,
	type PrefabOverrides,
	prefabsWithin,
	type PrefabVariant,
	resolvePrefab,
	resolvePrefabs
} from './editor/map/prefabs'
export type { PrefabEvent } from './editor/bus'
/**
 * One index of every file the editor knows (`editor.assetIndex`): each as an `Asset` with its place, kind, tags and
 * credit, where it is used (`usesOf`, `AssetUse`), which are used by nothing (`orphans`), the tags written
 */
export { type Asset, type AssetIndexSource, type AssetPlace, type AssetUse, AssetIndex, assetId, kindOfPath } from './editor/assets/index'
/**
 * What the Assets panel works out with no screen: the tree of places and folders (`assetTree`), the filters and their
 * ranking (`filterAssets`), the selection as Shift and Ctrl make it (`selectWith`), the keys that walk the grid
 * (`nextInGrid`), the budgets a file is heavy over (`BUDGET`), and what dragged files say of themselves (`ASSET_DRAG_TYPE`)
 */
export {
	ASSET_DRAG_TYPE,
	type AssetFilterContext,
	type AssetFilters,
	type AssetTreeNode,
	assetTree,
	BUDGET,
	filterAssets,
	inCategory,
	isLarge,
	isRecent,
	KINDS,
	type ModelFacts,
	nameOf,
	nextInGrid,
	NO_CATEGORY,
	PLACE_LABELS,
	type SelectMods,
	selectWith,
	sizeOf,
	srcOf,
	tagsFrom
} from './editor/assets/panel'
/**
 * The editor's own with a map (`editor.editorState`, `EditorState`): things hidden or locked by id, the groups of the
 * Hierarchy (`EditorGroup`), the selections kept by name (`EditorSelectionSet`), what is isolated; kept in the map's editor table (`GameMap.editor`, `EditorMapData`: `editorDataOf`,
 * `writeEditorData`), which the engine's `withoutEditor` takes away for a game; one key for a thing of the map (`targetKey`, `targetFromKey`)
 */
export {
	editorDataOf,
	type EditorGroup,
	type EditorMapData,
	type EditorSelectionSet,
	EditorState,
	targetFromKey,
	targetKey,
	writeEditorData
} from './editor/map/editorData'
/**
 * The selection searched by fields (EQ4): `owner:2 type:footman tag:ranged kind:building name:gate`, as the Hierarchy's
 * search and `editor.selection.where` and `selectWhere` read it (`parseSelectionQuery`, `SelectionQuery`)
 */
export { parseSelectionQuery, SELECTION_QUERY_FIELDS, type SelectionQuery, type SelectionQueryField } from './editor/selectionQuery'
/**
 * The Inspector's values copied and pasted (EQ6): what the things selected have alike (`CopiedValues`,
 * `editor.clipboard.copyValues`, `pasteValues`), and the map's fields with a dot back to a new map's
 * (`RESETTABLE_MAP_FIELDS`, `editor.resetMapField`)
 */
export { type CopiedValues, RESETTABLE_MAP_FIELDS } from './editor/inspectorValues'
/**
 * Find references (`editor.find`, `showReferences`) and Replace with (`editor.replaceWith`, `askReplace`): what a reference
 * is (`Reference`), where one is named (`ReferenceUse`, `findReferences`), one from words typed (`referenceFromWords`)
 * or from a selected thing (`referenceOf`), what it is called (`referenceLabel`), and what its uses select
 */
export {
	findReferences,
	type Reference,
	referenceFromWords,
	referenceKey,
	referenceLabel,
	referenceOf,
	type ReferenceSource,
	referenceTargets,
	type ReferenceUse,
	sameReference
} from './editor/references'
/** A prefab's picture, drawn from its contents as a plan from above (an SVG `data:` address), for a panel that lists prefabs */
export { PREFAB_PICTURE, prefabPicture } from './editor/prefabPicture'
/**
 * What the Content drawer lists: every unit type, doodad, prefab and file the editor can put down (`contentOf`,
 * `filesOf`, `ContentItem`), found as words are typed (`filterContent`), what is used on the map now (`usedNow`), and the
 * drawer's own settings (`ContentPrefs`)
 *
 * @beta
 */
export * as editorContent from './editor/content'
/**
 * The Place panel's pieces, for a panel that puts things down too: what a drag of a thing to put down carries
 * (`DRAG_TYPE`: the tool that puts it down, as JSON; dropped in the scene, it is put down there), whose it is
 * (`OwnerSelect`), each with a turn and a size of its own (`RandomTurn`), and the picture of a thing (`Thumb`)
 */
export { DRAG_TYPE, OwnerSelect, RandomTurn } from './ui/PlacePanel'
export { Thumb } from './ui/Thumb'
/** How a model is set up (its size, its turn, where it stands), as the Content drawer opens it for a model file */
export { ModelSetup } from './ui/ModelSetup'
/** A ground of the map's, made or changed in the editor's dialog for it (`editGround`), and how one is drawn as a swatch (`groundCss`) */
export { editGround, groundCss } from './ui/GroundEditor'
/** The game's measures of the map (`MapEditorDef.measure`: how long the road is), as Map settings shows them */
export { MeasuresSection } from './ui/Measures'
/**
 * The map's look as settings, as the Look panel edits them: its store (`LookStore`), the settings of the mist's,
 * weather's, clouds' and the picture zones' places, by kind and id (`areaSettings`), the picture's own over a target
 * (`pictureSettings`, `PictureTarget`), colours as words (`toHex`, `fromHex`)
 *
 * @beta
 */
export * as lookSettings from './editor/lookSettings'
export type { SettingDef } from '@v12-engine/client'
export type { SettingsLike } from '@v12-engine/client'
/** Where the sun is, by default: how far around and how high, in degrees */
export { SUN_AROUND, SUN_UP } from '@v12-engine/client/lite-views'
export { nearestEnvironment } from '@v12-engine/client'
/**
 * A ground pictured for a swatch (`patternPicture`, `groundPicture`, `mixPicture`), repeated as the ground does
 * (`GROUND_REPEAT`). Its pictures as patterns are the client's (`groundTextures` of `@v12-engine/client/ground`)
 *
 * @beta
 */
export { GROUND_REPEAT } from '@v12-engine/client/common'
export { patternPicture } from './editor/patternPicture'
export { groundPicture, type GroundPictureHost, mixPicture } from './editor/mixPicture'
export type { Rgb } from '@v12-engine/client'
/** What is shown a moment after it goes, for a dialog to go out as it goes (`Lingering`), and a dialog opened as another goes (`overLeaving`) */
export { Lingering, overLeaving } from './ui/Lingering'
/** What the Data panel calls each kind of the game's definitions (units, abilities, upgrades...) */
export { DATA_KIND_NAMES, type DataSection, fieldWords } from './editor/data'
export {
	bushEntryOf,
	CellSelection,
	countValues,
	EditorFoliageStyles,
	type FoliageStylesHost,
	type GameStyleFiles,
	type SelectHow,
	STYLE_LIMIT,
	styleColor,
	type StyleRow,
	type StyleTarget,
	withStyleLook
} from './editor/foliageStyles'
/** A look of grass and bushes as the Terrain panel's Grass and bushes fold sets it, field by field, by its groups; its presets */
export {
	FOLIAGE_PRESETS,
	FOLIAGE_PRESETS_FILE,
	type FoliagePresets,
	LOOK_TAKES,
	lookAt,
	lookEntryOf,
	type LookPath,
	lookToCopy,
	randomLook,
	randomLookSeed,
	readFoliagePresets,
	regrouped,
	setMapBushes,
	withLook,
	withLookField,
	withLookOver
} from './editor/foliageLook'
/** The Model view's Attack tab, worked out: the swing at a speed, the markers, From the clip, the looks it writes (items-and-spells plan, phase 9) */
export {
	damagePointAt,
	recoveryAt,
	shotAt,
	type SwingInput,
	type SwingPlan,
	swingPlan,
	timelineLength,
	timingFromClip,
	withAttackLook,
	withCastLook
} from './editor/attackModel'
/** The default sets, tags and callings in Data, worked out (items-and-spells plan, phase 9) */
export { dataChoiceOf, hasTags, rulesWithChoices, setDifference, type SetRow, setRows, type TagRow, tagRows } from './editor/dataSets'
/** The item tree, worked out: its columns, lines, prices and problems, and a part added or taken out (items-and-spells plan, phase 9) */
export {
	addPart,
	ITEM_TIER_ORDER,
	type ItemEdge,
	type ItemNode,
	type ItemTree,
	itemTree,
	type ItemTreeData,
	NO_TIER,
	partRefusal,
	removePart
} from './editor/itemTree'
/**
 * A stage of a model's own, as the Inspector's Model view and the Effects panel draw one: a model, lit, turned and
 * looked at on an engine of its own (`ModelStage`), with its figure (`STAGE_FIGURE`), its look (`StageLook`,
 * `PLAIN_LOOK`) and what drawing it costs (`DrawnCost`)
 *
 * @beta
 */
export type { BonePose, DrawnCost, ModelStage, StageLook } from './editor/ModelStage'
export { PLAIN_LOOK, STAGE_FIGURE } from './editor/stageValues'
/** The client's sums the editor reads (`clientSums()`): an effect's length, where a clip hits… */
export { clientSums, type ClientSums } from './editor/sides'
/** How the bushes of a layer of cells look (`cellLayers.json`), as a layer's Look in the Terrain panel writes it */
export { CELL_LAYERS_FILE, type CellLayerFileEntry, type CellLayersFile, readCellLayersFile } from '@v12-engine/client'
export { type FoliageLook, foliageLookOf } from '@v12-engine/client'
export type { CellLayerViewFactories, CellLayerViewFactory } from '@v12-engine/client'
export { pixelsCapOf } from '@v12-engine/client'
export { QUALITY_FILE, type QualityFile, type QualityFilePreset, readQualityFile } from '@v12-engine/client'
/**
 * The HUD over units, as the Unit HUD panel builds it (`hud.json`): its file (`HUD_FILE`, laid over the code), made
 * data (`plainHud`), a widget's kind, and a unit's HUD looked at alone on a stage (`HudPreview`)
 */
export { HUD_FILE, type HudFile, type HudFileEntry, hudText, plainHud, readHudFile, widgetKind } from '@v12-engine/client'
export { HudPreview } from './editor/hudPreview'
export { type MadeStage, makeModelStage, projectionOf, type StageMaking, type StageOwner } from './editor/modelStages'
export { HUD_PREVIEW_KNOBS, type HudPreviewKnobs } from './editor/stageValues'
export type { UnitHudDef, UnitHudPlate, UnitHudSource } from '@v12-engine/client'
/** The Unit HUD panel's model (design review D18): a unit's HUD as hud.json lays it over the code, its plates and widgets */
export {
	createUnitHudModel,
	HUD_DEFAULT,
	HUD_ORIGIN_WORDS,
	type HudOrigin,
	type HudPanelFile,
	type UnitHudModel,
	type UnitHudModelHost
} from './editor/unitHudModel'
/** A unit's HUD as data, its plates and widgets by path, and the fields of each kind of widget (indicators-plan U5) */
export {
	addPlate,
	addWidget,
	AUDIENCE_OPTIONS,
	branchIds,
	childrenOf,
	copyDef,
	type FieldSpec,
	getIn,
	moveWidget,
	NEW_WIDGETS,
	type PlacedWidget,
	type PlateKey,
	plateLabel,
	PLATE_TOKENS,
	plateOf,
	platesOf,
	removePlate,
	removeWidget,
	setIn,
	setPlateField,
	setWidgetField,
	type Widget,
	WIDGET_FIELDS,
	widgetAt,
	widgetLabel,
	type WidgetNode,
	widgetTree
} from './editor/unitHudPlates'
export { UnitHudKnobs } from './ui/UnitHudKnobs'
export { PlateFields, RuleFields } from './ui/UnitHudFields'
export { UnitHudPlates } from './ui/UnitHudPlates'
export { WidgetFields } from './ui/UnitHudWidgetFields'
/** The Words panel's model (design review D18): the game's floating words as floats.json lays them over its code */
export {
	createFloatsModel,
	FLOAT_ORIGIN_WORDS,
	floatKindName,
	type FloatOrigin,
	type FloatsModel,
	type FloatsModelHost,
	type FloatsPanelFile,
	PRESET_KINDS
} from './editor/floatsModel'
/** A float's def changed by path, its motions as a list, and what each kind of motion has to set (indicators-plan F5) */
export {
	addMotion,
	copyFloat,
	easePath,
	getAt,
	MOTION_FIELDS,
	type MotionField,
	motionKind,
	motionLabel,
	motionList,
	type MotionsAt,
	motionsAt,
	moveMotion,
	NEW_MOTIONS,
	putMotions,
	removeMotion,
	setAt,
	setMotionField
} from './editor/floatDefs'
export { LifeFields, MergeFields } from './ui/FloatsLife'
export { LookFields } from './ui/FloatsLook'
export { Motions } from './ui/FloatsMotions'
export { FloatColorRow, FloatNumberRow, FloatRow, FloatSelectRow, type SetField, FloatTextRow, FloatToggleRow } from './ui/FloatsRows'
export { FloatsStage } from './ui/FloatsStage'
/** The Inspector's selection panel's model (design review D18): what is selected on the map, and what is done with it */
export { createSelectionModel, type SelectedMarker, type SelectionModel, type SelectionModelHost } from './editor/selectionModel'
export { SelectionActions } from './ui/SelectionActions'
export { SelectionObject } from './ui/SelectionObject'
export { SelectionPanel } from './ui/SelectionPanel'
/** The Inspector with its pin (EDF7): kept on the things it was pinned to while others are picked */
export { InspectorPin, PinnedInspector } from './ui/PinnedInspector'
export type { EditorPin, PinHost } from './editor/parts/pin'
/** The view cube of the scene's corner (EDF7): its geometry, the faces, and the component */
export { cubeFaces, faceLookedFrom, VIEW_FACES, VIEW_FACE_LABELS, VIEW_FACE_YAW, type CubeFace, type ViewFace } from './editor/viewCube'
export { ViewCube } from './ui/ViewCube'
/**
 * The floating words, as the Words panel tunes them (`floats.json`): its file (`FLOATS_FILE`, laid over the code), a
 * def made data (`plainFloat`), the ready-made set, and words fired over a stand-in on a stage (`FloatPreview`)
 */
export { FLOATS_FILE, type FloatsFile, type FloatsFileEntry, floatsText, plainFloat, readFloatsFile } from '@v12-engine/client'
export { type FloatFire, FloatPreview } from './editor/floatPreview'
export { FLOAT_SAMPLES } from './editor/stageValues'
export { PRESET_FLOATS } from '@v12-engine/client'
export type { FloatRule, FloatSet } from '@v12-engine/client'
export type { FloatDef, FloatMerge, FloatMotion, FloatStyle } from '@v12-engine/client'
/**
 * The pings, as the Look panel's Pings fold tunes them (`pings.json`): its file (`PINGS_FILE`, laid over the code and
 * the wheel's), a def made data (`plainPing`), the ready-made kinds and the wheel's defaults
 */
export { PINGS_FILE, type PingsFile, type PingsFileEntry, type PingsFileWheel, pingsText, plainPing, readPingsFile } from '@v12-engine/client'
export { type PingDef, PRESET_PINGS } from '@v12-engine/client'
export { PING_WHEEL_DEFAULTS, type PingWheelLook } from '@v12-engine/client'
/** What each graphics preset is called */
export { PRESET_LABELS } from '@v12-engine/client'
export { PRESETS, QUALITY_PRESETS, type QualityKnobs, type QualityPreset } from '@v12-engine/client'
export { type Antialias, ANTIALIAS, ANTIALIAS_LABELS, antialiasOf } from '@v12-engine/client'
/** Whether the page is being developed */
export { isDev } from '@v12-engine/client'
/**
 * The Inspector's parts for a light and an effect placed on the map (`LightEditor`, `MapFxEditor`, `LightFields`),
 * for a panel of a game's that edits them too
 */
export { LightEditor } from './ui/MarkerPanels'
export { MapFxEditor } from './ui/MapEffectPanels'
export { LightFields } from './ui/LightFields'
/** What a model file is made of, as the Model view says it (`modelAnatomy`: its meshes, materials, textures, bones, clips) */
export { type AnatomyNode, type ModelAnatomy, modelAnatomy, type PrimitiveFacts } from '@v12-engine/client/common'
/** A model file read, its parts cut out as models of their own, as the Split dialog does it  */
export {
	cutOut,
	fileNameOf,
	isAnimationOnly,
	isModelFile,
	type ModelFileData,
	type ModelFormat,
	modelFiles,
	nodesOf,
	readModel,
	type Stood
} from './gltfFiles'
/** Clips of another model's file put on a model's bones, and the file of clips written (Model Setup's Import clips) */
export {
	type BoneMap,
	clipBones,
	clipNames,
	animationFileFacts,
	type AnimationFileFacts,
	animationFilePath,
	appliedLook,
	clipsFilePath,
	makeAnimationFile,
	emptyClipsFile,
	guessBones,
	makeClipsFile,
	MIXAMO_TO_KAYKIT,
	modelBones,
	RETARGET_PRESETS,
	type RetargetedClip,
	type RetargetOptions,
	readClip,
	retargetClips,
	type SkeletonBone,
	writeClipsFile
} from './retarget'
/** A clip's keys as data and what the Animation tab does to them (E2E plan AN2): what `ModelStage.clipOf` gives and `writeClipsFile` writes */
export {
	type ClipEase,
	clipFromPose,
	type ClipKey,
	clipLength,
	type ClipPath,
	type ClipPose,
	copyKeys,
	easeTracks,
	type KeyedClip,
	type KeyedTrack,
	clipKeyTimes,
	moveKeys,
	removeKeys,
	retimeClip,
	sampleClip,
	sampleTrack,
	setKey,
	trimClip,
	trimClipDef,
	withClipDef,
	withMark,
	withoutMark
} from './clipEdit'
/** What a model's file holds, read for a panel's details (`editor.screen.modelInfo`) */
export type { ModelInfo } from '@v12-engine/client/lite-views'
/** A category's id from what it is called, and whether a path is one the map's files take */
export { type AssetKind, categoryId } from '@v12-engine/client'
export { isPackPath } from '@v12-engine/client'
/** A model's levels of detail, as the Model view makes and shows them */
export { MADE_HERE } from '@v12-engine/client/lite-views'
export type { DetailLevel } from '@v12-engine/client'
export { isNone } from '@v12-engine/client'
/** How a type looks as it goes up, is hurt and dies, as the Inspector's Look tabs set it (`looks.json`), and their preview */
export type { ConstructionLook, ConstructionStage, DamagedStage, DeathDef, DeathFx, UnitLook } from '@v12-engine/client'
export { LOOKS_FILE, type LooksEntry } from '@v12-engine/client/looks-file'
/** What a game's files were laid over in its view (`laidFile`), as the panels that write them show the code's under them */
export { type LaidFile, laidFile, type ViewFile } from '@v12-engine/client'
/** A file of the game's as a panel edits it: read, watched, laid at once here and in a game played here, written as steps of the history */
export { type PanelFile, usePanelFile } from './ui/viewFile'
export type { ModelDef } from '@v12-engine/client'
export { ACTION_HEADINGS, type EditorAction, EDITOR_ACTIONS, EDITOR_PANELS, EDITOR_WHEN, type EditorPanelInfo } from './editor/actions'
/** The cheats of Play here (EQ1): what the Cheats panel picked, the game they are done on, the spawn tool and an item from it */
export { armSpawn, CHEAT_SPEEDS, cheatsOf, giveCheatItem, type PlayCheats, playCheats, TEST_POINTS_FOLD } from './editor/cheats'
export {
	GrassBrush,
	type GrassBrushHost,
	type GrassBrushOption,
	grassBrushOptions,
	type GrassBrushPicked,
	grassLayersOf,
	playedWind,
	setPlayedWind
} from './editor/playGrass'
export {
	type FoliageMetric,
	foliageMetrics,
	type FoliageOverlay,
	type FoliageOverlayCounts,
	type FoliageOverlayLayer,
	foliageOverlayPixels,
	type FoliageOverlaySource,
	foliagePackLayers,
	GRASS_STATE_COLORS,
	hidingPatches,
	mapFoliageSource,
	PlayedFoliageOverlay,
	worldFoliageSource
} from './editor/foliageOverlays'
/** The test points of Play here and Play to (EQ2): a game saved into the map's files, played from; a moment run on to */
export {
	isMapFilePath,
	isTestPointPath,
	type PlayTo,
	playToHolds,
	playToWords,
	readTestPoint,
	testPointBytes,
	testPointName,
	testPointOf,
	testPointPath,
	testPointProblem,
	testPointsIn
} from './editor/testPoints'
export { mapPushCommands, type PushedMap } from './editor/mapPush'
export { isReplayPath, readReplayFile, replayBytes, replayName, replayPath, replaysIn } from './editor/mapReplays'
export type { EditorIcon } from './editor/icons'
export {
	type EditorPanel,
	type EditorPanelApis,
	type EditorPanelBadge,
	type EditorPanelDef,
	type EditorPanelProps,
	EditorPanels,
	type EditorPanelState,
	type PanelApi,
	type PanelFailure,
	type PanelClient,
	type PanelFilter,
	type PanelSearchEntry
} from './editor/panels'
export type { EditorShared, EditorSharedValues, SharedOptions } from './editor/shared'
export { isLitePanelScene, type LitePanelScene, type PanelDrawing, type PanelDrawOptions } from './editor/parts/panelScene'
export type { MapPick, MapPickDrag, MapPickOptions } from './editor/parts/pickRequests'
export type { PrefabModel } from './editor/parts/prefabGhost'
export type { PanelViewport, PanelViewportOptions } from './editor/parts/viewports'
export { browserFiles, type EditorFiles, EditorGameFiles, gameFilePath, projectFiles } from './editor/gameFiles'
export { EDITOR_CHANGE_KINDS, type EditorChangeKind, EditorChanges } from './editor/changes'
export {
	EditorBus,
	type EditorEventData,
	type EditorEventName,
	type EditorEvents,
	MAP_SECTIONS,
	type MapChange,
	mapChangeOf,
	type MapFileEvent,
	type MapSection,
	type PanelEvent,
	type PlayTick
} from './editor/bus'
export type {
	EditorDataKey,
	LayerChange,
	LayerName,
	LookField,
	MapField,
	MapRect,
	Operation,
	OperationHow,
	OwnStep,
	Patch,
	PatchKind,
	ValueChange,
	ValueKey
} from './editor/history'
export { EditorHistory, MAP_FIELDS, MapHistory, patchesOf } from './editor/history'
/**
 * How the editor's operations end (design review D16): what one made or why it did not (`EditorResult`, `done`,
 * `refused`, `whyOf`), said by `editor.said(result)` where the person asked; a mistake of the calling code is thrown
 * (`EditorError`)
 */
export { done, EditorError, type EditorResult, refused, whyOf } from './editor/result'
export {
	EditorInspector,
	type EditorSelected,
	INSPECTOR_SECTIONS,
	type InspectorSection,
	type InspectorRow,
	type InspectorSectionDef,
	type InspectorAction,
	type InspectorSectionProps,
	selectedCount,
	selectedKinds
} from './editor/inspector'
export { ContextMenus, type EditorMenuContext, type EditorMenuProvider, kindOfTarget } from './editor/contextMenus'
export { type DockMode, type DockSide, EditorLayouts, type EditorLayoutPreset, type KeptLayout, LAYOUT_PRESETS } from './editor/layout'
export { EditorKinds, type KindFieldDef, type KindShape, type MapKindDef, thingLabel, thingReach } from './editor/kinds'
export { type EditorMenu, type EditorMenuEntry, EditorMenus } from './editor/menus'
export type { BrushPreset, EditorGraphics, EditorPrefs, EditorTheme } from './editor/prefs'
export { CAMERA_SPEEDS, FRAME_BUDGETS, graphicsPreset, HIERARCHY_SORTS, type HierarchySort, presetGraphics, UI_SCALES } from './editor/prefs'
export { EditorIdle, IDLE_AFTER, IDLE_FPS, type IdleHost, WHEN_IDLE, type WhenIdle } from './editor/parts/idle'
export {
	EditorSearch,
	type FoundEntry,
	panelOwns,
	type SearchEntry,
	type SearchSource,
	SETTING_PLACES,
	searchEntries,
	splitPrefix
} from './editor/search'
export { EDITOR_ICONS, Icon } from './ui/icons'
/**
 * The pieces the editor's own panels are made of, for a game's panel that wants to look as they do: looks as classes
 * (`note`, `row`, `rowName`, `chip`, `title`, `control`...) and small helpers (`follow(editor, 'map', 'selection')`: the
 * editor, read again in Solid whenever those of its parts change; `typeName(editor, type)`)
 *
 * @beta
 */
export * as editorParts from './ui/shared'
/** The running world's things and the inspector of one, as the editor's Hierarchy and Inspector show them in Play here */
export { Entities as WorldEntities, Inspector as WorldInspector } from '@v12-engine/client/debug'
/**
 * The rows of fields the editor's own panels are made of (`NumberRow`, `ChoiceRow`, `TextRow`, `ToggleRow`, `SliderRow`,
 * `ColourRow`, `Fold`, `NameField`...), on the kit, for a game's panel that wants to look as they do
 *
 * @beta
 */
export * as editorRows from './ui/rows'
/**
 * Fields laid out and found, for the Inspector and any panel of a game's: fields of a kind side by side, two a line
 * (`FieldGroup`; a list's by their `group`: `GroupedFields`), and a search over a panel's rows (`SearchedFields` with
 * `panel.filter()`, or `FieldFilter` and `filterFields`): a row is found by its words where it is one of `editorRows`',
 * is drawn with `editorParts.row`, or is marked `data-field` / `data-row`
 */
export {
	FIELD_HOLDERS,
	FIELD_ROWS,
	FieldFilter,
	FieldFilterContext,
	FieldGroup,
	filterFields,
	GroupedFields,
	groupRuns,
	SearchedFields,
	useFieldFilter
} from './ui/fieldGroups'
/** What the Console drawer lists (the log, filtered and searched) and what the Metrics drawer draws (the frame's costs) */
export { LogConsole, type LogConsoleProps } from '@v12-engine/client/debug'
export { PerfList, type PerfListProps } from '@v12-engine/client/debug'
export type { Hitch, PerfSample, PhaseSample } from '@v12-engine/client'
/**
 * The Cinematic panel's edits of a cinematic, as plain functions of its data (`moveSelection`, `trimItem`, `paste`,
 * `splitAt`, `addMarker`, `addLane`...: each gives the new def and what is selected), what is in view (`itemsInView`), and the game's cinematics as files (`CinematicFiles`)
 *
 * @beta
 */
export * as cinematicEdits from './editor/cinematic'
/**
 * Templates and snippets of the Cinematic panel: the editor's templates (`SNIPPET_TEMPLATES`), a group of items put in
 * at a time (`insertSnippet`), what is selected as one (`snippetOf`), the game's as files (`SnippetFiles`)
 *
 * @beta
 */
export * as cinematicSnippets from './editor/cinematicSnippets'
/**
 * The script of a cinematic: every line of its dialog lanes in the order said (`scriptLines`), changed, put in and taken
 * out where they are (`setLine`, `addLineAfter`, `addLineAt`, `deleteLine`)
 *
 * @beta
 */
export * as cinematicScript from './editor/cinematicScript'
/**
 * A cinematic's lines as subtitles (`toSrt`, `toVtt`) and to translate (`localizationRows`, `toCsv`, `toMessages`), a
 * translation read back into them (`readTranslation`, `applyTranslation`), every line given a key (`keyLines`)
 *
 * @beta
 */
export * as cinematicSubtitles from './editor/cinematicSubtitles'
/**
 * The game's words in each of its languages as a table (campaign plan LO2): every key and name gathered with its source
 * (`gatherWords`), what a translation was made from (`sourceHash`), the table out to CSV and back (`wordsCsv`,
 * `readWordsCsv`); CSV itself (`writeCsv`, `readCsv`). `editor.languages` is the part that reads and writes them
 */
export {
	gatherWords,
	LANGUAGES_FOLDER,
	readWordsCsv,
	type ReadWordRow,
	sourceHash,
	type WordFrom,
	type WordRow,
	type WordsSources,
	type WordTable,
	type WordText,
	wordsCsv
} from './editor/languageWords'
export { readCsv, writeCsv } from './editor/csv'
/**
 * A camera move recorded: the samples a straight line already gives dropped (`simplifyTake`), the take put on a camera
 * lane in the place of its keys over the stretch (`putTake`)
 *
 * @beta
 */
export * as cinematicRecord from './editor/cinematicRecord'
export {
	type CinematicClipboard,
	type CinematicEdit,
	CinematicFiles,
	type CinematicSelection,
	type EditOptions,
	type ItemRef
} from './editor/cinematic'
/** What a cinematic is as data, and its lanes, as the Cinematic panel draws and edits them */
export {
	type CinematicDef,
	cinematicLength,
	isKey,
	type Clip,
	type Key,
	type LaneData,
	type LaneItem,
	type Marker,
	type ParamDef,
	type ParamSchema,
	readCinematic,
	trackToCinematic,
	writeCinematic
} from '@v12-engine/client'
export { type LaneDef, type LaneEditor, type LaneField, LaneRegistry } from '@v12-engine/client'
export { BUILT_IN_LANES } from '@v12-engine/client'
export { cameraPoseAt } from '@v12-engine/client'
export { EaseRegistry } from '@v12-engine/client'
/**
 * The camera's paths of a cinematic in the scene, as the Cinematic panel draws and drags them (`cameraPaths`, `grabAt`,
 * `moveKey`, `moveHandle`), and how they are drawn (`CameraPathLook`)
 *
 * @beta
 */
export * as cinematicPaths from './editor/cinematicPaths'
export type { CameraPathShape, PathGrab, PathKey } from './editor/cinematicPaths'
export type { CameraPathLook } from './editor/cinematicPathMeshes'
/**
 * The game's cinematics as the editor knows them all (`editor.cinematics`), what they name checked against the map
 * (`cinematicProblems`), and what the search finds of them (`cinematicSearch`)
 *
 * @beta
 */
export {
	CinematicCatalog,
	type CinematicCatalogHost,
	cinematicEntry,
	cinematicProblems,
	cinematicSearch,
	CINEMATIC_RULE,
	editorLanes,
	namesOf,
	readCinematicEntry
} from './editor/cinematicCatalog'
export type { CinematicNames } from '@v12-engine/client'
/** The Inspector of the Cinematic panel's selection, its ease picker by curves and its ref editor, for a game's panel too */
export { CinematicInspector, EaseField, RefEditor } from './ui/CinematicInspector'
export { AssetNameField, type AssetNameHost } from './ui/AssetNameField'
/**
 * The Cinematic panel's model and the pieces it is drawn by (design review D18): for a game's panel of its own on the
 * same cinematics, or one that draws the editor's model another way
 */
export {
	type CinematicInspection,
	type CinematicMenuItem,
	type CinematicModel,
	type CinematicModelHost,
	type CinematicModelOptions,
	type CinematicPreviewPlayer,
	createCinematicModel,
	type LaneFlag,
	type LaneRow,
	type TimelineBox
} from './editor/cinematicModel'
export { CinematicBar } from './ui/CinematicBar'
export { CinematicLanes } from './ui/CinematicLanes'
export { CinematicTimeline } from './ui/CinematicTimeline'
/** What the Cinematic panel makes beside its model for the one who writes a cinematic, and its tools in the bar */
export {
	createRecorder,
	createScript,
	createSnippets,
	createSubtitles,
	snippetEntry,
	snippetSearch,
	type SubtitleFiles,
	type SubtitleFormat,
	TAKE_EVERY
} from './editor/cinematicAuthoring'
export { CinematicScript } from './ui/CinematicScript'
export { type CinematicAuthoring, CinematicAuthoringTools } from './ui/CinematicAuthoring'
/** The Cinematic timeline's drag: the model as the kit's `Timeline` reads it, and where its edits go */
export { type CinematicItemsHost, cinematicItems } from './editor/timelineDrag'
/** The Assets panel's model (design review D18): the files of the index as the panel narrows, picks and changes them */
export {
	ASSET_FILE_TYPES,
	assetContentId,
	assetUrl,
	type AssetsModel,
	type AssetsModelHost,
	type AssetsView,
	createAssetsModel,
	isCompressible,
	isOwnAsset,
	isPictureAsset,
	isSoundAsset
} from './editor/assets/panelModel'
/**
 * A file of the Assets panel dropped on a field that takes one (ED10): what the drag says (`assetKindDragType`,
 * `draggedAssetKind`, `droppedAsset`), what a field keeps of the path (`assetFieldValue`), and the handlers that make a
 * row of a game's own panel a place to drop one (`assetDrop`)
 */
export { assetFieldValue, assetKindDragType, draggedAssetKind, droppedAsset } from './editor/assets/drop'
export { assetDrop } from './ui/assetDrop'
/**
 * A row of the Hierarchy dragged onto a field that takes a thing of the map (EDF7): what the drag says
 * (`outlineKindDragType`, `draggedOutlineHas`, `droppedOutline`) and the handlers that make a row of a game's own panel a
 * place to drop one (`outlineDrop`)
 */
export { draggedOutlineHas, droppedOutline, outlineKindDragType } from './editor/outlineDrop'
export { outlineDrop } from './ui/outlineDrop'
/** The Assets panel details' one stage (ED10): the model picked shown on it, one engine for the panel */
export { type AssetStage, type AssetStageLike, type AssetStageState, createAssetStage } from './editor/assets/assetStage'
/** The Assets panel's pieces (design review D18), each drawing its model: for a game's panel of its own on the same files */
export { AssetDetails } from './ui/AssetDetails'
export { AssetsGrid } from './ui/AssetsGrid'
export { AssetsImportBar } from './ui/AssetsImportBar'
export { AssetsMany } from './ui/AssetsMany'
export { type AssetsPage, AssetsToolbar } from './ui/AssetsToolbar'
export { AssetsTree } from './ui/AssetsTree'
/** The Effects panel's model (design review D18): the effect picked, as it plays on the panel's stage and is written to fx.json */
export {
	createFxModel,
	FX_ALONE,
	FX_ON_MODEL,
	FX_PART_KINDS,
	FX_PRESET,
	FX_QUALITIES,
	FX_ROUND,
	FX_SPEEDS,
	type FxModel,
	type FxModelHost,
	type FxOrigin,
	type FxPanelFile,
	fxPartKind,
	type FxQuality,
	fxKnob,
	setFxKnob
} from './editor/fxModel'
/** The Effects panel's starting points and Vary (FX3): a new effect from a template, and the same effect with its numbers moved by a seed */
export { FX_TEMPLATES, type FxTemplate, varyFx } from './editor/fxTemplates'
/** The Effects panel's curves and gradients (AU2): a field over a particle's life as keys, read and written back as short */
export {
	addCurveKey,
	addGradientStop,
	alphaOf,
	type CurveKey,
	curveAt,
	curveKeys,
	curveOf,
	curveRange,
	gradientAt,
	gradientCss,
	gradientOf,
	type GradientStop,
	gradientStops,
	hexOf,
	isCurve,
	isCurveField,
	isGradient,
	isGradientField,
	keyOverAt,
	moveOverKey,
	OVER_CHANNELS,
	OVER_FLAT,
	type OverChannel,
	type OverKey,
	overKeysOf,
	overOf,
	withAlpha
} from './editor/fxCurves'
/** The Effects panel's pieces (design review D18), each drawing its model: for a game's panel of its own on the same effects */
export { FxBar } from './ui/FxBar'
export { CurveEditor, GradientEditor } from './ui/FxCurves'
export { FxDetails } from './ui/FxDetails'
export { Knobs } from './ui/FxKnobs'
export { FxFields, PartBox } from './ui/FxParts'
export { FxTree } from './ui/FxTree'
export { FxStage } from './ui/FxStage'
export { FxTimeline } from './ui/FxTimeline'
/** The Pings fold's model (design review D18): the game's kinds of ping as pings.json lays over its code, and the wheel */
export { createPingsModel, PING_ORIGIN_WORDS, type PingOrigin, type PingsModel, type PingsModelHost, type PingsPanelFile } from './editor/pingsModel'
export { PingFields, PingMark } from './ui/PingFields'
/** The outliner's model (design review D18): the Hierarchy's tree of what is on the map, and what its rows do */
export {
	createOutlinerModel,
	OUTLINE_DRAG,
	type Outlined,
	outlinedTarget,
	type OutlineNode,
	type OutlinerModel,
	type OutlinerModelHost
} from './editor/outlinerModel'
export { OutlinerGroup, OutlinerItem, OutlinerRow } from './ui/OutlinerRows'
/** The Set up dialog's model (design review D18): a model file made what a unit type looks like, written into looks.json */
export {
	createModelSetupModel,
	guessClip,
	type ModelSetupHost,
	type ModelSetupModel,
	SETUP_ANIMATIONS,
	TEAM_GRID,
	USUAL_POINTS
} from './editor/modelSetupModel'
export { ModelSetupGlow, ModelSetupMeshes, ModelSetupTeam } from './ui/ModelSetupLooks'
export { ModelSetupBones, ModelSetupMotion, ModelSetupTiming } from './ui/ModelSetupMotion'
export { KeyframesTimeline } from './ui/KeyframesTimeline'
/** The Animation panel (E2E plan AN4): a model's clips as keys on its timeline, on a stage of its own, its keys as actions */
export { ANIMATION_ACTIONS, AnimationPanel } from './ui/AnimationPanel'
export { type AnimationHost, type AnimationModel, type AnimationTarget, createAnimationModel } from './editor/animationModel'
export { createKeyframes, type KeyframesSubject, type KeyframesHost, type KeyframesModel, MARK_NAMES } from './editor/keyframes'
export { ModelSetupLights, ModelSetupPoints } from './ui/ModelSetupPoints'
/** The Model view's model (design review D18): a model looked into, its parts, its clips, what it costs, its file */
export { bytesOf, countOf, createModelViewModel, MODEL_BUDGET, type ModelViewHost, type ModelViewModel } from './editor/modelViewModel'
export { ModelFact, ModelMaterials, ModelPartFacts, ModelSummary } from './ui/ModelViewFacts'
export { ModelViewTabs } from './ui/ModelViewTabs'
/** A model's parts as a tree, from what its file is made of (the Model view's and the Split dialog's) */
export {
	drawnAs,
	findParts,
	openAtFirst,
	type PartNode,
	partsById,
	partsOf,
	pathTo,
	primitivesOf,
	primitivesUnder,
	trianglesOf
} from './editor/modelParts'
/** The Cinematic panel's preview: a cinematic played in the editor's view on a stage of the editor, as the game plays it */
export { CinematicPreview, type CinematicPreviewHost, type CinematicPreviewOptions } from './editor/cinematicPreview'
export { type PreviewCheckpoint, PreviewWorld, type PreviewWorldHost } from './editor/cinematicWorld'
/** The Cinematic panel's actions (`cinematic.split`, `cinematic.key`...), as the list of every key has them */
export { CINEMATIC_ACTIONS } from './ui/CinematicPanel'
/** Cinematic tracks (`tracks.json`), as the Cinematic panel brings them in (New › From a track) */
export { type CinematicTrack, poseAt, type TrackClip, type TrackKey, type TrackLine, type TracksFile } from '@v12-engine/client'
export { EditorClient } from './editor/EditorClient'
/**
 * The editor's parts, as it gives them (D3): what is selected (`editor.selection`), the clipboard and prefabs
 * (`editor.clipboard`), where the view looks (`editor.look`), playing the map (`editor.plays`), the map's files
 * (`editor.mapFiles`), its problems (`editor.checks`)
 */
export { byKind, type EditorSelection, type SelectionHost } from './editor/parts/selection'
export type { ClipboardHost, EditorClipboard } from './editor/parts/clipboard'
export type { EditorObjectives, ObjectivesHost } from './editor/parts/objectives'
export type { EditorRules, RulesHost } from './editor/parts/rules'
export type { EditorSounds, SoundsHost } from './editor/parts/sounds'
export type { CampaignHost, EditorCampaign } from './editor/parts/campaign'
export type { CodeHit, EditorCode } from './editor/parts/code'
export type { EditorRun, RunGame } from './editor/parts/run'
export type { EditorOverview, OverviewCampaign, OverviewCinematic, OverviewHost, OverviewMap } from './editor/parts/overview'
export type { EditorLanguages, LanguagesHost } from './editor/parts/languages'
export type { EditorStatistics, StatisticsHost, TriangleStatistics } from './editor/parts/statistics'
export { EditorViewPicture, type ViewPicture, type ViewPictureHost } from './editor/parts/viewPicture'
export { EditorTemplates, mapTemplate, TEMPLATES_FOLDER, templatePath, type TemplatesHost } from './editor/parts/templates'
export { EditorVersions, type VersionsHost } from './editor/parts/versions'
export { mapChanges } from './editor/mapChanges'
export { type CountedThings, type MapStatistics, mapStatistics, type PlayerStatistics } from './editor/statistics'
export type { EditorFraming, FramingHost } from './editor/parts/look'
export type { EditorPlaying, PlayingHost } from './editor/parts/playing'
export type { ToolState, ToolStateHost } from './editor/toolState'
export type { EditorMapFiles, FilesMark, MapFilesHost } from './editor/parts/files'
export type { EditorMapTabs, MapTab, TabsHost } from './editor/parts/tabs'
export type { EditorRecentMaps, EditorRecentTiles, RecentHost, RecentMap, RecentTilesHost } from './editor/parts/recent'
export type { ChecksHost, EditorChecks } from './editor/parts/checks'
export type { EditorScreen, ScreenHost } from './editor/parts/screen'
export { EditorFoliagePreview, type FoliagePreviewArea, type FoliagePreviewHost, type FoliagePreviewKind } from './editor/foliagePreview'
export { defineEditorExtension, type EditorExtension, EditorExtensions, ExtensionRegistry, hotExtensions, pageExtensions } from './editor/extensions'
export { EditorTools } from './editor/tools'
export { inBand, type TerrainBand, type TerrainRules, TerrainRulesArea } from './editor/map/terrainRules'
export { campTypes, defaultPalette, paletteOwner } from './editor/palette'
export {
	type Arrangement,
	type SpreadShape,
	BatchArea,
	BrushesArea,
	type BrushTool,
	DEFAULT_ERASE,
	type EraseKind,
	type CollectionWriter,
	GroundArea,
	IdSource,
	type IdKind,
	InfoArea,
	kindPlural,
	cliffLookColor,
	LookArea,
	MapDocument,
	MapEditor,
	maxBrushRadius,
	brushClears,
	type MapAreaDef,
	type MapAreaOf,
	type MapEditorAreas,
	type MapEditorOptions,
	type MapDocumentOptions,
	MarkersArea,
	NamesArea,
	type Namer,
	ObjectsArea,
	PlayersArea,
	PrefabsArea,
	ThingsArea,
	type Named,
	type ObjectProperty,
	REGION_COLORS
} from './editor/MapEditor'
/**
 * Every kind of thing on the map as one registry (design review D2): the editor's own kinds and the game's as
 * collections (`editor.collections`), what goes between a `Named` and a collection's id, what is said by kind
 * (`ByCollection`, `SelectionIds`, what a drag holds) and what a file keeps by kind (`KeptByKind`)
 */
export {
	BUILT_IN_COLLECTIONS,
	type BuiltInCollectionId,
	type ByCollection,
	byCollectionEntries,
	type CollectionId,
	collectionOfKey,
	collectionShape,
	idIn,
	idOf,
	keepIn,
	type KeptByKind,
	keptEntries,
	keptOf,
	kindCollection,
	kindOf,
	type MapCollection,
	MapCollections,
	type MarkerPoses,
	type Moving,
	named,
	namedKey,
	sameTarget,
	type SelectionIds,
	thingKindOf
} from './editor/MapEditor'
export type { AreaFor, AreaKind, GameToolDef, GizmoMode, PatchShape, Tool, ToolHost, ToolOptionDef, ToolPointer } from './editor/tools'
export { AREA_KINDS } from './editor/tools'
/** One tool for what is put down with a click, picked with a press and moved with a drag (`PlacedTool`, `PlacedSpec`) */
export { PlacedTool, type PlacedSpec } from './editor/tools/markers'
/**
 * What stands on the map in its look, as lists of things with ids (design review D7): the lights, the effects, the
 * decals, the sounds and the places of the mist, the weather and the cloud layer (`PlacedItems`, `PlacedKind`; those
 * that are parts of the look themselves, `LookList`), where each list is kept (`placedList`), and writing a part of the
 * look (`writeLookField`)
 */
export {
	isPlacedKind,
	type LookList,
	PLACED_KINDS,
	type PlacedItems,
	type PlacedKind,
	type PlacedList,
	placedList,
	writeLookField
} from './editor/map/placedLists'
export {
	assetPathFor,
	type CodeDefinition,
	type CodeFile,
	type ScaffoldKind,
	type CodePlace,
	MapChanged,
	Project,
	type ProjectAsset,
	type ProjectFacts,
	type ProjectMap,
	type ProjectMapFacts,
	type RunScript
} from './editor/project'
export { captureKind } from './editor/captureKind'
