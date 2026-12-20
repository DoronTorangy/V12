/**
 * A point or a direction: x, y and z, with the methods of Babylon's `Vector3` the client uses as general maths, under
 * the names they have there (`copyFrom`, `addInPlace`, `Vec3.TransformCoordinatesFromFloatsToRef`…), so that a file
 * moves over by its import. A class rather than a tuple for that reason, and because the client's own points are
 * `{ x, y, z }` everywhere (an entity's place, a ray, a box): what reads one reads any of them (`XYZ`).
 *
 * A method named `…ToRef` or `…InPlace` makes nothing; one without makes a new `Vec3`, and is not for what runs every
 * frame. Matrices are the renderer's sixteen floats (`mat4.ts`).
 */
import type { MatrixLike, XYZ, XYZW } from './types'

export class Vec3 implements XYZ {
	constructor(
		public x = 0,
		public y = 0,
		public z = 0
	) {}

	set(x: number, y: number, z: number): this {
		this.x = x
		this.y = y
		this.z = z
		return this
	}

	copyFromFloats(x: number, y: number, z: number): this {
		return this.set(x, y, z)
	}

	setAll(value: number): this {
		this.x = this.y = this.z = value
		return this
	}

	copyFrom(other: XYZ): this {
		this.x = other.x
		this.y = other.y
		this.z = other.z
		return this
	}

	clone(): Vec3 {
		return new Vec3(this.x, this.y, this.z)
	}

	add(other: XYZ): Vec3 {
		return new Vec3(this.x + other.x, this.y + other.y, this.z + other.z)
	}

	addInPlace(other: XYZ): this {
		this.x += other.x
		this.y += other.y
		this.z += other.z
		return this
	}

	addInPlaceFromFloats(x: number, y: number, z: number): this {
		this.x += x
		this.y += y
		this.z += z
		return this
	}

	addToRef<T extends XYZ>(other: XYZ, out: T): T {
		out.x = this.x + other.x
		out.y = this.y + other.y
		out.z = this.z + other.z
		return out
	}

	subtract(other: XYZ): Vec3 {
		return new Vec3(this.x - other.x, this.y - other.y, this.z - other.z)
	}

	subtractInPlace(other: XYZ): this {
		this.x -= other.x
		this.y -= other.y
		this.z -= other.z
		return this
	}

	subtractToRef<T extends XYZ>(other: XYZ, out: T): T {
		out.x = this.x - other.x
		out.y = this.y - other.y
		out.z = this.z - other.z
		return out
	}

	subtractFromFloats(x: number, y: number, z: number): Vec3 {
		return new Vec3(this.x - x, this.y - y, this.z - z)
	}

	scale(by: number): Vec3 {
		return new Vec3(this.x * by, this.y * by, this.z * by)
	}

	scaleInPlace(by: number): this {
		this.x *= by
		this.y *= by
		this.z *= by
		return this
	}

	scaleToRef<T extends XYZ>(by: number, out: T): T {
		out.x = this.x * by
		out.y = this.y * by
		out.z = this.z * by
		return out
	}

	/** This times `by`, added to `out` */
	scaleAndAddToRef<T extends XYZ>(by: number, out: T): T {
		out.x += this.x * by
		out.y += this.y * by
		out.z += this.z * by
		return out
	}

	/** Each of x, y and z times the other's */
	multiply(other: XYZ): Vec3 {
		return new Vec3(this.x * other.x, this.y * other.y, this.z * other.z)
	}

	multiplyInPlace(other: XYZ): this {
		this.x *= other.x
		this.y *= other.y
		this.z *= other.z
		return this
	}

	multiplyToRef<T extends XYZ>(other: XYZ, out: T): T {
		out.x = this.x * other.x
		out.y = this.y * other.y
		out.z = this.z * other.z
		return out
	}

	negate(): Vec3 {
		return new Vec3(-this.x, -this.y, -this.z)
	}

	negateInPlace(): this {
		this.x = -this.x
		this.y = -this.y
		this.z = -this.z
		return this
	}

