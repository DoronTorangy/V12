/**
 * A unit's pools beside mana on the screen (E2E-PLAN AB14, the resources pack): its bars in the selection panel and the
 * hero panel (`poolBars`), and over it as its mana is (`defaultPlate`)
 */
import { describe, expect, it } from 'vitest'
import { changePool, LocalSession, resourcesPack, type Rules } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { GameState } from '#client/client/GameState'
import { poolBars } from '#client/client/pools'
import { UnitHudLayer } from '#client/client/game/unitHud'

const game: Rules = {
	id: 'pools',
	name: 'Pools',
	units: [
		{
			id: 'tinkerer',
			name: 'Tinkerer',
			kind: 'unit',
			radius: 0.5,
			stats: { health: 500, mana: 0, moveSpeed: 3 },
			sight: 10,
			pools: { heat: { name: 'Heat', color: '#ff6a00', max: 100, start: 0 }, ammo: { max: 4 } }
		}
	],
	abilities: [],
	packs: [resourcesPack()]
}

describe("a unit's pools on the screen", () => {
	it('are told to the screen and shown as bars: named, coloured, so much of so much', async () => {
		const world = await testWorld(game, { size: 32 })
		const tinkerer = world.spawn('tinkerer', 1, { x: 10, z: 10 })
		world.step()
		changePool(world, tinkerer, 'heat', 42.6)
		const session = new LocalSession(world, 1)
		const state = new GameState(world.registry, 1, 1)
		state.apply(session.snapshot())
		const seen = state.entities.get(tinkerer.id)!
		expect(poolBars(seen)).toEqual([
			{ id: 'heat', name: 'Heat', value: 42, max: 100, color: '#ff6a00' },
			{ id: 'ammo', name: 'ammo', value: 4, max: 4 }
		])
		// over it, selected: its health, then a bar a pool, as full as the pool
		const layer = new UnitHudLayer(state, world.terrain, () => 2, {})
		const plate = layer.defaultPlate(seen, true, false)!
		const bars = (plate.items.find((item) => !!item && typeof item === 'object' && 'column' in item) as { column: { bar: unknown; color?: string }[] }).column
		expect(bars.map((bar) => bar.color)).toEqual([undefined, '#ff6a00', '#e8a33c'])
		const heat = bars[1].bar as (entity: typeof seen) => number
		expect(heat(seen)).toBeCloseTo(0.42)
		// not selected and not hurt: no plate at all, as for mana
		expect(layer.defaultPlate(seen, false, false)).toBeNull()
		world.dispose()
	})
})
