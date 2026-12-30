/**
 * The lite twin of the editor's `quality.dom.test.ts` (with the editor's `liteParts` for its own frame under a cap and
 * `liteQualityPrefs` for the cap kept in its settings): graphics quality on the lite client, the client's own `Quality`
 * written into the renderer (`LiteGameClient`, on the test renderer). The preset a device is guessed to want; a first
 * run at High where the game says nothing, at the game's guess where it asks; a preset's knobs on the renderer (the
 * sun's shadows on or off, the shadow map's size and its cascades, the picture's share of the pixels, the effects, the
 * debris, the marks), the player's own once a knob is set apart; the edges smoothed by preset, the samples a choice;
 * the game's presets and guess; the frame budget's offer of the preset below, once, never put on by itself, the game's
 * to say where it says so, lower by itself where it asks; the pixels drawn capped by the game's; what the game says
 * taken anew; a little under the player's cap of frames a second; and that cap the renderer's (`renderer.maxFps`).
 * The frame budget's why names the heaviest of the card's passes, timed from the first slow stretch to the offer
 * (`Renderer.timePasses`, `stats().passTimes`: the lite client's `litePassTimes`, the view's passes `main`, the
 * cascades `shadows (sun)`).
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameView } from '#client/client/view'
import { antialiasOf } from '#client/client/antialias'
import { type DeviceInfo, pickPreset, PRESETS, scaleCap, slownessWords } from '#client/client/quality'
import type { QualityLook } from '#client/client/quality'
import { LiteGameClient } from '#client/lite/client/index'
import { PLAYER, testWorld } from './helpers'

/** The page's sound, as far as the client's mixer asks of it before anything plays */
class FakeAudio {
	readonly destination = {}
	readonly currentTime = 0
	state = 'suspended'
	createDynamicsCompressor() {
		return {
			...{ threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } },
			connect() {},
			disconnect() {}
		}
	}
	createGain() {
		return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }
	}
	resume() {
		return Promise.resolve()
	}
	close() {
		return Promise.resolve()
	}
	addEventListener() {}
	removeEventListener() {}
}

function drawing(this: HTMLCanvasElement) {
	const canvas = this
	return new Proxy({} as Record<string, unknown>, {
		get: (_target, key) =>
			key === 'canvas'
				? canvas
				: key === 'getImageData'
					? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
					: key === 'measureText'
						? () => ({ width: 10 })
						: () => ({ addColorStop: () => undefined }),
		set: () => true
	})
}

