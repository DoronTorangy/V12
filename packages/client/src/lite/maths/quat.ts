/**
 * A rotation as a quaternion, with the methods of Babylon's `Quaternion` the client uses, under their names there
 * (`Quat.RotationYawPitchRollToRef`, `Quat.RotationAxis`, `Quat.SlerpToRef`…) and giving their numbers: the same
 * left-handed turns, the same order of yaw, pitch and roll. `tests/liteMaths.test.ts` holds each to Babylon's.
 *
 * A method named `…ToRef` or `…InPlace` makes nothing; one without makes a new `Quat`.
 */
import { fromQuaternionToRef, type Mat4, rotationToRef } from './mat4'
import type { MatrixLike, XYZ, XYZW } from './types'

export class Quat implements XYZW {
	constructor(
		public x = 0,
		public y = 0,
		public z = 0,
		public w = 1
	) {}

	set(x: number, y: number, z: number, w: number): this {
		this.x = x
		this.y = y
		this.z = z
		this.w = w
		return this
	}

	copyFromFloats(x: number, y: number, z: number, w: number): this {
		return this.set(x, y, z, w)
	}

	copyFrom(other: XYZW): this {
		return this.set(other.x, other.y, other.z, other.w)
	}

	clone(): Quat {
		return new Quat(this.x, this.y, this.z, this.w)
	}

