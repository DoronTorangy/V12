/**
 * The rest of the lite twin of `warm.test.ts` (the rest: `liteWarm.test.ts`): the run in the background waiting while
 * it is told to, the time waited not its own; the shaders each piece made counted under `warm` (a piece's are those the
 * renderer was asked for while it was built, `LiteWarmHost.shaders`: an effect's streams), none again for what was
 * made before; what decides it asking a function of the game by scene and map, every one picked where nothing is
 * listed, none where the scene says false; and the view drawn behind the loading screen until a round of frames draws
 * as much as the one before with nothing left to make ready (`LiteGameClient.prepare`, the lite client's own view
 * piece), never past its time.
 *
 * Obsolete on lite (Babylon's alone): a mesh compiled in its passes with the scene's checks (`meshesReady`), a material
 * nothing draws compiled on a plane of its own, a shared model's mesh built ahead, and the units' copies with their own
 * skeletons built in their owners' colours and kept for the units that come up close: Babylon compiles an effect per
 * mesh and material as it first draws them, and builds a unit's skeleton and meshes as it comes up close; on the
 * renderer a material kind's pipelines are made as its batches are (`Renderer.ready`), and a unit up close is a copy
 * moved into its model's batches, nothing built. The first-seen report's `warm` causes are the report's, not on lite
 * (firstSeen's gap).
 *
 * Not on lite (a gap, in the check's list): the count each piece made is 0 on lite: the lite client tells the run no
 * count (`LiteWarmHost.shaders` unset), and an effect's streams are made by the frames after it is played, outside the
 * asks the run counts over.
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameView } from '#client/client/view'
import { picks, resolveWarm, runWarmJobs, type WarmJob, type WarmMeans } from '#client/client/warmLook'
import { LiteGameClient } from '#client/lite/client/index'
import { PLAYER, testWorld } from './helpers'

const means: WarmMeans = { nextFrame: (ms) => new Promise((done) => setTimeout(done, Math.min(ms, 5))), shaders: () => 0 }

describe('the warm-up’s run, on lite (warm.test.ts)', () => {
	it('in the background, waits while it is told to, the time waited not its own', async () => {
		const log: string[] = []
		let waits = 3
		const job: WarmJob = { kind: 'unit', name: 'a', build: () => (log.push('build a'), { ready: () => true, done: () => undefined }) }
		const result = await runWarmJobs(
			[job],
			{ priority: 'background', budgetMs: 40, waitWhile: () => waits-- > 0 },
			{ ...means, nextFrame: () => new Promise((done) => setTimeout(done, 20)) }
		)
		expect(waits).toBeLessThan(0)
		// three waits of 20 ms each are past its 40 ms: not taken from them
		expect(result.warmed.map((item) => item.name)).toEqual(['a'])
	})

	it('counts the shaders each piece made as it was built and asked, under `warm`, and none for what made none', async () => {
		// (the run's count, as the lite warm-up is run on it: the pipelines asked of the renderer while a piece is built)
		let made = 0
		const counting: WarmMeans = { ...means, shaders: () => made }
		const job = (name: string, shaders: number): WarmJob => ({
			kind: 'fx',
			name,
			build: () => ((made += shaders), { ready: () => true, done: () => undefined })
		})
		const result = await runWarmJobs([job('spark', 3), job('again', 0)], {}, counting)
		expect(result.warmed.map((item) => [item.name, item.shaders])).toEqual([
			['spark', 3],
			['again', 0]
		])
		expect(result.shaders).toBe(3)
	})
})

describe('what decides the warm-up, on lite (warm.test.ts)', () => {
	it('asks a function of the game by scene and map; every one where nothing is listed; none where the scene says false', () => {
		const asked: unknown[] = []
		const view = (context: { scene?: string }) => {
			asked.push(context.scene)
			return context.scene === 'menu' ? false : { copies: 2 }
		}
		expect(resolveWarm(view, { scene: 'menu' })).toBe(false)
		expect(resolveWarm(view, { scene: 'mission' })).toEqual({ copies: 2 })
		expect(asked).toEqual(['menu', 'mission'])
		expect(picks(undefined, 'a')).toBe(true)
		expect(resolveWarm({ units: 'all' }, {}, false)).toBe(false)
	})
})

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

describe('the view drawn behind the loading screen, on lite (warm.test.ts: the view’s piece)', () => {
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

	it('draws frames until a round draws as much as the one before with nothing left to make ready, within its time', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		const renderer = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
		const page = document.createElement('main')
		const canvas = document.createElement('canvas')
		const overlay = document.createElement('canvas')
		page.append(canvas, overlay)
		document.body.append(page)
		const view: GameView = { units: { looks: {} } }
		const client = new LiteGameClient({ canvas, overlay, session, view, renderer })
		// each frame the page gives is one of the renderer's
		vi.stubGlobal('requestAnimationFrame', (call: () => void) => setTimeout(() => (renderer.frame(16), call()), 0))
		const ready = vi.spyOn(renderer, 'ready')
		const base = renderer.stats()
		const stats = vi.spyOn(renderer, 'stats').mockReturnValue({ ...base, draws: 12 })
		const started = performance.now()
		await client.prepare(5)
		// (a round to see what is drawn, one more to find it the same)
		expect(ready.mock.calls.length).toBeGreaterThanOrEqual(2)
		expect(stats.mock.calls.length).toBeGreaterThanOrEqual(2)
		expect(performance.now() - started).toBeLessThan(5000)
		// what grows a round is drawn again until it stops
		ready.mockClear()
		let draws = 0
		stats.mockImplementation(() => ({ ...base, draws: Math.min((draws += 4), 12) }))
		await client.prepare(5)
		expect(ready.mock.calls.length).toBeGreaterThanOrEqual(4)
		client.dispose()
	})
})
