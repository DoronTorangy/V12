/**
 * A melee brain's think sliced over ticks (AI plan F2) played out in whole games of melee: the same game twice, and a
 * save taken in the middle of a sliced think. The budget's own cases are the engine's (`packages/engine/tests/
 * aiBudget.test.ts`, on its fixture game); these stay on melee, where the brain sliced keeps the churn check (on the
 * fixture it sends a worker putting up a tower to it again a second later)
 */
import { describe, expect, it } from 'vitest'
import {
	type ComputerSystem,
	createMap,
	createWorldFromMap,
	decodeSave,
	encodeSave,
	type GameMap,
	loadWorld,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { type Brain, meleeBrain, type ThinkBudgetOptions } from '@v12-engine/engine/ai'
import { checkComputerSave, checkDeterminism, recordDecisions, worldHash } from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { ENEMY, NEUTRAL, PLAYER } from './helpers'

/** The duel of two melee computers, as `aiTesting.test.ts` plays it, with a budget on each seat */
function duel(size = 64): GameMap {
	const map = createMap({ width: size, depth: size, game: melee.id })
	map.name = 'Duel'
	map.players = [
		{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1], start: { x: 12, z: size / 2 } },
		{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0], start: { x: size - 12, z: size / 2 } }
	]
	return map
}

async function duelOfComputers(budget: ThinkBudgetOptions | undefined, snapshot?: 'lean' | 'full', seed = 1): Promise<World> {
	const map = duel()
	// the same id for either picture: the id is in the world's state (`core.computers`), and the two games are compared by
	// hash. The game is melee itself where the melee brain plays as it is: a load (`checkDeterminism`) needs the same one
	const brain = snapshot ? meleeBrain.with({ id: 'test.melee', snapshot }) : meleeBrain
	const world = await createWorldFromMap({ map, rules: snapshot ? { ...melee, brains: [brain] } : melee, seed })
	for (const player of map.players) world.spawn('goldmine', NEUTRAL, { x: player.start!.x < 32 ? 3 : 61, z: 32 })
	for (const player of map.players) {
		const other = map.players.find((each) => each.id !== player.id)!
		world.computers.seat(player.id, { enemyBases: [other.start!], ...(budget && { budget }), settings: { army: { firstAttack: 60 } }, brain })
	}
	return world
}

describe('a think sliced over ticks', () => {
	const sliced: ThinkBudgetOptions = { modulesPerTick: 3, unitsPerTick: 6 }

	it('plays the same game twice, the melee brain sliced by modules and by units', async () => {
		expect(await checkDeterminism(() => duelOfComputers(sliced), { ticks: 3000, from: 300, rules: melee })).toEqual({ twice: null, fromSave: null })
	}, 120_000)

	it('is kept by a save taken in the middle of it, as passes, and the game loaded goes on as the saved one did', async () => {
		// into the game, to a tick with a think under way: the save keeps the think as its passes so far
		const saved = await duelOfComputers(sliced)
		const seated = saved.computers.get(ENEMY) as ComputerSystem<Brain>
		while (saved.tick < 1500 || !seated.computer.busy) saved.step()
		const memory = seated.computer.save()
		expect(memory.thinking?.passes?.length).toBeGreaterThan(0)
		expect(memory.thinking?.snapshot.tick).toBeLessThan(saved.tick)
		// loaded there: the brain goes on with the think, and the two games are one game from then on
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(saved))), { rules: melee })
		const again = loaded.computers.get(ENEMY) as ComputerSystem<Brain>
		expect(again.computer.busy).toBe(true)
		const before = recordDecisions(saved)
		const after = recordDecisions(loaded)
		for (let i = 0; i < 3000; i++) {
			saved.step()
			loaded.step()
		}
		before.stop()
		after.stop()
		expect(again.computer.busy).toBe(seated.computer.busy)
		expect(after.decisions.map((each) => each.line)).toEqual(before.decisions.map((each) => each.line))
		expect(before.decisions.length).toBeGreaterThan(0)
		expect(worldHash(loaded)).toBe(worldHash(saved))
		saved.dispose()
		loaded.dispose()
		// and from a save at any tick, the seventh invariant
		expect(await checkComputerSave(() => duelOfComputers(sliced), { from: 1500, ticks: 4500, rules: melee })).toBeNull()
	}, 120_000)
})
