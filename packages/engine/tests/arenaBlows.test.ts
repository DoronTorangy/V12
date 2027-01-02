/**
 * How a hero of an arena game strikes and is sent about (`RuleSettings.combat.straightIn`, `swingCommit`, `swingSlack`,
 * `RuleSettings.movement.toNearest`): each off unless a game says so
 */
import { applyBuff, type Entity, fighting, type RuleSettingsInit, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const fighter: UnitTypeDef = {
	id: 'fighter',
	name: 'Fighter',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 6 },
	sight: 20,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
}
const archer: UnitTypeDef = { ...fighter, id: 'archer', name: 'Archer', stats: { ...fighter.stats, attackRange: 6 } }
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 1000, moveSpeed: 3 }, sight: 1 }
const ONE = 1
const TWO = 2
const DT = 1 / 30

const made = (settings?: RuleSettingsInit) =>
	testWorld(
		{
			id: 'blows',
			name: 'Blows',
			units: [fighter, archer, dummy],
			buffs: [{ id: 'ghost', name: 'Ghost', phasing: true }],
			...(settings && { settings })
		} as Rules,
		{ size: 64 }
	)
const commits: RuleSettingsInit = { combat: { swingCommit: () => 0.1 } }
const swingOf = (unit: Entity) => unit.get(fighting)!.swing

/** A fighter beside its target, its swing with no more than so many seconds to go */
async function swinging(left: number, settings?: RuleSettingsInit) {
	const world = await made(settings)
	const unit = world.spawn('fighter', ONE, { x: 20, z: 20 })
	const target = world.spawn('dummy', TWO, { x: 21.4, z: 20 })
	order(world, [target], { type: 'hold' })
	order(world, [unit], { type: 'attack', target: target.id })
	run(world, 3, () => swingOf(unit) > 0 && swingOf(unit) <= left)
	expect(swingOf(unit)).toBeGreaterThan(0)
	return { world, unit, target }
}

describe('a swing past calling off', () => {
	it('is called off by a move before that', async () => {
		const { world, unit, target } = await swinging(0.3, commits)
		order(world, [unit], { type: 'move', point: { x: 12, z: 20 } })
		run(world, 1)
		expect(target.health).toBe(1000)
		expect(unit.pos.x).toBeLessThan(18)
	})

	it('lands all the same after that, and the unit walks in the tick of the blow', async () => {
		const { world, unit, target } = await swinging(0.1, commits)
		order(world, [unit], { type: 'move', point: { x: 12, z: 20 } })
		const from = unit.pos.x
		let landed = 0
		let walked = 0
		run(world, 1, () => {
			if (!landed && target.health < 1000) landed = world.tick
			if (!walked && unit.pos.x < from - 0.05) walked = world.tick
			return false
		})
		expect(target.health).toBe(990)
		expect(walked).toBeGreaterThanOrEqual(landed)
		expect(walked - landed).toBeLessThanOrEqual(1)
		expect(unit.pos.x).toBeLessThan(18)
	})

	it('is called off all the same by stop and hold, and by any move where the game says nothing', async () => {
		for (const type of ['stop', 'hold'] as const) {
			const { world, unit, target } = await swinging(0.1, commits)
			if (type === 'stop') world.issue({ type: 'stop', player: ONE, entities: [unit.id] })
			else order(world, [unit], { type: 'hold' })
			run(world, 4 * DT)
			expect(target.health).toBe(1000)
		}
		const { world, unit, target } = await swinging(0.1)
		order(world, [unit], { type: 'move', point: { x: 12, z: 20 } })
		run(world, 1)
		expect(target.health).toBe(1000)
	})

	it('reaches a target that stepped away, and one that stepped away earlier by the slack', async () => {
		const late = await swinging(0.1, commits)
		late.world.place(late.target, { x: 24, z: 20 })
		run(late.world, 5 * DT)
		expect(late.target.health).toBe(990)
		for (const [slack, health] of [
			[0.75, 1000],
			[3, 990]
		]) {
			const { world, target } = await swinging(0.3, { combat: { swingSlack: () => slack } })
			world.place(target, { x: 23, z: 20 })
			run(world, 0.35)
			expect(target.health).toBe(health)
		}
	})
})

describe('going straight in', () => {
	it.each(['fighter', 'archer'])('strikes from the near side, others round the target or not: a %s', async (type) => {
		const world = await made({ combat: { straightIn: () => true } })
		const target = world.spawn('dummy', TWO, { x: 40, z: 30 })
		order(world, [target], { type: 'hold' })
		// (three rows of its own stand between)
		for (let row = 0; row < 3; row++)
			for (let i = -3; i <= 3; i++) order(world, [world.spawn('fighter', ONE, { x: 36 + row, z: 30 + i * 1.05 })], { type: 'hold' })
		const unit = world.spawn(type, ONE, { x: 28, z: 30 })
		// (it walks through its own, as such a hero does; and the target is seen before it is attacked)
		applyBuff(world, unit, 'ghost', undefined, unit)
		run(world, 0.5)
		order(world, [unit], { type: 'attack', target: target.id })
		let off = 0
		run(world, 8, () => ((off = Math.max(off, Math.abs(unit.pos.z - 30))), swingOf(unit) > 0))
		expect(swingOf(unit)).toBeGreaterThan(0)
		expect(unit.pos.x).toBeLessThan(40)
		expect(off).toBeLessThan(1.5)
	})
})

describe('sent off the map', () => {
	it.each(['move', 'attackMove'])('goes to the nearest place to it, with the %s order, and is done there', async (type) => {
		const world = await made({ movement: { toNearest: () => true } })
		const unit = world.spawn('fighter', ONE, { x: 50, z: 30 })
		order(world, [unit], { type, point: { x: 120, z: 30 } })
		run(world, 6, () => !unit.orders.length)
		expect(unit.orders).toEqual([])
		expect(unit.pos.x).toBeGreaterThan(62)
		expect(Math.abs(unit.pos.z - 30)).toBeLessThan(1)
	})
})
