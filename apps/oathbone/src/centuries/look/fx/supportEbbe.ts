/** Ebbe, the Drumcaller: a beat is seen go through the air and over the ground, and his sons and their names are painted on it */
import type { FxBand, FxPart } from '@v12-engine/client'
import { mending, PALETTES } from './colors'
import {
	BEFORE,
	BREAST,
	after,
	arrows,
	before,
	cloud,
	cooling,
	dusted,
	fade,
	fan,
	flare,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mends,
	mine,
	moting,
	over,
	own,
	raised,
	ribbon,
	rising,
	sparks,
	stamp,
	type Palette,
	shared
} from './parts'
import { REST } from '../../heroes/ebbe'
import { CHEER, type Effects, RAISE, SLICE, spell, type Spells, ULTIMATE, wears } from './style'
import { hoop, hoopOnce, kept, lasts, meanwhile, once, runsOut, shakes, shown, washed } from './supportParts'

const drum = PALETTES.drumcaller
/** The dark of the skin between what is painted on it */
const hide: Palette = { deep: '#3a1c10', body: '#a8582c', light: '#f0b070', heart: '#fff0d0' }
const DUST = '#c9b48c'
const skin = mine('drumskin')
const beat = mine('beat')
const names = mine('names')

/** What his beats cover: ahead of him, farther the second time; round him; and where nobody may speak */
const AHEAD = { long: 5, again: 8.5, wide: 1.1 }
const QUICK = 7
/** The ring of The Rest, and when its beats fall: as the rules have it */
const { wide: RING, wider: WIDER, beats: FALLS } = REST
const LAST = FALLS[FALLS.length - 1]

/** Earth and grass, as the ground is torn */
const EARTH = '#8a6a44'
const GRASS = '#93a24e'
/**
 * A beat in the ground: what lies on it leaps as on the skin of a drum, and the dust goes before it as far as the beat reaches, and hangs there. No line
 * is drawn round it: where the dust stops is where it stops. `strong` from 0 to 1
 */
