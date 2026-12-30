/**
 * The Brinehold's: the weight of water. Tidesworn's is the sea itself, with an anchor and its chain in it; Krakenbride's
 * is ink and what has suckers; Whalebane's is iron, rope and spray
 */
import type { AbilityLook, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { abyss, steel, water } from './elements'
import {
	after,
	ANY_WAY,
	breaking,
	cloud,
	clouding,
	cracked,
	crescent,
	drops,
	edge,
	fade,
	flare,
	footed,
	gather,
	inHand,
	kindled,
	lit,
	own,
	type Palette,
	pooled,
	raised,
	reach,
	ribbon,
	ringWall,
	rising,
	shaft,
	shared,
	shock,
	sign,
	sparks,
	splash,
	stained,
	stamp,
	tail,
	thing
} from './parts'
import { CHOP, lasting, RAISE, spell, type SpellOptions, ULTIMATE, wears } from './style'

const brass: Palette = { deep: '#8a5a18', body: '#e0a43c', light: '#ffe09a', heart: '#fffbe6' }
const ink: Palette = { deep: '#0c0820', body: '#2c1f66', light: '#8a6ae0', heart: '#e6dcff' }
/** The inside of an arm */
const SUCKER = '#ff8aa4'
/** His last iron is red hot */
const heated: Palette = { deep: '#8a1408', body: '#ff3c18', light: '#ffae5a', heart: '#fff4dc' }
const SPRAY = '#e6f4f8'

/** A crest of water standing all round, that falls outward */
const crest = (radius: number, high: number, time: number, body = '#2fb0f0', foam = '#e4faff'): FxPart =>
	ringWall('wavecrest', water, radius, high, time, {
		from: [
			[0, radius * 0.4],
			[0.3, radius * 0.72],
			[1, radius * 0.86]
		],
		to: [
			[0, radius * 0.5],
			[0.3, radius],
			[1, radius * 1.12]
		],
		rise: [
			[0, high * 0.2],
			[0.2, high * 1.1],
			[0.45, high * 0.9],
			[1, 0.05]
		],
		bulge: -high * 0.12,
		repeat: [Math.max(3, Math.round((radius * 2.2) / high)), 1],
		color: body,
		far: foam,
		lit: true
	})
/** What is wet is dark, and its puddles ring on after everything else */
const soaked = (radius: number, time: number): FxPart[] => [
	stained('#0f2f42a8', radius * 0.95, time),
	...after(0.35, shock(water, radius * 0.7, 1, { solid: true, picture: 'ripplering', broad: 0.35 })),
	...after(0.8, shock(water, radius * 0.45, 1.1, { solid: true, picture: 'ripplering', broad: 0.4 }))
]
/** Chain links in a ring round a spot, closing or opening */
const chained = (from: number, to: number, time: number, high = 0.25): FxPart => ({
	offset: [0, high, 0],
	for: time,
	band: {
		...own('chain'),
		from: [
			[0, from - 0.16],
			[0.35, to - 0.16],
			[1, to - 0.16]
		],
		to: [
			[0, from + 0.16],
			[0.35, to + 0.16],
			[1, to + 0.16]
		],
		rise: 0.12,
		repeat: [Math.round(to * 5), 1],
		spin: [
			[0, 5],
			[0.4, 0.4],
			[1, 0]
		],
		color: brass.light,
		alpha: [
			[0, 0],
			[0.1, 1],
			[0.75, 1],
			[1, 0]
		],
		lit: true
	}
})
/** The water draws back from a spot before it comes */
const drawnBack = (radius: number): FxPart[] => [
	{
		for: (p) => p.time,
		band: {
			...own('ripplering'),
			ground: true,
			from: [radius * 0.7, 0.05],
			to: [radius, 0.5],
			repeat: [5, 1],
			color: water.light,
			alpha: [
				[0, 0],
				[0.3, 0.8],
				[1, 1]
			]
		}
	},
	{
		for: (p) => p.time,
		particles: {
			...own('drop'),
			shape: { type: 'cylinder', radius: radius * 0.8, height: 0.1 },
			direction: [0, 1, 0],
			rate: 34,
			lifetime: [0.25, 0.45],
			speed: [0.6, 2],
			size: [
				[0, 0.05],
				[1, 0.16]
			],
			color: water.light,
			blend: 'alpha'
		}
	}
]

const tidesworn = {
	// the anchor swung up, the water with it
	'heaves-anchor': { parts: [gather(water, 1.4, 60, 0.18), kindled(brass, 1.3), ribbon(water.light, 0.7, 0.3)] },
	breaker: {
		parts: [
			thing('fx_anchor', 1.15, 1, { offset: [0, -0.1, 0] }),
			flare(water, 4.2, 0.14),
			...cracked(3.1, 5),
			crest(3.3, 1.7, 0.7),
			shock(water, 3.9, 0.5, { solid: true, broad: 0.55 }),
			splash(water, 11, 2.3, 2.1, 0.75),
			drops(water, { count: 46, speed: 11, size: 0.34, life: 1, wide: 1.4 }),
			cloud(SPRAY, 9, 1.8, 4.5, 1.1),
			...after(0.05, chained(0.6, 2.2, 0.9)),
			...soaked(3.3, 5),
			lit(water.body, 1.6, 8, 0.5),
			{ shake: { strength: 0.45, time: 0.35 } }
		]
	},
	standfast: {
		parts: [
			flare(brass, 3, 0.16),
			stamp(
				'sigil_tide',
				[
					[0, brass.heart],
					[0.3, brass.light],
					[1, brass.body]
				],
				2.4,
				1.3,
				{
					spin: [
						[0, 3],
						[0.3, 0.3],
						[1, 0]
					]
				}
			),
			// (a call: they are drawn to him, so the ring comes in)
			shock({ ...brass, body: '#e0603c' }, 5.5, 0.55, { from: 0.4 }),
			...after(0.12, reach('#ffb08a', 5.5, 0.7)),
			chained(5, 1.5, 1),
			crest(1.5, 1.3, 0.6),
			rising(brass, 1.6, 22, 1.2),
			lit(brass.body, 1.2, 7, 0.5),
			{ shake: 0.12 }
		]
	},
	steadfast: {
		loop: true,
		parts: [
			footed('sigil_tide', fade(brass.light, 0.85), 1.25, { spin: 0.5 }),
			{
				offset: [0, 0.75, 0],
				band: { ...own('chain'), from: 0.78, to: 0.82, rise: 0.26, repeat: [9, 1], spin: 1.4, color: brass.light, lit: true, fadeIn: 0.15, fade: 0.3 }
			}
		]
	},
	dared: { loop: true, parts: [sign('sign_shackle', '#ff7a4a'), footed('sigil_tide', '#ff7a4a90', 0.8, { spin: -0.8 })] },
	// the tide goes out before it comes in
	'tide-gathers-high': { parts: [gather(water, 2.2, 80, 0.24), kindled(water, 2)] },
	'tide-draws': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('ripplering'),
					ground: true,
					from: [8, 0.4],
					to: [10, 1.6],
					repeat: [9, 1],
					color: water.light,
					alpha: [
						[0, 0],
						[0.25, 0.9],
						[1, 0.9]
					]
				}
			},
			{
				for: (p) => p.time,
				band: {
					...own('wavecrest'),
					from: 1.5,
					to: 1.7,
					rise: [
						[0, 0.1],
						[1, 2.6]
					],
					repeat: [3, 1],
					spin: 3,
					color: water.body,
					far: '#ffffff',
					lit: true
				}
			},
			cloud(SPRAY, 6, 1.4, 1.5, 1),
			{ shake: { strength: 0.18, time: 0.8 } }
		]
	},
	highwater: {
		parts: [
			flare(water, 5, 0.16),
			crest(2.6, 3, 0.8),
			shock(water, 10, 1.1, { solid: true, picture: 'ripplering', broad: 0.35 }),
			splash(water, 10, 3, 2, 0.8),
			cloud(SPRAY, 14, 2.4, 6, 1.6),
			stained('#0f2f4290', 5, 6),
			// (the shells of his own are whole again)
			...after(0.2, reach('#ffe6b0', 10, 1.2)),
			rising(brass, 8, 50, 1.8),
			lit(water.body, 2, 12, 0.9),
			{ shake: { strength: 0.6, time: 1.4 } }
		]
	},
	wave: {
		loop: true,
		stop: 'finish',
		parts: [
			{ model: { src: 'folk/fx_wave.glb', turn: 0, scale: 1.12, fadeIn: 0.12, fade: 0.5, sink: true } },
			// what it throws ahead of its lip, what it drags behind it, the wet it leaves
			{
				offset: [0, 2.1, 1.3],
				particles: {
					...own('drop'),
					shape: { type: 'box', size: [5.6, 0.4, 0.4] },
					direction: [
						[-0.25, -0.1, 0.5],
						[0.25, 0.8, 1]
					],
					rate: 110,
					lifetime: [0.35, 0.8],
					speed: [3, 8],
					gravity: 11,
					billboard: 'stretched',
					stretch: [1.4, 2.6],
					size: [
						[0, 0.1, 0.26],
						[1, 0.04]
					],
					color: [
						[0, '#ffffff'],
						[1, water.light]
					],
					alpha: [
						[0, 1],
						[0.8, 1],
						[1, 0]
					],
					blend: 'alpha'
				}
			},
			clouding(SPRAY, 34, 1.9, 1.6, 0.8, {
				shape: { type: 'box', size: [6, 0.3, 1.6] },
				direction: [
					[-0.3, 0.1, -0.4],
					[0.3, 0.6, 0.6]
				]
			}),
			{
				offset: [0, 0.1, 1.5],
				particles: {
					...own('splash'),
					flipbook: { columns: 4, rows: 2, upright: true },
					shape: { type: 'box', size: [5.6, 0.1, 0.4] },
					rate: 26,
					lifetime: [0.35, 0.55],
					speed: 0,
					billboard: 'up',
					size: [
						[0, 0.8, 1.2],
						[1, 1.3, 1.9]
					],
					color: '#ffffff',
					alpha: [
						[0, 1],
						[0.6, 0.9],
						[1, 0]
					],
					erode: true,
					blend: 'alpha',
					lit: true
				}
			},
			{
				band: {
					shape: 'along',
					...own('wavecrest'),
					ground: true,
					from: -4.5,
					to: 0,
					width: 6.4,
					repeat: [1, 1],
					color: fade(water.deep, 0.55),
					far: fade(water.body, 0.55),
					ends: [0.7, 0.1],
					fadeIn: 0.3,
					fade: 0.8
				}
			},
			{ light: { color: water.body, intensity: 0.8, range: 7, fade: 0.3 } }
		]
	},
	'wave-hit': { parts: [flare(water, 1.8), splash(water, 3, 1.7, 0.4), drops(water, { count: 16, speed: 8, size: 0.28 })] }
} satisfies Record<string, FxDef>

