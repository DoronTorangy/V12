/**
 * A knob of the quality a game leaves out of its settings (`GameView.hud.settings.hide: ['debris']`, as the quality's
 * page shows): the quality still reads, sets and changes presets, the knobs that are there as the preset says
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { testClient } from '#client/api/testing'
import { PRESETS } from '#client/client/quality'
import { Quality } from '#client/client/qualityClass'
import { Settings } from '#client/client/settings'
import type { GameSettings } from '#client/client/settings'

beforeEach(() => localStorage.clear())

/** As much of a client as the quality's knobs act on, with its settings and its quality */
function setup(game: GameSettings) {
	const client = testClient({
		view: { hud: { settings: game } },
		session: { can: {} } as never,
		camera: { edgePan: true, edgeSize: 12, panSpeed: 40, shakes: true } as never,
		layers: { root: document.createElement('div') } as never,
		showAllBars: false,
		blood: true,
		renderScale: 1,
		fxAmount: 1,
		debrisMost: 100,
		sounds: { level: () => 1, setLevel: () => {} } as never
	})
	const quality = new Quality(client, {
		engine: {} as never,
		sun: { shadowEnabled: true } as never,
		shadows: { mapSize: 0, numCascades: 0 } as never,
		antialias: false
	})
	Object.assign(client, { quality })
	const settings = new Settings(client, game)
	Object.assign(client, { settings })
	const unlisten = quality.listen()
	return { client, quality, settings, unlisten }
}

describe('the quality with a knob left out of the settings', () => {
	it('reads the knobs, puts a preset on, and says which it is', async () => {
		const { client, quality, settings, unlisten } = setup({ hide: ['debris'] })
		await settings.ready
		expect(() => quality.get()).not.toThrow()
		quality.set('low')
		expect(quality.preset()).toBe('low')
		expect(settings.get('shadows')).toBe(PRESETS.low.shadows)
		expect(client.renderScale).toBe(PRESETS.low.renderScale)
		// a knob the player sets: custom, then back to the preset it matches again
		quality.set({ shadows: 'high' })
		expect(quality.preset()).toBe('custom')
		quality.set({ shadows: PRESETS.low.shadows })
		expect(quality.preset()).toBe('low')
		// what is lower, from a custom render resolution
		quality.set({ renderScale: 0.9 })
		expect(quality.lower()).toBeDefined()
		unlisten()
	})
})
