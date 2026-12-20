/**
 * The dev sandbox's heroes to try out (`tryOut`): every hero of melee by the player's base, at level 6 with their
 * abilities learned, and a shop of the engine's items behind them within reach of them all
 */
import { describe, expect, it } from 'vitest'
import { atShop, heroOf } from '@v12-engine/engine'
import { SANDBOX_HEROES, sandboxWorld } from '#example/scenes/sandboxWorld'

describe('the sandbox', () => {
	it('has every hero of melee to try, and a shop they can all buy at', async () => {
		const { world, human, shop } = await sandboxWorld()
		const heroes = [...world.entities.values()].filter((entity) => entity.owner === human && entity.def.hero)
		expect(heroes.map((hero) => hero.def.id).sort()).toEqual([...SANDBOX_HEROES.kingdom, ...SANDBOX_HEROES.restless].sort())
		expect(heroes.every((hero) => heroOf(hero)!.level === 6 && hero.abilities.some((ability) => ability.level > 0))).toBe(true)
		expect(shop?.def.id).toBe('alchemist')
		expect(shop!.def.sells?.length).toBeGreaterThan(30)
		expect(heroes.every((hero) => atShop(hero, shop!))).toBe(true)
		world.dispose()
	})
})
