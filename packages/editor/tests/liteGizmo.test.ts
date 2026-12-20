/** The handles on a selection on the renderer of our own: where a ray of the view meets one, and how far a drag has gone (`lite/gizmoMaths.ts`) */
import { describe, expect, it } from 'vitest'
import {
	alongLine,
	angleAbout,
	axisOf,
	axisScale,
	dragValue,
	evenScale,
	fromPoint,
	handleAt,
	handlesOf,
	onPlane,
	type Ray,
	RING,
	sizeAt,
	snapped,
	turnBetween
} from '#editor/lite/gizmoMaths'

/** A ray from a point towards another */
const rayTo = (from: [number, number, number], to: [number, number, number]): Ray => {
	const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
	const length = Math.hypot(d[0], d[1], d[2])
	return { origin: { x: from[0], y: from[1], z: from[2] }, direction: { x: d[0] / length, y: d[1] / length, z: d[2] / length } }
}
const pose = { x: 10, y: 2, z: 20, yaw: 0 }
const eye: [number, number, number] = [10, 30, -5]

describe('the axes of the handles', () => {
	it('are the map’s where nothing is turned, and turn about the vertical as a facing does: +z towards +x', () => {
		expect(axisOf('x')).toEqual([1, 0, -0])
		expect(axisOf('z')).toEqual([0, 0, 1])
		const z = axisOf('z', Math.PI / 2)
		expect(z[0]).toBeCloseTo(1)
		expect(z[2]).toBeCloseTo(0)
		const x = axisOf('x', Math.PI / 2)
		expect(x[0]).toBeCloseTo(0)
		expect(x[2]).toBeCloseTo(-1)
		expect(axisOf('y', 1.2)).toEqual([0, 1, 0])
	})

	it('are as long on the screen wherever they stand: a share of how far the eye is', () => {
		expect(sizeAt(pose, { x: 10, y: 2, z: 0 })).toBeCloseTo(20 * 0.16)
		expect(sizeAt(pose, { x: 10, y: 2, z: -20 })).toBeCloseTo(40 * 0.16)
	})
})

describe('a ray and a line', () => {
	it('gives how far along the line its nearest point to the ray is', () => {
		// a ray straight down onto the x axis through the pose, 3 along it
		const hit = alongLine(rayTo([13, 30, 20], [13, 2, 20]), [10, 2, 20], [1, 0, 0])!
		expect(hit.line).toBeCloseTo(3)
		expect(hit.ray).toBeCloseTo(28)
	})

	it('gives nothing where the ray runs alongside the line', () => {
		expect(alongLine(rayTo([0, 5, 20], [50, 5, 20]), [10, 2, 20], [1, 0, 0])).toBeUndefined()
	})

	it('passes a point by so far', () => {
		const near = fromPoint(rayTo([0, 10, 0], [10, 10, 0]), [5, 13, 4])
		expect(near.away).toBeCloseTo(5)
		expect(near.ray).toBeCloseTo(5)
	})

	it('meets a plane in front of it, and none behind it or along it', () => {
		expect(onPlane(rayTo([3, 10, 4], [3, 0, 4]), [0, 2, 0], [0, 1, 0])).toEqual([3, 2, 4])
		expect(onPlane(rayTo([3, 10, 4], [3, 20, 4]), [0, 2, 0], [0, 1, 0])).toBeUndefined()
		expect(onPlane(rayTo([3, 10, 4], [9, 10, 4]), [0, 2, 0], [0, 1, 0])).toBeUndefined()
	})
})

