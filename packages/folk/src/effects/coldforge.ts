/**
 * The Coldforge's: what is hot. Cinderhart's is a bird of fire and the cinders it drops; Glazemother's is white ware, blue
 * glaze and gold where it was broken; Fusewick's is powder: sparks, paper and bangs
 */
import type { AbilityLook, FxBand, FxDef, FxPart } from '@v12-engine/client'
import { slag, steel } from './elements'
import {
	after,
	ANY_WAY,
	breaking,
	burningUp,
	cloud,
	clouding,
	cracked,
	crescent,
	drifting,
	edge,
	fade,
	fireball,
	fireRing,
	flames,
	flare,
	footed,
	gather,
	glows,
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
	sparks,
	stained,
	stamp,
	tail,
	thing
} from './parts'
import type { EffectName } from './index'
import { BLESSING, CHOP, lasting, RAISE, spell, ULTIMATE, wears } from './style'

const SOOT = '#4a3f3b'
/** Hotter than the rest of them burn: hers, who is the fire */
const phoenix: Palette = { deep: '#b0200a', body: '#ff5a1a', light: '#ffd45a', heart: '#fffbe0' }
const glaze: Palette = { deep: '#1f3f9a', body: '#3f7ae0', light: '#b8d8ff', heart: '#ffffff' }
const gold: Palette = { deep: '#a8641a', body: '#f0a830', light: '#ffe08a', heart: '#fffbe8' }
const powder: Palette = { deep: '#c02a5a', body: '#ff7a2a', light: '#ffe45a', heart: '#ffffff' }
/** The papers his things are wrapped in */
const PAPERS = ['#ff4a5a', '#ffd23a', '#3ad0c8', '#f4ecdc']
const WARE = ['#ffffff', '#9ac0ff', '#3a66d8', '#f0bc48']

// ---- Cinderhart

/** Wings of flame opened at her shoulders, beating down once */
const wings = (of: Palette, size: number, time: number, high = 1.1): FxPart[] =>
	[1, -1].map((side): FxPart => ({
		offset: [0, high, -0.25],
		for: time,
		band: {
			...own('firewing'),
			shape: 'along',
			facing: 'up',
			turn: (Math.PI / 2) * side,
			from: 0.05,
			to: [
				[0, size * 0.3],
				[0.2, size * 1.1],
				[0.5, size],
				[1, size * 0.9]
			],
			width: [
				[0, size * 0.4],
				[0.2, size * 1.35],
				[0.5, size * 1.2],
				[1, size]
			],
			bulge: 0.35 * side,
			color: [
				[0, hot(of.heart, 1.3)],
				[0.3, hot(of.light)],
				[1, hot(of.body)]
			],
			far: [
				[0, hot(of.light)],
				[0.4, hot(of.body)],
				[1, of.deep]
			],
			alpha: [
				[0, 1],
				[0.7, 0.95],
				[1, 0]
			],
			erode: [
				[0, 0],
				[0.45, 0.05],
				[1, 1]
			],
			rim: of.light
		}
	}))
const cinders = (of: Palette, count: number, speed: number, wide = 0.4): FxPart => sparks(of, { count, speed, size: 0.17, life: 1.2, wide }, 5)

