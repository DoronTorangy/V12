/**
 * The timing of a basic attack, as a MOBA has it (GF6): the windup to the hit (`damagePoint`), the hit, and after it the
 * recovery (`AttackDef.recovery`), an order lock that is 0 by default (a free move after the hit: kiting). A swing
 * called off is said (`swingCancelled`, told to the players as `attackCancelled`), so that the screen cuts to the walk
 */
import { describe, expect, it } from 'vitest'
import {
	damaged,
	type Rules,
	LocalSession,
	type RuleSettingsInit,
	swingCancelled,
	type UnitTypeDef,
	attackTiming,
	swingTiming,
	fighting
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld, worldHash } from '@v12-engine/engine/testing'

/** A knight that swings once a second, the blow 0.4 s in, and `recovery` seconds held after it */
const knight = (recovery?: number): UnitTypeDef => ({
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 4000, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, ...(recovery !== undefined && { recovery }) }]
})
const game = (recovery?: number, rules?: RuleSettingsInit): Rules => ({ id: 'knights', name: 'Knights', units: [knight(recovery)], settings: rules })

/** A knight next to a dummy that does not hit back, told to attack it */
async function duel(recovery?: number, rules?: RuleSettingsInit) {
	const world = await testWorld(game(recovery, rules))
	const attacker = world.spawn('knight', 1, { x: 20, z: 20 })
	const dummy = world.spawn('knight', 2, { x: 21.2, z: 20 })
	dummy.get(fighting)!.passive = true
	order(world, [attacker], { type: 'attack', target: dummy.id })
	return { world, attacker, dummy }
}

/** Ticks from the knight's first blow until it starts on a move it was told to make at that blow */
async function heldFor(recovery?: number, rules?: RuleSettingsInit): Promise<number> {
	const { world, attacker } = await duel(recovery, rules)
	let hit = false
	world.events.on(damaged, ({ source }) => {
		if (source !== attacker || hit) return
		hit = true
		order(world, [attacker], { type: 'move', point: { x: 10, z: 20 } })
	})
	run(world, 3, () => hit)
	const at = { ...attacker.pos }
	let ticks = 0
	while (ticks < 3 * world.tickRate && attacker.pos.x === at.x && attacker.pos.z === at.z) {
		world.step()
		ticks++
	}
	return ticks
}

describe('the timing of an attack', () => {
	it('says a swing called off before its blow, and only one under way', async () => {
		const { world, attacker } = await duel()
		const cancelled: number[] = []
		world.events.on(swingCancelled, ({ attacker: who }) => cancelled.push(who.id))
		// into the swing, 0.2 s of its 0.4
		run(world, 3, () => attacker.get(fighting)!.swing > 0)
		run(world, 0.2)
		expect(attacker.get(fighting)!.swing).toBeGreaterThan(0)
		order(world, [attacker], { type: 'move', point: { x: 10, z: 20 } })
		world.step()
		expect(cancelled).toEqual([attacker.id])
		// walking off: no swing, nothing more said
		run(world, 1)
		expect(cancelled).toEqual([attacker.id])
	})

	it('tells the players a swing called off as attackCancelled, to those who see it', async () => {
		const { world, attacker } = await duel()
		const mine = new LocalSession(world, 1)
		run(world, 3, () => attacker.get(fighting)!.swing > 0)
		mine.snapshot()
		order(world, [attacker], { type: 'move', point: { x: 10, z: 20 } })
		world.step()
		expect(mine.snapshot().events.filter((event) => event.type === 'attackCancelled')).toEqual([{ type: 'attackCancelled', id: attacker.id }])
	})

	it('holds a move given at the blow for the recovery, and lets it go at once with none', async () => {
		const free = await heldFor()
		const held = await heldFor(0.5)
		// the next tick with no recovery (today's), half a second later with one (15 ticks at 30 a second)
		expect(free).toBe(1)
		expect(held).toBe(15)
	})

	it('lets a new order cut the recovery where the rules say, with nothing given back', async () => {
		const cut = await heldFor(0.5, { combat: { recoveryCancels: () => true } })
		expect(cut).toBeLessThanOrEqual(2)
		// the cooldown runs on as it was: the next swing no sooner
		const { world, attacker, dummy } = await duel(0.5, { combat: { recoveryCancels: () => true } })
		run(world, 3, () => attacker.get(fighting)!.swing > 0)
		run(world, 0.45)
		order(world, [attacker], { type: 'attack', target: dummy.id })
		expect(attacker.get(fighting)!.cooldown).toBeGreaterThan(0.4)
	})

	it('times the recovery with the swing: shorter with a faster attack, never past the next swing', async () => {
		expect(swingTiming(0.4, 1, 1, 0.3)).toEqual({ swing: 0.4, period: 1, recovery: 0.3 })
		expect(swingTiming(0.4, 1, 2, 0.3)).toEqual({ swing: 0.2, period: 0.5, recovery: 0.15 })
		expect(swingTiming(0.4, 1, 1, 0.9)!.recovery).toBeCloseTo(0.6)
		expect(swingTiming(0.4, 1, 1)!.recovery).toBe(0)
		const { world, attacker } = await duel(0.25)
		expect(attackTiming(world, attacker)).toEqual({ swing: 0.4, period: 1, recovery: 0.25 })
	})

	it('comes out the same with a recovery, and with every recovery 0 as with none', async () => {
		const battle = async (recovery?: number) => {
			const world = await testWorld(game(recovery))
			const red = Array.from({ length: 6 }, (_, i) => world.spawn('knight', 1, { x: 8, z: 12 + i * 2 }))
			const blue = Array.from({ length: 6 }, (_, i) => world.spawn('knight', 2, { x: 40, z: 12 + i * 2 }))
			order(world, red, { type: 'attackMove', point: { x: 40, z: 18 } })
			order(world, blue, { type: 'attackMove', point: { x: 8, z: 18 } })
			return world
		}
		const none = await battle()
		const zero = await battle(0)
		run(none, 30)
		run(zero, 30)
		expect(worldHash(zero)).toBe(worldHash(none))
		const report = await checkDeterminism(() => battle(0.3), { ticks: 600 })
		expect(report).toEqual({ twice: null })
	})
})
