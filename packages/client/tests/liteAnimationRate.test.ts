/**
 * The lite twin of `animationRate.test.ts`: how fast the units' clips play on the renderer of our own, asked by
 * several (`UnitsView.animationRate`, the client's `setAnimationRate`): a cinematic's slow motion (the lite
 * cinematics' bridge asks it as `cinematic`) and the game frozen multiply, and letting go of one leaves the other's.
 * (The lite client's frozen game hands its world no time at all: the clips stand with the rest.)
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import { UnitsView } from '#client/lite/units/UnitsView'
import { createRegistry } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

describe('the units’ clips at the rates asked (animationRate.test.ts: setAnimationRate)', () => {
	it('plays the clips at every rate asked, one times another, and lets go of each alone', () => {
		const state = new GameState(createRegistry(fixtureGame()), 1, 1)
		const units = new UnitsView(createTestRenderer(), { ground: { heightAt: () => 0 } as never, state, visualOf: () => undefined })
		expect(units.clipRate).toBe(1)
		units.animationRate('cinematic', 0.25)
		expect(units.clipRate).toBe(0.25)
		units.animationRate('frozen', 0)
		expect(units.clipRate).toBe(0)
		units.animationRate('cinematic', null)
		expect(units.clipRate).toBe(0)
		units.animationRate('frozen', null)
		expect(units.clipRate).toBe(1)
	})
})
