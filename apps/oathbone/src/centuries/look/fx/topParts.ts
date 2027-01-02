/** What the five of the top are made of beside `parts.ts` */
import type { FxBand, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import type { gold } from './colors'
import { gather, type Gradient, kindled, own, ribbon } from './parts'

export const once = (...parts: FxPart[]): FxDef => ({ parts })
export const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
export const shakes = (strength: number, time = 0.3): FxPart => ({ shake: { strength, time } })
/** What a blow is swung with, while it is being swung: light drawn in to it, and the trail of where it goes */
export const swung = (of: typeof gold, size = 1): FxDef =>
	once(gather(of, 1.1 * size, 46, 0.18), kindled(of, 1.2 * size), ribbon(of.light, 0.6 * size, 0.3))

export interface Swing {
	/** How far it reaches, and how much of that is air between it and who swings */
	length?: number
	inner?: number
	angle?: number
	/** 1 from the left to the right, -1 back again */
	way?: 1 | -1
	high?: number
	time?: number
}
/**
 * A weapon's way through the air, as the blow lands: an edge that runs round and what it leaves behind, of any picture. Played on who strikes, who is
 * drawn larger than it says: about 1.6 is as far as an arm with something in it goes
 */
export const swipe = (
	color: Gradient,
	far: Gradient,
	{ length = 1.7, inner = 0.5, angle = 2.3, way = 1, high = 1, time = 0.3 }: Swing = {},
	more: Partial<FxBand> = {}
): FxPart => ({
	offset: [0, high, 0],
	for: time,
	band: {
		...own('slash'),
		from: [
			[0, length * inner],
			[1, length * (inner + 0.25)]
		],
		to: [
			[0, length * 0.9],
			[0.2, length],
			[1, length * 1.06]
		],
		arc: [
			[0, angle * 0.35],
			[0.3, angle],
			[1, angle * 0.8]
		],
		turn: -way * angle * 0.22,
		spin: [
			[0, (way * angle * 0.22) / (time * 0.2)],
			[0.3, way * 0.8],
			[1, 0]
		],
		narrow: 0.85,
		ends: way > 0 ? [0.55, 0.04] : [0.04, 0.55],
		color,
		far,
		erode: [
			[0, 0],
			[0.35, 0.08],
			[1, 1]
		],
		...more
	}
})
/** For as long as a cast or a wait takes */
export const meanwhile = (...parts: FxPart[]): FxPart[] => parts.map((part) => ({ ...part, for: (p) => p.time }))
/** A path on the ground: from so far behind to so far ahead, `width` out on either side */
export const strip = (from: number, to: number, width: number, more: Partial<FxBand>): FxPart => ({
	band: { shape: 'along', ground: true, from, to, width: width * 2, ...more }
})
/** Thrown ahead: so wide to either side, and as steep as `up` says */
export const ahead = (side: number, up = 0.4): NonNullable<ParticleDef['direction']> => [
	[-side, 0.05, 0.7],
	[side, up, 1]
]
