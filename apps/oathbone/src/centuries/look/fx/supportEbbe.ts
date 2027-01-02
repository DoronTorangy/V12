/** Ebbe, the Drumcaller: a beat is seen go through the air and over the ground, and his sons and their names are painted on it */
import type { FxBand, FxPart } from '@v12-engine/client'
import { mending, PALETTES } from './colors'
import {
	after,
	arrows,
	before,
	BEFORE,
	BREAST,
	cloud,
	cooling,
	dusted,
	edge,
	fade,
	fan,
	flare,
	gather,
	halo,
	hot,
	impact,
	kindled,
	lit,
	mends,
	mine,
	moting,
	over,
	type Palette,
	pooled,
	raised,
	ribbon,
	rising,
	shock,
	sparks,
	stamp
} from './parts'
import { CHEER, type Effects, RAISE, SLICE, spell, type Spells, ULTIMATE, wears } from './style'
import { disc, hoop, hoopOnce, lasts, meanwhile, once, runsOut, shakes, washed } from './supportParts'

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
const REST = { wide: 6.5, time: 2 }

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

export const effects: Effects = {
	// (how far he has counted is told over the abilities; here only that he counts)
	'drumcaller:counts': lasts(disc(skin, fade(drum.light, 0.45), 0.95, { spin: 0.35 })),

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

	// three strokes that can be counted, each farther than the last, until all of his own have it
	'drumcaller:quickbeat': once(
		...[0, 0.16, 0.32].flatMap((at, i) =>
			after(
				at,
				struck(drum, 1.5 + i * 0.5, 0.4),
				runsOut(beat, drum, (QUICK * (i + 1)) / 3, 0.5, { alpha: 0.95 }),
				hoopOnce(beat, drum, [0.8, (QUICK * (i + 1)) / 3], 0.05, 0.9, 0.45, { repeat: [3 + i * 3, 1] }),
				...raised(BREAST, flare(drum, 1.9, 0.1)),
				lit(drum.body, 0.8, 7, 0.16),
				shakes(0.07, 0.12)
			)
		),
		rising(drum, QUICK - 1, 30, 1.2, 0.26)
	),
	'drumcaller:quickbeat-again': once(
		struck(drum, 1.9, 0.5),
		runsOut(beat, drum, QUICK, 0.6, { alpha: 0.6 }),
		shock(drum, QUICK, 0.6, { broad: 0.2 }),
		shakes(0.06, 0.12)
	),
	// (the beat is in their feet: the skin of the drum under them, struck over and over)
	'drumcaller:quick': lasts(
		{
			offset: [0, 0.07, 0],
			particles: {
				texture: 'ring',
				rate: 2.6,
				lifetime: 0.5,
				speed: 0,
				billboard: 'flat',
				size: [
					[0, 0.9],
					[1, 2.9]
				],
				color: hot(drum.body, 1.5),
				alpha: [
					[0, 1],
					[1, 0]
				],
				blend: 'alpha',
				local: true
			}
		},
		disc(skin, hot(drum.light, 1.2), 1, { spin: 1.4 }),
		arrows(true, hot(drum.light, 1.3), 5),
		...[-0.35, 0.35].map((side): FxPart => ({ offset: [side, 0.25, 0], ...ribbon(drum.light, 0.34, 0.5, 0.85) }))
	),
	'drumcaller:quick-again': lasts(...halo(drum, 1.15, 1.2), moting(drum, 6, 0.24)),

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
		...mends(mending, 8),
		...before(1.1, flare(drum, 1.9, 0.15)),
		lit(drum.body, 0.8, 5, 0.35)
	),
	// (each half second, what it gives back)
	'drumcaller:named-on': once(shock(mending, 1.3, 0.35), {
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
	'drumcaller:name': lasts(
		hoop(names, hot(drum.light, 1.45), 1, 0.75, 0.62, { repeat: [2, 1], spin: 0.8 }),
		...halo(mending, 1, 1.1),
		moting(mending, 5, 0.24)
	),
	'drumcaller:name-again': lasts(hoop(names, hot(drum.body, 1.4), 0.92, 1.45, 0.42, { repeat: [2, 1], spin: -0.8, alpha: 0.8 })),

	// ---- the rest
	'drumcaller:breath': once(
		...meanwhile({
			band: {
				...beat,
				ground: true,
				from: [REST.wide, 1],
				to: [REST.wide + 0.1, 2.6],
				repeat: [8, 1],
				color: drum.light,
				alpha: [0.1, 1]
			}
		}),
		gather(drum, 1.9, 60, 0.26)
	),
	// one beat, and then nothing: it stands still all round, as far as it went
	'drumcaller:one': once(
		...raised(BREAST, flare(drum, 4.6, 0.18)),
		stamp('drumskin', cooling(drum), REST.wide, 1.1, { ...skin, spin: 0.1 }),
		runsOut(beat, drum, REST.wide, 0.55),
		hoopOnce(beat, drum, [1, REST.wide], 0.05, 2.2, 0.5, { repeat: [9, 1] }),
		shock(hide, REST.wide, 0.6, { solid: true, broad: 0.3 }),
		cloud(DUST, 16, 1, 1, 0.8, {
			shape: { type: 'cylinder', radius: REST.wide * 0.85, height: 0.1 },
			direction: [0, 1, 0],
			speed: [1.6, 3.4],
			gravity: 7
		}),
		lit(drum.body, 1.8, 12, 0.5),
		shakes(0.35, 0.4)
	),
	// (and while it does, the next can be seen coming: a ring that closes in on him)
	'drumcaller:hold': {
		params: { time: REST.time },
		loop: true,
		parts: [
			pooled(fade(hide.deep, 0.5), REST.wide * 0.97, { spin: 0 }),
			disc(skin, fade(drum.body, 0.55), REST.wide, { spin: 0.06 }),
			edge(hot(drum.light, 1.3), REST.wide, { ...beat, from: REST.wide - 0.9, spin: 0 }),
			{
				band: {
					...beat,
					from: REST.wide - 0.1,
					to: REST.wide,
					rise: 1.1,
					repeat: [9, 1],
					color: hot(drum.light, 1.3),
					alpha: 0.7,
					fadeIn: 0.2,
					fade: 0.15
				}
			},
			{
				for: (p) => p.time,
				band: {
					...mine('aim_line'),
					ground: true,
					from: [REST.wide - 0.25, 0.1],
					to: [REST.wide + 0.1, 0.5],
					color: hot(drum.heart, 1.4),
					alpha: [0.5, 1]
				}
			}
		]
	},
	'drumcaller:next': once(
		...raised(BREAST, flare(drum, 5.4, 0.2)),
		stamp('drumskin', cooling(drum), REST.wide, 0.9, { ...skin, spin: 1 }),
		...[0, 0.09, 0.18].flatMap((at) => after(at, runsOut(beat, drum, REST.wide, 0.5))),
		...[0, 0.1].flatMap((at) => after(at, hoopOnce(beat, drum, [1, REST.wide], 0.05, 3, 0.5, { repeat: [9, 1] }))),
		washed(drum.body, REST.wide, 0.45, 0.3),
		cloud(DUST, 22, 1.2, 1, 0.9, {
			shape: { type: 'cylinder', radius: REST.wide * 0.85, height: 0.1 },
			direction: [0, 1, 0],
			speed: [2.4, 5.4],
			gravity: 9
		}),
		sparks(drum, { count: 40, speed: 12, size: 0.26, wide: 2.5 }),
		lit(drum.body, 2.2, 14, 0.6),
		shakes(0.5, 0.5)
	),
	// (they open their mouths and nothing comes)
	'drumcaller:unheard': lasts(
		over(mine('sign_silence'), hot(drum.light, 1.3), 0.9),
		hoop(beat, hot(drum.light, 1.2), 0.62, 1.65, 0.34, { repeat: [1, 1], alpha: 0.85 }),
		...halo(drum, 1, 0.9)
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
		over: 'drumcaller:next'
	}),
	'rc.foursons': wears(drum.light, 'drumcaller:counts'),
	'rc.quickened': wears(drum.light, 'drumcaller:quick'),
	'rc.quickened.again': wears(drum.light, 'drumcaller:quick-again'),
	'rc.named': wears(drum.light, 'drumcaller:name'),
	'rc.named.again': wears(drum.light, 'drumcaller:name-again'),
	'rc.rest': wears(drum.light, 'drumcaller:unheard')
}
