/**
 * The lite twin of `unitModels.dom.test.ts` and `rendererFrame.dom.test.ts`: the units' view on the renderer of our own (`lite/units/UnitsView`), fed
 * by a session as the client's `UnitModels` is, drawn by the test renderer (`@v12-engine/render/testing`). What it
 * answers of a unit it draws, and what each of its calls does to that unit's copies: hidden and shown, quiet about
 * what it does not draw, and let go of once the unit has died and its body is gone; and what it holds with the
 * renderer as snapshots come and frames go: a fight does not grow it, what dies is let go of, and a thousand more
 * soldiers cost copies and not batches.
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { fixtureView } from '#client/api/testing'
import { GameState } from '#client/client/GameState'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import type { World } from '@v12-engine/engine'
import { ENEMY, PLAYER, run, testWorld } from './helpers'

const STEP = 1 / 20

async function stage() {
	const world = await testWorld(undefined, undefined)
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [20, 30, 4], target: [20, 0, 20] })
	const looks = fixtureView().units.looks as Record<string, UnitVisual>
	const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: (entity) => looks[entity.def.id], assets: { modelUrl: (src) => src }, aspect: () => renderer.aspect })
	/** Plays `seconds`, a sync for each snapshot and `frames` frames between */
	const play = (seconds: number, frames = 1) => {
		for (let i = 0; i < seconds / STEP; i++) {
			for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
			for (let frame = 0; frame < frames; frame++) {
				units.frame((frame + 1) / frames, STEP / frames)
				renderer.frame((STEP / frames) * 1000)
			}
		}
	}
	/** The copies of the units' parts the renderer is told of, and those its view keeps */
	const copies = (seen = false) => renderer.copies((batch) => batch.material.kind.name.startsWith('unit'), seen)
	/** What the renderer holds: its batches not let go of, the materials, geometries and textures made, the units */
	const counters = () => ({
		batches: renderer.live().length,
		materials: renderer.recorded.materials.length,
		geometries: renderer.recorded.geometries.filter((each) => !each.disposed).length,
		textures: renderer.recorded.textures.filter((each) => !each.disposed).length,
		copies: copies(),
		entities: state.entities.size
	})
	return { world, state, play, units, renderer, copies, counters }
}

function fight(world: World, each = 6) {
	for (let i = 0; i < each; i++) {
		world.spawn('soldier', PLAYER, { x: 20 + i, z: 20 })
		world.spawn('soldier', ENEMY, { x: 20 + i, z: 23 })
	}
}

describe('the units’ view (unitModels.dom.test.ts: the units’ renderer)', () => {
	it('says where it draws a unit, and nothing of what it does not draw', async () => {
		const { world, play, units, copies } = await stage()
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		play(0.2)
		const drawn = units.drawn(soldier.id)
		expect(drawn).toBeDefined()
		expect(drawn!.x).toBeCloseTo(20, 1)
		expect(drawn!.z).toBeCloseTo(20, 1)
		expect(drawn!.visible).toBe(true)
		// drawn: its parts' copies with the renderer, and in its view
		expect(copies()).toBeGreaterThan(0)
		expect(copies(true)).toBe(copies())
		expect(units.liftOf(soldier.id)).toBe(0)
		// no model with points nor clips: nothing to say of them
		expect(units.point(soldier.id, 'head')).toBeUndefined()
		expect(units.clipsOf(soldier.id)).toEqual([])
		expect(units.playClip(soldier.id, 'attack')).toBe(false)
		expect(units.drawn(9999)).toBeUndefined()
		expect(units.boxOf(9999)).toBeUndefined()
	})

	it('hides, shows and lets go of a unit’s copies, and takes calls of what it does not draw quietly', async () => {
		const { world, play, units, copies } = await stage()
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		play(0.2)
		const shown = copies()
		expect(shown).toBeGreaterThan(0)
		units.hide(soldier.id, true)
		play(0.1)
		expect(units.drawn(soldier.id)!.visible).toBe(false)
		expect(copies()).toBe(0)
		units.hide(soldier.id, false)
		play(0.1)
		expect(units.drawn(soldier.id)!.visible).toBe(true)
		expect(copies()).toBe(shown)
		for (const call of [
			() => units.tint(9999, [1, 0, 0]),
			() => units.setAlpha(9999, 0.5),
			() => units.hide(9999, true),
			() => units.letGo(9999),
			() => units.releaseClip(9999),
			() => units.stopClip(9999),
			() => units.seeThrough(9999, 0.5),
			() => units.outline(9999, undefined)
		])
			expect(call).not.toThrow()
	})

	it('lets go of a unit’s copies once it has died and its body is gone', async () => {
		const { world, play, units, copies } = await stage()
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		play(0.2)
		expect(units.drawn(soldier.id)).toBeDefined()
		world.kill(soldier)
		play(30)
		expect(units.drawn(soldier.id)).toBeUndefined()
		expect(copies()).toBe(0)
	})
})

describe('what the units’ view holds with the renderer (rendererFrame.dom.test.ts: the unit renderer’s counters)', () => {
	it('draws what the snapshot has: copies for each unit, nothing for none', async () => {
		const { world, play, counters } = await stage()
		play(0.2)
		const empty = counters()
		fight(world)
		play(0.2)
		const full = counters()
		expect(full.entities).toBeGreaterThanOrEqual(empty.entities + 12)
		expect(full.copies).toBeGreaterThanOrEqual(empty.copies + 12)
	})

	it('does not grow with the frames: a fight going on holds the batches, materials, geometries and textures it had', async () => {
		const { world, play, counters } = await stage()
		fight(world)
		play(1)
		const before = counters()
		play(4, 4)
		const after = counters()
		// (units die and are let go of, so never more than there were)
		expect(after.materials).toBeLessThanOrEqual(before.materials)
		expect(after.textures).toBeLessThanOrEqual(before.textures)
		expect(after.geometries).toBeLessThanOrEqual(before.geometries)
		expect(after.batches).toBeLessThanOrEqual(before.batches + 2)
		expect(after.copies).toBeLessThanOrEqual(before.copies)
	})

	it('lets go of what dies: with the world emptied, no copy of a unit is left', async () => {
		const { world, play, counters, state } = await stage()
		play(0.2)
		const empty = counters()
		fight(world)
		play(0.5)
		for (const entity of [...world.entities.values()]) if (entity.owner === PLAYER || entity.owner === ENEMY) world.kill(entity)
		run(world, 0.1)
		// the dead lie a while before they go
		play(30)
		expect(state.entities.size).toBeLessThanOrEqual(empty.entities)
		expect(counters().copies).toBeLessThanOrEqual(empty.copies)
	})

	it('costs copies for soldiers of plain boxes: a thousand more soldiers no more batches, materials or geometries', async () => {
		const small = await stage()
		fight(small.world, 5)
		small.play(0.3)
		const few = small.counters()
		const big = await stage()
		for (let i = 0; i < 1000; i++) big.world.spawn('soldier', PLAYER, { x: 12 + (i % 32) * 1.5, z: 12 + Math.floor(i / 32) * 1.5 })
		big.play(0.3)
		const many = big.counters()
		expect(many.entities).toBeGreaterThanOrEqual(1000)
		expect(many.copies).toBeGreaterThanOrEqual(1000)
		// (the boxes are copies of one batch: a thousand more of one type add none, and the old renderer's mesh a unit is none here)
		expect(many.batches).toBeLessThanOrEqual(few.batches + 2)
		expect(many.materials).toBeLessThanOrEqual(few.materials + 2)
		expect(many.geometries).toBeLessThanOrEqual(few.geometries + 2)
	})
})
