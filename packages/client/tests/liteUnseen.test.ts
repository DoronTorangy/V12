/**
 * How a unit its enemies cannot see fades (`lite/units/unseen.ts`, `UnseenLook`): its timing, turned back halfway, and
 * the units' view with a real game: its own side sees it through from then on, an enemy sees it go to nothing, though
 * the game as their screen knows it has it no more, and come back; its plate and its effect go along
 */
import { applyBuff, type BuffDef, LocalSession, type World } from '@v12-engine/engine'
import { fixtureGame, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { UnseenLook } from '#client/client/looks'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { fadeAt, stepUnseen, unseenBarShare, unseenLookOf, unseenShare } from '#client/lite/units/unseen'
import { ENEMY, flatTerrain, PLAYER } from './helpers'

const STEP = 1 / 20

describe('the fade of what its enemies cannot see', () => {
	const look = unseenLookOf({ opacity: 0.5, out: 0.6, in: 0.3 }, undefined)

	it('takes the client’s own for what nobody says, the view’s, and the type’s over it field by field', () => {
		expect(unseenLookOf(undefined, undefined)).toMatchObject({ opacity: 0.58, out: 0.6, in: 0.35, strength: 0.8 })
		expect(unseenLookOf({ opacity: 0.3, fx: 'dust', rim: { strength: 0.5 } }, { opacity: 0.7 })).toMatchObject({
			opacity: 0.7,
			strength: 0.5,
			fxOut: 'dust',
			fxIn: 'dust'
		})
		expect(unseenLookOf({ rim: false, fx: { in: 'back' } }, undefined)).toMatchObject({ strength: 0, fxOut: undefined, fxIn: 'back' })
	})

	it('goes to its opacity for its own side and to nothing for its enemies, over the time its look says', () => {
		for (const [state, least] of [
			['faded', 0.5],
			['gone', 0]
		] as const) {
			const fade = fadeAt('seen', look)
			let last = unseenShare(fade)
			let time = 0
			while (!stepUnseen(fade, state, look, 0.02)) {
				time += 0.02
				const share = unseenShare(fade)
				expect(share).toBeLessThanOrEqual(last)
				last = share
			}
			expect(time).toBeCloseTo(0.6, 1)
			expect(unseenShare(fade)).toBeCloseTo(least, 5)
			// an enemy's bar goes with it; its own side's stays to be read
			expect(unseenBarShare(fade)).toBeCloseTo(state === 'gone' ? 0 : 0.8, 5)
		}
	})

	it('turned back halfway goes on from where it is, with no jump', () => {
		const fade = fadeAt('seen', look)
		for (let i = 0; i < 15; i++) stepUnseen(fade, 'gone', look, 0.02)
		const halfway = unseenShare(fade)
		expect(halfway).toBeCloseTo(0.5, 1)
		stepUnseen(fade, 'seen', look, 0.001)
		expect(unseenShare(fade)).toBeCloseTo(halfway, 1)
		let steps = 0
		while (!stepUnseen(fade, 'seen', look, 0.01)) steps++
		// half the way back, half the time
		expect(steps * 0.01).toBeCloseTo(0.15, 1)
		expect(unseenShare(fade)).toBe(1)
	})

	it('found by an enemy while it is gone, it comes up to what its own side sees, and goes again', () => {
		const fade = fadeAt('gone', look)
		expect(unseenShare(fade)).toBe(0)
		stepUnseen(fade, 'faded', look, 0.01)
		expect(unseenShare(fade)).toBeLessThan(0.1)
		while (!stepUnseen(fade, 'faded', look, 0.01));
		expect(unseenShare(fade)).toBeCloseTo(0.5, 5)
		while (!stepUnseen(fade, 'gone', look, 0.01));
		expect(unseenShare(fade)).toBe(0)
	})
})

const BOX: UnitVisual = {
	height: 3.6,
	unseen: { fx: 'dust' },
	shapes: [{ shape: 'box', size: [1, 1, 1], offset: [0, 0.5, 0], color: [0.5, 0.5, 0.5] }]
}
const VEIL: BuffDef = { id: 'veil', name: 'Veil', duration: 5, invisible: true }

/** The units' parts drawn: how much of each is there, the variant it is drawn by, the colour over it */
function drawn(renderer: TestRenderer) {
	const out: { share: number; flags: string; over: number }[] = []
	for (const batch of renderer.live((each) => each.material.kind.name === 'unit parts')) {
		const floats = batch.material.kind.copyFloats(batch.material.flags)
		for (let i = 0; i < batch.count; i++)
			out.push({ share: batch.extra![i * floats + 3], flags: batch.material.flags, over: batch.extra![i * floats + 7] })
	}
	return out
}

/** A soldier of `owner`, watched by the player */
async function stage(owner: number, unseen?: UnseenLook) {
	const game = fixtureGame()
	const world: World = await engineWorld({ ...game, buffs: [...(game.buffs ?? []), VEIL] }, { terrain: flatTerrain(32) })
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [16, 30, -4], target: [16, 0, 16] })
	const played: { effect: unknown; scale?: number; on?: number }[] = []
	const units = new UnitsView(renderer, {
		ground: session.terrain,
		state,
		visualOf: () => BOX,
		unseen,
		feelHost: { fx: (effect, options) => void played.push({ effect, scale: options.scale, on: options.on }) }
	})
	const soldier = world.spawn('soldier', owner, { x: 12, z: 10 })
	const frames = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds / STEP); i++) {
			for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
			units.frame(1, STEP)
			renderer.frame(STEP * 1000)
		}
	}
	frames(0.2)
	return { world, state, renderer, units, soldier, frames, played }
}