const cinderhart = {
	'fire-in-hand': inHand(slag, 1),
	'ember-opens': { parts: [gather(slag, 1.2, 50), kindled(slag, 1.4)] },
	heartfire: {
		parts: [
			flare(slag, 3.8, 0.15),
			...raised(0.7, crescent(slag, 3.5, { arc: 5.6, time: 0.42, broad: 0.4 }), {
				...crescent(phoenix, 2.6, { arc: 5, turn: 2.6, time: 0.36, broad: 0.4 }),
				at: 0.07
			}),
			fireRing(slag, 3.5, 1.7, 0.75),
			shock(slag, 3.8, 0.45),
			...cracked(2.9, 5, slag),
			flames(slag, 2.7, 22, 1, 0.8),
			cinders(slag, 34, 8, 1),
			...after(0.12, cloud(SOOT, 7, 1.6, 3.4, 1.4)),
			reach(slag.light, 3.6, 0.8),
			lit(slag.body, 1.7, 8, 0.5),
			{ shake: 0.2 }
		]
	},
	'wings-open': { parts: [...raised(-0.6, ...wings(phoenix, 1.7, 0.55)), cinders(slag, 14, 4)] },
	// (a rush plays it as it sets off and where it ends: it lasts as long as the way takes)
	'burning-leap': {
		length: 0.5,
		parts: [
			...raised(1, ribbon(phoenix.body, 1.5, 0.5, 0.7), ribbon(phoenix.light, 0.7, 0.4)),
			...raised(0.8, flames(phoenix, 0.5, 0, 1.2, 0.5, { bursts: undefined, rate: 60, speed: [0.1, 0.8] })),
			...raised(0.8, clouding(SOOT, 16, 1, 0.4, 0.9))
		]
	},
	cinderleap: {
		parts: [
			flare(slag, 3.2, 0.14),
			...wings(slag, 2.4, 0.6, 0.6),
			...raised(0.7, ...fireball(2.6, 0.5)),
			fireRing(slag, 2.2, 1.1, 0.55),
			...cracked(2.3, 4, slag),
			shock(slag, 2.7, 0.4),
			...after(0.04, shock({ deep: SOOT, body: SOOT, light: '#8a7468', heart: slag.light }, 3, 0.6, { solid: true })),
			flames(slag, 1.8, 18, 1.1, 0.7),
			cinders(slag, 26, 9),
			cloud(SOOT, 5, 1.4, 3.4, 1.1),
			lit(slag.body, 1.5, 7, 0.4),
			{ shake: 0.24 }
		]
	},
	'ground-alight': {
		loop: true,
		parts: [
			edge(slag.light, 2.2),
			{
				band: {
					shape: 'along',
					...own('molten'),
					ground: true,
					from: -2.1,
					to: 2.1,
					width: 4.2,
					color: hot(slag.body),
					alpha: 0.9,
					fadeIn: 0.2,
					fade: 0.8
				}
			},
			flames(slag, 1.9, 0, 1.05, 0.8, { bursts: undefined, rate: 44 }),
			{
				...sparks(slag, { count: 0, speed: 2, size: 0.12, life: 1.2, wide: 1.6 }, -1.2),
				particles: {
					...shared('ember', 'spark'),
					shape: { type: 'cylinder', radius: 2, height: 0.1 },
					direction: [0, 1, 0],
					rate: 12,
					lifetime: [0.6, 1.3],
					speed: [0.8, 2.2],
					noise: 0.6,
					size: [
						[0, 0.1],
						[1, 0]
					],
					color: [
						[0, slag.heart],
						[1, fade(slag.body, 0)]
					]
				}
			},
			clouding(SOOT, 5, 1.2, 0.5, 1.6, {
				shape: { type: 'cylinder', radius: 1.6, height: 0.2 },
				direction: [0, 1, 0],
				alpha: [
					[0, 0],
					[0.3, 0.5],
					[1, 0]
				]
			}),
			glows(slag.body, 0.8, 5)
		]
	},
	'fire-drawn': {
		parts: [
			{ for: (p) => p.time, band: { ...burningUp(slag), from: [4, 0.6], to: [4.1, 0.7], rise: [0.3, 1.7], repeat: [6, 1], spin: 3, fadeIn: 0.15 } },
			{
				for: (p) => p.time,
				band: {
					...own('shockwave'),
					ground: true,
					from: [3.6, 0.3],
					to: [4.2, 0.7],
					repeat: [5, 1],
					color: slag.body,
					alpha: [
						[0, 0],
						[0.4, 0.9],
						[1, 1]
					]
				}
			}
		]
	},
	phoenixfire: {
		parts: [
			flare(phoenix, 5.2, 0.17),
			...wings(phoenix, 4.4, 1.15, 0.9),
			fireRing(phoenix, 3.4, 3, 1),
			shaft(phoenix, 2.2, 8, 0.7),
			shock(phoenix, 5, 0.55),
			...cracked(3.4, 8, slag),
			flames(phoenix, 2.4, 28, 1.7, 1),
			cinders(phoenix, 50, 11, 1.2),
			...drifting('plume', ['#ff8a2a', '#ffd45a'], 18, 0.42, { high: 1.4, wide: 0.8, speed: 5, life: 2.6 }),
			...after(0.15, cloud(SOOT, 8, 2.2, 4.4, 1.8)),
			lit(phoenix.body, 2.2, 12, 1),
			{ shake: { strength: 0.5, time: 0.5 } }
		]
	},
	aflame: {
		loop: true,
		parts: [
			// (its true reach, burning low; her own fire; the wings she keeps)
			{ band: { ...burningUp(slag), from: 3.3, to: 3.4, rise: 0.55, repeat: [14, 1], spin: 0.5, fadeIn: 0.3, fade: 0.5 } },
			edge(slag.body, 3.4, { spin: 0.5 }),
			...[1, -1].map((side): FxPart => ({
				offset: [0, 1, 0],
				band: {
					...burningUp(phoenix),
					from: 0.7,
					to: 0.5,
					rise: 1.5,
					arc: 1.7,
					turn: (Math.PI / 2) * side,
					narrow: 0.4,
					ends: 0.25,
					fadeIn: 0.3,
					fade: 0.5
				}
			})),
			flames(phoenix, 0.7, 0, 1.05, 0.7, { bursts: undefined, rate: 26 }),
			{
				particles: {
					...shared('ember', 'spark'),
					shape: { type: 'cylinder', radius: 2.8, height: 0.2 },
					direction: [0, 1, 0],
					rate: 24,
					lifetime: [0.6, 1.4],
					speed: [1, 3],
					noise: 0.7,
					size: [
						[0, 0.13],
						[1, 0]
					],
					color: [
						[0, slag.heart],
						[1, fade(slag.body, 0)]
					]
				}
			},
			glows(phoenix.body, 1.3, 7, 0.25)
		]
	},
	risen: {
		parts: [
			flare(phoenix, 7, 0.2),
			...wings(phoenix, 6, 1.6, 0.8),
			shaft(phoenix, 3, 12, 1),
			fireRing(phoenix, 4.4, 3.6, 1.1),
			shock(phoenix, 5.4, 0.6),
			...cracked(4.2, 9, slag),
			flames(phoenix, 3.2, 36, 2, 1.1),
			cinders(phoenix, 60, 13, 1.4),
			...drifting('plume', ['#ff8a2a', '#ffd45a', '#e8481c'], 34, 0.5, { high: 1.6, wide: 0.9, speed: 6, life: 3 }),
			reach(phoenix.light, 4.5, 1),
			lit(phoenix.body, 2.6, 14, 1.4),
			{ shake: { strength: 0.8, time: 0.6 } }
		]
	},
	burning: {
		loop: true,
		parts: [flames(slag, 0.3, 0, 0.7, 0.6, { bursts: undefined, rate: 9, shape: { type: 'cylinder', radius: 0.35, height: 1.2 }, local: true })]
	}
} satisfies Record<string, FxDef>

