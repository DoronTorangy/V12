/**
 * `@v12-engine/client/common`: the names of the client's main entry that draw with no renderer, each from the module it
 * is made in: the files, the settings and their looks, the kit's words, the map's storage, the game's state and its
 * rules on the page. What imports them alone loads none of the renderer's code: in a dev server an entry fetches
 * everything it names, and `@v12-engine/client` names the client on the renderer. The map editor imports these from
 * here (`scripts/lint/lite.mjs` walks what this entry loads).
 *
 * The same names as the main entry's, from the same modules. Types are the main entry's (`import type` fetches nothing).
 *
 * @alpha
 */
export { Actions, withGameActions } from '#client/client/actions'
export { ANTIALIAS, ANTIALIAS_LABELS, antialiasOf } from '#client/client/antialias'
export { assetCategoryOf, CATEGORY_ID, categoryId, categoryName, mergeCategories, withFileIn } from '#client/client/assetCategories'
export { appBase, Assets, isPackPath, modelExtension } from '#client/client/assets'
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
	storageUsage
} from '#client/client/browserStorage'
export { CAMPAIGN_FILE, campaignFileText, readCampaignFile } from '#client/client/campaignFile'
export { CELL_LAYERS_FILE, layMapBushes } from '#client/client/cellLayersFile'
export { nullCinematicStage } from '#client/client/cinematic'
export { fightsLoaded } from '#client/client/cinematics/api'
export { cinematicCode, cinematicDefOf, cinematicLength, isKey, readCinematic, trackToCinematic, writeCinematic } from '#client/client/cinematics/def'
export { EaseRegistry } from '#client/client/cinematics/eases'
export { LaneRegistry } from '#client/client/cinematics/lanes'
export { cameraKeysFromPath, cameraPoseAt } from '#client/client/cinematics/lanes/camera'
export { BUILT_IN_LANES } from '#client/client/cinematics/lanes/index'
export { CinematicPlayer } from '#client/client/cinematics/player'
export { Portraits } from '#client/client/cinematics/portrait'
export { cutWorldOf } from '#client/client/cinematics/worldWaits'
export { lookOfCopy, looksOfCopies, ownLooks } from '#client/client/copyLooks'
export { PhaseTimes } from '#client/client/debug/PhaseTimes'
export { DialogQueue } from '#client/client/dialog'
export { LOOK_FIELDS, nearestEnvironment, withEnvironment } from '#client/client/environments'
export { laidFile, relayFile } from '#client/client/files/viewFile'
export { FLOATS_FILE, plainFloat } from '#client/client/floatsFile'
export { foliageLookParts, foliageStyleLook, layFoliageLook } from '#client/client/foliageLook'
export { foliageLookOf } from '#client/client/foliageSource'
export { FrameList } from '#client/client/frameList'
export { FX_FILE, fxCode, plainParts, readFxEntry } from '#client/client/fx/file'
export { fx } from '#client/client/fx/builders'
export { PRESET_FX, presetFx } from '#client/client/fx/presets'
export { mergeParams } from '#client/client/fx/values'
export { checkLooks, loadGame, registerGame } from '#client/client/game'
export { floatOfEvent, PRESET_FLOATS, presetFloats } from '#client/client/game/floatSets'
export { PRESET_PINGS, presetPings } from '#client/client/game/pingDefs'
export { rgbOf } from '#client/client/game/pings'
export { PING_WHEEL_DEFAULTS } from '#client/client/game/pingWheel'
export { WorldPins } from '#client/client/game/pins'
export { UnitHudLayer } from '#client/client/game/unitHud'
export { CAMERA_ACTIONS } from '#client/client/gameActions'
export { GameState } from '#client/client/GameState'
export { cliffCells } from '#client/client/groundCliffs'
export { CLIFF_DETAIL, CLIFF_LOOKS_LAYER, CLIFF_ROUGHNESS, cliffShapeOver } from '#client/client/groundCliffShape'
export { layMapTiles, tileColors } from '#client/client/groundColors'
export { mixPixels, seamlessPixels, TEXTURE_SIZE } from '#client/client/groundTextures'
export { hotTarget, hotView } from '#client/client/hot'
export { HUD_FILE, plainHud, widgetKind } from '#client/client/hudFile'
export { isTyping, keyIsFor } from '#client/client/keys'
export { languageName } from '#client/client/language'
export { Lifetime } from '#client/client/lifetime'
export { limitsOf } from '#client/client/limits'
export { buttonHeld } from '#client/client/locks'
export { clientLog } from '#client/client/log'
export { fallbackLook, isAnimationFile } from '#client/client/looks'
export { encodePng, mapDiffPicture, mapPicture } from '#client/client/mapPicture'
export { keptMapPicture, mapPictureUrl } from '#client/client/mapPictureUrl'
export { LOOK_RULES } from '#client/client/maps/lookRules'
export { PICTURE_ZONE_BLEND, UNPAINTED, WATER_EDGE, WATER_FALLS, WATER_WAVES } from '#client/client/maps/looks'
export { readMapBushes } from '#client/client/maps/mapBushes'
export {
	clearDraft,
	deleteBrowserPrefab,
	deleteMapVersion,
	loadBrowserPrefabs,
	loadDrafts,
	loadMapVersions,
	loadPack,
	mapVersionText,
	saveBrowserPrefab,
	saveDraft,
	saveMapVersion,
	savePack
} from '#client/client/maps/packs'
export { mapLooksResizer } from '#client/client/maps/resize'
export {
	deleteMap,
	exportMap,
	importMap,
	listMaps,
	loadMap,
	moveOldMaps,
	preparedMap,
	prepareMap,
	saveMap,
	storedMap
} from '#client/client/maps/storage'
export { CLIENT_WORDS, engineWords, wordsFor } from '#client/client/messages'
export { BUSES } from '#client/client/mix'
export { type AnatomyNode, type ModelAnatomy, modelAnatomy, type PrimitiveFacts } from '#client/client/modelAnatomy'
export { Overlay } from '#client/client/Overlay'
export { resizeLoop } from '#client/client/pageErrors'
export { PINGS_FILE, plainPing } from '#client/client/pingsFile'
export { prepareGame } from '#client/client/prepare'
export { PRESET_FOLIAGE_NAMES, presetFoliage } from '#client/client/presetFoliage'
export {
	FRAME_CAPS,
	frameCapLabel,
	FX_AMOUNTS,
	PRESET_LABELS,
	PRESETS,
	QUALITY_PRESETS,
	SHADOW_MAPS,
	triangleBudgets
} from '#client/client/quality'
export { pixelsCapOf, QUALITY_FILE } from '#client/client/qualityFile'
export { GROUND_RINGS } from '#client/client/render/services'
export { assembleClient, REPLAY_CHECKPOINTS, runGame } from '#client/client/run'
export { ClientRuntime, pageRuntime } from '#client/client/runtime'
export { RUN_CHANNEL } from '#client/client/runWatch'
export { fitSetting } from '#client/client/settings'
export { laySounds, SOUNDS_FILE, writtenSound } from '#client/client/soundDefs'
export { SoundPlayer } from '#client/client/SoundPlayer'
export { pageStorage } from '#client/client/storage'
export { indexedStore } from '#client/client/store'
export { SYMMETRY_LABELS } from '#client/client/symmetries'
export { showForTests } from '#client/client/testHandles'
export { applyTokens, classicTheme, clearTokens, themeNamed } from '#client/client/theme'
export { formatTime, isSelected } from '#client/client/timelineMath'
export { createUi } from '#client/client/ui'
export { isNone } from '#client/client/WorldDetail'
// what the examples' looks are written with (`apps/examples` with `?lite`)
export { viewListener } from '#client/client/gameEvents'
export { heroesViewPack } from '#client/client/hands/heroesHud'
export { locomotion } from '#client/client/locomotion'
export { mountTitleCard } from '#client/client/cinematics/titleCard'
export { ease } from '#client/client/viewTimers'
// what the map editor draws its swatches, its ground's previews and a model's facts with (the names of the versions'
// `/ground` and `/render` entries)
export {
	adjustPixels,
	BLEND_DEPTH,
	definePattern,
	type GroundRecipe,
	groundTexture,
	keptParams,
	opaque,
	type PatternDef,
	patternDefs,
	type PatternMaker,
	patternNamed
} from '#client/client/groundTextures'
export { UNKNOWN_TILE } from '#client/client/groundColors'
export { cliffStyleDefs } from '#client/client/cliffStyles'
export { GROUND_REPEAT, type GroundLooks, groundLooks, layeredPixels, texturePixels } from '#client/client/groundLooks'
export type { MaterialFacts } from '#client/client/modelAnatomy'
export type { ScreenLine, ScreenRect, ScreenText } from '#client/client/Overlay'
