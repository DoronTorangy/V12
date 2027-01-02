/** What the five of the support place, the vows and the items are made of beside `parts.ts`: a picture that flies or stands there, a wall across a way */
import type { FxBand, FxColor, FxCurve, FxDef, FxPart, Gradient, ParticleDef } from '@v12-engine/client'
import { BEFORE, cooling, HELD, hot, own, type Palette, raised, shared, TORN } from './parts'

type Picture = Pick<ParticleDef, 'texture' | 'fallback'>

export const once = (...parts: FxPart[]): FxDef => ({ parts })
export const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
export const shakes = (strength: number, time = 0.3): FxPart => ({ shake: { strength, time } })
/** For as long as a cast or a wait takes */
export const meanwhile = (...parts: FxPart[]): FxPart[] => parts.map((part) => ({ ...part, for: (p) => p.time }))
/** What lasts a while only, of something that lasts: it ends by itself */
export const during = (time: number, ...parts: FxPart[]): FxPart[] => parts.map((part) => ({ ...part, for: time }))
/** Put so far to the side, up and ahead */
export const placed = (x: number, y: number, z: number, ...parts: FxPart[]): FxPart[] =>
	parts.map((part) => {
		const [dx, dy, dz] = typeof part.offset === 'function' ? [0, 0, 0] : (part.offset ?? [0, 0, 0])
		return { ...part, offset: [x + dx, y + dy, z + dz] }
	})

