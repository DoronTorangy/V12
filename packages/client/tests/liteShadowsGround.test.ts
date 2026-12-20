/**
 * Part of the rest of the lite twin of `sceneShadows.test.ts` (the rest: `liteCamera`'s how far the shadows are drawn,
 * `liteShadowCasters`' casters of each cascade): the casters bounded by the ground, measured again when it changes (the
 * lite world's `measure`: the floor the sun's shadows fall to, the lowest ground less a little, and the longest a
 * shadow reaches, the map from end to end: `Renderer.casters`, where the client froze the generator's casters' box to
 * the ground's); and where the shadows fade, as the map says, at most half of them, none a cut with no division by
 * nothing (`ShadowFit.fadeWidth`, which the world gives `renderer.world.shadowFade`).
 */
import { Terrain } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { ShadowFit } from '#client/lite/camera/index'
import { LiteWorldView } from '#client/lite/world/LiteWorldView'

/** Flat ground of a size, at a height */
const ground = (width: number, depth: number, height: number) => new Terrain(width, depth, new Float32Array((width + 1) * (depth + 1)).fill(height))

describe('the shadows by the ground, on lite (sceneShadows.test.ts)', () => {
	it('bounds the casters by the ground, and again when the ground changes', () => {
		const renderer = createTestRenderer()
		const measure = (terrain: Terrain) =>
			(LiteWorldView.prototype as unknown as { measure(terrain: Terrain): void }).measure.call({ renderer }, terrain)
		measure(ground(64, 32, 3))
		expect(renderer.casters.floor).toBeLessThan(3)
		expect(renderer.casters.floor).toBeGreaterThanOrEqual(0)
		expect(renderer.casters.longest).toBeCloseTo(Math.hypot(64, 32))
		expect(renderer.map).toEqual({ width: 64, depth: 32 })
		// a hill raised everywhere, on a map made bigger
		measure(ground(128, 96, 20))
		expect(renderer.casters.floor).toBeLessThan(20)
		expect(renderer.casters.floor).toBeGreaterThan(15)
		expect(renderer.casters.longest).toBeCloseTo(Math.hypot(128, 96))
	})

	it('tells where the shadows fade: as the map says, at most half of them, none a cut', () => {
		const fit = new ShadowFit()
		const fade = (fadeCells: number) => {
			fit.fit(46, Infinity, { reach: { distance: 0, fade: fadeCells } })
			return { far: fit.far, width: fit.fadeWidth }
		}
		// the client's fade of the shadows where the map says none: 12 cells
		expect(fade(12)).toEqual({ far: 56, width: 12 })
		expect(fade(40)).toEqual({ far: 56, width: 28 })
		expect(fade(0).width).toBeCloseTo(0.001)
	})
})
