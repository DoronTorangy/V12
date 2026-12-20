/**
 * Two looks of the world on the renderer of our own: the lights' glowing balls (`lite/world/halos.ts` through
 * `WorldLamps`, the client's `WorldLights.haloOf`) and the picture's look (`lite/world/picture.ts`, the client's
 * `WorldPicture` as numbers into the renderer's settings).
 */
import type { PictureSettings } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { LampHalos } from '#client/lite/world/halos'
import { nightOf, WorldLamps } from '#client/lite/world/lamps'
import { LITE_PLAIN_PICTURE, LitePicture, pictureAt } from '#client/lite/world/picture'

/** Lamps that do nothing: what the renderer's store is to the halos' test */
const store = { add: () => ({ position: [0, 0, 0], colour: [0, 0, 0], on: true, intensity: 1, remove() {} }) } as never

/** A renderer as far as the halos ask: their batches by colour, each copy's place and size */
function fakeRenderer() {
	const batches: { glowed?: readonly number[]; matrices: Float32Array; extra: Float32Array; count: number; disposed: boolean }[] = []
	const renderer = {
		geometry: () => ({ dispose() {} }),
		kindMaterial: (_kind: unknown, options: { flags: string }) => ({ kind: { copyFloats: () => 8 }, flags: options.flags }),
		batch(_geometry: unknown, _material: unknown, matrices: Float32Array, count: number, options: { extra: Float32Array }) {
			const batch = {
				matrices,
				extra: options.extra,
				count,
				disposed: false,
				glowed: undefined as readonly number[] | undefined,
				glow(colour: readonly number[]) {
					batch.glowed = colour
				},
				touch(now?: number) {
					if (now !== undefined) batch.count = now
				},
				touchExtra() {},
				dispose: () => void (batch.disposed = true)
			}
			batches.push(batch)
			return batch
		}
	}
	return { renderer: renderer as never, batches }
}

/** The size of each copy shown, by its matrix's first column */
const sizes = (batch: { matrices: Float32Array; count: number }) => Array.from({ length: batch.count }, (_, i) => Math.hypot(batch.matrices[i * 16], batch.matrices[i * 16 + 1], batch.matrices[i * 16 + 2]))

describe('the lights’ glowing balls', () => {
	it('are balls of their light’s colour, as wide as the client makes them, glowing, gone with the light', () => {
		const { renderer, batches } = fakeRenderer()
		const lamps = new WorldLamps(store, new LampHalos(renderer))
		const brazier = lamps.add({ x: 1, y: 2, z: 3, color: [1, 0.6, 0.25], intensity: 2.2, halo: 0.6 })
		lamps.add({ x: 4, y: 2, z: 3, color: [1, 0.6, 0.25], when: 'always', halo: 0.5 })
		lamps.add({ x: 7, y: 2, z: 3, when: 'always' })
		// by day: the one lit at night shows none; the one always on its width times √(its brightness, 1 at the least 0.5)
		lamps.frame(0.016, 1, 12)
		expect(batches).toHaveLength(1)
		const [balls] = batches
		expect(balls.glowed).toEqual([1, 0.6, 0.25])
		// its colour as it is, all of it there
		expect([...balls.extra.subarray(0, 4)]).toEqual([1, expect.closeTo(0.6, 6), 0.25, 1])
		expect(sizes(balls)).toEqual([0, expect.closeTo(0.5 * Math.sqrt(Math.min(1.5, 1 * 1)), 5)])
		// at night: the brazier's as wide as it is bright, its brightness held to 2
		lamps.frame(0.016, 0, 23)
		expect(sizes(balls)[0]).toBeCloseTo(0.6 * Math.sqrt(Math.min(1.5, nightOf(0) * 2)), 5)
		expect(balls.matrices[12]).toBe(1)
		expect(balls.matrices[13]).toBe(2)
		// put out: hidden; taken away: its copy gone
		brazier.set({ on: false })
		expect(sizes(balls)[0]).toBe(0)
		brazier.dispose()
		lamps.frame(0.016, 0, 23)
		expect(balls.count).toBe(1)
		lamps.dispose()
		expect(balls.disposed).toBe(true)
	})
})

function settings(): PictureSettings {
	return { ...LITE_PLAIN_PICTURE, tint: [1, 1, 1], vignetteColour: [0, 0, 0], taa: true, fxaa: true, occlusionQuality: 'high' } as never
}

describe('the picture’s look', () => {
	it('is the game’s with the map’s over it into the renderer’s settings, by the night, plain with the quality off', () => {
		const into = settings()
		const picture = new LitePicture(into)
		picture.look = { tone: 'aces', bloom: 0.35, vignette: 0.35, night: { tint: [0.55, 0.65, 1], tintAmount: 0.3 } }
		picture.frame({ contrast: 1.05 }, [], 0)
		expect(into).toMatchObject({ tone: 'aces', bloom: 0.35, vignette: 0.35, contrast: 1.05, tintAmount: 0 })
		// at night the tint comes in, half way at half the night
		picture.frame({ contrast: 1.05 }, [], 0.5)
		expect(into.tintAmount).toBeCloseTo(0.15, 5)
		expect(into.tint[0]).toBeCloseTo(1 - 0.45 * 0.5, 2)
		// a zone looked into, half of it
		const zones = [{ look: { exposure: 1.4 }, weight: 0.5 }]
		picture.frame({ contrast: 1.05 }, zones, 0)
		expect(into.exposure).toBeCloseTo(1.2, 5)
		picture.quality(false, true)
		picture.frame({ contrast: 1.05 }, zones, 0)
		expect(into).toMatchObject({ tone: 'none', bloom: 0, vignette: 0, contrast: 1, exposure: 1 })
		picture.quality(true, false)
		picture.look = { occlusion: 0.5 }
		picture.frame(undefined, [], 0.25)
		expect(into.occlusion).toBe(0)
	})

	it('is the client’s pictureAt: the map’s over the game’s, by day and blended into the night’s', () => {
		expect(pictureAt({ tone: 'aces', exposure: 1.1 }, { exposure: 1.3 }, 0)).toEqual({ tone: 'aces', exposure: 1.3 })
		const blended = pictureAt({ exposure: 1, night: { exposure: 2 } }, undefined, 0.25)
		expect(blended.exposure).toBeCloseTo(1.25, 6)
	})
})
