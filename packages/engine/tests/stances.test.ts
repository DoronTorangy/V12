/**
 * Stances (master plan FI1): hold fire acquires nothing and fires back only if said, defensive fires at what its
 * attack reaches and lets go of what steps out of it, no attack ignores everyone, an attack order goes through whatever
 * the stance, the stance is saved and loaded, and the command is refused for another's unit
 */
import { describe, expect, it } from 'vitest'
import { type Rules, loadWorld, saveWorld, stance, stanceCommand, stanceOf, type UnitTypeDef, stancesPack, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 480, attackDamage: 12, attackSpeed: 1.25, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
}
const archer: UnitTypeDef = {
	id: 'archer',
	name: 'Archer',
	kind: 'unit',
	radius: 0.42,
	stats: { health: 260, attackDamage: 18, attackSpeed: 1, attackRange: 6, moveSpeed: 4.2 },
	sight: 11,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 9, projectileSpeed: 40 }]
}
const post: UnitTypeDef = { id: 'post', name: 'Post', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 5000 }, sight: 4 }

const game: Rules = { id: 'stances', name: 'Stances', units: [footman, archer, post], packs: [stancesPack()] }

/** The stance command as a player sends it */
const setStance = (world: World, player: number, ids: number[], id: string) =>
	world.issue({ ...stanceCommand.make({ entities: ids, stance: id }), player })
const stanceOf1 = (world: World, ids: number[], id: string) => setStance(world, 1, ids, id)

describe('stances', () => {
	it('hold fire acquires nothing; aggressive, the engine’s own way, does', async () => {
		const world = await testWorld(game)
		const bowman = world.spawn('archer', 1, { x: 20, z: 20 })
		const target = world.spawn('post', 2, { x: 24, z: 20 })
		stanceOf1(world, [bowman.id], 'holdFire')
		run(world, 3)
		expect(target.health).toBe(target.maxHealth)
		expect(stanceOf(bowman).id).toBe('holdFire')
		stanceOf1(world, [bowman.id], 'aggressive')
		run(world, 3)
		expect(target.health).toBeLessThan(target.maxHealth)
		// the default stance is no component at all
		expect(bowman.get(stance)).toBeUndefined()
		world.dispose()
	})

	it('fires back at whoever hits it on hold fire, and not at all on no attack', async () => {
		const world = await testWorld(game)
		const held = world.spawn('archer', 1, { x: 10, z: 10 })
		const quiet = world.spawn('archer', 1, { x: 10, z: 30 })
		stanceOf1(world, [held.id], 'holdFire')
		stanceOf1(world, [quiet.id], 'noAttack')
		const one = world.spawn('footman', 2, { x: 12, z: 10 })
		const two = world.spawn('footman', 2, { x: 12, z: 30 })
		run(world, 4)
		// hit, the held one answered; the quiet one never did
		expect(held.health).toBeLessThan(held.maxHealth)
		expect(one.health).toBeLessThan(one.maxHealth)
		expect(quiet.health).toBeLessThan(quiet.maxHealth)
		expect(two.health).toBe(two.maxHealth)
		world.dispose()
	})

	it('defensive fires at what its attack reaches, and lets go of what walks out of it; aggressive chases', async () => {
		const world = await testWorld(game)
		const guard = world.spawn('archer', 1, { x: 8, z: 8 })
		const chaser = world.spawn('archer', 1, { x: 8, z: 28 })
		stanceOf1(world, [guard.id], 'defensive')
		// enemies that do not fight back, within reach of the bow, then walking away
		const near = world.spawn('footman', 2, { x: 12, z: 8 })
		const far = world.spawn('footman', 2, { x: 12, z: 28 })
		setStance(world, 2, [near.id, far.id], 'noAttack')
		run(world, 1.5)
		expect(near.health).toBeLessThan(near.maxHealth)
		order(world, [near], { type: 'move', point: { x: 36, z: 8 } })
		order(world, [far], { type: 'move', point: { x: 36, z: 28 } })
		// the guard stays the whole while; the chaser goes after its target (and comes back once it is too far from its post)
		let farthest = 0
		for (let i = 0; i < 12; i++) {
			run(world, 0.5)
			expect(Math.hypot(guard.pos.x - 8, guard.pos.z - 8)).toBeLessThan(2)
			farthest = Math.max(farthest, chaser.pos.x)
		}
		expect(farthest).toBeGreaterThan(14)
		world.dispose()
	})

	it('an attack order goes through whatever the stance', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('footman', 1, { x: 20, z: 20 })
		const target = world.spawn('post', 2, { x: 24, z: 20 })
		stanceOf1(world, [soldier.id], 'noAttack')
		run(world, 2)
		expect(target.health).toBe(target.maxHealth)
		order(world, [soldier], { type: 'attack', target: target.id })
		run(world, 4)
		expect(target.health).toBeLessThan(target.maxHealth)
		world.dispose()
	})

	it('is kept in a save, and refused for another’s unit', async () => {
		const world = await testWorld(game)
		const mine = world.spawn('footman', 1, { x: 10, z: 10 })
		const theirs = world.spawn('footman', 2, { x: 30, z: 30 })
		stanceOf1(world, [mine.id, theirs.id], 'defensive')
		run(world, 0.2)
		expect(stanceOf(mine).id).toBe('defensive')
		expect(stanceOf(theirs).id).toBe('aggressive')
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(stanceOf(loaded.get(mine.id)!).id).toBe('defensive')
		loaded.dispose()
		world.dispose()
	})
})
