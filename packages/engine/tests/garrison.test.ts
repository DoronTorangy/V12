/**
 * Garrisoning and burrowing (rts-features F7): units go into a building with room, and an armed one shoots only with
 * them inside, harder for each; a building that falls lets them out. A burrowed unit is unseen, cannot move or attack,
 * and heals, until it comes out
 */
import { describe, expect, it } from 'vitest'
import { canAttack, cargo, type Rules, hasBuff, statsOf, type World } from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const fixture = fixtureGame()
const game: Rules = {
	...fixture,
	units: fixture.units.map((def) =>
		def.id === 'supply'
			? // workers go in, up to four, and it shoots for 10 for each of them
				{
					...def,
					stats: { ...def.stats, attackSpeed: 1, attackRange: 7 },
					transport: { capacity: 4, takes: (unit) => unit.id === 'worker', armed: 10 },
					attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 20, targets: ['ground', 'air'] }]
				}
			: def.id === 'soldier'
				? { ...def, abilities: ['burrow'] }
				: def
	),
	abilities: [
		...fixture.abilities!,
		{ id: 'burrow', name: 'Burrow', target: 'none', cooldown: 1, castTime: 0.5, effects: [{ type: 'toggle', buff: 'burrowed' }] }
	],
	buffs: [
		...fixture.buffs!,
		{ id: 'burrowed', name: 'Burrowed', invisible: true, root: true, disarm: true, stats: { healthRegen: 10 }, dispellable: false }
	]
}

const order = (world: World, unit: { id: number; owner: number }, init: Record<string, unknown>) =>
	world.issue({ type: 'order', player: unit.owner, entities: [unit.id], order: init as never })

describe('a garrison', () => {
	it('takes who may go in, shoots only with them inside, harder for each, and lets them out when it falls', async () => {
		const world = await testWorld(game)
		const supply = world.spawn('supply', PLAYER, { x: 20, z: 20 })
		const workers = [0, 1].map((i) => world.spawn('worker', PLAYER, { x: 24 + i, z: 20 }))
		const soldier = world.spawn('soldier', PLAYER, { x: 24, z: 23 })
		const foe = world.spawn('soldier', ENEMY, { x: 24, z: 16 })
		world.issue({ type: 'stop', player: ENEMY, entities: [foe.id] })
		expect(canAttack(world, supply, foe)).toBe(false)

		order(world, soldier, { type: 'board', target: supply.id })
		for (const worker of workers) order(world, worker, { type: 'board', target: supply.id })
		run(world, 4)
		expect(supply.get(cargo)?.passengers).toEqual(workers.map((worker) => worker.id))
		expect(soldier.hidden).toBe(false)
		expect(canAttack(world, supply, foe)).toBe(true)
		expect(statsOf(world, supply).attackDamage).toBe(20)

		world.kill(supply)
		run(world, 0.5)
		expect(workers.every((worker) => worker.alive && !worker.hidden)).toBe(true)
	})
})

describe('burrowing', () => {
	it('hides a unit in the ground, where it cannot move or attack and heals, until it comes out', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const foe = world.spawn('soldier', ENEMY, { x: 22, z: 20 })
		world.issue({ type: 'stop', player: ENEMY, entities: [foe.id] })
		soldier.health = 50
		order(world, soldier, { type: 'cast', ability: 'burrow' })
		run(world, 1)
		expect(hasBuff(soldier, 'burrowed')).toBe(true)
		expect(world.isVisibleTo(soldier, world.player(ENEMY).team)).toBe(false)
		expect(canAttack(world, soldier, foe)).toBe(false)
		order(world, soldier, { type: 'move', point: { x: 30, z: 20 } })
		const hp = soldier.health
		run(world, 2)
		expect(soldier.pos.x).toBeCloseTo(20, 0)
		// 10 a second
		expect(soldier.health).toBeGreaterThan(hp + 15)

		order(world, soldier, { type: 'cast', ability: 'burrow' })
		run(world, 2)
		expect(hasBuff(soldier, 'burrowed')).toBe(false)
		expect(canAttack(world, soldier, foe)).toBe(true)
	})
})
