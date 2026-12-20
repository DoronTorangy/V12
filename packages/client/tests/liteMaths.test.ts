/**
 * The client's maths (`lite/maths`): `Vec3`, `Quat`, the matrices and the colours against the numbers they are known
 * to give for set inputs (`KNOWN`: worked out once, the left-handed conventions of the views and the models' files),
 * and against themselves (a matrix undone by its inverse, a turn taken apart and put together again); the matrices of
 * the renderer's own too (`@v12-engine/render`'s `math.ts`); and that what says it makes nothing writes where it is
 * told, the things read included
 */
import { Rng } from '@v12-engine/engine'
import { lookTo, multiply as renderMultiply, orthographic, perspective } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { mat4, Quat, rgb, Vec3 } from '#client/lite/maths/index'

const rng = new Rng(7)
const between = (low: number, high: number) => low + rng.next() * (high - low)
const ROUNDS = 40
/** Digits a matrix of floats is near to */
const NEAR = 4
const FLOAT = 1e-4

/** What set inputs give, worked out once: a size, a turn (yaw, pitch, roll) and a place, a point, a second turn */
const KNOWN = {
	'compose': [
		0.265893,
		1.277104,
		-0.740476,
		0,
		-0.383994,
		0.216668,
		0.235803,
		0,
		1.230889,
		0.59104,
		1.461363,
		0,
		3,
		-4,
		7,
		1
	],
	'multiply': [
		0.164701,
		1.489853,
		-0.05666,
		0,
		-0.40378,
		0.033495,
		-0.292984,
		0,
		-1.158947,
		0.189687,
		1.618908,
		0,
		-5.449342,
		-0.787773,
		6.348245,
		1
	],
	'invert': [
		0.118175,
		-1.535977,
		0.307722,
		0,
		0.567602,
		0.866674,
		0.14776,
		0,
		-0.329101,
		0.943214,
		0.365341,
		0,
		4.219588,
		1.472129,
		-2.889512,
		1
	],
	'determinant': 1.5,
	'transformCoordinates': [
		7.608448,
		0.110662,
		9.667334
	],
	'transformNormal': [
		4.608448,
		4.110662,
		2.667334
	],
	'rotateByQuaternion': [
		2.968846,
		2.15603,
		0.733136
	],
	'qa': [
		0.05754,
		0.36242,
		0.52917,
		0.765062
	],
	'qmul': [
		0.497973,
		-0.100122,
		0.495417,
		0.704671
	],
	'qeuler': [
		0.215672,
		-0.296892,
		0.52917,
		0.765062
	],
	'qaxis': [
		0.158979,
		0.317959,
		-0.158979,
		0.921061
	],
	'qslerp': [
		0.082713,
		0.077862,
		0.476326,
		0.8719
	],
	'qtoEuler': [
		-0.3,
		0.7,
		1.1
	],
	'rotationMatrix': [
		0.177262,
		0.851403,
		-0.493651,
		0,
		-0.767988,
		0.433337,
		0.471607,
		0,
		0.615445,
		0.29552,
		0.730682,
		0,
		0,
		0,
		0,
		1
	],
	'rotX': [
		1,
		0,
		0,
		0,
		0,
		0.955337,
		0.29552,
		0,
		0,
		-0.29552,
		0.955337,
		0,
		0,
		0,
		0,
		1
	],
	'rotY': [
		0.955337,
		0,
		-0.29552,
		0,
		0,
		1,
		0,
		0,
		0.29552,
		0,
		0.955337,
		0,
		0,
		0,
		0,
		1
	],
	'rotZ': [
		0.955337,
		0.29552,
		0,
		0,
		-0.29552,
		0.955337,
		0,
		0,
		0,
		0,
		1,
		0,
		0,
		0,
		0,
		1
	],
	'lookAt': [
		0.993151,
		0.077006,
		0.087875,
		0,
		0,
		0.752088,
		-0.659062,
		0,
		-0.116841,
		0.654548,
		0.746937,
		0,
		-21.031425,
		-17.557287,
		25.483736,
		1
	],
	'lookDown': [
		1,
		0,
		0,
		0,
		0,
		0,
		-1,
		0,
		0,
		1,
		0,
		0,
		-3,
		-5,
		40,
		1
	],
	'perspective': [
		1.330438,
		0,
		0,
		0,
		0,
		2.365222,
		0,
		0,
		0,
		0,
		1.002506,
		1,
		0,
		0,
		-1.002506,
		0
	],
	'ortho': [
		0.0625,
		0,
		0,
		0,
		0,
		0.111111,
		0,
		0,
		0,
		0,
		0.002506,
		0,
		0,
		0,
		-0.002506,
		1
	],
	'lerp': [
		0.31,
		0.41,
		0.75
	],
	'hex': '#1A80E6',
	'fromHex': [
		0.101961,
		0.168627,
		0.235294
	],
	'linear': [
		0.028991,
		0.217638,
		0.612066
	],
	'linearExact': [
		0.033105,
		0.214041,
		0.603827
	],
	'gamma': [
		0.481157,
		0.72974,
		0.903545
	],
	'gammaExact': [
		0.484535,
		0.735361,
		0.906333
	],
	'hsv': [
		210,
		0.75,
		0.8
	]
}
const S = [1.5, 0.5, 2] as const
const T = [3, -4, 7] as const
const YPR = [0.7, -0.3, 1.1] as const
const YPR2 = [-1.2, 0.4, 0.2] as const
const P = [2, -1, 3] as const

