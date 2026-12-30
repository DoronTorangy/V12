/**
 * The Dreadmarrow's: black smoke with something in it that looks at you. Amber is what is alive in them (eyes, throats, what is born), the pale cold
 * fire is what the dead get up by, and both lie on smoke that is darker than any ground, so they are read on black land and on green alike.
 * Skarneth's are written in signs, Mother Rend's are flesh, Aldrec's come up out of a harbour
 */
import type { AbilityLook, FxBand, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { amber, bile, cold } from './elements'
import {
	after,
	breaking,
	cloud,
	clouding,
	cracked,
	crescent,
	drifting,
	drops,
	fade,
	flames,
	flare,
	footed,
	gather,
	hot,
	type Gradient,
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
	tail
} from './parts'
import { BLESSING, CHOP, spell, wears } from './style'

type Rgb = [number, number, number]

/** The smoke they are made of, and the water he was drowned in */
const MURK: [string, string] = ['#3a303f', '#17121b']
const smoke: Palette = { deep: '#0c090f', body: '#2a222e', light: '#6b5c72', heart: '#cfe6ff' }
const harbour: Palette = { deep: '#04161c', body: '#1d4f58', light: '#7fc0bc', heart: '#e6fff8' }
const EARTH = '#4a3f45'

// ---- parts that several have

/** A colour that goes from one to the next: hot at first, then as it is, then on its way out */
const through = (first: string | Rgb, then: string | Rgb, last: string): Gradient => [
	[0, first],
	[0.35, then],
	[1, last]
]
/** Black smoke let out at once: it goes low over the ground */
const murk = (count: number, size: number, speed: number, time = 1.4, more: Partial<ParticleDef> = {}): FxPart =>
	cloud(MURK, count, size, speed, time, {
		alpha: [
			[0, 0.85],
			[0.4, 0.65],
			[1, 0]
		],
		...more
	})
/** The cold fire: it burns upwards, thin, and blue at its ends */
const coldFire = (radius: number, count: number, size: number, time = 0.8, more: Partial<ParticleDef> = {}): FxPart =>
	flames(cold, radius, count, size, time, more)
/** A pair of eyes that opens in the smoke and goes out */
const looked = (high: number, size: number, time: number, at = 0): FxPart[] =>
	[-1, 1].map((side) => ({
		at,
		offset: [side * size * 0.55, high, 0.1],
		particles: {
			...shared('flare', 'flare'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			speed: 0,
			front: 1,
			angle: side * 0.35,
			size: [
				[0, 0],
				[0.15, size * 1.3],
				[0.3, size],
				[0.85, size],
				[1, 0]
			],
			color: [
				[0, amber.heart],
				[0.4, hot(amber.light)],
				[1, amber.body]
			],
			blend: 'alpha'
		}
	}))
/** Hands of smoke that come up all over a circle, and go down again */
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
		stretch: [1.6, 2.6],
		size: [
			[0, 0.15],
			[0.3, 0.45, 0.8],
			[1, 0.1]
		],
		color: [
			[0, cold.light],
			[0.25, '#5b5168'],
			[1, '#1d1722']
		],
		alpha: [
			[0, 0],
			[0.15, 0.9],
			[0.7, 0.8],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** The ground opens and light comes out of it: cracks that burn cold (or amber) and go black */
const opened = (size: number, time: number, of: Palette = cold): FxPart[] => cracked(size, time, of)
/** Earth thrown up */
const clods = (count: number, size: number, speed: number): FxPart[] =>
	breaking('shard', [EARTH, '#2a2228'], count, size, { speed, high: 0.1, wide: 0.5 })
/** Strands from the ring in to its middle, for as long as the cast takes */
const drawnIn = (of: Palette, radius: number): FxPart => ({
	for: (p) => p.time,
	band: {
		...own('wind'),
		ground: true,
		from: [radius * 0.9, radius * 0.15],
		to: [radius * 1.15, radius * 0.5],
		repeat: [4, 1],
		spin: 1.6,
		color: [of.body, of.light],
		alpha: [
			[0, 0],
			[0.35, 0.8],
			[1, 1]
		]
	}
})
/** Smoke off whoever has it, for as long as they do: thin, and never more than a few puffs of it */
const trailing = (rate: number, size: number, high: number): FxPart => ({
	...clouding(MURK, rate, size, 0.3, 1.1, {
		alpha: [
			[0, 0],
			[0.25, 0.55],
			[1, 0]
		],
		gravity: -0.4,
		wind: 0.5
	}),
	offset: [0, high, 0]
})
/** Small tongues of it that lick up a body, for as long as they are on it: a fire's own pictures without a colour (`halls/effects.ts`), given this one */
const wisps = (of: Palette, rate: number, radius: number, size = 0.18, high = 0.2): FxPart => ({
	particles: {
		texture: 'folk/palefire.webp',
		fallback: 'flame',
		flipbook: { columns: 8, rows: 4, upright: true, fps: 21, random: true, loop: true },
		billboard: 'up',
		stretch: 0.66,
		shape: { type: 'cylinder', radius, height: 1 },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.5, 0.9],
		speed: [0.3, 0.7],
		size: [
			[0, size * 1.6],
			[0.3, size * 2.6, size * 3.6],
			[1, size * 1.8]
		],
		color: [
			[0, of.light],
			[0.5, of.body],
			[1, of.deep]
		],
		alpha: [
			[0, 0],
			[0.25, 0.55],
			[1, 0]
		],
		blend: 'alpha',
		angle: [-0.15, 0.15],
		front: 0.35
	},
	offset: [0, high, 0]
})
/** A line between two, one thing painted along it */
const strung = (picture: string, color: FxBand['color'], wide: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		facing: 'camera',
		toward: true,
		...own(picture),
		width: wide,
		color,
		alpha: [
			[0, 0],
			[0.12, 1],
			[0.7, 0.9],
			[1, 0]
		],
		...more
	}
})