/** Ink thrown: it lands in splats and runs */
const thrownInk = (count: number, size: number, speed: number, time = 0.9, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		...own('ink'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
		shape: { type: 'hemisphere', radius: 0.3 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.5, time],
		speed: [speed * 0.3, speed],
		gravity: 7,
		size: [
			[0, size * 0.4],
			[0.3, size],
			[1, size * 1.2]
		],
		angle: [0, 6.28],
		rotation: [-2, 2],
		color: [
			[0, ink.light],
			[0.3, '#5a40b8', ink.body],
			[1, ink.body]
		],
		alpha: [
			[0, 1],
			[0.5, 0.9],
			[1, 0]
		],
		erode: true,
		blend: 'alpha',
		...more
	}
})
/** The suckered inside of an arm, drawn on the ground by what is under it */
const coiled = (radius: number, time: number, spin: number): FxPart =>
	stamp(
		'suckers',
		[
			[0, '#ffe0e6'],
			[0.3, SUCKER],
			[1, '#a03a6a']
		],
		radius,
		time,
		{
			spin: [
				[0, spin * 3],
				[0.4, spin],
				[1, spin * 0.4]
			]
		}
	)

const krakenbride = {
	'ink-gathers': { parts: [gather(abyss, 1.1, 46), kindled(abyss, 1.2), { ...clouding(ink.body, 20, 0.6, 0.4, 0.5), for: (p) => p.time }] },
	'ink-in-hand': inHand(abyss),
	// something turns under the ground, and the ground sinks to it
	'deep-stirs': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					shape: 'along',
					...own('suckers'),
					ground: true,
					from: [-1.2, -3],
					to: [1.2, 3],
					width: [2.4, 6],
					color: SUCKER,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 1]
					],
					spin: 5
				}
			},
			...drawnBack(3)
		]
	},
	grasp: {
		parts: [
			...cracked(3.4, 6),
			stained('#0c0a26c0', 3.1, 6),
			thing('fx_rocks', 1.25, 3.2),
			coiled(3.3, 1.5, 2),
			shock({ ...abyss, light: '#c8f0ff' }, 3.8, 0.55, { solid: true, picture: 'ripplering' }),
			splash({ ...water, body: abyss.body }, 14, 3, 2, 0.8),
			thrownInk(18, 1.05, 8),
			...breaking('shard', ['#6a7a70', '#3d4a48'], 24, 0.4, { high: 0.1, speed: 8, wide: 1.9 }),
			drops(water, { count: 38, speed: 11, size: 0.32, wide: 1.6 }),
			lit(abyss.body, 1.3, 8, 0.7),
			{ shake: { strength: 0.28, time: 0.35 } }
		]
	},
	inkcloud: {
		loop: true,
		parts: [
			edge(ink.light, 3),
			pooled(fade(ink.body, 0.85), 3),
			{
				band: {
					shape: 'along',
					...own('suckers'),
					ground: true,
					from: -2.5,
					to: 2.5,
					width: 5,
					color: fade(ink.light, 0.55),
					spin: -0.7,
					fadeIn: 0.4,
					fade: 0.6
				}
			},
			clouding(
				[
					[0, '#6a50c8', '#4a38a0'],
					[1, ink.body, ink.deep]
				],
				16,
				1.7,
				0.5,
				1.9,
				{
					bursts: [{ at: 0, count: 12 }],
					shape: { type: 'cylinder', radius: 2.2, height: 0.5 },
					direction: [0, 0.3, 0],
					alpha: [
						[0, 0],
						[0.2, 0.75],
						[0.6, 0.6],
						[1, 0]
					],
					lit: false,
					wind: 0
				}
			),
			{
				offset: [0, 0.4, 0],
				particles: {
					...own('ink'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
					shape: { type: 'cylinder', radius: 2.2, height: 0.7 },
					direction: [0, 1, 0],
					rate: 6,
					lifetime: [0.8, 1.4],
					speed: [0.2, 0.7],
					size: [
						[0, 0.5],
						[0.4, 1.3],
						[1, 1.5]
					],
					angle: [0, 6.28],
					rotation: [-0.6, 0.6],
					color: '#5a44b0',
					alpha: [
						[0, 0],
						[0.3, 0.9],
						[1, 0]
					],
					erode: true,
					blend: 'alpha'
				}
			},
			{
				offset: [0, 0.6, 0],
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'cylinder', radius: 2.4, height: 1 },
					rate: 9,
					lifetime: [0.4, 0.8],
					speed: [0.1, 0.4],
					size: [
						[0, 0],
						[0.4, 0.22],
						[1, 0]
					],
					color: '#8fd8ff'
				}
			}
		]
	},
	// it runs down them, and drips
	inked: {
		loop: true,
		parts: [
			{
				offset: [0, 1.5, 0],
				particles: {
					...own('drop'),
					shape: { type: 'cylinder', radius: 0.4, height: 0.5 },
					direction: [0, -1, 0],
					rate: 9,
					lifetime: [0.4, 0.7],
					speed: [0.1, 0.4],
					gravity: 4,
					billboard: 'stretched',
					stretch: [1.6, 2.8],
					size: [
						[0, 0.06],
						[0.3, 0.22],
						[1, 0.12]
					],
					color: [ink.light, '#4a34a0'],
					alpha: [
						[0, 1],
						[0.8, 1],
						[1, 0]
					],
					blend: 'alpha',
					local: true
				}
			},
			footed('suckers', fade(ink.light, 0.6), 0.7)
		]
	},
	krakenrise: {
		parts: [
			...cracked(4.6, 9),
			thing('fx_rocks', 1.9, 3.2, { fade: 0.9 }),
			stained('#0a0822d0', 5, 9),
			flare(abyss, 5.5, 0.16),
			coiled(4.6, 2.6, 1.4),
			crest(3.5, 2.2, 0.9, '#5a56e0', '#e0dcff'),
			shock(water, 6.4, 0.8, { solid: true, picture: 'ripplering' }),
			...after(0.35, shock(abyss, 5, 1.1, { solid: true, picture: 'ripplering', broad: 0.3 })),
			splash(water, 16, 3.6, 3, 0.95),
			thrownInk(24, 1.3, 11, 1.2),
			...breaking('shard', ['#6a7a70', '#3d4a48'], 34, 0.42, { high: 0.1, speed: 10, wide: 2.6 }),
			drops(water, { count: 60, speed: 14, size: 0.4, life: 1.3, wide: 2.4 }),
			...after(
				0.15,
				cloud(
					[
						[0, '#6a54c0'],
						[1, ink.body]
					],
					12,
					2.6,
					5,
					2.2
				)
			),
			reach(SUCKER, 3.7, 1.4),
			lit(abyss.body, 2.2, 12, 1),
			{ shake: { strength: 0.75, time: 0.9 } }
		]
	},
	'kraken-stirs': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					shape: 'along',
					...own('suckers'),
					ground: true,
					from: [-1.4, -4.4],
					to: [1.4, 4.4],
					width: [2.8, 8.8],
					color: [SUCKER, '#ffd0da'],
					alpha: [
						[0, 0],
						[0.3, 0.8],
						[1, 1]
					],
					spin: [2, 7]
				}
			},
			{ for: (p) => p.time, ...pooled(fade(ink.body, 0.8), 3.8, { from: [-1, -4.2], to: [1, 4.2], width: [2, 8.4] }) },
			...drawnBack(3.8),
			{ shake: { strength: 0.22, time: 1 } }
		]
	}
} satisfies Record<string, FxDef>