describe('the handle under the pointer', () => {
	const size = sizeAt(pose, { x: eye[0], y: eye[1], z: eye[2] })

	it('is the arrow the ray passes nearest, and none where it passes them all by', () => {
		expect(handleAt(rayTo(eye, [pose.x + size * 0.7, pose.y, pose.z]), pose, 'move', false, size)).toBe('move:x')
		expect(handleAt(rayTo(eye, [pose.x, pose.y, pose.z + size * 0.7]), pose, 'move', false, size)).toBe('move:z')
		expect(handleAt(rayTo(eye, [pose.x + size * 0.7, pose.y, pose.z + size * 0.7]), pose, 'move', false, size)).toBeUndefined()
		// past its tip
		expect(handleAt(rayTo(eye, [pose.x + size * 1.4, pose.y, pose.z]), pose, 'move', false, size)).toBeUndefined()
	})

	it('has the arrow up only for what has a third dimension', () => {
		const up = rayTo([pose.x, pose.y + size * 0.6, pose.z - 30], [pose.x, pose.y + size * 0.6, pose.z])
		expect(handleAt(up, pose, 'move', false, size)).toBeUndefined()
		expect(handleAt(up, pose, 'move', true, size)).toBe('move:y')
		expect(handlesOf('turn', false)).toEqual(['turn:y'])
		expect(handlesOf('size', true)).toEqual(['size', 'size:x', 'size:y', 'size:z'])
	})

	it('is the ring where the ray meets its plane at its radius', () => {
		const on = rayTo(eye, [pose.x + size * RING, pose.y, pose.z])
		expect(handleAt(on, pose, 'turn', false, size)).toBe('turn:y')
		expect(handleAt(rayTo(eye, [pose.x + size * 0.3, pose.y, pose.z]), pose, 'turn', false, size)).toBeUndefined()
	})

	it('is the cube in the middle, and an axis’s cube at its end', () => {
		expect(handleAt(rayTo(eye, [pose.x, pose.y, pose.z]), pose, 'size', false, size)).toBe('size')
		expect(handleAt(rayTo(eye, [pose.x + size, pose.y, pose.z]), pose, 'size', true, size)).toBe('size:x')
		expect(handleAt(rayTo(eye, [pose.x + size, pose.y, pose.z]), pose, 'size', false, size)).toBeUndefined()
	})

	it('follows the handles turned about the vertical', () => {
		const turned = { ...pose, yaw: Math.PI / 2 }
		// x turned to point along -z
		expect(handleAt(rayTo(eye, [pose.x, pose.y, pose.z - size * 0.7]), turned, 'move', false, size)).toBe('move:x')
	})
})

describe('a drag of a handle', () => {
	it('goes as far along an arrow as the pointer’s ray does', () => {
		const from = dragValue('move:x', rayTo(eye, [pose.x + 1, pose.y, pose.z]), pose)!
		const to = dragValue('move:x', rayTo(eye, [pose.x + 4.5, pose.y, pose.z]), pose)!
		expect(to - from).toBeCloseTo(3.5)
	})

	it('goes round a ring by the angle of where the ray meets its plane, the way a facing turns', () => {
		const a = angleAbout(rayTo(eye, [pose.x, pose.y, pose.z + 3]), [pose.x, pose.y, pose.z], 'y')!
		const b = angleAbout(rayTo(eye, [pose.x + 3, pose.y, pose.z]), [pose.x, pose.y, pose.z], 'y')!
		expect(a).toBeCloseTo(0)
		expect(turnBetween(a, b)).toBeCloseTo(Math.PI / 2)
		expect(dragValue('turn:y', rayTo(eye, [pose.x + 3, pose.y, pose.z]), pose)).toBeCloseTo(Math.PI / 2)
	})

	it('turns the short way round', () => {
		expect(turnBetween(3, -3)).toBeCloseTo(Math.PI * 2 - 6)
		expect(turnBetween(-3, 3)).toBeCloseTo(6 - Math.PI * 2)
		expect(turnBetween(0.2, 0.5)).toBeCloseTo(0.3)
	})

	it('steps where it is told to, and resizes never to nothing', () => {
		expect(snapped(1.3, 0.5)).toBe(1.5)
		expect(snapped(1.3, 0)).toBe(1.3)
		expect(evenScale(75, 0)).toBeCloseTo(1.5)
		expect(evenScale(0, 75)).toBeCloseTo(0.5)
		expect(evenScale(-900, 0)).toBe(0.05)
		expect(axisScale(2, 3)).toBeCloseTo(1.5)
		expect(axisScale(2, -1)).toBe(0.05)
		expect(dragValue('size', rayTo(eye, [pose.x, pose.y, pose.z]), pose)).toBeUndefined()
	})
})
