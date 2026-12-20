/** Phases and abduction, tested with no page (`book-two.md` §5, T19) */
import { createMap, createWorldFromMap, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { carrying, outsideTheLight, peopleInLight, setAbductors, takenOf } from '../../src/game/systems/abduct'
import { lightHearth } from '../../src/game/systems/hearth'
import { ledgerOf } from '../../src/game/systems/ledger'
import { inPhaseFor, phaseOf, toPhase } from '../../src/game/systems/phases'
import { OBJ } from '../../src/ids'
import { status } from '../../src/look/status'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

async function reach(): Promise<World> {
	const map = createMap({ width: 96, depth: 96, game: 'warden', name: 'Harvest test' })
	world = await createWorldFromMap({ map, rules, seed: 12 })
	lightHearth(world, PLAYER, { x: 48, z: 48 })
	return world
}

describe('phases', () => {
	it('end the first half’s objectives as said, give the second’s, and put the phase on the HUD', async () => {
		await reach()
		const grain = { id: OBJ['warden.b2.harvest.grain'], text: 'b2.harvest.obj.grain' } as never
		const hall = { id: OBJ['warden.b2.harvest.hall'], text: 'b2.harvest.obj.hall' } as never
		toPhase(world, 1, { name: 'b2.harvest.phase.1', give: [grain] })
		expect(phaseOf(world)).toBe(1)
		run(world, 3)
		expect(inPhaseFor(world)).toBeCloseTo(3, 0)
		toPhase(world, 2, { name: 'b2.harvest.phase.2', end: [{ id: OBJ['warden.b2.harvest.grain'], how: 'done' }], give: [hall] })
		const objectives = world.objectives.of(PLAYER)
		expect(objectives.find((each) => each.id === OBJ['warden.b2.harvest.grain'])?.status).toBe('done')
		expect(objectives.find((each) => each.id === OBJ['warden.b2.harvest.hall'])?.status).toBe('open')
		expect(status(rules.report!(world, PLAYER))[0].text).toBe('Phase 2: The riders')
	})
})

describe('abduction', () => {
	it('takes the Reach’s people outside the light after two seconds beside them, and never inside it', async () => {
		await reach()
		setAbductors(world, [UNIT.horseArcher])
		const outside = world.spawn(UNIT.civilian, PLAYER, { x: 80, z: 80 })
		const inside = world.spawn(UNIT.kinsman, PLAYER, { x: 50, z: 48 })
		expect(outsideTheLight(world, outside.pos)).toBe(true)
		expect(outsideTheLight(world, inside.pos)).toBe(false)
		const rider = world.spawn(UNIT.horseArcher, ENEMY, { x: 81, z: 80 })
		const other = world.spawn(UNIT.horseArcher, ENEMY, { x: 51, z: 48 })
		run(world, 1)
		expect(outside.alive).toBe(true)
		run(world, 2)
		expect(outside.alive).toBe(false)
		expect(rider.get(carrying)).toEqual({ type: UNIT.civilian, people: 20 })
		expect(takenOf(world).taken).toBe(20)
		expect(inside.alive).toBe(true)
		expect(other.get(carrying)).toBeUndefined()
		// taken is not dead: the Ledger does not write them
		expect(ledgerOf(world).named).toBe(0)
	})

	it('drops them where a carrying rider falls, the Reach’s again', async () => {
		await reach()
		setAbductors(world, [UNIT.horseArcher])
		world.spawn(UNIT.kinsman, PLAYER, { x: 80, z: 80 })
		const rider = world.spawn(UNIT.horseArcher, ENEMY, { x: 81, z: 80 })
		run(world, 3)
		expect(takenOf(world).taken).toBe(1)
		world.kill(rider)
		run(world, 0.2)
		expect(takenOf(world)).toEqual({ taken: 0, recovered: 1 })
		expect([...world.units.values()].filter((each) => each.alive && each.def.id === UNIT.kinsman)).toHaveLength(1)
	})

	it('counts the people in the light as they stand', async () => {
		await reach()
		world.spawn(UNIT.civilian, PLAYER, { x: 50, z: 50 })
		world.spawn(UNIT.kinsman, PLAYER, { x: 46, z: 48 })
		world.spawn(UNIT.kinsman, PLAYER, { x: 90, z: 90 })
		expect(peopleInLight(world)).toBe(21)
	})
})
