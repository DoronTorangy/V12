/**
 * What the editor's stage takes of the client's views (`@v12-engine/client/lite-views`) and
 * of the renderer itself: the one file of the editor that names them
 */
export { createRenderer, createScreenStages, type Batch, type Geometry, type Material, type Renderer, type SideView, type Stream } from '@v12-engine/render'
export {
	backdropOf,
	CameraMaths,
	createDrawKit,
	createLiteWorldView,
	createWorldFx,
	type DrawKit,
	fitAboutHit,
	fxLength,
	type DrawnCopy,
	FARTHEST_ZOOM,
	type GroundView,
	hitAtOf,
	type LiteWorldView,
	mat4,
	modelPicture,
	ModelPreviews,
	notYet,
	notYetPart,
	partLife,
	partStart,
	type PickHit,
	type PickRay,
	rayHitsBox,
	RtsCamera,
	type SceneryView,
	type ShapeSet,
	solid,
	type UnitsView,
	type UnitVisual,
	type ViewCamera,
	type WorldFx
} from '@v12-engine/client/lite-views'
// lines in the world, a few pixels wide: the client's stream, which its debug views draw with too
export { boxEdges, LINE_FLOATS, LineStream, type LineStreamOptions, writeLine } from '@v12-engine/client/lite-views'
// the model stage's (`modelStage.ts`): a model with its rig and clips in a panel's side view, and the effects drawn there
export {
	type SkeletonClip as Clip,
	CLIP_FPS,
	clipsOnto,
	composeInto,
	CUBIC,
	FxView,
	LINEAR,
	LiteAnimator,
	maskOf,
	MODEL_BINDINGS,
	modelBounds,
	type ModelPoint,
	PART_BINDINGS,
	PART_SHADOWS,
	POSE_FLOATS,
	posedWorlds,
	pointInto,
	pointOn,
	PoseRows,
	type Rig,
	ROTATION,
	Skeleton,
	STEP,
	type Track,
	TRANSLATION,
	UNIT_MODEL,
	UNIT_PARTS,
	type UnitModel,
	UnitModels
} from '@v12-engine/client/lite-views'
// the layers of cells in the editor's view (`LiteEditorDrawing`)
export { LiteCellLayers, type LiteLayerFactories } from '@v12-engine/client/lite-views'
// a cinematic's screen and its transitions in the editor's preview (`index.ts`: `cinematicPasses`)
export { LiteScreenPass, LiteTransitionPass, refusedScreenProcess, ViewTimers } from '@v12-engine/client/lite-views'
// the live portraits of the editor (`LiteEditorDrawing`'s scene stand-in: `portraitStage`)
export { PortraitStage, unitFigures } from '@v12-engine/client/lite-views'
