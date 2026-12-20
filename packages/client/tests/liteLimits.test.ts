/**
 * The rest of the lite twin of `limits.test.ts` (the shader's areas of mist, as many as the world's block holds, are
 * `liteShaderText`'s): the client's caps (`GameView.world.limits`) as lite's client reads them, the client's own
 * `limitsOf` (`LiteGameClient.limits`): the defaults where a game says none, the game's own over them, whole numbers
 * where they count things and what makes no sense left out; and the areas of mist the lite world hands the renderer
 * (`LiteEnvironment`: `renderer.world.mist`), at most as many as the renderer draws (`MIST_AREAS`), the first of the map's.
 *
 * A game's own cap on the areas of mist (`limits.mistAreas`, `EnvironmentLooks.mistAreas`): fewer handed the renderer
 * where it asks fewer, never more than it draws.
 * Obsolete on lite: the mist's shader code written for as many areas as the cap says (`#if MIST_AREAS > 2`, its GLSL
 * uniforms by name) and each scene's own plugin of it (bug 12: a second game on the page changing the first's
 * shaders): the renderer's mist is a loop over the world's floats in one WGSL for every view, and each lite client
 * reads its own limits.
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { DEFAULT_LIMITS, limitsOf } from '#client/client/limits'
import { LiteEnvironment } from '#client/lite/world/environment'

/** The areas of mist the renderer draws at most (`MIST_AREAS` of its `mist.ts`, the world's block of floats) */
const MIST_AREAS = 8

describe('the client’s limits on lite (limits.test.ts)', () => {
	it('are the defaults when a game says none, and the game’s own over them when it does', () => {
		expect(limitsOf(undefined)).toEqual(DEFAULT_LIMITS)
		expect(limitsOf({ voices: 40, uiInterval: 0.25 })).toEqual({ ...DEFAULT_LIMITS, voices: 40, uiInterval: 0.25 })
		expect(limitsOf({ lights: 8 })).toEqual({ ...DEFAULT_LIMITS, lights: 8 })
	})

	it('take whole numbers where they count things, and leave out what makes no sense', () => {
		const limits = limitsOf({ splashes: 100.9, mistAreas: 0, weatherAreas: -2, frameTime: NaN, voices: Infinity, groundPaintEvery: 0 })
		expect(limits.splashes).toBe(100)
		expect(limits.mistAreas).toBe(DEFAULT_LIMITS.mistAreas)
		expect(limits.weatherAreas).toBe(DEFAULT_LIMITS.weatherAreas)
		expect(limits.frameTime).toBe(DEFAULT_LIMITS.frameTime)
		expect(limits.voices).toBe(DEFAULT_LIMITS.voices)
		expect(limits.groundPaintEvery).toBe(0)
	})

	it('hand the renderer the first areas of mist the map has, as many as it draws', () => {
		const renderer = createTestRenderer()
		const daylight = { cycle: undefined, onHour: undefined, setMapLight() {}, setTint() {} }
		const environment = new LiteEnvironment(renderer, daylight as never, undefined, { size: () => ({ width: 128, depth: 128 }) })
		const areas = (count: number) =>
			Array.from({ length: count }, (_, i) => ({
				id: i + 1,
				shape: { kind: 'rect' as const, x: 10 + i * 10, z: 10, width: 4, depth: 4 },
				density: 0.5
			}))
		environment.apply({ mist: { areas: areas(3) } })
		expect(renderer.world.mist?.areas?.map((area) => area.x)).toEqual([10, 20, 30])
		environment.apply({ mist: { areas: areas(12) } })
		expect(renderer.world.mist?.areas).toHaveLength(MIST_AREAS)
		expect(renderer.world.mist?.areas?.[MIST_AREAS - 1].x).toBe(10 + (MIST_AREAS - 1) * 10)
		environment.apply({})
		expect(renderer.world.mist).toBeUndefined()
	})

	it('hand the renderer as many areas of mist as the game’s cap says, never more than it draws', () => {
		const renderer = createTestRenderer()
		const daylight = { cycle: undefined, onHour: undefined, setMapLight() {}, setTint() {} }
		const areas = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, shape: { kind: 'rect' as const, x: 10 + i * 10, z: 10, width: 4, depth: 4 }, density: 0.5 }))
		const capped = (most: number) => {
			const environment = new LiteEnvironment(renderer, daylight as never, undefined, { size: () => ({ width: 128, depth: 128 }), mistAreas: limitsOf({ mistAreas: most }).mistAreas })
			environment.apply({ mist: { areas } })
			return renderer.world.mist?.areas?.length
		}
		expect(capped(3)).toBe(3)
		expect(capped(1)).toBe(1)
		expect(capped(20)).toBe(MIST_AREAS)
	})
})