const vector = (reach = 50) => [between(-reach, reach), between(-reach, reach), between(-reach, reach)] as const
const turn = () => [between(-Math.PI, Math.PI), between(-1.5, 1.5), between(-Math.PI, Math.PI)] as const
const size = () => [between(0.2, 4), between(0.2, 4), between(0.2, 4)] as const

/** A matrix that sizes, turns and places */
function placed() {
	const s = size()
	const r = turn()
	const t = vector()
	return { ours: mat4.compose(new Vec3(...s), Quat.RotationYawPitchRoll(...r), new Vec3(...t)), s, r, t }
}

function near(ours: ArrayLike<number>, theirs: ArrayLike<number>, digits = NEAR) {
	expect(ours.length).toBe(theirs.length)
	for (let i = 0; i < theirs.length; i++) expect(ours[i], `float ${i}`).toBeCloseTo(theirs[i], digits)
}
const xyz = (v: { x: number; y: number; z: number }) => [v.x, v.y, v.z]
const xyzw = (q: { x: number; y: number; z: number; w: number }) => [q.x, q.y, q.z, q.w]

describe('Vec3', () => {
	it('adds, subtracts, scales and measures', () => {
		const a = new Vec3(1, 2, 3)
		const b = new Vec3(-2, 0.5, 4)
		expect(a.add(b).asArray()).toEqual([-1, 2.5, 7])
		expect(a.subtract(b).asArray()).toEqual([3, 1.5, -1])
		expect(a.scale(2).asArray()).toEqual([2, 4, 6])
		expect(a.multiply(b).asArray()).toEqual([-2, 1, 12])
		expect(a.negate().asArray()).toEqual([-1, -2, -3])
		expect(a.cross(b).asArray()).toEqual([6.5, -10, 4.5])
		expect(Vec3.Cross(a, b).asArray()).toEqual([6.5, -10, 4.5])
		expect(a.dot(b)).toBe(11)
		expect(Vec3.Dot(a, b)).toBe(11)
		expect(a.length()).toBeCloseTo(Math.sqrt(14), 9)
		expect(a.lengthSquared()).toBe(14)
		expect(Vec3.DistanceSquared(a, b)).toBe(9 + 2.25 + 1)
		expect(Vec3.Distance(a, b)).toBeCloseTo(Math.sqrt(12.25), 9)
		near(Vec3.Lerp(a, b, 0.3).asArray(), [0.1, 1.55, 3.3], 9)
		expect(Vec3.Minimize(a, b).asArray()).toEqual([-2, 0.5, 3])
		expect(Vec3.Maximize(a, b).asArray()).toEqual([1, 2, 4])
		expect(Vec3.Center(a, b).asArray()).toEqual([-0.5, 1.25, 3.5])
		near(Vec3.Normalize(a).asArray(), [1, 2, 3].map((n) => n / Math.sqrt(14)), 9)
		near(a.normalizeToRef(new Vec3()).asArray(), [1, 2, 3].map((n) => n / Math.sqrt(14)), 9)
		expect(a.clone().addInPlace(b).scaleInPlace(2).subtractInPlace(b).asArray()).toEqual([0, 4.5, 10])
		expect(a.clone().minimizeInPlace(b).asArray()).toEqual([-2, 0.5, 3])
		expect(a.clone().maximizeInPlace(b).asArray()).toEqual([1, 2, 4])
		expect(a.scaleAndAddToRef(2, b.clone()).asArray()).toEqual([0, 4.5, 10])
		for (let round = 0; round < ROUNDS; round++) {
			const v = new Vec3(...vector())
			expect(v.clone().normalize().length()).toBeCloseTo(1, 9)
			expect(Vec3.Dot(v.cross(new Vec3(1, 2, 3)), v)).toBeCloseTo(0, 6)
		}
	})

	it('has its named points and reads and writes arrays', () => {
		expect(Vec3.Zero().asArray()).toEqual([0, 0, 0])
		expect(Vec3.One().asArray()).toEqual([1, 1, 1])
		expect(Vec3.Up().asArray()).toEqual([0, 1, 0])
		expect(Vec3.Forward().asArray()).toEqual([0, 0, 1])
		expect(Vec3.Right().asArray()).toEqual([1, 0, 0])
		expect(Vec3.FromArray([9, 1, 2, 3], 1).asArray()).toEqual([1, 2, 3])
		expect(Vec3.FromArrayToRef([9, 1, 2, 3], 1, new Vec3()).asArray()).toEqual([1, 2, 3])
		const floats = new Float32Array(5)
		new Vec3(1, 2, 3).toArray(floats, 2)
		expect([...floats]).toEqual([0, 0, 1, 2, 3])
		expect(new Vec3().fromArray(floats, 2).asArray()).toEqual([1, 2, 3])
		expect(new Vec3(4, 5, 6).setAll(2).asArray()).toEqual([2, 2, 2])
		expect(new Vec3().copyFrom({ x: 1, y: 2, z: 3 }).equals(new Vec3(1, 2, 3))).toBe(true)
		expect(new Vec3(1, 2, 3).equalsWithEpsilon(new Vec3(1.0005, 2, 3))).toBe(true)
		expect(new Vec3(1, 2, 3).equalsWithEpsilon(new Vec3(1.01, 2, 3))).toBe(false)
		// a vector of no length stays as it is
		expect(new Vec3().normalize().asArray()).toEqual([0, 0, 0])
	})

	it('grows a box to hold a point', () => {
		const min = new Vec3(0, 0, 0)
		const max = new Vec3(1, 1, 1)
		Vec3.CheckExtends(new Vec3(-2, 0.5, 3), min, max)
		Vec3.CheckExtends(new Vec3(0.5, 4, -1), min, max)
		expect(min.asArray()).toEqual([-2, 0, -1])
		expect(max.asArray()).toEqual([1, 4, 3])
	})

	it('takes points and directions through a matrix', () => {
		const m = mat4.compose(new Vec3(...S), Quat.RotationYawPitchRoll(...YPR), new Vec3(...T))
		near(xyz(Vec3.TransformCoordinates(new Vec3(...P), m)), KNOWN.transformCoordinates)
		near(xyz(Vec3.TransformCoordinatesFromFloatsToRef(...P, m, new Vec3())), KNOWN.transformCoordinates)
		near(xyz(Vec3.TransformNormal(new Vec3(...P), m)), KNOWN.transformNormal)
		near(xyz(Vec3.TransformNormalFromFloatsToRef(...P, m, new Vec3())), KNOWN.transformNormal)
		// into the point itself
		const point = new Vec3(...P)
		Vec3.TransformCoordinatesToRef(point, m, point)
		near(xyz(point), KNOWN.transformCoordinates)
		const floats = new Float32Array(4)
		mat4.transformPointInto(m, ...P, floats, 1)
		near(floats.subarray(1), KNOWN.transformCoordinates)
		mat4.transformNormalInto(m, ...P, floats, 1)
		near(floats.subarray(1), KNOWN.transformNormal)
	})

	it('turns by a quaternion as its matrix turns', () => {
		near(xyz(new Vec3(...P).rotateByQuaternionToRef(Quat.RotationYawPitchRoll(...YPR), new Vec3())), KNOWN.rotateByQuaternion, 5)
		for (let round = 0; round < ROUNDS; round++) {
			const r = turn()
			const p = vector()
			const turned = Vec3.TransformCoordinates(new Vec3(...p), mat4.rotationYawPitchRollToRef(...r, new Float32Array(16)))
			near(xyz(new Vec3(...p).rotateByQuaternionToRef(Quat.RotationYawPitchRoll(...r), new Vec3())), xyz(turned), 3)
			near(xyz(new Vec3(...p).applyRotationQuaternionInPlace(Quat.RotationYawPitchRoll(...r))), xyz(turned), 3)
		}
	})

	it('puts a point on the screen and back', () => {
		for (let round = 0; round < ROUNDS; round++) {
			const eye = new Vec3(...vector())
			const target = eye.add(new Vec3(between(-10, 10), between(-30, -5), between(5, 40)))
			const view = mat4.lookAtLHToRef(eye, target, Vec3.Up(), new Float32Array(16))
			const projection = mat4.perspectiveFovLHToRef(between(0.3, 1.2), 16 / 9, 1, 400, new Float32Array(16))
			const both = mat4.multiply(view, projection)
			const p = target.add(new Vec3(...vector(8)))
			const ours = Vec3.ProjectToRef(p, both, 1600, 900, new Vec3())
			// the point looked at is in the middle of the screen
			const middle = Vec3.ProjectToRef(target, both, 1600, 900, new Vec3())
			expect(middle.x).toBeCloseTo(800, 2)
			expect(middle.y).toBeCloseTo(450, 2)
			expect(ours.z).toBeGreaterThan(0)
			expect(ours.z).toBeLessThan(1)
			const back = Vec3.UnprojectToRef(ours.x, ours.y, ours.z, mat4.invert(both), 1600, 900, new Vec3())
			expect(Vec3.Distance(back, p)).toBeLessThan(0.05)
		}
	})
})

