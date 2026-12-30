/**
 * The Mothveil's: what is seen by night. Palewing's is calm moonlight, wing dust and lanterns; Silkreaver's is thread, webs
 * and cuts; Duskregent's is glass, masks, and moths that eat the light
 */
import type { AbilityLook, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { dream, moon, motes } from './elements'
import {
	after,
	breaking,
	cloud,
	clouding,
	crescent,
	drifting,
	edge,
	fade,
	flare,
	footed,
	gather,
	hot,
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
	stained,
	stamp,
	thing
} from './parts'
import type { EffectName } from './index'
import { BLESSING, CHOP, lasting, RAISE, spell, ULTIMATE, wears } from './style'

const pale: Palette = { deep: '#4a4078', body: '#b0a4d4', light: '#ece6f6', heart: '#fffdf6' }
const thread: Palette = { deep: '#6a0420', body: '#e8143c', light: '#ff8098', heart: '#fff2f4' }
const silk: Palette = { deep: '#8a7ab0', body: '#d8ccf0', light: '#f6f0ff', heart: '#ffffff' }
/** Where there was light: near black, its edge a rose that burns */
const dusk: Palette = { deep: '#140822', body: '#5a1f78', light: '#e06ad0', heart: '#ffe8f8' }

/** Moths let go of: they beat their wings, and wander. `size` with its random */
const moths = (color: string, count: number, size: number, speed: number, time = 2.2, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, 0.8, 0],
	particles: {
		...own('moth'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 14, random: true, loop: true },
		shape: { type: 'sphere', radius: 0.4 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.5, time],
		speed: [speed * 0.4, speed],
		velocity: [
			[0, 1],
			[0.3, 0.4],
			[1, 0.3]
		],
		noise: { strength: 2.4, scale: 1.6 },
		gravity: -0.5,
		size: [
			[0, size * 0.3],
			[0.15, size * 0.7, size],
			[1, size * 0.5, size * 0.8]
		],
		angle: [-0.6, 0.6],
		rotation: [-1, 1],
		color,
		alpha: [
			[0, 1],
			[0.8, 1],
			[1, 0]
		],
		blend: 'alpha',
		...more
	}
})
/** A moon that hangs over it, with its light coming down */
const moonOver = (high: number, size: number, time: number): FxPart[] => [
	{
		offset: [0, high, 0],
		particles: {
			...shared('glow', 'soft'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			speed: 0,
			size: [
				[0, size],
				[0.15, size * 2.6],
				[1, size * 2.4]
			],
			color: pale.body,
			alpha: [
				[0, 0],
				[0.12, 0.7],
				[0.75, 0.6],
				[1, 0]
			]
		}
	},
	{
		offset: [0, high, 0],
		particles: {
			texture: 'dot',
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			speed: 0,
			size: [
				[0, size * 0.3],
				[0.12, size * 1.08],
				[0.2, size],
				[1, size]
			],
			color: '#fbfff4',
			alpha: [
				[0, 0],
				[0.08, 1],
				[0.8, 1],
				[1, 0]
			],
			blend: 'alpha',
			order: 1
		}
	}
]
const lanterns = (count: number, radius: number, high: number, time: number, scale = 0.9): FxPart[] =>
	Array.from({ length: count }, (_, i): FxPart => ({
		at: i * 0.05,
		for: time,
		orbit: {
			radius: [
				[0, radius * 0.3],
				[0.2, radius],
				[1, radius * 1.05]
			],
			turns: 0.09,
			phase: i / count,
			height: [
				[0, 0.2],
				[0.25, high],
				[1, high + 0.7]
			]
		},
		model: {
			src: 'folk/fx_lantern.glb',
			turn: 0,
			spin: 0.7,
			scale: [
				[0, 0],
				[0.12, scale * 1.15],
				[0.2, scale],
				[1, scale]
			],
			fade: 0.5
		}
	}))

const palewing = {
	'moon-gathers': { parts: [gather(moon, 1.1, 40), kindled(pale, 1.2)] },
	moonfall: {
		parts: [
			flare(pale, 3.6, 0.15),
			...moonOver(5.4, 1.5, 1.3),
			ringWall('beams', pale, 3.7, 4.4, 1.2, { repeat: [7, 1], spin: 0.35, alpha: 0.75 }),
			shaft(pale, 2.2, 5.4, 0.9),
			stamp(
				'sigil_moth',
				[
					[0, '#ffffff'],
					[0.3, moon.light],
					[1, pale.body]
				],
				3.4,
				1.6,
				{ spin: 0.2 }
			),
			shock(pale, 4.2, 0.6),
			reach(moon.light, 4, 1.2),
			motes(moon, 34, 0.26, 5, 1.8),
			moths('#f0e8dc', 8, 0.5, 3),
			lit(pale.body, 1.3, 9, 1)
		]
	},
	'well-opens': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('ripplering'),
					ground: true,
					from: [3, 0.1],
					to: [3.4, 0.6],
					repeat: [5, 1],
					color: pale.light,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 1]
					]
				}
			}
		]
	},
	'well-lit': {
		parts: [
			flare(pale, 2.4, 0.15),
			shaft(pale, 1.6, 5, 0.7),
			shock(pale, 3.6, 0.6, { solid: true, picture: 'ripplering' }),
			moths('#f0e8dc', 6, 0.45, 2.4),
			lit(pale.body, 1, 7, 0.6)
		]
	},
	moonwell: {
		loop: true,
		parts: [
			// a pool: its dark, the moon in it, ripples, its rim; lanterns round it
			pooled('#1c1838d8', 3.2),
			{
				band: {
					shape: 'along',
					...own('sigil_moth'),
					ground: true,
					from: -2.3,
					to: 2.3,
					width: 4.6,
					color: fade(pale.light, 0.8),
					spin: 0.14,
					fadeIn: 0.4,
					fade: 0.8
				}
			},
			edge(pale.light, 3.2),
			...[0, 0.9].map((at): FxPart => ({
				at,
				particles: {
					...shared('ring', 'ring'),
					rate: 0.55,
					lifetime: 1.8,
					speed: 0,
					billboard: 'flat',
					size: [
						[0, 0.4],
						[1, 6]
					],
					color: pale.light,
					alpha: [
						[0, 0],
						[0.2, 0.5],
						[1, 0]
					],
					blend: 'alpha'
				},
				offset: [0, 0.08, 0]
			})),
			...[0, 1, 2].map((i): FxPart => ({
				orbit: { radius: 2.9, turns: 0.05, phase: i / 3, height: 1.1, bob: 0.12, bobs: 5 },
				model: { src: 'folk/fx_lantern.glb', turn: 0, spin: 0.5, scale: 0.85, fadeIn: 0.3, fade: 0.5 }
			})),
			{
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'cylinder', radius: 2.8, height: 0.1 },
					direction: [0, 1, 0],
					rate: 18,
					lifetime: [0.9, 2],
					speed: [0.5, 1.5],
					size: [
						[0, 0],
						[0.3, 0.24],
						[1, 0]
					],
					noise: 0.6,
					color: [
						[0, '#ffffff'],
						[0.5, pale.light],
						[1, fade(pale.body, 0)]
					]
				}
			},
			{ light: { color: pale.body, intensity: 0.8, range: 6, fade: 0.6 } }
		]
	},
	'night-bows': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('beams'),
					from: [7, 1],
					to: [7.2, 1.2],
					rise: [0.4, 3],
					repeat: [8, 1],
					spin: 0.6,
					color: pale.light,
					alpha: [
						[0, 0],
						[0.4, 0.6],
						[1, 0.9]
					]
				}
			},
			{ for: (p) => p.time, ...rising(pale, 3, 24, 1) }
		]
	},
	moonrise: {
		parts: [
			flare(pale, 5, 0.18),
			// (the ground goes dark violet under it, so that what is lit is seen)
			{
				for: 4,
				...pooled('#1c1a3c', 9, {
					alpha: [
						[0, 0],
						[0.08, 0.75],
						[0.8, 0.65],
						[1, 0]
					]
				})
			},
			...moonOver(7, 2.8, 4.2),
			// (its light lies on the ground as wide as it keeps them, for as long)
			{
				for: 4,
				band: {
					shape: 'along',
					...own('sigil_moth'),
					ground: true,
					from: thrown(-8.6),
					to: thrown(8.6),
					width: thrown(17.2),
					color: [
						[0, '#ffffff'],
						[0.15, pale.light],
						[1, pale.body]
					],
					alpha: [
						[0, 0],
						[0.06, 0.95],
						[0.8, 0.7],
						[1, 0]
					],
					spin: 0.05
				}
			},
			{
				for: 4,
				band: {
					...own('beams'),
					from: 8.8,
					to: 9.1,
					rise: [
						[0, 0.4],
						[0.08, 4],
						[0.85, 3.2],
						[1, 0.2]
					],
					repeat: [14, 1],
					spin: 0.12,
					color: pale.light,
					alpha: [
						[0, 0],
						[0.06, 0.8],
						[0.85, 0.55],
						[1, 0]
					]
				}
			},
			{ ...reach(moon.light, 9, 4), at: 0.1 },
			shaft(pale, 3.4, 7.4, 1.6),
			shock(pale, 9.6, 0.9, { broad: 0.3 }),
			...lanterns(6, 5.4, 2.4, 3.8),
			moths('#f0e8dc', 18, 0.6, 5, 3.6),
			rising(moon, 8, 80, 3, 0.3),
			lit(pale.body, 2, 14, 4)
		]
	},
	moonlit: {
		loop: true,
		parts: [
			footed('sigil_moth', fade(pale.light, 0.9), 1.05, { spin: 0.5 }),
			{
				offset: [0, 0, 0],
				band: { ...own('beams'), from: 0.72, to: 0.66, rise: 2.4, repeat: [3, 1], spin: 0.8, color: pale.light, alpha: 0.75, fadeIn: 0.2, fade: 0.4 }
			}
		]
	}
} satisfies Record<string, FxDef>