/** The rope of an iron: from his hand to it */
const roped = (color: string, wide: number, more: { ripple?: number } = {}): FxPart => ({
	band: {
		shape: 'along',
		facing: 'camera',
		toward: true,
		...own('rope'),
		width: wide,
		every: wide * 1.4,
		bulge: -0.25,
		color,
		lit: true,
		fade: 0.2,
		...(more.ripple && { ripple: { height: more.ripple, length: 2.2, speed: 3 } })
	}
})
/** The iron in the air: itself, the air it tears open, the wet off it */
const iron = (of: Palette, size: number): FxPart[] => [
	{ model: { src: 'folk/lance_flight.glb', turn: 0, scale: size } },
	tail(of, 4.2 * size, 1.1 * size, { alpha: 0.85 }),
	{
		band: {
			shape: 'along',
			facing: 'camera',
			...own('wind'),
			from: -3.4 * size,
			to: 1.1 * size,
			width: 0.9 * size,
			scroll: [3, 0],
			color: '#ffffff',
			alpha: 0.6,
			ends: [0.5, 0.05]
		}
	},
	ribbon(of.light, 0.2 * size, 0.3)
]
const skewered = (of: Palette, size: number): FxPart[] => [
	...raised(
		1,
		flare(of, 2 * size, 0.12),
		{ ...crescent(of, 1.5 * size, { arc: 1.5, roll: Math.PI / 2, time: 0.2 }) },
		sparks(steel, { count: Math.round(16 * size), speed: 9, size: 0.15 })
	),
	drops(water, {
		count: Math.round(12 * size),
		speed: 7,
		size: 0.24,
		way: [
			[-0.4, 0.1, 0.4],
			[0.4, 0.8, 1]
		]
	})
]

