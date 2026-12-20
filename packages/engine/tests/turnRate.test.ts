/**
 * How fast a unit turns: its type's `turnRate`, else the game's (`RuleSettings.movement.turnRate`, 12 radians a
 * second when left out): on its way, and told to face something (`faceTowards`)
 */
import { describe, expect, it } from 'vitest'
import { angleDiff, defaultSettings, faceTowards, type Rules, type UnitTypeDef, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const walker: UnitTypeDef = { id: 'walker', name: 'Walker', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }
/** The same, slow to come round, as a ship is */
const ship: UnitTypeDef = { ...walker, id: 'ship', name: 'Ship', turnRate: 0.5 }

const game = (turnRate?: number): Rules => ({ id: 'turning', name: 'Turning', units: [walker, ship], ...(turnRate !== undefined && { settings: { movement: { turnRate } } }) })

/** A unit facing north sent east: how far it turned each tick, and where it faces at the end */
async function sentEast(world: World, type: string, seconds: number): Promise<{ mostATick: number; facing: number }> {
	const unit = world.spawn(type, PLAYER, { x: 10, z: 20 })
	unit.facing = 0
	order(world, [unit], { type: 'move', point: { x: 40, z: 20 } })
	let before = unit.facing
	let mostATick = 0
	run(world, seconds, () => {
		mostATick = Math.max(mostATick, Math.abs(angleDiff(before, unit.facing)))
		before = unit.facing
		return false
	})
	return { mostATick, facing: unit.facing }
}

describe('turn rate', () => {
	it('is 12 radians a second unless the game says otherwise: all but at once', async () => {
		expect(defaultSettings.movement.turnRate).toBe(12)
		const world = await testWorld(game())
		const { mostATick, facing } = await sentEast(world, 'walker', 1)
		expect(mostATick).toBeLessThanOrEqual(12 / world.tickRate + 1e-6)
		expect(mostATick).toBeGreaterThan(0.3)
		expect(Math.abs(angleDiff(facing, Math.PI / 2))).toBeLessThan(0.05)
	})

	it("is the game's for every unit whose type says nothing, and the type's own over that", async () => {
		const world = await testWorld(game(2))
		const walking = await sentEast(world, 'walker', 1.5)
		// 2 radians a second: no more than that a tick, and a quarter turn takes most of a second
		expect(walking.mostATick).toBeLessThanOrEqual(2 / world.tickRate + 1e-6)
		expect(walking.mostATick).toBeGreaterThan(2 / world.tickRate - 1e-3)
		expect(Math.abs(angleDiff(walking.facing, Math.PI / 2))).toBeLessThan(0.05)
		const sailing = await sentEast(world, 'ship', 1)
		expect(sailing.mostATick).toBeLessThanOrEqual(0.5 / world.tickRate + 1e-6)
		// a quarter turn at half a radian a second is three seconds: still coming round
		expect(Math.abs(angleDiff(sailing.facing, Math.PI / 2))).toBeGreaterThan(0.5)
	})

	it('faces what it is told to as fast as it turns', async () => {
		const world = await testWorld(game(2))
		const unit = world.spawn('walker', PLAYER, { x: 10, z: 20 })
		unit.facing = 0
		faceTowards(world, unit, { x: 20, z: 20 }, 0.25)
		expect(unit.facing).toBeCloseTo(0.5)
		faceTowards(world, unit, { x: 20, z: 20 }, 10)
		expect(unit.facing).toBeCloseTo(Math.PI / 2)
		const boat = world.spawn('ship', PLAYER, { x: 10, z: 30 })
		boat.facing = 0
		faceTowards(world, boat, { x: 20, z: 30 }, 1)
		expect(boat.facing).toBeCloseTo(0.5)
	})
})
