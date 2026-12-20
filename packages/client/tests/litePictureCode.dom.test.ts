/**
 * Part of the lite twin of `picture.test.ts`: the picture of the lite world (`LiteWorldView`, `lite/world/picture.ts`)
 * as the game's code and the day's light have it. The temporal blend started over where the light jumps (an hour
 * set, noon to midnight in a frame: the client's B51), not as the day goes by; a game's function over the picture
 * (`GameView.world.picture` as code, the client's `withPicture`) handed the world's picture once, its look and its
 * `adjust` set from it, what it gives back called as the world goes; the look changed in code every frame
 * (`adjust`), by the hour, under a cinematic's say. And the glow's (`glow.test.ts`): a game's function over the glow
 * (`GameView.world.glow` as code, `withGlow`) handed the world's glow once, what it gives back called as it goes.
 */
import { createRegistry } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Assets } from '#client/client/assets'
import { GameState } from '#client/client/GameState'
import { GroundWorks } from '#client/client/groundWorks'
import type { GameView } from '#client/client/view'
import { RtsCamera } from '#client/lite/camera/index'
import type { LitePicture } from '#client/lite/world/picture'
import { createLiteWorldView, type LiteWorldView } from '#client/lite/world/index'
import { flatTerrain } from './helpers'

const made: LiteWorldView[] = []
// (no file is read: the ground's pictures are asked for and not there)
beforeEach(() => vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) })))
afterEach(() => {
	for (const world of made.splice(0)) world.dispose()
	document.body.replaceChildren()
	vi.unstubAllGlobals()
})

function world(view: GameView['world'] = {}) {
	const renderer = createTestRenderer({ map: { width: 32, depth: 32 } })
	const registry = createRegistry(fixtureGame())
	const terrain = flatTerrain(32)
	const canvas = document.createElement('canvas')
	document.body.append(canvas)
	const lite = createLiteWorldView({
		renderer,
		canvas,
		terrain,
		registry,
		view: { world: view },
		assets: new Assets(),
		works: new GroundWorks(),
		state: new GameState(registry, 1, 0),
		camera: () => new RtsCamera(canvas, terrain, {}),
		fog: () => ({ width: 32, depth: 32, version: 1, revealed: true, visible: new Uint8Array(0), explored: new Uint8Array(0) }),
		regions: () => []
	})
	made.push(lite)
	/** A frame at a light of the day (1 by day, 0 at night) */
	const frame = (level: number, hour?: number) => {
		lite.daylight.level = level
		;(lite.daylight as { hour?: number }).hour = hour
		lite.frameLight(1 / 60)
		lite.framePicture()
	}
	return { renderer, lite, frame }
}

describe('the temporal blend where the light jumps (picture.test.ts: B51)', () => {
	it('starts over where the light jumps, not as the day goes by', () => {
		const { renderer, frame } = world()
		frame(1, 12)
		const before = renderer.post.resets
		// a dusk going by: the blend goes on
		frame(0.97, 18)
		frame(0.94, 18.1)
		expect(renderer.post.resets).toBe(before)
		// an hour set: noon to midnight in a frame
		frame(0, 0)
		expect(renderer.post.resets).toBe(before + 1)
		frame(0, 0.1)
		expect(renderer.post.resets).toBe(before + 1)
	})
})

describe('a game’s code over the picture (picture.test.ts: withPicture, adjust)', () => {
	it('hands the game’s function the picture once, its look and adjust its own, what it gives back called as the world goes', () => {
		let handed = 0
		let undone = 0
		let given: LitePicture | undefined
		const { lite, renderer, frame } = world({
			picture: (picture) => {
				handed++
				given = picture as unknown as LitePicture
				given.look = { vignette: 0.2, night: { vignette: 0.6 } }
				given.adjust = (look, at) => ({ ...look, exposure: at.hour === 12 ? 2 : 1 })
				return () => void undone++
			}
		})
		expect(handed).toBe(1)
		expect(given).toBe(lite.picture)
		frame(1, 12)
		expect(lite.picture.now.vignette).toBeCloseTo(0.2)
		expect(lite.picture.now.exposure).toBe(2)
		expect(renderer.post.settings.exposure).toBe(2)
		// asked again every frame: by the hour
		frame(1, 13)
		expect(lite.picture.now.exposure).toBe(1)
		// under a cinematic's say
		lite.picture.cinematic = { look: { exposure: 3 } }
		frame(1, 12)
		expect(lite.picture.now.exposure).toBe(3)
		expect(lite.picture.beneath.exposure).toBe(2)
		lite.picture.cinematic = null
		// none: the look as it is
		lite.picture.adjust = undefined
		frame(1, 12)
		expect(lite.picture.now.exposure).toBeUndefined()
		made.splice(made.indexOf(lite), 1)
		lite.dispose()
		expect(undone).toBe(1)
	})

	it('takes the game’s look as data as before', () => {
		const { lite, frame } = world({ picture: { vignette: 0.3 } })
		frame(1, 12)
		expect(lite.picture.now.vignette).toBeCloseTo(0.3)
	})
})

describe('a game’s code over the glow (glow.test.ts: withGlow)', () => {
	it('gives it a function, called once, whose answer takes it away', () => {
		let handed = 0
		let gone = 0
		const { lite, renderer } = world({
			glow: (given) => {
				handed++
				given.look = { strength: 3 }
				return () => void gone++
			}
		})
		expect(handed).toBe(1)
		expect(lite.glow.look.strength).toBe(3)
		lite.glow.frame(1)
		expect(renderer.glow.intensity).toBe(3)
		made.splice(made.indexOf(lite), 1)
		lite.dispose()
		expect(gone).toBe(1)
	})
})