/** A thin ring that turns round their feet, ragged as smoke */
const circled = (color: string | [number, number, number, number], radius = 0.85, spin = 0.8): FxPart => ({
	band: {
		...own('ripplering'),
		ground: true,
		from: radius * 0.68,
		to: radius,
		repeat: [3, 1],
		spin,
		color,
		fadeIn: 0.15,
		fade: 0.3
	}
})

// ---- the dead

const dead = {
	// first the ground gives, light under it; then hands of smoke; then they are up, and the cold fire takes hold of them
	'grave-opens': {
		length: 2.7,
		parts: [
			...opened(1.05, 3.4),
			pooled(fade('#0a070d', 0.85), 1, {
				alpha: [
					[0, 0],
					[0.2, 1],
					[1, 0.7]
				]
			}),
			...clods(8, 0.17, 3),
			{ for: 2, ...clouding(MURK, 8, 0.8, 0.6, 1.3, { shape: { type: 'cylinder', radius: 0.6, height: 0.1 } }) },
			reaching(0.7, 7, 2.4, 1.1),
			...after(
				0.45,
				reaching(0.5, 5, 3, 0.9),
				shaft(cold, 0.9, 2.6, 0.9, {
					alpha: [
						[0, 0],
						[0.3, 0.6],
						[1, 0]
					]
				})
			),
			...after(1.75, coldFire(0.45, 9, 0.8, 0.8), ...looked(1.65, 0.3, 0.7), shock(cold, 1.4, 0.45), ...clods(6, 0.14, 3.4)),
			{ for: 2.2, ...wisps(cold, 9, 0.5, 0.28) },
			lit(cold.body, 0.7, 4, 2.2)
		]
	},
	/** On whoever got up, until they fall again: there may be a hundred of them, so it is next to nothing */
	unburied: {
		loop: true,
		parts: [trailing(2.2, 0.55, 0.35), wisps(cold, 2.4, 0.32, 0.2, 0.7)]
	},
	gravewarm: { loop: true, parts: [wisps(cold, 3, 0.45, 0.16, 0.1)] },
	sungto: { loop: true, parts: [circled(fade(amber.light, 0.55), 0.7, -0.9)] },
	'dead-called': { parts: [gather(cold, 1.1, 46), kindled(cold, 1.1), { ...murk(3, 0.5, 0.4, 0.8), offset: [0, 0, 0] }] },
	rouse: {
		parts: [
			flare(cold, 2.6, 0.15),
			shock(cold, 7.6, 0.75, { broad: 0.25 }),
			shock(smoke, 7.8, 0.95, { solid: true, broad: 0.5 }),
			stamp('sigil_mask', through(cold.heart, cold.light, cold.body), 1.9, 1.2, { spin: -0.4 }),
			coldFire(1.4, 12, 0.9),
			murk(6, 1.2, 3.4),
			lit(cold.body, 1, 7, 0.6)
		]
	},
	gorged: {
		parts: [
			...clods(8, 0.18, 4),
			...breaking('splinter', ['#d9ccb6', '#8a7862'], 14, 0.34, { speed: 5, high: 0.4 }),
			drops({ deep: '#0a0508', body: '#24141a', light: '#7a3a1c', heart: '#ffb04a' }, { count: 18, speed: 5, size: 0.2 }),
			stained('#0d070ac8', 1.3, 8),
			splash({ deep: '#0a0508', body: '#3a1a1e', light: '#8a3f22', heart: '#ffb04a' }, 3, 1.4, 0.4),
			...raised(0.4, flare(amber, 1.8, 0.14)),
			shock(smoke, 2, 0.5, { solid: true, broad: 0.45 }),
			murk(6, 1, 2.2),
			lit(amber.body, 0.8, 4, 0.35)
		]
	},
	/** What it ate goes round inside it: light up its throat, and its wounds close over it */
	'full-again': {
		parts: [
			...raised(1.4, flare(amber, 2.4, 0.16)),
			{ offset: [0, 0.3, 0], ...flames(amber, 0.75, 16, 0.75, 0.9) },
			ringWall('wind', amber, 1.25, 1.9, 0.8, { spin: 2.2, alpha: 0.8 }),
			rising(amber, 0.9, 22, 1.1),
			murk(5, 0.9, 1.6),
			lit(amber.body, 1, 5, 0.6)
		]
	},
	/** The ground round one who calls them, while it calls */
	'dead-listen': { parts: [drawnIn(cold, 6.5), { for: (p) => p.time, ...rising(cold, 5, 20, 0.7) }] },
	'hunger-drawn': { parts: [drawnIn(amber, 2.6)] },
	'jaws-open': { parts: [gather(amber, 1.5, 56, 0.18), kindled(amber, 1.5), { ...murk(3, 0.5, 0.4, 0.8), offset: [0, 0, 0] }] }
} satisfies Record<string, FxDef>