	length(): number {
		return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w)
	}

	normalize(): this {
		const length = this.length()
		if (length === 0) return this
		const by = 1 / length
		this.x *= by
		this.y *= by
		this.z *= by
		this.w *= by
		return this
	}

	/** This turn after `other`'s: what Babylon's `multiply` gives, `other` being the one applied first */
	multiply(other: XYZW): Quat {
		return this.multiplyToRef(other, new Quat())
	}

	/** `out` may be this or `other` */
	multiplyToRef<T extends XYZW>(other: XYZW, out: T): T {
		const x = this.x * other.w + this.y * other.z - this.z * other.y + this.w * other.x
		const y = -this.x * other.z + this.y * other.w + this.z * other.x + this.w * other.y
		const z = this.x * other.y - this.y * other.x + this.z * other.w + this.w * other.z
		const w = -this.x * other.x - this.y * other.y - this.z * other.z + this.w * other.w
		out.x = x
		out.y = y
		out.z = z
		out.w = w
		return out
	}

	multiplyInPlace(other: XYZW): this {
		return this.multiplyToRef(other, this)
	}

	/** The turn back, in place: of a quaternion of length 1, the one that undoes it */
	conjugateInPlace(): this {
		this.x = -this.x
		this.y = -this.y
		this.z = -this.z
		return this
	}

	conjugate(): Quat {
		return new Quat(-this.x, -this.y, -this.z, this.w)
	}

	/** The one that undoes it, whatever its length */
	invert(): Quat {
		const squared = this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w
		const by = squared === 0 ? 1 : 1 / squared
		return new Quat(-this.x * by, -this.y * by, -this.z * by, this.w * by)
	}

	equals(other: XYZW): boolean {
		return this.x === other.x && this.y === other.y && this.z === other.z && this.w === other.w
	}

	/** Its turn as a matrix */
	toRotationMatrix(out: Mat4): Mat4 {
		return fromQuaternionToRef(this, out)
	}

	/** Its turn as three angles: `x` the pitch, `y` the yaw, `z` the roll (`Quat.FromEulerAngles` back) */
	toEulerAnglesToRef<T extends XYZ>(out: T): T {
		const { x: qx, y: qy, z: qz, w: qw } = this
		const zAxisY = qy * qz - qx * qw
		const limit = 0.4999999
		if (zAxisY < -limit) {
			out.y = 2 * Math.atan2(qy, qw)
			out.x = Math.PI / 2
			out.z = 0
		} else if (zAxisY > limit) {
			out.y = 2 * Math.atan2(qy, qw)
			out.x = -Math.PI / 2
			out.z = 0
		} else {
			const sqw = qw * qw
			const sqz = qz * qz
			const sqx = qx * qx
			const sqy = qy * qy
			out.z = Math.atan2(2 * (qx * qy + qz * qw), -sqz - sqx + sqy + sqw)
			out.x = Math.asin(-2 * zAxisY)
			out.y = Math.atan2(2 * (qz * qx + qy * qw), sqz - sqx - sqy + sqw)
		}
		return out
	}

	asArray(): [number, number, number, number] {
		return [this.x, this.y, this.z, this.w]
	}

	toArray(array: Float32Array | number[], offset = 0): this {
		array[offset] = this.x
		array[offset + 1] = this.y
		array[offset + 2] = this.z
		array[offset + 3] = this.w
		return this
	}

	static Identity(): Quat {
		return new Quat(0, 0, 0, 1)
	}

	static FromArray(array: ArrayLike<number>, offset = 0): Quat {
		return new Quat(array[offset], array[offset + 1], array[offset + 2], array[offset + 3])
	}

	static FromArrayToRef<T extends XYZW>(array: ArrayLike<number>, offset: number, out: T): T {
		out.x = array[offset]
		out.y = array[offset + 1]
		out.z = array[offset + 2]
		out.w = array[offset + 3]
		return out
	}

	static Dot(a: XYZW, b: XYZW): number {
		return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w
	}

	/** A turn about the vertical axis (`yaw`), tilted (`pitch`, about x), after a roll about z */
	static RotationYawPitchRoll(yaw: number, pitch: number, roll: number): Quat {
		return Quat.RotationYawPitchRollToRef(yaw, pitch, roll, new Quat())
	}

	static RotationYawPitchRollToRef<T extends XYZW>(yaw: number, pitch: number, roll: number, out: T): T {
		const halfRoll = roll * 0.5
		const halfPitch = pitch * 0.5
		const halfYaw = yaw * 0.5
		const sinRoll = Math.sin(halfRoll)
		const cosRoll = Math.cos(halfRoll)
		const sinPitch = Math.sin(halfPitch)
		const cosPitch = Math.cos(halfPitch)
		const sinYaw = Math.sin(halfYaw)
		const cosYaw = Math.cos(halfYaw)
		out.x = cosYaw * sinPitch * cosRoll + sinYaw * cosPitch * sinRoll
		out.y = sinYaw * cosPitch * cosRoll - cosYaw * sinPitch * sinRoll
		out.z = cosYaw * cosPitch * sinRoll - sinYaw * sinPitch * cosRoll
		out.w = cosYaw * cosPitch * cosRoll + sinYaw * sinPitch * sinRoll
		return out
	}

	/** From three angles about x, y and z: `RotationYawPitchRoll(y, x, z)` */
	static FromEulerAngles(x: number, y: number, z: number): Quat {
		return Quat.RotationYawPitchRollToRef(y, x, z, new Quat())
	}

	static FromEulerAnglesToRef<T extends XYZW>(x: number, y: number, z: number, out: T): T {
		return Quat.RotationYawPitchRollToRef(y, x, z, out)
	}

	static FromEulerVector(angles: XYZ): Quat {
		return Quat.RotationYawPitchRollToRef(angles.y, angles.x, angles.z, new Quat())
	}

	static FromEulerVectorToRef<T extends XYZW>(angles: XYZ, out: T): T {
		return Quat.RotationYawPitchRollToRef(angles.y, angles.x, angles.z, out)
	}

	/** A turn of `angle` radians about an axis of any length */
	static RotationAxis(axis: XYZ, angle: number): Quat {
		return Quat.RotationAxisToRef(axis, angle, new Quat())
	}

	static RotationAxisToRef<T extends XYZW>(axis: XYZ, angle: number, out: T): T {
		const length = Math.sqrt(axis.x * axis.x + axis.y * axis.y + axis.z * axis.z)
		const sin = Math.sin(angle / 2) / (length || 1)
		out.w = Math.cos(angle / 2)
		out.x = axis.x * sin
		out.y = axis.y * sin
		out.z = axis.z * sin
		return out
	}

	/** The turn of a matrix that only turns (no size) */
	static FromRotationMatrix(matrix: MatrixLike): Quat {
		return rotationToRef(matrix, new Quat())
	}

	static FromRotationMatrixToRef<T extends XYZW>(matrix: MatrixLike, out: T): T {
		rotationToRef(matrix, out)
		return out
	}

	/** Part of the way from one turn to another, the short way round */
	static Slerp(from: XYZW, to: XYZW, amount: number): Quat {
		return Quat.SlerpToRef(from, to, amount, new Quat())
	}

	/** `out` may be `from` or `to` */
	static SlerpToRef<T extends XYZW>(from: XYZW, to: XYZW, amount: number, out: T): T {
		let cos = from.x * to.x + from.y * to.y + from.z * to.z + from.w * to.w
		let flip = false
		if (cos < 0) {
			flip = true
			cos = -cos
		}
		let ofFrom: number
		let ofTo: number
		if (cos > 0.999999) {
			ofFrom = 1 - amount
			ofTo = flip ? -amount : amount
		} else {
			const angle = Math.acos(cos)
			const by = 1 / Math.sin(angle)
			ofFrom = Math.sin((1 - amount) * angle) * by
			ofTo = flip ? -Math.sin(amount * angle) * by : Math.sin(amount * angle) * by
		}
		const x = ofFrom * from.x + ofTo * to.x
		const y = ofFrom * from.y + ofTo * to.y
		const z = ofFrom * from.z + ofTo * to.z
		const w = ofFrom * from.w + ofTo * to.w
		out.x = x
		out.y = y
		out.z = z
		out.w = w
		return out
	}
}
