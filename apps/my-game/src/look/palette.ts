/**
 * The palette (`assets.md` §2): every parts look draws from it, so that the peoples read apart from the camera. RGB,
 * 0 to 1, as `ShapeDef.color` takes it
 */
export type { Rgb } from '@v12-engine/client'
import type { Rgb } from '@v12-engine/client'

/** Aldaren cloth */
export const ALDAREN_BLUE: Rgb = [0.36, 0.45, 0.58]
/** Aldaren wool, canvas */
export const UNDYED: Rgb = [0.78, 0.74, 0.66]
/** Aldaren stone */
export const WHITEWASH: Rgb = [0.9, 0.88, 0.82]
/** The Hearth's fire, lanterns */
export const HEARTH_GOLD: Rgb = [1.0, 0.72, 0.3]
/** Aldaren timber */
export const DRIFTWOOD: Rgb = [0.55, 0.5, 0.44]
/** Varrek wool */
export const RUSSET: Rgb = [0.6, 0.3, 0.18]
/** Varrek leather, fur */
export const VARREK_BLACK: Rgb = [0.16, 0.14, 0.13]
/** Varrek metal */
export const BRONZE: Rgb = [0.7, 0.5, 0.25]
/** Kraal walls */
export const TURF: Rgb = [0.38, 0.42, 0.25]
/** Cassandrel stone */
export const IVORY: Rgb = [0.9, 0.86, 0.74]
/** Cassandrel copper */
export const VERDIGRIS: Rgb = [0.35, 0.6, 0.5]
/** Corvane */
export const BONE_WHITE: Rgb = [0.92, 0.9, 0.84]
/** Corvane metal */
export const CORVANE_BRONZE: Rgb = [0.62, 0.48, 0.3]
/** The Concord */
export const IRON: Rgb = [0.25, 0.26, 0.28]
/** Faces, hands */
export const SKIN: Rgb = [0.87, 0.68, 0.53]
export const SKIN_DARK: Rgb = [0.6, 0.42, 0.3]

/** Greys the recipes need besides the palette: stone, slate, the dyke's face */
export const STONE_GREY: Rgb = [0.55, 0.54, 0.52]
export const SLATE: Rgb = [0.4, 0.42, 0.45]
