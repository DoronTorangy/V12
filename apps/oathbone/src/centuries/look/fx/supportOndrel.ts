/** Ondrel, the Deepcaller: the deep, the one light he brought up from it, and the iron bell he went down in */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	BREAST,
	after,
	before,
	drops,
	edge,
	fade,
	flare,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	motes,
	moting,
	own,
	pooled,
	raised,
	reach,
	ribbon,
	ringWall,
	shaft,
	shards,
	shared,
	shock,
	splash,
	tail,
	tied,
	type Palette
} from './parts'
import { UNDERTOW } from '../../heroes/ondrel'
import { lane } from './bottomParts'
import { type Effects, RAISE, spell, type Spells, THROW, ULTIMATE, wears } from './style'
import { disc, flown, glow, hoop, hoopOnce, kept, lasts, meanwhile, once, placed, shakes } from './supportParts'

const light = PALETTES.deepcaller
/** Water where no light comes */
const deep: Palette = { deep: '#031a2c', body: '#0f5c80', light: '#58c8d8', heart: '#dffcff' }
const IRON = '#c8b088'
const whirl = mine('whirl')

/** How fast the water runs in his strip, to look at: as the rules have it at the last rank */
const RUNS = UNDERTOW.speed[3]
/** The water of the river itself */
const RIVER: Palette = { deep: '#0c3a50', body: '#2f9ac0', light: '#a4e2ea', heart: '#f4ffff' }
/** As wide as the sluice is, and its middle */
const SLUICE = { wide: 5, middle: 1.1 }
/** How far his light swings out, for one drawn as large as he is */
const SWING = 5.4