// ---- the units

const units = {
	'voice-gathers': { parts: [gather(amber, 0.8, 30, 0.12), kindled(amber, 0.7), ...looked(0.35, 0.16, 0.5)] },
	/** What it says goes over to them on a thread of smoke */
	'voice-goes': {
		length: 1.2,
		parts: [
			strung('silk', [amber.light, fade(amber.body, 0.7)], 0.7, 1.1, { repeat: [3, 1], scroll: [-1.8, 0] }),
			strung('tail', fade('#1d1722', 0.85), 1.1, 1.2)
		]
	},
	beckoned: {
		loop: true,
		parts: [sign('sign_dread', amber.light, 0.6), trailing(5, 0.6, 1.5), circled(fade(amber.body, 0.8), 0.95, 1.4), wisps(amber, 7, 0.45, 0.2, 1)]
	},
	soured: {
		loop: true,
		parts: [
			{
				offset: [0, 1, 0],
				particles: {
					...own('drop'),
					shape: { type: 'cylinder', radius: 0.4, height: 0.8 },
					rate: 5,
					lifetime: [0.4, 0.7],
					speed: [0, 0.3],
					gravity: 6,
					size: [
						[0, 0.08, 0.16],
						[1, 0.04]
					],
					color: [bile.light, bile.deep],
					blend: 'alpha'
				}
			}
		]
	},
	flinching: { loop: true, parts: [sign('horn_note', '#8d7f9a', 0.45), trailing(2.5, 0.5, 1.4)] },
	'breath-drawn': { parts: [gather(amber, 1.6, 60, 0.2), kindled(amber, 1.4), drawnIn(amber, 2.6)] },
	outcry: {
		parts: [
			flare(amber, 3.2, 0.14),
			// (one ring for every mouth it has, each behind the last)
			...[0, 0.09, 0.18, 0.27].flatMap((at, i) => after(at, shock(i % 2 ? smoke : amber, 3.1 - i * 0.12, 0.55, { broad: 0.32, solid: i % 2 === 1 }))),
			ringWall('wind', amber, 2.8, 2.4, 0.7, { spin: 3, alpha: 1 }),
			...after(0.1, ringWall('wind', smoke, 2.4, 3, 0.8, { spin: -2.4, alpha: 0.9 })),
			shaft(amber, 1.1, 3.2, 0.4),
			murk(14, 1.6, 5.5, 1.7),
			...looked(1.8, 0.32, 0.5),
			...drifting('scrap', ['#6b5c72', '#2a222e'], 10, 0.3, { high: 1, speed: 6, life: 1.6 }),
			lit(amber.body, 1.3, 7, 0.4),
			{ shake: 0.22 }
		]
	},
	duesday: {
		parts: [
			flare(cold, 2.6, 0.14),
			stamp('sigil_mask', through(amber.heart, amber.light, amber.body), 1.9, 1.3),
			shaft(cold, 1.4, 4.6, 0.6),
			...opened(1.6, 4, amber),
			coldFire(0.8, 14, 1.2),
			murk(6, 1.1, 3),
			lit(amber.body, 1, 5, 0.5),
			{ shake: 0.12 }
		]
	},
	due: {
		loop: true,
		parts: [
			footed('sigil_mask', fade(amber.light, 0.85), 1.05, { spin: 0.9 }),
			coldFire(0.45, 0, 0.7, 0.6, { bursts: undefined, rate: 13 }),
			trailing(4, 0.7, 0.6)
		]
	},
	'due-paid': {
		parts: [
			flare(amber, 1.8),
			drops({ deep: '#0a0508', body: '#24141a', light: '#7a3a1c', heart: '#ffb04a' }, { count: 22, speed: 5, size: 0.22 }),
			murk(5, 0.9, 2)
		]
	}
} satisfies Record<string, FxDef>

// ---- Skarneth

