/** What the five of the jungle are made of beside `parts.ts`: the way of a weapon through the air, bits torn up, what stays on the ground behind somebody */
import type { FxBand, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { BEFORE, hot, own, type Palette } from './parts'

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

export interface Swing {
	/** How far round it goes, and from which side: 1 from the left, -1 from the right */
	arc?: number
	way?: number
	/** Tipped down in front, rolled to a side */
	tip?: number
	roll?: number
	high?: number
	broad?: number
	time?: number
	picture?: Pick<FxBand, 'texture' | 'fallback'>
}
/** What a weapon leaves in the air before whoever swings it: the body of it in its colour, and the edge, hotter and thinner. Gone in shreds from where it began */
export const swing = (
	of: Palette,
	reach: number,
	{ arc = 2.4, way = 1, tip = 0.12, roll = 0, high = 1, broad = 0.5, time = 0.26, picture = own('slash') }: Swing = {}
): FxPart[] =>
	(
		[
			[1, broad, of.body, of.body, 1.7, 0],
			[1.03, broad * 0.34, of.light, of.light, 1.8, 0.04]
		] as const
	).map(([share, wide, from, to, strong, up]) => ({
		offset: [0, high + up, 0],
		for: time,
		band: {
			...picture,
			from: [
				[0, reach * (1 - wide) * 0.92],
				[1, reach * (1 - wide * 0.55)]
			],
			to: [
				[0, reach * share * 0.9],
				[0.25, reach * share],
				[1, reach * share * 1.06]
			],
			arc: [
				[0, arc * 0.35],
				[0.3, arc],
				[1, arc]
			],
			ends: way > 0 ? [0.75, 0.03] : [0.03, 0.75],
			turn: 0,
			tip,
			roll: roll * way,
			color: hot(from, strong),
			far: hot(to, strong),
			erode: [
				[0, 0],
				[0.55, 0.06],
				[1, 1]
			]
		}
	}))

/** Clods thrown up out of the ground */
export const clods = (colors: readonly [string, string], count: number, speed: number, size = 0.4, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, 0.15, 0],
	particles: {
		...own('shard'),
		fallback: 'dot',
		flipbook: { columns: 4, rows: 1, fps: 0, random: true },
		shape: { type: 'hemisphere', radius: 0.5 },
		bursts: [{ at: 0, count }],
		lifetime: [0.5, 0.9],
		speed: [speed * 0.4, speed],
		gravity: 12,
		size: [
			[0, size * 0.5, size],
			[0.8, size * 0.5, size],
			[1, 0]
		],
		angle: [0, 6.28],
		rotation: [-8, 8],
		color: [[0, colors[0], colors[1]]],
		blend: 'alpha',
		lit: true,
		...more
	}
})
/** One picture that is there at once, past its size, and gone: before whoever it is on */
export const shown = (
	picture: Pick<ParticleDef, 'texture' | 'fallback'>,
	color: string,
	size: number,
	time: number,
	{ angle = 0, strong = 1.6, high = 1.1, grows = 1.15 } = {}
): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...picture,
		bursts: [{ at: 0, count: 1 }],
		lifetime: time,
		speed: 0,
		angle: [angle, angle],
		size: [
			[0, size * 0.5],
			[0.2, size * 1.08],
			[0.4, size],
			[1, size * grows]
		],
		color: hot(color, strong),
		alpha: [
			[0, 0.4],
			[0.1, 1],
			[0.55, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE * 1.5
	}
})
/** What somebody leaves lying on the ground as they go: pictures of it, one after another, each there for `time` */
export const strewn = (
	picture: Pick<ParticleDef, 'texture' | 'fallback' | 'flipbook'>,
	rate: number,
	size: number,
	time: number,
	more: Partial<ParticleDef> = {}
): FxPart => ({
	offset: [0, 0.07, 0],
	particles: {
		...picture,
		rate,
		shape: { type: 'box', size: [0.5, 0, 0] },
		lifetime: time,
		speed: 0,
		billboard: 'flat',
		angle: [0, 6.28],
		size: [
			[0, size * 0.3],
			[0.12, size],
			[0.75, size],
			[1, size * 0.6]
		],
		alpha: [
			[0, 0],
			[0.08, 1],
			[0.7, 0.9],
			[1, 0]
		],
		blend: 'alpha',
		...more
	}
})

/** One of a row's own numbers between two, the same each time: what grows, tears or burns is never even */
export const uneven = (i: number, from: number, to: number, which = 0): number => {
	const any = Math.sin(i * 12.9898 + which * 78.233 + 1.7) * 43758.5453
	return from + (any - Math.floor(any)) * (to - from)
}