describe('Quat', () => {
	it('is made from yaw, pitch and roll, from angles and from an axis', () => {
		near(xyzw(Quat.RotationYawPitchRoll(...YPR)), KNOWN.qa, 6)
		near(xyzw(Quat.RotationYawPitchRollToRef(...YPR, new Quat())), KNOWN.qa, 6)
		near(xyzw(Quat.FromEulerAngles(...YPR)), KNOWN.qeuler, 6)
		near(xyzw(Quat.FromEulerAnglesToRef(...YPR, new Quat())), KNOWN.qeuler, 6)
		near(xyzw(Quat.FromEulerVector(new Vec3(...YPR))), KNOWN.qeuler, 6)
		near(xyzw(Quat.FromEulerVectorToRef(new Vec3(...YPR), new Quat())), KNOWN.qeuler, 6)
		near(xyzw(Quat.RotationAxis(new Vec3(1, 2, -1), 0.8)), KNOWN.qaxis, 6)
		expect(xyzw(Quat.Identity())).toEqual([0, 0, 0, 1])
		expect(xyzw(Quat.FromArray([9, 0.1, 0.2, 0.3, 0.4], 1))).toEqual([0.1, 0.2, 0.3, 0.4])
	})

	it('multiplies, turns back, and says its matrix and its angles', () => {
		const a = Quat.RotationYawPitchRoll(...YPR)
		const b = Quat.RotationYawPitchRoll(...YPR2)
		near(xyzw(a.multiply(b)), KNOWN.qmul, 6)
		near(xyzw(a.clone().multiplyInPlace(b)), KNOWN.qmul, 6)
		near(xyzw(a.conjugate()), [-KNOWN.qa[0], -KNOWN.qa[1], -KNOWN.qa[2], KNOWN.qa[3]], 6)
		near(xyzw(a.invert()), [-KNOWN.qa[0], -KNOWN.qa[1], -KNOWN.qa[2], KNOWN.qa[3]], 6)
		near(xyzw(new Quat(1, 2, 3, 4).normalize()), [1, 2, 3, 4].map((n) => n / Math.sqrt(30)), 9)
		expect(Quat.Dot(a, b)).toBeCloseTo(KNOWN.qa[0] * xyzw(b)[0] + KNOWN.qa[1] * xyzw(b)[1] + KNOWN.qa[2] * xyzw(b)[2] + KNOWN.qa[3] * xyzw(b)[3], 5)
		near(a.toRotationMatrix(new Float32Array(16)), KNOWN.rotationMatrix, 5)
		near(mat4.rotationYawPitchRollToRef(...YPR, new Float32Array(16)), KNOWN.rotationMatrix, 5)
		near(xyz(a.toEulerAnglesToRef(new Vec3())), KNOWN.qtoEuler, 5)
		near(xyzw(Quat.FromRotationMatrix(KNOWN.rotationMatrix)), KNOWN.qa, 5)
		for (let round = 0; round < ROUNDS; round++) {
			const r = turn()
			const q = Quat.RotationYawPitchRoll(...r)
			const back = Quat.FromRotationMatrix(q.toRotationMatrix(new Float32Array(16)))
			// the same turn, by either sign
			expect(Math.abs(Quat.Dot(q, back))).toBeCloseTo(1, 4)
		}
	})

	it('reads a turn off a matrix by every branch, and its angles looking straight up and down', () => {
		// each of x, y and z the largest in turn, and the trace over 0
		for (const r of [
			[0.2, 0.1, 0.3],
			[0.1, 3, 0.1],
			[3, 0.1, 0.1],
			[0.1, 0.1, 3],
			[3, 0.2, 3],
			[0, 0, 0]
		] as [number, number, number][]) {
			const q = Quat.FromRotationMatrixToRef(mat4.rotationYawPitchRollToRef(...r, new Float32Array(16)), new Quat())
			expect(Math.abs(Quat.Dot(q, Quat.RotationYawPitchRoll(...r)))).toBeCloseTo(1, 4)
		}
		for (const pitch of [Math.PI / 2, -Math.PI / 2]) {
			const angles = Quat.RotationYawPitchRoll(0.7, pitch, 0).toEulerAnglesToRef(new Vec3())
			expect(angles.x).toBeCloseTo(pitch, 4)
			expect([angles.x, angles.y, angles.z].every(Number.isFinite)).toBe(true)
		}
	})

	it('goes part of the way from one turn to another', () => {
		const a = Quat.RotationYawPitchRoll(...YPR)
		const b = Quat.RotationYawPitchRoll(...YPR2)
		near(xyzw(Quat.Slerp(a, b, 0.3)), KNOWN.qslerp, 5)
		near(xyzw(Quat.Slerp(a, b, 0)), xyzw(a), 6)
		expect(Math.abs(Quat.Dot(Quat.Slerp(a, b, 1), b))).toBeCloseTo(1, 6)
		// the long way round turned short
		const q = Quat.RotationYawPitchRoll(0.3, 0.2, 0.1)
		const opposite = new Quat(-q.x, -q.y, -q.z, -q.w)
		expect(Math.abs(Quat.Dot(Quat.Slerp(q, opposite, 0.4), q))).toBeCloseTo(1, 6)
		// into one of the two
		const from = Quat.RotationYawPitchRoll(1, 0.5, 0)
		const to = Quat.RotationYawPitchRoll(-2, 0.1, 0.4)
		const wanted = Quat.Slerp(from, to, 0.25)
		expect(Quat.SlerpToRef(from, to, 0.25, from)).toBe(from)
		near(xyzw(from), xyzw(wanted), 12)
	})
})

