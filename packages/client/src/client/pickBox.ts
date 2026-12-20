/**
 * The last resort of a pick by ray (EDF1): where the ray goes through a model's holes (a canopy's leaves cut out of
 * their cards, a fence's gaps) and so hits none of its triangles, the box the model is drawn in is what is hit
 */

/**
 * A ray as a pick by box takes it (`DoodadView.boxHit`, `EntityRenderer.staticBoxHit`): where it starts and which way it
 * goes, of length 1 (a distance along it is in the world's units). A Babylon `Ray` is one
 *
 * @beta
 */
export interface PickRay {
	/** Where the ray starts, in world units */
	origin: { x: number; y: number; z: number }
	/** Which way the ray goes, a vector of length 1 */
	direction: { x: number; y: number; z: number }
}

/**
 * How far along a ray it first meets a box (from its start, or 0 where it starts inside it), or nothing where it does
 * not: the slabs' test, in whatever space the box and the ray are both given in
 *
 * @internal
 */
export function rayHitsBox(
	ox: number,
	oy: number,
	oz: number,
	dx: number,
	dy: number,
	dz: number,
	minX: number,
	minY: number,
	minZ: number,
	maxX: number,
	maxY: number,
	maxZ: number
): number | undefined {
	let near = 0
	let far = Infinity
	// each axis's pair of planes, the ray between them from `near` to `far`
	const slab = (o: number, d: number, min: number, max: number): boolean => {
		if (Math.abs(d) < 1e-12) return o >= min && o <= max
		let a = (min - o) / d
		let b = (max - o) / d
		if (a > b) [a, b] = [b, a]
		if (a > near) near = a
		if (b < far) far = b
		return near <= far
	}
	if (!slab(ox, dx, minX, maxX) || !slab(oy, dy, minY, maxY) || !slab(oz, dz, minZ, maxZ)) return undefined
	return near
}

/**
 * Whether a ray (its direction of length 1) passes within `radius` of a point ahead of it, or around it: the cheap
 * test before a box's, for thousands of things
 *
 * @internal
 */
export function rayNearSphere(ray: PickRay, cx: number, cy: number, cz: number, radius: number): boolean {
	const { origin: o, direction: d } = ray
	const tx = cx - o.x
	const ty = cy - o.y
	const tz = cz - o.z
	const along = tx * d.x + ty * d.y + tz * d.z
	const squared = tx * tx + ty * ty + tz * tz
	// behind the ray's start, and the start outside it
	if (along < 0 && squared > radius * radius) return false
	return squared - along * along <= radius * radius
}
