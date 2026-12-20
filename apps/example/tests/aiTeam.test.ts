/**
 * Team play on melee's rules: a game played twice and from a save by two allied computers against a third. The rest of
 * team play is the engine's, on its fixture game (`packages/engine/tests/aiTeam.test.ts`); this one stays on melee
 * because on the fixture a game loaded from a save goes another way (its barracks both trains and researches, and the
 * build plan's wants come back in another order: R8's report)
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type World } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { checkDeterminism } from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER } from './helpers'

/** A third player, on the enemy's team */
const ALLY = 3

const colour = (r: number, g: number, b: number) => [r, g, b] as [number, number, number]
const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: colour(1, 1, 0), neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: colour(0, 0, 1), resources: { gold: 0, lumber: 0 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: colour(1, 0, 0), resources: { gold: 0, lumber: 0 } },
	{ id: ALLY, name: 'Ally', team: 2, color: colour(0, 1, 0), resources: { gold: 0, lumber: 0 } }
]

function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'footman'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

describe('team play', () => {
	it('plays the same game twice, and on from a save, two allied computers together against a third', async () => {
		const game = { ...melee, maxPlayers: 4, brains: [meleeBrain] }
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(128), rules: game, seed: 9, players })
			for (const [player, at] of [
				[PLAYER, { x: 20, z: 64 }],
				[ENEMY, { x: 100, z: 100 }],
				[ALLY, { x: 100, z: 28 }]
			] as const) {
				world.spawn('townhall', player, at)
				world.spawn('goldmine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 4; i++) world.spawn('peasant', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				row(world, player, 4, { x: at.x - 6, z: at.z + 8 })
				world.player(player).resources.gold = 300
			}
			world.computers.seat(PLAYER, { enemyBases: [{ x: 100, z: 100 }], settings: { army: { firstAttack: 20, waveSize: 4 } }, brain: meleeBrain })
			world.computers.seat(ENEMY, {
				enemyBases: [{ x: 20, z: 64 }],
				settings: { army: { firstAttack: 10, waveSize: 4 }, team: { together: true, say: true, lines: { attacking: 'now' } } },
				brain: meleeBrain
			})
			world.computers.seat(ALLY, {
				enemyBases: [{ x: 20, z: 64 }],
				settings: { army: { firstAttack: 25, waveSize: 4 }, team: { together: true } },
				brain: meleeBrain
			})
			return world
		}
		expect(await checkDeterminism(make, { ticks: 1500, from: 450, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
