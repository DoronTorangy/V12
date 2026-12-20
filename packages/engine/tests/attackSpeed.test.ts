/**
 * Attacks keep to the attack speed (bug 17): the swing and the cooldown after it each carry the part of a tick they
 * ran over into the next, instead of each waiting it out, so that a unit of attack speed 1 lands one a second, not 0.93
 */
import { damaged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, order, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** A unit of the attack speed given, its swing three tenths of its period at speed 1 */
const striker = (attackSpeed: number): UnitTypeDef => ({
	id: 'striker',
	name: 'Striker',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 100, attackDamage: 1, attackSpeed, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8 }]
})

/** What it strikes: never dies, never moves, never strikes back */
const post: UnitTypeDef = { id: 'post', name: 'Post', kind: 'unit', radius: 0.45, stats: { health: 1e9, moveSpeed: 0 }, sight: 1 }

async function hitsASecond(attackSpeed: number, seconds = 60): Promise<number> {
	const game: Rules = { ...fixtureGame(), units: [...fixtureGame().units, striker(attackSpeed), post] }
	const world = await testWorld(game, { size: 32 })
	const attacker = world.spawn('striker', PLAYER, { x: 10, z: 10 })
	const target = world.spawn('post', ENEMY, { x: 10, z: 11 })
	order(world, [attacker], { type: 'attack', target: target.id })
	const hits: number[] = []
	world.events.on(damaged, ({ source, attack }) => attack && source === attacker && hits.push(world.tick))
	// from the first hit, so that walking up and turning count for nothing
	const ticks = seconds * world.tickRate
	for (let i = 0; i < ticks * 2 && hits.length < 2; i++) world.step()
	const first = hits[0]
	while (world.tick < first + ticks) world.step()
	const landed = hits.filter((tick) => tick > first && tick <= first + ticks).length
	world.dispose()
	return landed / seconds
}

describe('the attack speed', () => {
	it('is how many attacks land a second: 1 at 1, 2 at 2, 0.625 at 0.625', async () => {
		expect(Math.abs((await hitsASecond(1)) - 1)).toBeLessThanOrEqual(0.02)
		expect(Math.abs((await hitsASecond(2)) - 2)).toBeLessThanOrEqual(0.04)
		expect(Math.abs((await hitsASecond(0.625)) - 0.625)).toBeLessThanOrEqual(0.02)
	})
})