const made: LiteGameClient[] = []
beforeEach(() => {
	localStorage.clear()
	vi.stubGlobal('AudioContext', FakeAudio)
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(drawing as never)
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	for (const client of made.splice(0)) client.dispose()
	document.body.replaceChildren()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

/** A lite client on the test renderer, the game's quality look as it says (`GameView.world.quality`) */
async function lite(look?: QualityLook, start?: 'high') {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER, { ownsWorld: true })
	const renderer: TestRenderer = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
	const page = document.createElement('main')
	const canvas = document.createElement('canvas')
	const overlay = document.createElement('canvas')
	page.append(canvas, overlay)
	document.body.append(page)
	const view: GameView = { units: { looks: {} }, world: { quality: look } } as GameView
	// (the settings kept nowhere: a first run)
	const store = { read: async () => undefined, write: async () => undefined }
	const client = new LiteGameClient({ canvas, overlay, session, view, renderer, settingsStore: store as never, qualityStart: start })
	made.push(client)
	await client.settings.ready
	return { client, renderer, quality: client.quality, settings: client.settings }
}

/** Frames of `dt` seconds for so long */
function run(quality: { frame(dt: number): void }, seconds: number, dt: number) {
	for (let t = 0; t < seconds; t += dt) quality.frame(dt)
}

const device = (own: Partial<DeviceInfo> = {}): DeviceInfo => ({
	gpu: 'NVIDIA GeForce RTX 3070',
	cores: 12,
	memory: 8,
	pixels: 2_073_600,
	mobile: false,
	software: false,
	...own
})

describe('the preset a device is guessed to want (quality.dom.test.ts)', () => {
	it('is high on a GPU of its own, medium on one in the processor or a small machine, low with no GPU or on a phone', () => {
		expect(pickPreset(device())).toBe('high')
		expect(pickPreset(device({ gpu: 'Intel(R) Iris(R) Xe Graphics' }))).toBe('medium')
		expect(pickPreset(device({ gpu: 'Intel(R) UHD Graphics 620', pixels: 8_294_400 }))).toBe('low')
		expect(pickPreset(device({ cores: 4 }))).toBe('medium')
		expect(pickPreset(device({ gpu: 'Google SwiftShader', software: true }))).toBe('low')
		expect(pickPreset(device({ mobile: true }))).toBe('low')
	})
})

describe('the quality on the lite client (quality.dom.test.ts)', () => {
	it('starts a first run at High where the game says nothing, at the game’s guess where it asks, every knob on the renderer', async () => {
		expect((await lite()).quality.suggested).toBe('high')
		const { client, renderer, quality } = await lite({ pick: () => 'low' })
		expect(quality.suggested).toBe('low')
		expect(quality.preset()).toBe('low')
		expect(quality.get()).toEqual(PRESETS.low)
		expect(renderer.sun.shadows).toBe(false)
		expect([client.renderScale, client.debrisMost, client.decalsAmount]).toEqual([1, 0, 0.4])
		expect(renderer.post.settings.renderScale).toBe(1)
		expect(client.fxAmount).toBeCloseTo(0.35)
	})

	it('puts the lights’ knob on the world’s lamps: none at off, the steady nearest at low, all at high', async () => {
		const { client, quality } = await lite()
		const lamps = (client as unknown as { world: { lights: { quality: string; most: number } } }).world.lights
		for (const preset of ['low', 'medium', 'high'] as const) {
			quality.set(preset)
			expect(lamps.quality).toBe(PRESETS[preset].lights)
		}
		expect(lamps.most).toBe(32)
		client.lights.quality = 'off'
		expect(lamps.quality).toBe('off')
	})

	it('puts the effects’ knob on the world: the areas of mist and the clouds’ shadows above low', async () => {
		const { client, quality } = await lite()
		const environment = (client as unknown as { world: { environment: { setDetail(amount: number): void } } }).world.environment
		const told: number[] = []
		const setDetail = environment.setDetail.bind(environment)
		environment.setDetail = (amount) => (told.push(amount), setDetail(amount))
		quality.set('low')
		quality.set('high')
		expect(told).toEqual([0.35, 1])
	})

	it('starts where it was for a player who kept settings before there were presets', async () => {
		const { quality } = await lite({ pick: () => 'low' }, 'high')
		expect(quality.preset()).toBe('high')
		expect(quality.get()).toEqual(PRESETS.high)
	})

	it('puts a preset’s knobs on the renderer, and is the player’s own once a knob is set apart from it', async () => {
		const { client, renderer, quality, settings } = await lite()
		quality.set('medium')
		expect(quality.get()).toEqual(PRESETS.medium)
		expect([renderer.sun.shadows, renderer.shadows.size, renderer.shadows.cascades]).toEqual([true, 2048, 2])
		expect(client.renderScale).toBe(1)
		quality.set({ renderScale: 0.5 })
		expect(quality.preset()).toBe('custom')
		// nothing lower: every preset would draw more pixels than the player's own
		expect(quality.lower()).toBeUndefined()
		settings.set('renderScale', 1)
		expect(quality.preset()).toBe('medium')
		settings.set('quality', 'high')
		expect(quality.get()).toEqual(PRESETS.high)
		expect(renderer.shadows.cascades).toBe(3)
	})

	it('smooths edges by the last frames blended on medium and high, by a cheap pass on low, the GPU’s samples a choice', async () => {
		expect([PRESETS.low.antialias, PRESETS.medium.antialias, PRESETS.high.antialias]).toEqual(['fxaa', 'taa', 'taa'])
		expect([antialiasOf(undefined), antialiasOf('yes'), antialiasOf(true), antialiasOf(false)]).toEqual(['taa', 'taa', 'msaa', 'fxaa'])
		const { quality, settings } = await lite()
		expect(settings.get('antialias')).toBe('taa')
		quality.set({ antialias: 'msaa' })
		expect([quality.get().antialias, quality.preset()]).toEqual(['msaa', 'custom'])
		settings.set('antialias', 'taa')
		expect(quality.preset()).toBe('high')
	})

	it('takes the game’s presets and its guess', async () => {
		const { quality } = await lite({ presets: { high: { shadows: 'medium' } }, pick: () => 'high' })
		expect(quality.suggested).toBe('high')
		expect(quality.get().shadows).toBe('medium')
		expect(quality.preset()).toBe('high')
	})
})

describe('the frame budget on the lite client (quality.dom.test.ts)', () => {
	it('offers the preset below after half a minute under it, once, and never puts it on by itself; its why the frames a second', async () => {
		const { quality } = await lite()
		const heard: string[] = []
		quality.onSlow((lower) => heard.push(lower))
		run(quality, 60, 1 / 60)
		expect(quality.slow()).toBeNull()
		run(quality, 45, 1 / 20)
		expect(quality.slow()).toBe('medium')
		expect(heard).toEqual(['medium'])
		expect(quality.preset()).toBe('high')
		const slowness = quality.slowness()!
		expect(slowness).toMatchObject({ budget: 30 })
		expect(slowness.fps).toBeCloseTo(20, 0)
		expect(slownessWords({ fps: 21.6, budget: 30 })).toBe('22 frames a second, under 30')
		run(quality, 45, 1 / 20)
		expect(heard).toEqual(['medium'])
		quality.set('medium')
		expect(quality.slow()).toBeNull()
		run(quality, 45, 1 / 20)
		expect(quality.slow()).toBe('low')
	})

	it('names the heaviest of the card’s passes, timed from the first slow stretch to the offer and not before or after (QualitySlowness.gpu, .pass)', async () => {
		const { renderer, quality } = await lite()
		const switched: boolean[] = []
		const timePasses = renderer.timePasses.bind(renderer)
		renderer.timePasses = (on) => (switched.push(on), timePasses(on))
		// the renderer's passes by its tasks' names: the view's are the scene ('main'), the cascades the sun's shadows
		renderer.timing.gpuMs = 15.1
		renderer.timing.passes = [
			{ name: 'view', ms: 3.5 },
			{ name: 'view, blended', ms: 1.5 },
			{ name: 'cascade 0', ms: 2.2 },
			{ name: 'cascade 0, still', ms: 1 },
			{ name: 'cascade 1', ms: 3 },
			{ name: 'occlusion', ms: 0.9 }
		]
		// keeping the budget: never timed
		run(quality, 60, 1 / 60)
		expect(switched).toEqual([])
		expect(renderer.stats().passTimes).toBeUndefined()
		run(quality, 45, 1 / 20)
		expect(quality.slow()).toBe('medium')
		expect(switched).toEqual([true, false])
		expect(renderer.timing.on).toBe(false)
		const slowness = quality.slowness()!
		expect(slowness).toMatchObject({ budget: 30, gpu: 15.1 })
		expect(slowness.pass?.name).toBe('shadows (sun)')
		expect(slowness.pass?.ms).toBeCloseTo(6.2)
		expect(slownessWords(slowness)).toBe("shadows (sun) takes 6.2 of the card's 15.1 ms a frame")
		// taken: the why goes with the offer; slow for a stretch, then fast again: timed for the stretch alone
		quality.set('medium')
		expect(quality.slowness()).toBeNull()
		run(quality, 20, 1 / 20)
		run(quality, 30, 1 / 60)
		expect(switched).toEqual([true, false, true, false])
	})

	it('is the game’s to say where it says so, and goes lower by itself where the game asks', async () => {
		const told: string[] = []
		const own = await lite({ onSlow: (lower) => (told.push(lower), true) })
		run(own.quality, 45, 1 / 20)
		expect(told).toEqual(['medium'])
		expect(own.quality.slow()).toBeNull()
		// the presets are all at the screen's own resolution: straight to the next
		const sharp = await lite({ adapt: true, budget: 50 })
		run(sharp.quality, 45, 1 / 40)
		expect(sharp.quality.preset()).toBe('medium')
		expect(sharp.settings.get('renderScale')).toBe(1)
		// a game whose lower presets draw fewer pixels: a tenth at a time on the way
		const adapting = await lite({ adapt: true, budget: 50, presets: { medium: { renderScale: 0.8 }, low: { renderScale: 0.6 } } })
		run(adapting.quality, 45, 1 / 40)
		expect(adapting.quality.preset()).toBe('custom')
		expect(adapting.settings.get('renderScale')).toBe(0.9)
		expect(adapting.renderer.post.settings.renderScale).toBe(0.9)
		run(adapting.quality, 45, 1 / 40)
		expect(adapting.quality.preset()).toBe('medium')
		run(adapting.quality, 45, 1 / 40)
		run(adapting.quality, 45, 1 / 40)
		expect(adapting.quality.preset()).toBe('low')
		run(adapting.quality, 45, 1 / 40)
		expect(adapting.quality.preset()).toBe('low')
	})
})

describe('the pixels drawn and the frames a second, on the lite client (quality.dom.test.ts)', () => {
	it('caps a preset’s resolution so that no more than the game’s pixels are drawn, in steps of 0.05', () => {
		expect(scaleCap(undefined, 2_073_600)).toBe(1)
		expect(scaleCap(undefined, 14_745_600)).toBe(1)
		expect(scaleCap(4_000_000, 14_745_600)).toBe(0.5)
		expect(scaleCap(4_000_000, 8_294_400)).toBe(0.65)
		expect(scaleCap(0, 14_745_600)).toBe(1)
		expect(scaleCap(1, 14_745_600)).toBe(0.25)
	})

	it('caps every preset of the game, not what the player sets by hand', async () => {
		// the page is 1024 × 768 here: a cap of 200,000 pixels is half the resolution
		const { quality, settings, renderer } = await lite({ pixels: 200_000 })
		expect(quality.presets.high.renderScale).toBe(0.5)
		expect(quality.presets.low.renderScale).toBe(0.5)
		expect(settings.get('renderScale')).toBe(0.5)
		expect(renderer.post.settings.renderScale).toBe(0.5)
		quality.set({ renderScale: 0.9 })
		expect(settings.get('renderScale')).toBe(0.9)
		expect(quality.preset()).toBe('custom')
		expect((await lite({ pixels: 0 })).quality.presets.high.renderScale).toBe(1)
	})

	it('takes what the game says anew, and puts the preset on again with it', async () => {
		const { quality, settings } = await lite()
		quality.take({ presets: { high: { renderScale: 0.7, antialias: 'fxaa' } } })
		expect(quality.preset()).toBe('high')
		expect(settings.get('renderScale')).toBe(0.7)
		expect(settings.get('antialias')).toBe('fxaa')
		quality.set({ renderScale: 0.6 })
		quality.take({ presets: { high: { renderScale: 0.8 } } })
		expect(quality.preset()).toBe('custom')
		expect(settings.get('renderScale')).toBe(0.6)
	})

	it('caps the frames on the renderer (renderer.maxFps), none at 0 or nothing sensible; a little under the player’s cap is not slow', async () => {
		const { client, renderer, quality, settings } = await lite({ budget: 50 })
		settings.set('maxFps', '30')
		expect(client.maxFps).toBe(30)
		expect(renderer.maxFps).toBe(30)
		const heard: string[] = []
		quality.onSlow((lower) => heard.push(lower))
		run(quality, 45, 1 / 30)
		expect(heard).toEqual([])
		run(quality, 45, 1 / 20)
		expect(heard).toEqual(['medium'])
		client.maxFps = 0
		expect(renderer.maxFps).toBe(0)
		client.maxFps = Number.NaN
		expect(renderer.maxFps).toBe(0)
	})
})
