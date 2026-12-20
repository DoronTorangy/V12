/**
 * A wave of melee's: four footmen and two riflemen trained exactly so, gathered at its rally and sent (AI plan D2). The
 * rest of waves is the engine's, on its fixture game (`packages/engine/tests/aiWaves.test.ts`); this one stays on melee
 * because on the fixture the waves train two archers more than the group wants (R8's report)
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createWorld, type World } from '@v12-engine/engine'
import { type AiOptions, type Brain, defineBrain, meleeBrain, squads, waves } from '@v12-engine/engine/ai'
import { melee } from '#example/games/melee/index'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER, run } from './helpers'

const colour = (r: number, g: number, b: number) => [r, g, b] as [number, number, number]
const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: colour(1, 1, 0), neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: colour(0, 0, 1), resources: { gold: 500, lumber: 500 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: colour(1, 0, 0), resources: { gold: 5000, lumber: 3000 } }
]

/** A base of the computer's at (100, 100) with what trains footmen and riflemen; the player's hall far off */
async function worldOf(): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(128), rules: { ...melee, brains: [meleeBrain, given] }, seed: 5, players })
	world.spawn('townhall', ENEMY, { x: 100, z: 100 })
	world.spawn('goldmine', NEUTRAL, { x: 112, z: 100 })
	world.spawn('barracks', ENEMY, { x: 92, z: 108 })
	world.spawn('blacksmith', ENEMY, { x: 108, z: 110 })
	for (let i = 0; i < 4; i++) world.spawn('farm', ENEMY, { x: 112 + (i % 2) * 4, z: 88 + Math.floor(i / 2) * 4 })
	for (let i = 0; i < 5; i++) world.spawn('peasant', ENEMY, { x: 102 + i * 1.3, z: 105 })
	world.spawn('townhall', PLAYER, { x: 20, z: 20 })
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

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)
const sent = (ai: Brain, n: number) => lines(ai).some((line) => line.startsWith(`sends wave ${n}:`))
const soldiers = (world: World) => {
	const counts: Record<string, number> = {}
	for (const each of world.entities.values()) {
		if (each.owner !== ENEMY || !each.alive || each.def.kind !== 'unit' || each.def.hero || each.def.id === 'peasant') continue
		counts[each.def.id] = (counts[each.def.id] ?? 0) + 1
	}
	return counts
}

describe('waves', () => {
	it('train a group of four footmen and two riflemen exactly so, gather at the rally, and go', async () => {
		const world = await worldOf()
		const ai = seat(world, {
			settings: {
				waves: {
					groups: [{ id: 'first', units: { footman: 4, rifleman: 2 } }],
					waves: [{ group: 'first', rally: { x: 90, z: 90 }, gatherFor: 10, target: { x: 24, z: 24 } }]
				}
			}
		})
		run(world, 180, () => sent(ai, 1))
		expect(sent(ai, 1)).toBe(true)
		// exactly that, and nothing else of the army
		expect(soldiers(world)).toEqual({ footman: 4, rifleman: 2 })
		expect(lines(ai).find((line) => line.startsWith('sends wave 1:'))).toBe(
			'sends wave 1: 4 footman, 2 rifleman, gathering at (90, 90) for 10 s, then at (24, 24)'
		)
		const squad = ai.squads.named('wave 1')!
		expect(squad.length).toBe(6)
		expect(squad.current).toMatchObject({ kind: 'gather', data: { at: { x: 90, z: 90 }, seconds: 10 } })
		// at the rally, then on to the target
		run(world, 30, () => squad.current?.kind === 'attack')
		expect(squad.current).toMatchObject({ kind: 'attack', data: { at: { x: 24, z: 24 } } })
		expect(ai.report().waves).toMatchObject({ index: 1, sent: [{ index: 0, squad: 'wave 1', size: 6, at: [24, 24] }] })
		// the melee player's own attack stood aside
		expect(lines(ai).some((line) => /^sends wave \d+ of/.test(line))).toBe(false)
	}, 60_000)
})
