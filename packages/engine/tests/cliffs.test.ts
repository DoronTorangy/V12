import { damaged, missed } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { dist, EXPOSED_FOR, generateTerrain, LocalSession, shootsUphill, type Rules, type UnitTypeDef, type World } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const PLAYER = 1
const ENEMY = 2

/** A flyer, to see from the air and shoot from it */
const FLYER: UnitTypeDef = {
	id: 'flyer',
	name: 'Flyer',
	kind: 'unit',
	radius: 0.6,
	flying: true,
	stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 4, moveSpeed: 5 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 20, targets: ['ground', 'air'] }]
}
const game: Rules = { ...fixtureGame(), units: [...fixtureGame().units, FLYER] }

/** Flat ground with one plateau in the middle. The only ramp comes down on the north side, towards +z */
const highGround = () =>
	generateTerrain({ width: 48, depth: 48, seed: 3, hillHeight: 0, plateaus: [{ x: 24, z: 24, radius: 8, ramps: [{ towards: { x: 24, z: 48 } }] }] })

/** Something to shoot at for as long as it takes */
const dummy = (world: World) =>
	world.registry.units.define({ id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, sight: 1, stats: { health: 1e6 } })

describe('cliffs', () => {
	it('lift the ground by a level, with a ramp that belongs below until halfway up', () => {
		const terrain = highGround()
		expect(terrain.levelAt(24, 24)).toBe(1)
		expect(terrain.levelAt(24, 10)).toBe(0)
		expect(terrain.heightAt(24, 24) - terrain.heightAt(24, 10)).toBeCloseTo(3)
		// the ramp straddles the edge: its top half counts as high ground, its bottom half does not
		expect(terrain.levelAt(24, 29.5)).toBe(1)
		expect(terrain.levelAt(24, 34.5)).toBe(0)
		const onRamp = terrain.heightAt(24, 32)
		expect(onRamp).toBeGreaterThan(0.5)
		expect(onRamp).toBeLessThan(2.5)
		// beside the ramp it is a cliff
		expect(terrain.levelAt(18, 29.5)).toBe(0)
		expect(terrain.heightAt(18, 29.5)).toBeLessThan(0.1)
	})

	it('cannot be built on', async () => {
		const world = await testWorld(game, { terrain: highGround() })
		expect(world.grid.isBuildable(24, 24)).toBe(true)
		expect(world.grid.isBuildable(24, 8)).toBe(true)
		expect([15, 16, 17].some((z) => !world.grid.isBuildable(24, z))).toBe(true)
		expect(world.grid.isBuildable(24, 32)).toBe(false)
	})

	it('are climbed by the ramp', async () => {
		const world = await testWorld(game, { terrain: highGround() })
		const soldier = world.spawn('soldier', PLAYER, { x: 24, z: 8 })
		world.step()
		order(world, [soldier], { type: 'move', point: { x: 24, z: 24 } })
		let furthest = 0
		run(world, 40, () => {
			furthest = Math.max(furthest, soldier.pos.z)
			return world.tick > 2 && soldier.orders.length === 0
		})
		expect(dist(soldier.pos, { x: 24, z: 24 })).toBeLessThan(0.5)
		// the way up is on the far side
		expect(furthest).toBeGreaterThan(30)
	})

	it('hide the high ground from those below, not from those above or in the air', async () => {
		const world = await testWorld(game, { terrain: highGround() })
		const below = world.spawn('soldier', PLAYER, { x: 24, z: 12 })
		const above = world.spawn('soldier', ENEMY, { x: 24, z: 19 })
		run(world, 0.2)
		expect(world.fog.isVisible(1, 24, 14)).toBe(true)
		expect(world.fog.isVisible(1, 24, 18)).toBe(false)
		expect(world.isVisibleTo(above, 1)).toBe(false)
		expect(world.isVisibleTo(below, 2)).toBe(true)

		const flyer = world.spawn('flyer', PLAYER, { x: 20, z: 12 })
		run(world, 0.2)
		expect(world.isVisibleTo(above, 1)).toBe(true)
		world.kill(flyer)
		run(world, 0.2)
		expect(world.isVisibleTo(above, 1)).toBe(false)

		world.spawn('soldier', PLAYER, { x: 24, z: 22 })
		run(world, 0.2)
		expect(world.isVisibleTo(above, 1)).toBe(true)
	})

	it('make attacks that go up miss a quarter of the time, and none that go down or come from the air', async () => {
		const world = await testWorld(game, { terrain: highGround() })
		dummy(world)
		world.fog.setRevealed(1, true)
		const archer = world.spawn('archer', PLAYER, { x: 24, z: 13 })
		const target = world.spawn('dummy', ENEMY, { x: 24, z: 18 })
		expect(shootsUphill(world, archer, target)).toBe(true)
		expect(shootsUphill(world, target, archer)).toBe(false)
		const session = new LocalSession(world, PLAYER)
		let hits = 0
		let misses = 0
		let shown = 0
		world.events.on(damaged, () => hits++)
		world.events.on(missed, () => misses++)
		order(world, [archer], { type: 'attack', target: target.id })
		for (let i = 0; i < 30 * 120; i++) {
			world.step()
			shown += session.snapshot().events.filter((event) => event.type === 'miss').length
		}
		expect(hits + misses).toBeGreaterThan(60)
		expect(misses / (hits + misses)).toBeGreaterThan(0.12)
		expect(misses / (hits + misses)).toBeLessThan(0.4)
		expect(shown).toBe(misses)

		// from above and from the air every shot lands
		world.kill(archer)
		// what it shot last is still in the air, and may yet miss
		run(world, 1)
		const downhill = world.spawn('archer', PLAYER, { x: 24, z: 22 })
		const flyer = world.spawn('flyer', PLAYER, { x: 20, z: 12 })
		expect(shootsUphill(world, downhill, target)).toBe(false)
		expect(shootsUphill(world, flyer, target)).toBe(false)
		misses = 0
		order(world, [downhill, flyer], { type: 'attack', target: target.id })
		run(world, 60)
		expect(misses).toBe(0)
	})

	it('do not hide whoever attacks from them, for a moment', async () => {
		const world = await testWorld(game, { terrain: highGround() })
		const below = world.spawn('soldier', PLAYER, { x: 24, z: 12 })
		const above = world.spawn('archer', ENEMY, { x: 24, z: 18.5 })
		standDown(world, [above])
		run(world, 0.2)
		expect(world.isVisibleTo(above, 1)).toBe(false)
		world.damage(below, 10, above, { attack: true })
		run(world, 0.2)
		expect(world.isVisibleTo(above, 1)).toBe(true)
		run(world, EXPOSED_FOR)
		expect(world.isVisibleTo(above, 1)).toBe(false)
	})
})
