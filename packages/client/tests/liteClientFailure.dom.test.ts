/**
 * The lite twin of `clientFailure.dom.test.ts`: a lite client that fails to be made takes apart what it had made (the
 * renderer and all it was asked for, the session, the camera's listeners on the window); one with no renderer to be
 * had (no WebGPU) disposes the session it was handed. And the lite client made whole on the test renderer
 * (`createTestRenderer({ card: true })`: a card that is never lost) and taken apart: every batch, geometry, texture,
 * block of uniforms and stream let go of, no frame heard.
 *
 * And the lite client's layers of cells as a screen's code reaches them (a twin of `foliageStyles.test.ts` in part):
 * `client.foliage(layer)`, `client.cellLayers.set`, the map's bushes said anew (`client.setEnvironment`).
 *
 * Not here: what the client waits for before the game starts failing after it was made (`createLiteClient` awaits
 * `settings.ready` and disposes the client: reached only past a real renderer).
 */
import { LocalSession, Terrain } from '@v12-engine/engine'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameView } from '#client/client/view'
import { foliage as clientFoliage } from '#client/client/foliageSource'
import { createLiteClient, LiteGameClient, liteView } from '#client/lite/client/index'
import { foliage } from '#client/lite/layers/index'
import { PLAYER, testWorld } from './helpers'

const view: GameView = { units: { looks: {} } }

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

/** A canvas's 2D drawing that draws nothing (the HUD's overlay): every call answered */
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

beforeEach(() => {
	vi.stubGlobal('AudioContext', FakeAudio)
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(drawing as never)
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

function canvases() {
	const page = document.createElement('main')
	const canvas = document.createElement('canvas')
	const overlay = document.createElement('canvas')
	page.append(canvas, overlay)
	document.body.append(page)
	return { canvas, overlay }
}

const arrowTaken = () => {
	const event = new KeyboardEvent('keydown', { code: 'ArrowRight', cancelable: true })
	window.dispatchEvent(event)
	return event.defaultPrevented
}

/** What the renderer holds of what it was asked for, not let go of */
function held(renderer: TestRenderer) {
	const { recorded } = renderer
	const live = <T extends { disposed: boolean }>(list: readonly T[]) => list.filter((each) => !each.disposed).length
	return {
		geometries: live(recorded.geometries),
		batches: live(recorded.batches),
		textures: live(recorded.textures),
		uniforms: live(recorded.uniforms),
		streams: live(recorded.streams),
		views: live(recorded.views),
		callbacks: recorded.callbacks
	}
}
const NOTHING = { geometries: 0, batches: 0, textures: 0, uniforms: 0, streams: 0, views: 0, callbacks: 0 }

describe('a lite client that fails to be made (clientFailure.dom.test.ts)', () => {
	it('takes apart what it had made: the renderer and all it was asked for, the session, the listeners on the window', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		// (no card under the test renderer: the client fails as it reads it, halfway through being made)
		const renderer = createTestRenderer({ map: { width: session.terrain.width, depth: session.terrain.depth } })
		const disposed = vi.spyOn(renderer, 'dispose')
		expect(() => new LiteGameClient({ ...canvases(), session, view, renderer })).toThrow(/no card/)
		expect(disposed).toHaveBeenCalled()
		expect(world.disposed).toBe(true)
		expect(held(renderer)).toEqual(NOTHING)
		// the camera it had made listens no more
		expect(arrowTaken()).toBe(false)
	})

	it('disposes the session it was handed when no renderer can be made', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		// (no WebGPU in this page)
		await expect(createLiteClient({ ...canvases(), session, view })).rejects.toThrow(/WebGPU/)
		expect(world.disposed).toBe(true)
	})
})

describe('a lite client made whole on the test renderer, taken apart', () => {
	it('lets go of everything it asked the renderer for, the session, the listeners', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		const renderer = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
		const client = new LiteGameClient({ ...canvases(), session, view, renderer })
		renderer.frames(3, 16)
		expect(held(renderer).batches + held(renderer).geometries).toBeGreaterThan(0)
		expect(arrowTaken()).toBe(true)
		client.dispose()
		// (what was asked for and comes after, the waterfalls' pictures, let go of as it comes)
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(held(renderer)).toEqual(NOTHING)
		expect(world.disposed).toBe(true)
		expect(arrowTaken()).toBe(false)
	})
})

describe('the lite client’s layers of cells (foliageStyles.test.ts: client.foliage, client.cellLayers.set, client.setEnvironment)', () => {
	it('a screen’s handle on a layer of grass, a look set in code taken in place, and the map’s bushes said anew laid over the game’s', async () => {
		const size = 32
		const terrain = new Terrain(size, size, new Float32Array((size + 1) * (size + 1)), undefined, {
			cells: { grass: new Uint8Array(size * size).fill(2) }
		})
		const world = await testWorld(terrain)
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		const renderer = createTestRenderer({ card: true, map: { width: size, depth: size } })
		const grass = liteView({ units: { looks: {} } }, { layers: { grass: foliage({ density: 1, styles: { 2: { height: 2 } } }) } })
		const client = new LiteGameClient({ ...canvases(), session, view: grass, renderer })
		const handle = client.foliage('grass')!
		expect(handle).toBeDefined()
		expect(client.foliage('water')).toBeUndefined()
		expect(handle.style(2)).toEqual({ density: 1, height: 2 })
		const part = client.cellLayers.of('grass')[0]
		// in code: a look of the renderer's, then of the client's `foliage`, each taken in place
		client.cellLayers.set('grass', foliage({ density: 1, styles: { 2: { height: 3 } } }))
		expect(handle.style(2)).toEqual({ density: 1, height: 3 })
		client.cellLayers.set('grass', clientFoliage({ density: 1, styles: { 2: { height: 4 } } }) as never)
		expect(handle.style(2)).toEqual({ density: 1, height: 4 })
		expect(client.cellLayers.of('grass')[0]).toBe(part)
		// the map's bushes said anew (the rules' setEnvironment, this screen's code): laid over the game's look
		client.setEnvironment({ bushes: { grass: { styles: { 2: { tip: [0.1, 0.9, 0.1] } } } } as never })
		expect(handle.style(2)).toEqual({ density: 1, height: 2, colors: { tip: [0.1, 0.9, 0.1] } })
		expect(client.cellLayers.of('grass')[0]).toBe(part)
		client.dispose()
	})
})
