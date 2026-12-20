/**
 * What morphs into another type gets what `spawn` would have given one of that type (RV4): every part's
 * `Component.onSpawn` it has none of yet, and what a pack gives through the `morphed` hook (the heroes pack: a hero's
 * level, a shop's wares). What it had already stays as it was
 */
import { defineComponent, defineHook, type Rules, heroOf, morph, shopStock, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

/** A game's own spawn-time part: a banner for what is a keep */
const banner = defineComponent<{ colour: string }>({ id: 'morph-test.banner', onSpawn: (entity) => {
		if (entity.def.id === 'keep' || entity.def.id === 'champion') entity.set(banner, { colour: 'red' })
	} })

const fixture = fixtureGame()
const of = (id: string) => fixture.units.find((def) => def.id === id)!
const keep: UnitTypeDef = { ...of('keep'), sells: ['potion', 'sword'] }
const champion: UnitTypeDef = { ...of('hero'), id: 'champion', name: 'Champion' }
const heard: string[] = []
const game: Rules = {
	...fixture,
	units: [...fixture.units.filter((def) => def.id !== 'keep'), keep, champion],
	components: [banner],
	hooks: [defineHook({ hook: 'morphed', id: 'test', run: (_world, { entity, from }) => heard.push(`${from} → ${entity.def.id}`) })]
}

describe('what morphs into another type', () => {
	it("gets the game's own parts its new type is given as it is made", async () => {
		const world = await testWorld(game)
		const hall = world.spawn('hall', 1, { x: 20, z: 20 })
		expect(hall.has(banner)).toBe(false)
		morph(world, hall, 'keep')
		expect(hall.get(banner)).toEqual({ colour: 'red' })
		world.dispose()
	})

	it('keeps what it had of a part as it was', async () => {
		const world = await testWorld(game)
		const keep = world.spawn('keep', 1, { x: 20, z: 20 })
		keep.get(banner)!.colour = 'blue'
		morph(world, keep, 'hall')
		morph(world, keep, 'keep')
		expect(keep.get(banner)).toEqual({ colour: 'blue' })
		world.dispose()
	})

	it('is stocked as a shop once its type sells, and keeps the stock of what it still sells', async () => {
		const world = await testWorld(game)
		const hall = world.spawn('hall', 1, { x: 20, z: 20 })
		expect(hall.has(shopStock)).toBe(false)
		morph(world, hall, 'keep')
		expect(hall.get(shopStock)!.map((stock) => stock.item)).toEqual(['potion', 'sword'])
		hall.get(shopStock)![0].count = 0
		morph(world, hall, 'keep')
		expect(hall.get(shopStock)![0].count).toBe(0)
		morph(world, hall, 'hall')
		expect(hall.has(shopStock)).toBe(false)
		world.dispose()
	})

	it('is a hero from level 1 once its type is a hero, and a hero that stays one keeps its level', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', 1, { x: 20, z: 20 })
		morph(world, soldier, 'hero')
		expect(heroOf(soldier)).toEqual({ level: 1, xp: 0, points: 1 })
		// the guard it had as a soldier, as it was; heal to learn
		expect(soldier.abilities.map((state) => [state.id, state.level])).toEqual([
			['guard', 1],
			['heal', 0]
		])
		heroOf(soldier)!.level = 3
		morph(world, soldier, 'champion')
		expect(heroOf(soldier)!.level).toBe(3)
		expect(soldier.get(banner)).toEqual({ colour: 'red' })
		world.dispose()
	})

	it('runs the morphed hook with the type it was', async () => {
		heard.length = 0
		const world = await testWorld(game)
		morph(world, world.spawn('soldier', 1, { x: 20, z: 20 }), 'archer')
		expect(heard).toEqual(['soldier → archer'])
		world.dispose()
	})
})
