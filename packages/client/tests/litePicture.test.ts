/**
 * The lite twin of `picture.test.ts`, in part: the picture's look on the renderer (`lite/world/picture.ts`: the
 * client's `WorldPicture` as numbers into `renderer.post.settings`). The map's look over the game's, blended to the
 * night's; numbers and colours blended, the tone switched half way, a grade faded; a look that says nothing leaves
 * every stage of the picture off but the two smoothings (nothing processed, no occlusion, bloom or sharpening); the
 * quality off draws the plain picture and on again the look; the occlusion only where a look asks and the quality
 * draws it. Which passes the renderer's chain then runs of those settings is `pictureStages` (`litePictureStages`).
 *
 * Not here: a pipeline made and let go of (Babylon's: the renderer's passes read the settings every frame), the
 * temporal blend started over where the light jumps, `adjust` and a game's function (`withPicture`: not on lite), a
 * grade's look-up table (TODO(grade) in the renderer).
 */
import { PLAIN_PICTURE, type PictureSettings } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { blendPicture, LitePicture, pictureAt } from '#client/lite/world/picture'

const settings = (): PictureSettings => ({ ...PLAIN_PICTURE, tint: [1, 1, 1], vignetteColour: [0, 0, 0] })
/** Whether the settings ask anything of the stages between the view and the smoothings */
const stagesOn = (on: PictureSettings) => ({
	processed: on.tone !== 'none' || on.exposure !== 1 || on.contrast !== 1 || on.saturation !== 1 || on.tintAmount > 0 || on.vignette > 0,
	occlusion: on.occlusion > 1e-3,
	bloom: on.bloom > 1e-3,
	sharpen: on.sharpen > 1e-3
})
const NONE = { processed: false, occlusion: false, bloom: false, sharpen: false }

describe('the look of the picture (picture.test.ts)', () => {
	it('is the map’s over the game’s, blended to the night’s as it gets dark', () => {
		const game = { exposure: 1.2, contrast: 1.1, night: { tint: [0.4, 0.5, 1] as [number, number, number], tintAmount: 0.4 } }
		const map = { contrast: 1.3, night: { exposure: 0.8 } }
		expect(pictureAt(game, map, 0)).toEqual({ exposure: 1.2, contrast: 1.3 })
		const night = pictureAt(game, map, 1)
		expect(night.exposure).toBeCloseTo(0.8)
		expect(night.contrast).toBeCloseTo(1.3)
		expect(night.tintAmount).toBeCloseTo(0.4)
		expect(pictureAt(game, map, 0.5).exposure).toBeCloseTo(1)
	})

	it('blends numbers and colours, switches the tone half way, fades a grade in and out', () => {
		const half = blendPicture({ tone: 'none', vignetteColor: [0, 0, 0] }, { tone: 'aces', vignetteColor: [1, 0, 0], grade: 'night.3dl' }, 0.25)
		expect(half.tone).toBe('none')
		expect(half.vignetteColor![0]).toBeCloseTo(0.25)
		expect(half.grade).toBeUndefined()
		const late = blendPicture({}, { grade: 'night.3dl' }, 0.75)
		expect(late.grade).toBe('night.3dl')
		expect(late.gradeAmount).toBeCloseTo(0.5)
	})

	it('does nothing while it says nothing that does', () => {
		const into = settings()
		const picture = new LitePicture(into)
		picture.frame(undefined, [], 0)
		expect(stagesOn(into)).toEqual(NONE)
		picture.look = { exposure: 1, bloomThreshold: 0.5 }
		picture.frame(undefined, [], 0.01)
		expect(stagesOn(into)).toEqual(NONE)
		picture.look = { bloom: 0.5 }
		picture.frame(undefined, [], 0.02)
		expect(stagesOn(into)).toEqual({ ...NONE, bloom: true })
		picture.look = { tone: 'aces' }
		picture.frame(undefined, [], 0.03)
		expect(stagesOn(into)).toEqual({ ...NONE, processed: true })
	})
})

describe('LitePicture (picture.test.ts: WorldPicture)', () => {
	it('asks each stage only while its look asks it; none with the quality off, and back as it comes on', () => {
		const into = settings()
		const picture = new LitePicture(into)
		picture.look = { bloom: 1, bloomThreshold: 0.6 }
		picture.frame(undefined, [], 0)
		expect(stagesOn(into)).toEqual({ ...NONE, bloom: true })
		expect(into.bloomThreshold).toBeCloseTo(0.6)
		// a tone over it from the map: processed too
		picture.frame({ tone: 'aces', exposure: 1.4 }, [], 0)
		expect(stagesOn(into)).toEqual({ ...NONE, bloom: true, processed: true })
		expect(into.tone).toBe('aces')
		expect(into.exposure).toBeCloseTo(1.4)
		// the quality: none of it, then back
		picture.quality(false, true)
		picture.frame({ tone: 'aces', exposure: 1.4 }, [], 0)
		expect(stagesOn(into)).toEqual(NONE)
		picture.quality(true, true)
		picture.frame({ tone: 'aces', exposure: 1.4 }, [], 0)
		expect(stagesOn(into).bloom).toBe(true)
		// nothing asked: nothing
		picture.look = {}
		picture.frame(undefined, [], 0.5)
		expect(stagesOn(into)).toEqual(NONE)
	})

	it('a night of its own as the lamps come up', () => {
		const into = settings()
		const picture = new LitePicture(into)
		picture.look = { vignette: 0.2, night: { vignette: 0.6, saturation: 0.5 } }
		picture.frame(undefined, [], 0)
		expect(into.vignette).toBeCloseTo(0.2)
		picture.frame(undefined, [], 1)
		expect(into.vignette).toBeCloseTo(0.6)
		expect(into.saturation).toBeCloseTo(0.5)
	})

	it('ambient occlusion only where a look asks for it and its quality is on', () => {
		const into = settings()
		const picture = new LitePicture(into)
		picture.look = { occlusion: 1, occlusionRadius: 3, bloom: 0.5 }
		picture.quality(true, false)
		picture.frame(undefined, [], 0)
		expect(stagesOn(into).occlusion).toBe(false)
		picture.quality(true, true)
		picture.frame(undefined, [], 0)
		expect(stagesOn(into).occlusion).toBe(true)
		expect(into.occlusion).toBe(1)
		expect(into.occlusionRadius).toBe(3)
		picture.look = { occlusion: 0, bloom: 0.5 }
		picture.frame(undefined, [], 0.1)
		expect(stagesOn(into)).toEqual({ ...NONE, bloom: true })
	})
})
