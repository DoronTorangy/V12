/** How a picture is sampled, as data: what the renderer makes its samplers of, and the test renderer records */

/**
 * How a picture is sampled (a glTF file's sampler, Babylon's texture's `wrapU`, `wrapV`, `samplingMode`,
 * `anisotropicFilteringLevel`): what is left out is the renderer's own, repeating, linear between texels and mips, 4
 * times anisotropic
 *
 * @beta
 */
export interface PictureSampling {
	/** Past its left and right edges: again (`repeat`), its edge (`clamp`), mirrored (`mirror`) */
	wrapU?: 'repeat' | 'clamp' | 'mirror'
	/** Past its top and bottom edges, as `wrapU` across */
	wrapV?: 'repeat' | 'clamp' | 'mirror'
	/** Between its texels up close (larger on the screen than they are) */
	magFilter?: 'linear' | 'nearest'
	/** Between its texels far off (smaller on the screen than they are), as `magFilter` up close */
	minFilter?: 'linear' | 'nearest'
	/** Between its mips: `linear`, `nearest`, or none (`none`: its largest alone) */
	mips?: 'linear' | 'nearest' | 'none'
	/** How anisotropic, 1 to 16: 1 where a filter is `nearest` (the card's rule) */
	anisotropy?: number
}

/**
 * A sampling's key: the same sampling, the same sampler; what is left out the renderer's own
 *
 * @beta
 */
export function samplingKey(sampling: PictureSampling | undefined): string {
	const s = sampling ?? {}
	const nearest = s.magFilter === 'nearest' || s.minFilter === 'nearest' || s.mips === 'nearest'
	const anisotropy = nearest ? 1 : Math.min(Math.max(Math.round(s.anisotropy ?? 4), 1), 16)
	return [s.wrapU ?? 'repeat', s.wrapV ?? 'repeat', s.magFilter ?? 'linear', s.minFilter ?? 'linear', s.mips ?? 'linear', anisotropy].join(' ')
}
