/**
 * Areas and regions of any shape (`AreaShape` `polygon`): its corners round a middle of its own, in when a line from
 * the point crosses its edges an odd number of times (a concave one too); its box, its area, its cells, moved and sized
 * whole; and a unit walking into one is heard as into any other
 */
import { enteredArea } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type AreaShape,
	cellsIn,
	createWorld,
	defineListener,
	type Rules,
	inShape,
	shapeArea,
	shapeAt,
	shapeBounds,
	shapeReach
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

/** An L, its middle at 10,10: its notch to the upper right */
const L: AreaShape = {
	kind: 'polygon',
	x: 10,
	z: 10,
	points: [
		{ x: -4, z: -4 },
		{ x: 4, z: -4 },
		{ x: 4, z: 0 },
		{ x: 0, z: 0 },
		{ x: 0, z: 4 },
		{ x: -4, z: 4 }
	]
}

describe('a polygon', () => {
	it('has in it what is inside its corners, and not its notch', () => {
		expect(inShape(L, { x: 8, z: 8 })).toBe(true)
		expect(inShape(L, { x: 12, z: 8 })).toBe(true)
		expect(inShape(L, { x: 8, z: 12 })).toBe(true)
		// the notch, and outside
		expect(inShape(L, { x: 12, z: 12 })).toBe(false)
		expect(inShape(L, { x: 20, z: 10 })).toBe(false)
	})

	it('has a box, an area, a reach and its cells', () => {
		expect(shapeBounds(L)).toEqual({ x0: 6, z0: 6, x1: 14, z1: 14 })
		expect(shapeArea(L)).toBe(48)
		expect(shapeReach(L)).toBeCloseTo(Math.hypot(4, 4), 5)
		expect(cellsIn({ width: 32, depth: 32 }, L)).toHaveLength(48)
	})

	it('is moved and sized whole, by its middle', () => {
		const moved = shapeAt(L, { x: 30, z: 20 }, 2) as Extract<AreaShape, { kind: 'polygon' }>
		expect(moved.x).toBe(30)
		expect(moved.points[0]).toEqual({ x: -8, z: -8 })
		expect(inShape(moved, { x: 24, z: 14 })).toBe(true)
		expect(inShape(moved, { x: 34, z: 24 })).toBe(false)
	})
})

describe('an area of a polygon', () => {
	it('hears a unit walk into it as any other area', async () => {
		const game: Rules = {
			...fixtureGame(),
			id: 'polygon-areas',
			areas: [{ id: 'test.l', shape: L }],
			listeners: [defineListener({ event: enteredArea, id: 'test.in', run: (_world, { area }) => void entered.push(area) })]
		}
		const entered: string[] = []
		const world = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players: [{ id: 1, name: 'P', team: 1, color: [0, 0, 1] }] })
		const unit = world.spawn('soldier', 1, { x: 20, z: 8 })
		order(world, [unit], { type: 'move', point: { x: 8, z: 8 } })
		run(world, 8, () => entered.length > 0)
		expect(entered).toEqual(['test.l'])
		expect(world.areas.inside('test.l')).toContain(unit)
	})
})
