/**
 * `@v12-engine/client`: everything a game needs of the screen. Launching a game (`launch`, `loadGame`), what a game's
 * view is described with, and the parts a page puts a game together from another way. A game is drawn by the
 * renderer of the library's own (`@v12-engine/render`, WebGPU): the client on it (`GameClient`, `createLiteClient`),
 * what a view says for it beside its looks (`liteView`), the kit a game's own renderers draw with (`LiteRenderKit`).
 *
 * The client's own parts are in `packages/client/src/client`; what shows a game with its HUD is in `packages/client/src/ui`. This is where they are
 * one library. Nothing here loads the HUD until a game is launched: a game's view names this, and is read where
 * there is no page too
 */
export * from '#client/client/index'
export type { LaunchOptions, Launched } from '#client/ui/launch'
export { launch } from '#client/ui/launch'
export type { GameMountProps, LoadingLook, LoadingProps, LoadProgress } from '#client/ui/GameMount.tsx'
export type { ErrorLook, ErrorScreenProps } from '#client/ui/ErrorScreen.tsx'
export { runAsked, type RunAsked } from '#client/client/runAsked'
export { RUN_CHANNEL, type RunMessage, watchRun } from '#client/client/runWatch'

// the client on the renderer, and what a game's view and its own code draw with
export {
	type ClientKit,
	type ClientPicture,
	createLiteClient,
	type LiteClientOptions,
	LiteGameClient,
	liteView,
	type LiteViewParts
} from '#client/lite/client/LiteGameClient'
export { LITE_PRESET_DECALS, LITE_SHARP_GROUND, LITE_TILE_LOOKS, litePresetView, litePresetView as presetView } from '#client/lite/client/presets'
export { notYetSaid } from '#client/lite/client/notYet'
export type { Placement, UnitVisual } from '#client/lite/units/looks'
// a unit's bones as a game turns them after its clips (`client.renderer.kit.afterClips`)
export type { BonePoint, LiteBones } from '#client/lite/units/bones'
export { DAYLIGHT_COLORS } from '#client/lite/world/daylight'
export { linkFx } from '#client/lite/fx/links'
// weather and a sky of a game's own in code for this renderer (`LiteViewParts.weather`, `.sky`)
export type { LiteWeatherFactory, LiteWeatherView } from '#client/lite/fx/weather'
export type { LiteSkyFactory, LiteSkyView } from '#client/lite/fx/worldFx'
// water of a game's own (docs/world/water.md): its swell, the picture of its small waves and foam
export { SEA_SWELL, type SeaSwell, Swell, SWELL_FLOATS, SWELL_TRAINS, type SwellPoint, swellWgsl } from '#client/lite/water/swell'
export { RIPPLE_SIZE, ripplePicture, RIPPLES_WGSL } from '#client/lite/water/ripples'
// an effect's own code for this renderer (`FxDef.make`, a part's `make`), and what it draws with: a material kind of WGSL
export { liteMake, type LiteFxContext } from '#client/lite/fx/FxView'
export { FRAME, type Batch, type Geometry, type Material, type MaterialKind, type Renderer } from '@v12-engine/render'
export type { KitView, LiteFeatureRenderer, LiteRendererFactory, LiteRenderKit } from '#client/lite/kit/kit'
// what a game's own renderer draws with (`LiteRenderKit.draw`): the shapes, how a copy of one is placed and painted,
// the pictures on them, and what the pointer does to them (`KitCopy.on`)
export type {
	KitCopy,
	KitDraw,
	KitHit,
	KitLook,
	KitPaint,
	KitPicture,
	KitPictureSource,
	KitPlace,
	KitPointerHandlers,
	KitRgb,
	KitShapeSet
} from '#client/lite/kit/draw'
export { box, cylinder, disc, type KitShape, merged, panel, type PlacedShape, plane, sphere, strip, torus } from '#client/lite/kit/shapes'
// the client's own, from the files they are made in
export { prepareGame } from '#client/client/prepare'
export { assembleClient } from '#client/client/run'
export { importMap, loadMap, saveMap } from '#client/client/maps/storage'
export { loadPack } from '#client/client/maps/packs'
export { loadedGame, registerGame, registerMod } from '#client/client/game'
export { hotView } from '#client/client/hot'
export { layFiles } from '#client/client/files/viewFile'
export { LOOKS_FILE } from '#client/client/looksFile'
export { HUD_FILE } from '#client/client/hudFile'
export { QUALITY_FILE } from '#client/client/qualityFile'
export { FLOATS_FILE } from '#client/client/floatsFile'
export { PINGS_FILE } from '#client/client/pingsFile'
export { FX_FILE } from '#client/client/fx/file'
export { CELL_LAYERS_FILE } from '#client/client/cellLayersFile'
export { SOUNDS_FILE } from '#client/client/soundDefs'
export { presetFx } from '#client/client/fx/presets'
export { presetFloats } from '#client/client/game/floatSets'
export { presetPings } from '#client/client/game/pingDefs'
export { defineAchievements } from '#client/client/achievements'
export { registerTheme } from '#client/client/theme'
export { stanceButtons } from '#client/client/stances'
export { veterancyRank } from '#client/client/veterancy'
export { captureMinimapLayer, capturePanel } from '#client/client/capture'
export { heroesViewPack } from '#client/client/hands/heroesHud'
// the layers of cells on this renderer (`GameView.lite.layers`), and the ready-made foliage looks, which are data
export { foliage, groundPaint } from '#client/lite/layers/index'
export { presetFoliage } from '#client/client/presetFoliage'
export { loadBeside, loadTurn } from '#client/client/turns'
