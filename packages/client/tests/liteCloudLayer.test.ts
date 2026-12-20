/**
 * The lite twin of `cloudLayer.test.ts` (S2, S3), beside what `liteShaderText` (the clouds' shadows on every world
 * kind, not the plane nor the sky) and `liteSkyWater` (the noise and the picture from above, the client's voxel for
 * voxel) assert: the cloud layer on the renderer. Its picture (`lite/world/environment.ts` `cloudPicture`: as much
 * cloud as its cover says, repeating without a seam), its patches (`patchMask`: in them only, soft at their edges, as
 * much as each covers); its shadows on the world as the environment hands them to the renderer (`world.clouds`: as
 * dark as its shadows times its opacity, masked where it has patches, drifting with the wind where it says nothing
 * and its own way where it does, swinging back and forth); its plane (`lite/sky/CloudLayerView.ts`) at its height over
 * the map, its colour unlit, made away with the layer; the volume's noise tiling every way, its picture from above
 * with as much cloud as its cover and thickness say.
 *
 * Obsolete on lite: the plugin's code behind its defines in GLSL and WGSL, a material made unlit by its emissive
 * colour, a picture's uOffset, and the room for textures (the clouds' shadows stepping off a ground whose every paint
 * slot is taken: Babylon's samplers a material): the renderer's clouds are the frame's own bindings (`worldCloud` in
 * `FRAME`), read by every world kind whatever else it binds; the plane's colour is its own uniform, never lit.
 *
 * The quality reaches the clouds (the lite client's `fxAmount`): no shadows of them at low effects
 * (`LiteEnvironment.setDetail`), the layer a volume at high alone, a plane below (`CloudLayerView.setDetail`). The
 * volume itself is the card's (a pass of its own before the frame's), which the test renderer has no card to march.
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { cloudNoise, cloudVolumePicture } from '#client/lite/sky/index'
import { CloudLayerView } from '#client/lite/sky/CloudLayerView'
import { LiteDaylight } from '#client/lite/world/daylight'
import { cloudPicture, LiteEnvironment, patchMask } from '#client/lite/world/environment'

/** How much of a picture is cloud: its alpha, on average */
const clouded = (pixels: Uint8Array) => {
	let sum = 0
	for (let i = 3; i < pixels.length; i += 4) sum += pixels[i]
	return sum / (pixels.length / 4) / 255
}

describe('the cloud layer’s picture on lite (cloudLayer.test.ts)', () => {
	it('has as much cloud as its cover says, and repeats without a seam', () => {
		expect(clouded(cloudPicture(0, 64))).toBeLessThan(0.02)
		expect(clouded(cloudPicture(0.5, 64))).toBeGreaterThan(clouded(cloudPicture(0.2, 64)))
		expect(clouded(cloudPicture(1, 64))).toBeGreaterThan(0.9)
		const size = 128
		const pixels = cloudPicture(0.5, size)
		const alpha = (x: number, y: number) => pixels[(y * size + x) * 4 + 3]
		let across = 0
		let inside = 0
		for (let y = 0; y < size; y++) {
			across += Math.abs(alpha(size - 1, y) - alpha(0, y))
			inside += Math.abs(alpha(size / 2, y) - alpha(size / 2 + 1, y))
		}
		expect(across).toBeLessThan(inside * 3 + size)
	})

	it('is in its patches only, soft at their edges, as much as each covers', () => {
		const pixels = patchMask(
			[
				{ shape: { kind: 'rect', x: 10, z: 10, width: 10, depth: 10 }, cover: 0.5, softness: 0 },
				{ shape: { kind: 'circle', x: 40, z: 40, radius: 8 }, cover: 0.25, softness: 4 }
			],
			64,
			64,
			0.5
		)
		const alpha = (x: number, z: number) => pixels[(z * 64 + x) * 4 + 3]
		expect(alpha(10, 10)).toBe(255)
		expect(alpha(30, 30)).toBe(0)
		expect(alpha(40, 40)).toBe(128)
		expect(alpha(46, 40)).toBeLessThan(alpha(42, 40))
	})
})

