/** How the menus' things move: springs with weight, eases whatever the frame's length, and where a turned thing's own points are */

/** A value that springs towards where it is sent: past it and back, as a thing with weight does */
export class Spring {
	speed = 0

	constructor(
		public value: number,
		private readonly stiffness = 120,
		private readonly damping = 9
	) {}

	to(target: number, dt: number): number {
		// (in small steps: a long frame does not throw it off)
		for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
			const step = Math.min(left, 1 / 120)
			this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * step
			this.value += this.speed * step
		}
		return this.value
	}

	/** A push: it swings from it by itself */
	kick(by: number): void {
		this.speed += by
	}

	/** Where it is sent, at once: for who asked for less motion */
	snap(target: number): void {
		this.value = target
		this.speed = 0
	}
}

/** Towards a value at a rate, smoothly, whatever the frame's length */
export const ease = (value: number, target: number, rate: number, dt: number): number => value + (target - value) * (1 - Math.exp(-rate * dt))

export const clamp = (value: number, least = 0, most = 1): number => Math.min(most, Math.max(least, value))
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** 0 to 1, slowly out of rest and into it */
export const soft = (t: number): number => {
	const c = clamp(t)
	return c * c * (3 - 2 * c)
}

export interface Point {
	x: number
	y: number
	z: number
}

/**
 * Where a point of a thing's own (across, up, deep) is in the world, the thing standing at `at` turned as the kit turns
 * a copy: rolled about its depth, then pitched about its width, then turned about the world's up
 */
export function placed(at: Point, yaw: number, pitch: number, roll: number, own: Point): Point {
	const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
	return {
		x: at.x + own.x * (cr * cy + sr * sp * sy) + own.y * (-sr * cy + cr * sp * sy) + own.z * cp * sy,
		y: at.y + own.x * sr * cp + own.y * cr * cp - own.z * sp,
		z: at.z + own.x * (-cr * sy + sr * sp * cy) + own.y * (sr * sy + cr * sp * cy) + own.z * cp * cy
	}
}

/** A number from a seed, 0 to 1, the same each time: what the menus' small differences come from */
export function dice(seed: number): () => number {
	let state = seed * 2654435761 || 1
	return () => {
		state ^= state << 13
		state ^= state >>> 17
		state ^= state << 5
		return ((state >>> 0) % 100000) / 100000
	}
}
