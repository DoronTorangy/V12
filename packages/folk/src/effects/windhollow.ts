/**
 * The Windhollow's: the sky and the plain. Stormshepherd's is wool-cloud and branching lightning; Skyquiver's is feathers,
 * kites and lines of wind; Herdfather's is dust, hooves and the rings of a horn
 */
import type { AbilityLook, FxBand, FxCurve, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { storm } from './elements'
import {
	ANY_WAY,
	after,
	bolt,
	breaking,
	burningUp,
	cloud,
	clouding,
	cracked,
	crescent,
	drifting,
	edge,
	fade,
	flare,
	footed,
	gather,
	gust,
	hot,
	inHand,
	kindled,
	lightning,
	lit,
	own,
	type Palette,
	pooled,
	raised,
	reach,
	ribbon,
	rising,
	shaft,
	shared,
	shock,
	sign,
	sparks,
	stained,
	stamp,
	tail
} from './parts'
import type { EffectName } from './index'
import { BLESSING, CHOP, lasting, RAISE, spell, ULTIMATE, wears } from './style'

const wind: Palette = { deep: '#3f8f8a', body: '#7fd8c8', light: '#d8fff2', heart: '#ffffff' }
const horn: Palette = { deep: '#a85a18', body: '#f0983a', light: '#ffd890', heart: '#fffbea' }
/** The herds that were: light blue, with the storm in them */
const spirit: Palette = { deep: '#2a5aa8', body: '#5ab4f0', light: '#c8f0ff', heart: '#ffffff' }
const DUST = '#d2b888'
const FEATHERS = ['#f4ecd8', '#7fc8c0', '#e8a05a']
const WOOL = ['#8fa2c0', '#5c6c8c']

/** Tufts of wool-cloud: torn and curling, dark underneath, seen through */
const wool = (count: number, size: number, speed: number, time = 1.4, more: Partial<ParticleDef> = {}): FxPart =>
	cloud(
		[
			[0, '#dce8f8', WOOL[0]],
			[0.5, WOOL[0], WOOL[1]],
			[1, WOOL[1]]
		],
		count,
		size,
		speed,
		time,
		{ ...own('wool'), ...more }
	)
/** How high a storm hangs: over everybody's head and the bar over it */
const ALOFT = 4.6
/**
 * A storm's cloud over who is in it: two torn sheets, a dark one under a pale one, each turning at its own pace. Thin, and
 * thinnest in the middle: who fights under it is seen through it, for where both are thickest they cover a third together
 */
const veil = (from: FxCurve, to: FxCurve, { gathers, ...more }: Partial<FxBand> & { gathers?: boolean } = {}): FxPart[] =>
	[
		{ high: ALOFT - 0.5, spin: 0.34, turn: 1, color: '#242e48', alpha: 0.25 },
		{ high: ALOFT, spin: 0.2, turn: 0, color: '#c4d2e8', alpha: 0.18 }
	].map(({ high, alpha, ...sheet }) => ({
		offset: [0, high, 0],
		band: { ...own('stormveil'), from, to, repeat: [3, 1], alpha: gathers ? [0, alpha] : alpha, ...sheet, ...more }
	}))
/** What the earth keeps of a strike: its branches burnt in, and light running out along them */
const earthed = (radius: number): FxPart[] => [...cracked(radius, 5, storm), stained('#141a28a0', radius * 0.8, 5)]

/** The storm that comes to whoever calls it: small, dark, over the head of the caller, dust drawn up into it and lit from within; it is gone with the spell */
const answers = (high: number): FxPart[] => [
	{
		for: (p) => p.time,
		offset: [0, high, 0],
		particles: {
			...own('wool'),
			shape: { type: 'ring', radius: 0.75 },
			rate: 28,
			lifetime: [0.8, 1.2],
			speed: [-0.7, -0.3],
			angle: ANY_WAY,
			rotation: [-0.9, 0.9],
			size: [
				[0, 0.7],
				[0.4, 1.5],
				[1, 1.9]
			],
			color: [
				[0, '#a89e90', '#8d92a3'],
				[1, '#585b6c', '#6a6058']
			],
			alpha: [
				[0, 0],
				[0.12, 0.9],
				[0.7, 0.75],
				[1, 0]
			],
			blend: 'alpha',
			local: true
		}
	},
	{
		for: (p) => p.time,
		offset: [0, high - 0.1, 0],
		particles: {
			...own('lightning'),
			flipbook: { columns: 2, rows: 2, fps: 0, random: true },
			shape: { type: 'ring', radius: 0.5 },
			rate: 7,
			lifetime: [0.07, 0.13],
			speed: 0,
			angle: ANY_WAY,
			size: [0.9, 1.5],
			color: hot(storm.light, 1.6),
			alpha: [1, 0],
			blend: 'alpha',
			local: true
		}
	},
	{
		for: (p) => p.time,
		offset: [0, high - 1.5, 0],
		particles: {
			texture: 'dot',
			shape: { type: 'ring', radius: 1.3 },
			direction: [0, 1, 0],
			rate: 34,
			lifetime: [0.35, 0.6],
			speed: [1.6, 2.8],
			billboard: 'stretched',
			stretch: [2, 4],
			size: [0.05, 0.09],
			color: DUST,
			alpha: [0.7, 0],
			blend: 'alpha',
			local: true
		}
	}
]

const stormshepherd = {
	'storm-in-hand': inHand(storm),
	'storm-gathers': {
		parts: [
			...answers(1.15),
			gather(storm, 1.2, 46),
			kindled(storm, 1.3),
			{
				for: (p) => p.time,
				band: {
					shape: 'along',
					facing: 'camera',
					...own('lightning'),
					flipbook: { columns: 2, rows: 2, fps: 20, loop: true },
					from: -0.7,
					to: 0.7,
					width: 0.8,
					color: storm.light
				}
			}
		]
	},
	// the bolt between one and the next: it hangs for a moment and breaks up
	'bolt-leaps': {
		length: 0.34,
		parts: [
			...bolt(storm, 1.9, 0.34, { toward: true, bulge: 0.35 }),
			{
				for: 0.2,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					texture: 'soft',
					repeat: [0.5, 1],
					width: [0.9, 0.2],
					bulge: 0.35,
					color: storm.body,
					alpha: [0.8, 0]
				}
			}
		]
	},
	'bolt-goes-in': {
		parts: [
			...raised(1, flare(storm, 3, 0.16), sparks(storm, { count: 18, speed: 9, size: 0.17 })),
			stamp(
				'molten',
				[
					[0, '#ffffff'],
					[0.4, storm.light],
					[1, storm.body]
				],
				0.9,
				0.5
			),
			lit(storm.body, 1, 5, 0.2)
		]
	},
	// the cloud is there before the bolt
	'cloud-comes': {
		parts: [
			{
				for: (p) => p.time,
				...wool(9, 2.6, -1.5, 1.6, {
					shape: { type: 'ring', radius: 1.8 },
					alpha: [
						[0, 0],
						[0.2, 0.9],
						[0.7, 0.8],
						[1, 0]
					]
				}),
				offset: [0, 5, 0]
			},
			{
				for: (p) => p.time,
				band: {
					...own('lightning'),
					ground: true,
					from: [2.4, 0.2],
					to: [3, 1],
					repeat: [3, 1],
					spin: 2,
					color: storm.body,
					alpha: [
						[0, 0],
						[0.5, 0.8],
						[1, 1]
					]
				}
			}
		]
	},
	skybreak: {
		parts: [
			...raised(4.8, wool(8, 2.6, 2, 1.1, { shape: { type: 'ring', radius: 1.2 } })),
			...lightning(storm, 9, 3.4, 0.34),
			...after(0.09, ...lightning(storm, 8, 2.4, 0.24)).map((part): FxPart => ({ ...part, offset: [1.4, 0, 0.6] })),
			...after(0.16, ...lightning(storm, 8, 2.4, 0.24)).map((part): FxPart => ({ ...part, offset: [-1.2, 0, -0.9] })),
			flare(storm, 4.6, 0.15),
			shock(storm, 3.2, 0.45),
			...earthed(2.7),
			...after(0.05, shock({ deep: DUST, body: DUST, light: '#efe2c4', heart: '#ffffff' }, 3.3, 0.7, { solid: true })),
			sparks(storm, { count: 40, speed: 13, size: 0.17, wide: 0.8 }),
			cloud(DUST, 7, 1.5, 4, 1.2),
			reach(storm.light, 2.8, 0.8),
			lit('#cfe8ff', 2.4, 12, 0.4),
			{ shake: 0.4 }
		]
	},
	'herds-clouds': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('wind'),
					ground: true,
					from: [9, 1],
					to: [10, 2.6],
					repeat: [6, 2],
					spin: 1.6,
					color: '#e8f2ff',
					alpha: [
						[0, 0],
						[0.3, 0.8],
						[1, 0.9]
					]
				}
			},
			// (the cloud is drawn in from round about, and is over him as it breaks)
			...veil([5, 1.5], [13, 8.4], { gathers: true }).map((part): FxPart => ({ ...part, for: (p) => p.time })),
			{ shake: { strength: 0.15, time: 1 } }
		]
	},
	'tempest-comes': {
		parts: [
			...lightning(storm, 11, 4.4, 0.4),
			flare(storm, 6, 0.16),
			shock(storm, 8, 0.7),
			...after(0.08, shock({ deep: DUST, body: DUST, light: '#efe2c4', heart: '#ffffff' }, 8, 1, { solid: true, broad: 0.3 })),
			...earthed(3.6),
			sparks(storm, { count: 50, speed: 16, size: 0.2, wide: 1 }),
			lit('#cfe8ff', 2.4, 16, 0.7),
			{ shake: { strength: 0.5, time: 0.6 } }
		]
	},
	tempest: {
		loop: true,
		parts: [
			edge(storm.body, 8, { spin: 0.3 }),
			// (what goes round with it, low and flat, and its cloud over their heads)
			{
				band: { ...own('wind'), ground: true, from: 1.5, to: 7.8, repeat: [4, 2], spin: 1.3, color: '#dcecff', alpha: 0.55, fadeIn: 0.4, fade: 0.8 }
			},
			{ band: { ...own('wind'), from: 7.4, to: 6.6, rise: 3.6, repeat: [6, 1], spin: 1.9, color: '#cfe4ff', alpha: 0.5, fadeIn: 0.4, fade: 0.8 } },
			...veil(1.5, 8.4, { fadeIn: 0.15, fade: 0.9 }),
			// a bolt now here, now there
			...[0, 1, 2].map((i): FxPart => ({
				orbit: { radius: [[0, 2.2 + i * 2]], turns: 0.31 + i * 0.17, phase: i / 3 },
				offset: [0, 2.7, 0],
				particles: {
					...own('lightning'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
					rate: 2.3,
					lifetime: [0.12, 0.24],
					speed: 0,
					angle: Math.PI / 2,
					size: 5.6,
					// (laid over: added to grass it would be lime)
					blend: 'alpha',
					color: [
						[0, hot('#ffffff', 2)],
						[0.6, hot(storm.light, 2)],
						[1, storm.body]
					],
					alpha: [
						[0, 1],
						[0.4, 0.5],
						[0.6, 1],
						[0.85, 0.9],
						[1, 0]
					]
				}
			})),
			// (and the cloud it comes out of lit from within, as long as it stands)
			...[0, 1, 2].map((i): FxPart => ({
				orbit: { radius: [[0, 2.2 + i * 2]], turns: 0.31 + i * 0.17, phase: i / 3 },
				offset: [0, ALOFT - 0.3, 0],
				particles: {
					...own('wool'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
					rate: 2.3,
					lifetime: [0.16, 0.28],
					speed: 0,
					angle: ANY_WAY,
					size: [4.4, 5.4],
					color: [hot('#ffffff'), hot(storm.light)],
					alpha: [0.9, 0],
					blend: 'alpha'
				}
			})),
			...[0, 1, 2].map((i): FxPart => ({
				orbit: { radius: [[0, 2.2 + i * 2]], turns: 0.31 + i * 0.17, phase: i / 3 },
				offset: [0, 0.15, 0],
				particles: {
					...own('burst'),
					rate: 2.3,
					lifetime: 0.14,
					speed: 0,
					angle: [0, 6.28],
					size: [1.2, 1.8],
					color: storm.light,
					alpha: 1,
					blend: 'alpha'
				}
			})),
			{
				offset: [0, 5, 0],
				particles: {
					texture: 'dot',
					shape: { type: 'cylinder', radius: 7.4, height: 0.4 },
					direction: [0.12, -1, 0],
					rate: 230,
					lifetime: 0.5,
					speed: [9, 11],
					billboard: 'stretched',
					stretch: [6, 9],
					size: 0.07,
					color: '#d8ecff',
					alpha: 0.6,
					blend: 'alpha',
					local: true
				}
			},
			{ light: { color: '#cfe4ff', intensity: 0.8, range: 10, fade: 0.5, flicker: { amount: 0.6, speed: 2 } } }
		]
	}
} satisfies Record<string, FxDef>

// ---- Skyquiver

/** Lines of wind that pass a hand or an arrow */
const passing = (long: number, wide: number): FxPart => ({
	band: {
		shape: 'along',
		facing: 'camera',
		...own('wind'),
		from: -long,
		to: long * 0.25,
		width: wide,
		scroll: [2.6, 0],
		color: wind.light,
		alpha: 0.75,
		ends: [0.5, 0.1]
	}
})
const plumes = (count: number, speed: number, high = 0.8, wide = 0.5, life = 2.6): FxPart[] =>
	drifting('plume', FEATHERS, count, 0.3, { high, speed, wide, life })
const kite = (turns: number, radius: number, high: number, phase: number, size = 1): FxPart => ({
	orbit: {
		radius: [
			[0, 0.3],
			[0.3, radius],
			[1, radius * 1.1]
		],
		turns,
		phase,
		height: [
			[0, 0.3],
			[1, high]
		]
	},
	particles: {
		...own('kite'),
		rate: 26,
		lifetime: 0.06,
		speed: 0,
		size,
		color: '#ffffff',
		angle: [-0.1, 0.1],
		alpha: 1,
		blend: 'alpha',
		lit: true,
		local: true
	}
})

const skyquiver = {
	'string-drawn': { parts: [gather(wind, 1.1, 40, 0.13), kindled(wind, 0.9)] },
	'arrow-flies': {
		loop: true,
		parts: [{ model: { src: 'folk/arrow_flight.glb', turn: 0, scale: 1.2 } }, tail(wind, 2.2, 0.5), passing(1.5, 0.6), ribbon(wind.light, 0.12, 0.24)]
	},
	'arrows-fan': {
		parts: [
			{ ...crescent(wind, 2.4, { arc: 1.5, time: 0.3, broad: 0.6 }), offset: [0, 1.1, 0] },
			{
				for: 0.45,
				offset: [0, 0.05, 0],
				band: {
					...own('wind'),
					ground: true,
					from: [0.4, 6],
					to: [1.6, 9.5],
					arc: 1.15,
					repeat: [2, 1],
					color: wind.light,
					alpha: [
						[0, 0.9],
						[1, 0]
					]
				}
			},
			...plumes(12, 5, 1.1)
		]
	},
	'arrow-goes-in': { parts: [flare(wind, 1.2, 0.1), ...plumes(3, 2.4, 0, 0.1, 1.2), sparks(storm, { count: 7, speed: 6, size: 0.12 })] },
	'wind-turns': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('wind'),
					ground: true,
					from: [2.6, 0.3],
					to: [3, 1.6],
					repeat: [3, 1],
					spin: 6,
					color: wind.light,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 1]
					]
				}
			},
			{ for: (p) => p.time, ...clouding(DUST, 16, 0.6, 0.6, 0.6, { shape: { type: 'ring', radius: 1.6 } }) }
		]
	},
	updraft: {
		parts: [
			// a funnel of three, each going round faster and wider than the one under it
			gust(wind.light, 1.3, 1.6, 1.6, 9, { to: 1.7, from: 0.9 }),
			...raised(1.2, gust('#ffffff', 1.9, 1.8, 1.5, 7, { from: 1.4, to: 2.2 })),
			...raised(2.6, gust(wind.light, 2.5, 1.6, 1.4, 5.5, { from: 2, to: 2.7 })),
			{
				for: 1.4,
				band: {
					...own('wind'),
					ground: true,
					from: 0.2,
					to: 2.3,
					repeat: [3, 1],
					spin: 6,
					color: wind.light,
					alpha: [
						[0, 1],
						[0.7, 0.8],
						[1, 0]
					]
				}
			},
			reach(wind.body, 2.3, 1.5),
			kite(1.1, 1.7, 4.2, 0),
			kite(1.1, 1.7, 3.4, 0.5, 0.8),
			cloud(DUST, 9, 1.4, 3, 1.2),
			{
				for: 1.1,
				particles: {
					...own('plume'),
					fallback: 'dot',
					flipbook: { columns: 4, rows: 1, fps: 0, random: true },
					shape: { type: 'cylinder', radius: 1.7, height: 0.2 },
					direction: [0, 1, 0],
					rate: 26,
					lifetime: [0.7, 1.3],
					speed: [2, 5],
					noise: 2,
					size: [0.2, 0.36],
					angle: [0, 6.28],
					rotation: [-8, 8],
					color: ['#f4ecd8', '#7fc8c0'],
					alpha: [
						[0, 1],
						[0.7, 1],
						[1, 0]
					],
					blend: 'alpha',
					lit: true
				}
			}
		]
	},
	'wind-in-hand': inHand(wind, 0.7),
	'sky-drawn': { parts: [gather(wind, 2, 80, 0.2), kindled(wind, 1.6)] },
	'wind-lifts': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('wind'),
					from: [2.4, 0.7],
					to: [2.6, 0.9],
					rise: [0.3, 2.8],
					repeat: [3, 1],
					spin: 5,
					color: wind.light,
					alpha: [
						[0, 0],
						[0.3, 0.8],
						[1, 1]
					]
				}
			}
		]
	},
	'arrows-up': {
		parts: [
			...raised(1.6, flare(wind, 3, 0.14)),
			{
				offset: [0, 1.8, 0],
				particles: {
					...shared('spark', 'spark'),
					shape: { type: 'point' },
					direction: [
						[-0.14, 1, -0.14],
						[0.14, 1, 0.14]
					],
					bursts: [0, 0.06, 0.12].map((at) => ({ at, count: 14 })),
					lifetime: [0.4, 0.7],
					speed: [16, 24],
					billboard: 'stretched',
					stretch: [6, 10],
					size: 0.14,
					color: [
						[0, '#ffffff'],
						[1, wind.light]
					],
					alpha: [
						[0, 1],
						[1, 0]
					]
				}
			},
			shaft(wind, 1.2, 10, 0.5, { texture: 'folk/wind.png', repeat: [1, 1], scroll: [-3, 0] }),
			shock(wind, 3, 0.5, { solid: true }),
			...plumes(16, 6, 1.4)
		]
	},
	arrowfall: {
		loop: true,
		parts: [
			edge(horn.light, 4.6),
			...[0.3, 1.2, 2.2, 3.3].map((at, i): FxPart => ({
				at,
				model: { src: 'folk/arrow_bed.glb', turn: i * 1.35, scale: 0.72 + i * 0.1, fadeIn: 0.05, fade: 0.8 }
			})),
			// the arrows themselves, in a slant; each strike a puff and a glint
			{
				offset: [-1.1, 7, -0.35],
				particles: {
					...own('volley'),
					fallback: 'spark',
					shape: { type: 'cylinder', radius: 4, height: 0.5 },
					direction: [0.16, -1, 0.05],
					rate: 46,
					lifetime: 0.36,
					speed: [19, 20],
					billboard: 'stretched',
					stretch: 1.7,
					size: [1.9, 2.4],
					blend: 'alpha',
					color: '#fff4dc',
					alpha: 1
				}
			},
			clouding(DUST, 26, 0.85, 1.4, 0.6, { shape: { type: 'cylinder', radius: 4.2, height: 0.1 }, direction: [0, 1, 0] }),
			{
				offset: [0, 0.25, 0],
				particles: {
					...own('burst'),
					shape: { type: 'cylinder', radius: 4.2, height: 0.1 },
					rate: 30,
					lifetime: 0.09,
					speed: 0,
					angle: [0, 6.28],
					size: [0.35, 0.8],
					color: '#fff2c4',
					alpha: 1
				}
			},
			...[0, 0.5].map((phase): FxPart => ({
				orbit: { radius: 4.2, turns: 0.18, phase, height: 6.2, bob: 0.3 },
				particles: {
					...own('kite'),
					rate: 26,
					lifetime: 0.06,
					speed: 0,
					size: 1.6,
					color: '#ffffff',
					angle: [-0.1, 0.1],
					alpha: 1,
					blend: 'alpha',
					lit: true,
					local: true
				}
			})),
			{
				offset: [0, 4, 0],
				particles: {
					...own('plume'),
					fallback: 'dot',
					flipbook: { columns: 4, rows: 1, fps: 0, random: true },
					shape: { type: 'cylinder', radius: 4, height: 2 },
					direction: [0, -1, 0],
					rate: 7,
					lifetime: [1.4, 2.4],
					speed: [0.6, 1.4],
					noise: 0.9,
					size: [0.24, 0.34],
					angle: [0, 6.28],
					rotation: [-2, 2],
					color: ['#f4ecd8', '#7fc8c0'],
					alpha: [
						[0, 0],
						[0.2, 1],
						[0.8, 1],
						[1, 0]
					],
					blend: 'alpha',
					lit: true
				}
			}
		]
	}
} satisfies Record<string, FxDef>

