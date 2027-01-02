/** Skarneth: pale fire that is cold, what was agreed written in amber, chains for who signed it, and a gate that stands open */
import type { FxBand, FxDef, FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import { across, lane, lasts, meanwhile, once, placed, shakes, tongues } from './middleParts'
import {
	after,
	amber,
	arrows,
	BEFORE,
	before,
	BREAST,
	burningUp,
	cloud,
	cracked,
	drifting,
	edge,
	fade,
	fireRing,
	flare,
	footed,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	over,
	own,
	type Palette,
	pooled,
	raised,
	reach,
	ringWall,
	ribbon,
	rising,
	shaft,
	shared,
	shock,
	sparks,
	stamp,
	tail,
	tied
} from './parts'
import { type Effects, RAISE, spell, type Spells, STAB, ULTIMATE, wears } from './style'

/** His fire: his blue, and enough of it to be seen on pale ground */
const cold: Palette = { ...PALETTES.skarneth, deep: '#1a3a9c', body: '#3f88ff', light: '#94c8ff' }
const NIGHT = '#080a18'
/** How far each reaches (`heroes/skarneth.ts`) */
const CLAUSE = { length: 7.5, width: 0.9 }
const GATE = 2.6
const DEAD = 9

/** A line of what was agreed, going round whoever signed */
const written = (of: Palette, radius: number, high: number, rise: number, spin: number, more: Partial<FxBand> = {}): FxPart => ({
	offset: [0, high, 0],
	band: {
		...own('chain'),
		from: radius,
		to: radius * 0.97,
		rise,
		repeat: [6, 1],
		spin,
		color: hot(of.light, 1.3),
		far: hot(of.body, 1.3),
		fadeIn: 0.15,
		fade: 0.3,
		...more
	}
})
/** Hands that come up all over a circle, hold on, and go down again */
const reaching = (radius: number, count: number, high: number, time: number): FxPart => ({
	particles: {
		...own('tail'),
		shape: { type: 'cylinder', radius, height: 0.05 },
		direction: [0, 1, 0],
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.55, time],
		speed: [high * 0.5, high],
		velocity: [
			[0, 1],
			[0.4, 0.25],
			[1, -0.5]
		],
		billboard: 'stretched',
		stretch: [4, 7],
		size: [
			[0, 0.15],
			[0.3, 0.3, 0.5],
			[1, 0.08]
		],
		color: [
			[0, hot(cold.light, 1.5)],
			[0.4, hot(cold.body, 1.2)],
			[1, cold.deep]
		],
		alpha: [
			[0, 0],
			[0.15, 1],
			[0.7, 0.9],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** One end of his gate for as long as it stands: a way in that is upright, dark and burning at the rim, so that one sees where to walk */
export const gateStands: FxDef = lasts(
	// (the ground it stands in: whoever is on it goes through)
	pooled(NIGHT, 1.25),
	{
		band: {
			...own('wind'),
			ground: true,
			from: 0.1,
			to: 1.15,
			repeat: [2, 1],
			spin: -4,
			color: hot(cold.heart, 1.5),
			far: cold.body,
			fadeIn: 0.1,
			fade: 0.3
		}
	},
	// (the night in it, its rim of fire, and the amber words that hold it open)
	...(
		[
			[shared('halo', 'ring'), hot(cold.body, 1.5), 2.7, 4.1, 0.9, 8],
			[{ texture: 'dot' } as const, NIGHT, 1.9, 3.2, 1, 40]
		] as const
	).map(([picture, color, wide, high, alpha, rate], i): FxPart => ({
		// (a step behind its threshold: whoever stands on that is before it)
		offset: [0, 1.3, 1.3],
		particles: {
			...picture,
			rate,
			lifetime: 0.4,
			speed: 0,
			stretch: wide / high,
			size: high,
			color,
			alpha: [
				[0, 0],
				[0.3, alpha],
				[0.7, alpha],
				[1, 0]
			],
			blend: 'alpha',
			local: true,
			order: i
		}
	})),
	...placed(-1.05, 0, 1, { ...tongues(cold, 9, 2.5, 0.22) }),
	...placed(1.05, 0, 1, { ...tongues(cold, 9, 2.5, 0.22) }),
	written(amber, 1.25, 0.15, 0.4, 0.9),
	{ light: { color: cold.body, intensity: 0.8, range: 5, fade: 0.3, flicker: 0.3 } }
)
/** A flame of the cold fire, thrown */
const flame = (size: number): FxPart[] => [
	tail(cold, size * 4, size * 1.5),
	ribbon(cold.body, size * 0.5, 0.2),
	ribbon(cold.heart, size * 0.25, 0.14),
	{
		particles: {
			texture: 'soft',
			rate: 50,
			lifetime: [0.12, 0.26],
			speed: [0, 0.6],
			angle: [0, 6.28],
			size: [
				[0, size * 3],
				[1, size * 0.6]
			],
			color: [
				[0, hot(cold.heart, 1.8)],
				[0.4, hot(cold.light, 1.5)],
				[1, cold.body]
			],
			alpha: [
				[0, 1],
				[1, 0]
			],
			blend: 'alpha'
		}
	},
	{ ...tongues(cold, 40, size * 2.6, size * 0.3, { lifetime: [0.18, 0.34] }) }
]
/** The dark between the posts of his gate, its rim, and the two posts of light */
const gate = (time: number, high: number): FxPart[] => [
	// (the night behind it, something turning in there, and its burning rim)
	...[1.05, 0.85].map((share): FxPart => ({
		for: time,
		band: {
			shape: 'along',
			texture: 'dot',
			ground: true,
			from: -GATE * share,
			to: GATE * share,
			width: GATE * share * 2,
			color: NIGHT,
			fadeIn: 0.06,
			fade: 0.25
		}
	})),
	{
		for: time,
		band: {
			...own('wind'),
			ground: true,
			from: 0.1,
			to: GATE * 0.8,
			repeat: [3, 1],
			spin: -3.5,
			color: hot(cold.heart, 1.4),
			far: cold.body,
			fadeIn: 0.06,
			fade: 0.25
		}
	},
	{
		for: time,
		band: {
			...own('shockwave'),
			ground: true,
			from: GATE * 0.8,
			to: GATE,
			repeat: [5, 1],
			spin: -1,
			color: hot(cold.light, 1.4),
			far: hot(cold.body, 1.4),
			fadeIn: 0.05,
			fade: 0.25
		}
	},
	fireRing(cold, GATE * 0.86, high * 0.5, time),
	...[-1, 1].flatMap((side) => placed(side * GATE * 0.75, 0, 0, shaft(cold, 0.7, high * 1.5, time)))
]

/** A wall of his fire that has no edge where it stands */
const RISES: Partial<FxBand> = { ...burningUp(cold), color: fade(cold.light, 0.3), far: hot(cold.body, 2) }

export const effects: Effects = {
	// ---- his plain attack: every third one is signed
	'skarneth:shot-leaves': once(flare(cold, 1.3, 0.1)),
	'skarneth:shot': lasts(...flame(0.36), { light: { color: cold.body, intensity: 0.35, range: 3, fade: 0.12 } }),
	'skarneth:shot-heavy': lasts(...flame(0.6), { light: { color: cold.body, intensity: 0.6, range: 4, fade: 0.12 } }),
	'skarneth:shot-hits': once(flare(cold, 1.9, 0.12), sparks(cold, { count: 10, speed: 6, size: 0.17 }), {
		for: 0.16,
		offset: [0, -0.3, 0],
		...tongues(cold, 40, 1.1, 0.3)
	}),
	'skarneth:shot-hits-heavy': once(
		flare(cold, 3, 0.15),
		sparks(amber, { count: 16, speed: 8, size: 0.2 }),
		{ for: 0.3, offset: [0, -0.7, 0], ...tongues(cold, 60, 1.8, 0.5) },
		shakes(0.06, 0.12)
	),

	'skarneth:gathers': once(...meanwhile(gather(cold, 1.3, 50)), kindled(cold, 1.4)),
	'skarneth:chilled-by': once(...impact(cold, 1.25), ...before(1, sparks(cold, { count: 10, speed: 6, size: 0.2 }))),

	// ---- Cold Clause
	'skarneth:clause': lasts(
		// (the ground is torn open, cold light in the tear, and the fire stands in it)
		lane(CLAUSE.length, CLAUSE.width * 1.15, { ...own('furrow'), color: '#1a2a5ae0', ends: [0.1, 0.1], fadeIn: 0.08, fade: 0.5 }),
		lane(CLAUSE.length, CLAUSE.width, {
			...own('goldseams'),
			repeat: [4, 1],
			color: hot(cold.light, 1.5),
			ends: [0.06, 0.06],
			fadeIn: 0.08,
			fade: 0.4
		}),
		lane(CLAUSE.length, CLAUSE.width, { ...own('tail'), color: fade(cold.body, 0.7), ends: [0.1, 0.1], fadeIn: 0.08, fade: 0.4 }),
		// (it runs out from him)
		{
			for: 0.4,
			offset: [0, 0.5, 0],
			band: {
				shape: 'along',
				facing: 'camera',
				...mine('thrust'),
				from: [
					[0, -1],
					[1, CLAUSE.length * 0.7]
				],
				to: [
					[0, 1],
					[0.6, CLAUSE.length],
					[1, CLAUSE.length]
				],
				width: CLAUSE.width * 2.4,
				color: [hot(cold.heart, 1.8), hot(cold.body, 1.5)],
				alpha: [
					[0, 1],
					[0.6, 1],
					[1, 0]
				]
			}
		},
		// (walls of it along the line and across it, so that it stands whichever way one looks, and tongues that leap out of them)
		...[-0.6, 0, 0.6].map((side): FxPart => ({
			offset: [side * CLAUSE.width, 0.75, 0],
			band: {
				shape: 'along',
				facing: 'up',
				from: 0.1,
				to: CLAUSE.length,
				width: 1.5,
				repeat: [4, 1],
				...RISES,
				ends: [0.05, 0.05],
				fadeIn: 0.15,
				fade: 0.35
			}
		})),
		...[0.15, 0.4, 0.65, 0.9].map((share): FxPart => ({
			...across(CLAUSE.width, 1.5, { ...RISES, ends: [0.2, 0.2], fadeIn: 0.15, fade: 0.35 }),
			offset: [0, 0.75, CLAUSE.length * share]
		})),
		...[0.1, 0.3, 0.5, 0.7, 0.92].map((share): FxPart => ({
			...tongues(cold, 4, 2.3, CLAUSE.width * 0.6),
			at: share * 0.25,
			offset: [0, 0.9, CLAUSE.length * share]
		})),
		{ light: { color: cold.body, intensity: 0.9, range: 7, fade: 0.4 }, offset: [0, 1.5, CLAUSE.length / 2] }
	),

	// ---- Fair Bargain
	'skarneth:signs': {
		length: 0.7,
		parts: [
			{ for: 0.7, ...tied('chain', hot(amber.light, 1.4), 0.7, { lit: false, bulge: 0, scroll: [1.5, 0] }) },
			{ for: 0.5, ...tied('silk', hot(amber.heart, 1.8), 0.5, { bulge: 0 }) }
		]
	},
	'skarneth:signed': once(
		...before(1.3, flare(amber, 2.6, 0.15)),
		stamp('sigil_mask', [hot(amber.light, 1.5), amber.body], 1.9, 1.1, { spin: 0.5 }),
		ringWall('chain', amber, 1.25, 0.8, 0.6, { repeat: [7, 1], spin: 3 }),
		...raised(1, ringWall('chain', amber, 1.1, 0.7, 0.6, { repeat: [7, 1], spin: -3 })),
		...drifting('scrap', ['#f0e0b8', '#b89a6a'], 12, 0.32, { high: 1.6, life: 1.8 }),
		...before(1, sparks(amber, { count: 16, speed: 6, size: 0.2 })),
		lit(amber.body, 1.1, 5, 0.4)
	),
	'skarneth:bargained': lasts(
		written(amber, 1, 0.35, 0.5, 1.2),
		written(amber, 0.85, 1.35, 0.4, -1.7),
		over(own('sign_shackle'), hot(amber.light, 1.4), 0.9, 2.9),
		footed('sigil_mask', fade(amber.body, 0.9), 1.05, { spin: 0.5 })
	),
	'skarneth:bargain-over': once(
		...before(1.2, sparks(amber, { count: 14, speed: 5, size: 0.2 }), flare(amber, 1.6, 0.13)),
		...drifting('scrap', ['#f0e0b8'], 6, 0.28, { high: 1.2, life: 1.4 })
	),

	// ---- Small Print
	'skarneth:owes': lasts(written(amber, 1, 0.8, 0.32, 0.9), {
		orbit: { radius: 1, turns: 0.5, height: 1.9, bob: 0.15 },
		particles: {
			...own('sigil_mask'),
			rate: 14,
			lifetime: 0.2,
			speed: 0,
			size: 0.85,
			color: hot(amber.light, 1.6),
			alpha: [
				[0, 0],
				[0.4, 1],
				[1, 0]
			],
			blend: 'alpha',
			local: true,
			front: BEFORE
		}
	}),
	'skarneth:paid': once(
		{
			for: 0.35,
			offset: [0, 0.2, 0],
			band: {
				...own('chain'),
				from: [0.95, 1.7],
				to: [0.9, 1.6],
				rise: [0.4, 0.7],
				repeat: [6, 1],
				spin: 2,
				color: hot(amber.light, 1.6),
				erode: [
					[0, 0],
					[1, 1]
				]
			}
		},
		...before(1, sparks(amber, { count: 10, speed: 5, size: 0.18 }))
	),

	// ---- Open Gate
	'skarneth:gate-shuts': once(...gate(0.4, 2.4), shock(cold, GATE, 0.4, { from: 1 }), cloud(['#5a6a9a', '#1a2040'], 4, 1, 1.5, 0.7)),
	'skarneth:gate-closes': once(shock(cold, 1.4, 0.35), ...raised(1.4, flare(cold, 2.4, 0.14)), cloud(['#5a6a9a', '#1a2040'], 3, 0.8, 1.4, 0.6)),
	'skarneth:gate-opens': once(
		...gate(0.75, 4.2),
		...raised(1, flare(cold, 4, 0.16)),
		{ for: 0.6, offset: [0, 0.8, 0], ...tongues(cold, 26, 2.2, GATE * 0.75) },
		cloud(['#a8c0e8', '#3a4a7a'], 6, 1.2, 4, 0.8),
		reach(hot(cold.light, 1.5), GATE, 0.7),
		lit(cold.body, 1.8, 8, 0.5),
		shakes(0.25)
	),
	'skarneth:chilled': lasts(
		{
			band: {
				...own('goldseams'),
				ground: true,
				from: 0.1,
				to: 1.15,
				repeat: [2, 1],
				color: hot(cold.light, 1.5),
				alpha: 0.9,
				fadeIn: 0.1,
				fade: 0.3
			}
		},
		{ ...tongues(cold, 5, 1.2, 0.75, { local: true }), offset: [0, 0.4, 0] },
		arrows(false, cold.light, 6)
	),

	// ---- Nobody Left Behind
	'skarneth:names': once(
		...meanwhile(
			{
				band: {
					...own('wind'),
					ground: true,
					from: [DEAD * 0.85, 0.5],
					to: [DEAD, 2.5],
					repeat: [4, 1],
					spin: 1.6,
					color: [cold.body, hot(cold.light, 1.4)],
					alpha: [
						[0, 0],
						[0.35, 0.8],
						[1, 1]
					]
				}
			},
			edge(hot(cold.body, 1.4), DEAD, { fadeIn: 0.15, fade: 0.05 }),
			footed('sigil_mask', hot(amber.light, 1.4), 2.4, { spin: 0.8 })
		)
	),
	'skarneth:nobody': once(
		...raised(BREAST, flare(cold, 6, 0.18), flare(amber, 3, 0.22)),
		// (the field goes dark, and light comes up out of it)
		{ for: 2.4, ...pooled(fade(NIGHT, 0.75), DEAD, { fadeIn: 0.08, fade: 1 }) },
		shock(cold, DEAD, 0.9, { broad: 0.18 }),
		...after(0.15, shock(amber, DEAD * 0.96, 1, { broad: 0.08 })),
		stamp('sigil_mask', [hot(amber.light, 1.6), amber.body], 4.4, 2.3, { spin: 0.12 }),
		{ for: 2.2, ...written(amber, 4.6, 0.3, 0.9, 0.35, { repeat: [20, 1], fadeIn: 0.1 }) },
		...cracked(4, 3.5, cold),
		shaft(cold, 2.2, 8.5, 0.9),
		ringWall('beams', cold, 5.4, 4, 1.3, { repeat: [10, 1], spin: -0.3, alpha: 0.6 }),
		...after(0.15, reaching(DEAD * 0.9, 70, 4, 1.4)),
		...after(0.2, rising(cold, DEAD * 0.9, 60, 2, 0.34)),
		lit(cold.body, 2.2, 14, 1.3),
		shakes(0.4, 0.5)
	),
	// (on each one that got up: the light it came out of the ground in, and the fire it goes on by)
	'skarneth:called': lasts(
		{
			for: 0.9,
			band: {
				...own('beams'),
				from: [0.5, 1],
				to: [0.5, 1.15],
				rise: [
					[0, 0.3],
					[0.3, 4.5],
					[1, 5]
				],
				repeat: [3, 1],
				spin: 0.8,
				color: [hot(cold.light, 1.5), hot(cold.body, 1.4)],
				alpha: [
					[0, 0],
					[0.3, 0.8],
					[1, 0]
				]
			}
		},
		footed('sigil_mask', fade(cold.light, 0.9), 0.9, { spin: 0.7 }),
		{ ...tongues(cold, 5, 1.7, 0.4, { local: true }), offset: [0, 0.7, 0] }
	),
	'skarneth:lies-down': once(shock(cold, 1.1, 0.4), { for: 0.25, offset: [0, 0.6, 0], ...tongues(cold, 20, 1.6, 0.5) })
}

export const spells: Spells = {
	coldclause: spell(cold.body, STAB, { winds: 'skarneth:gathers', zone: 'skarneth:clause', hits: 'skarneth:chilled-by' }),
	fairbargain: spell(amber.body, RAISE, { winds: 'skarneth:gathers', tie: 'skarneth:signs', cast: 'skarneth:signed', on: 'target' }),
	opengate: spell(cold.body, RAISE, {
		winds: 'skarneth:gathers',
		leaves: 'skarneth:gate-shuts',
		cast: 'skarneth:gate-opens',
		hits: 'skarneth:chilled-by'
	}),
	nobodyleft: spell(cold.body, ULTIMATE, { winds: 'skarneth:gathers', stirs: 'skarneth:names', leaves: 'skarneth:nobody', quiet: true }),
	'rc.owes': wears(amber.body, 'skarneth:owes', 'skarneth:paid'),
	'rc.bargained': wears(amber.body, 'skarneth:bargained', 'skarneth:bargain-over'),
	'rc.chilled': wears(cold.body, 'skarneth:chilled'),
	'rc.called': wears(cold.body, 'skarneth:called', 'skarneth:lies-down')
}