describe('the units’ view of one its enemies cannot see', () => {
	it('fades its own side’s to see-through, light on its edges, and back to whole', async () => {
		const { world, renderer, units, soldier, frames, played } = await stage(PLAYER)
		expect(drawn(renderer)).toEqual([{ share: 1, flags: '', over: 0 }])
		applyBuff(world, soldier, 'veil')
		frames(0.3)
		const [half] = drawn(renderer)
		expect(half.share).toBeGreaterThan(0.6)
		expect(half.share).toBeLessThan(0.95)
		expect(half.flags).toBe('dither veil')
		frames(1)
		const [faded] = drawn(renderer)
		expect(faded.share).toBeCloseTo(0.58, 5)
		expect(faded.over).toBeCloseTo(0.8, 5)
		expect(units.barShareOf(soldier.id)).toBeCloseTo(0.8, 5)
		frames(4.6)
		expect(drawn(renderer)).toEqual([{ share: 1, flags: '', over: 0 }])
		// an effect as it goes and one as it comes back, as much bigger as it is taller than a man
		expect(played).toEqual([
			{ effect: 'dust', scale: 2, on: soldier.id },
			{ effect: 'dust', scale: 2, on: soldier.id }
		])
	})

	it('fades who the game says stands hidden too, for as long as it says so', async () => {
		const grass = new Set<number>()
		const { renderer, soldier, frames } = await stage(PLAYER, { also: ({ id }) => grass.has(id) })
		expect(drawn(renderer)).toEqual([{ share: 1, flags: '', over: 0 }])
		grass.add(soldier.id)
		frames(1)
		expect(drawn(renderer)[0].share).toBeCloseTo(0.58, 5)
		grass.clear()
		frames(1)
		expect(drawn(renderer)).toEqual([{ share: 1, flags: '', over: 0 }])
	})

	it('fades an enemy’s to nothing though the screen’s game has it no more, and in again as it comes back', async () => {
		const { world, state, renderer, units, soldier, frames, played } = await stage(ENEMY)
		applyBuff(world, soldier, 'veil')
		frames(0.3)
		expect(state.get(soldier.id)).toBeUndefined()
		expect(units.fadingAway().map((each) => each.id)).toEqual([soldier.id])
		const [half] = drawn(renderer)
		expect(half.share).toBeGreaterThan(0.2)
		expect(half.share).toBeLessThan(0.95)
		expect(units.barShareOf(soldier.id)).toBeCloseTo(half.share, 5)
		frames(0.6)
		expect(drawn(renderer)).toEqual([])
		expect(units.fadingAway()).toEqual([])
		frames(4.15)
		const [coming] = drawn(renderer)
		expect(coming.share).toBeGreaterThan(0)
		expect(coming.share).toBeLessThan(1)
		frames(0.5)
		expect(drawn(renderer)).toEqual([{ share: 1, flags: '', over: 0 }])
		expect(played.map((each) => each.on)).toEqual([undefined, soldier.id])
	})

	it('takes an enemy that comes back while it still goes on from as far as it had gone, one of it alone', async () => {
		const { world, renderer, units, soldier, frames } = await stage(ENEMY)
		applyBuff(world, soldier, 'veil')
		frames(0.35)
		const [{ share }] = drawn(renderer)
		soldier.buffs.find((buff) => buff.id === 'veil')!.remaining = 0
		frames(0.05)
		const now = drawn(renderer)
		expect(now).toHaveLength(1)
		expect(Math.abs(now[0].share - share)).toBeLessThan(0.3)
		expect(now[0].share).toBeGreaterThan(0.05)
		expect(units.fadingAway()).toEqual([])
	})

	it('lets an enemy that leaves the sight for another reason go at once', async () => {
		const { world, renderer, units, soldier, frames } = await stage(ENEMY)
		world.fog.setRevealed(PLAYER, false)
		frames(1.2)
		expect(!!units.drawn(soldier.id)).toBe(false)
		expect(units.fadingAway()).toEqual([])
		expect(drawn(renderer)).toEqual([])
	})
})
