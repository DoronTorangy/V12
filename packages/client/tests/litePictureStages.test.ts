/**
 * Which of the picture's passes run, with no card (`pictureStages`, `packages/render/src/picture.ts`: what its chain's
 * frame does each frame, as a pure function of the settings and of what is there): the lite twin of what the old
 * picture tests pinned of the passes that run.
 *
 * - `occlusion.test.ts`, in part: its passes (the occlusion and its two blurs, at the quality's share, combined by the
 *   finish), and none until its targets are there;
 * - `taaShader.test.ts` and `temporalTarget.test.ts`, in part: the temporal blend first, the next pass reading what
 *   it wrote; reading the velocity while the layers draw it, and none of it after; off with `taa`;
 * - `pictureZones.test.ts`, in part: a zone's look drawn by the picture as the camera looks into it, and none outside
 *   (`PictureZones` and `LitePicture` into the settings the stages are decided by);
 * - `transitionArmed.test.ts`, in part: the screen's stages take the picture while a cinematic keeps it for a cut and
 *   for a transition, and nothing of theirs runs where nothing is asked (`screenTakes`); the picture's last pass then
 *   draws into theirs.
 *
 * Not here: the passes' shaders (their WGSL: `liteShaderText`'s kind), the occlusion's hemisphere and the blend's
 * colour space (Babylon's to match, which the renderer's own shaders do not take from), and what the screen's stages
 * draw of a transition (`liteCinematics`).
 */
import { createScreenStages, type PictureSettings, pictureStages, PLAIN_PICTURE, screenTakes } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { PictureZones } from '#client/client/pictureZones'
import { LitePicture } from '#client/lite/world/picture'

const plain = (more: Partial<PictureSettings> = {}): PictureSettings => ({ ...PLAIN_PICTURE, tint: [1, 1, 1], vignetteColour: [0, 0, 0], ...more })

describe('the picture’s passes for its settings (pictureStages)', () => {
	it('a plain look: the blend and FXAA onto the screen; with neither, the plain showing alone', () => {
		expect(pictureStages(plain()).passes).toEqual(['blend', 'fxaa'])
		const none = pictureStages(plain({ taa: false, fxaa: false }))
		expect(none.passes).toEqual(['show'])
		expect(none).toMatchObject({ blend: false, occlusion: false, bloom: false, finish: false, sharpen: false, show: true, processed: false, keeps: false })
	})

	it('a look that processes the picture: the finish, onto the screen where nothing follows, into its own before FXAA or the sharpening', () => {
		expect(pictureStages(plain({ tone: 'aces', fxaa: false })).finish).toBe('screen')
		expect(pictureStages(plain({ tone: 'aces' }))).toMatchObject({ finish: 'own', processed: true, passes: ['blend', 'finish', 'fxaa'] })
		const sharp = pictureStages(plain({ exposure: 1.2, sharpen: 0.4, fxaa: false }))
		expect(sharp).toMatchObject({ finish: 'own', sharpen: 'screen', passes: ['blend', 'finish', 'sharpen'] })
		// a picture smaller than the screen: the finish and the sharpening into their own, FXAA or the showing bring it up
		const small = pictureStages(plain({ contrast: 1.1, sharpen: 0.4, fxaa: false }), { scaled: true })
		expect(small).toMatchObject({ finish: 'own', sharpen: 'own', show: true, passes: ['blend', 'finish', 'sharpen', 'show'] })
		// the finished targets not there yet: the finish onto the screen where it may, else not
		expect(pictureStages(plain({ tone: 'aces', fxaa: false }), { finished: false }).finish).toBe('screen')
		expect(pictureStages(plain({ tone: 'aces' }), { finished: false }).finish).toBe(false)
		// the glow the layers drew is added by the finish
		expect(pictureStages(plain(), { glow: true }).passes).toEqual(['blend', 'finish', 'fxaa'])
	})

	it('the bloom: what is bright, blurred across and down, added by the finish; none while its targets are not there', () => {
		expect(pictureStages(plain({ bloom: 0.5 })).passes).toEqual(['blend', 'bloom', 'bloom, blur across', 'bloom, blur down', 'finish', 'fxaa'])
		expect(pictureStages(plain({ bloom: 0.5 }), { bloom: false }).passes).toEqual(['blend', 'fxaa'])
	})
})