// ---- Glazemother

/** A skin of smoked ware over somebody: plates with gold between them */
const skin = (picture: string, color: string, more: Partial<FxBand> = {}): FxPart => ({
	band: { ...own(picture), from: 0.62, to: 0.5, rise: 2, bulge: 0.28, repeat: [3, 2], color, spin: 0.35, fadeIn: 0.12, fade: 0.12, ...more }
})
const splinters = (count: number, speed: number, size = 0.3, high = 0.9): FxPart[] => breaking('shard', WARE, count, size, { high, speed })

const glazemother = {
	'gold-in-hand': inHand(gold),
	'glaze-gathers': { parts: [gather(glaze, 1, 44, 0.15), kindled(gold, 1)] },
	secondskin: {
		parts: [
			...raised(1, flare(glaze, 2, 0.13)),
			// (poured over them from the head down: its rings close)
			...[0, 0.08, 0.16].map((at, i): FxPart => ({
				at,
				offset: [0, 2 - i * 0.7, 0],
				for: 0.4,
				band: {
					...own('goldseams'),
					from: [1.4, 0.55],
					to: [1.6, 0.62],
					rise: 0.4,
					repeat: [4, 0.4],
					spin: 6,
					color: [gold.heart, gold.body],
					alpha: [
						[0, 0],
						[0.3, 1],
						[1, 0]
					]
				}
			})),
			stamp(
				'sigil_kiln',
				[
					[0, gold.heart],
					[0.4, gold.light],
					[1, glaze.body]
				],
				1.2,
				0.9,
				{ spin: 1.4 }
			),
			rising(gold, 0.7, 14, 1, 0.2),
			lit(glaze.body, 0.8, 4, 0.4)
		]
	},
	'glass-on': {
		loop: true,
		parts: [
			skin('porcelain', '#ffffff80', { repeat: [3, 1] }),
			skin('goldseams', gold.light, { from: 0.64, to: 0.52, repeat: [3, 2], alpha: 0.75 }),
			{
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'cylinder', radius: 0.62, height: 1.8, rim: true },
					rate: 4,
					lifetime: [0.3, 0.5],
					speed: 0,
					size: [
						[0, 0],
						[0.5, 0.36],
						[1, 0]
					],
					color: '#ffffff',
					local: true
				}
			}
		]
	},
	'glass-off': {
		parts: [
			...raised(1, flare(glaze, 2.6, 0.13)),
			thing('fx_glass', 1.5, 0.55, { turn: 0.4, fade: 0.25 }),
			...splinters(34, 9),
			shock(glaze, 2.9, 0.4),
			reach(gold.light, 2.6, 0.6),
			lit(glaze.body, 1, 5, 0.3),
			{ shake: 0.1 }
		]
	},
	'bricks-stir': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					shape: 'along',
					...own('molten'),
					ground: true,
					turn: Math.PI / 2,
					from: [-0.6, -2.7],
					to: [0.6, 2.7],
					width: [0.5, 1.5],
					color: slag.light,
					alpha: [
						[0, 0],
						[0.4, 0.9],
						[1, 1]
					]
				}
			},
			{
				for: (p) => p.time,
				...clouding('#b09078', 26, 0.7, 1.2, 0.7, { shape: { type: 'cylinder', radius: 1.8, height: 0.1 }, direction: [0, 1, 0] })
			}
		]
	},
	firewall: {
		parts: [
			flare(slag, 2.6, 0.14),
			{
				for: 1.1,
				band: {
					shape: 'along',
					facing: 'up',
					...burningUp(slag),
					turn: Math.PI / 2,
					from: -2.7,
					to: 2.7,
					width: [
						[0, 0.4],
						[0.2, 3],
						[1, 0.6]
					],
					repeat: [3, 1],
					ends: 0.1,
					erode: [
						[0, 0],
						[0.5, 0.1],
						[1, 1]
					]
				}
			},
			...breaking('shard', ['#b8623c', '#7a3c28', '#e09a6a'], 26, 0.32, { speed: 7, high: 0.1, wide: 1.8 }),
			cloud('#b8a088', 10, 1.6, 3.6, 1.4, { shape: { type: 'ring', radius: 1.4 } }),
			cinders(slag, 26, 7, 1.4),
			...cracked(2.8, 7, slag),
			stained('#2a1610b0', 2.8, 7),
			lit(slag.body, 1.5, 8, 0.6),
			{ shake: 0.26 }
		]
	},
	// what the wall breathes on, for as long as it stands
	'wall-burns': {
		loop: true,
		parts: [
			edge(slag.light, 2.8),
			pooled('#3a160c90', 2.7),
			flames(slag, 2.3, 0, 0.8, 0.7, { bursts: undefined, rate: 24 }),
			clouding(SOOT, 5, 1.2, 0.5, 1.6, {
				shape: { type: 'cylinder', radius: 1.8, height: 0.2 },
				direction: [0, 1, 0],
				alpha: [
					[0, 0],
					[0.3, 0.4],
					[1, 0]
				]
			}),
			glows(slag.body, 0.7, 6)
		]
	},
	'kiln-draws': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('goldseams'),
					ground: true,
					from: [8, 0.4],
					to: [10, 1.6],
					repeat: [8, 1],
					color: gold.light,
					alpha: [
						[0, 0],
						[0.3, 0.8],
						[1, 1]
					]
				}
			},
			{ for: (p) => p.time, ...rising(gold, 1.4, 20, 0.7) }
		]
	},
	secondfiring: {
		parts: [
			flare(gold, 5, 0.17),
			// (a kiln's mouth opens in the ground, and its breath goes out over all of hers)
			stamp(
				'sigil_kiln',
				[
					[0, gold.heart],
					[0.3, gold.light],
					[1, gold.body]
				],
				5.2,
				2.4,
				{
					spin: [
						[0, 1.6],
						[0.3, 0.25],
						[1, 0]
					]
				}
			),
			{
				for: 1.8,
				band: {
					...own('goldseams'),
					ground: true,
					from: [
						[0, 0],
						[0.4, 6],
						[1, 9]
					],
					to: [
						[0, 1],
						[0.4, 9.4],
						[1, 10]
					],
					repeat: [10, 1.4],
					color: [
						[0, gold.heart],
						[0.3, gold.light],
						[1, slag.body]
					],
					erode: [
						[0, 0],
						[0.4, 0.05],
						[1, 1]
					]
				}
			},
			shock(gold, 10, 0.9),
			...after(0.12, shock({ ...glaze, heart: '#ffffff' }, 8.4, 0.9, { solid: true, broad: 0.25 })),
			ringWall('beams', gold, 2.2, 5, 1.6, { repeat: [5, 1], spin: 0.7 }),
			fireRing(gold, 1.7, 1.8, 1.2),
			shaft(gold, 1.8, 10, 1.1),
			rising(gold, 8.5, 90, 2.4, 0.3),
			lit(gold.body, 2, 14, 1.4),
			{ shake: { strength: 0.3, time: 0.6 } }
		]
	},
	refired: {
		loop: true,
		parts: [
			footed('sigil_kiln', fade(gold.light, 0.7), 0.85),
			{
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'cylinder', radius: 0.55, height: 0.3 },
					direction: [0, 1, 0],
					rate: 7,
					lifetime: [0.6, 1.1],
					speed: [0.8, 1.8],
					size: [
						[0, 0],
						[0.3, 0.26],
						[1, 0]
					],
					color: [
						[0, gold.heart],
						[1, fade(gold.body, 0)]
					],
					local: true
				}
			}
		]
	}
} satisfies Record<string, FxDef>