const ground = (reaches: number, strong: number): FxPart[] => [
	// (dust: off fast, and standing where it got to)
	...[
		[1, 62, 2.1],
		[0.72, 22, 1.5]
	].map(([share, count, size]): FxPart => ({
		offset: [0, 0.35, 0],
		particles: {
			...own('billow'),
			flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
			shape: { type: 'ring', radius: 0.7 },
			bursts: [{ at: 0, count: Math.round(count * (reaches / RING)) }],
			lifetime: [1.05, 1.15],
			speed: [((reaches * share - 1.2) / 0.27) * 0.86, (reaches * share - 1.2) / 0.27],
			velocity: [
				[0, 1],
				[0.25, 0.5],
				[0.4, 0.04],
				[1, 0.02]
			],
			size: [
				[0, size * 0.3, size * 0.5],
				[0.3, size * 0.7, size * (1 + strong * 0.3)],
				[1, size, size * (1.5 + strong * 0.3)]
			],
			angle: [0, 6.28],
			rotation: [
				[0, -1.5, 1.5],
				[1, 0]
			],
			color: [fade('#cdb98c', 0.95), fade('#ae9a74', 0.5)],
			alpha: [
				[0, 0.4],
				[0.3, 0.55],
				[0.6, 0.36],
				[1, 0]
			],
			blend: 'alpha',
			gravity: -0.15
		}
	})),
	// (the grass is pressed outwards under it, farther here and less far there)
	...[0.97, 0.86, 1.02, 0.9, 0.99, 0.84].map((far, i): FxPart => {
		const at = reaches * far
		return {
			at: (i % 3) * 0.02,
			for: 1.25,
			band: {
				...mine('grassblast'),
				ground: true,
				from: [
					[0, 0.2],
					[0.12, at * 0.5],
					[0.24, at - 1.9],
					[1, at - 1.7]
				],
				to: [
					[0, 0.8],
					[0.12, at * 0.8],
					[0.24, at],
					[1, at]
				],
				turn: (i * Math.PI) / 3 + 0.2,
				arc: 1.25,
				ends: 0.3,
				repeat: [3, 1],
				color: GRASS,
				far: '#cdbb80',
				alpha: [
					[0, 1],
					[0.5, 1],
					[1, 0]
				],
				erode: [
					[0, 0],
					[0.45, 0],
					[1, 0.9]
				]
			}
		}
	}),
	// (and stones, crumbs and torn grass leap up everywhere, and fall)
	...(
		[
			['shard', EARTH, 34, 0.34, 7],
			['splinter', GRASS, 22, 0.36, 5.5]
		] as const
	).map(([picture, color, count, size, speed]): FxPart => ({
		offset: [0, 0.1, 0],
		particles: {
			...own(picture),
			flipbook: { columns: 4, rows: 1, upright: true, fps: 0, random: true },
			shape: { type: 'cylinder', radius: reaches * 0.9, height: 0.1 },
			direction: [
				[-0.12, 1, -0.12],
				[0.12, 1, 0.12]
			],
			bursts: [{ at: 0.03, count: Math.round(count * (0.6 + strong * 0.6)) }],
			lifetime: [0.55, 0.85],
			speed: [speed * 0.45 * (0.6 + strong * 0.5), speed * (0.6 + strong * 0.5)],
			gravity: 15,
			size: [size * 0.5, size],
			angle: [0, 6.28],
			rotation: [-9, 9],
			color,
			alpha: [
				[0, 1],
				[0.85, 1],
				[1, 0]
			],
			blend: 'alpha',
			lit: true
		}
	})),
	{
		decal: {
			...own('cracks'),
			size: [1.7 + strong * 0.6, 2.6 + strong * 1.2],
			count: Math.round(4 + strong * 4),
			spread: reaches * 0.72,
			color: '#2a1a1098',
			time: 3.4,
			fade: 1.6
		}
	}
]
/** His sons come up out of the ground about him and strike with him: how many of the four, how tall, for how long */
const sons = (many: number, tall: number, time: number): FxPart[] =>
	[0, 1, 2, 3].slice(0, many).map((i): FxPart => {
		const way = Math.PI * (0.25 + 0.5 * ((i * 3) % 4))
		return {
			at: 0.02 * i,
			offset: [Math.sin(way) * 4.3, tall * 0.34, Math.cos(way) * 4.3],
			particles: {
				...mine('son'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: time,
				direction: [0, 1, 0],
				speed: tall * 0.55,
				velocity: [
					[0, 1],
					[0.25, 0.5],
					[0.5, 0.1],
					[1, 0.35]
				],
				billboard: 'up',
				size: [
					[0, tall * 0.5],
					[0.12, tall * 1.1],
					[0.25, tall],
					[1, tall * 1.06]
				],
				color: [
					[0, hot(drum.heart, 1.3)],
					[0.25, hot(drum.body, 1.7)],
					[1, hot(drum.body, 1.5)]
				],
				alpha: [
					[0, 0],
					[0.08, 1],
					[0.55, 0.95],
					[1, 0]
				],
				blend: 'alpha'
			}
		}
	})
/** How large his great drum is as the beats go on: it swells with each, and the next finds it larger */
const swells = (size: number, sunk = 0): [number, number][] => [
	[0, sunk],
	[0.05, size * 0.72],
	[0.11, size * 0.6],
	[0.49, size * 0.6],
	[0.53, size * 0.98],
	[0.6, size * 0.8],
	[0.96, size * 0.8],
	[1, size * 1.1]
]
const TALL = 1.9
/** It stands behind him between the beats, half as wide again as he is tall */
const greatDrum: FxPart[] = [
	{
		for: LAST,
		offset: [0, -0.05, 3],
		band: {
			...mine('drumside'),
			from: swells(1.5, 0.3),
			to: swells(1.75, 0.3),
			rise: swells(TALL),
			bulge: 0.12,
			repeat: [3, 1],
			color: '#e8a468',
			lit: true,
			fade: 0.35
		}
	},
	{
		for: LAST,
		path: (age: number) => {
			const at = age / LAST
			const keys = swells(TALL)
			const next = Math.max(
				1,
				keys.findIndex(([time]) => time >= at)
			)
			const [[from, low], [to, high]] = [keys[next - 1], keys[next] ?? keys[keys.length - 1]]
			return [0, -0.05 + low + (high - low) * Math.min(1, Math.max(0, (at - from) / (to - from || 1))), 3] as const
		},
		band: {
			shape: 'along',
			...mine('drumhead'),
			from: swells(1).map(([at, size]) => [at, -1.78 * size]),
			to: swells(1.78),
			width: swells(3.56),
			color: '#f6d8a4',
			lit: true,
			fade: 0.35
		}
	}
]
/** Over him, where all can see it, his drum and the stick that falls on it: they meet as the next beat does, and it shines for as long as he may press */
const counting: FxPart[] = FALLS.flatMap((falls, i): FxPart[] => {
	const since = i ? FALLS[i - 1] + REST.late : 0.2
	const opens = falls - REST.early
	const sign = { order: 2, front: BEFORE }
	const swing = (from: number) => (age: number) => {
		const left = Math.max(0, 1 - (age + from - since) / (falls - since))
		return [0.35 * left, 1.5 * left ** 0.6, 0] as const
	}
	return [
		{ at: since, for: opens - since, ...kept(mine('sign_drum'), hot(drum.body, 1), 1, 3.5, sign) },
		{ at: since, for: opens - since, path: swing(since), ...kept(mine('mallet'), hot(drum.light, 1.1), 0.95, 4.15, sign) },
		{ at: opens, for: REST.early + REST.late, ...kept(mine('sign_drum'), hot(drum.light, 1.35), 1.7, 3.5, sign) },
		{ at: opens, for: REST.early + REST.late, path: swing(opens), ...kept(mine('mallet'), hot('#ffffff', 1.3), 1.5, 4.4, sign) },
		{ at: opens, for: REST.early + REST.late, ...kept(shared('glow', 'soft'), fade(drum.body, 0.8), 3, 3.5, { ...sign, order: 1 }) }
	]
})
/** The head of his drum struck, on the ground under him: it leaps and trembles */
const struck = (of: Palette, radius: number, time = 0.5): FxPart => stamp('drumskin', cooling(of), radius, time, { ...skin, spin: 0.5 })
/** A beat that goes out through a fan, seen in the air over its ground: walls of it one behind another */
const wave = (of: Palette, length: number, high: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...beat,
		from: [
			[0, 0.3],
			[0.5, length * 0.62],
			[1, length * 0.8]
		],
		to: [
			[0, 0.6],
			[0.5, length * 0.9],
			[1, length]
		],
		rise: [
			[0, high * 0.4],
			[0.5, high],
			[1, high * 0.5]
		],
		arc: AHEAD.wide,
		ends: 0.08,
		color: cooling(of),
		far: '#ffffff',
		alpha: [
			[0, 1],
			[0.6, 0.9],
			[1, 0]
		],
		...more
	}
})
/** What a beat does to the ground ahead of him, `strong` from 0 to 1 */
const thunder = (length: number, strong: number): FxPart[] => [
	...[0, 0.07, 0.14].flatMap((at, i) => after(at, wave(i ? drum : hide, length, 1.1 * strong, 0.42, { alpha: [strong, 0], repeat: [3, 1] }))),
	fan(drum, length, AHEAD.wide, 0.45, { ...beat, repeat: [3, 1] }),
	washed(drum.body, length, 0.4, 0.34 * strong, { arc: AHEAD.wide, ends: 0.05 }),
	...[0.35, 0.62, 0.88].flatMap((share, i) =>
		after(0.05 * i, {
			...cloud(DUST, Math.round(5 * strong), 0.9, 2, 0.7, { shape: { type: 'cylinder', radius: length * share * 0.45, height: 0.1 } }),
			offset: [0, 0.3, length * share]
		})
	)
]

