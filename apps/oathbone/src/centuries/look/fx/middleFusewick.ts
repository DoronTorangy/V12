/** Fusewick: everything of his is a firework. Powder, smoke, paper, and stars in every colour he has */
import type { FxDef, FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import { lasts, meanwhile, once, shakes } from './middleParts'
import {
	after,
	ANY_WAY,
	BEFORE,
	before,
	breaking,
	BREAST,
	cloud,
	clouding,
	cracked,
	drifting,
	fade,
	fireball,
	flare,
	hot,
	impact,
	kindled,
	lit,
	mine,
	own,
	pooled,
	raised,
	reach,
	ribbon,
	shaft,
	shared,
	shock,
	stained,
	tail
} from './parts'
import { CHOP, type Effects, spell, type Spells, THROW, ULTIMATE, wears } from './style'

const powder = PALETTES.fusewick
const SMOKE = ['#c0b2a6', '#6a5e58'] as const
/** The stars in his rockets, and the paper they are rolled in */
const STARS = [
	['#ffd84a', '#ff9a1c'],
	['#ff6ab0', '#ff3a6a'],
	['#7ae8ff', '#3aa0ff']
]
const PAPERS = ['#e8452c', '#f2c230', '#3aa0d8', '#f4ead0']
/** How far each reaches (`heroes/fusewick.ts`) */
const SQUIB = 1.8
const KEG = 2
const CHARGE = 1.7
const HOP = 2.4
/** And each firework of the great rocket; the first reaches a little farther */
const FINALE = 1.8

/** A star of a rocket opening, as wide as it hurts, a colour inside the next, and what is thrown out of it, which hangs, sinks and goes out */
const stars = (radius: number, count: number, high = 1.1): FxPart[] =>
	before(
		high,
		...STARS.flatMap(([light, body], i): FxPart[] => [
			{
				at: 0.03 + i * 0.045,
				particles: {
					...own('burst'),
					bursts: [{ at: 0, count: 1 }],
					lifetime: 0.4 - i * 0.05,
					speed: 0,
					angle: ANY_WAY,
					size: [
						[0, radius * 0.4],
						[0.35, radius * (2.3 - i * 0.55)],
						[1, radius * (2.6 - i * 0.6)]
					],
					color: [
						[0, hot(light, 2)],
						[1, hot(body, 1.7)]
					],
					alpha: [
						[0, 1],
						[0.45, 0.85],
						[1, 0]
					],
					blend: 'alpha'
				}
			},
			{
				particles: {
					texture: 'soft',
					shape: { type: 'sphere', radius: 0.2 },
					bursts: [{ at: 0, count }],
					lifetime: [0.55, 0.95],
					speed: [radius * 3.4, radius * 4.8],
					velocity: [
						[0, 1],
						[0.3, 0.3],
						[1, 0.06]
					],
					gravity: 1.8,
					billboard: 'stretched',
					stretch: [1.2, 2.4],
					size: [
						[0, 0.34, 0.5],
						[0.6, 0.3, 0.42],
						[1, 0]
					],
					color: [
						[0, hot('#ffffff', 2)],
						[0.25, hot(light, 1.9)],
						[1, hot(body, 1.7)]
					],
					alpha: [
						[0, 1],
						[0.75, 1],
						[1, 0]
					],
					blend: 'alpha'
				}
			}
		])
	)
/** What crackles after it */
const crackle = (wide: number, count: number, at: number): FxPart => ({
	at,
	offset: [0, 1, 0],
	particles: {
		...own('burst'),
		shape: { type: 'sphere', radius: wide },
		bursts: [0, 0.08, 0.17, 0.28].map((t) => ({ at: t, count: Math.ceil(count / 4) })),
		lifetime: [0.07, 0.14],
		speed: 0,
		angle: ANY_WAY,
		size: [0.5, 0.9],
		color: [hot('#ffffff', 2), hot(powder.light, 1.8)],
		alpha: 1,
		blend: 'alpha'
	}
})
/** A bang as wide as it hurts */
const bang = (radius: number, much = 1): FxPart[] => [
	...raised(0.5, flare(powder, radius * 2.1, 0.15)),
	...before(0.9, ...fireball(radius * 1.5, 0.55)),
	shock(powder, radius, 0.38, { broad: 0.45 }),
	cloud(SMOKE, Math.round(4 * much), radius * 0.65, radius * 1.3, 1)
]
/** One of the great rocket's: no ring to it, the fire and the smoke are its shape */
const boom = (radius: number, much = 1): FxPart[] => [
	...raised(0.5, flare(powder, radius * 2.4, 0.15)),
	...before(0.9, ...fireball(radius * 1.7, 0.6)),
	cloud(SMOKE, Math.round(4 * much), radius * 0.7, radius * 1.4, 1.1)
]
/** What is left of it: black, split ground that glows a while, and its paper coming down alight */
const burnt = (radius: number, papers: number): FxPart[] => [
	{
		for: 3.4,
		band: {
			shape: 'along',
			ground: true,
			texture: 'dot',
			from: -radius * 1.25,
			to: radius * 1.25,
			width: radius * 2.5,
			color: '#120806',
			alpha: [
				[0, 0.9],
				[0.6, 0.8],
				[1, 0]
			]
		}
	},
	...cracked(radius * 0.9, 3.4, powder),
	...drifting('scrap', ['#ffa040', '#ff6a24', '#4a2418'], papers, 0.95, { high: 1.8, speed: 6, wide: 0.6, life: 2.8 })
]
/** A fuse that burns: it spits, and a star sits on its end */
const fuse = (high: number, much = 1): FxPart[] => [
	{
		offset: [0, high, 0],
		particles: {
			...shared('ember', 'spark'),
			shape: { type: 'sphere', radius: 0.05 },
			rate: 40 * much,
			lifetime: [0.15, 0.35],
			speed: [1, 3 * much],
			gravity: 5,
			billboard: 'stretched',
			stretch: [1.5, 3],
			size: [
				[0, 0.2 * much],
				[1, 0]
			],
			color: [
				[0, hot('#ffffff', 2)],
				[0.4, hot(powder.light, 1.7)],
				[1, powder.body]
			],
			blend: 'alpha',
			front: BEFORE
		}
	},
	{
		offset: [0, high, 0],
		particles: {
			...own('burst'),
			rate: 14,
			lifetime: [0.06, 0.1],
			speed: 0,
			angle: ANY_WAY,
			size: [0.6 * much, much],
			color: hot(powder.light, 1.8),
			alpha: 1,
			blend: 'alpha',
			local: true,
			front: BEFORE
		}
	}
]
const rocket = (size: number, long: number, smoke: number): FxPart[] => [
	{ model: { src: 'folk/rocket_flight.glb', turn: 0, scale: size } },
	tail({ ...powder, light: powder.body }, long, size * 1.1),
	tail({ ...powder, light: '#fff0b0' }, long * 0.5, size * 0.6),
	clouding(SMOKE, smoke, size * 0.6, 0.3, 0.9, {
		alpha: [
			[0, 0.75],
			[0.5, 0.4],
			[1, 0]
		]
	}),
	{
		offset: [0, 0, -size * 0.9],
		particles: {
			...shared('ember', 'spark'),
			rate: 34,
			lifetime: [0.2, 0.5],
			speed: [0.4, 1.8],
			gravity: 3,
			size: [
				[0, 0.24],
				[1, 0]
			],
			color: [
				[0, hot('#ffffff', 1.8)],
				[0.4, hot(powder.light, 1.6)],
				[1, fade(powder.body, 0)]
			],
			blend: 'alpha'
		}
	}
]

/** What a small one leaves behind it: the model is the shot's own */
const small = (much: number): FxPart[] => [
	tail({ ...powder, light: powder.body }, 1.9 * much, 0.7 * much),
	tail({ ...powder, light: '#fff0b0' }, much, 0.4 * much),
	clouding(SMOKE, 24, 0.34 * much, 0.2, 0.5, {
		alpha: [
			[0, 0.7],
			[1, 0]
		]
	})
]

/** A charge he left: small, and gone within a second. The ring draws in as its fuse does */
export const chargeBurns: FxDef = {
	loop: true,
	parts: [
		...fuse(0.75, 1.2),
		pooled('#4a1a0850', CHARGE, { spin: 0, fadeIn: 0.1 }),
		{
			for: 1,
			band: {
				...mine('aim_line'),
				ground: true,
				from: [CHARGE - 0.16, 0.1],
				to: [CHARGE + 0.16, 0.5],
				color: [hot(powder.body, 1.4), hot('#ffffff', 1.6)]
			}
		},
		{ band: { ...mine('aim_line'), ground: true, from: CHARGE - 0.2, to: CHARGE + 0.1, color: hot(powder.body, 1.4), alpha: 0.9, fadeIn: 0.05 } }
	]
}

/** A keg set down: its fuse hisses, and the ground is marked as far as it will reach. The mark draws in while it is not ready to go yet */
export const kegBurns: FxDef = {
	loop: true,
	parts: [
		...fuse(1.25, 1.1),
		{ ...clouding(SMOKE, 5, 0.6, 0.5, 1.2, { gravity: -0.8, wind: 0.8 }), offset: [0, 1.3, 0] },
		pooled('#3a140838', KEG, { spin: 0 }),
		{
			for: 0.5,
			band: {
				...mine('aim_line'),
				ground: true,
				from: [KEG * 1.5, KEG - 0.2],
				to: [KEG * 1.7, KEG + 0.15],
				color: [powder.body, hot(powder.light, 1.5)],
				alpha: [0, 1]
			}
		},
		{
			at: 0.5,
			band: {
				...own('shockwave'),
				ground: true,
				from: KEG * 0.84,
				to: KEG,
				repeat: [5, 1],
				spin: 0.5,
				color: hot(powder.body, 1.3),
				far: hot(powder.light, 1.4),
				alpha: 0.9,
				fade: 0.1
			}
		}
	]
}

/** How long the row is, how fast it goes off (`FINALE` in the rules), and how far ahead of the last blast its fuse burns */
const ROW = { long: 8.7, speed: 1.45 / 0.11, ahead: 2.6 }
const burns = (age: number) => Math.min(ROW.long, ROW.ahead + age * ROW.speed)
const DONE = (ROW.long - ROW.ahead) / ROW.speed
/** The fuse of the great rocket's row: laid out along it at once, and its fire runs ahead to where the next one goes off */
const fuseRuns: FxDef = {
	parts: [
		// (what is still to burn)
		{
			for: DONE,
			band: {
				shape: 'along',
				ground: true,
				...own('rope'),
				from: [ROW.ahead, ROW.long],
				to: ROW.long + 0.2,
				width: 0.5,
				repeat: [6, 1],
				color: hot(powder.light, 1.3)
			}
		},
		// (what it leaves: a black line with fire in it)
		{
			for: 1.7,
			band: {
				shape: 'along',
				ground: true,
				texture: 'soft',
				from: 0,
				to: [
					[0, ROW.ahead],
					[DONE / 1.7, ROW.long],
					[1, ROW.long]
				],
				width: 0.95,
				color: '#120806',
				alpha: [
					[0, 0.95],
					[0.6, 0.85],
					[1, 0]
				]
			}
		},
		{
			for: 1.1,
			band: {
				shape: 'along',
				ground: true,
				...own('molten'),
				from: 0,
				to: [
					[0, ROW.ahead],
					[DONE / 1.1, ROW.long],
					[1, ROW.long]
				],
				width: 0.8,
				repeat: [5, 1],
				color: [hot(powder.light, 1.8), hot(powder.body, 1.4)],
				alpha: [
					[0, 1],
					[0.5, 0.9],
					[1, 0]
				]
			}
		},
		...fuse(0.25, 2.4).map((part): FxPart => ({ ...part, for: DONE, offset: [0, 0, 0], path: (age) => [0, 0.25, burns(age)] }))
	]
}

export const effects: Effects = {
	'fusewick:fuse-runs': fuseRuns,
	'fusewick:lights': once(...meanwhile(...fuse(0, 1.3)), kindled(powder, 1.2)),
	'fusewick:scorched': once(...impact(powder, 1.2), ...before(1.1, { ...crackle(0.7, 8, 0), offset: [0, 0, 0] })),

	// ---- Squib
	'fusewick:rocket': lasts(...rocket(1.5, 3.4, 34), ribbon(powder.light, 0.35, 0.3), {
		light: { color: powder.body, intensity: 0.6, range: 5, fade: 0.15 }
	}),
	'fusewick:squib': once(
		...bang(SQUIB),
		...stars(SQUIB, 12),
		crackle(1.3, 14, 0.14),
		...drifting('confetti', PAPERS, 12, 0.28, { high: 0.9, speed: 6, wide: 0.3, life: 1.8 }),
		stained('#1a0c0890', SQUIB * 0.55, 3),
		reach(hot(powder.light, 1.4), SQUIB, 0.45),
		lit(powder.body, 1.6, 7, 0.35),
		shakes(0.2)
	),

	// ---- Keg Toss
	'fusewick:keg': lasts(
		{ model: { src: 'folk/keg_shot.glb', turn: 0, tumble: 11, scale: 1.7 } },
		...fuse(0.3, 1.5),
		ribbon(powder.light, 0.4, 0.4),
		clouding(SMOKE, 24, 0.7, 0.4, 0.8)
	),
	'fusewick:kegs-land': once(
		cloud(SMOKE, 7, 0.9, 3, 0.8),
		shock({ ...powder, body: '#b89a78', light: '#e8d0b0' }, KEG, 0.4, { solid: true, broad: 0.3 }),
		...breaking('splinter', ['#8a3a2c', '#d8a23a'], 8, 0.32, { speed: 5, high: 0.3 }),
		shakes(0.08)
	),
	'fusewick:kegburst': once(
		...bang(KEG, 1.2),
		shaft(powder, 1.3, 4.4, 0.35),
		...stars(KEG, 8),
		...breaking('splinter', ['#8a3a2c', '#5a2018', '#d8a23a'], 14, 0.45, { speed: 9, high: 0.3 }),
		...cracked(KEG * 0.75, 1.6, powder),
		crackle(1.4, 10, 0.14),
		reach(hot(powder.light, 1.4), KEG, 0.5),
		lit(powder.body, 1.6, 7, 0.35),
		shakes(0.26)
	),
	'fusewick:chargeburst': once(
		...bang(CHARGE, 0.7),
		...stars(CHARGE, 5, 0.8),
		stained('#1a0c0880', CHARGE * 0.5, 2.5),
		reach(hot(powder.light, 1.4), CHARGE, 0.4),
		lit(powder.body, 1.2, 6, 0.3),
		shakes(0.12, 0.2)
	),
	// (what the next ones are counted on: a spark that goes round him)
	'fusewick:counts': lasts({
		offset: [0, 1.15, 0],
		orbit: { radius: 0.75, turns: 0.5, bob: 0.1 },
		particles: {
			...own('burst'),
			rate: 16,
			lifetime: [0.12, 0.2],
			speed: 0,
			angle: ANY_WAY,
			size: [0.42, 0.2],
			color: hot(powder.light, 1.6),
			blend: 'alpha'
		}
	}),

	// ---- Rocket Hop
	'fusewick:hop': once(
		...bang(HOP, 1.4),
		shaft(powder, 1.8, 5.5, 0.45),
		...stars(HOP, 11),
		...cracked(HOP * 0.8, 1.8, powder),
		...drifting('confetti', PAPERS, 12, 0.28, { high: 0.6, speed: 7, wide: 0.3, life: 1.8 }),
		...after(0.06, shock({ deep: '#8a7868', body: '#8a7868', light: '#d8c8b4', heart: '#ffffff' }, HOP, 0.6, { solid: true, broad: 0.3 })),
		reach(hot(powder.light, 1.4), HOP, 0.5),
		lit(powder.body, 1.8, 8, 0.4),
		shakes(0.28)
	),
	'fusewick:rides': lasts(
		...raised(0.3, ribbon(powder.body, 1, 0.4), ribbon('#fff0b0', 0.45, 0.28)),
		{ ...clouding(SMOKE, 34, 0.9, 0.5, 1), offset: [0, 0.2, 0] },
		{
			offset: [0, 0.3, 0],
			particles: {
				...shared('flame', 'puff'),
				flipbook: { columns: 3, rows: 2, fps: 0, random: true },
				rate: 44,
				lifetime: [0.15, 0.3],
				direction: [0, -1, 0],
				speed: [1, 3],
				size: [
					[0, 1.1],
					[1, 0.2]
				],
				color: [
					[0, hot('#fff6d4', 1.6)],
					[0.4, hot(powder.light, 1.6)],
					[1, hot(powder.body, 1.3)]
				],
				blend: 'alpha'
			}
		},
		...fuse(0.2, 1.2)
	),
	'fusewick:lands': once(cloud(SMOKE, 6, 0.9, 2.6, 0.8), shock({ ...powder, body: '#b89a78', light: '#e8d0b0' }, 1.5, 0.35, { solid: true })),

	// ---- Grand Finale
	'fusewick:crate': once(
		...meanwhile(
			...fuse(1.2, 2),
			{ ...clouding(SMOKE, 26, 1.1, 1.4, 0.9), offset: [0, 0.4, 0] },
			{
				band: {
					...own('beams'),
					from: 1,
					to: 1.3,
					rise: [0.3, 3],
					repeat: [3, 1],
					spin: 2,
					color: hot(powder.light, 1.4),
					far: powder.body,
					alpha: [0, 1]
				}
			}
		)
	),
	// (it kicks him back as it leaves: the fire goes out behind it)
	'fusewick:goes-up': once(
		...raised(BREAST, flare(powder, 4.4, 0.17)),
		...before(1, cloud(SMOKE, 12, 1.5, 6, 1.1)),
		shock({ ...powder, body: '#b89a78', light: '#e8d0b0' }, 2.6, 0.45, { solid: true, broad: 0.3 }),
		...stars(2, 7, 3),
		lit(powder.body, 1.6, 7, 0.35),
		shakes(0.24)
	),
	'fusewick:great-rocket': lasts(
		...rocket(5.6, 9, 46),
		ribbon(powder.light, 0.8, 0.45),
		// (the shadow it drags over the ground says where it is)
		...raised(-1.3, pooled('#1a0c08a0', 1.5, { spin: 0 })),
		// (it throws stars in every colour he has)
		...STARS.map(([light, body]): FxPart => ({
			offset: [0, 0, -4],
			particles: {
				...own('burst'),
				shape: { type: 'sphere', radius: 0.35 },
				rate: 20,
				lifetime: [0.25, 0.6],
				speed: [0.8, 3],
				gravity: 3,
				angle: ANY_WAY,
				size: [
					[0, 0.5, 0.85],
					[1, 0.1]
				],
				color: [hot(light!, 1.9), hot(body!, 1.6)],
				blend: 'alpha'
			}
		})),
		{ light: { color: powder.body, intensity: 1, range: 8, fade: 0.15 } }
	),
	'fusewick:steers': lasts(...fuse(1.5, 1.1), { ...clouding(SMOKE, 9, 0.9, 0.9, 1), offset: [0, 0.2, 0] }),
	// the first is the rocket itself
	'fusewick:finale-first': once(
		...boom(FINALE + 0.5, 1.8),
		...stars(FINALE + 1, 14, 2.2),
		shaft(powder, 1.9, 8, 0.45),
		...drifting('confetti', PAPERS, 18, 0.32, { high: 1.4, speed: 9, wide: 0.3, life: 2.2 }),
		...breaking('splinter', ['#8a3a2c', '#5a2018', '#d8a23a'], 12, 0.5, { speed: 10, high: 0.8 }),
		...burnt(FINALE + 0.3, 14),
		lit(powder.body, 2.4, 11, 0.5),
		shakes(0.55, 0.5)
	),
	// each one of the rest jumps up out of the ground, bursts at the height of a house, and rains
	'fusewick:finale-next': once(
		...boom(FINALE, 0.7),
		{
			for: 0.24,
			band: {
				shape: 'along',
				facing: 'camera',
				...own('tail'),
				from: 0,
				to: 0.1,
				rise: [0.5, 3.2],
				width: 0.7,
				color: hot(powder.light, 1.7),
				alpha: [1, 0]
			}
		},
		...stars(FINALE, 7, 1.9),
		crackle(1.3, 8, 0.16),
		...burnt(FINALE * 0.85, 7),
		lit(powder.body, 1.3, 6, 0.25),
		shakes(0.2, 0.2)
	),

	// ---- his plain attack: small rockets, and a fat one when the next thing he does is the fourth
	'fusewick:shot-leaves': once(flare(powder, 1.5, 0.1), cloud(SMOKE, 3, 0.45, 2, 0.5)),
	'fusewick:shot': lasts(...small(1)),
	'fusewick:shot-heavy': lasts(...small(1.6), ...fuse(0, 0.8), { light: { color: powder.body, intensity: 0.5, range: 4, fade: 0.15 } }),
	'fusewick:shot-hits': once(...bang(0.95, 0.5), crackle(0.5, 6, 0.06)),
	'fusewick:shot-hits-heavy': once(...bang(1.5, 0.8), ...stars(1.1, 5, 0.1), crackle(0.9, 10, 0.1), shakes(0.08, 0.14))
}

export const spells: Spells = {
	squib: spell(powder.body, THROW, {
		winds: 'fusewick:lights',
		flies: 'fusewick:rocket',
		flat: 1.1,
		strike: 'fusewick:squib',
		hits: 'fusewick:scorched'
	}),
	kegtoss: spell(powder.body, THROW, { winds: 'fusewick:lights', flies: 'fusewick:keg', strike: 'fusewick:kegs-land' }),
	'rc.kegburst': spell(powder.body, undefined, { hits: 'fusewick:scorched' }),
	'rc.kegtouched': spell(powder.body, undefined, { quiet: true }),
	'rc.chargeburst': spell(powder.body, undefined, { hits: 'fusewick:scorched' }),
	rockethop: spell(powder.body, CHOP, {
		winds: 'fusewick:lights',
		leaves: 'fusewick:hop',
		hits: 'fusewick:scorched',
		rushes: 'fusewick:rides',
		lands: 'fusewick:lands'
	}),
	grandfinale: spell(powder.body, ULTIMATE, {
		winds: 'fusewick:lights',
		stirs: 'fusewick:crate',
		flies: 'fusewick:great-rocket',
		flat: 1.4,
		offBody: true,
		zone: 'fusewick:fuse-runs',
		ownGround: true,
		cast: 'fusewick:goes-up',
		on: 'caster',
		hits: 'fusewick:scorched'
	}),
	// (by the names its fireworks arrive under)
	'rc.finalefirst': spell(powder.body, undefined, { strike: 'fusewick:finale-first' }),
	'rc.finalenext': spell(powder.body, undefined, { strike: 'fusewick:finale-next' }),
	'rc.steers': wears(powder.body, 'fusewick:steers'),
	'rc.burstnow': wears(powder.body),
	'rc.fuse': wears(powder.body, 'fusewick:counts'),
	'rc.squibfuse': wears(powder.body)
}