// ---- Fusewick

/** A bang of his: a star, a ball of fire that turns to smoke, wrappings, sparks that crackle after it */
const bang = (size: number): FxPart[] => [
	flare(powder, 3 * size, 0.13),
	...raised(0.7 * size, ...fireball(2.9 * size)),
	shock(powder, 2.1 * size, 0.35),
	cloud('#6a5e58', Math.round(4 * size), 1.5 * size, 3.6 * size, 1.3),
	sparks(powder, { count: Math.round(22 * size), speed: 10 * size, size: 0.17, life: 0.7 })
]
const crackle = (wide: number, count: number, at: number): FxPart => ({
	at,
	offset: [0, 0.9, 0],
	particles: {
		...own('burst'),
		shape: { type: 'sphere', radius: wide },
		bursts: [0, 0.07, 0.15, 0.26].map((t) => ({ at: t, count: Math.ceil(count / 4) })),
		lifetime: [0.07, 0.13],
		speed: 0,
		angle: [0, 6.28],
		size: [0.3, 0.7],
		color: [
			[0, '#ffffff'],
			[1, powder.light]
		],
		alpha: 1
	}
})
const papers = (count: number, speed: number, high = 0.6): FxPart[] =>
	drifting('confetti', PAPERS, count, 0.26, { high, speed, wide: 0.3, life: 2.2 })