function stage() {
	const renderer = createTestRenderer()
	const environment = new LiteEnvironment(renderer, new LiteDaylight(null), undefined, {
		size: () => ({ width: 64, depth: 32 }),
		regions: () => [{ id: 1, name: 'peak', shape: { kind: 'circle', x: 10, z: 10, radius: 5 } }]
	})
	const layer = new CloudLayerView(renderer, { size: () => ({ width: 64, depth: 32 }), canvas: { width: 1280, height: 720 } })
	return { renderer, environment, layer }
}

describe('the cloud layer’s shadows on the world (cloudLayer.test.ts)', () => {
	it('are as dark as its shadows times its opacity, masked by its patches, none with none', () => {
		const { renderer, environment } = stage()
		environment.apply({ cloudLayer: { shadows: 0 } })
		expect(renderer.world.clouds?.strength).toBe(0)
		environment.apply({ cloudLayer: { shadows: 0.5, opacity: 0.8, patches: [{ id: 1, shape: { region: 'peak' } }] } })
		expect(renderer.world.clouds?.strength).toBeCloseTo(0.4)
		expect(renderer.world.clouds?.masked).toBe(true)
		// the patch written over the map: cloud where the peak is, none far off
		const mask = (renderer.cloudMask as unknown as { last?: Uint8Array }).last
		expect(mask).toBeDefined()
		expect(mask![(10 * 64 + 10) * 4 + 3]).toBeGreaterThan(200)
		expect(mask![(30 * 64 + 60) * 4 + 3]).toBe(0)
		environment.apply({})
		expect(renderer.world.clouds).toBeUndefined()
	})

	it('are none at low effects, and as dark as they say again above it (the quality’s effects)', () => {
		const { renderer, environment } = stage()
		environment.apply({ cloudLayer: { shadows: 0.5, opacity: 0.8 } })
		expect(renderer.world.clouds?.strength).toBeCloseTo(0.4)
		environment.setDetail(0.35)
		expect(renderer.world.clouds?.strength).toBe(0)
		environment.setDetail(1)
		expect(renderer.world.clouds?.strength).toBeCloseTo(0.4)
	})

	it('drift with the wind where it says nothing, its own way where it does, and swing back and forth', () => {
		const { renderer, environment } = stage()
		environment.apply({ cloudLayer: {} })
		environment.frame({ x: 0, z: 0 }, 0, 1)
		// no wind: still
		expect(environment.cloudOffset).toEqual({ x: 0, z: 0 })
		environment.apply({ cloudLayer: { drift: { x: 0, z: -1 } } })
		environment.frame({ x: 0, z: 0 }, 0, 3)
		expect(environment.cloudOffset.z).toBeCloseTo(-3)
		expect(environment.cloudOffset.x).toBeCloseTo(0)
		// a quarter of a swing: as far as it drifts and ten more, the way it drifts
		const swinging = stage()
		swinging.environment.apply({ cloudLayer: { drift: { x: 1, z: 0 }, swing: { amount: 10, seconds: 4 } } })
		swinging.environment.frame({ x: 0, z: 0 }, 0, 1)
		expect(swinging.renderer.world.clouds!.drift[0]).toBeCloseTo(1 + 10)
		expect(renderer.world.clouds!.drift[1]).toBeCloseTo(-3)
	})
})