/** A beat on its way: bows of sound one behind another, each smaller than the one before it, as one draws them */
const bows = (of: Palette, size: number, many: number): FxPart[] =>
	Array.from({ length: many }, (_, i): FxPart => {
		const wide = size * (1 - i * 0.2)
		return {
			offset: [0, 0.1, -wide - i * size * 0.5],
			band: {
				...own('shockwave'),
				from: wide * 0.6,
				to: wide * 1.25,
				arc: 1.7,
				ends: [0.3, 0.3],
				color: fade(of.body, 0.7),
				far: hot(i ? of.light : of.heart, 1.8),
				fadeIn: 0.02,
				fade: 0.08
			}
		}
	})

export const effects: Effects = {
	// ---- his plain attack: one tap with the fingers, and every third with the flat of the hand
	'drumcaller:shot-leaves': once(flare(drum, 1.2, 0.09)),
	'drumcaller:shot': lasts(...bows(drum, 1.05, 3), ribbon(drum.light, 0.14, 0.16), {
		light: { color: drum.body, intensity: 0.3, range: 3, fade: 0.12 }
	}),
	'drumcaller:shot-heavy': lasts(...bows(drum, 1.7, 4), ribbon(drum.light, 0.26, 0.24), {
		light: { color: drum.body, intensity: 0.5, range: 4, fade: 0.12 }
	}),
	'drumcaller:shot-hits': once(flare(drum, 1.5, 0.1), sparks(drum, { count: 7, speed: 5, size: 0.15 }), {
		for: 0.18,
		band: { ...beat, from: [0.2, 0.7], to: [0.35, 1.05], rise: 0.3, repeat: [2, 1], color: cooling(drum), alpha: [1, 0] }
	}),
	'drumcaller:shot-hits-heavy': once(
		flare(drum, 2.5, 0.14),
		sparks(drum, { count: 16, speed: 7.5, size: 0.2 }),
		// (the face of the drum is in the air for a blink, and trembles)
		shown(skin, cooling(drum), 1.9, 0.28, 0),
		...[0, 0.07].map((at): FxPart => ({
			at,
			for: 0.24,
			band: { ...beat, from: [0.3, 1.1], to: [0.5, 1.6], rise: 0.5, repeat: [3, 1], color: cooling(drum), alpha: [1, 0] }
		})),
		...dusted(DUST, 1, 3),
		shakes(0.06, 0.12)
	),

	// (how far he has counted is told over the abilities; here only that he counts)
	'drumcaller:counts': lasts(moting(drum, 4, 0.2)),

	'drumcaller:lifts': once(gather(drum, 1, 46, 0.18), kindled(drum, 1.2)),
	'drumcaller:thunder': once(
		struck(drum, 1.7),
		...raised(BREAST, flare(drum, 2.6, 0.14)),
		...thunder(AHEAD.long, 1),
		lit(drum.body, 1.1, 7, 0.3),
		shakes(0.2, 0.25)
	),
	// (the second beat: from where he stands now, and farther)
	'drumcaller:thunder-again': once(...thunder(AHEAD.again, 0.6), lit(drum.body, 0.7, 7, 0.25), shakes(0.1, 0.15)),
	'drumcaller:hit': once(...impact(drum, 1.2), hoopOnce(beat, drum, [0.5, 1.4], 0.9, 0.5, 0.3, { repeat: [2, 1] }), ...dusted(DUST, 1.1, 4)),

	// one stroke that goes out as far as it is heard; the two that follow are in everybody's feet (`quick`)
	'drumcaller:quickbeat': once(
		struck(drum, 2.1, 0.5),
		...raised(BREAST, flare(drum, 3, 0.13)),
		...[0, 0.08].flatMap((at) =>
			after(at, runsOut(beat, drum, QUICK, 0.5, { alpha: 0.95 }), hoopOnce(beat, drum, [0.8, QUICK], 0.05, 1, 0.45, { repeat: [9, 1] }))
		),
		rising(drum, QUICK - 1, 30, 1.2, 0.26),
		lit(drum.body, 1, 8, 0.25),
		shakes(0.12, 0.18)
	),
	'drumcaller:quickbeat-again': once(struck(drum, 1.9, 0.5), runsOut(beat, drum, QUICK, 0.6, { alpha: 0.6 }), shakes(0.06, 0.12)),
	// (waiting for the next: a little of it stays about them)
	'drumcaller:in-time': lasts(moting(drum, 5, 0.22)),
	// (the beat goes up through them from the feet, and they are away)
	'drumcaller:quick': lasts(
		...[0, 0.1].map((at, i): FxPart => ({
			at,
			for: 0.42,
			path: (age: number) => [0, 0.1 + age * 4.6, 0] as const,
			band: {
				...beat,
				from: 1.02 - i * 0.14,
				to: 1.02 - i * 0.14,
				rise: 0.55,
				repeat: [2, 1],
				color: hot(i ? drum.body : drum.heart, 1.7),
				alpha: [
					[0, 1],
					[0.6, 0.9],
					[1, 0]
				]
			}
		})),
		arrows(true, hot(drum.light, 1.4), 7),
		...[-0.35, 0.35].map((side): FxPart => ({ offset: [side, 0.25, 0], ...ribbon(drum.light, 0.42, 0.5, 0.9) })),
		moting(drum, 12, 0.24)
	),
	'drumcaller:quick-again': lasts(
		{ ...hoop(beat, hot(drum.body, 1.6), 0.95, 0.15, 0.5, { repeat: [2, 1], alpha: 0.9 }), for: 0.35 },
		...[-0.3, 0.3].map((side): FxPart => ({ offset: [side, 0.25, 0], ...ribbon(drum.body, 0.28, 0.35, 0.8) })),
		moting(drum, 6, 0.24)
	),

	// ---- a name is said
	'drumcaller:says': once({
		band: {
			shape: 'along',
			facing: 'camera',
			toward: true,
			...names,
			width: [
				[0, 0.3],
				[0.2, 0.95],
				[1, 0.8]
			],
			every: 1.8,
			scroll: [-1.6, 0],
			color: hot(drum.light, 1.5),
			ends: 0.12
		},
		for: 0.55
	}),
	'drumcaller:named': once(
		hoopOnce(names, drum, [2.1, 1.05], 0.8, 0.9, 0.55, { spin: 4, repeat: [2, 1] }),
		...mends(mending, 8).filter((_, i) => i !== 1),
		...before(1.1, flare(drum, 1.9, 0.15)),
		lit(drum.body, 0.8, 5, 0.35)
	),
	// (each half second, what it gives back)
	'drumcaller:named-on': once({
		offset: [0, 0.6, 0],
		particles: {
			texture: 'plus',
			shape: { type: 'cylinder', radius: 0.55, height: 0.8 },
			direction: [0, 1, 0],
			bursts: [{ at: 0, count: 3 }],
			lifetime: [0.5, 0.8],
			speed: [0.8, 1.5],
			size: [
				[0, 0],
				[0.2, 0.24, 0.36],
				[1, 0.1]
			],
			color: [mending.heart, mending.light],
			alpha: [1, 0],
			blend: 'alpha',
			front: BEFORE
		}
	}),
	'drumcaller:name': lasts(hoop(names, hot(drum.light, 1.45), 1, 0.75, 0.62, { repeat: [2, 1], spin: 0.8 }), moting(mending, 5, 0.24)),
	'drumcaller:name-again': lasts(hoop(names, hot(drum.body, 1.4), 0.92, 1.45, 0.42, { repeat: [2, 1], spin: -0.8, alpha: 0.8 })),

	// ---- the rest
	'drumcaller:breath': once(
		...meanwhile({
			offset: [0, 0.1, 0],
			particles: {
				...own('shard'),
				flipbook: { columns: 4, rows: 1, upright: true, fps: 0, random: true },
				shape: { type: 'cylinder', radius: RING * 0.8, height: 0.05 },
				direction: [0, 1, 0],
				rate: 60,
				lifetime: 0.24,
				speed: [0.8, 1.7],
				gravity: 14,
				size: [0.1, 0.22],
				angle: [0, 6.28],
				color: EARTH,
				alpha: 1,
				blend: 'alpha',
				lit: true
			}
		}),
		gather(drum, 1.9, 60, 0.26)
	),
	// the first beat: the ground jumps, and two of his sons are there
	'drumcaller:one': once(
		...raised(BREAST, flare(drum, 3.2, 0.14)),
		...ground(RING, 0.35),
		...sons(2, 3, 1),
		...counting,
		lit(drum.body, 1.3, 10, 0.4),
		shakes(0.22, 0.3)
	),
	// (between the beats his great drum stands behind him and leaps with each, and what lies on the ground does not lie still)
	'drumcaller:hold': lasts(...greatDrum, ...after(FALLS[0], ...sons(4, 3.8, 1.05)), {
		offset: [0, 0.1, 0],
		particles: {
			...own('shard'),
			flipbook: { columns: 4, rows: 1, upright: true, fps: 0, random: true },
			shape: { type: 'cylinder', radius: RING * 0.9, height: 0.05 },
			direction: [0, 1, 0],
			rate: 46,
			lifetime: 0.26,
			speed: [0.8, 1.8],
			gravity: 14,
			size: [0.1, 0.2],
			angle: [0, 6.28],
			color: EARTH,
			alpha: 1,
			blend: 'alpha',
			lit: true
		}
	}),
	// (the second and the third, as far as they go by themselves, and as far as he sends them in time)
	'drumcaller:falls': once(...raised(BREAST, flare(drum, 3.8, 0.15)), ...ground(RING, 0.65), lit(drum.body, 1.3, 10, 0.3), shakes(0.3, 0.3)),
	'drumcaller:falls-wide': once(
		...raised(BREAST, flare(drum, 5.4, 0.2)),
		...ground(WIDER, 1),
		sparks(drum, { count: 26, speed: 15, size: 0.26, wide: 2 }),
		lit(drum.body, 1.9, 14, 0.45),
		shakes(0.45, 0.35)
	),
	// (the last: all four, taller than any house of theirs)
	'drumcaller:next': once(
		...sons(4, 5.2, 1.3),
		sparks(drum, { count: 30, speed: 12, size: 0.26, wide: 2.5 }),
		lit(drum.body, 2, 14, 0.6),
		shakes(0.5, 0.5)
	),
	// (they open their mouths and nothing comes)
	'drumcaller:unheard': lasts(
		over(mine('sign_silence'), hot(drum.light, 1.3), 0.9),
		hoop(beat, hot(drum.light, 1.2), 0.62, 1.65, 0.34, { repeat: [1, 1], alpha: 0.85 })
	)
}