	length(): number {
		return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z)
	}

	lengthSquared(): number {
		return this.x * this.x + this.y * this.y + this.z * this.z
	}

	/** Made of length 1, in place: left as it is where it has no length */
	normalize(): this {
		const length = this.length()
		if (length === 0 || length === 1) return this
		return this.scaleInPlace(1 / length)
	}

	normalizeToRef<T extends XYZ>(out: T): T {
		const length = this.length()
		const by = length === 0 ? 1 : 1 / length
		out.x = this.x * by
		out.y = this.y * by
		out.z = this.z * by
		return out
	}

	dot(other: XYZ): number {
		return this.x * other.x + this.y * other.y + this.z * other.z
	}

	cross(other: XYZ): Vec3 {
		return Vec3.CrossToRef(this, other, new Vec3())
	}

	equals(other: XYZ): boolean {
		return this.x === other.x && this.y === other.y && this.z === other.z
	}

	equalsWithEpsilon(other: XYZ, epsilon = 0.001): boolean {
		return Math.abs(this.x - other.x) <= epsilon && Math.abs(this.y - other.y) <= epsilon && Math.abs(this.z - other.z) <= epsilon
	}

	/** Each of x, y and z the lower of its own and the other's */
	minimizeInPlace(other: XYZ): this {
		if (other.x < this.x) this.x = other.x
		if (other.y < this.y) this.y = other.y
		if (other.z < this.z) this.z = other.z
		return this
	}

	maximizeInPlace(other: XYZ): this {
		if (other.x > this.x) this.x = other.x
		if (other.y > this.y) this.y = other.y
		if (other.z > this.z) this.z = other.z
		return this
	}

	/** Turned by a quaternion, into `out` (which may be this) */
	rotateByQuaternionToRef<T extends XYZ>(rotation: XYZW, out: T): T {
		// v + 2w (q × v) + 2 q × (q × v)
		const { x, y, z } = this
		const { x: qx, y: qy, z: qz, w: qw } = rotation
		const tx = 2 * (qy * z - qz * y)
		const ty = 2 * (qz * x - qx * z)
		const tz = 2 * (qx * y - qy * x)
		out.x = x + qw * tx + qy * tz - qz * ty
		out.y = y + qw * ty + qz * tx - qx * tz
		out.z = z + qw * tz + qx * ty - qy * tx
		return out
	}

	applyRotationQuaternionInPlace(rotation: XYZW): this {
		return this.rotateByQuaternionToRef(rotation, this)
	}

	asArray(): [number, number, number] {
		return [this.x, this.y, this.z]
	}

	toArray(array: Float32Array | number[], offset = 0): this {
		array[offset] = this.x
		array[offset + 1] = this.y
		array[offset + 2] = this.z
		return this
	}

	fromArray(array: ArrayLike<number>, offset = 0): this {
		this.x = array[offset]
		this.y = array[offset + 1]
		this.z = array[offset + 2]
		return this
	}

	static Zero(): Vec3 {
		return new Vec3(0, 0, 0)
	}

	static One(): Vec3 {
		return new Vec3(1, 1, 1)
	}

	static Up(): Vec3 {
		return new Vec3(0, 1, 0)
	}

	/** Into the view of a camera that is not turned: +z, the world being left-handed */
	static Forward(): Vec3 {
		return new Vec3(0, 0, 1)
	}

	static Right(): Vec3 {
		return new Vec3(1, 0, 0)
	}

	static FromArray(array: ArrayLike<number>, offset = 0): Vec3 {
		return new Vec3(array[offset], array[offset + 1], array[offset + 2])
	}

	static FromArrayToRef<T extends XYZ>(array: ArrayLike<number>, offset: number, out: T): T {
		out.x = array[offset]
		out.y = array[offset + 1]
		out.z = array[offset + 2]
		return out
	}

	static Distance(a: XYZ, b: XYZ): number {
		return Math.sqrt(Vec3.DistanceSquared(a, b))
	}

	static DistanceSquared(a: XYZ, b: XYZ): number {
		const x = a.x - b.x
		const y = a.y - b.y
		const z = a.z - b.z
		return x * x + y * y + z * z
	}

	static Dot(a: XYZ, b: XYZ): number {
		return a.x * b.x + a.y * b.y + a.z * b.z
	}

	static Cross(a: XYZ, b: XYZ): Vec3 {
		return Vec3.CrossToRef(a, b, new Vec3())
	}

	/** `out` may be `a` or `b` */
	static CrossToRef<T extends XYZ>(a: XYZ, b: XYZ, out: T): T {
		const x = a.y * b.z - a.z * b.y
		const y = a.z * b.x - a.x * b.z
		const z = a.x * b.y - a.y * b.x
		out.x = x
		out.y = y
		out.z = z
		return out
	}

	static Normalize(vector: XYZ): Vec3 {
		return new Vec3(vector.x, vector.y, vector.z).normalize()
	}

	static Lerp(from: XYZ, to: XYZ, amount: number): Vec3 {
		return Vec3.LerpToRef(from, to, amount, new Vec3())
	}

	static LerpToRef<T extends XYZ>(from: XYZ, to: XYZ, amount: number, out: T): T {
		out.x = from.x + (to.x - from.x) * amount
		out.y = from.y + (to.y - from.y) * amount
		out.z = from.z + (to.z - from.z) * amount
		return out
	}

	static Center(a: XYZ, b: XYZ): Vec3 {
		return new Vec3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
	}

	static Minimize(a: XYZ, b: XYZ): Vec3 {
		return new Vec3(a.x, a.y, a.z).minimizeInPlace(b)
	}

	static Maximize(a: XYZ, b: XYZ): Vec3 {
		return new Vec3(a.x, a.y, a.z).maximizeInPlace(b)
	}

	/** Grows a box (`min`, `max`) to hold a point */
	static CheckExtends(point: XYZ, min: XYZ, max: XYZ): void {
		if (point.x < min.x) min.x = point.x
		if (point.y < min.y) min.y = point.y
		if (point.z < min.z) min.z = point.z
		if (point.x > max.x) max.x = point.x
		if (point.y > max.y) max.y = point.y
		if (point.z > max.z) max.z = point.z
	}

	/** A point through a matrix, divided by its fourth (a point through a projection) */
	static TransformCoordinates(point: XYZ, matrix: MatrixLike): Vec3 {
		return Vec3.TransformCoordinatesFromFloatsToRef(point.x, point.y, point.z, matrix, new Vec3())
	}

	/** `out` may be `point` */
	static TransformCoordinatesToRef<T extends XYZ>(point: XYZ, matrix: MatrixLike, out: T): T {
		return Vec3.TransformCoordinatesFromFloatsToRef(point.x, point.y, point.z, matrix, out)
	}

	static TransformCoordinatesFromFloatsToRef<T extends XYZ>(x: number, y: number, z: number, m: MatrixLike, out: T): T {
		const rx = x * m[0] + y * m[4] + z * m[8] + m[12]
		const ry = x * m[1] + y * m[5] + z * m[9] + m[13]
		const rz = x * m[2] + y * m[6] + z * m[10] + m[14]
		const rw = 1 / (x * m[3] + y * m[7] + z * m[11] + m[15])
		out.x = rx * rw
		out.y = ry * rw
		out.z = rz * rw
		return out
	}

	/** A direction through a matrix: its turn and size, not its place */
	static TransformNormal(direction: XYZ, matrix: MatrixLike): Vec3 {
		return Vec3.TransformNormalFromFloatsToRef(direction.x, direction.y, direction.z, matrix, new Vec3())
	}

	/** `out` may be `direction` */
	static TransformNormalToRef<T extends XYZ>(direction: XYZ, matrix: MatrixLike, out: T): T {
		return Vec3.TransformNormalFromFloatsToRef(direction.x, direction.y, direction.z, matrix, out)
	}

	static TransformNormalFromFloatsToRef<T extends XYZ>(x: number, y: number, z: number, m: MatrixLike, out: T): T {
		out.x = x * m[0] + y * m[4] + z * m[8]
		out.y = x * m[1] + y * m[5] + z * m[9]
		out.z = x * m[2] + y * m[6] + z * m[10]
		return out
	}

	/**
	 * Where on a view `width` by `height` a point of the world is, through the view's `viewProjection`: pixels from its
	 * top left, and how deep (0 at the near plane, 1 at the far; outside them, the point is not in view). Babylon's
	 * `ProjectToRef` with the world as it is and a viewport of the whole view
	 */
	static ProjectToRef<T extends XYZ>(point: XYZ, viewProjection: MatrixLike, width: number, height: number, out: T): T {
		Vec3.TransformCoordinatesFromFloatsToRef(point.x, point.y, point.z, viewProjection, out)
		out.x = (out.x + 1) * 0.5 * width
		out.y = (1 - out.y) * 0.5 * height
		return out
	}

	/**
	 * The point of the world at a pixel of a view and a depth (0 at the near plane, 1 at the far), through the inverse
	 * of the view's `viewProjection`: what `ProjectToRef` undoes
	 */
	static UnprojectToRef<T extends XYZ>(
		x: number,
		y: number,
		depth: number,
		inverseViewProjection: MatrixLike,
		width: number,
		height: number,
		out: T
	): T {
		return Vec3.TransformCoordinatesFromFloatsToRef((x / width) * 2 - 1, 1 - (y / height) * 2, depth, inverseViewProjection, out)
	}
}