describe('the matrices', () => {
	it('composes a size, a turn and a place, and takes them apart again', () => {
		near(mat4.compose(new Vec3(...S), Quat.RotationYawPitchRoll(...YPR), new Vec3(...T)), KNOWN.compose)
		for (let round = 0; round < ROUNDS; round++) {
			const { ours, s, r, t } = placed()
			const scale = new Vec3()
			const rotation = new Quat()
			const translation = new Vec3()
			expect(mat4.decompose(ours, scale, rotation, translation)).toBe(true)
			near(xyz(scale), s)
			near(xyz(translation), t)
			expect(Math.abs(Quat.Dot(rotation, Quat.RotationYawPitchRoll(...r)))).toBeCloseTo(1, 4)
			// and put together again it is the matrix
			near(mat4.compose(scale, rotation, translation), ours, 3)
			near(xyz(mat4.getTranslationToRef(ours, new Vec3())), t)
		}
	})

	it('writes a copy of a batch where it stands in the batch', () => {
		const known = mat4.compose(new Vec3(...S), Quat.RotationYawPitchRoll(...YPR), new Vec3(...T))
		const batch = new Float32Array(48).fill(7)
		mat4.composeAt(new Vec3(...S), Quat.RotationYawPitchRoll(...YPR), new Vec3(...T), batch, 16)
		near(batch.subarray(16, 32), KNOWN.compose)
		expect([...batch.subarray(0, 16), ...batch.subarray(32)].every((float) => float === 7)).toBe(true)
		const second = mat4.compose(new Vec3(1, 1, 1), Quat.RotationYawPitchRoll(...YPR2), new Vec3(-2, 5, 1))
		mat4.multiplyInto(batch, 16, second, 0, batch, 32)
		near(batch.subarray(32), KNOWN.multiply, 3)
		const out = new Float32Array(16)
		mat4.fromArrayToRef(batch, 16, out)
		near(out, known)
		const copy = new Float32Array(20)
		mat4.copyToArray(out, copy, 4)
		near(copy.subarray(4), known)
	})

	it('says a mirrored matrix by a size under 0, and a flattened one by false', () => {
		const mirrored = mat4.compose(new Vec3(1, -2, 3), Quat.RotationYawPitchRoll(0.4, 0.2, 0.1), new Vec3(1, 2, 3))
		const scale = new Vec3()
		mat4.decompose(mirrored, scale)
		near(xyz(scale), [1, -2, 3])
		expect(scale.y).toBeLessThan(0)
		const rotation = new Quat(1, 1, 1, 1)
		expect(mat4.decompose(mat4.scalingToRef(1, 0, 1, new Float32Array(16)), scale, rotation)).toBe(false)
		expect(rotation.asArray()).toEqual([0, 0, 0, 1])
	})

	it('multiplies, inverts and measures, into itself too', () => {
		const known = mat4.compose(new Vec3(...S), Quat.RotationYawPitchRoll(...YPR), new Vec3(...T))
		const second = mat4.compose(new Vec3(1, 1, 1), Quat.RotationYawPitchRoll(...YPR2), new Vec3(-2, 5, 1))
		near(mat4.multiply(known, second), KNOWN.multiply, 3)
		near(mat4.invert(known), KNOWN.invert, 3)
		expect(mat4.determinant(known)).toBeCloseTo(KNOWN.determinant, 4)
		for (let round = 0; round < ROUNDS; round++) {
			const a = placed()
			const b = placed()
			// into the matrix read
			const product = mat4.multiply(a.ours, b.ours)
			const inPlace = new Float32Array(a.ours)
			mat4.multiplyToRef(inPlace, b.ours, inPlace)
			expect([...inPlace]).toEqual([...product])
			const inverse = mat4.invert(a.ours)
			const self = new Float32Array(a.ours)
			expect(mat4.invertToRef(self, self)).toBe(true)
			expect([...self]).toEqual([...inverse])
			expect(mat4.determinant(a.ours)).toBeCloseTo(a.s[0] * a.s[1] * a.s[2], 2)
			const turned = new Float32Array(a.ours)
			mat4.transposeToRef(turned, turned)
			for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) expect(turned[i * 4 + j]).toBe(a.ours[j * 4 + i])
			// a matrix and the one that undoes it change nothing
			expect(mat4.equalsWithEpsilon(mat4.multiply(a.ours, inverse), mat4.identity(), 1e-3)).toBe(true)
		}
	})

	it('has no inverse of a flattened matrix, and leaves a copy of it', () => {
		const flat = mat4.scalingToRef(1, 0, 1, new Float32Array(16))
		const out = new Float32Array(16)
		expect(mat4.invertToRef(flat, out)).toBe(false)
		expect([...out]).toEqual([...flat])
	})

	it('makes the plain matrices', () => {
		const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
		expect([...mat4.identity()]).toEqual(identity)
		expect([...mat4.identityToRef(new Float32Array(16).fill(3))]).toEqual(identity)
		expect([...mat4.translation(1, 2, 3)]).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1])
		expect([...mat4.scalingToRef(1, 2, 3, new Float32Array(16))]).toEqual([1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1])
		expect([...mat4.setTranslation(mat4.identity(), 4, 5, 6)]).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1])
		near(mat4.rotationX(0.3), KNOWN.rotX, 6)
		near(mat4.rotationYToRef(0.3, new Float32Array(16)), KNOWN.rotY, 6)
		near(mat4.rotationZToRef(0.3, new Float32Array(16)), KNOWN.rotZ, 6)
		expect([...mat4.copyToRef(mat4.translation(1, 2, 3), new Float32Array(16))]).toEqual([...mat4.translation(1, 2, 3)])
	})

	it('makes a view, a lens and a view without perspective with WebGPU’s depth, as the renderer does', () => {
		near(mat4.lookAtLHToRef(new Vec3(20, 30, -10), new Vec3(24, 0, 24), Vec3.Up(), new Float32Array(16)), KNOWN.lookAt, 3)
		near(mat4.perspectiveFovLHToRef(0.8, 16 / 9, 1, 400, new Float32Array(16)), KNOWN.perspective, 5)
		near(mat4.orthoOffCenterLHToRef(-16, 16, -9, 9, 1, 400, new Float32Array(16)), KNOWN.ortho, 5)
		for (let round = 0; round < ROUNDS; round++) {
			const eye = vector()
			const target = vector()
			const up = round % 2 ? ([0, 1, 0] as const) : ([between(-0.3, 0.3), 1, between(-0.3, 0.3)] as const)
			const ours = mat4.lookAtLHToRef(new Vec3(...eye), new Vec3(...target), new Vec3(...up), new Float32Array(16))
			const forward = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]
			const theirs = lookTo(eye, forward, up, new Float32Array(16))
			for (let i = 0; i < 16; i++) expect(ours[i]).toBeCloseTo(theirs[i], 3)

			const fov = between(0.2, 1.4)
			const aspect = between(0.5, 2.5)
			const near_ = between(0.1, 2)
			const far = between(100, 900)
			const lens = mat4.perspectiveFovLHToRef(fov, aspect, near_, far, new Float32Array(16))
			expect([...lens]).toEqual([...perspective(fov, aspect, near_, far, new Float32Array(16))])

			const half = between(5, 60)
			const box = mat4.orthoOffCenterLHToRef(-half * aspect, half * aspect, -half, half, near_, far, new Float32Array(16))
			expect([...box]).toEqual([...orthographic(-half * aspect, half * aspect, -half, half, near_, far, new Float32Array(16))])

			const both = mat4.multiply(ours, lens)
			const rendered = renderMultiply(ours, lens, new Float32Array(16))
			for (let i = 0; i < 16; i++) expect(both[i]).toBeCloseTo(rendered[i], FLOAT)
		}
	})

	it('looks straight down without a right of no length', () => {
		const down = mat4.lookAtLHToRef(new Vec3(3, 40, 5), new Vec3(3, 0, 5), new Vec3(0, 1, 0), new Float32Array(16))
		near(down, KNOWN.lookDown, 4)
		expect([...down].every(Number.isFinite)).toBe(true)
	})
})

