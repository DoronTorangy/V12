/**
 * Attack groups and waves (AI plan D2), on the fixture game (a wave trained exactly so is the example's, on melee):
 * waves that repeat, a wave skipped when its condition fails, waves made by a function, where they go; the
 * index of the wave in a condition; waves with no economy (their units given); waves from a map's player; through a
 * save; and a game played twice and from a save with waves
 */
import { type AiOptions, Waves } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createMap, createWorld, createWorldFromMap, dist, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import type { Rules } from '@v12-engine/engine'
import { type AttackWave, type Brain, defineBrain, evaluate, meleeBrain, squads, team, waves } from '@v12-engine/engine/ai'
import { brainOf, checkDeterminism, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const colour = (r: number, g: number, b: number) => [r, g, b] as [number, number, number]
const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: colour(1, 1, 0), neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: colour(0, 0, 1), resources: { gold: 500, lumber: 500 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: colour(1, 0, 0), resources: { gold: 5000, lumber: 3000 } }
]

/** A base of the computer's at (100, 100) with what trains soldiers and archers; the player's hall far off */
async function worldOf(): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(128), rules: { ...fixture, brains: [meleeBrain, given] }, seed: 5, players })
	world.spawn('hall', ENEMY, { x: 100, z: 100 })
	world.spawn('mine', NEUTRAL, { x: 112, z: 100 })
	world.spawn('barracks', ENEMY, { x: 92, z: 108 })
	for (let i = 0; i < 4; i++) world.spawn('supply', ENEMY, { x: 112 + (i % 2) * 4, z: 88 + Math.floor(i / 2) * 4 })
	for (let i = 0; i < 5; i++) world.spawn('worker', ENEMY, { x: 102 + i * 1.3, z: 105 })
	world.spawn('hall', PLAYER, { x: 20, z: 20 })
	run(world, 1)
	return world
}

/** A brain of waves and squads alone: its units are given, nothing is trained */
const given = defineBrain({ id: 'test.waves', modules: [waves({ train: false }), squads()] })

function seat(world: World, options: AiOptions = {}, brain = meleeBrain): Brain {
	return (
		world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			...options,
			settings: { heroes: { most: 0 }, ...options.settings },
			brain
		}) as ComputerSystem<Brain>
	).computer
}

function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)
const sent = (ai: Brain, n: number) => lines(ai).some((line) => line.startsWith(`sends wave ${n}:`))