// ---- Herdfather

/** Hoof prints beaten into the ground, a line of them ahead */
const prints = (long: number, wide: number): FxPart => ({
	for: 3,
	band: {
		shape: 'along',
		...own('hoof'),
		ground: true,
		from: 0.4,
		to: [
			[0, 0.6],
			[0.2, long],
			[1, long]
		],
		width: wide,
		every: 0.9,
		repeat: [1, Math.round(wide / 0.9)],
		color: '#ffffff90',
		alpha: [
			[0, 1],
			[0.6, 0.9],
			[1, 0]
		]
	}
})
/** A note of the horn: a ring in the air and on the ground at once, its signs carried out by it */
const sounded = (radius: number, at: number): FxPart[] =>
	after(at, shock(horn, radius, 0.7, { broad: 0.22 }), {
		offset: [0, 1.6, 0],
		for: 0.6,
		band: {
			...own('shockwave'),
			from: [0.4, radius * 0.7],
			to: [0.7, radius * 0.8],
			repeat: [6, 1],
			color: horn.light,
			alpha: [
				[0, 0.7],
				[1, 0]
			]
		}
	})
const notes = (count: number, speed: number, high = 1.8): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...own('horn_note'),
		flipbook: { columns: 2, rows: 1, upright: true, fps: 0, random: true },
		shape: { type: 'ring', radius: 0.6 },
		bursts: [
			{ at: 0, count },
			{ at: 0.18, count }
		],
		lifetime: [0.8, 1.3],
		speed: [speed * 0.5, speed],
		velocity: [
			[0, 1],
			[1, 0.2]
		],
		gravity: -0.8,
		size: [
			[0, 0.15],
			[0.2, 0.6],
			[1, 0.45]
		],
		angle: [-0.3, 0.3],
		color: [horn.light, horn.body],
		alpha: [
			[0, 1],
			[0.7, 1],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** A thing of theirs: wool, thrown */
const fleece = (count: number, speed: number, high = 0.8): FxPart[] =>
	drifting('scrap', ['#efe4cc', '#c8b492'], count, 0.24, { high, speed, life: 1.8 })

const herdfather = {
	'hooves-dig': {
		parts: [
			{
				for: (p) => p.time,
				...clouding(DUST, 30, 0.7, 1.4, 0.6, {
					shape: { type: 'cylinder', radius: 0.7, height: 0.1 },
					direction: [
						[-0.4, 0.3, -1],
						[0.4, 0.8, -0.4]
					]
				})
			}
		]
	},
	antlertoss: {
		parts: [
			...raised(0.9, flare(horn, 2.6, 0.14)),
			// (up off the antlers and over his back: two horns of light, standing)
			...[0.32, -0.32].map((side, i): FxPart => ({
				...crescent(horn, 2.3, { arc: 2.9, roll: Math.PI / 2, tip: -0.5, turn: side, time: 0.42, broad: 0.35 }),
				at: i * 0.03,
				offset: [side * 1.4, 0.9, 0]
			})),
			shock({ deep: DUST, body: DUST, light: '#f0e0ba', heart: '#ffffff' }, 2, 0.5, { solid: true }),
			cloud(DUST, 7, 1.2, 3.4, 1),
			sparks(storm, {
				count: 14,
				speed: 8,
				size: 0.15,
				way: [
					[-0.3, 0.6, -1],
					[0.3, 1, 0.2]
				]
			}),
			...fleece(8, 4),
			lit(horn.body, 0.9, 5, 0.25),
			{ shake: 0.22 }
		]
	},
	'over-his-back': { length: 0.6, parts: raised(0.9, ribbon(horn.light, 0.8, 0.35, 0.7), clouding(DUST, 18, 0.8, 0.4, 0.7)) },
	tossed: { loop: true, parts: [{ ...clouding(DUST, 9, 0.6, 0.4, 0.6), offset: [0, 0.6, 0] }, sign('sign_star', '#ffd27a', 0.42)] },
	'breath-drawn': {
		parts: [
			{
				for: (p) => p.time,
				band: {
					...own('wind'),
					from: [2.2, 0.3],
					to: [2.6, 0.5],
					rise: [0.6, 1.8],
					repeat: [3, 1],
					spin: 3,
					color: horn.light,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 0.9]
					]
				}
			}
		]
	},
	gatherhorn: {
		parts: [
			...raised(1.8, flare(horn, 2.4, 0.15)),
			...sounded(9, 0),
			...sounded(7.4, 0.16),
			...sounded(5.6, 0.32),
			stamp(
				'sigil_wind',
				[
					[0, horn.heart],
					[0.3, horn.light],
					[1, horn.body]
				],
				2.4,
				1.4,
				{ spin: 0.6 }
			),
			notes(7, 6),
			cloud(DUST, 8, 1.4, 4, 1.2),
			rising(horn, 6, 30, 1.6),
			lit(horn.body, 1.2, 9, 0.7)
		]
	},
	mustered: {
		loop: true,
		parts: [
			footed('sigil_wind', fade(horn.light, 0.75), 0.9, { spin: 1.4 }),
			clouding(DUST, 6, 0.6, 0.5, 0.7, { shape: { type: 'cylinder', radius: 0.4, height: 0.1 }, direction: [0, 0.4, 0] })
		]
	},
	// the ground hears them before anybody sees them
	'ground-drums': {
		parts: [
			{ for: (p) => p.time, ...clouding(DUST, 60, 1.1, 1, 1, { shape: { type: 'cylinder', radius: 4.6, height: 0.1 }, direction: [0, 1, 0] }) },
			...[0, 0.24, 0.48, 0.7].map((at): FxPart => ({
				...shock({ deep: DUST, body: DUST, light: '#f0e0ba', heart: horn.light }, 4.6, 0.4, { solid: true, broad: 0.25 }),
				at
			})),
			{ shake: { strength: 0.35, time: 1.1 } }
		]
	},
	stampede: {
		parts: [
			...raised(1.6, flare(horn, 4, 0.16), shock(horn, 6, 0.7, { broad: 0.25 })),
			stamp(
				'sigil_wind',
				[
					[0, horn.heart],
					[0.3, horn.light],
					[1, spirit.body]
				],
				4.4,
				1.8,
				{ spin: 0.4 }
			),
			notes(8, 7, 2),
			cloud(DUST, 14, 2.3, 7, 1.8),
			prints(15, 9),
			lit(spirit.body, 1.6, 12, 1),
			{ shake: { strength: 0.6, time: 2 } }
		]
	},
	'spirit-ram': {
		loop: true,
		parts: [
			{ model: { src: 'folk/thunderram.glb', clip: 'Running_A', loop: true, turn: 0, scale: 1.25, fadeIn: 0.25, fade: 0.4 } },
			// its light over it, blown back; its breath ahead of it; lightning off its horns; the dust it raises
			{
				offset: [0, 1, 0],
				band: {
					shape: 'along',
					facing: 'up',
					...burningUp(spirit),
					from: -2.4,
					to: 0.7,
					width: 1.3,
					ends: [0.7, 0.15],
					alpha: 0.85,
					fadeIn: 0.2,
					fade: 0.3
				}
			},
			{ offset: [0, 0.9, 0], ...tail(spirit, 4, 2, { alpha: 0.6 }) },
			{
				offset: [0, 1.1, 1],
				band: {
					shape: 'along',
					facing: 'camera',
					...own('lightning'),
					flipbook: { columns: 2, rows: 2, fps: 12, loop: true },
					from: -0.8,
					to: 1,
					width: 0.7,
					color: storm.light,
					alpha: 0.9,
					fade: 0.1
				}
			},
			{ ...clouding(DUST, 20, 1.3, 1.6, 1.1, { shape: { type: 'sphere', radius: 0.4 } }), offset: [0, 0.1, -0.6] }
		]
	},
	'ram-hits': {
		parts: [
			...raised(0.9, flare(spirit, 2.6, 0.13), crescent(horn, 1.9, { arc: 2.4, roll: 0.5, time: 0.24 })),
			cloud(DUST, 5, 1.3, 4, 1),
			...breaking('shard', ['#8a7454', '#c8b088'], 8, 0.24, { high: 0.1, speed: 6 }),
			sparks(storm, { count: 12, speed: 9, size: 0.15 }),
			{ shake: 0.14 }
		]
	},
	trampled: { loop: true, parts: [sign('sign_star', '#ffd27a', 0.42, 1.2), clouding(DUST, 5, 0.6, 0.4, 0.7)] },
	updrawn: {
		loop: true,
		parts: [
			{
				offset: [0, -0.2, 0],
				band: { ...own('wind'), from: 0.5, to: 0.95, rise: 1.6, repeat: [2, 1], spin: 11, color: wind.light, fadeIn: 0.1, fade: 0.2 }
			}
		]
	}
} satisfies Record<string, FxDef>

