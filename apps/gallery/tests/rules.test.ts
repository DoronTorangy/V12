/** The game, tested with no page: a world steps here as it does in a page (`@v12-engine/engine/testing`) */
import { createWorldFromMap } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { game, UNIT } from '../src/game'

describe('the game', () => {
	it('gives each player with a start a scout, at it', async () => {
		const map = await game.loadMap()
		const world = await createWorldFromMap({ map, rules: game.toRules(), seed: 1 })
		await game.toStart()?.(world, { map })
		const scouts = [...world.units.values()].filter((entity) => entity.def.id === UNIT.scout)
		expect(scouts).toHaveLength(map.players.length)
		expect(scouts[0].pos.x).toBeCloseTo(map.players[0].start!.x)
		world.dispose()
		// the largest map of all, every model on it: read within a second here, several on a slow machine
	}, 30_000)

	it('sends a scout where it is ordered', async () => {
		const world = await testWorld(game)
		const scout = world.spawn(UNIT.scout, 1, { x: 10, z: 10 })
		order(world, [scout], { type: 'move', point: { x: 30, z: 10 } })
		run(world, 20, () => scout.pos.x > 29)
		expect(scout.pos.x).toBeGreaterThan(29)
		world.dispose()
	})
})