export const spells: Spells = {
	foursons: wears(drum.light),
	thunderskin: spell(drum.light, SLICE, {
		winds: 'drumcaller:lifts',
		cast: 'drumcaller:thunder',
		on: 'caster',
		again: 'drumcaller:thunder-again',
		hits: 'drumcaller:hit'
	}),
	quickbeat: spell(
		drum.light,
		CHEER,
		{ winds: 'drumcaller:lifts', cast: 'drumcaller:quickbeat', on: 'caster', strike: 'drumcaller:quickbeat-again' },
		{ quiet: true }
	),
	namesspoken: spell(
		drum.light,
		RAISE,
		{ winds: 'drumcaller:lifts', tie: 'drumcaller:says', cast: 'drumcaller:named', on: 'target', strike: 'drumcaller:named-on' },
		{ quiet: true }
	),
	therest: spell(drum.light, ULTIMATE, {
		winds: 'drumcaller:lifts',
		stirs: 'drumcaller:breath',
		cast: 'drumcaller:one',
		on: 'caster',
		zone: 'drumcaller:hold',
		over: 'drumcaller:next',
		// (pressed again he only strikes: what it does is told by the beat)
		secret: 2.5,
		// (the dust says how far it goes)
		ownGround: true
	}),
	'rc.restbeat': spell(drum.light, undefined, { strike: 'drumcaller:falls', quiet: true }),
	'rc.restwide': spell(drum.light, undefined, { strike: 'drumcaller:falls-wide', quiet: true }),
	'rc.foursons': wears(drum.light, 'drumcaller:counts'),
	'rc.quickened': wears(drum.light, 'drumcaller:in-time'),
	'rc.quickened.again': wears(drum.light),
	'rc.pulse': wears(drum.light, 'drumcaller:quick'),
	'rc.pulse.again': wears(drum.light, 'drumcaller:quick-again'),
	'rc.named': wears(drum.light, 'drumcaller:name'),
	'rc.named.again': wears(drum.light, 'drumcaller:name-again'),
	'rc.rest': wears(drum.light, 'drumcaller:unheard')
}