const whalebane = {
	'iron-drawn': { parts: [gather(steel, 0.9, 40, 0.12), kindled(steel, 0.9)] },
	'iron-line': { loop: true, parts: iron(water, 0.95) },
	'rope-out': { loop: true, parts: [roped('#e2c490', 0.16, { ripple: 0.22 })] },
	'rope-in': {
		length: 0.65,
		parts: [
			{ for: 0.65, ...roped('#f0d6a4', 0.2) },
			{
				for: 0.3,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					texture: 'soft',
					repeat: [0.5, 1],
					width: [0.7, 0.1],
					color: water.light,
					alpha: [0.8, 0]
				}
			}
		]
	},
	'iron-flat': {
		loop: true,
		parts: [
			...iron(water, 1.35),
			{
				offset: [0, -0.85, 0],
				band: { shape: 'along', ...own('furrow'), ground: true, from: -3.6, to: 0.2, width: 1.1, color: '#ffffffc8', ends: [0.8, 0.1] }
			},
			{ ...clouding('#cdbfa4', 26, 0.8, 1.2, 0.7), offset: [0, -0.7, 0] }
		]
	},
	'iron-hit': { parts: [...skewered(steel, 1), { shake: 0.1 }] },
	'last-drawn': { parts: [gather(heated, 1.6, 90, 0.2), kindled(heated, 1.7)] },
	'last-breath': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('shockwave'),
					ground: true,
					from: [2.6, 0.5],
					to: [3, 0.7],
					repeat: [4, 1],
					color: heated.light,
					alpha: [
						[0, 0],
						[0.4, 0.9],
						[1, 1]
					]
				}
			}
		]
	},
	'iron-last': {
		loop: true,
		parts: [
			...iron(heated, 2),
			{
				offset: [0, -1.1, 0],
				band: { shape: 'along', ...own('furrow'), ground: true, from: -7, to: 0.2, width: 1.5, color: '#ffffffd0', ends: [0.85, 0.05] }
			},
			clouding('#5a3a3a', 30, 0.9, 0.5, 0.9),
			{ light: { color: heated.body, intensity: 1.2, range: 7, fade: 0.3 } }
		]
	},
	'iron-end': {
		parts: [
			...skewered(heated, 2.2),
			...raised(
				1,
				{ ...crescent(heated, 3.4, { arc: 2.2, roll: 0.8, tip: 0.5, time: 0.34 }) },
				{ ...crescent(heated, 3, { arc: 2.2, roll: -0.9, tip: 0.5, time: 0.4 }) }
			),
			shock(heated, 3.2, 0.5),
			...cracked(2.4, 7, heated),
			thing('fx_rocks', 1.5, 2.2, { fade: 0.7 }),
			cloud('#8a7468', 9, 1.7, 4.5, 1.3),
			...breaking('splinter', ['#5a4a44', '#c8b8a8'], 14, 0.4, { speed: 8, high: 0.8 }),
			shaft(heated, 1.4, 7, 0.45),
			lit(heated.body, 2, 9, 0.6),
			{ shake: { strength: 0.6, time: 0.4 } }
		]
	}
} satisfies Record<string, FxDef>

