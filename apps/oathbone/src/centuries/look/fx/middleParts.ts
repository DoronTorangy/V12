/** What the five of the middle are made of beside `parts.ts`: what stands across a way, what crackles, what a great one shakes */
import type { FxBand, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { ANY_WAY, BEFORE, hot, own, type Palette } from './parts'

export const once = (...parts: FxPart[]): FxDef => ({ parts })
export const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
export const shakes = (strength: number, time = 0.3): FxPart => ({ shake: { strength, time } })
/** For as long as a cast or a wait takes */
export const meanwhile = (...parts: FxPart[]): FxPart[] => parts.map((part) => ({ ...part, for: (p) => p.time }))
/** Put so far to the side, up and ahead */
export const placed = (x: number, y: number, z: number, ...parts: FxPart[]): FxPart[] =>
	parts.map((part) => {
		const [dx, dy, dz] = typeof part.offset === 'function' ? [0, 0, 0] : (part.offset ?? [0, 0, 0])
		return { ...part, offset: [x + dx, y + dy, z + dz] }
	})

/** Something that stands up across the way, `width` out on either side and so high */
export const across = (width: number, high: number, more: Partial<FxBand>): FxPart => ({
	band: { shape: 'along', facing: 'up', turn: Math.PI / 2, from: -width, to: width, width: high, ...more }
})
/** A path of something on the ground, `length` long and `width` out on either side */
export const lane = (length: number, width: number, more: Partial<FxBand>): FxPart => ({
	band: { shape: 'along', ground: true, from: 0, to: length, width: width * 2, ...more }
})
/** A picture of the folk's lightning, any of its four */
export const fork = { ...own('lightning'), flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true } } as const
/** Small bolts that run over somebody or something: so many a second, or `count` at once */
export const crackling = (of: Palette, rate: number, size: number, radius = 0.6, high = 1.6, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, 0.4, 0],
	particles: {
		...fork,
		shape: { type: 'cylinder', radius, height: high },
		rate,
		lifetime: [0.07, 0.16],
		speed: 0,
		angle: ANY_WAY,
		size: [size * 0.7, size * 1.2],
		color: [
			[0, hot(of.heart, 2)],
			[0.5, hot(of.light, 1.6)],
			[1, hot(of.body, 1.4)]
		],
		alpha: [
			[0, 1],
			[0.7, 0.9],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE * 1.5,
		...more
	}
})
/** Moths let go of: they beat their wings, and wander. `rate` in place of a burst for what lasts */
export const moths = (color: string, count: number, size: number, speed: number, time = 2, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, 1, 0],
	particles: {
		...own('moth'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 14, random: true, loop: true },
		shape: { type: 'sphere', radius: 0.5 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.5, time],
		speed: [speed * 0.4, speed],
		velocity: [
			[0, 1],
			[0.3, 0.4],
			[1, 0.3]
		],
		noise: { strength: 2.4, scale: 1.6 },
		gravity: -0.5,
		size: [
			[0, size * 0.3],
			[0.15, size * 0.7, size],
			[1, size * 0.5, size * 0.8]
		],
		angle: [-0.6, 0.6],
		rotation: [-1, 1],
		color,
		alpha: [
			[0, 1],
			[0.8, 1],
			[1, 0]
		],
		blend: 'alpha',
		...more
	}
})
/** Tongues of fire in this colour: so many a second, all over a circle `radius` wide, from the ground up */
export const tongues = (of: Palette, rate: number, size: number, radius: number, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		texture: 'folk/palefire.webp',
		fallback: 'flame',
		flipbook: { columns: 8, rows: 4, upright: true, fps: 21, random: true, loop: true },
		billboard: 'up',
		stretch: 0.66,
		shape: { type: 'cylinder', radius, height: 0.1 },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.6, 1],
		speed: [0, 0.3],
		size: [
			[0, size * 0.5],
			[0.25, size * 0.8, size * 1.15],
			[1, size * 0.7]
		],
		color: [
			[0, hot(of.heart, 1.3)],
			[0.3, hot(of.light, 1.2)],
			[0.7, of.body],
			[1, of.deep]
		],
		alpha: [
			[0, 0],
			[0.25, 0.9],
			[0.6, 0.8],
			[1, 0]
		],
		blend: 'alpha',
		angle: [-0.1, 0.1],
		...more
	}
})
