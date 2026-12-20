/** II.7 Harvest, tested with no page: the harvest in, the bell, the riders, Tomas's door, the hall held */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { HARVEST, harvestCarry, HARVEST_NAMES, harvestState } from '../src/game/missions/b2/harvest'
import { phaseOf } from '../src/game/systems/phases'
import { CINE, OBJ, RES } from '../src/ids'
import { mapNamed } from '../src/maps'
import { PLAYER } from '../src/rules'
import { ended, mission, play, problemsOf, status } from './mission'

const MAP = 'b2-07-harvest'
let world: World
afterEach(() => world?.dispose())

describe('II.7 Harvest', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name)
		])
		for (const name of HARVEST_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('rings the bell when the Grain is in, holds the hall through the riders, loses Tomas at his door, and carries it', async () => {
		const was = { ...HARVEST }
		Object.assign(HARVEST, { wrenAt: 4, leavesAt: 8, phase1: 60, tomasAt: 20, tarinAt: 30, brannocGoes: 40, riders: 60, over: 60, shipSails: 25 })
		try {
			world = await mission(MAP)
			ended(world, CINE['b2.harvest.intro'])
			play(world, 5)
			ended(world, CINE['b2.harvest.wren'])
			world.player(PLAYER).resources[RES.grain] = HARVEST.grain
			play(world, 6)
			ended(world, CINE['b2.harvest.leaving'])
			play(world, 3, () => world.state(harvestState).phase === 'riders')
			expect(world.named('edrin')).toBeUndefined()
			ended(world, CINE['b2.harvest.bell'])
			play(world, 2)
			expect(phaseOf(world)).toBe(2)
			expect(status(world, OBJ['warden.b2.harvest.grain'])).toBe('done')
			play(world, 25, () => world.state(harvestState).said.includes('tomasDoor'))
			ended(world, CINE['b2.harvest.tomas'])
			play(world, 1)
			expect(world.named('tomas')?.alive ?? false).toBe(false)
			expect(world.named('granary')?.alive ?? false).toBe(false)
			play(world, 80, () => world.state(harvestState).phase === 'outro' && world.state(harvestState).said.includes('brannocGoes'))
			ended(world, CINE['b2.harvest.outro'])
			play(world, 1)
			expect(status(world, OBJ['warden.b2.harvest.hall'])).toBe('done')
			const carried = harvestCarry(world)
			expect(carried).toMatchObject({ harvest: HARVEST.grain, tomas: 'dead' })
			expect(carried.inLight).toBeGreaterThan(0)
			expect(carried.taken).toBeGreaterThanOrEqual(0)
		} finally {
			Object.assign(HARVEST, was)
		}
	}, 300_000)
})
