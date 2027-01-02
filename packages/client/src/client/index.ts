/**
 * The public API of the client: what draws a game and takes the player's input, and what a game module
 * describes its looks and sounds with. Imported as `@v12-engine/client`.
 *
 * The HUD (`packages/client/src/ui/hud`) reads and acts through what is documented here (`HudClient`), as a game's own does. What shows a game with
 * its HUD (`launch`) is added to these in `packages/client/src/api/client.ts`, which is what the name `@v12-engine/client` is.
 */

// ---- Playing a game

export type { GameClient, GameClientOptions, PrepareOptions } from './GameClient'
export {
	DIRECTIONS,
	SHAPES,
	TRANSITION_SECONDS,
	TransitionRegistry,
	type BuiltInTransition,
	type TransitionDef,
	type TransitionOptions
} from './cinematics/transitionDefs'
export type { GameClientApi } from './clientApi'
export { CLIENT_PHASES, ClientFrame, type ClientPhase, type FrameInfo, type FramePhase, type PhasePlace } from './game/frame'
export { hudData } from './game/unitHud'
export type { HudClient, HudSession, PlayerActions } from './hudClient'
export { ClientLooks, type LooksHost } from './clientLooks'
export type { DebugCheat, FxLaunchAt, FxOption, FxTool, SpawnTool } from './debug/tools'
export type { NavSource } from './debug/NavDebug'
export type { DebugAction, DebugChoice, DebugNumber, DebugToggle } from './ui'
export type { PerfSample } from './debug/PerfStats'
export type { Hitch, PhaseSample } from './debug/PhaseTimes'
export {
	FIRST_SEEN_EVENTS,
	FIRST_SEEN_HITCHES,
	FIRST_SEEN_OVER,
	type FirstSeenContext,
	type FirstSeenEvent,
	type FirstSeenHitch,
	type FirstSeenSample
} from './debug/FirstSeen'
export type { GameSource, PreparedGame } from './prepare'
export { prepareGame } from './prepare'
export {
	assembleClient,
	type GameRun,
	type GameRunContext,
	type GameRunOptions,
	type GameRunPlace,
	REPLAY_CHECKPOINTS,
	type ReplayChoice,
	runGame
} from './run'
export type { SavedGame, SavedGameSummary, SaveProblem } from './saves'
export { browserSaves, checkpointId, deleteSave, listSaves, loadCheckpoint, loadSave, saveCheckpoint, saveGame, saveRefused } from './saves'
export { type AutosaveOptions, autosaveName, QUICK_SAVE } from './autosave'
export type { KeptReplay, ReplaySummary } from './replays'
export { deleteReplay, downloadReplay, keepReplay, listReplays, loadReplay } from './replays'
/* maps kept in this browser by the editor, and the files they bring: what a scene that plays one reads (`mapPlayScene`) */
export type { StoredMap } from './maps/storage'
export { deleteMap, exportMap, importMap, listMaps, loadMap, moveOldMaps, prepareMap, preparedMap, saveMap, storedMap } from './maps/storage'
export {
	clearDraft,
	deleteBrowserPrefab,
	deleteMapVersion,
	type Draft,
	loadBrowserPrefabs,
	loadDrafts,
	loadMapVersions,
	loadPack,
	MAP_VERSIONS,
	type MapVersion,
	mapVersionText,
	saveBrowserPrefab,
	saveDraft,
	saveMapVersion,
	savePack
} from './maps/packs'
export type { MapBeingEdited } from './maps/editing'
export { LOOK_RULES } from './maps/lookRules'
export type {
	MapBeyond,
	MapCliff,
	MapCliffLook,
	MapCloudLayer,
	MapCloudPatch,
	MapClouds,
	MapDecal,
	MapFx,
	MapEmitter,
	MapFog,
	MapGlow,
	MapGroundLayer,
	MapGroundMist,
	MapLamps,
	MapLight,
	MapLightSource,
	MapMist,
	MapMistArea,
	MapPicture,
	MapPictureZone,
	MapPictureLook,
	MapSeeThrough,
	MapShadows,
	MapTransition,
	MapWeather,
	MapWeatherArea,
	MapWaterfall,
	MapWind,
	WaterFalls,
	WaterLook,
	WaterWaves,
	WeatherDirection
} from './maps/looks'
export { PICTURE_ZONE_BLEND, UNPAINTED, WATER_EDGE, WATER_FALLS, WATER_WAVES } from './maps/looks'
export type { Waterfall } from './waterfalls'
// the shore of a map's water and which way it flows, for a game that draws its own water
export { bakeShoreField, bakingShoreField, type FieldArea, type ShoreField, type WaterGround } from './waterField'
export { mapLooksResizer } from './maps/resize'
export { type MapBushes, type MapBushModel, type MapBushShake, type MapBushStyle, type MapBushWalked, readMapBushes } from './maps/mapBushes'
export type { GameProblem, LoadedGame, ModelFacts } from './game'
export {
	checkGame,
	checkLooks,
	loadGame,
	loadedGame,
	modelFactsOf,
	gameById,
	knownGames,
	knownRules,
	registerGame,
	registerMod,
	unregisterGame,
	mergeMods
} from './game'
export { type ChangedFiles, hotFiles, hotReload, type HotTarget, hotTarget, hotView } from './hot'

