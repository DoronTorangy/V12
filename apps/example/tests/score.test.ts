/**
 * Melee's score (`presetScore()`): in the sandbox's fight, the computer playing both sides for a few minutes, what
 * the engine counts adds up. What a side gathered, took as bounty and was given, less what it spent and gave, is what
 * its purse gained; what one side killed the other lost; what was produced is by unit type; the numbers survive a save
 * of melee's and come out the same in the same fight played twice
 */
import { describe, expect, it } from 'vitest'
import { loadWorld, saveWorld, scoreData, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { worldFingerprint } from '@v12-engine/engine/testing'
import { sandboxWorld } from '#example/scenes/sandboxWorld'
import { melee } from '#example/games/melee/index'

const PLAYER = 1
const ENEMY = 2

/** The sandbox with the computer on both sides, and each side's purse as it began */
async function fight(): Promise<{ world: World; purse: Record<number, Record<string, number>> }> {
	setDebugChecks(false)
	const { world } = await sandboxWorld(melee)
	world.computers.seat(ENEMY, { enemyBases: [{ x: 30, z: 30 }], settings: { army: { firstAttack: 60, waveSize: 4 } } })
	world.computers.seat(PLAYER, { enemyBases: [{ x: 98, z: 98 }], settings: { army: { firstAttack: 60, waveSize: 4 } } })
	const purse = { [PLAYER]: { ...world.player(PLAYER).resources }, [ENEMY]: { ...world.player(ENEMY).resources } }
	return { world, purse }
}

describe('melee’s score in a fight', () => {
	it('adds up: the purse, the kills against the losses, what was produced by type', async () => {
		const { world, purse } = await fight()
		for (let i = 0; i < 30 * 240; i++) world.step()
		const { score } = world
		for (const player of [PLAYER, ENEMY]) {
			expect(score.get(player, 'gathered.gold')).toBeGreaterThan(0)
			expect(score.get(player, 'spent.gold')).toBeGreaterThan(0)
			for (const kind of ['gold', 'lumber']) {
				const gained =
					score.get(player, `gathered.${kind}`) +
					(kind === 'gold' ? score.get(player, 'bounty') : 0) +
					(score.byType(player, 'tradedIn')[kind] ?? 0) -
					(score.byType(player, 'tradedOut')[kind] ?? 0) -
					score.get(player, `spent.${kind}`)
				expect(world.player(player).resources[kind] - purse[player][kind], `${kind} of player ${player}`).toBe(gained)
			}
		}
		const produced = score.get(ENEMY, 'unitsProduced')
		expect(produced).toBeGreaterThan(0)
		expect(Object.values(score.byType(ENEMY, 'unitsProduced')).reduce((a, b) => a + b, 0)).toBe(produced)
		// a unit of one side killed by the other was lost by it: what the other killed less the creeps it killed (the creeps
		// kill some of the side's too)
		expect(score.get(PLAYER, 'unitsLost')).toBeGreaterThanOrEqual(score.get(ENEMY, 'unitsKilled') - score.get(ENEMY, 'creepsKilled'))
		expect(score.get(PLAYER, 'army')).toBe(world.player(PLAYER).supplyUsed)
		expect(world.state(scoreData).ticks.length).toBeGreaterThan(20)
		world.dispose()
	}, 120_000)

	it('survives a save of melee’s, and comes out the same played twice', async () => {
		const a = await fight()
		const b = await fight()
		for (let i = 0; i < 30 * 90; i++) (a.world.step(), b.world.step())
		expect(a.world.state(scoreData)).toEqual(b.world.state(scoreData))
		expect(worldFingerprint(a.world)).toBe(worldFingerprint(b.world))
		const loaded = await loadWorld(JSON.parse(JSON.stringify(saveWorld(a.world))), { rules: melee })
		expect(loaded.state(scoreData)).toEqual(a.world.state(scoreData))
		a.world.dispose()
		b.world.dispose()
		loaded.dispose()
	}, 120_000)
})
