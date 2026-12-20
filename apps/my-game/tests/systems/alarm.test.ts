/** Alarm, tracks and dogs, tested with no page */
import { createMap, createWorldFromMap, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { alarmOf, barked, giveCone, leavesTracks, patrol, seen, TRACK_FADES } from '../../src/game/systems/alarm'
import { LAYER } from '../../src/ids'
import { ENEMY, PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Open ground with a bed of reeds at x 30–40, z 10–20, and a path along the south */
async function ground(): Promise<World> {
	const map = createMap({ width: 64, depth: 64, game: 'warden', name: 'Alarm test', players: 3 })
	map.cells = { [LAYER.reeds]: new Uint8Array(64 * 64) }
	for (let z = 10; z < 20; z++) for (let x = 30; x < 40; x++) map.cells[LAYER.reeds][z * 64 + x] = 1
	map.paths.push({
		id: 1,
		name: 'beat',
		points: [
			{ x: 5, z: 40 },
			{ x: 55, z: 40 }
		],
		width: 2
	})
	world = await createWorldFromMap({ map, rules, seed: 4 })
	return world
}

describe('patrols', () => {
	it('see an enemy in their cone, and the alarm rises; not one behind them', async () => {
		await ground()
		const watcher = world.spawn(UNIT.legionary, ENEMY, { x: 20, z: 40 })
		watcher.facing = 0
		giveCone(watcher, 9)
		const said: number[] = []
		world.events.on(seen, ({ who }) => said.push(who))
		const behind = world.spawn(UNIT.kinsman, PLAYER, { x: 20, z: 34 })
		run(world, 1)
		expect(said).not.toContain(behind.id)
		const before = world.spawn(UNIT.kinsman, PLAYER, { x: 20, z: 46 })
		run(world, 1)
		expect(said).toContain(before.id)
		expect(alarmOf(world)).toBeGreaterThan(0)
	})

	it('walk a path of the map and back', async () => {
		await ground()
		const watcher = world.spawn(UNIT.legionary, ENEMY, { x: 5, z: 40 })
		patrol(world, [watcher], 'beat')
		run(world, 25)
		expect(watcher.pos.x).toBeGreaterThan(30)
	})
})

describe('the reeds and the dogs', () => {
	it('hide an agent in the reeds from those outside, until a dog comes near and barks', async () => {
		await ground()
		const agent = world.spawn(UNIT.agent, ENEMY, { x: 35, z: 15 })
		const team = world.player(PLAYER).team
		const warden = world.spawn(UNIT.warden, PLAYER, { x: 35, z: 26 })
		run(world, 1)
		expect(world.isVisibleTo(agent, team)).toBe(false)
		const barks: number[] = []
		world.events.on(barked, ({ who }) => barks.push(who))
		world.spawn(UNIT.dog, PLAYER, { x: 35, z: 23 })
		run(world, 1)
		expect(barks).toContain(agent.id)
		expect(world.isVisibleTo(agent, team)).toBe(true)
		void warden
	})
})

describe('tracks', () => {
	it('mark where one who leaves them walks, and fade', async () => {
		await ground()
		const agent = world.spawn(UNIT.agent, ENEMY, { x: 10, z: 50 })
		agent.set(leavesTracks, true)
		world.issue({ type: 'order', player: ENEMY, entities: [agent.id], order: { type: 'move', point: { x: 20, z: 50 } } })
		run(world, 3)
		const marked = () => [...(world.terrain.cells[LAYER.tracks] ?? [])].filter((value) => value > 0).length
		expect(marked()).toBeGreaterThan(3)
		// gone from there: what he left fades
		world.kill(agent, undefined, false, 'removed')
		run(world, TRACK_FADES + 3)
		expect(marked()).toBe(0)
	})
})