const fuse = (high: number, much = 1): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...shared('spark', 'spark'),
		rate: 46 * much,
		lifetime: [0.12, 0.3 * much],
		speed: [0.8, 2.6 * much],
		direction: [
			[-1, 0, -1],
			[1, 1, 1]
		],
		size: [
			[0, 0.2 * much],
			[1, 0]
		],
		color: [
			[0, '#ffffff'],
			[0.4, powder.light],
			[1, fade(powder.body, 0)]
		]
	}
})

/** How far a keg reaches as it goes off, and how long it takes to be ready to (`heroes.ts`: `kegburst`, `powderkeg`) */
const KEG_REACH = 2
const KEG_ARMS = 0.7

const fusewick = {
	'fuse-lit': { parts: [{ for: (p) => p.time, ...fuse(0) }, kindled(powder, 0.9)] },
	'crate-lit': {
		parts: [
			{ for: (p) => p.time, ...fuse(0.4) },
			{ for: (p) => p.time, ...clouding('#8a7c74', 22, 1, 1.2, 0.9) }
		]
	},
	// (where they will come down)
	'marks-of-it': {
		parts: [
			{
				for: (p) => p.time + 1,
				band: {
					shape: 'along',
					...own('sigil_kiln'),
					ground: true,
					from: [
						[0, -5],
						[0.2, -4.1],
						[1, -4]
					],
					to: [
						[0, 5],
						[0.2, 4.1],
						[1, 4]
					],
					width: [
						[0, 10],
						[0.2, 8.2],
						[1, 8]
					],
					color: powder.deep,
					spin: 0.6,
					alpha: [
						[0, 0],
						[0.2, 0.9],
						[0.8, 0.8],
						[1, 0]
					]
				}
			}
		]
	},
	'keg-flies': {
		loop: true,
		parts: [
			{ model: { src: 'folk/keg_shot.glb', turn: 0, tumble: 11, scale: [[0, 1.3]] } },
			fuse(0.2, 1.6),
			ribbon(powder.light, 0.34, 0.4),
			clouding('#8a7c74', 34, 0.95, 0.4, 1.1)
		]
	},
	// it comes apart into three, and they roll to where they lie
	'kegs-land': {
		parts: [
			cloud(['#b09a84', '#6a5e58'], 10, 1.2, 4, 1),
			shock({ ...powder, light: '#e8d0b0' }, 2.2, 0.4),
			sparks(powder, { count: 30, speed: 8, size: 0.18 }),
			...breaking('splinter', ['#8a3a2c', '#d8a23a'], 8, 0.3, { speed: 5, high: 0.3 }),
			{ shake: 0.12 }
		]
	},
	// a keg set down: its fuse hisses, smoke rolls off it, and the ground is scorched as far as it will reach. The ring draws
	// in while the keg is not yet ready to go (`arm`), and lies there from then on: who steps in is warned
	'fuse-burns': {
		loop: true,
		parts: [
			fuse(1.05, 2.3),
			{
				offset: [0, 1.05, 0],
				particles: { ...own('burst'), rate: 9, lifetime: [0.05, 0.1], speed: 0, angle: ANY_WAY, size: [0.6, 1], color: hot(powder.light) }
			},
			{ ...clouding(['#c8bab0', '#6e625c'], 15, 1, 0.5, 1.7, { gravity: -0.8, wind: 0.9 }), offset: [0, 1.1, 0] },
			pooled('#2a120a30', KEG_REACH, { spin: 0 }),
			{
				for: KEG_ARMS,
				band: {
					...own('shockwave'),
					ground: true,
					from: [KEG_REACH * 1.5, KEG_REACH * 0.78],
					to: [KEG_REACH * 1.8, KEG_REACH],
					repeat: [4, 1],
					spin: 1.4,
					color: [slag.body, hot(slag.light)],
					alpha: [
						[0, 0],
						[0.3, 1],
						[1, 1]
					]
				}
			},
			{ at: KEG_ARMS, ...edge(hot(slag.light), KEG_REACH, { spin: 0.5, fadeIn: 0, from: KEG_REACH * 0.8 }) },
			{ at: KEG_ARMS, ...edge(slag.body, KEG_REACH * 0.92, { spin: -0.9, alpha: 0.8 }) }
		]
	},
	kegburst: {
		parts: [
			...bang(1.35),
			...cracked(1.8, 5, slag),
			...papers(20, 7),
			...breaking('splinter', ['#8a3a2c', '#5a2018', '#d8a23a'], 18, 0.42, { speed: 9, high: 0.3 }),
			crackle(1.5, 14, 0.12),
			reach(powder.light, 2, 0.5),
			lit(powder.body, 1.6, 7, 0.35),
			{ shake: 0.3 }
		]
	},
	rockethop: {
		parts: [
			...bang(1.5),
			shaft(powder, 1.5, 4.4, 0.4),
			...cracked(2, 5, slag),
			...papers(24, 8),
			crackle(1.9, 16, 0.1),
			reach(powder.light, 2.4, 0.5),
			lit(powder.body, 1.8, 8, 0.4),
			{ shake: 0.3 }
		]
	},
	'rocket-under': {
		length: 0.6,
		parts: [
			fuse(0.1),
			ribbon(powder.light, 0.5, 0.5),
			flames(powder, 0.2, 0, 0.9, 0.35, { bursts: undefined, rate: 50, direction: [0, -1, 0] }),
			clouding('#a89c94', 34, 1.1, 0.5, 1.2)
		]
	},
	'rocket-flies': {
		loop: true,
		parts: [
			{ model: { src: 'folk/rocket_flight.glb', turn: 0, scale: 1.15 } },
			tail(powder, 2, 0.75),
			clouding('#9a8e88', 22, 0.75, 0.3, 1),
			{
				particles: {
					...shared('spark', 'spark'),
					rate: 30,
					lifetime: [0.2, 0.5],
					speed: [0.3, 1.4],
					gravity: 3,
					size: [
						[0, 0.16],
						[1, 0]
					],
					color: [
						[0, '#ffffff'],
						[0.4, powder.light],
						[1, fade(powder.deep, 0)]
					]
				}
			}
		]
	},
	'rocket-lands': {
		parts: [
			...bang(1.05),
			...PAPERS.slice(0, 3).map((color, i): FxPart => ({
				at: 0.04 * i,
				offset: [0, 0.5, 0],
				particles: {
					...shared('spark', 'spark'),
					shape: { type: 'hemisphere', radius: 0.2 },
					bursts: [{ at: 0, count: 14 }],
					lifetime: [0.5, 1.1],
					speed: [6, 13],
					drag: 0.5,
					gravity: 5,
					billboard: 'stretched',
					stretch: [2, 5],
					size: [
						[0, 0.38],
						[1, 0.06]
					],
					color: [
						[0, '#ffffff'],
						[0.2, hot(color)],
						[1, hot(color)]
					],
					blend: 'alpha'
				}
			})),
			...drifting('confetti', PAPERS.slice(0, 2), 8, 0.26, { high: 0.6, speed: 6, wide: 0.3, life: 2 }),
			stained('#1c1210e0', 1.7, 8),
			lit(powder.body, 1.1, 6, 0.25),
			{ shake: 0.16 }
		]
	}
} satisfies Record<string, FxDef>