function thrown(size: number): [number, number][] {
	return [
		[0, size * 0.2],
		[0.05, size * 0.85],
		[0.1, size * 1.04],
		[0.16, size],
		[1, size]
	]
}

// ---- Silkreaver

/** A cut in the air: there for a blink, white in its middle and red at its edges */
const slit = (of: Palette, long: number, roll: number, { at = 0, high = 1, turn = 0 } = {}): FxPart => ({
	...crescent(of, long, { arc: 1.7, roll, turn, tip: 0.4, broad: 0.3, time: 0.3 }),
	at,
	offset: [0, high, 0]
})
const silkreaver = {
	'moon-in-hand': inHand(pale),
	'dusk-in-hand': inHand(dusk),
	'thread-spun': { parts: [gather(thread, 0.9, 40, 0.12), kindled(thread, 0.9)] },
	// a thread drawn taut from a web where she stood to whoever she has picked, light running down it; then it is let go
	'line-thrown': {
		length: 2.1,
		parts: [
			flare(thread, 2, 0.13),
			sparks(thread, { count: 14, speed: 6, size: 0.14 }),
			stamp(
				'web',
				['#ffffff', thread.light, thread.body].map((color, i): [number, string] => [i / 2, color]),
				2.2,
				2
			),
			{
				for: 1.25,
				band: { shape: 'along', facing: 'camera', toward: true, ...own('silk'), width: [0.3, 0.2], every: 0.9, color: silk.light, scroll: [1.4, 0] }
			},
			{ for: 1.25, band: { shape: 'along', facing: 'camera', toward: true, texture: 'soft', width: 0.1, color: hot(thread.light) } },
			{
				for: 1.25,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					texture: 'soft',
					width: 0.42,
					every: 2.6,
					scroll: [2.6, 0],
					color: hot(thread.light),
					alpha: [1, 0.8]
				}
			},
			{
				at: 1.25,
				for: 0.85,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					...own('silk'),
					width: 0.24,
					every: 1.3,
					bulge: [-0.1, -1],
					ripple: { height: 0.25, length: 2.2, speed: 5 },
					color: thread.light,
					erode: [0, 1]
				}
			}
		]
	},
	'along-the-line': { length: 0.5, parts: raised(1, ribbon(thread.body, 0.9, 0.35, 0.75), ribbon(thread.heart, 0.2, 0.4)) },
	webline: {
		parts: [
			...raised(1.2, flare(thread, 3.4, 0.14)),
			// (as wide as she is and more: seen past her on both sides)
			{ offset: [0, 1.7, 0], ...crescent(thread, 4.3, { arc: 3, roll: 0.16, tip: 0.12, broad: 0.7, time: 0.42 }) },
			{ at: 0.08, offset: [0, 1.7, 0], ...crescent(silk, 3.9, { arc: 2.7, roll: -0.3, tip: 0.12, broad: 0.55, time: 0.4 }) },
			// (and what it leaves in the ground)
			{
				for: 1.3,
				band: {
					...own('slash'),
					ground: true,
					from: 3.4,
					to: 4.7,
					arc: [
						[0, 0.6],
						[0.15, 2.3],
						[1, 2.3]
					],
					narrow: 1,
					color: [hot(thread.light), thread.body],
					erode: [
						[0, 0],
						[0.4, 0.05],
						[1, 1]
					]
				}
			},
			stamp(
				'web',
				[
					[0, '#ffffff'],
					[0.3, thread.light],
					[1, thread.body]
				],
				3.4,
				2
			),
			sparks(thread, { count: 30, speed: 12, size: 0.18 }),
			...drifting('scrap', ['#f6f0ff', '#e8143c'], 8, 0.2, { speed: 4, life: 1.4 }),
			lit(thread.body, 0.9, 5, 0.25),
			{ shake: 0.16 }
		]
	},
	'silk-flies': {
		loop: true,
		parts: [
			{
				band: {
					shape: 'along',
					facing: 'camera',
					...own('silk'),
					from: -2.6,
					to: 0.3,
					width: 0.8,
					scroll: [2, 0],
					color: silk.light,
					ends: [0.6, 0.05]
				}
			},
			{ band: { shape: 'along', ...own('web'), from: -0.75, to: 0.75, width: 1.5, spin: 9, color: '#ffffff' } },
			{ particles: { ...shared('glow', 'soft'), rate: 24, lifetime: 0.14, speed: 0, size: 1, color: fade(silk.body, 0.6), local: true } }
		]
	},
	'silk-line': {
		loop: true,
		parts: [
			{
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					...own('silk'),
					width: 0.22,
					every: 1.2,
					bulge: -0.15,
					color: silk.light,
					fade: 0.3,
					ripple: { height: 0.12, length: 1.8, speed: 4 }
				}
			}
		]
	},
	cocooned: {
		loop: true,
		parts: [
			{ model: { src: 'folk/silk_cocoon.glb', fadeIn: 0.12, scale: [[0, 1.12]] } },
			{ band: { shape: 'along', ...own('web'), ground: true, from: -1.5, to: 1.5, width: 3, color: '#f6f0ffc8', fadeIn: 0.1, fade: 0.4 } },
			// (wound round and round, and still being wound)
			{
				for: 0.7,
				band: {
					...own('silk'),
					from: 0.95,
					to: 0.9,
					rise: [
						[0, 0.2],
						[1, 2.1]
					],
					repeat: [4, 1],
					spin: 14,
					color: '#ffffff',
					alpha: [
						[0, 1],
						[1, 0]
					]
				}
			}
		]
	},
	'cocoon-tears': {
		parts: [
			...raised(1, flare(silk, 1.8, 0.12), slit(thread, 1.7, 0.9, { high: 0 }), slit(thread, 1.7, -0.7, { at: 0.05, high: 0 })),
			...drifting('scrap', ['#f6f2ff', '#d8ccf0'], 22, 0.34, { high: 0.9, wide: 0.5, speed: 6, life: 1.8 })
		]
	},
	'thread-drawn': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					shape: 'along',
					...own('web'),
					ground: true,
					from: [
						[0, -1],
						[0.7, -6.4],
						[1, -6]
					],
					to: [
						[0, 1],
						[0.7, 6.4],
						[1, 6]
					],
					width: [
						[0, 2],
						[0.7, 12.8],
						[1, 12]
					],
					color: thread.body,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 1]
					]
				}
			},
			{
				for: (p) => p.time,
				band: {
					...own('silk'),
					from: [4, 0.6],
					to: [4.2, 0.7],
					rise: [0.4, 1.6],
					repeat: [6, 1],
					spin: 5,
					color: thread.light,
					alpha: [
						[0, 0],
						[0.4, 1],
						[1, 1]
					]
				}
			}
		]
	},
	redthread: {
		parts: [
			...raised(1, flare(thread, 4.2, 0.15)),
			{
				for: 3.2,
				band: {
					shape: 'along',
					...own('web'),
					ground: true,
					from: -6.6,
					to: 6.6,
					width: 13.2,
					color: [
						[0, thread.light],
						[0.1, thread.body],
						[1, thread.deep]
					],
					alpha: [
						[0, 1],
						[0.8, 0.85],
						[1, 0]
					],
					erode: [
						[0, 0],
						[0.8, 0.05],
						[1, 1]
					]
				}
			},
			reach(thread.body, 7, 3.1),
			shock(thread, 7, 0.6),
			...[0, 1, 2].map((i) => slit(thread, 3.4, 0.5 - i * 0.5, { at: i * 0.06, turn: i * 2.1 })),
			rising(thread, 5.5, 36, 2.4, 0.22),
			lit(thread.body, 1.6, 10, 1),
			{ shake: 0.3 }
		]
	},
	threading: {
		loop: true,
		parts: [
			{ offset: [0, 0.9, 0], trail: { color: fade(thread.body, 0.95), width: 0.26, time: 1.2, soft: true, blend: 'alpha' } },
			{
				offset: [0, 0.2, 0],
				band: { ...own('silk'), from: 0.8, to: 0.7, rise: 1.7, repeat: [3, 1], spin: 9, color: thread.light, fadeIn: 0.05, fade: 0.2 }
			},
			{ light: { color: thread.body, intensity: 0.8, range: 4, fade: 0.2 } }
		]
	},
	cutting: {
		loop: true,
		parts: [
			{
				offset: [0, 0.25, 0],
				band: { ...own('silk'), from: 0.6, to: 0.5, rise: 0.5, repeat: [2, 1], spin: -4, color: thread.light, fadeIn: 0.05, fade: 0.2 }
			}
		]
	},
	'thread-cuts': {
		parts: [
			flare(thread, 2.4, 0.12),
			slit(thread, 2.1, 0.7),
			slit(silk, 1.9, -0.75, { at: 0.04 }),
			sparks(thread, { count: 9, speed: 8, size: 0.13 }),
			stained('#50041880', 0.9, 3)
		]
	},
	// from where she was to where she is, stretched tight; it stays when she has gone on
	'thread-line': {
		length: 1.6,
		parts: [
			{
				offset: [0, 1, 0],
				for: 1.6,
				particles: {
					texture: 'streak',
					bursts: [{ at: 0, count: 1 }],
					lifetime: 1.6,
					speed: 0,
					billboard: 'flat',
					angle: ({ dx, dz }) => Math.atan2(dz, dx),
					size: [
						[0, 0.7],
						[0.1, 0.32],
						[1, 0.12]
					],
					stretch: ({ dx, dz }) => (Math.hypot(dx, dz) + 1.6) / 0.4,
					color: [
						[0, '#ffffff'],
						[0.12, thread.light],
						[0.5, thread.body],
						[1, thread.deep]
					],
					alpha: [
						[0, 1],
						[0.7, 0.9],
						[1, 0]
					],
					blend: 'alpha'
				}
			}
		]
	}
} satisfies Record<string, FxDef>