/** A picture that flies nose first, its right side ahead: `long` from end to end, and as high as `wide` */
export const flown = (picture: Picture, long: number, color: FxColor, wide = long, more: Partial<FxBand> = {}): FxPart => ({
	band: { shape: 'along', facing: 'camera', ...picture, from: -long / 2, to: long / 2, width: wide, color, ...more }
})
/** A picture that is there once, turned to whoever looks: it leaps up past its size, holds, and goes. `high` over the ground, before the body */
export const shown = (picture: Picture, color: Gradient, size: number, time: number, high = 1.1, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...picture,
		bursts: [{ at: 0, count: 1 }],
		lifetime: time,
		speed: 0,
		size: [
			[0, size * 0.35],
			[0.14, size * 1.15],
			[0.28, size],
			[1, size * 1.05]
		],
		color,
		alpha: [
			[0, 0],
			[0.1, 1],
			[0.65, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE * 1.5,
		...more
	}
})
/** A picture that stays on somebody, as large as it says, before the body */
export const kept = (picture: Picture, color: FxColor, size: number, high = 1.1, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...picture,
		rate: 12,
		bursts: [{ at: 0, count: 1 }],
		lifetime: 0.14,
		speed: 0,
		size,
		color,
		alpha: 1,
		blend: 'alpha',
		front: BEFORE * 1.5,
		local: true,
		...more
	}
})
/** Something that stands up across the way, `width` out on either side and so high */
export const across = (width: number, high: number, more: Partial<FxBand>): FxPart => ({
	band: { shape: 'along', facing: 'up', turn: Math.PI / 2, from: -width, to: width, width: high, ...more }
})
/** A hoop of a picture round somebody: how far out, how high up, how broad */
export const hoop = (picture: Picture, color: FxColor, radius: number, high: number, broad: number, more: Partial<FxBand> = {}): FxPart => ({
	offset: [0, high, 0],
	band: { ...picture, from: radius, to: radius, rise: broad, repeat: [3, 1], color, fadeIn: 0.12, fade: 0.25, ...more }
})
/** The same once: thrown open and torn */
export const hoopOnce = (
	picture: Picture,
	of: Palette,
	radius: readonly [number, number],
	high: number,
	broad: number,
	time: number,
	more: Partial<FxBand> = {}
): FxPart => {
	const opens: FxCurve = [
		[0, radius[0]],
		[0.35, radius[0] + (radius[1] - radius[0]) * 0.85],
		[1, radius[1]]
	]
	return {
		for: time,
		offset: [0, high, 0],
		band: { ...picture, from: opens, to: opens, rise: broad, repeat: [3, 1], color: cooling(of), alpha: HELD, erode: TORN, ...more }
	}
}
/** A whole circle of ground in a picture, for as long as it lasts */
export const disc = (picture: Picture, color: FxColor, radius: number, more: Partial<FxBand> = {}): FxPart => ({
	band: { shape: 'along', ...picture, ground: true, from: -radius, to: radius, width: radius * 2, color, fadeIn: 0.25, fade: 0.5, ...more }
})
/** A wave that runs out over a circle of ground once, in a picture: as far as it says, to the cell */
export const runsOut = (picture: Picture, of: Palette, radius: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...picture,
		ground: true,
		from: [
			[0, 0],
			[0.4, radius * 0.5],
			[1, radius * 0.72]
		],
		to: [
			[0, radius * 0.25],
			[0.35, radius * 0.9],
			[0.6, radius],
			[1, radius]
		],
		repeat: [Math.max(3, Math.round(radius * 1.4)), 1],
		color: cooling(of),
		erode: TORN,
		...more
	}
})
/** A wash of its colour over a circle or a fan that has just been hit, clearest at its edge */
export const washed = (color: string, radius: number, time: number, strength = 0.5, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		texture: 'centuries/fx/aim_fill.png',
		fallback: 'soft',
		ground: true,
		from: 0,
		to: radius,
		color: hot(color, 1.4),
		alpha: [
			[0, 0],
			[0.1, strength],
			[0.5, strength * 0.7],
			[1, 0]
		],
		...more
	}
})
/** Moths of light that fly up off somebody and are gone among themselves */
export const moths = (color: FxColor, count: number, size: number, speed = 2.4, time = 1.8): FxPart[] =>
	raised(0.8, {
		particles: {
			...own('moth'),
			flipbook: { columns: 2, rows: 2, upright: true, fps: 14, loop: true, random: true },
			shape: { type: 'sphere', radius: 0.5 },
			bursts: [{ at: 0, count }],
			lifetime: [time * 0.5, time],
			speed: [speed * 0.3, speed],
			velocity: [
				[0, 1],
				[0.3, 0.45],
				[1, 0.3]
			],
			gravity: -0.5,
			noise: 1.6,
			size: [
				[0, 0],
				[0.15, size * 0.6, size],
				[1, size * 0.5]
			],
			color,
			alpha: [
				[0, 1],
				[0.7, 1],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE
		}
	})
/** A soft glow that goes with what flies */
export const glow = (color: FxColor, size: number): FxPart => ({
	particles: { ...shared('glow', 'soft'), rate: 24, lifetime: 0.14, speed: 0, size, color, blend: 'alpha', local: true }
})

/**
 * The way a weapon really goes through the air in one of a hero's blows, measured from its far end in the clip (`folk/<id>.moves.glb`): a part of a
 * circle round `at`, tipped and rolled out of the level. Made for one 2.2 high, as all that is played on somebody
 */
export interface Swept {
	at: readonly [number, number, number]
	/** How far out its far end goes, and where what it leaves begins */
	radius: number
	inner: number
	tip: number
	roll: number
	/** Where it comes from and where it goes, round that circle (0 ahead, over 0 to the left) */
	from: number
	to: number
	/** How long before the blow lands it sets out, and how long it takes */
	before: number
	takes: number
}
/** What is left hanging where it went: thin where it began, brightest at the edge, torn and gone in a fifth of a second. Waits for the blow (`mark`) */
export const sweptBy = (
	{ at: [x, y, z], radius, inner, tip, roll, from, to, before, takes }: Swept,
	color: Gradient,
	far: Gradient,
	more: Partial<FxBand> = {},
	stays = 0.2
): FxPart => {
	const life = takes + stays
	const share = takes / life
	const way = Math.sign(to - from)
	const arc = Math.abs(to - from)
	const speed = (way * arc) / 2 / takes
	return {
		mark: 'hit',
		at: -before,
		for: life,
		offset: [x, y, z],
		band: {
			...own('slash'),
			from: [
				[0, inner],
				[share, inner],
				[1, inner + (radius - inner) * 0.55]
			],
			to: radius,
			// (its beginning stays where it is as it grows: its middle goes half as fast as its head)
			arc: [
				[0, 0.05],
				[share, arc],
				[1, arc]
			],
			turn: from,
			spin: [
				[0, speed],
				[share, speed],
				[share + 0.001, 0],
				[1, 0]
			],
			tip,
			roll,
			ends: way > 0 ? [0.75, 0.03] : [0.03, 0.75],
			color,
			far,
			erode: [
				[0, 0],
				[share, 0.05],
				[1, 1]
			],
			soft: 0.3,
			...more
		}
	}
}
/** Bits let go along the same way, where its far end is (a point of the model) */
export const shedBy = ({ before, takes }: Pick<Swept, 'before' | 'takes'>, particles: ParticleDef, point = 'edge'): FxPart => ({
	mark: 'hit',
	at: -before,
	for: takes,
	point,
	particles
})
