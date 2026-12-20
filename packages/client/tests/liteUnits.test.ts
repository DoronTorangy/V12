/**
 * The units on the renderer (`lite/units`), where their logic is pure: the slots of a batch's copies, the solids a
 * unit's parts are made of (a unit across, lit as a solid of that shape is), a unit's and a part's matrix as the maths
 * compose a size, a turn (yaw, pitch, roll) and a place
 */
import { describe, expect, it } from 'vitest'
import { mat4, Quat, Vec3 } from '#client/lite/maths/index'
import { composeInto, partInto, underInto } from '#client/lite/units/place'
import { Slots } from '#client/lite/units/slots'
import { type Solid, solid } from '#client/lite/units/solids'

describe('the slots of a batch', () => {
	it('gives the next free place, and moves the last copy into a place let go of', () => {
		const slots = new Slots(4)
		const a = slots.add()
		const b = slots.add()
		const c = slots.add()
		expect([slots.at[a], slots.at[b], slots.at[c]]).toEqual([0, 1, 2])
		// the first let go of: the last moves into its place, and is told from where
		expect(slots.remove(a)).toBe(2)
		expect(slots.count).toBe(2)
		expect(slots.at[c]).toBe(0)
		expect(slots.at[b]).toBe(1)
		expect(slots.at[a]).toBe(-1)
		// the last let go of moves nothing
		expect(slots.remove(b)).toBe(-1)
		expect(slots.count).toBe(1)
		// let go of twice: nothing
		expect(slots.remove(b)).toBe(-1)
		expect(slots.count).toBe(1)
	})

	it('gives a handle let go of again, is full at its capacity, and is empty at a count of 0', () => {
		const slots = new Slots(2)
		const a = slots.add()
		const b = slots.add()
		expect(slots.full).toBe(true)
		expect(slots.add()).toBe(-1)
		slots.remove(a)
		slots.remove(b)
		expect(slots.count).toBe(0)
		const again = [slots.add(), slots.add()].sort()
		expect(again).toEqual([a, b].sort())
		expect(slots.count).toBe(2)
	})

	it('keeps every copy in the first `count` places through many comings and goings', () => {
		const slots = new Slots(64)
		const held = new Set<number>()
		let seed = 7
		const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
		for (let step = 0; step < 2000; step++) {
			if (held.size < 64 && (held.size === 0 || random() < 0.55)) held.add(slots.add())
			else {
				const handle = [...held][Math.floor(random() * held.size)]
				held.delete(handle)
				slots.remove(handle)
			}
			expect(slots.count).toBe(held.size)
		}
		const places = [...held].map((handle) => slots.at[handle]).sort((x, y) => x - y)
		expect(places).toEqual(places.map((_, i) => i))
		for (const handle of held) expect(slots.handle[slots.at[handle]]).toBe(handle)
	})

	it('grows with its copies where they were', () => {
		const slots = new Slots(2)
		const a = slots.add()
		const b = slots.add()
		const grown = slots.growTo(4)
		expect(grown.at[a]).toBe(0)
		expect(grown.at[b]).toBe(1)
		const c = grown.add()
		expect(grown.at[c]).toBe(2)
		expect(new Set([a, b, c]).size).toBe(3)
	})
})

