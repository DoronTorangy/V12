/**
 * The kit's `drop` task: a squad carried across water by its transports and let out on the land nearest where it was
 * sent, then its next task there; lost with no transport to carry it
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createMap, createWorldFromMap, type Rules, type UnitTypeDef, WATER_DEEP, type World } from '@v12-engine/engine'
import { type Brain, defineBrain, squads } from '@v12-engine/engine/ai'
import { fixtureGame, run } from '@v12-engine/engine/testing'

const fixture = fixtureGame()
const boat: UnitTypeDef = {
	id: 'boat',
	name: 'Boat',
	kind: 'unit',
	radius: 0.9,
	naval: true,
	transport: { capacity: 4 },
	stats: { health: 300, moveSpeed: 6 },
	sight: 8
}
const squadsOnly = defineBrain({ id: 'test.drops', modules: [squads()] })
const game: Rules = { ...fixture, units: [...fixture.units, boat], brains: [squadsOnly], ai: {} }
const ME = 1

/** A river across the map: x 24..40 deep water, land either side */
async function river(): Promise<World> {
	const map = createMap({ width: 64, depth: 48, players: 2 })
	for (let z = 0; z < 48; z++) for (let x = 24; x < 40; x++) map.water[z * 64 + x] = WATER_DEEP
	return createWorldFromMap({ map, rules: game, seed: 1 })
}

function seat(world: World): Brain {
	const system = world.computers.seat(ME, { every: 0.5, brain: squadsOnly }) as ComputerSystem<Brain>
	run(world, 1)
	return system.computer
}

describe('a drop', () => {
	it('carries the squad across the water and lets it out on the land nearest where it was sent, then goes on', async () => {
		const world = await river()
		const ship = world.spawn('boat', ME, { x: 25.5, z: 24 })
		const soldiers = [0, 1, 2].map((i) => world.spawn('soldier', ME, { x: 20, z: 21 + i * 2 }))
		const ai = seat(world)
		const squad = ai.squads
			.make(
				'raid',
				soldiers.map((each) => each.id)
			)
			.drop({ x: 48, z: 24 }, [ship.id], { then: { kind: 'move', data: { at: { x: 50, z: 24 } } } })
		expect(squad.current).toMatchObject({ kind: 'drop', phase: 'boarding' })
		let landed = false
		for (let i = 0; i < 90 && !landed; i++) {
			run(world, 1)
			landed = soldiers.every((soldier) => !soldier.hidden && soldier.pos.x > 40)
		}
		expect(landed).toBe(true)
		run(world, 2)
		expect(squad.current?.kind).toBe('move')
	})

	it('is lost with no transport left to carry it', async () => {
		const world = await river()
		const ship = world.spawn('boat', ME, { x: 25.5, z: 24 })
		const soldier = world.spawn('soldier', ME, { x: 20, z: 24 })
		const ai = seat(world)
		// sunk before the squad is sent: nothing to get into
		world.kill(ship)
		run(world, 1)
		const squad = ai.squads.make('raid', [soldier.id]).drop({ x: 48, z: 24 }, [ship.id])
		run(world, 2)
		expect(squad.current?.done ?? squad.data.task?.done).toBe('lost')
	})
})
