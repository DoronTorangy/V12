/**
 * `@v12-engine/client/lite-views`: the client's views on the renderer of our own (`packages/client/src/lite`) that a
 * page assembles another way than the lite client does: the map editor's stage (`@v12-engine/editor`, with `?lite`)
 * draws the map with the world's view, its camera and picking, the units' kit of shapes, the effects and the model
 * pictures. Loads no module of Babylon's (`scripts/lint/lite.mjs`).
 *
 * @alpha
 */
export { CameraMaths, FARTHEST_ZOOM, RtsCamera, type ViewCamera } from '#client/lite/camera/index'
export { notYet, notYetPart } from '#client/lite/client/notYet'
// lines in the world a few pixels wide: the editor's handles, paths and panels', the client's debug views
export { boxEdges, LINE_FLOATS, LineStream, type LineStreamOptions, writeLine } from '#client/lite/kit/lineStream'
export { createWorldFx, type WorldFx } from '#client/lite/fx/worldFx'
export type { GroundView } from '#client/lite/ground/index'
export { mat4 } from '#client/lite/maths/index'
export { type PickHit, type PickRay, rayHitsBox } from '#client/lite/picking/index'
export { modelPicture, ModelPreviews } from '#client/lite/previews/index'
export type { ModelInfo } from '#client/lite/previews/ModelPreviews'
export type { SceneryView } from '#client/lite/scenery/index'
export { createDrawKit, type DrawKit, type DrawnCopy, type ShapeSet, solid, type UnitsView, type UnitVisual } from '#client/lite/units/index'
export { backdropOf, createLiteWorldView, type LiteWorldView } from '#client/lite/world/index'
// the client's sums the editor reads on this renderer: the lite client's own, as Babylon's client's
export { fxLength, partLife, partStart } from '#client/lite/fx/index'
export { fitAboutHit, hitAtOf } from '#client/lite/units/Animator'
// what the editor's model stage draws a model with in a panel's side view (`packages/editor/src/lite/modelStage.ts`):
// the units' models, rigs, clips and their player, the solids, and the effects drawn in a side view
export { FxView } from '#client/lite/fx/index'
export { Animator as LiteAnimator } from '#client/lite/units/Animator'
export { type ModelPoint, pointInto, pointOn, PoseRows, type UnitModel, UnitModels, UNIT_MODEL, UNIT_PARTS, clipsOnto } from '#client/lite/units/index'
export { PART_SHADOWS } from '#client/lite/units/parts'
export { composeInto } from '#client/lite/units/place'
export { MODEL_BINDINGS, PART_BINDINGS } from '#client/lite/units/shaders'
export { type Clip as SkeletonClip, CLIP_FPS, CUBIC, LINEAR, maskOf, POSE_FLOATS, posedWorlds, type Rig, ROTATION, Skeleton, STEP, type Track, TRANSLATION } from '#client/lite/units/skeleton'
export { modelBounds } from '#client/lite/previews/unitFigures'
// the layers of cells the editor's view draws (grass, bushes, paints), by the parts a game's view gives them
export { LiteCellLayers, type LiteLayerFactories } from '#client/lite/layers/index'
// a cinematic's screen and its transitions, for the editor's preview of one
export { LiteScreenPass, LiteTransitionPass, refusedScreenProcess } from '#client/lite/cinematics/index'
export { ViewTimers } from '#client/client/viewTimers'
// the live portraits of the editor's panels and its cinematic preview
export { PortraitStage, unitFigures } from '#client/lite/previews/index'
// what the benches measure of the lite views (`packages/bench/bench/lite*.bench.ts`, the twins of the old benches on
// Babylon's NullEngine): the units fed by a session, the kit's shapes, the fog's field, the layers' paint and foliage,
// the floats in the world and the levels of detail
export { UnitsView as LiteUnitsView } from '#client/lite/units/UnitsView'
export { visualsOf } from '#client/lite/client/modelUnits'
export { createKitDraw, type KitDraw } from '#client/lite/kit/draw'
export { FogField } from '#client/lite/world/FogField'
export { FoliageView } from '#client/lite/foliage/index'
export { groundPaint } from '#client/lite/foliage/groundPaint'
export { LiteFloatWorld } from '#client/lite/fx/floatWorld'
export { pickLevel, shadowLevel } from '#client/lite/scenery/levels'
// the debug views as menus list them (the editor's View › Debug view, the game's debug panel)
export { LITE_DEBUG_VIEWS as DEBUG_VIEWS, type LiteDebugViewKind as DebugViewKind } from '#client/lite/client/debugViews'
// the client's numbers the editor keeps copies of (its sun, its cloud layer and volume, a level made in the page), held
// equal to them by the editor's tests
export { CLOUD_LAYER, SUN_AROUND, SUN_UP } from '#client/lite/world/environment'
export { CLOUD_VOLUME } from '#client/lite/sky/cloudNoise'
export { MADE_HERE } from '#client/lite/scenery/levels'
