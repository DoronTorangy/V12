/**
 * The rest of the lite twin of `glow.test.ts`'s "draws its pass only while something that glows enough is in view":
 * the renderer's glow layer (`packages/render` `layers.ts`, as the test renderer decides it: `layersNow.glow`) runs in a
 * frame only while a batch given a glow (`Batch.glow`) has a copy the view keeps and glows enough times the glow's
 * intensity (the client's `GLOW_SEEN`): not with nothing to glow, nor with what glows out of the view or let go of, nor
 * too faint for what the map says (the intensity), nor with the quality's glow off.
 *
 * (A game's code saying what glows, `strengthOf`, is glow.test.ts's gap.)
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { solid } from '#client/lite/units/solids'

const at = (x: number, y: number, z: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])

describe('the glow’s layer on the renderer (glow.test.ts)', () => {
	it('runs only while something that glows enough is in view', () => {
		const renderer = createTestRenderer()
		const box = solid('box')
		const geometry = renderer.geometry({ positions: box.positions, normals: box.normals, indices: box.indices })
		const material = renderer.material({ colour: [1, 1, 1] } as never)
		const look = () => {
			renderer.frame()
			return renderer.layersNow.glow
		}
		// nothing to glow
		renderer.batch(geometry, material, at(0, 0, 0), 1)
		expect(look()).toBe(false)
		const matrices = at(0, 0, 0)
		const lamp = renderer.batch(geometry, material, matrices, 1)
		lamp.glow([1, 0.8, 0.2, 1])
		expect(look()).toBe(true)
		// behind the camera: nothing of it drawn
		matrices.set(at(0, 30, -200))
		lamp.touch()
		expect(look()).toBe(false)
		matrices.set(at(0, 0, 0))
		lamp.touch()
		expect(look()).toBe(true)
		// too faint to see at the glow's strength the map says
		renderer.glow.intensity = 0.01
		expect(look()).toBe(false)
		renderer.glow.intensity = 1
		lamp.glow([0.01, 0.01, 0.01, 1])
		expect(look()).toBe(false)
		lamp.glow([1, 0.8, 0.2, 1])
		expect(look()).toBe(true)
		// the quality's glow off
		renderer.glow.quality = 'off'
		expect(look()).toBe(false)
		renderer.glow.quality = 'low'
		expect(look()).toBe(true)
		// no glow, or let go of
		lamp.glow(undefined)
		expect(look()).toBe(false)
		lamp.glow([1, 0.8, 0.2, 1])
		expect(look()).toBe(true)
		lamp.dispose()
		expect(look()).toBe(false)
	})
})
