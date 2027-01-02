/** A hero's own way through a lane full of their side's minions, and standing still when told to */
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { SIDES } from '../src/centuries/numbers'
import { match, meet, US } from './centuriesMatch'

/** Seconds a hero takes from one side of a wave to the other, `rows` deep and `across` wide, which stands there or fights another */
async function walked(rows: number, across: number, fights: boolean) {
	const { world, us, them } = await match()
	world.place(them, { x: 100, z: 22 })
	world.place(us, { x: 46, z: 22 })
	const line = (x: number, owner: number) => {
		for (let i = 0; i < across; i++) {
			const one = world.spawn('shoalguard', owner, { x, z: 22 + (i - (across - 1) / 2) * 0.95 })
			one.health = one.maxHealth = 1e6
			if (!fights) order(world, [one], { type: 'hold' })
		}
	}
	for (let row = 0; row < rows; row++) line(52 + row, SIDES.sworn.keeper)
	if (fights) line(52 + rows + 0.4, SIDES.forsworn.keeper)
	run(world, 1)
	order(world, [us], { type: 'move', point: { x: 62, z: 22 } })
	const from = world.time
	run(world, 15, () => Math.hypot(us.pos.x - 62, us.pos.z - 22) < 1)
	const took = world.time - from
	world.dispose()
	return took
}
describe('a hero among minions', () => {
	// (three and a half seconds with nobody there; it was up to seven and a half)
	it.each([
		{ rows: 3, across: 5, fights: false },
		{ rows: 3, across: 7, fights: false },
		{ rows: 2, across: 6, fights: true },
		// from bank to bank: no way round at all
		{ rows: 2, across: 18, fights: true }
	])('is past a wave $rows deep and $across wide in good time', async ({ rows, across, fights }) => {
		expect(await walked(rows, across, fights)).toBeLessThan(5.2)
	})

	it('stands when told to stop, though hit, until the next order', async () => {
		const { world, us, them } = await match()
		meet(world, us, them, 2)
		run(world, 2)
		expect(them.health).toBeLessThan(them.maxHealth)
		world.issue({ type: 'stop', player: US, entities: [us.id] })
		run(world, 1)
		const then = (them.health = them.maxHealth / 2)
		run(world, 3, () => ((us.health = us.maxHealth), false))
		expect(them.health).toBeGreaterThanOrEqual(then)
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 2)
		expect(them.health).toBeLessThan(then)
	})
})