const units = {
	'tide-gathers': { parts: [gather(water, 1, 44, 0.15), kindled(water, 1.1)] },
	'pool-turns': { parts: drawnBack(2.6) },
	'pearl-flies': {
		loop: true,
		parts: [
			{ model: { src: 'folk/pearl_shot.glb', turn: 0, tumble: 5, scale: [[0, 0.42]] } },
			{
				particles: {
					...shared('flare', 'flare'),
					rate: 26,
					lifetime: 0.13,
					speed: 0,
					size: [1.2, 1.8],
					angle: ANY_WAY,
					color: water.light,
					alpha: 0.7,
					local: true
				}
			},
			ribbon(water.light, 0.5, 0.4),
			ribbon(water.heart, 0.16, 0.5),
			{
				particles: { ...shared('ember', 'spark'), rate: 40, lifetime: [0.3, 0.6], speed: [0.3, 1.2], gravity: 2, size: [0.22, 0], color: water.light }
			}
		]
	},
	// it opens at their breast, and its light washes up them from the feet, wave after wave
	'mend-water': {
		parts: [
			{
				offset: [0, 1.4, 0],
				for: 0.3,
				model: {
					src: 'folk/pearl_shot.glb',
					turn: 0,
					scale: [
						[0, 0.42],
						[0.6, 0.85],
						[1, 0.1]
					],
					fade: 0.1
				}
			},
			...after(0.2, ...raised(1.4, flare(water, 2.8, 0.15))),
			{
				at: 0.2,
				offset: [0, 1, 0],
				for: 0.9,
				band: {
					texture: 'bubble',
					fallback: 'ring',
					from: 0,
					to: [
						[0, 0.3],
						[0.3, 1.3],
						[1, 1.45]
					],
					tip: 0,
					bulge: 0.8,
					color: water.light,
					alpha: [0.7, 0]
				}
			},
			...[0, 1, 2].map((i): FxPart => ({
				at: 0.16 + i * 0.2,
				for: 0.75,
				path: (age) => [0, age * 2.9, 0],
				band: {
					...own('beams'),
					from: 0.92,
					to: 0.84,
					rise: 1,
					repeat: [3, 1],
					spin: 2,
					color: [water.heart, water.body],
					alpha: [
						[0, 0],
						[0.2, 1],
						[0.6, 0.8],
						[1, 0]
					]
				}
			})),
			...after(
				0.16,
				stamp(
					'sigil_tide',
					[
						[0, water.heart],
						[0.4, water.light],
						[1, water.body]
					],
					1.7,
					1.3,
					{ spin: 1 }
				),
				shock(water, 2.1, 0.5),
				crest(1.15, 1.5, 0.75),
				gustOfDrops(1),
				rising(water, 0.8, 22, 1.4, 0.28),
				lit(water.body, 0.9, 5, 0.8)
			)
		]
	},
	undertow: {
		parts: [
			{
				for: 1.7,
				band: {
					...own('ripplering'),
					ground: true,
					from: [
						[0, 2],
						[1, 0]
					],
					to: [
						[0, 2.7],
						[0.6, 2.4],
						[1, 0.8]
					],
					repeat: [6, 1],
					spin: [
						[0, 2],
						[1, 9]
					],
					color: [
						[0, '#ffffff'],
						[0.4, water.light],
						[1, abyss.body]
					],
					erode: [
						[0, 0],
						[0.7, 0.1],
						[1, 1]
					]
				}
			},
			{
				for: 1.5,
				band: {
					...own('wavecrest'),
					from: [
						[0, 2.7],
						[1, 0.4]
					],
					to: [
						[0, 2.5],
						[1, 0.1]
					],
					rise: [
						[0, 0.2],
						[0.2, 1.3],
						[1, 0.2]
					],
					repeat: [4, 1],
					spin: 6,
					color: abyss.body,
					far: '#ffffff',
					lit: true,
					erode: [
						[0, 0],
						[0.7, 0.2],
						[1, 1]
					]
				}
			},
			reach(water.light, 2.6, 1.3),
			stained('#0a1c40b0', 2.4, 4),
			splash(water, 6, 1.7, 1.6),
			...after(0.5, splash(water, 3, 2.1, 0.4), drops(water, { count: 20, speed: 8, size: 0.26 })),
			lit(water.body, 1.2, 6, 0.8)
		]
	},
	// (nearly all of them have it nearly always, and it has a bar of its own: hardly a gleam, that the ring of who is selected is seen;
	// that it broke is what must be seen)
	shelled: {
		loop: true,
		parts: [
			{
				band: {
					...own('ripplering'),
					ground: true,
					from: 0.56,
					to: 0.68,
					repeat: [3, 1],
					spin: 0.4,
					color: fade(water.light, 0.14),
					fadeIn: 0.4,
					fade: 0.1
				}
			}
		]
	},
	'shell-breaks': {
		parts: [
			{
				offset: [0, 1, 0],
				for: 0.26,
				band: {
					...own('shockwave'),
					from: [0.4, 0.8],
					to: [0.7, 1.3],
					bulge: 0.2,
					repeat: [3, 1],
					color: water.light,
					erode: [
						[0, 0],
						[1, 1]
					]
				}
			},
			...raised(1, drops(water, { count: 8, speed: 4, size: 0.2 }))
		]
	},
	brined: {
		loop: true,
		parts: [
			{
				offset: [0, 0.9, 0],
				particles: {
					...own('drop'),
					shape: { type: 'cylinder', radius: 0.4, height: 0.9 },
					direction: [0, -1, 0],
					rate: 7,
					lifetime: [0.4, 0.6],
					speed: [0.1, 0.4],
					gravity: 4,
					size: [
						[0, 0.05],
						[0.4, 0.15],
						[1, 0.1]
					],
					color: water.light,
					alpha: [
						[0, 1],
						[0.8, 1],
						[1, 0]
					],
					blend: 'alpha',
					local: true
				}
			},
			footed('suckers', fade(water.body, 0.6), 0.6)
		]
	},
	dragged: {
		loop: true,
		parts: [
			{ band: { ...own('ripplering'), ground: true, from: 0.3, to: 1.05, repeat: [4, 1], spin: 5, color: abyss.light, fadeIn: 0.1, fade: 0.3 } },
			{
				offset: [0, 0.35, 0],
				band: { ...own('chain'), from: 0.6, to: 0.64, rise: 0.2, repeat: [7, 1], spin: -1.5, color: '#b8cfe0', lit: true, fade: 0.2 }
			}
		]
	},
	stunned: {
		loop: true,
		parts: [0, 1, 2].map((i): FxPart => ({
			offset: [0, 2.45, 0],
			orbit: { radius: 0.42, turns: 0.9, phase: i / 3 },
			particles: { ...own('sign_star'), rate: 12, lifetime: 0.1, speed: 0, size: 0.34, color: '#ffe27a', alpha: 1, blend: 'alpha', local: true }
		}))
	}
} satisfies Record<string, FxDef>

