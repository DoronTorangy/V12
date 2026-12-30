/** A game's own renderers on the renderer of our own: see `kit.ts` */
export {
	createKitDraw,
	KIT_FLOATS,
	KIT_ORDER,
	KIT_PICTURED,
	KIT_SHAPES,
	type KitCopy,
	type KitDraw,
	type KitHit,
	type KitPicture,
	type KitPictureSource,
	type KitPointerHandlers,
	type KitLook,
	type KitPaint,
	type KitPlace,
	type KitRenderer,
	type KitRgb,
	type KitShapeSet
} from './draw'
export {
	GrowingRings,
	type KitFx,
	type KitGuard,
	type KitLamps,
	type KitRings,
	type LiteFeatureRenderer,
	LiteFeatures,
	type LiteRendererFactory,
	type LiteRenderKit,
	type KitView
} from './kit'
export { KitPointer, type KitRayAt } from './pointer'
export { LITE_MARKS, LITE_RINGS, LITE_UNITS, type LiteMarksService, type LiteRingsService, LiteServices, liteService, type LiteUnitsService, type Service } from './services'
export { box, cylinder, disc, type KitShape, merged, panel, type PlacedShape, plane, sphere, strip, torus } from './shapes'