/** A page of what was agreed, turning over whoever signed: small signs in rows, burning */
const written = (radius: number, high: number, rise: number, spin: number, of: Palette): FxPart => ({
	offset: [0, high, 0],
	band: {
		...own('chain'),
		from: radius,
		to: radius * 0.97,
		rise,
		repeat: [6, 1],
		spin,
		color: hot(of.light, 1.3),
		far: of.body,
		fadeIn: 0.25,
		fade: 0.35
	}
})
const skarneth = {
	'ink-gathers': { parts: [gather(amber, 1.4, 60, 0.2), kindled(amber, 1.5), { ...murk(2, 0.4, 0.3, 0.7), offset: [0, 0, 0] }] },
	'cold-in-hand': inHand(cold),
	'signed-between': {
		length: 1.2,
		parts: [
			strung('chain', through(hot(amber.heart, 1.4), hot(amber.light), amber.body), 0.42, 1.1, { repeat: [1.6, 1], scroll: [-1.2, 0] }),
			strung('tail', fade('#1d1722', 0.8), 0.9, 1)
		]
	},
	fairbargain: {
		parts: [
			...raised(1, flare(amber, 2, 0.13)),
			stamp('sigil_mask', through(amber.heart, hot(amber.light), amber.body), 1.6, 1.2, { spin: 0.5 }),
			ringWall('chain', amber, 1.1, 0.7, 0.7, { repeat: [7, 1], spin: 2.4 }),
			...raised(0.8, ringWall('chain', amber, 1, 0.6, 0.6, { repeat: [7, 1], spin: -2.4 })),
			...drifting('scrap', ['#e8d8b0', '#b89a6a'], 8, 0.24, { high: 1.6, life: 2.2 }),
			sparks(amber, { count: 16, speed: 5, size: 0.15 }),
			murk(3, 0.8, 1.6),
			lit(amber.body, 0.9, 4, 0.4)
		]
	},
	bargained: {
		loop: true,
		parts: [written(0.72, 0.5, 0.42, 1.1, amber), written(0.62, 1.3, 0.3, -1.6, amber), sign('sign_shackle', amber.light, 0.5)]
	},
	'bargain-ends': {
		parts: raised(1, sparks(amber, { count: 14, speed: 4, size: 0.14 }), ...drifting('scrap', ['#e8d8b0'], 5, 0.2, { high: 0.3, life: 1.6 }))
	},
	/** A gate stands where he points: two posts of light, the dark between them; it opens as they come */
	'gate-stirs': {
		parts: [
			{
				for: (p) => p.time,
				...pooled(fade('#05030a', 0.95), 2.4, {
					alpha: [
						[0, 0],
						[1, 1]
					]
				})
			},
			{
				for: (p) => p.time,
				band: {
					...own('shockwave'),
					ground: true,
					from: [3.6, 2.4],
					to: [4.2, 3],
					repeat: [6, 1],
					spin: -1.2,
					color: [cold.body, cold.light],
					alpha: [
						[0, 0],
						[0.3, 0.9],
						[1, 1]
					]
				}
			},
			{ for: (p) => p.time, ...rising(cold, 2.4, 26, 0.9) }
		]
	},
	opengate: {
		parts: [
			flare(cold, 4.2, 0.16),
			ringWall('beams', cold, 2.7, 5.4, 0.8, { repeat: [7, 1], spin: -0.6, alpha: 0.75 }),
			shaft(cold, 2.8, 6.4, 0.7),
			stamp('sigil_mask', through(cold.heart, cold.light, cold.body), 3, 1.7, { spin: -0.3 }),
			shock(cold, 3.8, 0.5),
			shock(smoke, 4.2, 0.8, { solid: true, broad: 0.55 }),
			...opened(2.4, 6),
			coldFire(2.4, 26, 1.3, 0.9),
			murk(11, 1.7, 5, 1.8),
			reach(cold.light, 3.2, 0.7),
			lit(cold.body, 1.8, 9, 0.6),
			{ shake: 0.3 }
		]
	},
	'gate-shuts': {
		parts: [
			{
				for: 0.7,
				...pooled(fade('#05030a', 0.95), 2.2, {
					alpha: [
						[0, 1],
						[0.6, 0.9],
						[1, 0]
					]
				})
			},
			shock(cold, 3.2, 0.5, { from: 1.25 }),
			ringWall('beams', cold, 2.1, 2.8, 0.45, { repeat: [6, 1], alpha: 0.6 }),
			coldFire(1.8, 14, 0.9),
			murk(6, 1.3, 1.6)
		]
	},
	chilled: { loop: true, parts: [circled(fade(cold.light, 0.75), 0.85, 0.3), wisps(cold, 6, 0.4, 0.2)] },
	'names-read': {
		parts: [
			drawnIn(cold, 9),
			{ for: (p) => p.time, ...footed('sigil_mask', fade(amber.light, 0.9), 2.6, { spin: 0.8 }) },
			{
				for: (p) => p.time,
				band: { ...own('beams'), from: 1.6, to: 1.9, rise: [0.3, 3.4], repeat: [5, 1], spin: -1, color: cold.light, alpha: [0, 0.8] }
			},
			...looked(3.2, 0.4, 0.9, 0.15),
			lit(cold.body, 1.2, 9, 1.2)
		]
	},
	nobodyleft: {
		parts: [
			flare(cold, 6, 0.18),
			flare(amber, 3, 0.22),
			// (the whole field goes dark, then light comes up out of it)
			{
				for: 3,
				...pooled(fade('#08050c', 0.85), 13, {
					alpha: [
						[0, 0],
						[0.1, 1],
						[0.7, 0.7],
						[1, 0]
					]
				})
			},
			shock(smoke, 13.6, 1.3, { solid: true, broad: 0.35 }),
			...after(0.12, shock(cold, 13.8, 1.2, { broad: 0.16 })),
			stamp('sigil_mask', through(amber.heart, hot(amber.light), amber.body), 5.4, 2.8, { spin: 0.12 }),
			...opened(4.2, 7),
			shaft(cold, 2.6, 8.5, 1.1),
			ringWall('beams', cold, 5.6, 4.6, 1.5, { repeat: [10, 1], spin: -0.3, alpha: 0.65 }),
			...after(0.3, reaching(11, 46, 3.2, 1.6)),
			...after(0.35, rising(cold, 11, 80, 2.4, 0.32)),
			murk(16, 2.6, 8, 2.4),
			...looked(4.4, 0.7, 1.6, 0.1),
			lit(cold.body, 2.2, 14, 1.8),
			{ shake: 0.35 }
		]
	}
} satisfies Record<string, FxDef>

