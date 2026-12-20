/** Cutting a model into pieces of itself (the debris' `shatter`, the client's and lite's), with nothing of any renderer's */

/**
 * Cuts a model into `count` pieces: its triangles, given by their middles (x, y, z of each, one after the other), go
 * to the nearest of `count` seeds spread out over the model (each the triangle furthest from the seeds before it, from
 * one picked at random). Returns which piece each triangle is in, 0 up. Fewer pieces for fewer triangles
 */
export function fracture(middles: ArrayLike<number>, count: number, random = Math.random): Int32Array {
	const triangles = Math.floor(middles.length / 3)
	const piece = new Int32Array(triangles)
	if (!triangles) return piece
	const nearest = new Float64Array(triangles).fill(Infinity)
	let seed = Math.floor(random() * triangles)
	for (let k = 0; k < Math.min(count, triangles); k++) {
		const sx = middles[seed * 3]
		const sy = middles[seed * 3 + 1]
		const sz = middles[seed * 3 + 2]
		let furthest = -1
		let next = seed
		for (let t = 0; t < triangles; t++) {
			const dx = middles[t * 3] - sx
			const dy = middles[t * 3 + 1] - sy
			const dz = middles[t * 3 + 2] - sz
			const distance = dx * dx + dy * dy + dz * dz
			if (distance < nearest[t]) {
				nearest[t] = distance
				piece[t] = k
			}
			if (nearest[t] > furthest) {
				furthest = nearest[t]
				next = t
			}
		}
		// every triangle has a seed on it: there is no further one to cut
		if (furthest <= 0) break
		seed = next
	}
	return piece
}
