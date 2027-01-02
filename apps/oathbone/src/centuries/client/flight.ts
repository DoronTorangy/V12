/** A camera's way through several shots in one move: past each at its moment, never stopping at one, slow only out of the first and into the last */
import type { Shot } from '../../menu/stage/camera'
import { clamp } from '../../menu/stage/motion'

export interface Key {
	/** Seconds from the beginning */
	at: number
	shot: Shot
}

const numbers = ({ eye, look, lens }: Shot): number[] => [eye.x, eye.z, eye.h, look.x, look.z, look.h, lens]

/** The shot at any moment of the way. Where a number turns round between two stretches it comes to rest there, so that nothing swings past a shot */
export function flight(keys: readonly Key[]): (seconds: number) => Shot {
	const points = keys.map(({ shot }) => numbers(shot))
	const pace = (from: number, number: number) => (points[from + 1][number] - points[from][number]) / (keys[from + 1].at - keys[from].at)
	const slopes = points.map((point, key) =>
		point.map((_, number) => {
			if (!key || key === keys.length - 1) return 0
			const [before, after] = [pace(key - 1, number), pace(key, number)]
			// (the harmonic mean: a way that only rises stays one that only rises)
			return before * after > 0 ? (2 * before * after) / (before + after) : 0
		})
	)
	return (seconds) => {
		const after = keys.findIndex(({ at }) => at > seconds)
		if (after <= 0) return keys[after ? keys.length - 1 : 0].shot
		const from = after - 1
		const long = keys[after].at - keys[from].at
		const t = clamp((seconds - keys[from].at) / long)
		const [t2, t3] = [t * t, t * t * t]
		const [x, z, h, lx, lz, lh, lens] = points[from].map(
			(value, number) =>
				value * (2 * t3 - 3 * t2 + 1) +
				slopes[from][number] * long * (t3 - 2 * t2 + t) +
				points[after][number] * (3 * t2 - 2 * t3) +
				slopes[after][number] * long * (t3 - t2)
		)
		return { eye: { x, z, h }, look: { x: lx, z: lz, h: lh }, lens, near: keys[from].shot.near }
	}
}