// ---- Mother Rend

const gore: Palette = { deep: '#14060a', body: '#5a1c1c', light: '#e08a2a', heart: '#ffe0a0' }
const claws = (size: number, tip = 0.3): FxPart[] =>
	[-0.36, 0, 0.36].map((roll, i) => ({
		...crescent(amber, size * (1 - i * 0.05), { arc: 2.4, roll, tip, time: 0.32, broad: 0.22 }),
		at: i * 0.04,
		offset: [0, 0.75 + i * 0.35, 0] as [number, number, number]
	}))
const motherrend = {
	'womb-warms': { parts: [gather(amber, 1.5, 64, 0.2), kindled(amber, 1.6), { ...murk(2, 0.4, 0.3, 0.7), offset: [0, 0, 0] }] },
	'amber-in-hand': inHand(amber),
	'cord-thrown': {
		length: 0.9,
		parts: [
			strung('tail', fade('#1d1016', 0.9), 1.4, 0.9),
			strung('silk', [hot(amber.light, 1.3), gore.body], 0.8, 0.8, { repeat: [2, 1], scroll: [-2.6, 0] }),
			strung('rope', ['#a85a3a', '#5a1c1c'], 0.42, 0.9, { repeat: [0.6, 1] })
		]
	},
	withchild: {
		parts: [
			...raised(0.9, flare(amber, 3, 0.16), drops(gore, { count: 26, speed: 5, size: 0.26 })),
			// (it winds itself round them and goes in)
			...raised(
				0.5,
				ringWall('web', gore, 1.15, 0.9, 0.7, { repeat: [3, 1], spin: 3 }),
				ringWall('web', amber, 0.95, 1.3, 0.55, { repeat: [3, 1], spin: -3.4 })
			),
			shock(gore, 2.2, 0.5, { solid: true }),
			shock(amber, 1.8, 0.4),
			...opened(1.1, 4, amber),
			{ offset: [0, 0.2, 0], ...flames(amber, 0.5, 10, 0.6, 0.7) },
			murk(7, 1, 2.4),
			lit(amber.body, 1.2, 5, 0.5)
		]
	},
	/** It moves under the skin: a light that beats, quicker than a heart */
	carrying: {
		loop: true,
		parts: [
			{
				offset: [0, 0.95, 0],
				particles: {
					...shared('glow', 'soft'),
					rate: 2.6,
					lifetime: 0.38,
					speed: 0,
					front: 0.6,
					size: [
						[0, 0.5],
						[0.3, 1.8],
						[1, 0.6]
					],
					color: [amber.light, amber.body],
					alpha: [
						[0, 0],
						[0.3, 0.85],
						[1, 0]
					],
					blend: 'alpha',
					local: true
				}
			},
			{
				offset: [0, 0.9, 0],
				band: {
					...own('web'),
					from: 0.5,
					to: 0.56,
					rise: 0.7,
					repeat: [3, 1],
					spin: 0.4,
					color: fade('#7a2a22', 0.9),
					far: fade(amber.body, 0.5),
					fadeIn: 0.4,
					fade: 0.2
				}
			},
			{
				band: {
					...own('ripplering'),
					ground: true,
					from: [0.55, 0.75],
					to: [0.85, 1.05],
					repeat: [3, 1],
					spin: 0.5,
					color: [amber.light, amber.body],
					alpha: 0.85
				}
			},
			wisps(amber, 12, 0.45, 0.3, 0.4),
			sign('sign_dread', amber.light, 0.5),
			trailing(3, 0.55, 0.9)
		]
	},
	born: {
		parts: [
			shaft(amber, 0.9, 2.8, 0.4),
			shock(gore, 2.6, 0.5, { solid: true, broad: 0.5 }),
			...opened(1.4, 5, amber),
			...raised(
				0.7,
				flare(amber, 3.4, 0.16),
				drops(gore, { count: 30, speed: 6, size: 0.26 }),
				...drifting('scrap', ['#5a1c1c', '#2a1216'], 10, 0.26, { high: 0.1, life: 1.4 })
			),
			splash(gore, 3, 1.2, 0.4),
			stained('#12060ad0', 1.8, 9),
			murk(8, 1.2, 3),
			lit(amber.body, 1, 5, 0.35)
		]
	},
	'scream-rises': { parts: [gather(amber, 1.3, 60, 0.2), kindled(amber, 1.3)] },
	heartscream: {
		parts: [
			...raised(1.4, flare(amber, 3, 0.14)),
			// (rings of it, each farther out and wider, all before her)
			...[0, 1, 2, 3].map((i): FxPart => ({
				at: i * 0.07,
				for: 0.42,
				offset: [0, 0.35, 0],
				band: {
					...own('shockwave'),
					arc: 1.7,
					from: [
						[0, 0.8 + i * 0.4],
						[1, 5.2 + i * 0.5]
					],
					to: [
						[0, 1.6 + i * 0.4],
						[1, 6.6 + i * 0.3]
					],
					rise: 0.9,
					repeat: [3, 1],
					color: [hot(i % 2 ? gore.light : amber.light), i % 2 ? gore.body : amber.body],
					alpha: [
						[0, 0.95],
						[0.6, 0.7],
						[1, 0]
					]
				}
			})),
			...claws(2.6),
			murk(14, 1.3, 11, 1, {
				shape: 'point',
				direction: [
					[-0.75, 0.02, 1],
					[0.75, 0.2, 1]
				]
			}),
			sparks(amber, {
				count: 34,
				speed: 14,
				size: 0.18,
				life: 0.6,
				way: [
					[-0.75, 0, 1],
					[0.75, 0.3, 1]
				]
			}),
			lit(amber.body, 1.4, 8, 0.35),
			{ shake: 0.24 }
		]
	},
	rent: {
		loop: true,
		parts: [
			sign('sign_dread', '#ffb45a', 0.5),
			{
				offset: [0, 1, 0],
				particles: {
					...own('drop'),
					shape: { type: 'sphere', radius: 0.35 },
					rate: 7,
					lifetime: [0.35, 0.6],
					speed: [0.2, 0.8],
					gravity: 8,
					size: [
						[0, 0.09, 0.18],
						[1, 0.04]
					],
					color: [gore.light, gore.deep],
					blend: 'alpha'
				}
			}
		]
	},
	'ground-quickens': {
		parts: [
			drawnIn(amber, 4.6),
			{
				for: (p) => p.time,
				...pooled(fade('#14060a', 0.9), 3.2, {
					alpha: [
						[0, 0],
						[1, 1]
					]
				})
			},
			{ for: (p) => p.time, ...rising(amber, 3, 34, 1) }
		]
	},
	thelitter: {
		parts: [
			flare(amber, 5, 0.18),
			{
				for: 2.4,
				...pooled(fade('#1a080a', 0.95), 4.4, {
					alpha: [
						[0, 0],
						[0.08, 1],
						[0.7, 0.8],
						[1, 0]
					]
				})
			},
			...opened(3.6, 6, amber),
			shock(gore, 4.6, 0.6, { solid: true, broad: 0.5 }),
			shock(amber, 4.4, 0.5),
			// (nine places where they come up)
			...Array.from({ length: 9 }, (_, i): FxPart[] => {
				const turn = (i / 9) * Math.PI * 2
				const where: [number, number, number] = [Math.sin(turn) * 2.6, 0, Math.cos(turn) * 2.6]
				return [
					{ ...splash(gore, 1, 1.5, 0.1), at: 0.03 * i, offset: [where[0], 0.6, where[2]] },
					{ ...drops(gore, { count: 9, speed: 6, size: 0.24 }), at: 0.03 * i, offset: [where[0], 0.2, where[2]] }
				]
			}).flat(),
			ringWall('beams', amber, 4, 3.2, 0.9, { repeat: [9, 1], spin: 0.4, alpha: 0.6 }),
			murk(12, 1.9, 5.5, 1.8),
			...looked(3.4, 0.55, 1.1, 0.1),
			rising(amber, 4, 44, 1.8),
			lit(amber.body, 1.9, 10, 0.8),
			{ shake: 0.34 }
		]
	},
	mothered: { loop: true, parts: [wisps(amber, 7, 0.4, 0.22, 0.4), footed('web', fade(amber.body, 0.7), 0.9, { spin: 0.4 })] }
} satisfies Record<string, FxDef>

