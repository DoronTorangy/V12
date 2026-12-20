/**
 * Heroes in melee: the computer player gets one, teaches it and uses its spells. Heroes themselves (stats, experience,
 * levels, learning, the altar, revival, what a screen is told) are the engine's tests (`packages/engine/tests/heroes.test.ts`)
 */
import { abilityCast } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { heroesOf, heroOf } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER, run, testWorld } from './helpers'

describe('ai with heroes', () => {
	it('gets a hero, teaches it, and uses its spells', async () => {
		const world = await testWorld(flatTerrain(96))
		world.spawn('townhall', ENEMY, { x: 70, z: 70 })
		world.spawn('goldmine', NEUTRAL, { x: 82, z: 70 })
		for (let i = 0; i < 5; i++) world.spawn('peasant', ENEMY, { x: 72 + i * 1.3, z: 75 })
		world.player(ENEMY).resources.gold = 1500
		world.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		const casts: string[] = []
		world.events.on(abilityCast, ({ caster, ability }) => caster.owner === ENEMY && casts.push(ability.id))

		run(world, 200, () => heroesOf(world, ENEMY).length > 0 && heroOf(heroesOf(world, ENEMY)[0])!.points === 0)
		const [hero] = heroesOf(world, ENEMY)
		expect(hero).toBeDefined()
		expect(hero.abilities.some((a) => a.level > 0)).toBe(true)

		// something to fight
		heroOf(hero)!.level = 6
		heroOf(hero)!.points = 5
		// a point per second
		run(world, 7)
		expect(heroOf(hero)!.points).toBe(0)
		const raiders = [0, 1, 2, 3, 4].map((i) => world.spawn('footman', PLAYER, { x: hero.pos.x + 3 + (i % 3), z: hero.pos.z + 2 + Math.floor(i / 3) }))
		run(world, 30, () => raiders.every((raider) => !raider.alive))
		expect(casts.length).toBeGreaterThan(0)
	})
})