function gustOfDrops(radius: number): FxPart {
	return {
		offset: [0, 2.1, 0],
		particles: {
			...own('drop'),
			shape: { type: 'cylinder', radius, height: 0.2 },
			direction: [0, -1, 0],
			bursts: [
				{ at: 0, count: 14 },
				{ at: 0.15, count: 10 }
			],
			lifetime: [0.35, 0.55],
			speed: [1.5, 3],
			gravity: 3,
			billboard: 'stretched',
			stretch: [1.6, 2.6],
			size: [
				[0, 0.1, 0.2],
				[1, 0.06]
			],
			color: [
				[0, '#ffffff'],
				[1, water.light]
			],
			alpha: [
				[0, 1],
				[0.8, 1],
				[1, 0]
			],
			blend: 'alpha'
		}
	}
}

export const brineholdEffects = { ...tidesworn, ...krakenbride, ...whalebane, ...units } satisfies Record<string, FxDef>

const SEA = water.light
const DEEP = '#8a7af0'
const IRON = '#ffc98a'
const sea = (clip: string, options: SpellOptions, more?: Partial<AbilityLook>) => spell(SEA, clip, options, more)
export const brineholdSpells: Record<string, AbilityLook> = {
	breaker: sea(CHOP, { winds: 'heaves-anchor', cast: 'breaker', on: 'caster' }),
	standfast: spell(brass.light, 'Cheer', { cast: 'standfast', on: 'caster' }),
	highwater: sea(ULTIMATE, {
		winds: 'tide-gathers-high',
		stirs: 'tide-draws',
		cast: 'highwater',
		on: 'caster',
		flies: 'wave',
		offBody: true,
		flat: 0,
		strike: 'wave-hit'
	}),
	grasp: spell(DEEP, RAISE, { winds: 'ink-gathers', hands: 'ink-in-hand', omen: 'deep-stirs', cast: 'grasp' }),
	inkcloud: spell(DEEP, RAISE, { winds: 'ink-gathers', hands: 'ink-in-hand' }, lasting('inkcloud')),
	krakenrise: spell(DEEP, ULTIMATE, { winds: 'ink-gathers', hands: 'ink-in-hand', omen: 'kraken-stirs', cast: 'krakenrise' }),
	reelin: spell(IRON, 'Throw', { winds: 'iron-drawn', flies: 'iron-line', line: 'rope-out', tie: 'rope-in', flat: 1.1, strike: 'iron-hit' }),
	runthrough: spell(IRON, 'Throw', { winds: 'iron-drawn', flies: 'iron-flat', flat: 0.9, strike: 'iron-hit' }),
	lastiron: spell('#ff7a6a', ULTIMATE, { winds: 'last-drawn', stirs: 'last-breath', flies: 'iron-last', flat: 1.2, strike: 'iron-end' }),
	pearlmend: sea(RAISE, { winds: 'tide-gathers', flies: 'pearl-flies', flat: 1.4, strike: 'mend-water', on: 'target' }),
	undertow: sea(RAISE, { winds: 'tide-gathers', omen: 'pool-turns', cast: 'undertow' }),
	shelled: wears(SEA, 'shelled', 'shell-breaks'),
	steadfast: wears(brass.light, 'steadfast'),
	dared: wears('#ff7a4a', 'dared'),
	inked: wears(ink.body, 'inked'),
	brined: wears(water.light, 'brined'),
	dragged: wears(abyss.body, 'dragged'),
	stunned: wears('#fff0a0', 'stunned')
}
