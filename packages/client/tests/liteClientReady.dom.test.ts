/**
 * The rest of the lite twin of `clientFailure.dom.test.ts` (the rest: `liteClientFailure.dom.test.ts`): a lite client
 * made whole by `createLiteClient` is taken apart when what it waits for before the game starts fails after it was made
 * (RV25: `client.settings.ready`), and its renderer and session with it. The renderer is the test renderer with a card
 * that is never lost, handed in where `createRenderer` would make one on the page's card; the effects the client
 * makes itself, as when it is handed none (the test renderer has no card's texture to draw their sheets on).
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameView } from '#client/client/view'
import { Settings } from '#client/client/settings'
import { createLiteClient } from '#client/lite/client/index'
import { PLAYER, testWorld } from './helpers'

let made: TestRenderer | undefined
vi.mock('@v12-engine/render', async (original) => ({
	...(await original<typeof import('@v12-engine/render')>()),
	createRenderer: async () => made!
}))

// (the effects' sheets are drawn on a card's own texture, which the test renderer has not: made by the client in their
// place, as when it is handed none)
vi.mock('#client/lite/fx/index', async (original) => ({
	...(await original<typeof import('#client/lite/fx/index')>()),
	createWorldFx: async () => undefined
}))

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

/** A canvas's 2D drawing that draws nothing: every call answered */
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
	// (a page with WebGPU: the renderer is the test's)
	Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
})

afterEach(() => {
	document.body.replaceChildren()
	made = undefined
	delete (navigator as { gpu?: unknown }).gpu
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

describe('a lite client whose wait before the game starts fails (clientFailure.dom.test.ts, RV25)', () => {
	it('is taken apart, its renderer and session with it, and says why', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		made = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
		const disposed = vi.spyOn(made, 'dispose')
		// the settings read, then put to use as they come: that fails (the constructor's own first)
		const store = { read: async () => ({ values: {} }), write: async () => undefined }
		let applied = 0
		const apply = Settings.prototype.applyAll
		vi.spyOn(Settings.prototype, 'applyAll').mockImplementation(function (this: Settings) {
			if (++applied > 1) throw new Error('no storage')
			apply.call(this)
		})
		await expect(createLiteClient({ ...canvases(), session, view, settingsStore: store as never })).rejects.toThrow('no storage')
		expect(applied).toBe(2)
		expect(disposed).toHaveBeenCalled()
		expect(world.disposed).toBe(true)
	})

	it('is the client, whole, where it does not fail', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		made = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
		const store = { read: async () => ({ values: {} }), write: async () => undefined }
		const client = await createLiteClient({ ...canvases(), session, view, settingsStore: store as never })
		expect(world.disposed).toBe(false)
		client.dispose()
		expect(world.disposed).toBe(true)
	})
})