// ---- Aldrec

const aldrec = {
	'harbour-gathers': {
		parts: [gather(harbour, 1, 40, 0.18), kindled(cold, 0.9), { ...drops(harbour, { count: 6, speed: 1.4, size: 0.16 }), at: 0.1 }]
	},
	'harbour-in-hand': inHand(harbour),
	drownedlung: {
		parts: [
			...raised(1.3, flare(cold, 1.8, 0.13), drops(harbour, { count: 26, speed: 4.5, size: 0.26 })),
			splash(harbour, 4, 1.5, 0.4),
			shock(harbour, 1.9, 0.5, { solid: true, picture: 'ripplering' }),
			stained('#06181ec0', 1.5, 7),
			murk(3, 0.8, 1.2),
			lit(cold.body, 0.7, 4, 0.4)
		]
	},
	/** Black water stands round their head and runs out of them */
	drowning: {
		loop: true,
		parts: [
			{
				offset: [0, 1.25, 0],
				band: {
					...own('wavecrest'),
					from: 0.42,
					to: 0.5,
					rise: 0.75,
					repeat: [2, 1],
					spin: 1.3,
					color: fade(harbour.body, 0.85),
					far: fade(harbour.light, 0.7),
					fadeIn: 0.2,
					fade: 0.3
				}
			},
			{
				offset: [0, 1.5, 0],
				particles: {
					...own('drop'),
					shape: { type: 'sphere', radius: 0.3 },
					rate: 20,
					lifetime: [0.4, 0.7],
					speed: [0.3, 1.2],
					gravity: 9,
					billboard: 'stretched',
					stretch: [1.4, 2.4],
					size: [
						[0, 0.1, 0.22],
						[1, 0.05]
					],
					color: [harbour.light, harbour.body],
					blend: 'alpha'
				}
			},
			{
				offset: [0, 1.4, 0],
				particles: {
					...shared('ring', 'ring'),
					shape: { type: 'sphere', radius: 0.25 },
					direction: [0, 1, 0],
					rate: 6,
					lifetime: [0.4, 0.8],
					speed: [0.6, 1.3],
					size: [
						[0, 0.06],
						[1, 0.14, 0.24]
					],
					color: harbour.heart,
					alpha: [
						[0, 0.9],
						[1, 0]
					],
					blend: 'alpha'
				}
			},
			footed('pool', '#06181ed0', 1, { spin: 0.2 })
		]
	},
	'king-speaks': { parts: [gather(cold, 1.2, 46), kindled(cold, 1.2), drawnIn(cold, 4)] },
	kingsword: {
		parts: [
			...raised(1.8, flare(cold, 3.2, 0.15)),
			stamp('sigil_tide', through(cold.heart, cold.light, cold.body), 3, 1.8, { spin: 0.15 }),
			shock(cold, 10, 0.9, { broad: 0.16 }),
			...after(0.12, shock(harbour, 10.2, 1.1, { solid: true, broad: 0.3, picture: 'ripplering' })),
			shaft(cold, 1.8, 5.4, 0.8),
			coldFire(1.6, 14, 1),
			splash(harbour, 5, 1.5, 1.6),
			murk(7, 1.4, 4),
			lit(cold.body, 1.4, 9, 0.8),
			{ shake: 0.14 }
		]
	},
	ordered: {
		loop: true,
		parts: [footed('sigil_tide', fade(cold.light, 0.8), 0.95, { spin: 0.3 }), coldFire(0.35, 0, 0.55, 0.55, { bursts: undefined, rate: 7 })]
	},
	'court-is-called': {
		parts: [
			drawnIn(harbour, 7),
			{
				for: (p) => p.time,
				...pooled(fade('#051318', 0.9), 6.4, {
					alpha: [
						[0, 0],
						[1, 0.9]
					]
				})
			},
			{
				for: (p) => p.time,
				band: { ...own('ripplering'), ground: true, from: [6.4, 1], to: [7, 1.6], repeat: [6, 1], color: harbour.light, alpha: [0.2, 1] }
			},
			...looked(3, 0.36, 0.9, 0.1)
		]
	},
	knee: {
		parts: [
			flare(cold, 5, 0.18),
			// (the harbour stands up all round, and comes down on them)
			ringWall('wavecrest', harbour, 6.8, 4.4, 1.1, { repeat: [9, 1], spin: 0.5, alpha: 0.95 }),
			{
				for: 3,
				...pooled(fade('#051318', 0.9), 7, {
					alpha: [
						[0, 0],
						[0.08, 1],
						[0.8, 0.75],
						[1, 0]
					]
				})
			},
			stamp('sigil_tide', through(cold.heart, hot(cold.light), cold.body), 5, 3, { spin: 0.06 }),
			...[0, 0.16, 0.32].flatMap((at) => after(at, shock(harbour, 7.4, 0.9, { solid: true, broad: 0.2, picture: 'ripplering' }))),
			shaft(cold, 2.6, 8, 1),
			splash(harbour, 14, 2.1, 5.6),
			drops(harbour, { count: 60, speed: 10, size: 0.34, wide: 4 }),
			coldFire(5.4, 34, 1.1, 1.1),
			murk(10, 2, 5, 2),
			reach(cold.light, 7, 3),
			lit(cold.body, 2, 12, 1.4),
			{ shake: 0.4 }
		]
	},
	kneeling: {
		loop: true,
		parts: [
			sign('sign_shackle', cold.light, 0.6),
			footed('sigil_tide', fade(cold.light, 0.9), 1, { spin: 0 }),
			{
				offset: [0, 0, 0],
				band: { ...own('beams'), from: 0.6, to: 0.7, rise: 2.2, repeat: [3, 1], spin: -0.4, color: fade(cold.light, 0.6), fadeIn: 0.15, fade: 0.3 }
			}
		]
	}
} satisfies Record<string, FxDef>

