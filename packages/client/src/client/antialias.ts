/**
 * The ways of smoothing edges, as settings and files name them: a module of its own, without Babylon, as the
 * settings are read before any game is (`settingsScene`, `quality.ts`)
 */

/**
 * How edges are smoothed (`WorldPicture.antialias`, `QualityKnobs.antialias`): none, a pass after the picture (FXAA),
 * the picture blended with the last frames' under a jittered camera (TAA), or the GPU's four samples of each pixel
 * (MSAA)
 *
 * @beta
 */
export type Antialias = 'off' | 'fxaa' | 'taa' | 'msaa'
/**
 * Every way of smoothing edges, cheapest first
 *
 * @beta
 */
export const ANTIALIAS: readonly Antialias[] = ['off', 'fxaa', 'taa', 'msaa']
/**
 * Each way of smoothing edges, as the settings name it
 *
 * @beta
 */
export const ANTIALIAS_LABELS: Readonly<Record<Antialias, string>> = { off: 'None', fxaa: 'FXAA', taa: 'TAA', msaa: 'MSAA' }
/**
 * The way the edges are smoothed as a setting or a file has it: one of the ways, or `antialias` as it was before there
 * were ways (true for the GPU's samples, false for the pass), else `taa`, medium's and high's (PF5)
 *
 * @beta
 */
export function antialiasOf(value: unknown): Antialias {
	if (value === true) return 'msaa'
	if (value === false) return 'fxaa'
	return ANTIALIAS.includes(value as Antialias) ? (value as Antialias) : 'taa'
}
