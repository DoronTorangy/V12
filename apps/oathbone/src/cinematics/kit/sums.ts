/** The sums the kit is made with: values between moments, chances that are the same every time, places for a crowd */
import type { Vec2 } from '@v12-engine/engine'

export const RADIANS = Math.PI / 180
export const clamp = (value: number, least = 0, most = 1) => Math.min(Math.max(value, least), most)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** The short way round from one heading to another, `t` of the way */
export const turn = (a: number, b: number, t: number) => a + (((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * t

/** One heading off another, the short way: -π to π */
export const off = (yaw: number, from: number) => turn(from, yaw, 1) - from

/** How a move goes from its start to its end: steadily, or slowly out of and into rest */
export type Ease = 'steady' | 'soft' | 'in' | 'out'
export const EASES: Record<Ease, (t: number) => number> = {
	steady: (t) => t,
	soft: (t) => t * t * (3 - 2 * t),
	in: (t) => t * t,
	out: (t) => 1 - (1 - t) * (1 - t)
}

/** A value said at some moments, and what it is between them */
export class Keys {
	private readonly keys: { at: number; value: number; ease: Ease }[] = []

	constructor(private readonly rest: number) {}

	/** `value` at `at`, reached from the key before along `ease`; with `over`, it stays what it was until `at - over` */
	key(at: number, value: number, over?: number, ease: Ease = 'soft'): void {
		if (over !== undefined) this.keys.push({ at: at - over, value: this.at(at - over), ease: 'steady' })
		this.keys.push({ at, value, ease })
		this.keys.sort((a, b) => a.at - b.at)
	}

	at(time: number): number {
		const { keys } = this
		if (!keys.length) return this.rest
		if (time <= keys[0].at) return keys[0].value
		for (let i = 1; i < keys.length; i++) {
			const [before, after] = [keys[i - 1], keys[i]]
			if (time < after.at) return mix(before.value, after.value, EASES[after.ease]((time - before.at) / (after.at - before.at || 1)))
		}
		return keys[keys.length - 1].value
	}
}

/** A number from 0 to 1 of a whole number, the same every time: what a crowd is scattered and set apart by */
export function chance(n: number): number {
	const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
	return x - Math.floor(x)
}

/** So many places round a middle, no two nearer than `apart`, loosely: where a crowd stands, never in rows */
export function scattered(middle: Vec2, count: number, apart: number, radius: number, seed = 1): Vec2[] {
	const places: Vec2[] = []
	for (let tried = 0; places.length < count && tried < count * 60; tried++) {
		const [far, round] = [Math.sqrt(chance(seed * 977 + tried * 2)) * radius, chance(seed * 977 + tried * 2 + 1) * 2 * Math.PI]
		const place = { x: middle.x + Math.sin(round) * far, z: middle.z + Math.cos(round) * far }
		if (places.every((other) => Math.hypot(other.x - place.x, other.z - place.z) >= apart)) places.push(place)
	}
	return places
}