// ---- Duskregent

const MIRROR = ['#ffffff', '#c8b8f8', '#e08ad8']
const glassBreaks = (count: number, speed: number, high = 1.2): FxPart[] => breaking('shard', MIRROR, count, 0.32, { high, speed })

const duskregent = {
	'dusk-gathers': { parts: [gather(dusk, 1.2, 46), kindled(dusk, 1.3)] },
	mirrorcourt: {
		parts: [
			// three mirrors stand up round him, and go to pieces
			...[0, 1, 2].map((i): FxPart => ({
				...thing('fx_mirror', 1.05, 0.62, { turn: (i * Math.PI * 2) / 3, fade: 0.12, sink: false }),
				at: i * 0.05,
				offset: [Math.sin((i * Math.PI * 2) / 3) * 1.7, 0, Math.cos((i * Math.PI * 2) / 3) * 1.7]
			})),
			...raised(1.1, flare(dusk, 2.6, 0.14)),
			...after(0.6, ...glassBreaks(36, 8), ...raised(1.2, flare({ ...dusk, light: '#d8c8ff' }, 3.4, 0.13)), shock(dusk, 3, 0.45)),
			stamp(
				'sigil_mask',
				[
					[0, dusk.heart],
					[0.3, dusk.light],
					[1, dusk.body]
				],
				2.6,
				1.6,
				{ spin: 0.5 }
			),
			moths('#3a1a52', 12, 0.6, 4, 2),
			cloud(['#5a3a7a', dusk.deep], 6, 1.4, 2.6, 1.4),
			lit(dusk.light, 0.9, 6, 0.8)
		]
	},
	// the thread he has them on, from his hand, for as long as they are his
	'charm-holds': {
		loop: true,
		parts: [
			{
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					...own('silk'),
					width: 0.3,
					every: 1,
					bulge: -0.3,
					scroll: [0.5, 0],
					ripple: { height: 0.14, length: 2.6, speed: 2 },
					color: dream.light,
					alpha: 0.85,
					fadeIn: 0.2,
					fade: 0.5
				}
			},
			{
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					texture: 'soft',
					width: 0.34,
					every: 3,
					bulge: -0.3,
					scroll: [0.8, 0],
					ripple: { height: 0.14, length: 2.6, speed: 2 },
					color: hot(dream.heart),
					alpha: 0.9,
					fadeIn: 0.3,
					fade: 0.4
				}
			},
			{
				particles: {
					...shared('flare', 'flare'),
					rate: 12,
					lifetime: 0.2,
					speed: 0,
					size: [0.7, 0.4],
					angle: [0, 6.28],
					color: dream.light,
					alpha: 0.7,
					local: true
				}
			}
		]
	},
	enthrall: {
		parts: [
			// the mask comes down over them
			{
				for: 1.15,
				path: (age) => [0, Math.max(0.55, 3 - age * age * 9), 0.35],
				model: {
					src: 'folk/fx_mask.glb',
					turn: 0,
					scale: [
						[0, 0.4],
						[0.12, 1.5],
						[0.3, 1.15],
						[1, 0.9]
					],
					fadeIn: 0.06,
					fade: 0.3
				}
			},
			...after(0.42, ...raised(1.2, flare(dream, 3, 0.15)), motes(dream, 26, 0.22, 4, 1.5), moths('#ff9ae0', 9, 0.5, 3.4, 1.8)),
			stamp(
				'sigil_mask',
				[
					[0, dream.heart],
					[0.3, dream.light],
					[1, dream.body]
				],
				1.7,
				1.7,
				{ spin: 1.2 }
			),
			{
				for: 1.2,
				band: {
					...own('silk'),
					from: [1.6, 0.7],
					to: [1.7, 0.75],
					rise: 2.2,
					repeat: [3, 1],
					spin: -5,
					color: dream.light,
					alpha: [
						[0, 0],
						[0.2, 1],
						[1, 0]
					]
				}
			},
			lit(dream.body, 1.1, 5, 0.9)
		]
	},
	// every light there is goes to him
	'light-drawn': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('beams'),
					ground: true,
					from: [8.5, 0.6],
					to: [6, 0],
					repeat: [10, 1],
					color: [dusk.light, '#ffe0a0'],
					alpha: [
						[0, 0],
						[0.3, 0.8],
						[1, 1]
					]
				}
			},
			{
				for: (p) => p.time,
				...pooled(fade(dusk.deep, 0.6), 7.5, {
					from: [-2, -8.2],
					to: [2, 8.2],
					width: [4, 16.4],
					alpha: [
						[0, 0],
						[1, 1]
					]
				})
			},
			moths('#2a1040', 14, 0.7, -3, 1.2, { shape: { type: 'ring', radius: 5 } }),
			{ shake: { strength: 0.15, time: 1 } }
		]
	},
	eclipse: {
		parts: [
			// the dark that lies over it; the sun put out over him, a rim of fire left
			{
				for: 3.6,
				...pooled(fade(dusk.deep, 0.75), 7.5, {
					alpha: [
						[0, 1],
						[0.6, 0.9],
						[1, 0]
					]
				})
			},
			{
				offset: [0, 6, 0],
				particles: {
					...shared('halo', 'ring'),
					bursts: [{ at: 0, count: 2 }],
					lifetime: 2.8,
					speed: 0,
					angle: [0, 6.28],
					rotation: 0.5,
					size: [
						[0, 1],
						[0.1, 6.2],
						[0.16, 5.6],
						[1, 5.9]
					],
					color: [
						[0, '#fff0d0'],
						[0.2, '#ff9ac0'],
						[1, dusk.light]
					],
					alpha: [
						[0, 0],
						[0.06, 1],
						[0.8, 0.8],
						[1, 0]
					]
				}
			},
			{
				offset: [0, 6, 0],
				particles: {
					texture: 'dot',
					bursts: [{ at: 0, count: 1 }],
					lifetime: 2.8,
					speed: 0,
					size: [
						[0, 0.6],
						[0.1, 3.5],
						[0.16, 3.1],
						[1, 3.2]
					],
					color: '#0c0616',
					alpha: [
						[0, 0],
						[0.05, 1],
						[0.86, 1],
						[1, 0]
					],
					blend: 'alpha',
					order: 1
				}
			},
			stamp(
				'sigil_mask',
				[
					[0, dusk.heart],
					[0.12, dusk.light],
					[1, dusk.body]
				],
				7,
				3,
				{
					spin: [
						[0, 1],
						[0.2, 0.1],
						[1, 0.05]
					]
				}
			),
			shock({ ...dusk, body: '#c02a8a' }, 7.9, 0.7),
			...after(0.08, shock({ deep: dusk.deep, body: dusk.deep, light: dusk.body, heart: dusk.light }, 7.5, 1.1, { solid: true, broad: 0.4 })),
			reach(dusk.light, 7.5, 2.4),
			moths('#1c0a2c', 26, 1, 8, 3),
			moths('#a04ab8', 8, 0.7, 7, 2.6),
			cloud(['#4a2a68', dusk.deep], 16, 2.8, 8, 2.6),
			lit('#c02a8a', 1.8, 12, 1.2),
			{ shake: { strength: 0.6, time: 0.7 } }
		]
	},
	terrified: { loop: true, parts: [sign('sign_dread', '#f0d8ff', 0.6), clouding(dusk.deep, 7, 0.6, 0.5, 0.7, { local: true })] },
	benighted: {
		loop: true,
		parts: [
			{ ...clouding([dusk.body, dusk.deep], 5, 0.6, 0.3, 0.9), offset: [0, 1.7, 0] },
			{
				orbit: { radius: 0.6, turns: 0.6, height: 1.7, bob: 0.2 },
				particles: {
					...own('moth'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 12, loop: true },
					rate: 12,
					lifetime: 0.12,
					speed: 0,
					size: 0.36,
					color: '#8a4aa8',
					alpha: 1,
					blend: 'alpha',
					local: true
				}
			}
		]
	}
} satisfies Record<string, FxDef>

