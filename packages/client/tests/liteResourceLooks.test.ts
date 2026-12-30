/**
 * The lite twin of `resourceLooks.dom.test.ts`: resources move and die as their look says, on the units' view of the
 * renderer of our own (`lite/units/UnitsView` with `resources: true`, as the lite client draws the trees and the mines),
 * fed by a session, drawn by the test renderer. A tree sways when struck and tips over when felled, as the client's
 * statics did; a mine is gone at once when it runs out; a look of the game's sways, or does its own.
 */
import { LocalSession, type World } from '@v12-engine/engine'
import { fixtureGame, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import { FELL_TIME } from '#client/lite/units/deaths'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { flatTerrain, NEUTRAL, PLAYER, run } from './helpers'

const STEP = 1 / 30

const box = (height: number): UnitVisual => ({
	height,
	shapes: [{ shape: 'box', size: [1, height, 1], offset: [0, height / 2, 0], color: [0.5, 0.5, 0.5] }]
})

async function stage(looks: Record<string, UnitVisual>, unknown?: (entity: { id: number }) => boolean) {
	const world: World = await engineWorld(fixtureGame(), { terrain: flatTerrain(32) })
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [16, 30, -4], target: [16, 0, 16] })
	const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: (entity) => looks[entity.def.id], resources: true, unknown })
	/** The world a tick on, the view told of it and a frame drawn */
	const step = () => {
		run(world, STEP)
		for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
		units.frame(1, STEP)
		renderer.frame(STEP * 1000)
	}
	return { world, renderer, units, step }
}

/**
 * The copy of a resource's box (3 tall: the worker's and the hall's are shorter) near `x, z` (it moves off its foot as
 * it tips), how far its up leans off upright and how high its middle is
 */
function copyAt(renderer: TestRenderer, x: number, z: number) {
	for (const batch of renderer.live((each) => each.material.kind.name === 'unit parts'))
		for (let i = 0; i < batch.count; i++) {
			const m = batch.matrices.subarray(i * 16, i * 16 + 16)
			const up = Math.hypot(m[4], m[5], m[6])
			if (Math.hypot(m[12] - x, m[14] - z) > 3 || Math.abs(up - 3) > 0.01) continue
			return { lean: Math.acos(Math.min(m[5] / up, 1)), y: m[13], height: up }
		}
	return undefined
}

describe('resources on the screen (resourceLooks.dom.test.ts)', () => {
	it('fall when felled as a tree does, and are gone when they run out as a mine does', async () => {
		const { world, renderer, step } = await stage({ tree: box(3), mine: box(3) })
		const tree = world.spawn('tree', NEUTRAL, { x: 10, z: 10 })
		const mine = world.spawn('mine', NEUTRAL, { x: 20, z: 20 })
		step()
		expect(copyAt(renderer, 10, 10)!.lean).toBeCloseTo(0, 2)
		world.kill(tree)
		world.kill(mine)
		step()
		// the mine gone at once, the tree on its way over
		expect(copyAt(renderer, 20, 20)).toBeUndefined()
		for (let t = 0; t < FELL_TIME * 0.8; t += STEP) step()
		const falling = copyAt(renderer, 10, 10)!
		// over and a little down, at its full size (not shrunk away as what has no model)
		expect(falling.lean).toBeGreaterThan(0.6)
		expect(falling.height).toBeCloseTo(3, 5)
		for (let t = 0; t < FELL_TIME; t += STEP) step()
		expect(copyAt(renderer, 10, 10)).toBeUndefined()
	})

	it('are not drawn while the player knows nothing of them, and are there once their ground is found', async () => {
		let found = false
		const { world, renderer, step } = await stage({ tree: box(3) }, () => !found)
		world.spawn('tree', NEUTRAL, { x: 10, z: 10 })
		for (let i = 0; i < 10; i++) step()
		expect(copyAt(renderer, 10, 10)).toBeUndefined()
		found = true
		for (let i = 0; i < 10; i++) step()
		expect(copyAt(renderer, 10, 10)).toBeDefined()
	})

	it('sway when worked, or do as the game’s code says; die as their look says, the game’s own in code', async () => {
		const worked: number[] = []
		const swayed = await stage({ tree: box(3), worker: box(1), hall: box(2) })
		const own = await stage({
			tree: { ...box(3), worked: (entity) => void worked.push(entity.id) },
			worker: box(1),
			hall: box(2),
			// a mine that topples as a tree
			mine: { ...box(3), onDeath: () => 'fall' }
		})
		const leans: Record<string, number> = {}
		for (const [name, { world, renderer, step }] of Object.entries({ swayed, own })) {
			const tree = world.spawn('tree', NEUTRAL, { x: 10, z: 10 })
			const worker = world.spawn('worker', PLAYER, { x: 12, z: 12 })
			world.spawn('hall', PLAYER, { x: 4, z: 26 })
			step()
			world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'harvest', target: tree.id } })
			let most = 0
			for (let i = 0; i < 300; i++) {
				step()
				most = Math.max(most, copyAt(renderer, 10, 10)!.lean)
				if (name === 'own' && worked.length) break
			}
			leans[name] = most
		}
		// a blow sways a tree that says nothing; one whose game says what it does is not swayed, its code called
		expect(leans.swayed).toBeGreaterThan(0.02)
		expect(worked.length).toBeGreaterThan(0)
		expect(leans.own).toBeCloseTo(0, 3)

		// (one that cannot be felled and says it falls goes down where it stands, as the client's statics had it: not gone)
		const mine = own.world.spawn('mine', NEUTRAL, { x: 22, z: 20 })
		own.step()
		const stood = copyAt(own.renderer, 22, 20)!.y
		own.world.kill(mine)
		for (let t = 0; t < 0.8; t += STEP) own.step()
		const sinking = copyAt(own.renderer, 22, 20)!
		expect(sinking.lean).toBeCloseTo(0, 2)
		expect(sinking.y).toBeLessThan(stood - 1)
	})

	it('sink where they burn away with nothing said, and topple where their collapse says so', async () => {
		const { world, renderer, step } = await stage({ tree: box(3), mine: { ...box(3), death: { collapse: 'topple' } } })
		const tree = world.spawn('tree', NEUTRAL, { x: 10, z: 10 })
		const mine = world.spawn('mine', NEUTRAL, { x: 20, z: 20 })
		step()
		const stood = copyAt(renderer, 10, 10)!.y
		world.kill(tree, undefined, false, 'burnt')
		world.kill(mine)
		for (let t = 0; t < FELL_TIME * 0.8; t += STEP) step()
		const sinking = copyAt(renderer, 10, 10)!
		expect(sinking.lean).toBeCloseTo(0, 2)
		expect(sinking.y).toBeLessThan(stood - 1)
		// a mine that cannot be felled, its collapse a topple: over as a tree
		expect(copyAt(renderer, 20, 20)!.lean).toBeGreaterThan(0.6)
	})
})