describe('the cloud layer drawn on lite (cloudLayer.test.ts)', () => {
	it('is a plane over the map at its height, its colour unlit, made away with the layer', () => {
		const { renderer, layer } = stage()
		Object.assign(renderer.camera, { position: [32, 80, -20] })
		layer.set({ height: 30, color: [1, 0.8, 0.6] })
		layer.frame(1 / 60)
		const plane = renderer.live().find((batch) => !batch.disposed && batch.matrices[13] === 30)!
		expect(plane).toBeDefined()
		expect(plane.count).toBe(1)
		expect(plane.options.castsShadows).toBe(false)
		const corners = (plane.geometry as unknown as { data: { positions: Float32Array } }).data.positions
		expect(Math.max(...corners.filter((_, i) => i % 3 === 0))).toBe(64)
		expect(Math.max(...corners.filter((_, i) => i % 3 === 2))).toBe(32)
		// its colour as said, how much shows by its opacity: no light reaches it
		const block = renderer.recorded.uniforms.find((each) => each.data.length === 4 && each.data[0] === 1 && Math.abs(each.data[1] - 0.8) < 1e-6)!
		expect(Array.from(block.data.subarray(0, 3), (value) => +value.toFixed(2))).toEqual([1, 0.8, 0.6])
		expect(layer.opacity).toBeCloseTo(0.6)
		// from under it, none of it shows
		Object.assign(renderer.camera, { position: [32, 10, -20] })
		layer.frame(1 / 60)
		expect(layer.opacity).toBe(0)
		layer.set(undefined)
		expect(plane.disposed).toBe(true)
	})
})

describe('the cloud layer as a volume on lite (cloudLayer.test.ts)', () => {
	it('is a noise that tiles every way, the shape of a cloud and the detail on it', () => {
		const noise = cloudNoise()
		const size = Math.round(Math.cbrt(noise.length / 4))
		const at = (x: number, y: number, z: number, channel: number) => noise[((z * size + y) * size + x) * 4 + channel]
		for (const channel of [0, 1]) {
			let across = 0
			let inside = 0
			for (let i = 0; i < size; i += 4)
				for (let j = 0; j < size; j += 4) {
					across += Math.abs(at(size - 1, i, j, channel) - at(0, i, j, channel))
					across += Math.abs(at(i, size - 1, j, channel) - at(i, 0, j, channel))
					across += Math.abs(at(i, j, size - 1, channel) - at(i, j, 0, channel))
					inside += Math.abs(at(size / 2, i, j, channel) - at(size / 2 + 1, i, j, channel))
					inside += Math.abs(at(i, size / 2, j, channel) - at(i, size / 2 + 1, j, channel))
					inside += Math.abs(at(i, j, size / 2, channel) - at(i, j, size / 2 + 1, channel))
				}
			expect(across).toBeLessThan(inside * 3 + size * size)
		}
		let bigSteps = 0
		let fineSteps = 0
		for (let x = 0; x < size - 1; x++) {
			bigSteps += Math.abs(at(x + 1, 3, 5, 0) - at(x, 3, 5, 0))
			fineSteps += Math.abs(at(x + 1, 3, 5, 1) - at(x, 3, 5, 1))
		}
		expect(bigSteps).toBeLessThan(fineSteps)
	})

	it('is seen from above as a picture with as much cloud as its cover says, more where it is thicker', () => {
		expect(clouded(cloudVolumePicture(0, 5, 24, 32, 1))).toBeLessThan(0.02)
		expect(clouded(cloudVolumePicture(0.5, 5, 24, 32, 1))).toBeGreaterThan(clouded(cloudVolumePicture(0.2, 5, 24, 32, 1)))
		expect(clouded(cloudVolumePicture(1, 5, 24, 32, 1))).toBeGreaterThan(0.8)
		expect(clouded(cloudVolumePicture(0.5, 10, 24, 32, 1))).toBeGreaterThan(clouded(cloudVolumePicture(0.5, 2, 24, 32, 1)))
	})

	it('is the picture the shadows are drawn from, for the plane and the shadows alike', () => {
		const { renderer, environment } = stage()
		environment.apply({ cloudLayer: { volumetric: true, thickness: 6, shadows: 0.5 } })
		const written = (renderer.cloudPicture as unknown as { last?: Uint8Array }).last
		expect(written).toEqual(cloudVolumePicture(0.5, 6, 24, 256, 0.6))
		// a volume's own thickness is its shade: its opacity not again in the shadows' strength
		expect(renderer.world.clouds?.strength).toBeCloseTo(0.5)
	})
})
