/**
 * The lite twin of `environment.test.ts`, as far as it reached Babylon: the sun where it always was when a map does not
 * say, worked out by the lite world (`lite/world/environment.ts`' `sunDirection`, what `LiteEnvironment` sets the
 * renderer's sun to). The rest of the old file (the environment in the map's file, the editor's steps, a session's)
 * is the engine's and the editor's, on no renderer
 */
import { describe, expect, it } from 'vitest'
import { sunDirection } from '#client/lite/world/environment'

const normal = (v: number[]) => {
	const length = Math.hypot(v[0], v[1], v[2])
	return v.map((each) => each / length)
}

describe('the light of a map (environment.test.ts)', () => {
	it('put the sun where it always was, when the map does not say', () => {
		const old = normal([-0.55, -1, 0.4])
		const sun = sunDirection()
		expect(sun[0] * old[0] + sun[1] * old[1] + sun[2] * old[2]).toBeGreaterThan(0.999)
		// low in the south: the light goes north, and mostly along the ground
		const low = sunDirection({ sunAround: 180, sunUp: 10 })
		expect(low[2]).toBeLessThan(-0.9)
		expect(low[1]).toBeCloseTo(-Math.sin(Math.PI / 18))
	})
})
