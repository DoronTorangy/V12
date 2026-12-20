/**
 * Recall home (features-plan F2): a channel of a few seconds, then the hero is at its side's home however far; hurt
 * or told otherwise in the meantime, and it stays. Made of the engine's parts: a channel that breaks on damage and
 * the `teleport` effect when it is finished
 */
import { channelEnded } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { type AbilityDef, createWorld, homeOf, recallAbility, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const fixture = fixtureGame()

/** Blue's hero, with recall, in the middle of the map, away from its hall, and nobody near */
async function far() {
	const game = {
		...fixture,
		abilities: [...(fixture.abilities ?? []), recallAbility()],
		units: fixture.units.map((def) => (def.id === 'hero' ? { ...def, abilities: ['recall'] } : def))
	}
	const world = await createWorld({
		terrain: flatTerrain(64),
		rules: game,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] }
		]
	})
	world.spawn('hall', 1, { x: 10, z: 10 })
	const hero = world.spawn('hero', 1, { x: 48, z: 48 })
	return { world, hero, home: homeOf(world, 1)! }
}
const recall = (world: World, id: number) => world.issue({ type: 'cast', player: 1, entities: [id], ability: 'recall' })
const near = (a: { x: number; z: number }, b: { x: number; z: number }, reach = 2.5) => Math.hypot(a.x - b.x, a.z - b.z) < reach

describe('recall (F2)', () => {
	it('takes a hero home after six seconds of standing still', async () => {
		const { world, hero, home } = await far()
		expect(hero.abilities.find((ability) => ability.id === 'recall')?.level).toBe(1)
		recall(world, hero.id)
		run(world, 5)
		expect(near(hero.pos, { x: 48, z: 48 })).toBe(true)
		run(world, 1.5)
		expect(near(hero.pos, home, 5)).toBe(true)
		// and it waits to be used again
		expect(hero.abilities.find((ability) => ability.id === 'recall')!.cooldown).toBeGreaterThan(10)
		world.dispose()
	})

	it('is broken off by any damage, or another order', async () => {
		const { world, hero } = await far()
		const ended: boolean[] = []
		world.events.on(channelEnded, ({ interrupted }) => ended.push(interrupted))
		recall(world, hero.id)
		run(world, 2)
		world.damage(hero, 10)
		run(world, 5)
		expect(near(hero.pos, { x: 48, z: 48 })).toBe(true)
		expect(ended).toEqual([true])
		// another order
		hero.abilities.find((ability) => ability.id === 'recall')!.cooldown = 0
		recall(world, hero.id)
		run(world, 2)
		world.issue({ type: 'order', player: 1, entities: [hero.id], order: { type: 'move', point: { x: 50, z: 48 } } })
		run(world, 6)
		expect(near(hero.pos, { x: 50, z: 48 }, 3)).toBe(true)
		expect(ended).toEqual([true, true])
		world.dispose()
	})

	it('is the game’s to tune, and its parts are for any ability: a teleport to a point or a target', async () => {
		const quick = recallAbility({ id: 'hearth', duration: 1, cooldown: 5 })
		const gate: AbilityDef = {
			id: 'gate',
			name: 'Gate',
			target: 'unit',
			targets: { allies: true },
			range: 999,
			effects: [{ type: 'teleport', to: 'target' }]
		}
		const game = {
			...fixture,
			abilities: [...(fixture.abilities ?? []), quick, gate],
			units: fixture.units.map((def) => (def.id === 'hero' ? { ...def, abilities: ['hearth', 'gate'] } : def))
		}
		const world = await createWorld({
			terrain: flatTerrain(64),
			rules: game,
			players: [
				{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] }
			]
		})
		const hall = world.spawn('hall', 1, { x: 10, z: 10 })
		const hero = world.spawn('hero', 1, { x: 50, z: 50 })
		world.issue({ type: 'cast', player: 1, entities: [hero.id], ability: 'hearth' })
		run(world, 1.5)
		// no home point on this map: its side's structure nearest where it was
		expect(near(hero.pos, hall.pos, 5)).toBe(true)
		const scout = world.spawn('soldier', 1, { x: 55, z: 40 })
		world.issue({ type: 'cast', player: 1, entities: [hero.id], ability: 'gate', target: scout.id })
		run(world, 0.5)
		expect(near(hero.pos, scout.pos, 3)).toBe(true)
		world.dispose()
	})
})
