/** Ashka, the Cinderhart: fire that was banked for a long time. Flames, burning quills, and the wings of what she is under her coat */
import type { FxBand, FxDef, FxPart } from '@v12-engine/client'
import {
	after,
	BEFORE,
	before,
	burningUp,
	clouding,
	cracked,
	fade,
	feathers,
	fireball,
	fireRing,
	flames,
	flare,
	gather,
	glows,
	hot,
	kindled,
	lit,
	mine,
	motes,
	moting,
	own,
	type Palette,
	raised,
	ribbon,
	shared,
	shock,
	sparks,
	stained,
	tail
} from './parts'
import { type Effects, SPIN, spell, type Spells, SLICE, ULTIMATE, wears } from './style'

const fire: Palette = { deep: '#a01c08', body: '#ff6414', light: '#ffc04a', heart: '#fff3c8' }
/** The bird's own fire: gold where hers is red */
const phoenix: Palette = { deep: '#d03408', body: '#ff9420', light: '#ffe27a', heart: '#fffbe4' }
/** What lies on the ground and burns on: redder than this it is pink in the light of day */
const GLOW = '#ff9228'
const SOOT = '#4a3c38'
const QUILLS = ['#ff8a2a', '#ffd45a', '#d8381c']

const once = (...parts: FxPart[]): FxDef => ({ parts })
const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
const winding = (...parts: FxPart[]): FxDef => ({ params: { time: 0.3 }, parts })

/**
 * The bird, of flame, its wings thrown open over somebody: up, held, and eaten by its own fire. `behind`: it stands at their back, and not before them
 */
