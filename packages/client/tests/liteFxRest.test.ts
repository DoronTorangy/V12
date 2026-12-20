/**
 * The rest of the lite twins of `fx.test.ts` (`liteFx`) and `fxLooks.test.ts` (`liteFxLooks`): an effect copied as it is
 * with its knobs over its own, a part of particles made by the helper (`fx.extend`, `fx.particles`: the client's,
 * which lite plays); an emitter's colour over its part's time tinting those let go of, what is alive already keeping
 * its own (`ParticleDef.over.color`); an area revealed drawn as an effect over the fog of war (`LiteGroundMarks`, the
 * client's `RevealFx`: its sparks and its edge's ring, its radius and its seconds left told as they go, gone once the
 * reveal is); and the effects' pictures (`lite/fx/sheets.ts`): a file of the shared art drawn a layer a frame of its
 * flipbook, one that does not load drawn with its made fallback in every frame's layer, or white where it has none.
 *
 * Obsolete on lite: an emitter kept on the CPU for a colour over its time (`onGpu`): the renderer's particles are
 * worked out on the CPU and drawn as one stream, there is no GPU system to choose.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type FxDef, fx as helpers } from '#client/client/fx/index'
import type { ParticleSystem } from '#client/lite/fx/particles'
import { createSheets } from '#client/lite/fx/sheets'
import { revealEdge } from '#client/lite/fx/index'
import type { LiteRenderKit } from '#client/lite/kit/index'
import { LITE_REVEAL_FX, LiteGroundMarks } from '#client/lite/spells/index'
import { burst, run, system } from './liteFxFixture'

afterEach(() => vi.unstubAllGlobals())

describe('an effect copied (fx.test.ts)', () => {
	it('copies an effect as it is, with its knobs over its own', () => {
		const base: FxDef = { params: { size: 1, color: 'red' }, parts: [] }
		expect(helpers.extend(base, { size: 2 }, { loop: true })).toEqual({ params: { size: 2, color: 'red' }, parts: [], loop: true })
		expect(helpers.particles(burst, { at: 0.2, priority: 1 })).toEqual({
			priority: 1,
			parts: [{ particles: burst, at: 0.2, for: undefined, point: undefined, offset: undefined, when: undefined }]
		})
	})
})

describe('an emitter’s colour over its part’s time (fx.test.ts: `ParticleDef.over.color`)', () => {
	it('tints those let go of, what is alive already keeping its own', () => {
		const { fx } = system()
		// one key of colour: what a particle is given as it is let go is what it keeps
		fx.play(
			{ parts: [{ for: 1, particles: { rate: 10, lifetime: 5, color: '#ffffff', alpha: 1, over: { color: ['#ffffff', '#ff000080'] } } }] },
			{ at: { x: 0, z: 0 } }
		)
		const made = fx.store.live[0] as ParticleSystem
		run(fx, 0.15)
		expect(made.count).toBeGreaterThan(0)
		const green = (at: number) => made.colour[at * 4 + 1]
		const first = green(0)
		expect(first).toBeGreaterThan(0.8)
		run(fx, 0.8)
		// the newest let go of late, tinted; the first as it was
		expect(made.tint[1]).toBeLessThan(0.2)
		expect(green(made.count - 1)).toBeLessThan(0.3)
		expect(green(0)).toBeCloseTo(first, 5)
	})
})

describe('an area revealed (fxLooks.test.ts: RevealFx)', () => {
	it('is drawn as an effect over the fog of war, told its seconds left as they go, and finishes once the reveal is gone', () => {
		const { fx } = system({ sees: () => false })
		const state = {
			reveals: [{ id: 1, x: 2, z: 2, radius: 3, left: 5, ours: true }] as {
				id: number
				x: number
				z: number
				radius: number
				left: number
				ours: boolean
			}[]
		}
		const kit = { terrain: { heightAt: () => 0 }, state, fx } as unknown as LiteRenderKit
		const marks = new LiteGroundMarks(kit, {})
		marks.frame(1, 0.1)
		run(fx, 0.1)
		expect(fx.list()).toHaveLength(1)
		const [shown] = fx.list()
		expect(shown.params.radius).toBe(3)
		expect(shown.params.left).toBeCloseTo(4.9)
		// over the fog: seen though the player sees nothing there
		expect((fx.store.live[0] as ParticleSystem).visible).toBe(true)
		// its sparks and its edge's ring
		expect(LITE_REVEAL_FX.parts).toHaveLength(2)
		expect(LITE_REVEAL_FX.parts![1]).toEqual({ make: revealEdge })
		state.reveals = []
		marks.frame(1, 0.1)
		run(fx, 3)
		expect(fx.list()).toHaveLength(0)
		marks.dispose()
	})
})

describe('the effects’ pictures (fxLooks.test.ts: a picture that fails to load)', () => {
	/** The sheets over a card that keeps which layers were written, and a canvas that keeps what was drawn on it */
	async function sheets(found: boolean) {
		const written: number[] = []
		const drawn: string[] = []
		const context = new Proxy({} as Record<string, unknown>, {
			get: (target, key) => (key in target ? target[key as string] : () => (drawn.push(String(key)), { addColorStop() {} })),
			set: (target, key, value) => {
				if (key === 'fillStyle') drawn.push(`fill ${value}`)
				target[key as string] = value
				return true
			}
		})
		vi.stubGlobal(
			'OffscreenCanvas',
			class {
				constructor(
					readonly width: number,
					readonly height: number
				) {}
				getContext() {
					return context
				}
			}
		)
		vi.stubGlobal('fetch', async () => (found ? { ok: true, blob: async () => ({}) } : { ok: false, status: 404 }))
		vi.stubGlobal('createImageBitmap', async () => ({ width: 1024, height: 512, close() {} }))
		const renderer = {
			texture: async () => ({ mips() {}, dispose() {} }),
			card: {
				device: { queue: { copyExternalImageToTexture: (_from: unknown, to: { origin: { z: number } }) => void written.push(to.origin.z) } },
				texture: () => ({})
			}
		}
		const made = await createSheets(renderer as never, { url: (path) => path })
		return { made, written, drawn }
	}

	it('draws a flipbook of the shared art a layer a frame', async () => {
		const { made, written, drawn } = await sheets(true)
		const smoke = made.layers('fx/smoke.png', { columns: 4, rows: 2, fps: 0 }, 'puff')
		await made.ready()
		expect(smoke.frames).toBe(8)
		expect(written.slice(-8)).toEqual(Array.from({ length: 8 }, (_, i) => smoke.first + i))
		expect(drawn.filter((call) => call === 'drawImage').length).toBeGreaterThanOrEqual(8)
	})

	it('draws one that does not load with its made fallback in every frame’s layer, or white where it has none', async () => {
		const { made, written, drawn } = await sheets(false)
		drawn.length = 0
		const smoke = made.layers('fx/smoke.png', { columns: 4, rows: 2, fps: 0 }, 'puff')
		await made.ready()
		expect(smoke.frames).toBe(8)
		expect(written.slice(-8)).toEqual(Array.from({ length: 8 }, (_, i) => smoke.first + i))
		// the made puff drawn into each (no white square)
		expect(drawn.filter((call) => call === 'fill #ffffff')).toHaveLength(0)
		expect(drawn.filter((call) => call === 'drawImage')).toHaveLength(8)
		drawn.length = 0
		const plain = made.layers('fx/none.png')
		await made.ready()
		expect(written.at(-1)).toBe(plain.first)
		expect(drawn).toContain('fill #ffffff')
	})
})
