/**
 * Two melee computers raiding each other, played twice and on from a save (AI plan C4): the economy's and the
 * defence's own cases are the engine's (`packages/engine/tests/aiEconomy.test.ts`, on its fixture game). This one stays
 * on melee: on the fixture a want the build plan drops after a load comes back with its saved order (its memory left
 * pending), so a game from a save ranks its wants apart from one that went on
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type World } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { checkDeterminism } from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER } from './helpers'

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold: 1000, lumber: 1000 } }
]

/** So many footmen for a player in rows of four from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn('footman', owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** Holds a player's units where they stand */
const hold = (world: World, owner: number, ids: number[]) => world.issue({ type: 'order', player: owner, entities: ids, order: { type: 'hold' } })

describe('the economy and the defence', () => {
	it.each([9, 1, 4])(
		'plays the same game twice, and on from a save, two melee computers raiding each other (seed %i)',
		async (seed) => {
			const game = { ...melee, brains: [meleeBrain] }
			const make = async () => {
				const world = await createWorld({ terrain: flatTerrain(96), rules: game, seed, players })
				for (const [player, at] of [
					[PLAYER, { x: 24, z: 24 }],
					[ENEMY, { x: 70, z: 70 }]
				] as const) {
					world.spawn('townhall', player, at)
					world.spawn('goldmine', NEUTRAL, { x: at.x + 12, z: at.z })
					for (let i = 0; i < 5; i++) world.spawn('peasant', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
					world.player(player).resources.gold = 500
				}
				// a raid each way early, so the defences answer and the workers run
				hold(world, ENEMY, row(world, ENEMY, 3, { x: 30, z: 36 }))
				hold(world, PLAYER, row(world, PLAYER, 3, { x: 76, z: 62 }))
				world.computers.seat(ENEMY, {
					enemyBases: [{ x: 24, z: 24 }],
					settings: { army: { firstAttack: 60 }, defence: { quiet: 4 } },
					brain: meleeBrain
				})
				world.computers.seat(PLAYER, {
					enemyBases: [{ x: 70, z: 70 }],
					settings: { army: { firstAttack: 60 }, defence: { quiet: 4 } },
					brain: meleeBrain
				})
				return world
			}
			// two minutes, the raids and the defences answering them on both sides
			expect(await checkDeterminism(make, { ticks: 3600, from: 450, rules: game })).toEqual({ twice: null, fromSave: null })
		},
		120_000
	)
})
