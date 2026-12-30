/**
 * On a map explored from the start, what stands on it and is no player's (a tree, a mine) is known to every side from the
 * first snapshot, out of sight (`TeamMemory.startKnown`), so an order on it stands, as a click on it on the screen does
 * (bug 20: a harvest of a tree never in sight was dropped without a word, and the computer sent it again every think).
 * A unit, or another player's building, out of sight is still nobody's to point at
 */
import { describe, expect, it } from 'vitest'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

describe('an order on what an explored map shows', () => {
	it('stands for a tree out of sight, and not for an enemy unit or building out of sight', async () => {
		const world = await testWorld(fixtureGame(), { size: 96 })
		world.fog.exploreFromStart(true)
		const worker = world.spawn('worker', PLAYER, { x: 10, z: 10 })
		const tree = world.spawn('tree', 0, { x: 80, z: 80 })
		const enemy = world.spawn('soldier', ENEMY, { x: 82, z: 70 })
		world.step()
		expect(world.isVisibleTo(tree, world.player(PLAYER).team)).toBe(false)
		world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'harvest', target: tree.id } })
		world.step()
		expect(worker.currentOrder?.type).toBe('harvest')
		const soldier = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		world.issue({ type: 'order', player: PLAYER, entities: [soldier.id], order: { type: 'attack', target: enemy.id } })
		world.step()
		expect(soldier.currentOrder?.type).not.toBe('attack')
		world.dispose()
	})

	it('stands where the rules have it known from the start (`startKnown`) once its ground was seen, not before', async () => {
		const world = await testWorld({ ...fixtureGame(), settings: { fog: { startKnown: true } } }, { size: 96 })
		world.fog.exploreFromStart(false)
		const worker = world.spawn('worker', PLAYER, { x: 10, z: 10 })
		const tree = world.spawn('tree', 0, { x: 80, z: 80 })
		const harvest = () => {
			world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'harvest', target: tree.id } })
			world.step()
			return worker.currentOrder?.type
		}
		world.step()
		expect(harvest()).not.toBe('harvest')
		// (a computer's side told the land, as a mission does: it never looked at the tree)
		world.fog.exploreAll(world.player(PLAYER).team)
		expect(harvest()).toBe('harvest')
		world.dispose()
	})

	it('drops it for a tree out of sight on a map not explored', async () => {
		const world = await testWorld(fixtureGame(), { size: 96 })
		world.fog.exploreFromStart(false)
		const worker = world.spawn('worker', PLAYER, { x: 10, z: 10 })
		const tree = world.spawn('tree', 0, { x: 80, z: 80 })
		world.step()
		world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'harvest', target: tree.id } })
		world.step()
		expect(worker.currentOrder?.type).not.toBe('harvest')
		world.dispose()
	})
})
