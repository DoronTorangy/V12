/**
 * Workers waiting for a full mine stand side by side along its edge, not on one spot; and a unit whose state comes in
 * unchanged is drawn where it stands, not sliding again from where it was
 */
import { describe, expect, it } from 'vitest'
import { LocalSession, moving } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { PLAYER, run, testWorld } from './helpers'

describe('workers at a full mine', () => {
	it('wait side by side, each in a place of its own', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.spawn('supply', PLAYER, { x: 14, z: 26 })
		const mine = world.spawn('mine', 0, { x: 32, z: 20 })
		const workers = Array.from({ length: 8 }, (_, i) => world.spawn('worker', PLAYER, { x: 24, z: 14 + i * 1.5 }))
		world.step()
		world.issue({ type: 'order', player: PLAYER, entities: workers.map((worker) => worker.id), order: { type: 'harvest', target: mine.id } })
		run(world, 10)
		const waiting = workers.filter(
			(worker) => !worker.hidden && worker.get(moving)?.status === 'idle' && worker.orders[0]?.state.phase === 'toResource'
		)
		expect(waiting.length).toBeGreaterThanOrEqual(3)
		for (const a of waiting)
			for (const b of waiting) if (a !== b && a.id % 5 !== b.id % 5) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(0.5)
		// they still get their turn: gold comes in
		const gold = world.player(PLAYER).resources.gold
		run(world, 15)
		expect(world.player(PLAYER).resources.gold).toBeGreaterThan(gold)
	})
})

describe('a unit whose state comes in unchanged', () => {
	it('is drawn where it stands', async () => {
		const world = await testWorld()
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, 1)
		const first = session.snapshot()
		state.apply(first)
		world.place(unit, { x: 12, z: 10 })
		const moved = session.snapshot()
		state.apply(moved)
		const view = state.get(unit.id)!
		expect(view.at(0).x).toBe(10)
		// the same objects again: nothing changed, and it is not drawn coming from 10 once more
		state.apply({ ...moved, events: [] })
		expect(view.at(0).x).toBe(12)
	})
})
