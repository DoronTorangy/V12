/** II.3 The Third Ship, tested with no page: the Resolve at the quay, boarded, and the Ivory's crew */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { THIRDSHIP, thirdshipCarry, THIRDSHIP_NAMES, thirdshipState } from '../src/game/missions/b2/thirdship'
import { ledgerOf } from '../src/game/systems/ledger'
import { aground } from '../src/game/systems/naval'
import { aboard } from '../src/game/systems/return'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, status } from './mission'

const MAP = 'b2-03-thirdship'
let world: World
afterEach(() => world?.dispose())

const resolve = () => world.get(world.state(thirdshipState).resolve!)!

describe('II.3 The Third Ship', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name),
			...map.paths.map((each) => each.name)
		])
		for (const name of THIRDSHIP_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('is won with the Resolve at the quay, her people landed, Caddoc among them; what landed carried', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.thirdship.intro'])
		play(world, 1)
		world.place(resolve(), world.map.point('quay'))
		play(world, 3, () => world.state(thirdshipState).phase === 'landed')
		expect(world.state(thirdshipState).phase).toBe('landed')
		play(world, 2)
		ended(world, CINE['b2.thirdship.outro'])
		play(world, 1)
		for (const id of [OBJ['warden.b2.thirdship.resolve'], OBJ['warden.b2.thirdship.aboard']]) expect(status(world, id), id).toBe('done')
		expect(thirdshipCarry(world).resolve).toBe(200)
		expect([...world.entities.values()].some((each) => each.alive && each.def.id === UNIT.caddoc && each.owner === PLAYER)).toBe(true)
	}, 60_000)

	it('loses forty to each boarding, and is failed boarded under a hundred', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.thirdship.intro'])
		play(world, 1)
		// the Resolve hove to, the player's; a galley along her side
		const ship = resolve()
		world.setState(thirdshipState, { ...world.state(thirdshipState), phase: 'hail' })
		world.setOwner(ship, PLAYER)
		world.issue({ type: 'order', player: PLAYER, entities: [ship.id], order: { type: 'stop' } } as never)
		world.spawn(UNIT.galley, ENEMY, { x: ship.pos.x + 6.5, z: ship.pos.z })
		play(world, 8, () => (ship.get(aboard) ?? 0) < 200)
		expect(ship.get(aboard)).toBe(160)
		play(world, 8)
		expect(ship.get(aboard)).toBeLessThan(100)
		expect(status(world, OBJ['warden.b2.thirdship.aboard'])).toBe('failed')
	}, 60_000)

	it('runs the Ivory aground, and the Reach’s boats beside her take her crew off, spared', async () => {
		const was = THIRDSHIP.ivoryAt
		THIRDSHIP.ivoryAt = 3
		try {
			world = await mission(MAP)
		} finally {
			THIRDSHIP.ivoryAt = was
		}
		ended(world, CINE['b2.thirdship.intro'])
		play(world, 4)
		const ivory = world.named('ivory')!
		expect(ivory.get(aground)).toBeDefined()
		const spared = ledgerOf(world).spared
		world.spawn(UNIT.rowboat, PLAYER, { x: ivory.pos.x, z: ivory.pos.z - 5.5 })
		play(world, 6)
		expect(world.state(thirdshipState).ivoryCrew).toBe(true)
		expect(ledgerOf(world).spared).toBe(spared + 20)
		expect(status(world, OBJ['warden.b2.thirdship.ivory'])).toBe('done')
	}, 60_000)
})
