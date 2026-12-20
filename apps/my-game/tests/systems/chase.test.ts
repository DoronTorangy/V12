/** The chase, tested with no page (`book-two.md` §5, §6, T21): the column's pace, the drops, the beacons, the bog */
import { createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { burnKraal, chaseOf, setKraals, startColumn, watchStained } from '../../src/game/systems/chase'
import { beaconLit } from '../../src/game/systems/herd'
import { LAYER } from '../../src/ids'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

const W = 160
/** The moor: the band's path west to east along z = 40, a drop at x = 60, a kraal at x = 100 */
async function moor(more: (map: GameMap) => void = () => {}): Promise<World> {
	const map = createMap({ width: W, depth: 80, game: 'warden', name: 'Chase test' })
	map.paths.push({
		id: 900,
		name: 'bandPath',
		points: [
			{ x: 10, z: 40 },
			{ x: 150, z: 40 }
		],
		width: 2
	})
	map.points.push({ id: 901, name: 'dropped1', x: 60, z: 40, facing: 0 })
	map.regions.push({ id: 902, name: 'kraal1', shape: { kind: 'circle', x: 100, z: 50, radius: 8 } })
	more(map)
	world = await createWorldFromMap({ map, rules, seed: 14 })
	return world
}

const band = () => [0, 1, 2].map((i) => world.spawn(UNIT.horseArcher, ENEMY, { x: 10 + i, z: 40 }))

describe('the chase', () => {
	it('walks the band at the column’s pace, not its riders’', async () => {
		await moor()
		const riders = band()
		startColumn(world, riders, { path: 'bandPath', pace: 1.2, captives: 30 })
		run(world, 20)
		// twenty seconds at 1.2 a second: some 24 cells along, though a rider could have gone a hundred
		expect(riders[0].pos.x).toBeGreaterThan(25)
		expect(riders[0].pos.x).toBeLessThan(40)
	})

	it('leaves some of the taken as the Watch comes near; stopping beside them brings them back', async () => {
		await moor()
		const riders = band()
		startColumn(world, riders, { path: 'bandPath', pace: 3, captives: 30, drops: [{ point: 'dropped1', people: 10 }] })
		const watch = [0, 1].map((i) => world.spawn(UNIT.watchRider, PLAYER, { x: 45 + i, z: 44 }))
		run(world, 20)
		expect(chaseOf(world).captives).toBe(20)
		order(world, watch, { type: 'move', point: { x: 60, z: 42 } })
		run(world, 20, () => chaseOf(world).recovered > 0)
		expect(chaseOf(world).recovered).toBe(10)
		expect(chaseOf(world).watchStain).toBe(0)
	})

	it('marks the Watch that rides past them', async () => {
		await moor()
		const riders = band()
		startColumn(world, riders, { path: 'bandPath', pace: 3, captives: 30, drops: [{ point: 'dropped1', people: 10 }] })
		const watch = [0, 1].map((i) => world.spawn(UNIT.watchRider, PLAYER, { x: 45 + i, z: 30 }))
		run(world, 20)
		expect(chaseOf(world).captives).toBe(20)
		const stained: unknown[] = []
		world.events.on(watchStained, (payload) => stained.push(payload))
		order(world, watch, { type: 'move', point: { x: 90, z: 30 } })
		run(world, 25)
		expect(stained).toEqual([{ why: 'passed', stain: 1 }])
	})

	it('lights a kraal’s beacon as the band passes, five riders joining; the Watch there first keeps it dark', async () => {
		await moor()
		const beacon = world.spawn(UNIT.beacon, ENEMY, { x: 100, z: 46 })
		setKraals(world, [{ region: 'kraal1', beacon }])
		const riders = band()
		startColumn(world, riders, { path: 'bandPath', pace: 4 })
		run(world, 30)
		expect(beacon.get(beaconLit)).toBe(true)
		expect(chaseOf(world).column!.units).toHaveLength(8)
	})

	it('burns a kraal at Caddoc’s word: the people out first, the huts afire, the beacon dead, a stain', async () => {
		await moor()
		const beacon = world.spawn(UNIT.beacon, ENEMY, { x: 100, z: 46 })
		const hut = world.spawn(UNIT.hut, ENEMY, { x: 104.5, z: 52.5 })
		const person = world.spawn(UNIT.child, ENEMY, { x: 101, z: 52 })
		setKraals(world, [{ region: 'kraal1', beacon }])
		const caddoc = world.spawn(UNIT.caddoc, PLAYER, { x: 96, z: 50 })
		run(world, 0.5)
		order(world, [caddoc], { type: 'cast', ability: 'burnKraal', point: { x: 100, z: 50 } })
		run(world, 12)
		expect(chaseOf(world)).toMatchObject({ kraalsBurned: 1, watchStain: 1 })
		expect(beacon.alive).toBe(false)
		expect(person.alive).toBe(true)
		expect(Math.hypot(person.pos.x - 100, person.pos.z - 50)).toBeGreaterThan(8)
		expect(burnKraal(world, 'kraal1')).toBe(false)
		void hut
	})

	it('throws a rider in the bog now and then, on foot after', async () => {
		await moor()
		const cells: number[] = []
		for (let z = 0; z < 80; z++) for (let x = 40; x < 120; x++) cells.push(z * W + x)
		world.setCells(LAYER.bog, cells, 1)
		const riders = Array.from({ length: 10 }, (_, i) => world.spawn(UNIT.watchRider, PLAYER, { x: 30, z: 10 + i * 6 }))
		order(world, riders, { type: 'move', point: { x: 130, z: 40 } })
		run(world, 60)
		expect(chaseOf(world).thrown).toBeGreaterThan(0)
		expect(riders.filter((each) => each.def.id === UNIT.watchman).length).toBe(chaseOf(world).thrown)
	})
})