/** How many of a solid's faces face where their normals do, less those that do not */
function facing({ positions: p, normals: n, indices }: Solid): number {
	let sum = 0
	for (let t = 0; t < indices.length; t += 3) {
		const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
		const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
		const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
		const x = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
		for (const at of [a, b, c]) sum += Math.sign(x[0] * n[at] + x[1] * n[at + 1] + x[2] * n[at + 2])
	}
	return sum
}
const boxOf = (positions: ArrayLike<number>): number[] => {
	const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
	for (let i = 0; i < positions.length; i++) {
		box[i % 3] = Math.min(box[i % 3], positions[i])
		box[3 + (i % 3)] = Math.max(box[3 + (i % 3)], positions[i])
	}
	return box
}
describe("the solids of a unit's parts", () => {
	it('are wound the way the renderer draws: (b - a) x (c - a) of every face away from its normals', () => {
		for (const kind of ['box', 'cylinder', 'cone', 'pyramid', 'sphere', 'ring'] as const) {
			const data = solid(kind)
			expect(facing(data), kind).toBe(-data.indices.length)
			for (let i = 0; i < data.normals.length; i += 3)
				expect(Math.hypot(data.normals[i], data.normals[i + 1], data.normals[i + 2]), kind).toBeCloseTo(1, 5)
		}
	})

	it('are a unit across, and lit as a solid of their shape is', () => {
		for (const kind of ['box', 'cylinder', 'cone', 'sphere'] as const) {
			// as high as a unit, and no wider (a round one's points on a circle a unit across)
			const box = boxOf(solid(kind).positions)
			expect(box[1], kind).toBeCloseTo(-0.5, 5)
			expect(box[4], kind).toBeCloseTo(0.5, 5)
			for (const i of [0, 2]) expect(box[i], kind).toBeGreaterThan(-0.5 - 1e-6)
			for (const i of [3, 5]) expect(box[i], kind).toBeLessThan(0.5 + 1e-6)
			for (const i of [0, 2, 3, 5]) expect(Math.abs(box[i]), kind).toBeGreaterThan(0.45)
		}
		// a sphere's normal is the way out from its middle; a cylinder's side's is level
		const sphere = solid('sphere')
		for (let i = 0; i < sphere.positions.length; i += 3) {
			const length = Math.hypot(sphere.positions[i], sphere.positions[i + 1], sphere.positions[i + 2])
			for (let k = 0; k < 3; k++) expect(sphere.normals[i + k]).toBeCloseTo(sphere.positions[i + k] / length, 4)
		}
		const cylinder = solid('cylinder')
		for (let i = 0; i < cylinder.normals.length; i += 3) {
			const level = Math.abs(cylinder.normals[i + 1]) < 1e-5
			const end = Math.abs(Math.abs(cylinder.normals[i + 1]) - 1) < 1e-5
			expect(level || end).toBe(true)
		}
	})

	it('the pyramid stands on a square a unit across, its faces flat', () => {
		const data = solid('pyramid')
		expect(boxOf(data.positions)).toEqual([-0.5, -0.5, -0.5, 0.5, 0.5, 0.5])
		expect(data.indices.length / 3).toBe(6)
		// a side leans out and up by half
		expect(data.normals[1]).toBeCloseTo(0.5 / Math.hypot(1, 0.5), 5)
	})
})

describe('the matrices of units and their parts', () => {
	const composed = (place: number[], turn: number[], size: number[]) =>
		mat4.compose(new Vec3(size[0], size[1], size[2]), Quat.RotationYawPitchRoll(turn[0], turn[1], turn[2]), new Vec3(place[0], place[1], place[2]))

	it("composes a unit's matrix as the maths compose a size, a turn and a place", () => {
		const cases: [number[], number[], number[]][] = [
			[[3, 1, -2], [0.7, 0, 0], [1, 1, 1]],
			[[3, 1, -2], [-2.1, 0, 0], [1.3, 0.4, 1.3]],
			[[10, 0.5, 4], [0.7, 0.3, -0.2], [1, 1, 1]],
			[[-4, 2, 9], [3.9, -0.6, 0.35], [0.8, 1.7, 0.6]]
		]
		for (const [place, turn, size] of cases) {
			const out = new Float32Array(16)
			composeInto(out, 0, place[0], place[1], place[2], turn[0], turn[1], turn[2], size[0], size[1], size[2])
			composed(place, turn, size).forEach((value, i) => expect(out[i]).toBeCloseTo(value, 5))
		}
	})

	it("puts a part on its unit as a copy of a solid under the unit's node", () => {
		const part = { shape: 'box' as const, size: [0.52, 0.1, 0.06] as [number, number, number], offset: [0, 0.85, 0.24] as [number, number, number], color: 'team' as const, turn: 0.4, tilt: 0.5 }
		const local = new Float32Array(16)
		partInto(local, 0, part)
		const theirs = composed(part.offset, [part.turn, part.tilt, 0], part.size)
		theirs.forEach((value, i) => expect(local[i]).toBeCloseTo(value, 5))
		const unit = new Float32Array(16)
		composeInto(unit, 0, 30, 2, 12, 1.1, 0.2, -0.1, 1.2, 1.2, 1.2)
		const out = new Float32Array(32)
		underInto(local, 0, unit, 0, out, 16)
		const world = mat4.multiply(theirs, composed([30, 2, 12], [1.1, 0.2, -0.1], [1.2, 1.2, 1.2]))
		world.forEach((value, i) => expect(out[16 + i]).toBeCloseTo(value, 4))
	})
})