const units = {
	// one of them fades out of sight, or is there again: many at once, so it is one system, and quiet
	'veil-dust': {
		parts: [
			{
				offset: [0, 0.9, 0],
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'cylinder', radius: 0.4, height: 1.8 },
					direction: [0, 1, 0],
					bursts: [0, 0.08, 0.16].map((at) => ({ at, count: 5 })),
					lifetime: [0.3, 0.55],
					speed: [0.3, 1],
					noise: 0.7,
					size: [
						[0, 0],
						[0.3, 0.08, 0.16],
						[1, 0]
					],
					color: [
						[0, '#fff6e4'],
						[0.4, '#e6cfa0'],
						[1, fade(pale.body, 0)]
					],
					alpha: 0.75
				}
			}
		]
	},
	'mend-moon': {
		parts: [
			...raised(1, flare(pale, 1.6, 0.13)),
			...lanterns(1, 0.01, 2.2, 0.9, 0.7),
			stamp(
				'sigil_moth',
				[
					[0, '#ffffff'],
					[0.4, moon.light],
					[1, pale.body]
				],
				1.8,
				1.4,
				{ spin: 0.8 }
			),
			shock(pale, 2, 0.5),
			ringWall('beams', pale, 1.1, 2.4, 1, { repeat: [3, 1], spin: 0.4, alpha: 0.8 }),
			shaft(pale, 1, 3.8, 0.9),
			rising(moon, 0.9, 24, 1.6, 0.26),
			moths('#f0e8dc', 3, 0.36, 1.4, 1.4),
			lit(pale.body, 0.8, 4, 0.8)
		]
	},
	warmed: {
		loop: true,
		parts: [
			{
				orbit: { radius: 0.55, turns: 0.4, height: 1.9, bob: 0.1 },
				particles: { ...own('lantern'), rate: 12, lifetime: 0.12, speed: 0, size: 0.4, color: '#ffe8a8', alpha: 1, blend: 'alpha', local: true }
			}
		]
	},
	'dream-gathers': { parts: [gather(dream, 1, 40), kindled(dream, 1.1)] },
	'dream-falls': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					shape: 'along',
					...own('sign_dream'),
					ground: true,
					from: [-0.4, -2.3],
					to: [0.4, 2.3],
					width: [0.8, 4.6],
					spin: 4,
					color: dream.light,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 1]
					]
				}
			}
		]
	},
	lullaby: {
		parts: [
			stamp(
				'sign_dream',
				[
					[0, dream.heart],
					[0.2, dream.light],
					[1, dream.body]
				],
				2.3,
				1.8,
				{
					spin: [
						[0, 5],
						[0.4, 1],
						[1, 0.4]
					]
				}
			),
			{
				for: 1.7,
				band: {
					...own('silk'),
					from: 2.2,
					to: 2,
					rise: [
						[0, 0.2],
						[0.3, 1.5],
						[1, 1.1]
					],
					repeat: [6, 1],
					spin: 0.8,
					color: dream.light,
					alpha: [
						[0, 0],
						[0.15, 1],
						[0.7, 0.8],
						[1, 0]
					]
				}
			},
			reach(dream.light, 2.4, 1.6),
			shock(dream, 2.6, 0.5),
			cloud(['#e8b0e8', '#a070c8'], 7, 1.6, 1.2, 2.2, {
				alpha: [
					[0, 0],
					[0.2, 0.7],
					[1, 0]
				]
			}),
			motes(dream, 24, 0.24, 2.6, 2),
			moths('#ffd0f0', 6, 0.44, 1.8),
			lit(dream.body, 1, 6, 1.2)
		]
	},
	nightfall: {
		parts: [
			{
				for: 2,
				...pooled(fade('#2a1c60', 0.6), 7, {
					from: [-2, -7.7],
					to: [2, 7.7],
					width: [4, 15.4],
					alpha: [
						[0, 1],
						[0.5, 0.8],
						[1, 0]
					]
				})
			},
			stamp(
				'sigil_moth',
				[
					[0, '#f0e8ff'],
					[0.3, '#b89aff'],
					[1, '#5a3ab8']
				],
				3.6,
				1.8,
				{ spin: 0.3 }
			),
			shock({ deep: '#2a1a6a', body: '#6a4ae0', light: '#c0a8ff', heart: '#ffffff' }, 7, 0.8),
			reach('#b89aff', 7, 1.4),
			moths('#2c1c58', 14, 0.6, 5, 2.4),
			cloud(['#4a3a80', '#241848'], 9, 2.2, 5, 1.8),
			rising(moon, 5, 30, 2),
			lit('#6a4ae0', 1, 9, 1)
		]
	},
	drowsy: { loop: true, parts: [sign('sign_dream', fade(dream.light, 0.8), 0.36)] },
	asleep: { loop: true, parts: [sign('sign_dream', '#c8a0ff', 0.62), footed('sign_dream', '#c8a0ff90', 0.75, { spin: 1.2 })] },
	spored: { loop: true, parts: [raisedSpores()] },
	venom: {
		loop: true,
		parts: [
			{
				offset: [0, 1.2, 0],
				particles: {
					texture: 'bubble',
					shape: { type: 'sphere', radius: 0.4 },
					rate: 6,
					lifetime: [0.4, 0.8],
					speed: [0.1, 0.4],
					gravity: -0.8,
					size: [
						[0, 0.05],
						[0.7, 0.2],
						[1, 0.26]
					],
					color: '#9aff5a',
					alpha: [
						[0, 1],
						[0.8, 1],
						[1, 0]
					],
					blend: 'alpha',
					local: true
				}
			}
		]
	}
} satisfies Record<string, FxDef>