// ---- what the Gazing Skull does

const gaze = {
	'muzzle-gaze': { parts: [...raised(0, flare(amber, 1.9, 0.14)), sparks(amber, { count: 8, speed: 5, size: 0.13 }), lit(amber.body, 1, 6, 0.2)] },
	'streak-gaze': {
		parts: [
			tail(amber, 2.6, 0.55),
			ribbon(amber.light, 0.34, 0.2),
			trailing(12, 0.4, 0),
			{ light: { color: amber.body, intensity: 0.6, range: 4, fade: 0.2 } }
		]
	},
	'hit-gaze': {
		parts: [
			flare(amber, 1.8, 0.14),
			sparks(amber, { count: 14, speed: 6, size: 0.16 }),
			...raised(-0.6, stained('#120a0cb0', 0.8, 3)),
			murk(3, 0.7, 1.4, 0.8),
			lit(amber.body, 0.8, 4, 0.25)
		]
	}
} satisfies Record<string, FxDef>

export const dreadmarrowEffects = { ...dead, ...units, ...skarneth, ...motherrend, ...aldrec, ...gaze } satisfies Record<string, FxDef>

const AMBER = amber.light
const COLD = cold.light
const HARBOUR = '#8fd0d8'
export const dreadmarrowSpells: Record<string, AbilityLook> = {
	// the units'
	whisper: spell(AMBER, 'Whisper', { winds: 'voice-gathers', tie: 'voice-goes' }),
	rouse: spell(COLD, 'Raise', { winds: 'dead-called', stirs: 'dead-listen', cast: 'rouse', on: 'caster' }, BLESSING),
	gorge: spell(AMBER, CHOP, { winds: 'jaws-open', stirs: 'hunger-drawn', cast: 'full-again', on: 'caster' }),
	outcry: spell(AMBER, 'Scream', { winds: 'breath-drawn', cast: 'outcry' }),
	duesday: spell(AMBER, 'Change', { cast: 'duesday', on: 'caster' }, BLESSING),
	// the heroes'
	fairbargain: spell(AMBER, 'Beckon', { winds: 'ink-gathers', tie: 'signed-between', cast: 'fairbargain', on: 'target' }),
	opengate: spell(COLD, 'Command', { winds: 'dead-called', omen: 'gate-stirs', cast: 'opengate' }),
	nobodyleft: spell(
		COLD,
		'Command',
		{ winds: 'dead-called', hands: 'cold-in-hand', stirs: 'names-read', cast: 'nobodyleft', on: 'caster' },
		BLESSING
	),
	withchild: spell(AMBER, 'Birth', { winds: 'womb-warms', tie: 'cord-thrown', cast: 'withchild', on: 'target' }),
	heartscream: spell(AMBER, 'Scream', { winds: 'scream-rises', cast: 'heartscream', on: 'caster' }),
	thelitter: spell(
		AMBER,
		'Birth',
		{ winds: 'womb-warms', hands: 'amber-in-hand', stirs: 'ground-quickens', cast: 'thelitter', on: 'caster' },
		BLESSING
	),
	drownedlung: spell(HARBOUR, 'Drown', { winds: 'harbour-gathers', cast: 'drownedlung', on: 'target' }),
	kingsword: spell(COLD, 'Command', { winds: 'king-speaks', cast: 'kingsword', on: 'caster' }, BLESSING),
	knee: spell(HARBOUR, 'Command', { winds: 'harbour-gathers', hands: 'harbour-in-hand', stirs: 'court-is-called', cast: 'knee', on: 'caster' }),
	// what is on them
	unearthing: wears(COLD, 'grave-opens'),
	unburied: wears(COLD, 'unburied'),
	gravewarm: wears(COLD, 'gravewarm'),
	soured: wears(bile.light, 'soured'),
	beckoned: wears(AMBER, 'beckoned'),
	sungto: wears(AMBER, 'sungto'),
	flinching: wears('#8d7f9a', 'flinching'),
	due: wears(AMBER, 'due', 'due-paid'),
	bargained: wears(AMBER, 'bargained', 'bargain-ends'),
	chilled: wears(COLD, 'chilled'),
	carrying: wears(AMBER, 'carrying', 'born'),
	rent: wears('#ffb45a', 'rent'),
	mothered: wears(AMBER, 'mothered'),
	drowning: wears(HARBOUR, 'drowning'),
	ordered: wears(COLD, 'ordered'),
	kneeling: wears(COLD, 'kneeling')
}