describe('the ambient occlusion’s passes (occlusion.test.ts)', () => {
	it('the occlusion and its two blurs at its quality (after its depths), combined by the finish; none until its targets are there, none at 0', () => {
		const on = pictureStages(plain({ occlusion: 0.6 }))
		expect(on.occlusion).toBe('high')
		expect(on.passes).toEqual(['blend', 'occlusion, depth', 'occlusion, block', 'occlusion', 'occlusion, blur across', 'occlusion, blur down', 'finish', 'fxaa'])
		expect(pictureStages(plain({ occlusion: 0.6, occlusionQuality: 'low' })).occlusion).toBe('low')
		expect(pictureStages(plain({ occlusion: 0.6 }), { occlusion: false }).passes).toEqual(['blend', 'fxaa'])
		expect(pictureStages(plain({ occlusion: 0 })).occlusion).toBe(false)
		// before the bloom, which reads its mask
		expect(pictureStages(plain({ occlusion: 0.6, bloom: 1 })).passes.slice(1, 9)).toEqual([
			'occlusion, depth',
			'occlusion, block',
			'occlusion',
			'occlusion, blur across',
			'occlusion, blur down',
			'bloom',
			'bloom, blur across',
			'bloom, blur down'
		])
	})
})

describe('the temporal blend’s pass (taaShader.test.ts, temporalTarget.test.ts)', () => {
	it('first after the view’s, the next pass reading it; the velocity read while the layers draw it, and none after; off with taa or before its targets', () => {
		expect(pictureStages(plain()).blend).toBe('still')
		expect(pictureStages(plain(), { velocity: true }).blend).toBe('moving')
		expect(pictureStages(plain(), { velocity: false }).blend).toBe('still')
		expect(pictureStages(plain({ tone: 'aces' })).passes[0]).toBe('blend')
		expect(pictureStages(plain({ taa: false })).blend).toBe(false)
		expect(pictureStages(plain(), { blend: false }).passes).toEqual(['fxaa'])
	})
})

describe('a picture zone’s look drawn by the picture (pictureZones.test.ts: the picture in a zone)', () => {
	it('as the camera looks into it, and not outside it', () => {
		const into = plain()
		const picture = new LitePicture(into)
		const zones = new PictureZones()
		zones.set([{ id: 1, shape: { kind: 'circle', x: 0, z: 0, radius: 10 }, blend: 0, look: { bloom: 1 } }], [])
		picture.frame(undefined, zones.looks, 0)
		expect(pictureStages(into).bloom).toBe(false)
		zones.frame({ x: 0, z: 0 })
		picture.frame(undefined, zones.looks, 0)
		expect(into.bloom).toBe(1)
		expect(pictureStages(into).passes).toContain('bloom')
		zones.frame({ x: 50, z: 0 })
		picture.frame(undefined, zones.looks, 0)
		expect(pictureStages(into).bloom).toBe(false)
	})
})

describe('the screen’s stages while a cinematic plays (transitionArmed.test.ts)', () => {
	it('take the picture where they keep it for a cut and for a transition, and nothing of theirs runs where nothing is asked', () => {
		const stages = createScreenStages()
		expect(screenTakes(undefined)).toBe(false)
		expect(screenTakes(stages)).toBe(false)
		expect(pictureStages(plain(), { screen: screenTakes(stages) }).onto).toBe('screen')
		// a cinematic: the picture kept for a cut, its last pass into the stages
		stages.keep = true
		expect(screenTakes(stages)).toBe(true)
		expect(pictureStages(plain(), { screen: screenTakes(stages) }).onto).toBe('screen stages')
		// a transition, kept or not
		stages.keep = false
		stages.transition = { kind: 2, t: 0.5, colour: [0, 0, 0], angle: 0, at: [0.5, 0.5], soft: 0.02, shape: 0, reverse: false, old: 'kept' } as never
		expect(screenTakes(stages)).toBe(true)
		stages.transition = undefined
		stages.blur = 0.005
		expect(screenTakes(stages)).toBe(false)
		stages.blur = 4
		expect(screenTakes(stages)).toBe(true)
	})
})
