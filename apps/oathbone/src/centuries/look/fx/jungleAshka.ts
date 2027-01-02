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
import { lasts, once, shakes, strewn, swing, uneven } from './jungleParts'
import { type Effects, SPIN, spell, type Spells, SLICE, ULTIMATE, wears } from './style'

const fire: Palette = { deep: '#a01c08', body: '#ff6414', light: '#ffc04a', heart: '#fff3c8' }
/** The bird's own fire: gold where hers is red */
const phoenix: Palette = { deep: '#d03408', body: '#ff9420', light: '#ffe27a', heart: '#fffbe4' }
/** What lies on the ground and burns on: redder than this it is pink in the light of day */
const GLOW = '#ff9228'
const SOOT = '#4a3c38'
const QUILLS = ['#ff8a2a', '#ffd45a', '#d8381c']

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
/** How wide a patch of what she leaves behind her is */
const TREAD = 1.2
/** What she pours (`heroes/ashka.ts`): as far, as wide */
const POUR = { long: 4.8, angle: 0.9 }
/** Burning bits flung off a blade, the way it goes */
const flung = (way: number, count: number): FxPart => ({
	...flames(fire, 0.3, count, 0.85, 0.45, {
		shape: { type: 'box', size: [1.6, 0.3, 0.6] },
		direction: [
			[way * 0.4, 0.2, 0.1],
			[way, 0.5, 0.7]
		],
		speed: [1.5, 4]
	}),
	offset: [0, 1, 1.3]
})
/** States are drawn up to so many times as large as they say (`style.ts`): her true reach of 3.2 is this */
const BURNS = 3.2 / 1.6