// ---- What a game module describes its looks and sounds with

export type {
	CardCommand,
	CardPlace,
	ClickEmpty,
	ClickEmptyContext,
	CardSize,
	HudPortraits,
	GameView,
	RaceLook,
	CoreRenderer,
	GameFramePhase,
	AimShown,
	MarksLook,
	WaypointsLook,
	ItemLook,
	SceneryDef,
	HudWidget,
	HudWidgetDef,
	HudWidgetProps,
	HudPlace,
	HudConsole,
	KeySettings,
	OutcomeLook,
	OutcomeProps,
	PanelMount,
	ResourceLook,
	SpeakerLook,
	StatusLine,
	ViewAction,
	ViewAbilityLooks,
	ViewCinematics,
	ViewFiles,
	ViewFx,
	ViewGround,
	ViewHud,
	ShopWindowOptions,
	ViewInput,
	OrderMarkLook,
	OrderTargetLook,
	WhoseColors,
	ViewPings,
	ViewWorld,
	WorldLayer,
	ViewUnitHud,
	ViewUnits
} from './view'
export { HUD_WIDGETS, HUD_PLACE_NAMES, soundsOf } from './view'
export type { WitherDrain, WitherLook } from './wither'
export type { SurfaceDef, SurfacesLook } from '#client/lite/scenery/surfaces'
// what a screen knows and can do, with no element in it: its view is the client's, or the game's own
export * from './screens/index'
export { watch } from './watch'
export {
	browserSettings,
	CLIENT_SETTINGS,
	GAME_SPEEDS,
	type GameSettings,
	SETTING_SECTIONS,
	type SettingDef,
	type SettingsPage,
	Settings,
	type SettingsLike,
	type SettingsRecord,
	type SettingsStore,
	type SettingValue
} from './settings'
export { indexedStore, type Store } from './store'
// how much drawing asks of the device: presets of knobs, the device's guess, the frame budget
export {
	type Amount,
	deviceInfo,
	type DeviceInfo,
	FRAME_CAPS,
	frameCapLabel,
	pickPreset,
	PIXELS_CAP,
	PRESETS,
	QUALITY_PRESETS,
	QUALITY_SETTINGS,
	type QualityKnobs,
	type PassTimes,
	type QualityLook,
	type QualityPreset,
	type QualitySlowness,
	scaleCap,
	slownessWords,
	TRIANGLE_BUDGETS,
	triangleBudgets
} from './quality'
export { Quality } from './qualityClass'
export type { GraphicsTest } from './qualityProbe'
// a game's quality.json, written by the editor's Look panel, laid over what its code says of the quality
export { pixelsCapOf, QUALITY_FILE, type QualityFile, type QualityFilePreset, qualityText, readQualityFile, layQuality } from './qualityFile'
// a game's files laid over what its view's code says, as the editor writes them
export { defineViewFile, type LaidFile, laidFile, layFiles, relayFile, type ViewFile } from './files/viewFile'
export { HUD_FILE, type HudFile, type HudFileEntry, type HudLooks, hudText, plainHud, readHudEntry, readHudFile, widgetKind, layHud } from './hudFile'
// colours anyone can tell apart: the players' colours chosen, and marks by side (the settings `teamColors`, `sideMarks`)
export { DISTINCT, SIDES, type TeamColorFn, type TeamColors, teamColorFn } from './colors'
// the pointer and the keys kept in the game: the pointer lock, with its own drawn pointer, and the keyboard lock
export { buttonHeld, capturePointer, HOVER, inFullScreen, type KeepPointer, KeyboardLock, PointerLock } from './locks'
// what the keys and the pointer's buttons do, by name: on the keys each comes with, or the player's own
export {
	type ActionDef,
	type ActionPress,
	Actions,
	type Binding,
	type BindingLike,
	binding,
	bindingMatches,
	bindingText,
	type Chord,
	codeOf,
	type GameActions,
	type KeptBindings,
	type KeyBinding,
	keyName,
	type PointerBinding,
	pressed,
	sameBinding,
	type SharedKey,
	setLayoutMap,
	showBinding,
	withGameActions
} from './actions'
export {
	inputDevice,
	type InputDevice,
	isPadCode,
	onInputDevice,
	PAD_BUTTONS,
	type PadButton,
	padButtonName,
	padCode,
	type PadKind,
	padKind
} from './pad/device'
export { type PadListener, type PadPress, type Pads, pads } from './pad/reader'
export { type Stick, STICK_FEEL, type StickFeel, stickOf } from './pad/sticks'
export { type PadMenus, padMenus, type PadPlayer } from './pad/menus'
export { type AbilityAim, abilityAim, type AimChoice, snapAim, type SnapOptions, stickOnGround, StickWalk, type StickWalkOptions } from './pad/steer'
export { PAD_ACTIONS, type PadPlay } from './pad/defaults'
export type { ClientPad } from './pad/clientPad'
export { ACTION_GROUPS, actionsOf, CAMERA_ACTIONS, clientActions } from './gameActions'
export { type Shortcut, type ShortcutGroup, shortcutsOf } from './shortcuts'
// a piece of the interface of the game's own, in the place of the client's: a component, or an element it draws into
export type { Own, OwnMount } from './own'
export type {
	DialogButton,
	MenuItem,
	OpenDialog,
	OpenMenu,
	OverlayLooks,
	OwnDialogProps,
	OwnMenuProps,
	OwnTipProps,
	OwnToastProps,
	TipPlacement,
	ShownTip,
	TipContent,
	TipOptions,
	Toast,
	Tone
} from './overlays'
export type { FeatureRenderer, Rgb, RendererFactory } from './render/kit'
export { type GroundRing, GROUND_RINGS_MAX } from './groundMaterial'
export { GROUND_RINGS, type GroundRingsApi, MARKS, type MarksApi, RINGS, type RingsApi, type Service, service } from './render/services'
export { type BuffMarkerLook, type RallyFlagLook } from './render/unitAppearance'
export type { DebrisPiece } from './render/debris'
export type {
	CameraKey,
	Cinematic,
	CinematicTrack,
	CutEvent,
	CutHook,
	CutHooks,
	PlayOptions,
	TrackClip,
	TrackKey,
	TrackLine,
	TracksFile
} from './cinematic'
export {
	cameraPoseAt,
	Cut,
	nullCinematicStage,
	TITLE_CARD,
	poseAt,
	readingTime,
	readTracks,
	Skipped,
	type Stage,
	type StageCore,
	type CinematicStage
} from './cinematic'
export type { CutStep, RailOptions, ShotOptions } from './cinematic'
export { CutDefs } from './cinematics/defPlayer'
export { CutShots } from './cinematics/cutShots'
export { EaseRegistry } from './cinematics/eases'
export { CutScreen } from './cinematics/cutScreen'
export { CutDialog } from './cinematics/cutDialog'
export type { SayOptions, ShowOptions } from './cinematics/cutDialog'
export { DialogQueue, lineTime, speakerInHud } from './dialog'
export type { DialogLine, DialogPrefs, DialogQueueLook, LineFrom, LineSide, QueuedLine, SayInto } from './dialog'
export type { OverlayBlend, ScreenBars, ScreenBox, ScreenColor, ScreenLook, ScreenState } from './screenState'
export { BAR_SHARE, barShares, betweenScreens, DEFAULT_SCREEN, layerTransform, plainScreen, screenColor, WHOLE_SCREEN } from './screenState'
export type {
	CinematicDef,
	CinematicEntry,
	Clip,
	Condition,
	Key,
	LaneData,
	LaneItem,
	Marker,
	ParamDef,
	ParamKind,
	ParamSchema,
	ReadCinematicOptions,
	RefDef
} from './cinematics/def'
export type {
	AnyLane,
	CinematicNames,
	LaneDef,
	LaneDrawContext,
	LaneMedia,
	LaneEditor,
	LaneField,
	LaneFieldKind,
	LaneInspectorProps,
	RawItem,
	Stop,
	WorldLineOptions,
	WorldLines
} from './cinematics/lanes'
export { defineLane, groupFields, LaneRegistry } from './cinematics/lanes'
export { BUILT_IN_LANES } from './cinematics/lanes/index'
export type {
	CameraClip,
	CameraItem,
	CameraKey as CameraLaneKey,
	CameraKeyValue,
	CameraPath,
	CameraShot,
	PathKeysOptions,
	RailValue,
	ShotLookAt
} from './cinematics/lanes/camera'
export { fitDistance, type FollowOptions, handheldAt, type HandheldOptions } from './cinematics/following'
export {
	type PortraitBox,
	type PortraitFraming,
	type PortraitHost,
	type PortraitLight,
	type PortraitLook,
	type PortraitOptions,
	type PortraitRef,
	Portraits,
	type PortraitShown,
	type PortraitSpec
} from './cinematics/portrait'
export { CutInputs, type CutMounted, CutUi, type CutUiLayer, type CutUiOptions, type CutUiContent, type CutUiProps } from './cinematics/cutUi'
export { mountTitleCard, registerTitleLook, type TitleCardProps, type TitleLook, titleLooks } from './cinematics/titleCard'
export type { UiClip } from './cinematics/lanes/ui'
export type { CinematicPicture } from './picture'
export { betweenLooks, CutPicture, type StagePicture } from './cinematics/cutPicture'
export type { SightPoint, SightThing, StageSight } from './cinematics/sight'
export type { PictureKey, PictureValue } from './cinematics/lanes/picture'
export { CutEnv, CutHud, type CutProp, CutTime, CutUnits, type StageEnv, type StageTime } from './cinematics/cutWorld'
export type { TimeClip } from './cinematics/lanes/time'
export type { EnvKey, EnvValue } from './cinematics/lanes/env'
export { CutAudio, type CutSoundOptions, type StageAudio } from './cinematics/cutAudio'
export type { AudioClip, AudioTo } from './cinematics/lanes/audio'
export type { CutMediaSound, CutMusic, CutSound, SoundNodes, SoundPlay, SoundShape } from './playedSound'
export { PlayedSound } from './playedSound'
export type {
	CutVideo,
	VideoBlend,
	VideoBox,
	VideoClip,
	VideoLayer,
	VideoLook,
	VideoOptions,
	VideoSide,
	VideoTransition,
	VideoTransitionKind
} from './cinematics/lanes/video'
export type { StageVideoPlane, StageVideos, VideoPlaneFrame } from './cinematics/videoPlane'
export {
	type ChoiceLook,
	type ChoiceMenu,
	type ChoiceOption,
	type ChoiceProps,
	type ChooseOptions,
	type Choosing,
	keyMatches
} from './cinematics/choice'
export { type CutInput, waitOn, type WaitFor, type Waiting } from './cinematics/waits'
export { type CutUnit, type CutWorld, cutWorldOf } from './cinematics/worldWaits'
export { playCutFx } from './cinematics/cutEffect'
export type { ControlClip } from './cinematics/lanes/control'
export { type CutEntity, holds, readRef, type RefQuery, type RefResolver, type RefValue, resolveRef } from './cinematics/refs'
export { alongPath, between, cameraKeysFromPath, sampleCamera } from './cinematics/lanes/camera'
export type { DialogClip } from './cinematics/lanes/dialog'
export type { UnitDoing, UnitsClip, UnitStep } from './cinematics/lanes/units'
export type { FightOutcome, UnitFight } from './cinematics/fightDef'
export { fightsLoaded } from './cinematics/api'
export type { PropPlaces, PropPose, PropsClip } from './cinematics/lanes/props'
export { propAt } from './cinematics/lanes/props'
export type { FxClip } from './cinematics/lanes/fx'
export type { HookClip } from './cinematics/lanes/hooks'
export type { ScreenClip } from './cinematics/lanes/screen'
export { screenAt } from './cinematics/lanes/screen'
export type { CutLoop } from './cinematics/clock'
export { CutClock } from './cinematics/clock'
export type { CinematicHost, Interrupt, Playing, RulesCinematic } from './cinematics/player'
export { CinematicPlayer } from './cinematics/player'
export type { FilmedStage, FilmMade, FilmOptions, FilmProgress, FilmQuality, FilmSink } from './film/film'
export type { Mp4Sink } from './film/mp4'
export {
	BUILT_IN_LANE_KINDS,
	cinematicCode,
	cinematicDefOf,
	cinematicLength,
	cinematicsFrom,
	isCinematicDef,
	isKey,
	PARAM_KINDS,
	readCinematic,
	trackToCinematic,
	writeCinematic
} from './cinematics/def'
export type { BoundsChanged, CameraBounds, CameraLimits, CameraMove, CameraPose, CinematicPose, RtsCameraOptions } from './RtsCamera'
export type { CameraFollow } from './game/input'
export { REST_FOV, zoomPitch } from './RtsCamera'
export type { DaylightLook, LightLook, Lighting } from './Daylight'
export { DAYLIGHT_COLORS, mistAtHour, skyAtHour } from './Daylight'
export type { FogBeyond, FogBrightness, FogShroud } from './FogRenderer'
export { beyondOf, fogBrightnessOf } from './FogRenderer'
export type { BarsChooser, BarsLook } from './game/barsOverlay'
export type { FloatAt, FloatHandle, FloatsApi } from './game/floatingText'
export type { HudApi, HudWidgetsApi, UnitHudApi } from './game/hud'
export {
	type FloatKind,
	type FloatOfEvent,
	floatOfEvent,
	type FloatRule,
	type FloatSet,
	PRESET_FLOATS,
	type PresetFloatKind,
	presetFloats
} from './game/floatSets'
export {
	byAmount,
	countRate,
	countShown,
	countTo,
	FLOAT_DEFAULTS,
	type FloatByAmount,
	type FloatClock,
	type FloatDef,
	type FloatDraw,
	type FloatEase,
	type FloatInput,
	type FloatMerge,
	type FloatMotion,
	type FloatPose,
	type FloatStyle,
	type FloatValue,
	mergedAmount,
	fillWords,
	floatPoseAt,
	mergeKey,
	readFloat,
	type ReadFloat,
	readValue,
	restPose
} from './game/floats'
// a game's floats.json, written by the editor's Words panel, laid over what its code says each kind floats
export { type FloatsFile, type FloatsFileEntry, FLOATS_FILE, floatsText, plainFloat, readFloatsEntry, readFloatsFile, layFloats } from './floatsFile'
export type { MapPing, MinimapDot, MinimapFrame, MinimapLayer, MinimapLook } from './Minimap'
export type { RingLook } from './render/kit'
export type { AssetManifest } from './assets'
export { appBase, Assets, isPackPath, KeptFiles, type MapPack } from './assets'
export type { AssetCategory, AssetCategoryHook, AssetKind, CategorizedFile, CategoryOptions } from './assetCategories'
export {
	assetCategoryOf,
	categoryId,
	categoryName,
	declaredCategories,
	folderCategory,
	matchesFiles,
	mergeCategories,
	withFileIn
} from './assetCategories'
export type { PreloadProgress, PreloadWhat } from './preloadFiles'
export type { Pin, PinAt, PinOptions } from './game/pins'
export { WorldPins } from './game/pins'
export type { MessageViewer, MessageWords } from './messages'
export { CLIENT_WORDS, engineWords, withRaceWords, wordsFor } from './messages'
export { type FormatContext, formatWords, type NameKind } from './formatWords'
export { type Languages, languageName, matchLanguage, type MessagesFile, Words } from './language'
export { mergePacks } from './packs'
export { AchievementTracker, achieved, browserProfile, defineAchievements } from './achievements'
export type { AchievementCondition, AchievementDef, AchievementFacts, PlayerProfile, ProfileStore } from './achievements'
export type {
	AnimationKind,
	BlendDef,
	AnimationFileDef,
	ClipDef,
	ClipMark,
	CollapseLook,
	ConstructionLook,
	ConstructionStage,
	BurningLook,
	DamagedStage,
	DeathDef,
	DeathEvent,
	DeathFx,
	DeathLook,
	HitEvent,
	HitLook,
	AbilityLook,
	AbilityLooks,
	ModelDef,
	MaterialRim,
	ModelGlow,
	ModelHangs,
	HangLook,
	ModelLightDef,
	ModelMaterials,
	MaterialDef,
	ShapeDef,
	ShapeKind,
	PointDef,
	ShotContext,
	ShotDef,
	ShotSpin,
	ShotDrawing,
	ShotFx,
	MotionLook,
	TrailDef,
	Keyed,
	KeyedAll,
	UnitLook,
	UnitLooks
} from './looks'
export { fallbackLook, isAnimationFile } from './looks'
export type { AttackLook, CastLook, ClipOrder, SwingTrailLook } from './looks'
export { attackLookOf, attackShotOf, ClipTurns, clipsOfLook, damagePointFromClip, nextClip, shotWhileBuffed } from './attackLooks'
export type { EmphasisFeel, FeelHit, FeelLook, FlashFeel, HitStopFeel, ReactionFeel, TrailsFeel } from './feel'
export type { EntitySounds, ResponseContext, SoundChooser, SoundContext, SoundMixer, SoundSet, Voice } from './sounds'
export { preloadOf } from './sounds'
export type { UiSounds } from './uiSounds'
export type { Hearing, SoundTweak } from './SoundPlayer'
export type { Heard, HearingMode, Placing } from './placing'
export { rustleSound, SoundPlayer } from './SoundPlayer'
export { readSoundDef, readSoundsFile, type SoundDef, SOUNDS_FILE, type SoundsFile, soundsText, laySounds, writtenSound } from './soundDefs'
export {
	CAMPAIGN_FILE,
	type CampaignFile,
	type CampaignFileBriefing,
	type CampaignFileMission,
	campaignFileText,
	readCampaignFile
} from './campaignFile'
export type { IconSet } from './ui'
export type {
	AbilitySlot,
	BuffInfo,
	CallingTag,
	ClockInfo,
	CommandButton,
	GroupInfo,
	HeroPanelInfo,
	HeroPortrait,
	HudTitle,
	ItemSlot,
	ObjectiveInfo,
	ResourceAmount,
	ResourceInfo,
	SelectionItem,
	ShopInfo,
	ShopItem,
	ShopTag,
	ShopUndo,
	StatLine,
	SubgroupInfo,
	SummonSlot,
	Ui
} from './ui'
export { createUi } from './ui'
export { createHudEvents, type HudEventListener, type HudEventName, type HudEvents, type HudEventsHub } from './hudEvents'
export type { AuraSight, Cast, MissileSight, SpellContext, SpellStyle, SpellStyleFactory, Strike, Windup } from './spells/types'