function raisedSpores(): FxPart {
	return {
		offset: [0, 1, 0],
		particles: {
			...shared('flare', 'flare'),
			shape: { type: 'sphere', radius: 0.5 },
			rate: 7,
			lifetime: [0.5, 1],
			speed: [0.1, 0.4],
			noise: 0.8,
			size: [
				[0, 0],
				[0.3, 0.22],
				[1, 0]
			],
			color: [dream.light, dream.body],
			alpha: [
				[0, 1],
				[1, 0]
			],
			local: true
		}
	}
}

export const mothveilEffects = { ...palewing, ...silkreaver, ...duskregent, ...units } satisfies Record<string, FxDef>

const MOON = pale.body
const THREAD = thread.light
const DUSK = dusk.light
export const mothveilSpells: Record<string, AbilityLook> = {
	moonfall: spell(MOON, 'Melee_2H_Attack_Spin', { winds: 'moon-gathers', cast: 'moonfall', on: 'caster' }),
	moonwell: spell(MOON, CHOP, { winds: 'moon-gathers', omen: 'well-opens', cast: 'well-lit' }, lasting('moonwell')),
	moonrise: spell(MOON, ULTIMATE, { winds: 'moon-gathers', hands: 'moon-in-hand', stirs: 'night-bows', cast: 'moonrise', on: 'caster' }, BLESSING),
	webline: spell(
		THREAD,
		'Melee_Dualwield_Attack_Chop',
		{ winds: 'thread-spun', tie: 'line-thrown', anchored: true, strike: 'webline' },
		{ fx: 'along-the-line' satisfies EffectName }
	),
	cocoon: spell(silk.body, 'Melee_1H_Attack_Stab', { winds: 'thread-spun', flies: 'silk-flies', line: 'silk-line', flat: 1 }),
	redthread: spell(THREAD, ULTIMATE, { winds: 'thread-spun', stirs: 'thread-drawn', cast: 'redthread', on: 'caster' }),
	mirrorcourt: spell(DUSK, RAISE, { winds: 'dusk-gathers', hands: 'dusk-in-hand', cast: 'mirrorcourt', on: 'caster' }, BLESSING),
	enthrall: spell(DUSK, RAISE, { winds: 'dusk-gathers', hands: 'dusk-in-hand', tie: 'charm-holds', holds: true, cast: 'enthrall', on: 'target' }),
	eclipse: spell(DUSK, ULTIMATE, { winds: 'dusk-gathers', hands: 'dusk-in-hand', stirs: 'light-drawn', cast: 'eclipse', on: 'caster' }),
	lamplight: spell(MOON, RAISE, { winds: 'moon-gathers', cast: 'mend-moon', on: 'target' }),
	lullaby: spell(dream.light, RAISE, { winds: 'dream-gathers', omen: 'dream-falls', cast: 'lullaby' }),
	nightfall: spell('#a890ff', 'Cheer', { winds: 'moon-gathers', cast: 'nightfall', on: 'caster' }, BLESSING),
	moonlit: wears(MOON, 'moonlit'),
	cocooned: wears(silk.body, 'cocooned', 'cocoon-tears'),
	cutting: wears(THREAD, 'cutting'),
	threading: wears(thread.body, 'threading'),
	terrified: wears(DUSK, 'terrified'),
	benighted: wears(dusk.body, 'benighted'),
	warmed: wears(MOON, 'warmed'),
	drowsy: wears(dream.light, 'drowsy'),
	asleep: wears(dream.light, 'asleep'),
	spored: wears(dream.light, 'spored'),
	venom: wears('#8aff5a', 'venom')
}
