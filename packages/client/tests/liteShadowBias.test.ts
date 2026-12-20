/**
 * The depth bias of the sun's shadows on the renderer of our own (`@v12-engine/render` `cascadeBias`), beside the
 * client's (`game/sceneSetup.ts`: a bias of 0.001 of a cascade's depth, which Babylon's `depthClamp` fits round the
 * cascade, about two texels of a map of 2048, and a normal bias besides): a few texels of the cascade along the sun,
 * whatever its depth. A share of the depth as it was (0.0008 a cascade, times its number) was a long way, the cascades
 * reaching 200 behind their sphere: what lay near what shaded it (a pine's needles under the ones above) was lit, a
 * falling pine lighter and flatter than the client's (gaps/seen-tree-*).
 */
import { cascadeBias, lookTo, multiply, orthographic, SHADOW_BIAS_TEXELS } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'

/** A cascade as `cascadeCull` makes it: a box of `radius` round its middle, reaching `behind` back toward the sun */
function cascade(radius: number, behind = 200) {
	const sun: [number, number, number] = [0.45, -0.83, -0.33]
	const length = Math.hypot(...sun)
	const way = sun.map((each) => each / length) as [number, number, number]
	const view = new Float32Array(16)
	const projection = new Float32Array(16)
	const matrix = new Float32Array(16)
	const at: [number, number, number] = [10 - way[0] * behind, 0 - way[1] * behind, 10 - way[2] * behind]
	lookTo(at, way, [0, 1, 0], view)
	orthographic(-radius, radius, -radius, radius, 0, behind + radius * 2, projection)
	multiply(view, projection, matrix)
	return { matrix, way, range: behind + radius * 2 }
}

/** The depth a point is read at in a cascade */
const depthOf = (m: Float32Array, p: readonly number[]) => p[0] * m[2] + p[1] * m[6] + p[2] * m[10] + m[14]

describe('the sun’s shadows’ depth bias (the client’s sceneSetup: bias 0.001, depthClamp)', () => {
	it('reads a point a few texels nearer the sun, whatever the cascade’s depth', () => {
		for (const radius of [12, 40]) {
			const { matrix, range } = cascade(radius)
			const biased = Float32Array.from(matrix)
			cascadeBias(biased, 0, 2048)
			const point = [10, 1, 10]
			const world = (depthOf(matrix, point) - depthOf(biased, point)) * range
			const texel = (radius * 2) / 2048
			expect(world).toBeCloseTo(SHADOW_BIAS_TEXELS * texel, 4)
			// the client's two texels and its normal bias, at most a few: under a tenth of a cell in the nearest cascade
			if (radius === 12) expect(world).toBeLessThan(0.05)
			// the old share of the depth, by contrast: 0.0008 of 224 cells, 0.18, three times as far as the needles' tiers apart
			if (radius === 12) expect(0.0008 * range).toBeGreaterThan(world * 4)
		}
	})

	it('moves nothing across the cascade: its picture of the map stays where it was', () => {
		const { matrix } = cascade(20)
		const biased = Float32Array.from(matrix)
		cascadeBias(biased, 0, 2048)
		for (const k of [0, 1, 4, 5, 8, 9, 12, 13]) expect(biased[k]).toBe(matrix[k])
	})
})