// ---- What else a game's view is written with. The parts a tool draws a world with its own way, as the map editor
// does (the state, the renderers, the camera, the ground), are `@v12-engine/client/render`

export type { EntityView, StateChanges } from './GameState'
export type {
	AbilitiesWidget,
	BadgeWidget,
	BarColors,
	BarWidget,
	BuffsWidget,
	Box,
	ColumnWidget,
	DomWidget,
	DrawOp,
	DrawWidget,
	HudAudience,
	HudRelation,
	IconWidget,
	UnitHudPlate,
	UnitHudContext,
	UnitHudEntry,
	UnitHudKit,
	UnitHudShow,
	UnitHudSystem,
	PlateRender,
	PortraitWidget,
	RingWidget,
	RowWidget,
	SpaceWidget,
	StackWidget,
	TextWidget,
	UnitHudDef,
	UnitHudLook,
	UnitHudSource,
	UnitHudWhen,
	Value,
	Widget,
	WidgetRules
} from './game/unitHud'
export type { Bus, MixSettings } from './mix'
export { AppMixer } from './AppMixer'
export type { BusOptions, DuckOptions, MixerBus, MixerFile, MixerOptions, MixerPause, MixerSnapshot, MusicOptions } from './AppMixer'
export type { ActionOptions, ClipOptions } from './Animator'
export type { BoneMap } from './retargetRig'
export { blendSeconds, clipMarkAt, hitAtOf, isAnimationKind } from './Animator'
export type { Ease } from './viewTimers'
export { ease, ViewTimers } from './viewTimers'
export type { SparkLook, SparkWay } from './spells/particles'
export { Sparks, sparkParticles } from './spells/particles'
export { noise } from './spells/types'
export type { HudModelSlots, HudRenderer, LineInfo, SoundLevels } from './ui'
export { HUD_WORDS, type HudWords, type HudWordsChange, hudWords } from './hudWords'
export { hasViewPack, type HudDescribeContext, type HudDescriber, type HudDescribers, type ViewPack } from './viewPack'
export { heroesViewPack } from './hands/heroesHud'
export { AudioMix, BUSES, DEFAULT_MIX } from './mix'
export type { EventLook, GameEventOf, ViewListener, ViewListeners } from './gameEvents'
export { isGameEvent, listenersOf, placeOf, viewListener } from './gameEvents'
export type { GroundColoring, GroundColors, TileLook } from './groundColors'
export type { GroundBorders, GroundRepeat, GroundTint, TileTexture } from './groundLooks'
export type { CliffRocks, CliffShape } from './groundCliffShape'
export { CLIFF_LOOKS_LAYER } from './groundCliffShape'
export { seedOf, SHARP_GROUND, TILE_LOOKS } from './groundLooks'
export { GroundWorks } from './groundWorks'
export { foliage, foliageLookOf } from './foliageSource'
export { FOLIAGE_CHUNK, FOLIAGE_LEVEL, FoliageChunks, type FoliageLevel, FoliagePool } from './foliageChunks'
export { FOLIAGE_STATE_CHANNEL, FOLIAGE_STYLE_ROW, FOLIAGE_STYLE_ROWS, type FoliageStateChannel } from './foliageTextures'
export {
	type BushModel,
	FOLIAGE_GROUPS,
	FOLIAGE_HEIGHT,
	FOLIAGE_TILE_STYLE,
	type FoliageColor,
	type FoliageColors,
	foliageDraw,
	type FoliageFireLook,
	type FoliageHandle,
	type FoliageLevels,
	type FoliageLight,
	type FoliageLook,
	type FoliageLookParts,
	foliageLookParts,
	type FoliageNoise,
	type FoliageOnTiles,
	type FoliageParts,
	type FoliagePlacing,
	type FoliageRange,
	type FoliageRotation,
	type FoliageRuined,
	type FoliageScatter,
	type FoliageShape,
	type FoliageSizes,
	type FoliageStats,
	type FoliageStyleLook,
	foliageStyleLook,
	type FoliageWalked,
	type FoliageWind,
	layFoliageLook
} from './foliageLook'
export { PRESET_FOLIAGE_NAMES, presetFoliage, type PresetFoliageName } from './presetFoliage'
export { BushShake, type FoliageShake, SHAKE_SLOTS } from './bushShake'
// a game's cellLayers.json, written by the editor's Terrain panel (a layer's Look), laid over what its code says of its
// bushes; and a map's (MapEnvironment.bushes) over both
export {
	CELL_LAYERS_FILE,
	type CellLayerFileEntry,
	type CellLayersFile,
	cellLayersText,
	layerWithEntry,
	readCellLayersFile,
	layCellLayers,
	layMapBushes
} from './cellLayersFile'
export { presetWeather, WEATHER_REACH, type Falling, fallAcross, falling, type WeatherLook } from './weather'
export type { SoundLoop } from './SoundPlayer'
export { DEFAULT_LIMITS, type Limits, limitsOf, type ViewLimits } from './limits'
export { type Disposable, Lifetime } from './lifetime'
export { type WindNow, windDirection } from './wind'
export { blendEnvironment } from './ease'
export { LOOK_FIELDS, nearestEnvironment, withEnvironment } from './environments'
export {
	type CellGroundColors,
	type CellLayerContext,
	type CellLayerFrame,
	type CellLayerViewFactories,
	type CellLayerView,
	type CellLayerViewFactory,
	type CellStanding,
	type CellWalker
} from './cellLayerViews'
export type { GroundAdjust, GroundMix, Seamless } from './groundTextures'
export { type Alert, type AlertKind, type AlertLook, alertWords, UnderAttack } from './game/alerts'
export { cssOf, type PlayerPing, rgbOf } from './game/pings'
export type { AimLook, ClipMask, HoverLook, InkLook, OutlineLook, StandOutLook, UnseenLook } from './looks'
export { type MaskBone, maskedBones, spineOf } from './clipMask'
export type { BloodEvent, BloodLook } from './looks'
export type { ViewBurning } from './looks'
export { type LightDef, type LightHandle, type LightsQuality, type LightWhen, LOW_LIGHTS, nightOf } from './lights'
export { type DecalLook, presetDecals } from './mapDecals'
export {
	SEE_THROUGH_DEFAULTS,
	SEE_THROUGH_SLOTS,
	type SeeThroughLook,
	type SeeThroughSettings,
	type SeeThroughTarget,
	type SeeThroughThing,
	type SeeThroughUnit
} from './seeThrough'
export {
	DETAIL_HYSTERESIS,
	DETAIL_KINDS,
	type DetailContext,
	type DetailKind,
	type DetailLevel,
	type DetailLevelInfo,
	type DetailLook,
	type DetailStats,
	type DetailTarget,
	type DetailThing,
	WorldDetail,
	withDetail
} from './WorldDetail'
export { BUDGET_WORKS, type BudgetRun, type BudgetSample, type BudgetWork, FRAME_BUDGET, FrameBudget, type FrameBudgetLook } from './frameBudget'
export { type DoodadDrawn, SCENERY_BATCHING, type SceneryBatchLook, type SceneryChunkMesh, type SceneryStats } from './DoodadView'
export {
	bytesText,
	deleteCache,
	deleteDatabase,
	deleteLocalStorage,
	deleteRecords,
	listCaches,
	listDatabases,
	listLocalStorage,
	listRecords,
	readRecord,
	sizeOf,
	type StoredCache,
	type StoredDatabase,
	type StoredRecord,
	type StoredTable,
	storageUsage
} from './browserStorage'
export { type Antialias, ANTIALIAS, ANTIALIAS_LABELS, antialiasOf } from './antialias'
export { blendPicture, OCCLUSION_QUALITY, type OcclusionQuality, PLAIN_PICTURE, type PictureQuality, pictureAt } from './picture'
export type { PicturePass, PicturePassContext, PicturePassDef, PicturePassMaker, PicturePassOptions, PicturePlace } from './picturePasses'
export type { ThemeSpec, TokenName, Tokens } from './theme'
export {
	applyTokens,
	clearTokens,
	editorClassicTheme,
	editorLightTheme,
	editorOrangeTheme,
	editorTheme,
	registerTheme,
	resolveTheme,
	ThemeControl,
	themeNamed,
	themeNames,
	stoneTheme,
	classicTheme,
	skins
} from './theme'
export type { Box as LayoutBox, LayoutSpec, Section, SectionSettings, SectionState } from './layout'
export { HudLayout, snap } from './layout'
export type { AbilityTip } from './abilityTip'
export { abilityTip, casterFactsOf } from './abilityTip'
export { isBrowserKey, isTyping, keyIsFor } from './keys'
export { isDev, type OpenCode } from './dev'
export { checkSolid, claimSolid } from './solidCheck'
export { KeptStorage, pageStorage } from './storage'
export { ClientRuntime, pageRuntime, type RuntimeOptions, type RuntimeStores } from './runtime'
// what a page shows its browser tests (X9: `window.__v12`, with `?test` in its address)
export { openedForTests, showForTests } from './testHandles'
export { clientLog } from './log'
export type { ClientStop, CrashKind, CrashReport, ErrorActions } from './crash'
export { crashReportText, downloadCrashReport } from './crash'
export type { ViewGuard } from './guard'
export {
	categoriesOf,
	codeFile,
	countLevels,
	filterLog,
	foldRepeats,
	type LogFilter,
	type LogRow,
	sourcesOf,
	type StackFrame,
	stackFrames
} from './logView'
export { stanceBadge, stanceButtons, type StanceButtonsOptions, stanceOfView } from './stances'
export { veterancyMark, veterancyRank } from './veterancy'
export { captureMinimap, captureMinimapLayer, type CaptureMinimapOptions, capturePanel, type CapturePanelOptions, capturesIn } from './capture'
export { type PingDef, type PingDraw, pingKindsOf, PRESET_PINGS, type PresetPingKind, presetPings, type ShownPing, wheelOf } from './game/pingDefs'
export { PlayerPings, type PlayerPingsHost } from './game/playerPings'
export { ClientScore, formatScore, type ScoreLook, type ScoreTab } from './score'
// a game's pings.json, written by the editor's Pings fold, laid over the pings and the wheel its code says
export {
	PINGS_FILE,
	type PingsFile,
	type PingsFileEntry,
	type PingsFileWheel,
	pingsText,
	plainPing,
	readPingsEntry,
	readPingsFile,
	readPingsWheel,
	layPings,
	layPingWheel
} from './pingsFile'
export { PING_WHEEL_DEFAULTS, PingWheel, type PingWheelItem, type PingWheelLook, type PingWheelMount, type PingWheelState } from './game/pingWheel'
export { resizeLoop } from './pageErrors'
export { PhaseTimes } from './debug/PhaseTimes'
export { isNone } from './WorldDetail'
export { CATEGORY_ID } from './assetCategories'
export { type PropClipOptions } from './cinematics/props'
export { type LocomotionClips, locomotion, type MoveClips } from './locomotion'
export { lookOfCopy, looksOfCopies, ownLooks } from './copyLooks'
export { mergeParams } from './fx/values'
export { encodePng, mapDiffPicture, mapPicture } from './mapPicture'
export { keptMapPicture, mapPictureUrl } from './mapPictureUrl'
export { FX_AMOUNTS, PRESET_LABELS, SHADOW_MAPS } from './quality'
export { fitSetting } from './settings'
export { SYMMETRY_LABELS } from './symmetries'
export * from './timelineMath'

// ---- effects, the warm-up, materials (renderer-neutral: data, its readers and its sums)
export * from './fx/index'
export { type FxFile, type FxFileEntry, fxCode, FX_FILE, fxText, layFx, plainParts, readFxEntry, readFxFile } from './fx/file'
export { capacityOf } from '../lite/fx/run'
export { MADE_TEXTURES } from '../lite/fx/madeTextures'
export { LINK_FX } from '../lite/fx/links'
export type { FxModelCopy, FxPickContext, FxStats } from '../lite/fx/FxView'
export {
	type ViewWarm,
	WARM_DEFAULTS,
	type WarmBuilt,
	type WarmContext,
	type WarmItem,
	type WarmJob,
	type WarmLook,
	type WarmOptions,
	type WarmPick,
	type WarmProgress,
	type WarmResult,
	type WarmSkip,
	type WarmWhat
} from './warmLook'
export { EVERY_MATERIAL, materialDefOf } from './materialDefs'
export type { GlowQuality } from './quality'
export type { OutlineHandle } from './looks'
