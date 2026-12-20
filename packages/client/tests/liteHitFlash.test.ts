/**
 * The struck flash of `hitFeel.test.ts`, on the renderer of our own (`lite/units/UnitsView`, `UnitsOptions.flash`): a
 * unit hit has a colour laid over it for a moment, fading (the view's feel as the client resolves it: white, 0.35,
 * 0.12 s; a critical strike warmer, stronger and longer), and the colour the game laid over it (an illusion's) is laid
 * again as the flash is over. The rest of the feel (a flinch, the hit-stop, the swings' streaks, the shakes) is not on
 * the lite path yet.
 */
import { illusion, LocalSession, type World } from '@v12-engine/engine'
import { fixtureGame, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { resolveFeel } from '#client/client/feel'
import { GameState, type StateChanges } from '#client/client/GameState'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { flatTerrain, PLAYER } from './helpers'

const STEP = 1 / 20
const BOX: UnitVisual = { height: 1, shapes: [{ shape: 'box', size: [1, 1, 1], offset: [0, 0.5, 0], color: [0.5, 0.5, 0.5] }] }

/** The colour laid over the copy of the units' parts that stands at `x`, and how much of it */
function overAt(renderer: TestRenderer, x: number) {
	for (const batch of renderer.live((each) => each.material.kind.name === 'unit parts')) {
		const floats = batch.material.kind.copyFloats(batch.material.flags)
		for (let i = 0; i < batch.count; i++)
			if (Math.abs(batch.matrices[i * 16 + 12] - x) < 0.5) return Array.from(batch.extra!.subarray(i * floats + 4, i * floats + 8)).map((value) => Math.round(value * 100) / 100)
	}
}

async function stage(flash: ReturnType<typeof resolveFeel>['flash']) {
	const world: World = await engineWorld(fixtureGame(), { terrain: flatTerrain(32) })
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [16, 30, -4], target: [16, 0, 16] })
	const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: () => BOX, flash })
	const plain = world.spawn('soldier', PLAYER, { x: 8, z: 10 })
	const copy = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
	copy.set(illusion, { of: plain.id, dealt: 1 / 3, taken: 2 })
	const frame = (seconds: number) => {
		units.frame(1, seconds)
		renderer.frame(seconds * 1000)
	}
	for (let i = 0; i < 4; i++) {
		for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
		frame(STEP)
	}
	/** A hit on each, told as a snapshot tells it: the first plain, the second a critical strike */
	const hit = () => {
		const damage = (id: number, crit: boolean) => ({ type: 'damage' as const, id, amount: 5, damageType: 'normal' as const, attack: true, crit })
		units.sync({ added: [], removed: [], changed: [], landed: [], events: [damage(plain.id, false), damage(copy.id, true)] } as unknown as StateChanges)
	}
	return { renderer, frame, hit }
}

describe('the struck flash on the renderer (hitFeel.test.ts)', () => {
	it('lays the feel’s colour over a unit hit, fading, warmer and longer for a critical strike, then the game’s again', async () => {
		const { renderer, frame, hit } = await stage(resolveFeel(undefined).flash)
		expect(overAt(renderer, 8)).toEqual([0, 0, 0, 0])
		expect(overAt(renderer, 12)).toEqual([0.45, 0.65, 1, 0.45])
		hit()
		frame(0.06)
		// half of 0.12 s gone: half of 0.35 (0.175, a float32 under it); a crit's third of 0.18 s gone: two thirds of 0.7
		expect(overAt(renderer, 8)).toEqual([1, 1, 1, 0.17])
		expect(overAt(renderer, 12)).toEqual([1, 0.8, 0.45, 0.47])
		frame(0.08)
		expect(overAt(renderer, 8)).toEqual([0, 0, 0, 0])
		expect(overAt(renderer, 12)?.[3]).toBeGreaterThan(0)
		frame(0.08)
		// the illusion's colour, laid again
		expect(overAt(renderer, 12)).toEqual([0.45, 0.65, 1, 0.45])
	})

	it('flashes nothing where the feel’s flash is off', async () => {
		const { renderer, frame, hit } = await stage(resolveFeel({ flash: false }).flash)
		hit()
		frame(0.06)
		expect(overAt(renderer, 8)).toEqual([0, 0, 0, 0])
		expect(overAt(renderer, 12)).toEqual([0.45, 0.65, 1, 0.45])
	})
})
