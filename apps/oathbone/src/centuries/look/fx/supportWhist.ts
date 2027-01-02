/** Whist, the Liarmouth: voices seen as handwriting, mouths with nobody round them, and lips sewn shut */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	after,
	before,
	cloud,
	cooling,
	fade,
	flare,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	moting,
	motes,
	over,
	type Palette,
	raised,
	ribbon,
	slashed,
	sparks,
	tail
} from './parts'
import { type Effects, RAISE, spell, type Spells, THROW, ULTIMATE, wears } from './style'
import { flown, glow, kept, lasts, meanwhile, once, shakes, shown } from './supportParts'

const liar = PALETTES.liarmouth
/** What is true is cold and white */
const truth: Palette = { deep: '#33406a', body: '#8fa0e8', light: '#dfe6ff', heart: '#ffffff' }
const mouth = mine('mouth')
const sewn = mine('sewn')
const scrawl = mine('scrawl')
const shade = mine('whistshade')
const whispers = mine('whispers')
/** What the masks are painted with is theirs already */
const BONE = hot('#ffffff', 1.15)

/** The mask over somebody splits down the middle, lets out what was behind it, and goes to pieces: so large, in so many seconds, so high */
const splits = (size: number, time: number, high: number): FxPart =>
	shown(mine('splitmask'), [BONE, BONE], size, time, high, {
		flipbook: { columns: 4, rows: 4, upright: true },
		size: [
			[0, size * 0.92],
			[0.06, size * 1.08],
			[0.2, size],
			[1, size * 1.05]
		],
		alpha: 1,
		order: 1
	})