const units = {
	'slag-gathers': { parts: [gather(slag, 1, 44), kindled(slag, 1.1)] },
	'mend-slag': {
		parts: [
			...raised(0.9, sparks(steel, { count: 34, speed: 7, size: 0.18 }), flare(slag, 2.2, 0.13)),
			skin('goldseams', slag.light, {
				from: 0.66,
				to: 0.55,
				alpha: [
					[0, 1],
					[1, 0]
				]
			}),
			stamp('sigil_kiln', [slag.light, slag.body], 1.8, 1.3),
			shock(slag, 2, 0.45),
			fireRing(slag, 1.15, 1.1, 0.7),
			rising(slag, 0.8, 20, 1.3, 0.24),
			lit(slag.body, 0.8, 4, 0.5)
		].map((part) => ('band' in part && !('for' in part) ? { ...part, for: 0.8 } : part))
	},
	'cinder-land': {
		parts: [
			flare(slag, 2.8, 0.14),
			shock(slag, 2.4, 0.4),
			fireRing(slag, 2, 1.1, 0.6),
			flames(slag, 1.5, 14, 1, 0.6),
			cinders(slag, 22, 8),
			...cracked(1.8, 6, slag),
			cloud(SOOT, 6, 1.3, 3, 1.2),
			lit(slag.body, 1.3, 6, 0.4),
			{ shake: 0.2 }
		]
	},
	glazeguard: {
		parts: [
			...raised(1, flare(gold, 2.2, 0.13)),
			// (a wall of ware set up before him, all the way round)
			{
				for: 0.8,
				band: {
					...own('porcelain'),
					from: 1.2,
					to: 1.3,
					rise: [
						[0, 0.2],
						[0.3, 1.9],
						[1, 1.6]
					],
					repeat: [6, 1],
					color: '#ffffff88',
					spin: [
						[0, 5],
						[0.4, 0.5],
						[1, 0]
					],
					erode: [
						[0, 0],
						[0.6, 0],
						[1, 1]
					],
					rim: gold.light
				}
			},
			shock(gold, 2, 0.4),
			sparks(gold, { count: 18, speed: 5, size: 0.14 }),
			lit(gold.body, 0.9, 5, 0.5)
		]
	},
	// the heat they fight themselves into: a low fire round their feet, faint, since a whole army wears it at once
	heated: {
		loop: true,
		parts: [{ band: { ...burningUp(slag), from: 0.5, to: 0.56, rise: 0.2, repeat: [3, 1], spin: 0.8, alpha: 0.4, fadeIn: 0.3, fade: 0.4 } }]
	},
	glazed: {
		loop: true,
		parts: [
			{
				band: {
					...own('porcelain'),
					from: 0.8,
					to: 0.72,
					rise: 1.5,
					repeat: [4, 1],
					color: '#ffffff4c',
					spin: 0.5,
					fadeIn: 0.2,
					fade: 0.2
				}
			}
		]
	},
	'sun-marked': {
		parts: [
			{
				for: (p) => p.time + 0.7,
				band: {
					shape: 'along',
					...own('sigil_kiln'),
					ground: true,
					from: [
						[0, -3.6],
						[0.25, -2.9],
						[1, -2.8]
					],
					to: [
						[0, 3.6],
						[0.25, 2.9],
						[1, 2.8]
					],
					width: [
						[0, 7.2],
						[0.25, 5.8],
						[1, 5.6]
					],
					spin: 0.9,
					color: [
						[0, slag.body],
						[1, slag.heart]
					],
					alpha: [
						[0, 0],
						[0.3, 0.8],
						[1, 1]
					]
				}
			},
			{ for: (p) => p.time + 0.7, ...rising(slag, 2.6, 30, 1.1) }
		]
	},
	sunfall: {
		parts: [
			flare(slag, 5, 0.16),
			shaft(slag, 3.6, 12, 0.6),
			ringWall('beams', slag, 2.7, 6, 0.55, { repeat: [6, 1], spin: 0.8, alpha: 0.6 }),
			shock(slag, 3.4, 0.45),
			fireRing(slag, 2.7, 1.7, 0.7),
			thing('fx_rocks', 1.7, 2.4, { fade: 0.8 }),
			...cracked(2.8, 7, slag),
			flames(slag, 2.2, 22, 1.4, 0.9),
			cinders(slag, 40, 11, 1),
			...after(0.1, cloud(SOOT, 9, 1.9, 4.6, 1.6)),
			lit(slag.body, 2.2, 11, 0.7),
			{ shake: 0.4 }
		]
	}
} satisfies Record<string, FxDef>

