/** A unit that goes round others at its full speed (`RuleSettings.movement.nimble`), and never through them */
import { describe, expect, it } from 'vitest'
import { type Entity, loadWorld, saveWorld, statsOf, type World } from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const rules = fixtureGame()
rules.settings = { ...rules.settings, movement: { ...rules.settings?.movement, nimble: (_world, one) => !!one.def.hero, makesWay: () => false } }
const stand = (world: World, places: [number, number][]) =>
	places.map(([x, z]) => {
		const one = world.spawn('soldier', 1, { x, z })
		world.issue({ type: 'order', player: 1, entities: [one.id], order: { type: 'hold' } })
		return one
	})
const go = (world: World, one: Entity, x: number, z: number) =>
	world.issue({ type: 'order', player: 1, entities: [one.id], order: { type: 'move', point: { x, z } } })

describe('a nimble unit', () => {
	it('goes round those in its way without slowing down, and touches nobody', async () => {
		const world = await testWorld(rules, { size: 64 })
		const hero = world.spawn('hero', 1, { x: 12, z: 20 })
		const others = stand(world, [
			[20, 19.3],
			[20, 20.4],
			[21, 19.9],
			[27, 21],
			[27, 22.1]
		])
		const coming = world.spawn('soldier', 1, { x: 42, z: 20 })
		go(world, coming, 14, 20)
		run(world, 0.5)
		go(world, hero, 36, 20)
		run(world, 0.5)
		const speed = statsOf(world, hero).moveSpeed
		let slow = 0
		let into = 0
		const last = { ...hero.pos }
		const from = world.time
		run(world, 12, () => {
			if (Math.hypot(hero.pos.x - last.x, hero.pos.z - last.z) * world.tickRate < speed * 0.85 && hero.pos.x < 34) slow++
			Object.assign(last, hero.pos)
			for (const one of [...others, coming])
				into = Math.max(into, hero.def.radius + one.def.radius - Math.hypot(one.pos.x - hero.pos.x, one.pos.z - hero.pos.z))
			return !hero.orders.length
		})
		expect(hero.orders).toEqual([])
		expect(slow).toBeLessThan(4)
		expect(into).toBeLessThan(0.1)
		expect(world.time - from).toBeLessThan(22 / speed + 1)
	})

	it('goes on from a save just as it went', async () => {
		const world = await testWorld(rules, { size: 64 })
		const hero = world.spawn('hero', 1, { x: 12, z: 20 })
		stand(world, [
			[17, 19.6],
			[17, 20.7],
			[21, 21]
		])
		go(world, hero, 30, 20)
		// (turned aside for them by now)
		run(world, 0.9)
		const again = await loadWorld(saveWorld(world), { rules })
		for (let i = 0; i < 60; i++) {
			world.step()
			again.step()
		}
		const other = again.get(hero.id)!
		expect(Math.hypot(other.pos.x - hero.pos.x, other.pos.z - hero.pos.z)).toBeLessThan(0.01)
	})
})