export const effects: Effects = {
	// her blade leaves fire where it went, red one way and gold the other
	'cinderhart:blow': once(...swing(fire, 1.95, { arc: 2.7, roll: 0.35, broad: 0.7, high: 1.3, time: 0.4 }), flung(1, 9), embers(fire, 7, 5)),
	'cinderhart:blow-back': once(
		...swing(phoenix, 1.95, { arc: 2.7, way: -1, roll: 0.2, broad: 0.7, high: 1.2, time: 0.4 }),
		flung(-1, 9),
		embers(fire, 7, 5)
	),
	// the third with a wing in it
	'cinderhart:blow-hard': once(
		...swing(phoenix, 2.2, { arc: 2.9, tip: 0.3, broad: 0.8, high: 1.5, time: 0.45 }),
		{
			offset: [0, 1.1, 0],
			for: 0.34,
			band: {
				...own('firewing'),
				from: [
					[0, 0.3],
					[1, 1]
				],
				to: [
					[0, 1.2],
					[0.3, 2.3],
					[1, 2.7]
				],
				arc: 1.5,
				repeat: [2, 1],
				color: hot(fire.light, 1.5),
				far: hot(fire.body, 1.5),
				erode: [
					[0, 0],
					[0.35, 0.1],
					[1, 1]
				]
			}
		},
		flung(1, 14),
		shakes(0.07, 0.15)
	),
	'cinderhart:blow-hits': once(...before(1.1, flare(fire, 1.6, 0.12), embers(fire, 11, 6, 0.3)), flames(fire, 0.4, 5, 0.9, 0.4, { front: BEFORE })),
	'cinderhart:blow-hits-hard': once(
		...before(1.1, flare(phoenix, 2.6, 0.14), embers(fire, 22, 8, 0.3)),
		flames(phoenix, 0.5, 11, 1.4, 0.55, { front: BEFORE }),
		...feathers(QUILLS, 7, 0.36, { high: 1.2, speed: 4, life: 1 }),
		stained('#1c0c0690', 0.9, 2.5),
		lit(fire.body, 0.9, 5, 0.25)
	),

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
		}))
	),
	'cinderhart:spends': once(
		...before(1.1, flare(fire, 2, 0.14), embers(fire, 14, 6, 0.3)),
		flames(fire, 0.5, 8, 1, 0.5, { front: BEFORE }),
		shock(fire, 1.4, 0.3)
	),

	'cinderhart:ember': winding(gather(fire, 1.4, 60), kindled(fire, 1.7)),
	// the ember opens: a breath of heat ahead of the fire
	'cinderhart:heartfire': once(
		...raised(1.6, ...[flare(phoenix, 3, 0.16)].map((part) => ({ ...part, offset: [0, 0, 0.7] as [number, number, number] }))),
		embers(fire, 16, 7),
		lit(fire.body, 1.4, 7, 0.35),
		shakes(0.1, 0.2)
	),
	// and pours, for as long as she holds it open: out of her breast to as far as it burns, lying where it was poured as she turns
	'cinderhart:pour': {
		loop: true,
		stop: 'fade',
		fade: 0.25,
		parts: [
			{
				band: licking(fire, POUR.long, {
					from: 0.5,
					arc: POUR.angle,
					ends: 0.12,
					repeat: [3, 1],
					color: hot(fire.light, 1.7),
					far: hot(fire.body, 2),
					fadeIn: 0.1,
					fade: 0.25
				})
			},
			{
				offset: [0, 0.5, 0],
				band: {
					...mine('blastfan'),
					from: 0.5,
					to: [
						[0, 1],
						[0.12, POUR.long * 0.96],
						[1, POUR.long * 0.96]
					],
					arc: POUR.angle * 0.8,
					ends: 0.3,
					tip: -0.06,
					scroll: [0, -2],
					color: hot(phoenix.light, 1.7),
					far: hot(GLOW, 1.7),
					alpha: 0.7,
					fadeIn: 0.08,
					fade: 0.2
				}
			},
			{
				offset: [0, 1.5, 0.75],
				particles: {
					...own('burst'),
					rate: 24,
					lifetime: 0.12,
					speed: 0,
					size: [[0, 1.3, 1.9]],
					angle: [0, 6.28],
					color: hot(phoenix.heart, 1.8),
					blend: 'alpha',
					front: BEFORE,
					local: true
				}
			},
			{ offset: [0, 1, 2.4], light: { color: fire.body, intensity: 0.9, range: 6, fade: 0.3, flicker: 0.3 } }
		]
	},
	'cinderhart:pour-body': {
		loop: true,
		stop: 'finish',
		parts: [
			// (the body of it: small and white at her breast, large and red at the end)
			...(
				[
					[80, 2.1, fire, 9.6],
					[40, 1.15, phoenix, 10.4]
				] as const
			).map(([rate, size, of, speed]): FxPart => ({
				...flames(of, 0.1, 0, size, 0.5, {
					bursts: undefined,
					shape: 'point',
					rate,
					lifetime: [0.38, 0.5],
					direction: [
						[-0.48, -0.22, 0.9],
						[0.48, 0.02, 1]
					],
					speed: [speed * 0.85, speed],
					size: [
						[0, size * 0.35],
						[0.5, size],
						[1, size * 1.5]
					],
					color: [
						[0, hot(of.heart, 1.6)],
						[0.2, hot(of.light, 1.7)],
						[0.55, hot(GLOW, 1.7)],
						[1, hot(of.body, 1.15)]
					],
					alpha: [
						[0, 1],
						[0.7, 0.95],
						[1, 0]
					]
				}),
				offset: [0, 1.35, 0.7]
			}))
		]
	},
	// where she walks as a fire
	'cinderhart:trail': {
		loop: true,
		stop: 'fade',
		fade: 0.6,
		parts: [
			// (grass burnt black, in blots that run into the next patch's; what still glows in it dies down)
			{
				offset: [0, 0.05, 0],
				particles: {
					...own('billow'),
					flipbook: { columns: 2, rows: 2, fps: 0, random: true },
					shape: { type: 'cylinder', radius: TREAD * 0.6, height: 0.02 },
					bursts: [{ at: 0, count: 7 }],
					lifetime: [4, 4.6],
					speed: 0,
					billboard: 'flat',
					angle: [0, 6.28],
					size: [
						[0, TREAD * 0.5],
						[0.06, TREAD * 0.9, TREAD * 1.7],
						[1, TREAD, TREAD * 1.8]
					],
					color: '#140a06',
					alpha: [
						[0, 0],
						[0.05, 0.95],
						[0.75, 0.85],
						[1, 0]
					],
					blend: 'alpha'
				}
			},
			{
				offset: [0, 0.1, 0],
				particles: {
					...shared('ember', 'spark'),
					shape: { type: 'cylinder', radius: TREAD * 1.05, height: 0.02 },
					rate: 9,
					bursts: [{ at: 0, count: 8 }],
					lifetime: [0.8, 1.8],
					speed: 0,
					size: [
						[0, 0],
						[0.3, 0.14, 0.32],
						[0.6, 0.08, 0.2],
						[0.8, 0.12, 0.26],
						[1, 0]
					],
					color: [hot(fire.light, 1.5), hot(fire.body, 1.6)],
					alpha: 1,
					blend: 'alpha'
				}
			},
			// low tongues all over it, and a tall one here and there
			flames(fire, TREAD, 0, 1.05, 0.6, { bursts: undefined, rate: 20, front: 0.3 }),
			flames(phoenix, TREAD * 0.7, 0, 2, 0.75, { bursts: undefined, rate: 5, front: 0.3 }),
			moting(fire, 4, 0.17, { radius: TREAD * 0.8, high: 0.3, up: 1.9 })
		]
	},
	// back on it: it runs up her, and feathers of it come off her heels
	'cinderhart:ownfire': lasts(
		ablaze(phoenix, 14, 1.2, 0.9),
		...raised(0.4, ribbon(phoenix.light, 1, 0.4, 0.85)),
		strewn(mine('quill'), 7, 0.7, 0.8, { color: hot(phoenix.light, 1.5) }),
		moting(phoenix, 10, 0.24, { radius: 0.6, high: 0.8, up: 2.2 })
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
		flames(fire, 0.75, 0, 1, 0.5, { bursts: undefined, rate: 14, color: hot(fire.body, 1.6) }),
		ablaze(fire, 24, 1.35)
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
		// (gusts of fire thrown out every way, each as far as it gets)
		...Array.from({ length: 9 }, (_, i): FxPart => {
			const far = uneven(i, 2.3, 3.9)
			return {
				at: uneven(i, 0, 0.1, 1),
				for: uneven(i, 0.55, 0.9, 2),
				band: {
					...burningUp(i % 3 ? phoenix : fire),
					from: [
						[0, 0.4],
						[0.3, far * 0.75],
						[1, far * 0.95]
					],
					to: [
						[0, 0.7],
						[0.3, far],
						[1, far * 1.15]
					],
					rise: [
						[0, 0.6],
						[0.25, uneven(i, 1.4, 3, 3)],
						[1, 0.5]
					],
					turn: (i / 9) * Math.PI * 2 + uneven(i, -0.25, 0.25, 4),
					arc: uneven(i, 0.45, 0.85, 5),
					ends: 0.3,
					repeat: [1, 1],
					erode: [
						[0, 0],
						[0.4, 0.1],
						[1, 1]
					]
				}
			}
		}),
		flames(fire, 2.6, 18, 1.3, 0.8),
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
			// (how far she burns: gusts of it that run round her at their own pace, torn off before they meet)
			...[0, 1, 2, 3].map((i): FxPart => ({
				band: {
					...burningUp(i % 2 ? phoenix : fire),
					from: BURNS * uneven(i, 0.72, 0.9),
					to: BURNS * uneven(i, 0.95, 1.06, 1),
					rise: uneven(i, 0.5, 1.15, 2),
					arc: uneven(i, 0.7, 1.15, 3),
					ends: [0.7, 0.12],
					repeat: [2, 1],
					turn: i * 1.57 + uneven(i, -0.3, 0.3, 4),
					spin: 1.5 + uneven(i, -0.25, 0.25, 5),
					fadeIn: 0.3,
					fade: 0.5
				}
			})),
			flames(fire, BURNS * 0.9, 0, 0.9, 0.5, { bursts: undefined, rate: 14, front: 0.3 }),
			// her own feathers, carried round in it alight
			...[0, 1, 2, 3, 4].map((i): FxPart => ({
				offset: [0, uneven(i, 0.5, 1.9, 8), 0],
				orbit: { radius: BURNS * uneven(i, 0.65, 1, 9), turns: uneven(i, 0.35, 0.6, 10), phase: i / 5 + uneven(i, -0.06, 0.06, 11) },
				particles: {
					...mine('quill'),
					rate: 9,
					lifetime: [0.3, 0.55],
					speed: [0.2, 0.9],
					angle: [0, 6.28],
					rotation: [-3, 3],
					size: [
						[0, 0.75],
						[1, 0.3]
					],
					color: [hot(phoenix.light, 1.6), hot(fire.body, 1.6)],
					alpha: [
						[0, 0],
						[0.15, 1],
						[0.6, 0.9],
						[1, 0]
					],
					erode: true,
					blend: 'alpha'
				}
			})),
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
		cast: 'cinderhart:heartfire',
		on: 'caster',
		zone: 'cinderhart:pour',
		turns: 'cinderhart:pour-body',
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
		on: 'caster',
		zone: 'cinderhart:trail',
		quiet: true
	}),
	// (seen by the fire itself)
	'rc.pouring': wears(fire.body),
	'rc.ownfire': wears(phoenix.body, 'cinderhart:ownfire'),
	'rc.banking': wears(fire.body, 'cinderhart:banking'),
	'rc.coals': wears(fire.body, 'cinderhart:coals'),
	'rc.alight': wears(fire.body, 'cinderhart:alight'),
	'rc.scorched': wears(fire.light, 'cinderhart:scorched'),
	'rc.aflame': wears(phoenix.body, 'cinderhart:aflame', 'cinderhart:cools'),
	'rc.ashka.risen': wears(phoenix.body, 'cinderhart:risen')
}
