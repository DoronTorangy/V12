/**
 * Values of the client's the editor shows and edits by (a setting's default, a sun's place, a material's name for
 * every material…), here as they are in the client's own modules, so that the editor's files that read them fetch none
 * of the client's drawing (`sides.ts`). `tests/clientValues.test.ts` holds each to the client's
 * own, by its value and, for a sum, by its text: a change there fails it until it is made here too
 */
import type { EngineFace } from '#editor/lite/engineFace'
import type { MapPictureLook, MapSeeThrough, MapShadows, MaterialDef, ModelDef } from '@v12-engine/client'

/**
 * The sun's turn about the map, in degrees, where the map does not say (the client's `SUN_AROUND`)
 *
 * @beta
 */
export const SUN_AROUND = 54
/**
 * The sun's height over the horizon, in degrees, where the map does not say (the client's `SUN_UP`)
 *
 * @beta
 */
export const SUN_UP = 56
/** A cloud layer's look where the map does not say (`CLOUD_LAYER` of `cloudLayer.ts`) */
export const CLOUD_LAYER = { height: 20, scale: 24, cover: 0.5, opacity: 0.6, softness: 4 }
/** A volume of clouds' thickness where the map does not say (`CLOUD_VOLUME` of `cloudVolume.ts`) */
export const CLOUD_VOLUME = { thickness: 5 }
/** The picture's look where the map says nothing (`PLAIN_PICTURE` of `picture.ts`) */
export const PLAIN_PICTURE: Readonly<Required<Omit<MapPictureLook, 'grade'>>> & { grade?: string } = {
	tone: 'none',
	exposure: 1,
	contrast: 1,
	saturation: 1,
	tint: [1, 1, 1],
	tintAmount: 0,
	gradeAmount: 1,
	bloom: 0,
	bloomThreshold: 0.9,
	bloomSpread: 1,
	vignette: 0,
	vignetteColor: [0, 0, 0],
	sharpen: 0,
	occlusion: 0,
	occlusionRadius: 2
}
/** The shadows' settings where the map says nothing (`SHADOW_DEFAULTS` of `WorldShadows.ts`) */
export const SHADOW_DEFAULTS: Readonly<Required<MapShadows>> = {
	cull: true,
	small: 2,
	near: 70,
	smallFade: 10,
	unitsCascades: 2,
	distance: 0,
	cascades: 0,
	fade: 12
}
/** Seeing through what stands in the way, where the map says nothing (`SEE_THROUGH_DEFAULTS` of `seeThrough.ts`) */
export const SEE_THROUGH_DEFAULTS: Readonly<Required<Omit<MapSeeThrough, 'on'>>> = Object.freeze({
	who: 'own',
	style: 'fade',
	opacity: 0.3,
	fade: 0.25,
	radius: 1.6,
	trees: true,
	doodads: true,
	buildings: false,
	near: 0,
	pointer: 0,
	silhouettes: 0
})
/**
 * Times a ground's picture repeats across a cell where its look does not say (the client's `GROUND_REPEAT`)
 *
 * @beta
 */
export const GROUND_REPEAT = 4
/** The seed a tile's pattern is made with (`seedOf` of `TerrainView.ts`) */
export const seedOf = (id: string) => [...id].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7)
/**
 * What marks a level of detail made in the page where a level's file would be named (the client's `MADE_HERE`)
 *
 * @beta
 */
export const MADE_HERE = '#lod@'
/** How many times the view's own pixels a picture of it has (`VIEW_CAPTURE_SCALES` of `viewCapture.ts`) */
export const VIEW_CAPTURE_SCALES = [1, 2, 4] as const
/** The name of a model's material that stands for every material of it (`EVERY_MATERIAL` of `modelMaterials.ts`) */
export const EVERY_MATERIAL = '*'
/** A material's look on a model, every material's under its own (`materialDefOf` of `modelMaterials.ts`) */
export function materialDefOf(model: Pick<ModelDef, 'material'>, name: string): MaterialDef | undefined {
	const all = model.material?.[EVERY_MATERIAL]
	const own = name === EVERY_MATERIAL ? undefined : model.material?.[name]
	if (!all || !own) return own ?? all
	return { ...all, ...own }
}
/** How big a picture of the view at a scale is, no wider or taller than the GPU draws into (`viewCaptureSize` of `viewCapture.ts`) */
export function viewCaptureSize(
	engine: Pick<EngineFace, 'getRenderWidth' | 'getRenderHeight' | 'getCaps'>,
	scale = 1
): { width: number; height: number } {
	const width = engine.getRenderWidth() || 1
	const height = engine.getRenderHeight() || 1
	const most = engine.getCaps().maxRenderTextureSize || 4096
	const fit = Math.min(scale, most / width, most / height)
	return { width: Math.round(width * fit), height: Math.round(height * fit) }
}
