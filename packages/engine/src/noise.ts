/**
 * Noise that repeats: a lattice of random values that wraps around, read smoothly between them, so that whatever is
 * made of it tiles. Seeded (`Rng`), so the same seed makes the same noise everywhere. What the map generator shapes
 * its ground with; the client makes the ground's textures with the same (`packages/client`, its own copy, so that a
 * worker of the page's loads nothing of the engine)
 */
import { Rng } from './rng'

/**
 * Noise between 0 and 1 at a point, `u` and `v` 0..1 across the picture it repeats over
 *
 * @beta
 */
export type Noise2 = (u: number, v: number) => number

/**
 * A value noise that repeats every `period` cells of its lattice: between 0 and 1, smooth
 *
 * @internal
 */
export function tilingNoise(period: number, seed: number): Noise2 {
	const size = Math.max(1, Math.round(period))
	const rng = new Rng(seed)
	const values = Float32Array.from({ length: size * size }, () => rng.next())
	// written out, with no call in it: read a few hundred thousand times for a map
	return (u, v) => {
		const x = u * size
		const z = v * size
		let x0 = Math.floor(x)
		let z0 = Math.floor(z)
		const fx = x - x0
		const fz = z - z0
		x0 = ((x0 % size) + size) % size
		z0 = ((z0 % size) + size) % size
		const x1 = x0 + 1 === size ? 0 : x0 + 1
		const z1 = z0 + 1 === size ? 0 : z0 + 1
		const sx = fx * fx * (3 - 2 * fx)
		const sz = fz * fz * (3 - 2 * fz)
		const r0 = z0 * size
		const r1 = z1 * size
		const top = values[r0 + x0] + (values[r0 + x1] - values[r0 + x0]) * sx
		const bottom = values[r1 + x0] + (values[r1 + x1] - values[r1 + x0]) * sx
		return top + (bottom - top) * sz
	}
}

/**
 * Several noises, each finer and fainter than the one before: what looks like ground and not like a pattern. 0..1
 *
 * @beta
 */
export function layeredNoise(seed: number, periods: readonly number[]): Noise2 {
	const noises = periods.map((period, i) => tilingNoise(period, seed + i * 101))
	const weights = periods.map((_, i) => 1 / (1 << i))
	const total = weights.reduce((sum, weight) => sum + weight, 0)
	if (noises.length === 1) {
		const [only] = noises
		return (u, v) => only(u, v)
	}
	return (u, v) => {
		let sum = 0
		for (let i = 0; i < noises.length; i++) sum += noises[i](u, v) * weights[i]
		return sum / total
	}
}
