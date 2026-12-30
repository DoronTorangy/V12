/**
 * The lite twin of the example's `glow.spec.ts` (a Playwright spec, on Babylon), as far as it is the world's: the
 * map's glow spread as the Look panel's Glow sets it, the glow drawn at a quarter of the pixels or not at all, and a
 * devil's sword of the game's scenery hardly glowing by day and fully at night (melee's lite view says
 * `'weapons/devils_sword.glb': { glow: { day: 0.1, night: 1 } }`, as its Babylon view). On the renderer's glow layer
 * (`LiteGlow`, `renderer.glow`) and the scenery's own colour of a material that shines (`glowColour`).
 *
 * Not here: the editor's search palette, its Look panel's step of the history and the model setup's glow fold (the
 * editor's, on no renderer); the editor's graphics' glow on lite (a gap: `editor.drawing.glow` is a stand-in).
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { glowAmount, glowColour } from '#client/lite/scenery/glow'
import { LiteGlow, type NightTold } from '#client/lite/world/glow'

/** The sword's, as melee's view says it */
const SWORD = { day: 0.1, night: 1 }

describe('glow.spec.ts: the map’s glow, a devil’s sword at night, the glow drawn or not', () => {
	it('the map’s spread widens the blur, as one step taken back gives the game’s', () => {
		const renderer = createTestRenderer()
		const glow = new LiteGlow(renderer)
		glow.frame(1)
		expect(renderer.glow.kernel).toBe(32)
		glow.apply({ glow: { spread: 1.05 } })
		glow.frame(1)
		expect(renderer.glow.kernel).toBe(Math.round(32 * 1.05))
		glow.apply({})
		glow.frame(1)
		expect(renderer.glow.kernel).toBe(32)
	})

	it('what stands before a thing hides its glow where the game says so, and the map over the game', () => {
		const renderer = createTestRenderer()
		const glow = new LiteGlow(renderer)
		glow.frame(1)
		expect(renderer.glow.hidden).toBe(false)
		glow.look = { hidden: true }
		glow.frame(1)
		expect(renderer.glow.hidden).toBe(true)
		glow.apply({ glow: { hidden: false } })
		glow.frame(1)
		expect(renderer.glow.hidden).toBe(false)
		glow.apply({ glow: { strength: 0.5 } })
		glow.frame(1)
		expect(renderer.glow.hidden).toBe(true)
	})

	it('a devil’s sword shines hardly by day and fully at night, the night told as the lamps come up', () => {
		const renderer = createTestRenderer()
		const glow = new LiteGlow(renderer)
		const sword: NightTold = { night: -1 }
		glow.told.push(sword)
		glow.frame(1)
		expect(sword.night).toBe(0)
		expect(glowAmount(SWORD, sword.night)).toBeCloseTo(0.1)
		expect(glowColour([1, 0.2, 0.1], SWORD, sword.night)![0]).toBeCloseTo(0.1)
		// 23:00: no daylight, the lamps fully up
		glow.frame(0)
		expect(sword.night).toBe(1)
		expect(glowColour([1, 0.2, 0.1], SWORD, sword.night)).toEqual([1, 0.2, 0.1])
		// what was not made to shine glows not, whatever the model says
		expect(glowColour([0, 0, 0], SWORD, 1)).toBeUndefined()
	})

	it('drawn not at all, or at a quarter of the pixels with Babylon’s kernel there (16)', () => {
		const renderer = createTestRenderer()
		const glow = new LiteGlow(renderer)
		glow.quality = 'off'
		expect(renderer.glow.quality).toBe('off')
		glow.quality = 'low'
		glow.frame(1)
		expect(renderer.glow.quality).toBe('low')
		expect(renderer.glow.kernel).toBe(16)
	})
})
