/**
 * A picture's own sampling on the renderer of our own (`@v12-engine/render` `PictureSampling`, `Renderer.picture`'s
 * `sampling`, `Renderer.sampler`, `Picture.dispose`): the sharing gap's rest (modelSharing), where every picture was
 * read through the renderer's one sampler. A glTF file's sampler (its wraps, filters and mips) is the sampling its
 * pictures are drawn with (`samplingOf`, `ModelMaterial.sampling`: a unit's model's material binds its sampler); one
 * sampler a sampling (`samplingKey`: what is left out the renderer's own, repeating, trilinear, 4 times anisotropic;
 * no anisotropy with a nearest filter); a picture freed on the card when asked, once.
 */
import { samplingKey } from '@v12-engine/render'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { samplingOf } from '#client/lite/scenery/gltf'

describe('a picture’s own sampling', () => {
	it('is its glTF sampler’s: wraps, filters, mips', () => {
		expect(samplingOf(undefined)).toBeUndefined()
		expect(samplingOf({ wrapS: 33071, wrapT: 33648, magFilter: 9728, minFilter: 9984 })).toEqual({ wrapU: 'clamp', wrapV: 'mirror', magFilter: 'nearest', minFilter: 'nearest', mips: 'nearest' })
		expect(samplingOf({ magFilter: 9729, minFilter: 9987 })).toEqual({ wrapU: 'repeat', wrapV: 'repeat', magFilter: 'linear', minFilter: 'linear', mips: 'linear' })
		expect(samplingOf({ minFilter: 9729 })?.mips).toBe('none')
	})

	it('is one sampler for each alike, the renderer’s own where it says nothing, no anisotropy where it is nearest', () => {
		expect(samplingKey({})).toBe(samplingKey(undefined))
		expect(samplingKey({ wrapU: 'repeat', anisotropy: 4 })).toBe(samplingKey(undefined))
		expect(samplingKey({ wrapU: 'clamp' })).not.toBe(samplingKey(undefined))
		expect(samplingKey({ magFilter: 'nearest', anisotropy: 16 }).endsWith(' 1')).toBe(true)
		expect(samplingKey({ anisotropy: 99 }).endsWith(' 16')).toBe(true)
		const renderer = createTestRenderer()
		expect(renderer.sampler({ wrapU: 'clamp' })).toEqual(renderer.sampler({ wrapU: 'clamp' }))
	})

	it('is the picture’s as it is made, and the picture is freed when asked', async () => {
		const renderer = createTestRenderer()
		const picture = await renderer.picture({ width: 2, height: 2 } as ImageData, { wrapU: 'clamp', wrapV: 'clamp' })
		expect(picture.sampler).toEqual(renderer.sampler({ wrapU: 'clamp', wrapV: 'clamp' }))
		expect(renderer.recorded.pictures[0].sampling).toBe(samplingKey({ wrapU: 'clamp', wrapV: 'clamp' }))
		picture.dispose()
		picture.dispose()
		expect(renderer.recorded.pictures[0].disposed).toBe(true)
	})
})