/** The dust of a camp on the move, as `halls/windhollow.ts` has it */
const SAND: Palette = { deep: '#8a6a3c', body: '#c9a464', light: '#efdcb0', heart: '#fff6dc' }

const units = {
	// a drum struck three times, to be counted: a skin of light each, wider and wider, and the dust jumps to it
	quickbeat: {
		parts: [
			...[0, 0.3, 0.6].flatMap((at, i) =>
				after(
					at,
					shock(horn, 3.4 + i * 1.8, 0.5, { broad: 0.26, solid: true }),
					...raised(1.2, flare(horn, 2.6, 0.12)),
					cloud(DUST, 10 + i * 5, 0.75, 1, 0.7, {
						shape: { type: 'ring', radius: 1.5 + i * 1.7 },
						direction: [0, 1, 0],
						speed: [2.4, 4.6],
						gravity: 9
					}),
					stamp(
						'sigil_wind',
						[horn.heart, horn.light, horn.body].map((color, step): [number, string] => [step / 2, color]),
						1.3 + i * 0.6,
						0.5,
						{ spin: 2 }
					),
					lit(horn.body, 1, 7, 0.2),
					{ shake: 0.08 }
				)
			),
			notes(5, 4)
		]
	},
	// a running start: the wind lies behind them, and lets go with the blow
	charged: {
		loop: true,
		parts: [
			{
				offset: [0, 0.7, 0],
				band: {
					shape: 'along',
					facing: 'camera',
					...own('wind'),
					from: -1.7,
					to: 0.1,
					width: 1.1,
					scroll: [2.4, 0],
					color: horn.light,
					alpha: 0.7,
					ends: [0.6, 0.2],
					fadeIn: 0.2,
					fade: 0.2
				}
			}
		]
	},
	// the beat is in their feet: a light under them, and streaks after them as they go
	quickened: {
		loop: true,
		parts: [
			pooled(fade(horn.light, 0.5), 0.85, {
				alpha: [
					[0, 1],
					[1, 0.8]
				]
			}),
			footed('sigil_wind', fade(horn.light, 0.9), 0.8, { spin: 2.6 }),
			{
				offset: [0, 0.1, 0],
				band: { ...own('wind'), from: 0.75, to: 0.7, rise: 0.9, repeat: [2, 1], spin: 6, color: horn.light, alpha: 0.85, fadeIn: 0.2, fade: 0.3 }
			},
			...[-0.28, 0.28].map((side) => ({ offset: [side, 0.16, 0] as const, ...ribbon(horn.light, 0.3, 0.6, 0.9) })),
			clouding(DUST, 5, 0.4, 0.4, 0.6)
		]
	},
	// a camp coming down, or going up: the wind takes the hides, ropes lash round it and draw in
	'camp-whirls': {
		parts: [
			...[0, 1].map((i): FxPart => ({
				for: (p) => p.time,
				band: {
					...own('wind'),
					from: 2.5 - i * 0.7,
					to: 2.2 - i * 0.9,
					rise: 2.4 + i * 1.4,
					repeat: [3, 1],
					spin: 3.4 + i * 1.6,
					color: SAND.light,
					alpha: 0.8,
					fadeIn: 0.5,
					fade: 0.4
				}
			})),
			...[0, 1].map((i): FxPart => ({
				for: (p) => p.time,
				path: (age) => [0, 1.1 + Math.sin(age * 2.4 + i * Math.PI) * 0.7, 0],
				band: {
					...own('rope'),
					from: [2.7, 1.55],
					to: [2.72, 1.57],
					rise: 0.2,
					repeat: [34, 1],
					spin: i ? -3 : 4,
					color: '#d8b67c',
					lit: true,
					fadeIn: 0.3,
					fade: 0.3
				}
			})),
			...['#efe2c4', '#b8553a', '#d9a45c', '#efe2c4'].map((color, i): FxPart => ({
				for: (p) => p.time,
				orbit: { radius: [2.6, 1.7], turns: 0.55 + i * 0.09, phase: i / 4, height: [0.4 + i * 0.3, 2.6 - i * 0.4], bob: 0.5 },
				...ribbon(color, 0.5, 0.42, 1)
			})),
			{ for: (p) => p.time, ...clouding(SAND.light, 18, 1.5, 0.8, 1.2, { shape: { type: 'ring', radius: 2.1 } }) },
			{ for: (p) => p.time, ...footed('sigil_wind', fade(SAND.body, 0.7), 2.5, { spin: 0.8 }) }
		]
	},
	'camp-chosen': {
		parts: [
			{ for: (p) => p.time, ...edge(SAND.light, 2, { spin: 0.6 }) },
			{ for: (p) => p.time, ...pooled('#6a4a2450', 2) }
		]
	},
	// it is done: the dust is thrown out and settles, scraps of hide come down
	'camp-settles': {
		parts: [
			cloud([SAND.light, SAND.body], 20, 1.9, 6, 1.6),
			shock(SAND, 3.8, 0.6, { solid: true, broad: 0.3 }),
			gust(SAND.light, 2.4, 2.6, 0.7, 7),
			...drifting('scrap', ['#efe2c4', '#b8553a', '#d9a45c'], 15, 0.5, { speed: 5, high: 1.6, wide: 1.4 }),
			...breaking('splinter', ['#8a6238', '#c89a5a'], 10, 0.34, { speed: 6, wide: 1.2 }),
			{ shake: 0.16 }
		]
	},
	squall: {
		parts: [
			gust('#ffffff', 2.5, 1.4, 0.9, 10),
			...raised(0.6, gust(wind.light, 1.7, 1.8, 0.9, 13)),
			{
				for: 0.8,
				band: {
					...own('wind'),
					ground: true,
					from: [0.2, 1.4],
					to: [1, 2.6],
					repeat: [4, 1],
					spin: 8,
					color: wind.light,
					alpha: [
						[0, 1],
						[1, 0]
					]
				}
			},
			shock({ deep: DUST, body: DUST, light: '#f0e6c8', heart: '#ffffff' }, 2.9, 0.6, { solid: true }),
			reach(wind.body, 2.6, 0.7),
			...plumes(14, 6),
			cloud(DUST, 7, 1.3, 4.4, 1),
			{ shake: 0.12 }
		]
	},
	'wind-gathers': { parts: [gather(wind, 1, 40, 0.13), kindled(wind, 1)] }
} satisfies Record<string, FxDef>