export const coldforgeEffects = { ...cinderhart, ...glazemother, ...fusewick, ...units } satisfies Record<string, FxDef>

const EMBER = '#ff9a4a'
const GOLD = gold.light
const BANG = '#ff8a6a'
export const coldforgeSpells: Record<string, AbilityLook> = {
	heartfire: spell(EMBER, 'Melee_2H_Attack_Spin', { winds: 'ember-opens', cast: 'heartfire', on: 'caster' }),
	cinderleap: spell(
		EMBER,
		CHOP,
		{ winds: 'wings-open', strike: 'cinderleap' },
		{ ...lasting('ground-alight'), fx: 'burning-leap' satisfies EffectName }
	),
	phoenixfire: spell(EMBER, ULTIMATE, { winds: 'ember-opens', hands: 'fire-in-hand', stirs: 'fire-drawn', cast: 'phoenixfire', on: 'caster' }),
	secondskin: spell(glaze.light, 'Melee_1H_Attack_Chop', { winds: 'glaze-gathers', cast: 'secondskin', on: 'target' }),
	firewall: spell(EMBER, 'Melee_2H_Attack_Slice', { winds: 'slag-gathers', omen: 'bricks-stir', cast: 'firewall' }, lasting('wall-burns')),
	secondfiring: spell(
		GOLD,
		ULTIMATE,
		{ winds: 'glaze-gathers', hands: 'gold-in-hand', stirs: 'kiln-draws', cast: 'secondfiring', on: 'caster' },
		BLESSING
	),
	kegtoss: spell(BANG, CHOP, { winds: 'fuse-lit', flies: 'keg-flies', strike: 'kegs-land' }),
	kegburst: spell(BANG, undefined, { cast: 'kegburst' }),
	rockethop: spell(BANG, 'Melee_2H_Attack_Chop', { winds: 'fuse-lit', cast: 'rockethop', on: 'caster' }, { fx: 'rocket-under' satisfies EffectName }),
	grandfinale: spell(BANG, ULTIMATE, { winds: 'crate-lit', omen: 'marks-of-it', flies: 'rocket-flies', offBody: true, strike: 'rocket-lands' }),
	rekiln: spell(EMBER, 'Hammering', { winds: 'slag-gathers', cast: 'mend-slag', on: 'target' }),
	cinderlob: spell(EMBER, RAISE, { winds: 'slag-gathers', flies: 'orb-breath', strike: 'cinder-land' }),
	glazeguard: spell(GOLD, 'Melee_Blocking', { cast: 'glazeguard', on: 'caster' }),
	sunfall: spell(EMBER, RAISE, { winds: 'slag-gathers', omen: 'sun-marked', strike: 'sunfall' }),
	heated: wears(slag.body, 'heated'),
	aflame: wears(slag.body, 'aflame'),
	risen: wears(slag.body, 'risen'),
	reskinned: wears(glaze.light, 'glass-on', 'glass-off'),
	refired: wears(GOLD, 'refired'),
	burning: wears(slag.body, 'burning'),
	glazed: wears(GOLD, 'glazed')
}