describe('waves', () => {
	it('go again as told, then the next; skip one whose condition fails; and count in a condition', async () => {
		const world = await worldOf()
		const list: AttackWave[] = [
			{ group: { soldier: 1 }, when: { time: { before: 0 } } },
			{ group: { soldier: 2 }, repeat: 2, gatherFor: 1 },
			{ group: { archer: 1 }, gatherFor: 1 }
		]
		const ai = seat(world, { settings: { waves: { waves: list } } })
		expect(evaluate({ wave: { min: 1 } }, ai)).toBe(false)
		run(world, 3)
		expect(lines(ai)).toContain('skips wave 1: its condition does not hold')
		run(world, 240, () => sent(ai, 4))
		expect(sent(ai, 2) && sent(ai, 3) && sent(ai, 4)).toBe(true)
		expect(lines(ai).find((line) => line.startsWith('sends wave 2:'))).toMatch(/^sends wave 2: 2 soldier/)
		expect(lines(ai).find((line) => line.startsWith('sends wave 3:'))).toMatch(/^sends wave 3: 2 soldier/)
		expect(lines(ai).find((line) => line.startsWith('sends wave 4:'))).toMatch(/^sends wave 4: 1 archer/)
		expect(ai.area(Waves).index).toBe(4)
		expect(evaluate({ wave: { min: 4 } }, ai)).toBe(true)
		expect(ai.area(Waves).active).toBe(false)
		expect(ai.report().waves).toMatchObject({ index: 4, skipped: 1 })
	}, 60_000)

	it('train what a wave of two types wants, each wanted by the wave once (bug 14)', async () => {
		const world = await worldOf()
		const ai = seat(world, { settings: { waves: { waves: [{ group: { soldier: 4, archer: 2 }, gatherFor: 1 }] } } })
		run(world, 240, () => sent(ai, 1))
		expect(lines(ai).find((line) => line.startsWith('sends wave 1:'))).toMatch(/^sends wave 1: 4 soldier, 2 archer/)
		const trained = (type: string) => [...world.entities.values()].filter((unit) => unit.owner === ENEMY && unit.def.id === type && unit.alive).length
		expect([trained('soldier'), trained('archer')]).toEqual([4, 2])
	}, 60_000)

	it('are made as the game goes by a function, and wait their time after the last', async () => {
		const world = await worldOf()
		row(world, ENEMY, 3, { x: 94, z: 94 })
		const brain = defineBrain({
			id: 'test.made',
			modules: [
				waves({ train: false, waves: (_ai, index) => (index < 2 ? { group: { soldier: index + 1 }, after: 10, gatherFor: 1 } : undefined) }),
				squads()
			]
		})
		const ai = seat(world, {}, brain)
		run(world, 8)
		// its time has not come: ten seconds from the start
		expect(sent(ai, 1)).toBe(false)
		run(world, 4)
		expect(sent(ai, 1)).toBe(true)
		const first = ai.decisions.list().find((decision) => decision.line.startsWith('sends wave 1:'))!.tick
		run(world, 15, () => sent(ai, 2))
		const second = ai.decisions.list().find((decision) => decision.line.startsWith('sends wave 2:'))!.tick
		expect((second - first) / world.tickRate).toBeGreaterThanOrEqual(10)
		expect(lines(ai).find((line) => line.startsWith('sends wave 2:'))).toMatch(/^sends wave 2: 2 soldier/)
	}, 30_000)

	it('go where told: a place, their army as last seen, their base', async () => {
		const world = await worldOf()
		row(world, ENEMY, 2, { x: 94, z: 94 })
		const ai = seat(world, {}, given)
		run(world, 2)
		expect(ai.area(Waves).targetOf({ group: {}, target: { x: 30, z: 90 } })).toEqual({ x: 30, z: 90 })
		// none of theirs known: the start it was told of
		expect(ai.area(Waves).targetOf({ group: {} })).toEqual({ x: 20, z: 20 })
		expect(ai.area(Waves).targetOf({ group: {}, target: 'army' })).toEqual({ x: 20, z: 20 })
		expect(ai.area(Waves).targetOf({ group: {}, target: (brain) => ({ x: brain.time, z: 1 }) })).toEqual({ x: ai.time, z: 1 })
		// a building of theirs seen: their nearest base
		world.spawn('barracks', PLAYER, { x: 100, z: 88 })
		run(world, 2)
		expect(dist(ai.area(Waves).targetOf({ group: {}, target: 'nearestBase' })!, { x: 100, z: 88 })).toBeLessThan(1)
	})

	it('send units given, with no economy, as the lanes brain will', async () => {
		const world = await worldOf()
		const units = row(world, ENEMY, 4, { x: 94, z: 94 })
		const ai = seat(world, { settings: { waves: { waves: [{ group: { soldier: 4 }, gatherFor: 1, target: { x: 24, z: 24 } }] } } }, given)
		run(world, 3)
		expect(sent(ai, 1)).toBe(true)
		expect(ai.squads.named('wave 1')?.data.units).toEqual(units)
		// nothing wanted of a plan: there is none to train them
		expect(ai.plans.build.list().filter((want) => want.id?.startsWith('waves.'))).toEqual([])
	})

	it('come from the map for a player it gives the computer', async () => {
		const map = createMap({ width: 96, depth: 96, players: 2 })
		map.players[1].controller = 'computer'
		map.players[1].data = { ai: { settings: { waves: { waves: [{ group: { soldier: 2 }, gatherFor: 1 }] } } } }
		const world = await createWorldFromMap({ map, rules: fixture, seed: 5 })
		const ai = (world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }] }) as ComputerSystem<Brain>).computer
		expect(ai.area(Waves).active).toBe(true)
		expect(ai.area(Waves).current()).toEqual({ group: { soldier: 2 }, gatherFor: 1 })
	})

	it('wait for the team and go together, where told to', async () => {
		const ALLY = 3
		const world = await createWorld({
			terrain: flatTerrain(128),
			rules: { ...fixture, maxPlayers: 4 },
			seed: 5,
			players: [...players, { id: ALLY, name: 'Ally', team: 2, color: colour(0, 1, 0) }]
		})
		world.spawn('hall', ENEMY, { x: 100, z: 100 })
		world.spawn('hall', ALLY, { x: 100, z: 36 })
		world.spawn('hall', PLAYER, { x: 20, z: 64 })
		run(world, 1)
		row(world, ENEMY, 2, { x: 94, z: 94 })
		row(world, ALLY, 2, { x: 94, z: 44 })
		const teamed = defineBrain({ id: 'test.teamed', modules: [team(), waves({ train: false }), squads()] })
		const seatAt = (player: number, after: number) =>
			(
				world.computers.seat(player, {
					enemyBases: [{ x: 20, z: 64 }],
					settings: { waves: { waves: [{ group: { soldier: 2 }, after, gatherFor: 1, together: true }] }, team: { gatherFor: 12 } },
					brain: teamed
				}) as ComputerSystem<Brain>
			).computer
		// on their own, eleven seconds apart: the first proposes going in twelve, the other's turn comes in time to join
		const enemy = seatAt(ENEMY, 2)
		const ally = seatAt(ALLY, 13)
		run(world, 30, () => sent(enemy, 1) && sent(ally, 1))
		const first = enemy.decisions.list().find((decision) => decision.line.startsWith('sends wave 1:'))?.tick
		const second = ally.decisions.list().find((decision) => decision.line.startsWith('sends wave 1:'))?.tick
		expect(first).toBeDefined()
		expect(second).toBeDefined()
		expect(Math.abs(first! - second!) / world.tickRate).toBeLessThanOrEqual(10)
		expect(enemy.decisions.list().some((decision) => decision.line.startsWith('proposes an attack together'))).toBe(true)
		expect(ally.decisions.list().some((decision) => decision.line.startsWith(`joins player ${ENEMY}'s attack`))).toBe(true)
	}, 30_000)

	it('keep whose turn it is and the waves sent through a save', async () => {
		const world = await worldOf()
		row(world, ENEMY, 3, { x: 94, z: 94 })
		const options = { settings: { waves: { waves: [{ group: { soldier: 1 }, repeat: true, after: 3, gatherFor: 1, target: { x: 24, z: 24 } }] } } }
		const ai = seat(world, options, given)
		run(world, 8, () => sent(ai, 2))
		const memory = ai.save().areas!.waves!
		expect(memory).toMatchObject({ index: 2, entry: 0, went: 2, sent: [{ squad: 'wave 1' }, { squad: 'wave 2' }] })
		const loaded = await loadWorld(saveWorld(world), { rules: { ...fixture, brains: [meleeBrain, given] } })
		const again = brainOf(loaded, ENEMY)!
		expect(again.save().areas!.waves).toEqual(memory)
	})

	it('play the same game twice, and on from a save, two melee computers sending waves', async () => {
		const game = { ...fixture, brains: [meleeBrain] }
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(96), rules: game, seed: 9, players })
			for (const [player, at] of [
				[PLAYER, { x: 24, z: 24 }],
				[ENEMY, { x: 70, z: 70 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				world.spawn('barracks', player, { x: at.x - 8, z: at.z + 8 })
				for (let i = 0; i < 5; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				world.player(player).resources.gold = 1500
			}
			const list: AttackWave[] = [{ group: { soldier: 3 }, gatherFor: 5, repeat: true, after: 20 }]
			world.computers.seat(ENEMY, { enemyBases: [{ x: 24, z: 24 }], settings: { waves: { waves: list } }, brain: meleeBrain })
			world.computers.seat(PLAYER, { enemyBases: [{ x: 70, z: 70 }], settings: { waves: { waves: list } }, brain: meleeBrain })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 2400, from: 900, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