export const windhollowEffects = { ...stormshepherd, ...skyquiver, ...herdfather, ...units } satisfies Record<string, FxDef>

const STORM = '#9adcff'
const WIND = wind.body
const HORN = horn.light
export const windhollowSpells: Record<string, AbilityLook> = {
	forklight: spell(STORM, RAISE, { winds: 'storm-gathers', hands: 'storm-in-hand', leaps: 'bolt-leaps', strike: 'bolt-goes-in' }),
	skybreak: spell(STORM, CHOP, { winds: 'storm-gathers', hands: 'storm-in-hand', omen: 'cloud-comes', cast: 'skybreak' }),
	tempest: spell(
		STORM,
		ULTIMATE,
		{ winds: 'storm-gathers', hands: 'storm-in-hand', stirs: 'herds-clouds', cast: 'tempest-comes', on: 'caster' },
		lasting('tempest')
	),
	fanquill: spell(WIND, 'Ranged_Bow_Release', {
		winds: 'string-drawn',
		cast: 'arrows-fan',
		on: 'caster',
		flies: 'arrow-flies',
		flat: 1.2,
		strike: 'arrow-goes-in'
	}),
	updraft: spell(WIND, 'Ranged_Bow_Release', { winds: 'string-drawn', omen: 'wind-turns', cast: 'updraft' }),
	arrowfall: spell(
		WIND,
		ULTIMATE,
		{ winds: 'sky-drawn', hands: 'wind-in-hand', stirs: 'wind-lifts', cast: 'arrows-up', on: 'caster' },
		lasting('arrowfall')
	),
	antlertoss: spell(
		HORN,
		'Melee_2H_Attack_Chop',
		{ stirs: 'hooves-dig', cast: 'antlertoss', on: 'target' },
		{ fx: 'over-his-back' satisfies EffectName }
	),
	gatherhorn: spell(HORN, 'Cheer', { stirs: 'breath-drawn', cast: 'gatherhorn', on: 'caster' }, BLESSING),
	stampede: spell(HORN, ULTIMATE, {
		stirs: 'ground-drums',
		cast: 'stampede',
		on: 'caster',
		flies: 'spirit-ram',
		offBody: true,
		flat: 0,
		strike: 'ram-hits'
	}),
	packup: spell(SAND.body, undefined, { stirs: 'camp-whirls', cast: 'camp-settles' }),
	pitch: spell(SAND.body, undefined, { stirs: 'camp-whirls', omen: 'camp-chosen', cast: 'camp-settles' }),
	quickbeat: spell(HORN, RAISE, { cast: 'quickbeat', on: 'caster' }, BLESSING),
	squall: spell(WIND, RAISE, { winds: 'wind-gathers', omen: 'wind-turns', cast: 'squall' }),
	charged: wears(HORN, 'charged'),
	mustered: wears(HORN, 'mustered'),
	tossed: wears(HORN, 'tossed'),
	trampled: wears(HORN, 'trampled'),
	updrawn: wears(WIND, 'updrawn'),
	quickened: wears(HORN, 'quickened')
}
