/**
 * The lite twin of `sky.test.ts` (with `liteSkyWater`'s colours over the height): the sky's dome on the renderer
 * (`lite/sky/SkyView.ts`, over the test renderer). Its clouds' picture (the client's `skyClouds`, which lite draws)
 * has more of them the more it is covered and none below the horizon, where the dome's WGSL draws the horizon's one
 * colour; the colours change for nothing and only another cover makes a picture again, the last three kept, a quick
 * change the colours alone; a sky without clouds its one colour; clouds made elsewhere (the ground's worker) drawn as
 * they come, and not those of a cover asked for before another.
 *
 * Obsolete on lite: the dome scaled with the camera's far plane (a view from far: `SkyDome.frame`, the mesh's
 * scaling): the lite sky is a box round the eye whose every corner is put at the far end of the view's depth in its
 * vertex shader, whatever the far plane, so there is nothing to scale.
 */
import { createTestRenderer, type TestTexture } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { skyClouds } from '#client/client/skyClouds'
import { type SkyOptions, skySource, SkyView } from '#client/lite/sky/SkyView'

/** How much of the sky above the horizon is cloud: texels whose cloud is more than half there */
function cloudy(cover: number): number {
	const width = 256
	const height = 128
	const pixels = skyClouds(cover, width, height)
	let cloud = 0
	for (let y = 0; y < height / 2; y++) for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4 + 3] > 128) cloud++
	return cloud / ((width * height) / 2)
}

const settle = async () => {
	for (let i = 0; i < 5; i++) await Promise.resolve()
}

function dome(clouds?: SkyOptions['clouds']) {
	const renderer = createTestRenderer()
	const sky = new SkyView(renderer, { clouds: clouds ?? ((_cover, width, height) => new Uint8Array(width * height * 4)) })
	const pictures = () =>
		(renderer.recorded.textures as TestTexture[]).filter((texture) => !texture.disposed && texture.options.label?.startsWith('sky clouds')).length
	return { renderer, sky, pictures }
}

describe('a sky with clouds (sky.test.ts)', () => {
	it('has more of them the more it is covered, and none below the horizon', () => {
		expect(cloudy(0)).toBeLessThan(0.02)
		expect(cloudy(0.5)).toBeGreaterThan(cloudy(0.2))
		expect(cloudy(1)).toBeGreaterThan(cloudy(0.5))
		const clouds = skyClouds(1, 64, 32)
		expect(Math.max(...clouds.filter((_, i) => i % 4 === 3 && i / 4 >= 64 * 17))).toBe(0)
		expect(clouds.some((value, i) => i % 4 === 3 && value > 200)).toBe(true)
	})

	it('is the horizon’s one colour below the horizon, in the dome’s WGSL', () => {
		expect(skySource(true)).toContain('select(mix(sky.horizon.rgb, sky.top.rgb, pow(skyUp, 0.7)), sky.horizon.rgb, skyV >= 0.5)')
		expect(skySource(false)).toContain('return vec4f(sky.plain.rgb, 1.0);')
	})
})

describe('the sky dome on the renderer (sky.test.ts)', () => {
	it('changes its colours for nothing: only another cover makes the picture of its clouds again, and the last few are kept', async () => {
		const { sky, pictures } = dome()
		sky.set([0.3, 0.5, 0.9], { cover: 0.5 })
		await settle()
		expect(pictures()).toBe(1)
		expect(sky.clouded).toBe(true)
		sky.set([0.9, 0.2, 0.1], { cover: 0.5, color: [1, 0.8, 0.8] })
		await settle()
		expect(pictures()).toBe(1)
		expect(sky.shown?.cloud).toEqual([1, 0.8, 0.8])
		expect(sky.shown?.top[0]).toBeCloseTo(0.9 * 0.7)
		sky.set([0.9, 0.2, 0.1], { cover: 0.7 })
		await settle()
		expect(pictures()).toBe(2)
		// back to one seen: kept
		sky.set([0.9, 0.2, 0.1], { cover: 0.5 })
		await settle()
		expect(pictures()).toBe(2)
		for (const cover of [0.1, 0.2, 0.3]) {
			sky.set([0.9, 0.2, 0.1], { cover })
			await settle()
		}
		expect(pictures()).toBeLessThanOrEqual(3)
		// quick: the colours, not the clouds
		const before = pictures()
		sky.set([0.1, 0.1, 0.1], { cover: 0.95 }, { quick: true })
		await settle()
		expect(pictures()).toBe(before)
		expect(sky.shown?.top[0]).toBeCloseTo(0.07)
		// no clouds: its one colour; let go of, every picture with it
		sky.set([0.1, 0.1, 0.1], undefined)
		expect(sky.shown).toBeUndefined()
		expect(sky.clouded).toBe(false)
		sky.dispose()
		expect(pictures()).toBe(0)
	})

	it('draws the clouds made elsewhere (the ground’s worker) as they come, and not those of a cover asked for before another', async () => {
		const asked: { cover: number; done: (pixels: Uint8Array) => void }[] = []
		const { sky, renderer, pictures } = dome((cover) => new Promise<Uint8Array>((done) => asked.push({ cover, done })))
		const drawnWith = () => renderer.live((batch) => batch.material.kind.name === 'sky')[0]?.material
		sky.set([0.3, 0.5, 0.9], { cover: 0.5 })
		await settle()
		// none until they come: the one colour drawn meanwhile
		expect(sky.clouded).toBe(false)
		sky.set([0.3, 0.5, 0.9], { cover: 0.7 })
		await settle()
		asked[1].done(skyClouds(0.7, 1024, 512))
		await settle()
		expect(sky.clouded).toBe(true)
		const seventy = drawnWith()
		// the first, come late: kept, not drawn
		asked[0].done(skyClouds(0.5, 1024, 512))
		await settle()
		expect(drawnWith()).toBe(seventy)
		expect(pictures()).toBe(2)
		sky.dispose()
	})

	it('makes the clouds it eases to from the easing’s first frame, and goes over to them half way as before (no picture made in the frame the sky clears)', async () => {
		const asked: { cover: number; done: (pixels: Uint8Array) => void }[] = []
		const { sky, renderer } = dome((cover) => new Promise<Uint8Array>((done) => asked.push({ cover, done })))
		const drawnWith = () => renderer.live((batch) => batch.material.kind.name === 'sky')[0]?.material
		const dusk = { clouds: { cover: 0.8 } }
		const clear = { clouds: { cover: 0.2 } }
		sky.set([0.3, 0.5, 0.9], dusk.clouds)
		await settle()
		asked[0].done(skyClouds(0.8, 1024, 512))
		await settle()
		const before = drawnWith()
		// the first frame of the easing asks for the next cover's picture, made off the frame; still the one before drawn
		sky.ease(dusk as never, clear as never, 0.1, [0.3, 0.5, 0.9])
		sky.ease(dusk as never, clear as never, 0.3, [0.3, 0.5, 0.9])
		await settle()
		expect(asked.map((each) => each.cover)).toEqual([0.8, 0.2])
		asked[1].done(skyClouds(0.2, 1024, 512))
		await settle()
		expect(drawnWith()).toBe(before)
		// half way: the clouds eased to, there already, nothing asked again
		sky.ease(dusk as never, clear as never, 0.5, [0.3, 0.5, 0.9])
		await settle()
		expect(asked).toHaveLength(2)
		expect(drawnWith()).not.toBe(before)
		expect(sky.clouded).toBe(true)
		sky.dispose()
	})
})