const bird = (of: Palette, size: number, time: number, high: number, { climbs = 0.6, behind = false } = {}): FxPart[] =>
	(
		[
			[1.12, hot(of.body, 1.7), 0.8],
			[1, hot(of.light, 1.7), 1]
		] as const
	).map(([share, color, alpha]) => ({
		offset: [0, high, 0],
		for: time,
		particles: {
			...mine('phoenix'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			direction: [0, 1, 0],
			speed: climbs / time,
			size: [
				[0, size * share * 0.4],
				[0.16, size * share * 1.1],
				[0.35, size * share],
				[1, size * share * 1.06]
			],
			color: [
				[0, hot(of.heart, 1.8)],
				[0.25, color],
				[1, hot(of.body, 1.4)]
			],
			alpha: [
				[0, 0],
				[0.06, alpha],
				[0.55, alpha],
				[1, 0]
			],
			erode: true,
			blend: 'alpha',
			...(behind ? { front: -BEFORE, local: true } : { front: BEFORE })
		}
	}))
/** Tongues of fire lying on the ground, all licking outward: a ring of them, as far as `to` */
const licking = (of: Palette, radius: number, more: Partial<FxBand> = {}): FxBand => ({
	...burningUp(of),
	ground: true,
	from: radius * 0.35,
	to: radius,
	repeat: [Math.max(3, Math.round(radius * 1.7)), 1],
	color: hot(of.light, 1.35),
	far: hot(of.deep, 1.9),
	...more
})
/** Ground that burns, `radius` wide: it turns slowly under whoever stands in it */
const smoulders = (of: Palette, radius: number, more: Partial<FxBand> = {}): FxBand => ({
	shape: 'along',
	...mine('blaze'),
	ground: true,
	from: -radius,
	to: radius,
	width: radius * 2,
	spin: 0.5,
	color: hot(of.light, 1.5),
	...more
})
/** Fire that runs out over the ground from a spot, all the way round, as far as it burns, and goes out from its middle */
const spreads = (of: Palette, radius: number, time = 0.6): FxPart[] => [
	{
		for: time,
		band: licking(of, radius, {
			from: [
				[0, 0],
				[0.25, radius * 0.3],
				[1, radius * 0.72]
			],
			to: [
				[0, radius * 0.35],
				[0.22, radius],
				[1, radius]
			],
			erode: [
				[0, 0],
				[0.35, 0.05],
				[1, 1]
			]
		})
	},
	{
		for: time * 1.5,
		band: smoulders(of, radius, {
			from: [
				[0, -radius * 0.35],
				[0.18, -radius],
				[1, -radius]
			],
			to: [
				[0, radius * 0.35],
				[0.18, radius],
				[1, radius]
			],
			width: [
				[0, radius * 0.7],
				[0.18, radius * 2],
				[1, radius * 2]
			],
			color: [
				[0, hot(of.light, 1.6)],
				[0.4, hot(GLOW, 1.5)],
				[1, hot(of.body, 1.4)]
			],
			erode: [
				[0, 0],
				[0.3, 0.15],
				[1, 1]
			]
		})
	},
	{
		for: time * 0.7,
		band: {
			...own('shockwave'),
			ground: true,
			from: [
				[0, radius * 0.1],
				[0.4, radius * 0.86],
				[1, radius * 0.94]
			],
			to: [
				[0, radius * 0.25],
				[0.4, radius],
				[1, radius]
			],
			repeat: [Math.round(radius * 1.5), 1],
			color: hot(of.heart, 1.5),
			alpha: [
				[0, 1],
				[0.6, 0.9],
				[1, 0]
			]
		}
	}
]
const embers = (of: Palette, count: number, speed: number, wide = 0.5): FxPart => sparks(of, { count, speed, size: 0.2, life: 1, wide }, 5)
/** Something burns on somebody: tongues of it up their sides */
const ablaze = (of: Palette, rate: number, size: number, high = 1.3): FxPart =>
	flames(of, 0.5, 0, size, 0.55, { bursts: undefined, rate, shape: { type: 'cylinder', radius: 0.5, height: high }, front: BEFORE, local: true })

/** Fire that goes straight up round her, to the sky */
const column = (high: number, time: number): FxPart => ({
	for: time,
	band: {
		...burningUp(phoenix),
		from: [0.7, 1.1],
		to: [0.5, 1.5],
		rise: [
			[0, high * 0.2],
			[0.2, high],
			[1, high * 1.1]
		],
		repeat: [2, 1],
		spin: 2.5,
		erode: [
			[0, 0],
			[0.3, 0.15],
			[1, 1]
		]
	}
})

const LANDS = 2.3
/** States are drawn up to so many times as large as they say (`style.ts`): her true reach of 3.2 is this */
const BURNS = 3.2 / 1.6

export const effects: Effects = {
	// out of fights: heat goes into her
	'cinderhart:banking': lasts({
		offset: [0, 1.2, 0],
		particles: {
			...shared('ember', 'spark'),
			shape: { type: 'sphere', radius: 1.2, rim: true },
			rate: 12,
			lifetime: [0.5, 0.7],
			speed: [-2, -1.5],
			billboard: 'stretched',
			stretch: [1.5, 2.5],
			size: [
				[0, 0.05],
				[1, 0.17]
			],
			color: [
				[0, fade(fire.body, 0)],
				[0.4, fire.light],
				[1, fire.heart]
			],
			blend: 'alpha',
			front: BEFORE,
			local: true
		}
	}),
	// stored: coals that go round her, and the glow of them on the ground
	'cinderhart:coals': lasts(
		...[0, 1, 2].map((i): FxPart => ({
			offset: [0, 0.85, 0],
			orbit: { radius: 0.95, turns: 0.45, phase: i / 3 },
			particles: {
				...own('shard'),
				fallback: 'dot',
				flipbook: { columns: 4, rows: 1, fps: 0, random: false },
				rate: 20,
				lifetime: 0.09,
				speed: 0,
				size: 0.34,
				color: hot(fire.body, 2),
				alpha: 1,
				blend: 'alpha',
				local: true
			}
		})),
		...[0, 1, 2].map((i): FxPart => ({
			offset: [0, 0.85, 0],
			orbit: { radius: 0.95, turns: 0.45, phase: i / 3 },
			trail: { color: fade(fire.light, 0.9), width: 0.22, time: 0.4, soft: true, blend: 'alpha', taper: true }
		})),
		{ band: { ...mine('aim_fill'), ground: true, from: 0, to: 0.85, color: hot(fire.body, 1.3), alpha: 0.28, fadeIn: 0.2, fade: 0.3 } }
	),
	'cinderhart:spends': once(
		...before(1.1, flare(fire, 2, 0.14), embers(fire, 14, 6, 0.3)),
		flames(fire, 0.5, 8, 1, 0.5, { front: BEFORE }),
		shock(fire, 1.4, 0.3)
	),

	'cinderhart:ember': winding(gather(fire, 1.4, 60), kindled(fire, 1.7)),
	'cinderhart:draws': winding({
		for: (p) => p.time as number,
		band: {
			...own('shockwave'),
			ground: true,
			from: [2.9, 0.2],
			to: [3.2, 0.5],
			repeat: [5, 1],
			color: hot(fire.body, 1.3),
			alpha: [
				[0, 0],
				[0.4, 0.8],
				[1, 1]
			]
		}
	}),
	'cinderhart:heartfire': once(
		...before(1.6, flare(fire, 4, 0.16)),
		...spreads(fire, 3.2),
		fireRing(fire, 3.2, 1.7, 0.6),
		...after(0.07, fireRing(phoenix, 2.2, 1.3, 0.45)),
		...cracked(1.9, 1.6, fire),
		flames(fire, 2.4, 20, 1.3, 0.7),
		embers(fire, 30, 8, 1),
		lit(fire.body, 1.6, 8, 0.45),
		{ shake: 0.18 }
	),
	// (played for each bite of the fire too: a lick of it, and no more)
	'cinderhart:burnt': once(
		...before(1.1, embers(fire, 7, 5, 0.3)),
		flames(fire, 0.55, 6, 1.1, 0.5, { shape: { type: 'cylinder', radius: 0.55, height: 1 }, front: BEFORE }),
		{ flash: { color: '#ff9a3a', time: 0.12 } }
	),

	// one wing beaten ahead, and seven quills let go off it
	'cinderhart:wingbeat': once(
		...raised(1.5, flare(phoenix, 2.4, 0.13)),
		{
			offset: [0, 1.1, 0],
			for: 0.34,
			band: {
				...own('firewing'),
				from: [
					[0, 0.4],
					[1, 1.4]
				],
				to: [
					[0, 1.6],
					[0.3, 3],
					[1, 3.7]
				],
				arc: 0.95,
				repeat: [2, 1],
				color: hot(phoenix.light, 1.4),
				far: hot(fire.body, 1.4),
				erode: [
					[0, 0],
					[0.35, 0.1],
					[1, 1]
				]
			}
		},
		embers(fire, 14, 6),
		...feathers(QUILLS, 6, 0.4, { high: 1.4, speed: 3, life: 1.3 }),
		lit(fire.body, 1.2, 7, 0.35)
	),
	'cinderhart:quill': {
		loop: true,
		stop: 'fade',
		fade: 0.12,
		parts: [
			{
				band: {
					shape: 'along',
					facing: 'camera',
					...mine('quill'),
					from: -1,
					to: 1.05,
					width: 1.15,
					color: hot(phoenix.light, 1.9),
					fadeIn: 0.04
				}
			},
			tail(fire, 2.6, 0.5, { color: hot(fire.body, 1.5), alpha: 0.9 }),
			ribbon(fire.light, 0.16, 0.2),
			flames(fire, 0.15, 0, 0.6, 0.35, { bursts: undefined, rate: 22, speed: [0, 0.6] })
		]
	},
	'cinderhart:crouches': winding(embers(fire, 10, 4)),
	'cinderhart:leaps': {
		length: 0.5,
		parts: [
			...raised(1.2, ribbon(fire.body, 1.7, 0.4, 0.8), ribbon(phoenix.light, 0.7, 0.3, 0.95)),
			...bird(phoenix, 3.6, 0.5, 2.6, { climbs: 0, behind: true }),
			...raised(0.8, flames(phoenix, 0.5, 0, 1.3, 0.5, { bursts: undefined, rate: 44, speed: [0.1, 0.8] }))
		]
	},
	'cinderhart:lands': once(
		...raised(1, flare(phoenix, 3.4, 0.14)),
		...bird(fire, 3.6, 0.5, 2.4),
		...spreads(fire, LANDS, 0.45),
		fireRing(fire, LANDS, 1.5, 0.5),
		...raised(0.7, ...fireball(2, 0.4)),
		...after(0.04, shock({ deep: SOOT, body: SOOT, light: '#8a7468', heart: fire.light }, LANDS * 1.1, 0.5, { solid: true })),
		embers(fire, 22, 8),
		stained('#1c0c06b0', LANDS * 0.9, 4),
		lit(fire.body, 1.5, 7, 0.4),
		{ shake: 0.2 }
	),
	'cinderhart:alight.ground': {
		loop: true,
		stop: 'fade',
		fade: 0.5,
		parts: [
			{ band: smoulders(fire, LANDS, { color: hot(GLOW, 1.4), alpha: 0.95, fadeIn: 0.25, fade: 0.5 }) },
			{ band: smoulders(phoenix, LANDS * 0.8, { spin: -0.8, turn: 1, alpha: 0.4, fadeIn: 0.25, fade: 0.5 }) },
			{ band: { ...burningUp(fire), from: LANDS * 0.94, to: LANDS, rise: 0.6, repeat: [10, 1], spin: 0.15, fadeIn: 0.2, fade: 0.4 } },
			flames(fire, LANDS * 0.8, 0, 0.95, 0.7, { bursts: undefined, rate: 26 }),
			glows(fire.body, 0.8, 5)
		]
	},
	'cinderhart:alight': lasts(
		// (as it catches)
		...before(1.1, flare(fire, 1.7, 0.13)),
		{ band: { ...burningUp(fire), from: 0.72, to: 0.6, rise: 0.95, repeat: [2, 1], spin: 0.3, alpha: 0.9, fadeIn: 0.12, fade: 0.3 } },
		ablaze(fire, 17, 1.15)
	),
	// slowed: burnt feathers stuck in them, weighing them down
	'cinderhart:scorched': lasts(
		{
			offset: [0, 1.7, 0],
			particles: {
				...mine('sign_slow'),
				shape: { type: 'ring', radius: 0.7 },
				direction: [0, -1, 0],
				rate: 5,
				lifetime: [0.6, 0.9],
				speed: [1, 1.5],
				size: [
					[0, 0.3],
					[0.3, 0.55],
					[1, 0.42]
				],
				color: hot(fire.light, 1.5),
				alpha: [
					[0, 0],
					[0.25, 1],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{
			band: {
				...own('shockwave'),
				ground: true,
				from: 0.62,
				to: 1,
				repeat: [3, 1],
				color: hot(fire.light, 1.3),
				far: hot(fire.body, 1.3),
				spin: -0.7,
				alpha: 0.9,
				fadeIn: 0.12,
				fade: 0.25
			}
		}
	),

	'cinderhart:hands': winding(
		{
			for: (p) => p.time as number,
			particles: {
				...shared('glow', 'soft'),
				rate: 30,
				lifetime: 0.16,
				speed: 0,
				size: 1.5,
				color: phoenix.body,
				alpha: 0.5,
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{ for: (p) => p.time as number, ...flames(phoenix, 0.1, 0, 0.9, 0.35, { bursts: undefined, rate: 26, front: BEFORE }) }
	),
	'cinderhart:drawn': winding(
		{
			for: (p) => p.time as number,
			band: { ...burningUp(fire), from: [4, 0.6], to: [4.1, 0.7], rise: [0.3, 1.9], repeat: [6, 1], spin: 3, fadeIn: 0.1 }
		},
		{
			for: (p) => p.time as number,
			band: {
				...own('shockwave'),
				ground: true,
				from: [3.6, 0.3],
				to: [4.2, 0.7],
				repeat: [5, 1],
				color: hot(fire.body, 1.3),
				alpha: [
					[0, 0],
					[0.4, 0.9],
					[1, 1]
				]
			}
		}
	),
	'cinderhart:phoenixfire': once(
		...raised(1.6, flare(phoenix, 6, 0.18)),
		...bird(phoenix, 7.5, 1.15, 4.2, { climbs: 1.6 }),
		column(7, 0.8),
		...spreads(phoenix, 3.2, 0.7),
		fireRing(phoenix, 3.2, 3, 0.85),
		...cracked(2.4, 2.4, fire),
		flames(phoenix, 2.2, 26, 1.8, 0.9),
		embers(phoenix, 46, 11, 1.2),
		...feathers(QUILLS, 18, 0.5, { high: 1.6, wide: 0.8, speed: 6, life: 2.2 }),
		lit(phoenix.body, 2.2, 12, 0.9),
		{ shake: { strength: 0.4, time: 0.4 } }
	),
	'cinderhart:aflame': {
		loop: true,
		stop: 'fade',
		fade: 0.5,
		parts: [
			// (how far she burns, low over the ground)
			{ band: { ...burningUp(fire), from: BURNS * 0.97, to: BURNS, rise: 0.38, repeat: [12, 1], spin: 0.5, fadeIn: 0.3, fade: 0.5 } },
			{ band: licking(fire, BURNS, { from: BURNS * 0.72, alpha: 0.7, spin: 0.2, fadeIn: 0.3, fade: 0.5 }) },
			{ band: smoulders(fire, BURNS * 0.95, { color: hot(GLOW, 1.4), alpha: 0.6, fadeIn: 0.3, fade: 0.5 }) },
			// the wings she keeps
			{
				offset: [0, 2, 0],
				particles: {
					...mine('phoenix'),
					rate: 7,
					lifetime: 0.42,
					speed: 0,
					size: [
						[0, 2.9],
						[1, 3.1]
					],
					color: [hot(phoenix.light, 1.6), hot(fire.body, 1.7)],
					alpha: [
						[0, 0],
						[0.3, 0.6],
						[0.7, 0.6],
						[1, 0]
					],
					blend: 'alpha',
					front: -0.8,
					local: true
				}
			},
			ablaze(phoenix, 16, 0.9, 1.6),
			moting(phoenix, 16, 0.2, { radius: BURNS * 0.85, high: 0.3, up: 2 }),
			glows(phoenix.body, 1.1, 6, 0.25)
		]
	},
	// she got up again: what the egg does
	'cinderhart:risen': {
		loop: false,
		stop: 'finish',
		parts: [
			...raised(1.2, flare(phoenix, 5, 0.2)),
			...bird(phoenix, 5, 1.2, 2.6, { climbs: 1.2 }),
			column(5, 0.9),
			...spreads(phoenix, 2.5, 0.7),
			fireRing(phoenix, 2.5, 2.4, 0.9),
			{
				for: 0.75,
				offset: [0, 0.05, 0],
				band: {
					...mine('film'),
					from: 0.95,
					to: 0.12,
					rise: 2.5,
					bulge: 0.6,
					repeat: [2, 1],
					spin: 1,
					color: hot(phoenix.light, 1.7),
					far: hot(phoenix.body, 1.5),
					erode: [
						[0, 0],
						[0.7, 0.1],
						[1, 1]
					]
				}
			},
			embers(phoenix, 44, 9, 0.9),
			...feathers(QUILLS, 24, 0.42, { high: 1.4, wide: 0.7, speed: 5, life: 2.2 }),
			...before(1, motes(phoenix, 18, 0.3, { speed: 3, time: 1.2 })),
			lit(phoenix.body, 2.6, 13, 1.2),
			{ shake: { strength: 0.6, time: 0.5 } }
		]
	},
	'cinderhart:cools': once(
		clouding(SOOT, 0, 0.9, 1, 1, { rate: undefined, bursts: [{ at: 0, count: 5 }], shape: { type: 'sphere', radius: 0.4 } }),
		embers(fire, 10, 3)
	)
}

export const spells: Spells = {
	bankedcoals: spell(fire.body, undefined, { hits: 'cinderhart:spends' }, { quiet: true }),
	heartfire: spell(fire.body, SPIN, {
		winds: 'cinderhart:ember',
		stirs: 'cinderhart:draws',
		cast: 'cinderhart:heartfire',
		on: 'caster',
		hits: 'cinderhart:burnt'
	}),
	burntquills: spell(fire.body, SLICE, {
		winds: 'cinderhart:ember',
		cast: 'cinderhart:wingbeat',
		on: 'caster',
		flies: 'cinderhart:quill',
		flat: 1.2,
		hits: 'cinderhart:burnt'
	}),
	cinderleap: spell(fire.body, undefined, {
		winds: 'cinderhart:crouches',
		rushes: 'cinderhart:leaps',
		lands: 'cinderhart:lands',
		hits: 'cinderhart:burnt',
		zone: 'cinderhart:alight.ground'
	}),
	phoenixfire: spell(phoenix.body, ULTIMATE, {
		winds: 'cinderhart:ember',
		hands: 'cinderhart:hands',
		stirs: 'cinderhart:drawn',
		cast: 'cinderhart:phoenixfire',
		on: 'caster'
	}),
	'rc.banking': wears(fire.body, 'cinderhart:banking'),
	'rc.coals': wears(fire.body, 'cinderhart:coals'),
	'rc.alight': wears(fire.body, 'cinderhart:alight'),
	'rc.scorched': wears(fire.light, 'cinderhart:scorched'),
	'rc.aflame': wears(phoenix.body, 'cinderhart:aflame', 'cinderhart:cools'),
	'rc.ashka.risen': wears(phoenix.body, 'cinderhart:risen')
}
