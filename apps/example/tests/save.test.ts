/**
 * Saving a world and loading it again: what comes back, and how the game carries on from there. Played on the dev
 * sandbox, which has a bit of everything: melee's heroes with their spells on their way. The engine's cases one at
 * a time are its own (`packages/engine/tests/saveLoad.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import {
	decodeSave,
	dist,
	encodeSave,
	type Entity,
	type Rules,
	loadWorld,
	saveWorld,
	type World,
	type WorldSave,
	harvesterOf,
	moving,
	fighting
} from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { sandboxWorld } from '#example/scenes/sandboxWorld'

const PLAYER = 1

const steps = (world: World, ticks: number) => {
	for (let i = 0; i < ticks; i++) world.step()
}

/**
 * Melee, with an ability of the test's own for its Stormcaller: ground that burns for a while, a blast a moment from now
 * and a slow bolt, which none of melee's own leave behind all at once
 */
const game: Rules = {
	...melee,
	units: melee.units?.map((unit) => (unit.id === 'stormcaller' ? { ...unit, abilities: [...(unit.abilities ?? []), 'smoulder'] } : unit)),
	abilities: [
		...(melee.abilities ?? []),
		{
			id: 'smoulder',
			name: 'Smoulder',
			description: 'Ground that burns for a while, a blast there a moment later, and a slow bolt',
			target: 'point',
			range: 30,
			cooldown: 1,
			effects: [
				{ type: 'zone', duration: 6, effects: [{ type: 'damage', amount: 5, radius: 2 }] },
				{ type: 'after', delay: 4, effects: [{ type: 'damage', amount: 50, radius: 2 }] },
				{ type: 'missile', speed: 3, distance: 12, radius: 1, effects: [{ type: 'damage', amount: 20 }] }
			]
		}
	]
}

/** Through text and back, the way a save is kept */
const load = (save: WorldSave) => loadWorld(decodeSave(encodeSave(save)), { rules: game })

/** A save as JSON, for comparing two of them */
const asData = (world: World) => JSON.parse(encodeSave(saveWorld(world)))

const hero = (world: World, type: string) => [...world.entities.values()].find((entity) => entity.def.id === type && entity.owner === PLAYER)!

const cast = (world: World, caster: Entity, ability: string, point: { x: number; z: number }) =>
	world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability, point })

/**
 * The sandbox a while into a game, with things on their way that have yet to land: missiles, a spot struck a moment
 * from now, ground that burns for a while. Nothing on the ground walks, so the game from here on owes nothing to how
 * the navigation finds paths
 */
async function standingFight(): Promise<World> {
	const { world } = await sandboxWorld(game)
	steps(world, 30)
	const dummies = [...world.entities.values()].filter((entity) => entity.def.id === 'dummy')
	const at = { x: dummies[1].pos.x, z: dummies[1].pos.z - 3 }
	cast(world, hero(world, 'stormcaller'), 'smoulder', at)
	// the hero dies and waits to be brought back, out of the world
	world.kill(hero(world, 'oathbreaker'))
	for (let i = 0; i < 90 && !(world.zones.length && world.delayed.length); i++) world.step()
	for (let i = 0; i < 30 && !world.missiles.length; i++) world.step()
	return world
}

describe('a saved world', () => {
	it('comes back exactly as it was', async () => {
		const world = await standingFight()
		const save = saveWorld(world)
		// what is on its way, and the fallen hero
		expect(save.missiles.length).toBeGreaterThan(0)
		expect(save.delayed.length).toBeGreaterThan(0)
		expect(save.zones.length).toBeGreaterThan(0)
		expect(save.entities.some((entity) => entity.type === 'oathbreaker' && entity.alive === false)).toBe(true)
		const loaded = await load(save)
		expect(asData(loaded)).toEqual(asData(world))
	})

	it('plays on as if it had never been saved, where nothing walks', async () => {
		const world = await standingFight()
		const loaded = await load(saveWorld(world))
		steps(world, 150)
		steps(loaded, 150)
		expect(asData(loaded)).toEqual(asData(world))
	})

	it('plays on the same from one save, every time it is loaded', async () => {
		const { world } = await sandboxWorld(game)
		const army = [...world.entities.values()].filter(
			(entity) => entity.owner === PLAYER && entity.isUnit && entity.get(fighting) && !harvesterOf(entity)
		)
		world.issue({ type: 'order', player: PLAYER, entities: army.map((unit) => unit.id), order: { type: 'attackMove', point: { x: 98, z: 98 } } })
		steps(world, 600)
		const save = saveWorld(world)
		const [a, b] = [await load(save), await load(save)]
		steps(a, 300)
		steps(b, 300)
		expect(asData(a)).toEqual(asData(b))
		// a whole fight four times over: about 4 s on one core (the sandbox 1.0 s, its 600 ticks 1.35 s, two loads 0.5 s,
		// their 300 ticks each 1.2 s), past vitest's 5 s when the whole suite runs on a busy machine. All of it is the
		// test: the army must be in the middle of its fight when the game is saved
	}, 20_000)

	it('has units on the move pick up where they were, close to how they would have gone on', async () => {
		const { world } = await sandboxWorld(game)
		const army = [...world.entities.values()].filter(
			(entity) => entity.owner === PLAYER && entity.isUnit && entity.get(fighting) && !harvesterOf(entity)
		)
		world.issue({ type: 'order', player: PLAYER, entities: army.map((unit) => unit.id), order: { type: 'attackMove', point: { x: 98, z: 98 } } })
		steps(world, 300)
		const loaded = await load(saveWorld(world))
		steps(world, 15)
		steps(loaded, 15)
		// the paths are looked for again from where each unit stands, which can be another way round a rock than the
		// one it took from home, and the crowd works out anew how to get round each other. So they go on to the same
		// place, doing the same, and half a second later are no more than a step or so from where they would have been
		for (const unit of army) {
			const twin = loaded.entities.get(unit.id)!
			expect(twin.alive).toBe(unit.alive)
			expect(twin.currentOrder?.type).toBe(unit.currentOrder?.type)
			expect(twin.get(moving)?.goal).toEqual(unit.get(moving)?.goal)
			expect(dist(twin.pos, unit.pos)).toBeLessThan(1.5)
		}
	})

	it('keeps numbers JSON has no words for', async () => {
		const world = await standingFight()
		const save = saveWorld(world)
		const text = encodeSave(save)
		// never hurt is long ago, and what lasts forever has forever left
		expect(text).toContain('"hurtAt":{"$number":"-Infinity"}')
		expect(decodeSave(text)).toEqual(save)
	})
})
