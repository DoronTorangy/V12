/**
 * The lite twin of the editor's `mapEffects.test.ts`, its map's effects (effects plan F3): `MapFxView` of the lite
 * effects (`lite/fx/mapFx.ts`) playing on the lite `FxView` over the test renderer as the map says (where, its knobs,
 * when, at which quality), changed as the map changes. The editor's half of the old file (put down, changed, copied,
 * moved, turned, named and taken away, each a step) is `MapEditor`'s, on no renderer
 */
import { describe, expect, it } from 'vitest'
import type { MapFx } from '#client/client/maps/looks'
import { MapFxView, mapFxWhen } from '#client/lite/fx/mapFx'
import { system } from './liteFxFixture'

const glow = { parts: [{ light: { color: '#ffb060', intensity: 2 } }] }

function setUp(amount = 1, level = 1) {
	const { fx, renderer } = system({ groundAt: () => 2, amount: () => amount })
	fx.defs = { glow, other: glow }
	const daylight = { level, hour: undefined }
	const effects = new MapFxView(
		() => fx,
		() => 2,
		daylight
	)
	return { fx, effects, renderer }
}

describe("a map's effects (mapEffects.test.ts)", () => {
	it('play where they stand, over the ground, with their knobs, and follow the map as it changes', () => {
		const { fx, effects } = setUp()
		const camp: MapFx = { id: 1, fx: 'glow', x: 4, z: 5, height: 1, params: { size: 2 }, scale: 1.5 }
		effects.set([camp, { id: 2, fx: 'glow', x: 1, z: 1, on: false }])
		expect(fx.list()).toHaveLength(1)
		const playing = effects.of(1)!
		expect(playing.params).toMatchObject({ size: 2 })
		// a knob changed: the same one, changed; another effect: played again; gone from the map: stopped
		effects.set([{ ...camp, params: { size: 3 } }])
		expect(effects.of(1)).toBe(playing)
		expect(playing.params.size).toBe(3)
		effects.set([{ ...camp, fx: 'other' }])
		effects.frame(1)
		expect(effects.of(1)).not.toBe(playing)
		effects.set([])
		expect(effects.of(1)).toBeUndefined()
	})

	it('play at the hours and the quality they say', () => {
		expect([mapFxWhen('night', 12, 1), mapFxWhen('night', 2, 0), mapFxWhen('day', 12, 1), mapFxWhen(undefined, 3, 0)]).toEqual([false, true, true, true])
		expect([20, 3, 12].map((hour) => mapFxWhen({ from: 19, to: 5 }, hour, 1))).toEqual([true, true, false])
		const low = setUp(0.35, 0)
		low.effects.set([
			{ id: 1, fx: 'glow', x: 1, z: 1, quality: 'medium' },
			{ id: 2, fx: 'glow', x: 1, z: 1, when: 'night' },
			{ id: 3, fx: 'glow', x: 1, z: 1, when: 'day' }
		])
		expect([1, 2, 3].map((id) => !!low.effects.of(id))).toEqual([false, true, false])
	})
})