/** Bubbles that come up out of a circle, so many a second */
const bubbling = (radius: number, rate: number, size = 0.3): FxPart => ({
	offset: [0, 0.1, 0],
	particles: {
		texture: 'ring',
		shape: { type: 'cylinder', radius, height: 0.2 },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.5, 1.1],
		speed: [1, 2.4],
		noise: 0.5,
		size: [
			[0, 0.05],
			[0.6, size * 0.5, size],
			[1, size * 0.6, size * 1.2]
		],
		color: [light.heart, light.light],
		alpha: [
			[0, 0.9],
			[0.85, 0.9],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** A line of his light between two */
const lightLine = (wide: number, more = {}): FxPart[] => [
	{
		band: {
			shape: 'along',
			facing: 'camera',
			toward: true,
			...mine('aim_line'),
			width: wide * 2.2,
			color: hot(light.body, 1.5),
			alpha: 0.7,
			bulge: -0.2,
			fadeIn: 0.05,
			fade: 0.2,
			...more
		}
	},
	tied('rope', hot(light.light, 1.5), wide, { lit: false, scroll: [-0.8, 0], bulge: -0.2, ...more })
]

/** A drop of his light, heavy at the front, with the cold blue of the deep round it: so large */
const drop = (size: number): FxPart[] => [
	glow(fade(light.body, 0.75), size * 1.9),
	{ ...tail(deep, size * 2.6, size * 1.1, { color: hot(deep.light, 1.3), alpha: 0.8 }) },
	flown(own('drop'), size * 1.7, hot(light.body, 1.7), size * 1.15, { turn: 0 }),
	flown(own('drop'), size * 0.95, hot(light.heart, 1.9), size * 0.55),
	ribbon(light.light, size * 0.4, 0.22)
]

/** So far the water runs out over the grass at either end (its picture is painted to this: `spell_pictures_ground.py`) */
const OUT = 0.8

export const effects: Effects = {
	// ---- his plain attack: a drop off the lamp, and every third the whole bulb of it, that bursts as the deep lets go
	'deepcaller:shot-leaves': once(flare(light, 1.3, 0.1)),
	'deepcaller:shot': lasts(...drop(0.62), bubbling(0.12, 16, 0.2), { light: { color: light.body, intensity: 0.35, range: 3, fade: 0.12 } }),
	'deepcaller:shot-heavy': lasts(...drop(1.05), bubbling(0.3, 34, 0.34), { light: { color: light.body, intensity: 0.6, range: 4, fade: 0.12 } }),
	'deepcaller:shot-hits': once(flare(light, 1.7, 0.11), drops(light, { count: 9, speed: 4.5, size: 0.2 })),
	'deepcaller:shot-hits-heavy': once(
		flare(light, 2.9, 0.15),
		drops(light, { count: 20, speed: 6.5, size: 0.3 }),
		{ for: 0.3, ...bubbling(0.6, 60, 0.45) },
		{
			for: 0.28,
			offset: [0, -0.5, 0],
			band: { ...own('wavecrest'), from: [0.2, 0.7], to: [0.3, 1.5], rise: [0.4, 1.5], repeat: [3, 1], color: hot(light.light, 1.5), erode: [0, 1] }
		},
		shakes(0.06, 0.12)
	),

	// ---- the light swings out
	'deepcaller:swings': once(
		...[0, 0.5].map((phase): FxPart => ({
			for: 0.75,
			orbit: { radius: SWING * 0.55, turns: 1.3, phase, height: 1.1 },
			particles: {
				...shared('flare', 'flare'),
				rate: 40,
				lifetime: 0.12,
				speed: 0,
				size: [1.1, 1.8],
				angle: [0, 6.28],
				color: hot(light.heart, 1.4),
				alpha: 1,
				blend: 'alpha',
				local: true
			}
		})),
		...[0, 0.5].map((phase): FxPart => ({
			for: 0.75,
			orbit: { radius: SWING * 0.55, turns: 1.3, phase, height: 1.1 },
			...ribbon(light.light, 0.7, 0.3)
		})),
		...raised(BREAST, flare(light, 2.2, 0.18)),
		lit(light.body, 1.2, 9, 0.8)
	),
	'deepcaller:lured': lasts(
		kept(shared('flare', 'flare'), hot(light.light, 1.5), 1.2, 2.9, { angle: [0, 6.28] }),
		hoop(own('ripplering'), hot(light.light, 1.2), 0.95, 0.1, 0.45, { spin: -0.8, alpha: 0.7 }),
		moting(light, 6, 0.24, { up: 0.5 })
	),

	// ---- the line
	'deepcaller:casts-off': once(gather(light, 1.3, 60, 0.2), kindled(light, 1.7)),
	'deepcaller:hook': lasts(
		glow(fade(light.body, 0.8), 2.4),
		{ ...tail(light, 3, 1, { alpha: 0.7 }) },
		flown(mine('lighthook'), 2, hot(light.heart, 1.7), 1.7, { far: hot(light.light, 1.6) }),
		ribbon(light.light, 0.4, 0.3),
		bubbling(0.3, 26, 0.3),
		{ light: { color: light.body, intensity: 0.7, range: 5, fade: 0.2 } }
	),
	'deepcaller:line': lasts(...lightLine(0.2)),
	'deepcaller:catches': once(
		...impact(light, 1.5),
		...before(1.2, drops(light, { count: 16, speed: 7, size: 0.26 })),
		hoopOnce(own('rope'), light, [2, 0.9], 0.9, 0.3, 0.35, { spin: 9, repeat: [8, 1] }),
		shock(light, 1.9, 0.4),
		lit(light.body, 1, 5, 0.35),
		shakes(0.1, 0.15)
	),
	// (the hook is in them, and he can still come after it)
	'deepcaller:hooked': lasts(
		kept(mine('lighthook'), hot(light.heart, 1.6), 1.15, 1.5, { angle: 2.2 }),
		hoop(own('rope'), hot(light.light, 1.3), 1, 0.8, 0.24, { repeat: [8, 1], tip: 0.14, spin: 0.5 }),
		moting(light, 7, 0.24)
	),
	'deepcaller:pulled': {
		loop: true,
		stop: 'fade',
		fade: 0.2,
		parts: [
			{ offset: [0, 1.3, 0], ...tail(light, 4, 1.9, { alpha: 0.85 }) },
			{ offset: [0, 1.6, 0], ...ribbon(light.heart, 0.4, 0.35) },
			bubbling(0.6, 26, 0.36)
		]
	},
	'deepcaller:there': once(splash(deep, 4, 1.5, 0.8, 0.5), shock(light, 1.7, 0.35, { solid: true, picture: 'ripplering' })),

	// ---- the deep under a place
	'deepcaller:calls': once(gather(light, 1, 46, 0.18), kindled(light, 1.3)),
	// (it can be seen opening, and how long is left)
	'deepcaller:undertow': lasts(
		// (a piece of the river: its bed between two banks that wander, and the foam that hangs along them)
		lane(UNDERTOW.length + OUT, 2, {
			...mine('stream'),
			from: -OUT,
			color: hot('#2a9fd0', 1.45),
			fadeIn: 0.12,
			fade: 0.6
		}),
		...(
			[
				[3.4, 1, RIVER.light, 0.6, 0.6],
				[4.6, 1.45, RIVER.heart, 0.45, 0.6]
			] as const
		).map(([every, fast, color, wide, alpha], i): FxPart => ({
			offset: [0, 0.03 + i * 0.02, 0],
			...lane(UNDERTOW.length, UNDERTOW.width * 1.5 * wide, {
				...mine('rapids'),
				every,
				scroll: [(-RUNS * fast) / every, 0],
				ripple: { height: 0.12, length: 2.6, speed: RUNS },
				color: hot(color, 1.15),
				alpha,
				ends: [0.3, 0.34],
				fadeIn: 0.15,
				fade: 0.5
			})
		})),
		{
			offset: [0, 0.06, 0],
			...lane(UNDERTOW.length + OUT, 2, {
				...mine('streamfoam'),
				from: -OUT,
				ripple: { height: 0.07, length: 1.7, speed: 2 },
				color: hot(RIVER.heart, 1.15),
				fadeIn: 0.15,
				fade: 0.5
			})
		},
		// (broken water, here and there, and never twice in the same place)
		...[1.4, 3.6, 5.8].map((far): FxPart => {
			const water = splash(RIVER, 0, 0.85, 0, 0.45) as Extract<FxPart, { particles: unknown }>
			return {
				offset: [0, 0.25, far],
				particles: {
					...water.particles,
					bursts: undefined,
					rate: 7,
					shape: { type: 'box', size: [UNDERTOW.width * 1.8, 0.02, 2.2] },
					direction: [0, 0, 1],
					speed: RUNS
				}
			}
		}),
		// (and what it has torn loose: weed, wood and leaves, as fast as it carries a hero)
		...(
			[
				['#7f9440', 3.2, 0.95],
				['#a87c4c', 2, 0.85]
			] as const
		).map(([color, rate, size]): FxPart => ({
			offset: [0, 0.16, 0.5],
			particles: {
				...mine('drift'),
				flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
				shape: { type: 'box', size: [UNDERTOW.width * 1.5, 0.02, 0.8] },
				direction: [0, 0, 1],
				rate,
				bursts: [{ at: 0, count: 1 }],
				lifetime: [(UNDERTOW.length - 1.8) / RUNS, (UNDERTOW.length - 1) / RUNS],
				speed: [RUNS * 0.88, RUNS],
				size: [
					[0, size * 0.3],
					[0.1, size * 0.65, size],
					[0.9, size * 0.65, size],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-1.6, 1.6],
				color,
				alpha: [
					[0, 0],
					[0.1, 1],
					[0.9, 1],
					[1, 0]
				],
				blend: 'alpha',
				lit: true
			}
		})),
		{ light: { color: RIVER.light, intensity: 0.45, range: 6, fade: 0.4 }, offset: [0, 1.5, UNDERTOW.length / 2] }
	),
	// it breaks up through the ground all along, from where he drew it from, and throws the earth aside
	'deepcaller:comes-up': once(
		...[0.6, 2.6, 4.6, 6.6].flatMap((far, i) =>
			after(
				i * 0.05,
				...placed(
					0,
					0,
					far,
					splash(RIVER, 4, 1.9, 1, 0.5),
					drops(RIVER, { count: 9, speed: 6.5, size: 0.3, wide: 0.9 }),
					...shards(['#6a5238', '#4c3c2a'], 6, 0.34, { high: 0.3, speed: 5, wide: 0.9 })
				)
			)
		),
		shakes(0.16, 0.22)
	),
	'deepcaller:sinks': once(
		...[1.5, 4, 6.5].flatMap((far) => placed(0, 0, far, { for: 0.5, ...bubbling(UNDERTOW.width * 0.9, 22, 0.4) })),
		...placed(0, 0, UNDERTOW.length, splash(light, 4, 1.8, 0.9, 0.6), drops(light, { count: 12, speed: 6, size: 0.3, wide: 0.8 }))
	),
	'deepcaller:dragged': once(...impact(light, 1.1), splash(light, 2, 1.5, 0.4, 0.5), ...before(1, drops(light, { count: 10, speed: 5, size: 0.24 }))),

	// ---- the bell
	'deepcaller:bell-falls': once(
		...after(0.14, splash(light, 5, 1.6, 1.3, 0.55), ...before(1.2, flare(light, 1.9, 0.14)), lit(light.body, 0.8, 5, 0.4), shakes(0.16, 0.2))
	),
	// (let down on its chain: it is over them in a seventh of a second)
	'deepcaller:bell': lasts(
		...(
			[
				[0, { ...mine('bellskin'), from: 1.24, to: 1.02, rise: 2, bulge: 0.1, repeat: [2, 1], spin: 0.25 }],
				[1.98, { ...mine('bellskin'), from: 1.04, to: 0.18, rise: 0.75, bulge: 0.34, repeat: [1, 0.25], spin: 0.25 }],
				[-0.02, { ...own('rope'), from: 1.24, to: 1.34, rise: 0.16, repeat: [12, 1], spin: 0.25 }]
			] as const
		).map(([high, band]): FxPart => ({
			path: (age) => [0, high + 7 * Math.max(0, 1 - age / 0.14) ** 2, 0],
			band: { ...band, color: hot(IRON, 1.25), lit: true, far: hot('#e8d4a8', 1.25), alpha: 0.95, fade: 0.2 }
		})),
		{
			offset: [0, 2.7, 0],
			band: {
				shape: 'along',
				facing: 'camera',
				...own('chain'),
				to: 0.01,
				rise: 4.5,
				width: 0.36,
				every: 0.5,
				ends: [0, 0.6],
				color: hot(IRON, 1.3),
				lit: true,
				fadeIn: 0.1,
				fade: 0.25
			}
		},
		// (the light inside it, and the air it lets go)
		bubbling(1.25, 20, 0.34),
		{ light: { color: light.body, intensity: 0.6, range: 4.5, fade: 0.3 } }
	),
	'deepcaller:bell-lifts': once(
		splash(light, 4, 1.5, 1, 0.5),
		...raised(1, drops(light, { count: 20, speed: 6, size: 0.26, wide: 0.8 })),
		shock(light, 1.9, 0.4, { picture: 'ripplering' }),
		{
			for: 0.3,
			path: (age) => [0, 9 * (age / 0.3) ** 2, 0],
			band: {
				...mine('bellskin'),
				from: 1.24,
				to: 1.02,
				rise: 2,
				repeat: [2, 1],
				color: hot(IRON, 1.25),
				lit: true,
				alpha: [
					[0, 0.8],
					[1, 0]
				]
			}
		}
	),

	// ---- the sluice
	'deepcaller:turns-the-wheel': once(gather(light, 1.9, 70, 0.26), kindled(light, 2)),
	'deepcaller:stirs': once(
		...meanwhile(
			disc(whirl, hot(deep.light, 1.1), SLUICE.wide, {
				spin: [
					[0, -1],
					[1, -5]
				],
				alpha: [
					[0, 0],
					[1, 0.6]
				],
				fade: 0.2
			}),
			{
				band: {
					...own('ripplering'),
					ground: true,
					from: [SLUICE.wide - 0.8, 0.4],
					to: [SLUICE.wide, 1.2],
					repeat: [7, 1],
					color: light.light,
					alpha: [0.2, 0.9]
				}
			}
		)
	),
	'deepcaller:opens-the-sluice': once(
		ringWall('wavecrest', deep, SLUICE.wide, 3.4, 0.9, { repeat: [8, 1], spin: -1.6, color: hot(deep.light, 1.1), far: '#ffffff' }),
		shock(light, SLUICE.wide, 0.55, { from: 1.1, solid: true, picture: 'ripplering' }),
		shaft(light, 2.4, 8, 0.7),
		...raised(0.6, flare(light, 4, 0.18)),
		splash(light, 10, 2.3, 3.6, 0.7),
		drops(light, { count: 50, speed: 10, size: 0.34, wide: 3 }),
		lit(light.body, 1.8, 12, 0.8),
		shakes(0.35, 0.5)
	),
	// everything in it goes round and down: the water, its foam in rings that close, spray thrown off its rim, his light at the bottom
	'deepcaller:sluice': lasts(
		pooled(fade(deep.deep, 0.8), SLUICE.wide * 0.97, { spin: -0.5, fade: 0.5 }),
		disc(whirl, hot(deep.light, 1.25), SLUICE.wide, { spin: -3.2, alpha: 0.8 }),
		disc(whirl, hot(light.light, 1.3), SLUICE.wide * 0.6, { spin: -6.5, alpha: 0.6 }),
		...[0, 0.45].map((at): FxPart => ({
			at,
			offset: [0, 0.1, 0],
			particles: {
				...shared('ring', 'ring'),
				rate: 1.1,
				lifetime: 0.95,
				speed: 0,
				billboard: 'flat',
				size: [
					[0, SLUICE.wide * 2],
					[1, 0.8]
				],
				color: hot(light.light, 1.2),
				alpha: [
					[0, 0],
					[0.3, 0.55],
					[1, 0.9]
				],
				blend: 'alpha'
			}
		})),
		{
			band: {
				...own('wavecrest'),
				from: SLUICE.wide - 0.15,
				to: SLUICE.wide - 0.5,
				rise: 0.75,
				repeat: [9, 1],
				spin: -1.7,
				color: hot(deep.light, 1.1),
				far: '#ffffff',
				alpha: 0.85,
				fadeIn: 0.25,
				fade: 0.4
			}
		},
		edge(hot(light.light, 1.2), SLUICE.middle, { spin: -5 }),
		// (his light, at the bottom of it)
		{
			band: {
				shape: 'along',
				facing: 'camera',
				texture: 'soft',
				repeat: [0.5, 1],
				to: 0.01,
				rise: 2.6,
				width: 1.5,
				ends: [0, 0.7],
				color: hot(light.light, 1.2),
				alpha: 0.5,
				fadeIn: 0.3,
				fade: 0.4
			}
		},
		bubbling(SLUICE.wide * 0.85, 26, 0.4),
		{ light: { color: light.body, intensity: 0.9, range: 8, fade: 0.5 } }
	),
	'deepcaller:sluice-shuts': once(
		splash(light, 6, 2.6, 0.8, 0.7),
		drops(light, { count: 30, speed: 9, size: 0.32, wide: 0.8 }),
		shock(light, SLUICE.wide * 0.8, 0.6, { solid: true, picture: 'ripplering' }),
		...raised(0.6, motes(light, 14, 0.26, { speed: 4 })),
		reach(light.light, SLUICE.middle, 0.5)
	)
}

export const spells: Spells = {
	lurelight: wears(light.light),
	longline: spell(light.light, THROW, {
		winds: 'deepcaller:casts-off',
		flies: 'deepcaller:hook',
		line: 'deepcaller:line',
		flat: 1.4,
		hits: 'deepcaller:catches',
		rushes: 'deepcaller:pulled',
		lands: 'deepcaller:there'
	}),
	undertow: spell(light.light, RAISE, {
		winds: 'deepcaller:calls',
		cast: 'deepcaller:comes-up',
		zone: 'deepcaller:undertow',
		over: 'deepcaller:sinks',
		hits: 'deepcaller:dragged',
		ownGround: true
	}),
	divingbell: spell(light.light, RAISE, { winds: 'deepcaller:calls', cast: 'deepcaller:bell-falls', on: 'target' }, { quiet: true }),
	openthesluice: spell(light.light, ULTIMATE, {
		winds: 'deepcaller:turns-the-wheel',
		omen: 'deepcaller:stirs',
		cast: 'deepcaller:opens-the-sluice',
		zone: 'deepcaller:sluice',
		over: 'deepcaller:sluice-shuts'
	}),
	'rc.lured': wears(light.light, 'deepcaller:lured'),
	'rc.swung': wears(light.light, 'deepcaller:swings'),
	'rc.hooked': wears(light.light, 'deepcaller:hooked', undefined, { bond: 'deepcaller:line' }),
	'rc.belled': wears(light.light, 'deepcaller:bell', 'deepcaller:bell-lifts')
}
