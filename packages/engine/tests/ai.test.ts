/**
 * The engine's melee brain (`meleeBrain`, seated with `seatComputer`) on the fixture game: it builds a base, attacks, defends, leaves creeps to
 * creeping, stays still while switched off, and plays the same game twice
 */
import { createWorld, dist, harvesterOf, underConstruction, type World } from '@v12-engine/engine'
import { type AiOptions, meleeBrain } from '@v12-engine/engine/ai'
import { fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const count = (world: World, owner: number, type: string) =>
	[...world.entities.values()].filter((entity) => entity.alive && entity.owner === owner && entity.def.id === type).length

/** The enemy's town on a map of 96: a hall, a mine, five workers and 500 gold, the melee brain at its seat */
async function computerTown(options: AiOptions) {
	const world = await testWorld(fixtureGame(), { size: 96 })
	world.spawn('hall', ENEMY, { x: 70, z: 70 })
	world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
	for (let i = 0; i < 5; i++) world.spawn('worker', ENEMY, { x: 72 + i * 1.3, z: 75 })
	world.player(ENEMY).resources.gold = 500
	const system = world.computers.seat(ENEMY, { ...options, brain: meleeBrain })
	return { world, ai: system.computer }
}

describe('ai', () => {
	it('builds up a base on its own', async () => {
		const { world } = await computerTown({ enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 10000 } } })
		run(world, 240)
		// as many workers as the mine serves (five, twelve steps from the hall: more only queue at it), no wood to cut here
		expect(count(world, ENEMY, 'worker')).toBeGreaterThanOrEqual(5)
		expect(count(world, ENEMY, 'supply')).toBeGreaterThanOrEqual(1)
		expect(count(world, ENEMY, 'barracks')).toBeGreaterThanOrEqual(1)
		const soldiers = [...world.entities.values()].filter((entity) => entity.owner === ENEMY && entity.isUnit && !harvesterOf(entity))
		expect(soldiers.length).toBeGreaterThanOrEqual(4)
		// a bit of everything
		expect(new Set(soldiers.map((entity) => entity.def.id)).size).toBeGreaterThanOrEqual(2)
		// and nothing is left half built
		expect([...world.entities.values()].filter((entity) => entity.owner === ENEMY && underConstruction(entity)?.progress === 0)).toHaveLength(0)
		// workers still get to the mine
		const before = world.player(ENEMY).resources.gold
		world.removeSystem(`ai-${ENEMY}`)
		run(world, 30)
		expect(world.player(ENEMY).resources.gold).toBeGreaterThan(before + 100)
	})

	it('attacks where its opponent started', async () => {
		const { world } = await computerTown({ enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 60, waveSize: 3 } } })
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		run(world, 400, () => hall.health < hall.def.stats.health)
		expect(hall.health).toBeLessThan(hall.def.stats.health)
	})

	it('defends its base', async () => {
		const { world } = await computerTown({ enemyBases: [], settings: { army: { firstAttack: 10000 } } })
		const guards = [0, 1, 2, 3].map((i) => world.spawn('soldier', ENEMY, { x: 60 + i * 1.3, z: 84 }))
		// out of reach of the guards on their own, but in sight of the town hall
		const raider = world.spawn('soldier', PLAYER, { x: 74, z: 62 })
		world.issue({ type: 'order', player: PLAYER, entities: [raider.id], order: { type: 'hold' } })
		run(world, 40, () => !raider.alive)
		expect(raider.alive).toBe(false)
		expect(guards.some((guard) => dist(guard.pos, { x: 74, z: 62 }) < 6)).toBe(true)
	})

	it('leaves creeps that camp near its base to creeping, not to its defence', async () => {
		const CREEPS = 3
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: fixtureGame(),
			seed: 7,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 500 } },
				{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.4, 0.3], creeps: true }
			]
		})
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		// sent somewhere by its owner, past the camp
		const marching = [0, 1, 2].map((i) => world.spawn('soldier', ENEMY, { x: 56 + i * 1.3, z: 84 }))
		world.issue({ type: 'order', player: ENEMY, entities: marching.map((unit) => unit.id), order: { type: 'move', point: { x: 20, z: 84 } } })
		// in sight of the town hall, out of reach of the soldiers
		const creep = world.spawn('creep', CREEPS, { x: 74, z: 60 })
		world.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(world, 10)
		expect(creep.alive).toBe(true)
		for (const unit of marching) expect(dist(unit.pos, { x: 20, z: 84 })).toBeLessThan(6)
	})

	it('does nothing while switched off', async () => {
		const { world, ai } = await computerTown({ enemyBases: [] })
		ai.paused = true
		run(world, 30)
		expect(world.player(ENEMY).resources.gold).toBe(500)
	})

	it('plays the same game twice', async () => {
		const play = async () => {
			const { world } = await computerTown({ enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 10000 } } })
			run(world, 120)
			return (
				[...world.entities.values()].map((e) => `${e.def.id}:${e.pos.x.toFixed(2)},${e.pos.z.toFixed(2)}`).join('|') +
				world.player(ENEMY).resources.gold
			)
		}
		expect(await play()).toBe(await play())
	})
})
