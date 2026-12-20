/**
 * Walls (master plan OH9, `wallsPack`): a line of pieces along a drag (`wallLine`), each piece's shape and facing from
 * the pieces of its family beside it (its look), changed as pieces come and go (`wallJoined`), and a builder laying a
 * line with its orders (`buildLineCommand`); a gate in it its owner opens and shuts for everyone (`wallGateCommand`)
 */
import { describe, expect, it } from 'vitest'
import {
	buildLineCommand,
	dist,
	type Rules,
	loadWorld,
	saveWorld,
	setWallGate,
	type UnitTypeDef,
	wallGate,
	wallGateChanged,
	wallGateCommand,
	wallJoined,
	wallLine,
	wallShapeOf,
	type World,
	wallsPack
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

const wall: UnitTypeDef = {
	id: 'wall',
	name: 'Wall',
	kind: 'building',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 300 },
	sight: 1,
	buildTime: 1,
	cost: { gold: 5 },
	wall: { family: 'stone' }
} as UnitTypeDef
const gate = { ...wall, id: 'gate', name: 'Gate', footprint: { w: 3, d: 3 }, radius: 1.5, wall: { family: 'stone', gate: true } } as UnitTypeDef
const peasant: UnitTypeDef = {
	id: 'peasant',
	name: 'Peasant',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 100, moveSpeed: 5 },
	sight: 8,
	builds: ['wall']
}
const game: Rules = {
	id: 'walls',
	name: 'Walls',
	units: [wall, gate, peasant],
	resources: [{ id: 'gold', name: 'Gold' }],
	packs: [wallsPack()]
} as Rules

describe('walls', () => {
	it('lay along a drag: the longer way first, a cell each, ends to ends', () => {
		expect(wallLine({ x: 2.2, z: 3.9 }, { x: 5.1, z: 4.2 }).map(({ x, z }) => [x, z])).toEqual([
			[2.5, 3.5],
			[3.5, 3.5],
			[4.5, 3.5],
			[5.5, 3.5],
			[5.5, 4.5]
		])
		expect(wallLine({ x: 1, z: 1 }, { x: 1, z: 1 })).toHaveLength(1)
	})

	it('have their shape from the sides they have a piece on', () => {
		expect(wallShapeOf([false, false, false, false]).shape).toBe('single')
		expect(wallShapeOf([true, false, false, false])).toEqual({ shape: 'end', facing: 0 })
		expect(wallShapeOf([true, false, true, false])).toEqual({ shape: 'straight', facing: 0 })
		expect(wallShapeOf([false, true, false, true])).toEqual({ shape: 'straight', facing: Math.PI / 2 })
		expect(wallShapeOf([true, true, false, false]).shape).toBe('corner')
		expect(wallShapeOf([true, true, true, false]).shape).toBe('tee')
		expect(wallShapeOf([true, true, true, true]).shape).toBe('cross')
	})

	it('join as pieces are put down, and part again as one is taken away, saying so', async () => {
		const world = await testWorld(game)
		const joined: string[] = []
		world.events.on(wallJoined, (event) => joined.push(`${event.entity}:${event.shape}`))
		const pieces = wallLine({ x: 10, z: 10 }, { x: 13, z: 11 }).map((cell) => world.spawn('wall', 1, cell))
		expect(pieces.map((piece) => piece.look)).toEqual(['end', 'straight', 'straight', 'corner', 'end'])
		expect(pieces[1].facing).toBe(0)
		expect(pieces[4].facing).toBe(-Math.PI / 2)
		expect(joined.length).toBeGreaterThan(0)
		// one taken out of the middle: the two beside it become ends, each facing what it has left
		world.kill(pieces[2])
		run(world, 0.2)
		expect(pieces[1].look).toBe('end')
		expect(pieces[1].facing).toBe(Math.PI)
		expect(pieces[3].look).toBe('end')
		expect(pieces[3].facing).toBe(Math.PI / 2)
		world.dispose()
	})

	it('are laid along a drag by a builder, each piece an order of its queue', async () => {
		const world = await testWorld(game)
		world.player(1).resources.gold = 1000
		const worker = world.spawn('peasant', 1, { x: 6, z: 6 })
		world.issue({ ...buildLineCommand.make({ entities: [worker.id], unitType: 'wall', from: { x: 10, z: 10 }, to: { x: 13, z: 10 } }), player: 1 })
		run(world, 0.1)
		expect(worker.orders.map((order) => [order.type, order.init.point?.x, order.init.point?.z])).toEqual([
			['build', 10.5, 10.5],
			['build', 11.5, 10.5],
			['build', 12.5, 10.5],
			['build', 13.5, 10.5]
		])
		run(world, 30, () => worker.orders.length === 0)
		const built = [...world.entities.values()].filter((entity) => entity.def.id === 'wall')
		expect(built).toHaveLength(4)
		expect(built.map((piece) => piece.look).sort()).toEqual(['end', 'end', 'straight', 'straight'])
		world.dispose()
	})

	it('have gates their owner opens and shuts for everyone: open, in nobody’s way, through a save too', async () => {
		const world = await testWorld(game)
		// a gatehouse of 3 by 3 in a line of pieces, which join with it by its footprint
		const [left, door, right] = [10.5, 13.5, 16.5].map((x, i) => world.spawn(i === 1 ? 'gate' : 'wall', 1, { x, z: 10.5 }))
		const ends = [11.5, 15.5].map((x) => world.spawn('wall', 1, { x, z: 10.5 }))
		// a gate turns with its line, and is put up shut
		expect(door.get(wallGate)).toEqual({ open: false })
		expect(door.look).toBe('shut')
		expect(door.facing).toBe(0)
		expect(ends.map((piece) => piece.look)).toEqual(['straight', 'straight'])
		expect([left.look, right.look]).toEqual(['end', 'end'])
		const opened: boolean[] = []
		world.events.on(wallGateChanged, (event) => opened.push(event.open))
		// the middle of the gate: a walker is put beside it while shut, and stands in it while open
		const through = (on: World) => {
			const closest = on.nav.closestPoint({ x: 13.5, z: 10.5 }, 3)
			return !!closest && dist(closest, { x: 13.5, z: 10.5 }) < 0.05
		}
		expect(through(world)).toBe(false)
		// somebody else's command does nothing; its owner's opens it
		world.issue({ ...wallGateCommand.make({ entity: door.id, open: true }), player: 2 })
		run(world, 0.1)
		expect(door.get(wallGate)?.open).toBe(false)
		world.issue({ ...wallGateCommand.make({ entity: door.id, open: true }), player: 1 })
		run(world, 0.1)
		expect(door.get(wallGate)?.open).toBe(true)
		expect(door.look).toBe('open')
		expect(opened).toEqual([true])
		expect(through(world)).toBe(true)
		// kept open through a save: in nobody's way after the load
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.get(door.id)?.get(wallGate)).toEqual({ open: true })
		expect(through(loaded)).toBe(true)
		// shut again: in the way again
		expect(setWallGate(loaded, loaded.get(door.id)!, false)).toBe(true)
		run(loaded, 0.1) // the ground about it made again on the next tick
		expect(through(loaded)).toBe(false)
		// a piece that is no gate is not opened
		expect(setWallGate(world, left, true)).toBe(false)
		loaded.dispose()
		world.dispose()
	})
})
