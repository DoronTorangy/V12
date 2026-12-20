/**
 * The lite twin of `worldLeaks.dom.test.ts`: what a world leaves behind, on the test renderer
 * (`@v12-engine/render/testing`). Made and taken apart again and again on one renderer (a game after another, the
 * editor's Play), the lite world (`LiteWorldView`) lets go of every geometry, batch, data texture, block of uniforms,
 * stream and side view it asked for, hears no frame of the renderer's after, and leaves the renderer's terms as it
 * found them; and one that fails halfway through being made takes apart what it had made.
 *
 * Not here: what a Babylon scene keeps of its own (`windOf`, `mistOf`…: lite has no scene), and the sun's shadows
 * hearing a scene that outlives them (the renderer's cascades are its own, nothing to hear).
 */
import { createRegistry } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Assets } from '#client/client/assets'
import { GameState } from '#client/client/GameState'
import { GroundWorks } from '#client/client/groundWorks'
import { RtsCamera } from '#client/lite/camera/index'
import { createLiteWorldView, type LiteWorldView } from '#client/lite/world/index'
import { flatTerrain } from './helpers'

beforeEach(() => {
	// the game's files are asked for from a server there is none of here
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

/** What the renderer still holds of what it was asked for: none let go of, and the callbacks it runs each frame */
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
		callbacks: recorded.callbacks,
		lamps: renderer.lamps.count,
		fogOfWar: renderer.world.fogOfWar
	}
}

function makeWorld(renderer: TestRenderer, fail?: string): LiteWorldView {
	const registry = createRegistry(fixtureGame())
	const terrain = flatTerrain(32)
	const canvas = document.createElement('canvas')
	document.body.append(canvas)
	return createLiteWorldView({
		renderer,
		canvas,
		terrain,
		registry,
		view: {},
		assets: new Assets(),
		works: new GroundWorks(),
		state: new GameState(registry, 1, 0),
		camera: () => {
			if (fail === 'camera') throw new Error('no camera')
			return new RtsCamera(canvas, terrain, {})
		},
		fog: () => ({ width: 32, depth: 32, version: 1, revealed: true, visible: new Uint8Array(0), explored: new Uint8Array(0) }),
		regions: () => []
	})
}

describe('a lite world made again and again on one renderer (worldLeaks.dom.test.ts)', () => {
	it('lets go of everything it asked the renderer for, and hears none of its frames after', async () => {
		const renderer = createTestRenderer({ map: { width: 32, depth: 32 } })
		const before = held(renderer)
		for (let i = 0; i < 5; i++) {
			const world = makeWorld(renderer)
			await world.prepare()
			renderer.frames(3, 16)
			expect(held(renderer).batches + held(renderer).geometries).toBeGreaterThan(0)
			world.dispose()
			expect(held(renderer)).toEqual(before)
		}
		// (and nothing was asked of it after: as many made each time)
		const made = renderer.recorded.geometries.length
		const world = makeWorld(renderer)
		await world.prepare()
		world.dispose()
		expect(renderer.recorded.geometries.length - made).toBe(made / 5)
	})

	it('leaves nothing of itself behind, though it fails halfway through being made', () => {
		const renderer = createTestRenderer({ map: { width: 32, depth: 32 } })
		const before = held(renderer)
		for (let i = 0; i < 5; i++) expect(() => makeWorld(renderer, 'camera')).toThrow(/no camera/)
		expect(held(renderer)).toEqual(before)
	})
})
