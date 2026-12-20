/**
 * Arranging (master plan FC3): things turned toward or away from a point, along a path, spread evenly along a line
 * or round a circle, lifted doodads put back on the ground, copies across the map's symmetry, a turn and a size of
 * their own at random; each one step to undo
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

const game: Rules = {
	id: 'arrange-test',
	name: 'Arrange',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)
const fresh = () => new MapEditor(createMap({ width: 40, depth: 40, tileset: [] }), registry)
/** A facing as the map keeps it: round the circle, to a hundredth */
const turn = (radians: number) => Math.round((((radians % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100) / 100

describe('arranging', () => {
	it('turns things toward a point, or away from it, as one step', () => {
		const editor = fresh()
		const a = editor.objects.place('footman', 1, { x: 10, z: 10 })!
		const b = editor.objects.place('footman', 1, { x: 20, z: 10 })!
		const oak = editor.markers.addDoodad('trees/oak.glb', { x: 15, z: 5 })!
		const point = editor.markers.addPoint({ x: 2, z: 2 }, 0, 'Spot')!
		const steps = editor.steps.undo.length
		// toward (15, 20): a looks right and up, b left and up, the oak straight up, the point too
		expect(editor.batch.faceToward({ objects: [a.id, b.id], doodads: [oak.id], points: [point.id] }, { x: 15, z: 20 })).toBe(4)
		const object = (id: number) => editor.map.objects.find((each) => each.id === id)!
		expect(turn(object(a.id).facing)).toBe(turn(Math.atan2(5, 10)))
		expect(turn(object(b.id).facing)).toBe(turn(Math.atan2(-5, 10)))
		expect(turn(editor.map.doodads[0].yaw)).toBe(0)
		expect(turn(editor.map.points[0].facing)).toBe(turn(Math.atan2(13, 18)))
		expect(editor.steps.undo.length).toBe(steps + 1)
		editor.undo()
		expect(object(a.id).facing).toBe(0)
		// away: the other way round
		editor.batch.faceToward({ objects: [a.id] }, { x: 15, z: 20 }, true)
		expect(turn(object(a.id).facing)).toBe(turn(Math.atan2(5, 10) + Math.PI))
	})

	it('turns things along a path, each the way it goes nearest them', () => {
		const editor = fresh()
		const road = editor.markers.addPath(
			[
				{ x: 5, z: 5 },
				{ x: 25, z: 5 },
				{ x: 25, z: 25 }
			],
			'Road'
		)!
		const a = editor.objects.place('footman', 1, { x: 10, z: 7 })!
		const b = editor.objects.place('footman', 1, { x: 23, z: 20 })!
		expect(editor.batch.faceAlong({ objects: [a.id, b.id] }, road.id)).toBe(2)
		const object = (id: number) => editor.map.objects.find((each) => each.id === id)!
		// along the first leg, +x; along the second, +z
		expect(turn(object(a.id).facing)).toBe(turn(Math.PI / 2))
		expect(turn(object(b.id).facing)).toBe(0)
		expect(editor.batch.faceAlong({ objects: [a.id] }, 999)).toBe(0)
	})

	it('spreads things evenly along the line between the two farthest apart, and round a circle', () => {
		const editor = fresh()
		const ids = [
			{ x: 10, z: 10 },
			{ x: 11, z: 10.5 },
			{ x: 17, z: 10 },
			{ x: 30, z: 10 }
		].map((at) => editor.objects.place('footman', 1, at)!.id)
		expect(editor.batch.spreadAlong({ objects: ids }, 'line')).toBe(4)
		const xs = () => ids.map((id) => editor.map.objects.find((each) => each.id === id)!).map((object) => [object.x, object.z])
		expect(xs()).toEqual([
			[10, 10],
			[16.67, 10],
			[23.33, 10],
			[30, 10]
		])
		editor.undo()
		expect(xs()[1]).toEqual([11, 10.5])
		// round a circle: all as far from the middle, evenly round it, in the order they lay round it
		const circle = fresh()
		const round = [
			{ x: 20, z: 24 },
			{ x: 23, z: 20 },
			{ x: 20, z: 15 },
			{ x: 16, z: 20 }
		].map((at) => circle.objects.place('footman', 1, at)!.id)
		expect(circle.batch.spreadAlong({ objects: round }, 'circle')).toBe(4)
		const placed = round.map((id) => circle.map.objects.find((each) => each.id === id)!)
		const cx = placed.reduce((sum, object) => sum + object.x, 0) / 4
		const cz = placed.reduce((sum, object) => sum + object.z, 0) / 4
		const radii = placed.map((object) => Math.hypot(object.x - cx, object.z - cz))
		expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.05)
		const angles = placed.map((object) => Math.atan2(object.x - cx, object.z - cz)).sort((a, b) => a - b)
		for (let i = 1; i < angles.length; i++) expect(angles[i] - angles[i - 1]).toBeCloseTo(Math.PI / 2, 1)
		expect(fresh().batch.spreadAlong({ objects: [] }, 'line')).toBe(0)
	})

	it('puts lifted doodads back on the ground, and mirrors a selection across the map’s symmetry', () => {
		const editor = fresh()
		const high = editor.markers.addDoodad('trees/oak.glb', { x: 10, z: 10 }, { y: 2, yaw: 0.5 })!
		const low = editor.markers.addDoodad('trees/oak.glb', { x: 12, z: 10 })!
		expect(editor.batch.snapToGround({ doodads: [high.id, low.id] })).toBe(1)
		expect(editor.map.doodads.find((doodad) => doodad.id === high.id)?.y).toBeUndefined()
		expect(editor.batch.snapToGround({ doodads: [high.id, low.id] })).toBe(0)

		// no symmetry: nothing; mirrored on x: a copy of each across the middle, facing as it would there
		const footman = editor.objects.place('footman', 1, { x: 10, z: 20 }, 0.5)!
		footman.name = 'Aldric'
		footman.health = 0.5
		const camp = editor.objects.addCamp({ x: 8, z: 30 }, ['footman'])!
		const point = editor.markers.addPoint({ x: 6, z: 6 }, 1, 'Gate')!
		const ids = { objects: [footman.id], camps: [camp.id], points: [point.id], doodads: [high.id] }
		expect(editor.batch.mirrorSelection(ids)).toBe(0)
		editor.symmetry = 'x'
		const before = {
			objects: editor.map.objects.length,
			camps: editor.map.camps.length,
			points: editor.map.points.length,
			doodads: editor.map.doodads.length
		}
		expect(editor.batch.mirrorSelection(ids)).toBe(4)
		expect(editor.map.objects.length).toBe(before.objects + 1)
		const copy = editor.map.objects.at(-1)!
		expect([copy.x, copy.z, copy.owner, copy.health, copy.name]).toEqual([30, 20, 1, 0.5, undefined])
		expect(turn(copy.facing)).toBe(turn(-0.5))
		expect(editor.map.camps.at(-1)).toMatchObject({ x: 32, z: 30, units: ['footman'] })
		expect(editor.map.points.at(-1)).toMatchObject({ x: 34, z: 6 })
		expect(editor.map.points.at(-1)?.name).not.toBe('Gate')
		expect(editor.map.doodads.at(-1)).toMatchObject({ x: 30, z: 10, model: 'trees/oak.glb' })
		expect(turn(editor.map.doodads.at(-1)!.yaw)).toBe(turn(-0.5))
		editor.undo()
		expect(editor.map.objects.length).toBe(before.objects)
		expect(editor.map.doodads.length).toBe(before.doodads)
	})

	it('flips things in place as the symmetry mirrors them, their middle kept, as one step (EQ17)', () => {
		const editor = fresh()
		const a = editor.objects.place('footman', 1, { x: 10, z: 10 }, 0.5)!
		const b = editor.objects.place('footman', 1, { x: 14, z: 12 })!
		const oak = editor.markers.addDoodad('trees/oak.glb', { x: 12, z: 20 })!
		const ids = { objects: [a.id, b.id], doodads: [oak.id] }
		const object = (id: number) => editor.map.objects.find((each) => each.id === id)!
		const facingA = object(a.id).facing
		// no symmetry: across x, about their middle (x 12)
		expect(editor.batch.flipInPlace(ids)).toBe(3)
		expect([object(a.id).x, object(a.id).z]).toEqual([14, 10])
		expect([object(b.id).x, object(b.id).z]).toEqual([10, 12])
		expect(editor.map.doodads[0]).toMatchObject({ x: 12, z: 20 })
		expect(turn(object(a.id).facing)).toBe(turn(-facingA))
		expect(editor.steps.undo[0]).toBe('Flip 3 things in place')
		editor.undo()
		expect([object(a.id).x, object(b.id).x]).toEqual([10, 14])
		// the map's symmetry across z: z mirrored about their middle (z 14)
		editor.symmetry = 'z'
		editor.batch.flipInPlace(ids)
		expect([object(a.id).x, object(a.id).z]).toEqual([10, 18])
		expect(editor.map.doodads[0]).toMatchObject({ x: 12, z: 8 })
		expect(turn(object(a.id).facing)).toBe(turn(Math.PI - facingA))
		expect(editor.batch.flipInPlace({})).toBe(0)
	})

	it('gives things a turn and a size of their own at random, within the range, as one step', () => {
		const editor = fresh()
		const a = editor.objects.place('footman', 1, { x: 10, z: 10 })!
		const oak = editor.markers.addDoodad('trees/oak.glb', { x: 12, z: 10 })!
		// a random that climbs: 0.25, 0.5, 0.75, 1, 0.25...
		let n = 0
		const random = () => (++n % 4) / 4 || 1
		expect(editor.batch.randomise({ objects: [a.id], doodads: [oak.id] }, { turn: Math.PI, size: 0.2 }, random)).toBe(2)
		const object = editor.map.objects.find((each) => each.id === a.id)!
		expect(Math.abs(((object.facing + Math.PI) % (Math.PI * 2)) - Math.PI)).toBeLessThanOrEqual(Math.PI + 1e-9)
		expect(object.scale).toBeGreaterThanOrEqual(0.8)
		expect(object.scale).toBeLessThanOrEqual(1.2)
		expect(object.scale).not.toBe(1)
		const doodad = editor.map.doodads.find((each) => each.id === oak.id)!
		expect(doodad.scale[0]).not.toBe(1)
		expect(doodad.scale[0]).toBeGreaterThanOrEqual(0.8)
		expect(editor.batch.randomise({ objects: [a.id] }, {})).toBe(0)
		editor.undo()
		expect(editor.map.objects.find((each) => each.id === a.id)!.scale).toBe(1)
	})
	it("draws its chances from the document's seeded Rng: the same seed randomises the same way again (D24)", () => {
		const turned = () => {
			const editor = fresh()
			editor.seed(7)
			const a = editor.objects.place('footman', 1, { x: 10, z: 10 })!
			const oak = editor.markers.addDoodad('trees/oak.glb', { x: 12, z: 10 })!
			editor.batch.randomise({ objects: [a.id], doodads: [oak.id] }, { turn: Math.PI, size: 0.2 })
			return [editor.map.objects[0].facing, editor.map.objects[0].scale, editor.map.doodads[0].yaw, editor.map.doodads[0].scale[0]]
		}
		const first = turned()
		expect(turned()).toEqual(first)
		expect(first[0]).not.toBe(0)
	})
})