describe('the colours', () => {
	it('mixes, and reads and writes hex', () => {
		near(rgb.mix([0.1, 0.5, 0.9], [0.8, 0.2, 0.4], 0.3), KNOWN.lerp, 9)
		expect(rgb.toHex([0.1, 0.5, 0.9])).toBe(KNOWN.hex)
		near(rgb.fromHex('#1a2B3c'), KNOWN.fromHex, 6)
		for (let round = 0; round < ROUNDS; round++) {
			const a = [rng.next(), rng.next(), rng.next()] as const
			const back = rgb.fromHex(rgb.toHex(a))
			for (let i = 0; i < 3; i++) expect(Math.abs(back[i] - a[i])).toBeLessThanOrEqual(0.5 / 255 + 1e-9)
		}
		expect(rgb.toHex([0, 0.02, 1])).toBe('#0005FF')
		// what is not a colour is black
		expect(rgb.fromHex('red')).toEqual([0, 0, 0])
		expect(rgb.fromHex('#fff')).toEqual([0, 0, 0])
		expect(rgb.black()).toEqual([0, 0, 0])
		expect(rgb.white()).toEqual([1, 1, 1])
		expect(rgb.fromArray([9, 0.1, 0.2, 0.3], 1)).toEqual([0.1, 0.2, 0.3])
	})

	it('goes between gamma and linear space, and to hue, saturation and value', () => {
		near(rgb.toLinear([0.2, 0.5, 0.8], false), KNOWN.linear, 6)
		near(rgb.toLinear([0.2, 0.5, 0.8], true), KNOWN.linearExact, 6)
		near(rgb.toGamma([0.2, 0.5, 0.8], false), KNOWN.gamma, 6)
		near(rgb.toGamma([0.2, 0.5, 0.8], true), KNOWN.gammaExact, 6)
		near(rgb.toHsvToRef([0.2, 0.5, 0.8], [0, 0, 0]), KNOWN.hsv, 6)
		for (let round = 0; round < ROUNDS; round++) {
			const c = [rng.next(), rng.next(), rng.next()] as const
			for (const exact of [false, true]) {
				const there = rgb.toGamma(rgb.toLinear(c, exact), exact)
				for (let i = 0; i < 3; i++) expect(there[i]).toBeCloseTo(c[i], 4)
			}
			const hsv = rgb.toHsvToRef(c, [0, 0, 0])
			const back = rgb.fromHsvToRef(hsv[0], hsv[1], hsv[2], [0, 0, 0])
			for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(c[i], 9)
		}
		// grey has no hue, black no saturation
		expect(rgb.toHsvToRef([0.5, 0.5, 0.5], [9, 9, 9])).toEqual([0, 0, 0.5])
		expect(rgb.toHsvToRef([0, 0, 0], [9, 9, 9])).toEqual([0, 0, 0])
	})

	it('writes where it is told and nowhere else', () => {
		const out: [number, number, number] = [0, 0, 0]
		expect(rgb.scaleToRef([0.2, 0.4, 0.6], 0.5, out)).toBe(out)
		expect(out).toEqual([0.1, 0.2, 0.3])
		expect(rgb.multiplyToRef([0.5, 0.5, 0.5], [0.2, 0.4, 0.6], out)).toEqual([0.1, 0.2, 0.3])
		expect(rgb.addToRef([0.5, 0.5, 0.5], [0.25, 0.25, 0.25], out)).toEqual([0.75, 0.75, 0.75])
		expect(rgb.copyToRef([1, 0, 1], out)).toEqual([1, 0, 1])
		expect(rgb.fromArrayToRef([9, 9, 0.1, 0.2, 0.3], 2, out)).toEqual([0.1, 0.2, 0.3])
		expect(rgb.setAll(out, 0.5)).toEqual([0.5, 0.5, 0.5])
		expect(rgb.equals(out, [0.5, 0.5, 0.5])).toBe(true)
		expect(rgb.withAlpha([0.1, 0.2, 0.3], 0.5)).toEqual([0.1, 0.2, 0.3, 0.5])
		const floats = new Float32Array(5)
		rgb.toArray([1, 0.5, 0.25], floats, 1)
		expect([...floats]).toEqual([0, 1, 0.5, 0.25, 0])
	})
})
