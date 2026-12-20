/** The model stage (`lite/modelStage.ts`): its bone's turns, and the degrees the Animation panel writes (`keyframes.ts`) */
import { describe, expect, it } from 'vitest'
import { degreesOf, rotationOf } from '#editor/editor/keyframes'
import type { Axis } from '#editor/lite/gizmoMaths'
import { quaternionOf, times3, timesQuaternion, turnMatrix } from '#editor/lite/modelStage'

/** A vector turned by a quaternion (x, y, z, w) */
function rotate(q: readonly number[], v: readonly number[]): number[] {
	const [x, y, z, w] = q
	const [vx, vy, vz] = v
	// t = 2 q×v, v' = v + w t + q×t
	const tx = 2 * (y * vz - z * vy)
	const ty = 2 * (z * vx - x * vz)
	const tz = 2 * (x * vy - y * vx)
	return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)]
}

const apply = (m: number[], v: number[]) => [0, 1, 2].map((row) => m[row] * v[0] + m[3 + row] * v[1] + m[6 + row] * v[2])

describe('a bone turned by a ring', () => {
	it('turns a point the way the ring’s angle grows', () => {
		for (const axis of ['x', 'y', 'z'] as Axis[]) {
			const point = axis === 'y' ? [0.3, 0, 0.8] : axis === 'x' ? [0, 0.6, 0.2] : [0.7, 0.1, 0]
			const turned = apply(turnMatrix(axis, 0.4), point)
			// (the angle about the axis as `gizmoMaths.angleAbout` counts it)
			const angleOf = (p: number[]) =>
				axis === 'y' ? Math.atan2(p[0], p[2]) : axis === 'x' ? Math.atan2(p[2], p[1]) : Math.atan2(p[1], p[0])
			expect(angleOf(turned) - angleOf(point)).toBeCloseTo(0.4, 6)
		}
	})

	it('a turn’s matrix and its quaternion turn alike', () => {
		const m = times3(turnMatrix('x', 0.3), turnMatrix('y', -1.1))
		const byQ = rotate(quaternionOf(m), [0.2, -0.7, 0.5])
		const byM = apply(m, [0.2, -0.7, 0.5])
		byQ.forEach((value, i) => expect(value).toBeCloseTo(byM[i], 5))
	})

	it('quaternions multiply as turns compose: the right one first', () => {
		const a = quaternionOf(turnMatrix('x', 0.7))
		const b = quaternionOf(times3(turnMatrix('y', -0.9), turnMatrix('z', 0.4)))
		const v = [0.3, -0.4, 0.9]
		const both = rotate(timesQuaternion(a, b), v)
		const inTurn = rotate(a, rotate(b, v))
		both.forEach((value, i) => expect(value).toBeCloseTo(inTurn[i], 6))
	})
})

describe('the degrees of a bone’s turn', () => {
	it('read off a quaternion and written back give the same turn', () => {
		for (const m of [times3(turnMatrix('x', 0.3), turnMatrix('y', -0.2)), times3(turnMatrix('z', 1.1), turnMatrix('x', -2.4)), turnMatrix('y', 0.05)]) {
			const q = quaternionOf(m)
			const back = rotationOf(degreesOf(q))
			const v = [0.5, 0.2, -0.8]
			// (degrees rounded to a hundredth)
			rotate(back, v).forEach((value, i) => expect(value).toBeCloseTo(rotate(q, v)[i], 3))
		}
		degreesOf([0, 0, 0, 1]).forEach((value) => expect(value).toBeCloseTo(0, 9))
		rotationOf([0, 0, 0]).forEach((value, i) => expect(value).toBeCloseTo([0, 0, 0, 1][i], 9))
	})
})