/** Pieces of it thrown off, that turn as they fall */
const pieces = (count: number, size: number, speed: number, time = 0.9): FxPart => ({
	particles: {
		...mine('maskshards'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
		shape: { type: 'sphere', radius: 0.4 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.55, time],
		speed: [speed * 0.25, speed],
		gravity: 9,
		size: [
			[0, size * 0.45, size],
			[0.75, size * 0.4, size * 0.9],
			[1, 0]
		],
		angle: [0, 6.28],
		rotation: [-7, 7],
		color: BONE,
		alpha: 1,
		blend: 'alpha',
		front: 1.4
	}
})
/** Whispers that run to somebody as smoke does: they are there in a third of a second, and their end goes after them */
const runs = (of: Palette, wide: number, every: number, sways: number, late = 0): FxPart => ({
	at: late,
	for: 0.95,
	band: {
		shape: 'along',
		facing: 'camera',
		toward: true,
		...whispers,
		from: [
			[0, 0],
			[0.35, 0.05],
			[1, 0.95]
		],
		to: [
			[0, 0.08],
			[0.36, 1],
			[1, 1]
		],
		width: [
			[0, wide * 0.6],
			[0.3, wide],
			[1, wide * 0.5]
		],
		every,
		scroll: [-1.7, 0],
		ripple: { height: sways, length: 3.7, speed: 5 },
		color: [
			[0, hot(of.light, 1.5)],
			[1, hot(of.body, 1.2)]
		],
		alpha: [
			[0, 1],
			[0.6, 0.9],
			[1, 0]
		],
		ends: [0.25, 0.08]
	}
})
/** A thread of smoke that leaves them from there */
const wisp = (of: Palette, x: number, high: number, rate = 11): FxPart => ({
	offset: [x, high, 0],
	particles: {
		texture: 'smoke',
		direction: [
			[-0.25, 1, -0.25],
			[0.25, 1, 0.25]
		],
		rate,
		lifetime: [0.7, 1.2],
		speed: [0.7, 1.3],
		noise: 1.1,
		size: [
			[0, 0.16],
			[1, 0.75]
		],
		color: [fade(of.light, 0.7), fade(of.body, 0)],
		blend: 'alpha',
		front: 1.4
	}
})

/** A mouth that talks: it opens and shuts, so large, at that height */
const talking = (of: Palette, size: number, high: number): FxPart =>
	kept(mouth, hot(of.light, 1.4), size, high, {
		rate: 8,
		lifetime: 0.24,
		size: [
			[0, size * 0.82],
			[0.5, size * 1.08],
			[1, size * 0.82]
		]
	})
/** Words that go along between two, toward the near end when `back` */
const words = (wide: number, back: boolean): FxPart => ({
	band: {
		shape: 'along',
		facing: 'camera',
		toward: true,
		...scrawl,
		width: wide,
		every: 2.6,
		scroll: [back ? 1.4 : -1.4, 0],
		color: hot(liar.light, 1.4),
		ends: 0.1,
		fadeIn: 0.06,
		fade: 0.2
	}
})

/** A mouth by itself that goes through the air with what it says trailing after it: so large, and whether it gapes */
const bite = (size: number): FxPart[] => [
	glow(fade(liar.deep, 0.9), size * 2),
	{
		band: {
			shape: 'along',
			facing: 'camera',
			...scrawl,
			from: -size * 3.4,
			to: -size * 0.1,
			width: size * 0.95,
			every: 1.5,
			scroll: [2.6, 0],
			color: hot(liar.body, 1.7),
			ends: [0.5, 0.05],
			fadeIn: 0.06,
			fade: 0.1
		}
	},
	ribbon(liar.deep, size * 0.8, 0.22, 0.6),
	{
		particles: {
			...mouth,
			rate: 16,
			bursts: [{ at: 0, count: 1 }],
			lifetime: 0.14,
			speed: 0,
			size: [
				[0, size * 0.8],
				[0.5, size * 1.25],
				[1, size * 0.8]
			],
			color: hot(liar.light, 1.6),
			alpha: 1,
			blend: 'alpha',
			local: true
		}
	}
]

export const effects: Effects = {
	// ---- its plain attack: one of its mouths goes and says it to them; the third one bites
	'liarmouth:shot-leaves': once(flare(liar, 1.2, 0.1)),
	'liarmouth:shot': lasts(...bite(0.62), { light: { color: liar.body, intensity: 0.3, range: 3, fade: 0.12 } }),
	'liarmouth:shot-heavy': lasts(...bite(1.1), { light: { color: liar.body, intensity: 0.5, range: 4, fade: 0.12 } }),
	'liarmouth:shot-hits': once(flare(liar, 1.5, 0.1), sparks(liar, { count: 8, speed: 5, size: 0.16 }), shown(scrawl, cooling(liar), 1.1, 0.22, 0)),
	'liarmouth:shot-hits-heavy': once(
		flare(liar, 2.3, 0.13),
		shown(mouth, [hot(liar.heart, 1.7), hot(liar.body, 1.5)], 2, 0.26, 0, {
			size: [
				[0, 2.7],
				[0.3, 1.7],
				[1, 1.5]
			]
		}),
		sparks(liar, { count: 16, speed: 7, size: 0.2 }),
		cloud([fade(liar.body, 0.6), fade(liar.deep, 0)], 3, 0.8, 1.4, 0.45),
		shakes(0.06, 0.12)
	),

	'liarmouth:draws-breath': once(gather(liar, 1, 44, 0.18), kindled(liar, 1.2), ...meanwhile({ ...talking(liar, 0.8, 0.1) })),
	// ---- a whisper goes along a line: a mouth, and what it says after it
	'liarmouth:hush': lasts(
		glow(fade(liar.body, 0.7), 2),
		tail(liar, 3, 1.1, { alpha: 0.6 }),
		flown(scrawl, 3.2, hot(liar.light, 1.4), 0.9, { from: -3.6, to: -0.5, ends: [0.3, 0.05], scroll: [0.9, 0] }),
		kept(mouth, hot(liar.heart, 1.4), 1.5, 0, { rate: 30, lifetime: 0.06 }),
		ribbon(liar.light, 0.25, 0.25),
		{ light: { color: liar.body, intensity: 0.6, range: 4.5, fade: 0.15 } }
	),
	'liarmouth:hushed': once(
		...impact(liar, 1.3),
		shown(sewn, cooling(liar), 1.7, 0.34, 1.5),
		// (what they were about to say goes back in)
		shown(scrawl, cooling(liar), 2.6, 0.3, 1.5, {
			size: [
				[0, 2],
				[1, 0.3]
			]
		}),
		lit(liar.body, 0.8, 5, 0.3),
		shakes(0.07, 0.12)
	),
	// (lips sewn shut, over them as long as they can say nothing)
	'liarmouth:silent': lasts(over(sewn, hot(liar.light, 1.45), 1.25), wisp(liar, 0, 2.5, 6)),

	// ---- the voice of somebody they miss
	'liarmouth:speaks': once(runs(liar, 1.3, 3.4, 0.25), { for: 0.5, ...words(0.8, false) }),
	'liarmouth:heard': once(
		...before(1.3, flare(liar, 2, 0.16)),
		shown(mouth, cooling(liar), 1.6, 0.4, 2.2),
		cloud(liar.body, 6, 1.4, 0.7),
		lit(liar.body, 0.8, 5, 0.35)
	),
	'liarmouth:beckoned': lasts(
		...[0, 1 / 3, 2 / 3].map((phase): FxPart => ({ orbit: { radius: 0.95, turns: 0.7, phase, height: 1.9 }, ...talking(liar, 0.62, 0) })),
		moting(liar, 6, 0.24)
	),
	'liarmouth:voice': lasts(words(0.7, true)),

	// ---- two change faces: seen only where it happens, and as it happens. Whoever wears one shows nothing of it
	'liarmouth:trades': once(
		splits(3.6, 0.75, 1.9),
		...raised(1.6, pieces(6, 0.4, 4, 0.7)),
		cloud(liar.body, 8, 1.4, 0.7),
		lit(liar.body, 0.8, 5, 0.35)
	),
	'liarmouth:trades-too': once(...after(0.05, cloud(liar.body, 8, 1.4, 0.7)), splits(3, 0.7, 1.9)),

	// ---- the truth
	// (a mask comes up over it, for as long as it draws breath)
	'liarmouth:opens-wide': once(gather(liar, 1.9, 60, 0.24), {
		offset: [0, 5.2, 0],
		particles: {
			...mine('truthmask'),
			bursts: [{ at: 0, count: 1 }],
			// (a little longer: the one that splits takes its place, with no moment between)
			lifetime: (p) => (p.time as number) + 0.1,
			speed: 0,
			size: [
				[0, 1.2],
				[0.7, 3.5],
				[1, 3.7]
			],
			color: BONE,
			alpha: [
				[0, 0],
				[0.5, 0.9],
				[1, 1]
			],
			blend: 'alpha',
			order: 1,
			local: true
		}
	}),
	'liarmouth:tells': once(
		splits(5.4, 1.25, 5.4),
		...raised(5.2, flare(liar, 3.2, 0.14)),
		...after(0.12, ...raised(5, pieces(18, 0.8, 9, 1.1))),
		...raised(3.6, cloud([fade(liar.deep, 0.85), fade(liar.body, 0)], 12, 1.9, 2.6, 1)),
		...before(2.6, motes(liar, 24, 0.3, { speed: 4 })),
		lit(liar.body, 1.8, 12, 0.8),
		shakes(0.35, 0.45)
	),
	// (what it says runs to each of them it is said of)
	'liarmouth:told': once(runs(liar, 3.2, 6.1, 0.4), runs(truth, 1.5, 3.7, 0.8, 0.07)),
	// (half of their mask is left, beside their head, and the rest of it goes off as smoke)
	'liarmouth:known': lasts(
		{
			path: (age: number) => [0.75, 3.05 + 0.07 * Math.sin(age * 2.2), 0] as const,
			particles: {
				...mine('halfmask'),
				rate: 12,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.14,
				speed: 0,
				size: 1.45,
				angle: -0.14,
				color: BONE,
				alpha: 1,
				blend: 'alpha',
				order: 1,
				local: true
			}
		},
		wisp(truth, 0.75, 3.3, 13),
		...raised(2.2, pieces(5, 0.4, 4, 0.7))
	),
	// (its shadow: nothing about it is clear but the grin. A step beyond them, and taller than it is, or a large one would hide it)
	'liarmouth:shadow': lasts(
		...before(2, flare(liar, 2.6, 0.14)),
		{
			path: (age: number) => [0, 2.15 + 0.08 * Math.sin(age * 3), -0.8] as const,
			particles: {
				...shade,
				rate: 12,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.14,
				speed: 0,
				size: 4.7,
				color: hot('#ffffff', 1.1),
				alpha: 1,
				blend: 'alpha',
				order: 1,
				local: true
			}
		},
		{
			offset: [0, 0.2, -0.8],
			particles: {
				texture: 'smoke',
				shape: { type: 'box', size: [1.5, 0.2, 0.8] },
				direction: [0, 1, 0],
				rate: 22,
				bursts: [{ at: 0, count: 12 }],
				lifetime: [0.6, 1],
				speed: [0.3, 1],
				noise: 0.7,
				size: [
					[0, 0.5, 0.9],
					[1, 1.5]
				],
				color: [fade(liar.deep, 0.85), fade(liar.body, 0)],
				blend: 'alpha'
			}
		},
		{ light: { color: liar.body, intensity: 0.9, range: 5, fade: 0.2 } }
	),
	'liarmouth:shadow-goes': once(
		...raised(1, cloud([fade(liar.deep, 0.8), fade(liar.body, 0)], 12, 1.6, 2, 0.7)),
		// (the grin goes last)
		shown(mouth, cooling(liar), 1.1, 0.45, 3.5)
	),
	// (as long as the next blow goes deeper, bits of what they seemed to be come off them)
	'liarmouth:bare': lasts({
		offset: [0, 1.6, 0],
		particles: {
			...(pieces(0, 0.34, 1.4, 0.8) as Extract<FxPart, { particles: unknown }>).particles,
			bursts: undefined,
			rate: 3.5
		}
	}),
	// (struck, or run out of time: what they seemed to be breaks off them)
	'liarmouth:stripped': once(
		...slashed(truth, 1),
		...before(1.1, flare(liar, 2.4, 0.16), sparks(truth, { count: 18, speed: 8, size: 0.24 }), pieces(9, 0.5, 6, 0.8)),
		lit(truth.body, 1, 5, 0.3)
	)
}

export const spells: Spells = {
	twomouths: wears(liar.light),
	hush: spell(liar.light, THROW, { winds: 'liarmouth:draws-breath', flies: 'liarmouth:hush', flat: 1.4, hits: 'liarmouth:hushed' }),
	whisper: spell(liar.light, RAISE, { winds: 'liarmouth:draws-breath', tie: 'liarmouth:speaks', cast: 'liarmouth:heard', on: 'target' }),
	borrowedface: spell(liar.light, undefined, { leaves: 'liarmouth:trades', cast: 'liarmouth:trades-too', on: 'target' }, { quiet: true }),
	whatyoureallyare: spell(
		liar.light,
		ULTIMATE,
		{ winds: 'liarmouth:draws-breath', stirs: 'liarmouth:opens-wide', cast: 'liarmouth:tells', on: 'caster', secret: 5.4 },
		{ quiet: true }
	),
	'rc.hushed': wears(liar.light, 'liarmouth:silent'),
	'rc.beckoned': wears(liar.light, 'liarmouth:beckoned', undefined, { bond: 'liarmouth:voice' }),
	// (nothing on them: it would tell the enemy whose face is not their own)
	'rc.borrowed': wears(liar.light),
	'rc.whispers': wears(liar.light, 'liarmouth:shadow', 'liarmouth:shadow-goes'),
	'rc.known': wears(truth.light, 'liarmouth:known', undefined, { bond: 'liarmouth:told' }),
	'rc.laidbare': wears(liar.light, 'liarmouth:bare', 'liarmouth:stripped')
}
