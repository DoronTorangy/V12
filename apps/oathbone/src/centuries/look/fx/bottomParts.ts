/** What the five of the bottom are made of beside `parts.ts`: a thing stuck in somebody, a wedge torn out of the air, bits thrown one way, a glow on a weapon */
import type { FxBand, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { ANY_WAY, BEFORE, before, fade, hot, mine, own, type Palette, shared } from './parts'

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
/** A path of something on the ground, `length` long and `width` out on either side */
export const lane = (length: number, width: number, more: Partial<FxBand>): FxPart => ({
	band: { shape: 'along', ground: true, from: 0, to: length, width: width * 2, ...more }
})
/** Thrown ahead, `side` wide to either side and as steep as `up` says */
export const ahead = (side: number, up = 0.3): NonNullable<ParticleDef['direction']> => [
	[-side, 0, 0.9],
	[side, up, 1]
]
/** The air a shot tears open: a wedge with its point ahead, and the hot line in it. Carried by what flies */
export const torn = (of: Palette, long: number, wide: number): FxPart[] =>
	(
		[
			[1, of.body, 1.5, 0.75],
			[0.5, of.heart, 1.8, 1]
		] as const
	).map(([share, color, strong, alpha]) => ({
		band: {
			shape: 'along',
			facing: 'camera',
			...own('tail'),
			from: -long * (0.5 + share / 2),
			to: wide * 0.7,
			width: wide * share,
			color: hot(color, strong),
			alpha,
			fadeIn: 0.05,
			fade: 0.14
		}
	}))
/** A glow on a weapon for as long as a state lasts */
export const onWeapon = (of: Palette, size: number, more: Partial<ParticleDef> = {}): FxPart[] => [
	{
		point: 'launch',
		particles: {
			...shared('glow', 'soft'),
			rate: 14,
			lifetime: 0.25,
			speed: 0,
			size: size * 2,
			color: fade(of.body, 0.55),
			blend: 'alpha',
			front: BEFORE,
			local: true
		}
	},
	{
		point: 'launch',
		particles: {
			...own('burst'),
			rate: 22,
			lifetime: 0.12,
			speed: 0,
			size: [[0, size, size * 1.7]],
			angle: ANY_WAY,
			color: hot(of.light, 1.5),
			alpha: 1,
			blend: 'alpha',
			front: BEFORE,
			local: true,
			...more
		}
	}
]
/** Played where its place is at that moment, and left there: for one who is thrown back by what he does, or runs on */
export const stays = (def: FxDef): FxPart => ({
	for: 0.1,
	make: ({ play, anchor, rotation, scale }) => {
		play(def, { at: { x: anchor.x, y: anchor.y, z: anchor.z }, rotation, scale })
		return { update: () => false, dispose() {} }
	}
})
/** Something that stands up on either side of the way somebody came, and a low sheet of it between: fire, a wave */
export const walled = (long: number, wide: number, high: number, more: Partial<FxBand>): FxPart[] =>
	[-1, 1].map((side) => ({
		offset: [side * wide, 0, 0],
		band: {
			shape: 'along',
			facing: 'up',
			from: -long,
			to: 0.3,
			width: high,
			ends: [0.7, 0.15],
			fadeIn: 0.04,
			fade: 0.3,
			...more
		}
	}))
/** Drops with the light in them, drawn out the way they fly: brighter than `drops`, whose grey is lost on a lit ground */
export const spray = (of: Palette, count: number, speed: number, size: number, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		...own('drop'),
		shape: { type: 'hemisphere', radius: 0.3 },
		bursts: [{ at: 0, count }],
		lifetime: [0.35, 0.75],
		speed: [speed * 0.35, speed],
		gravity: 13,
		billboard: 'stretched',
		stretch: [1.4, 2.4],
		size: [
			[0, size * 0.6, size],
			[1, size * 0.2]
		],
		color: [hot(of.heart, 2), hot(of.light, 2)],
		alpha: 1,
		blend: 'alpha',
		...more
	}
})
/** What goes in on one side of somebody and comes out on the other: the line of it through them, and what it takes along. Played turned the way it flew */
export const through = (of: Palette, long: number, wide: number, time = 0.22): FxPart[] =>
	(
		[
			[1, of.body, 1.6, 0.9],
			[0.45, of.heart, 2, 1]
		] as const
	).map(([share, color, strong, alpha]) => ({
		for: time,
		band: {
			shape: 'along',
			facing: 'camera',
			...mine('thrust'),
			from: [
				[0, -long * 0.25],
				[1, long * 0.45 * share]
			],
			to: [
				[0, long * 0.3],
				[0.35, long * share],
				[1, long * share]
			],
			width: [
				[0, wide * share],
				[0.3, wide * share * 1.3],
				[1, wide * share * 0.3]
			],
			color: hot(color, strong),
			alpha: [
				[0, alpha],
				[0.5, alpha],
				[1, 0]
			]
		}
	}))
/** What a shot does where it goes in, drawn before whoever it goes into: a hero is wide, and hides it */
export const goesIn = (...parts: FxPart[]): FxDef => once(...before(0, ...parts))
/** One after another under whoever it is on as they go, left where they trod: nothing while they stand */
export const prints = (def: FxDef, every = 0.75, apart = 0.22): FxPart => ({
	make: ({ play, anchor, scale }) => {
		let [x, z, side, over] = [anchor.x, anchor.z, 1, false]
		return {
			update() {
				const [dx, dz] = [anchor.x - x, anchor.z - z]
				const far = Math.hypot(dx, dz)
				if (!over && far >= every) {
					// (one who was thrown or carried a long way trod nowhere between)
					if (far < every * 4) {
						const [ax, az] = [(dz / far) * apart * side, (-dx / far) * apart * side]
						play(def, { at: { x: anchor.x + ax, z: anchor.z + az }, rotation: Math.atan2(dx, dz), scale })
					}
					;[x, z, side] = [anchor.x, anchor.z, -side]
				}
				return !over
			},
			stop() {
				over = true
			},
			dispose() {}
		}
	}
})
/** Something long stuck in the ground, leaning: a quill, an arrow. So far to the side and ahead */
export const planted = (x: number, z: number, high: number, lean: number, band: Partial<FxBand>): FxPart => ({
	offset: [x, 0, z],
	band: { shape: 'along', facing: 'camera', from: 0, to: lean, rise: high, width: high * 0.3, ...mine('quill'), fadeIn: 0.06, fade: 0.7, ...band }
})
