/** Bram, the Herdfather: antlers of old bone, moss off the graves, and the herds that are dead, in a pale green light */
import type { FxPart } from '@v12-engine/client'
import {
	after,
	arrows,
	before,
	BEFORE,
	clouding,
	cracked,
	dusted,
	fan,
	flare,
	glows,
	halo,
	hot,
	impact,
	lit,
	mine,
	moting,
	over,
	own,
	type Palette,
	raised,
	ribbon,
	rising,
	shared,
	shock
} from './parts'
import { clods as torn, lasts, once, placed, shakes, shown, strewn, swing } from './jungleParts'
import { CHEER, type Effects, spell, type Spells, ULTIMATE, wears } from './style'

const bone: Palette = { deep: '#6a4a24', body: '#e0bc78', light: '#fff0c8', heart: '#ffffff' }
const moss: Palette = { deep: '#1e5a1c', body: '#62c83c', light: '#d4ff8c', heart: '#fbffe8' }
/** What is left of the herds */
const ghost: Palette = { deep: '#1c6a5a', body: '#4ae0b0', light: '#c4ffe6', heart: '#ffffff' }
const DUST = '#b39a72'
const TURF = ['#6b4a2a', '#5a8a2c'] as const

/** His antlers, in light: they come up from under somebody, past their size, and are gone */
const antlers = (of: Palette, size: number, time: number, from: number, to: number): FxPart[] =>
	(
		[
			[1.16, hot(of.body, 1.5), 0.75],
			[1, hot(of.light, 1.5), 1]
		] as const
	).map(([share, color, alpha]) => ({
		offset: [0, from, 0],
		for: time,
		particles: {
			...mine('antlers'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			direction: [0, 1, 0],
			speed: ((to - from) / time) * 2.4,
			velocity: [
				[0, 1],
				[0.35, 0.5],
				[0.6, 0.1],
				[1, 0]
			],
			size: [
				[0, size * share * 0.45],
				[0.25, size * share * 1.1],
				[0.45, size * share],
				[1, size * share * 1.04]
			],
			color,
			alpha: [
				[0, 0],
				[0.08, alpha],
				[0.6, alpha],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE * 1.6
		}
	}))
/** Clods thrown up by a hoof */
const clods = (count: number, speed: number, size = 0.46): FxPart => torn(TURF, count, speed, size)

/** Dust and grass the maul drags along over the ground */
const blown = (way: number): FxPart => ({
	...clouding(DUST, 60, 0.6, 2.4, 0.5, {
		shape: { type: 'box', size: [1.4, 0.05, 0.5] },
		direction: [
			[way * 0.5, 0.1, 0.2],
			[way, 0.3, 0.6]
		]
	}),
	offset: [0, 0.1, 1],
	for: 0.1
})
/** What a ghost of the herds is made of, blown back off it */
const streams = (wide: number, long: number): FxPart[] =>
	(
		[
			[1, ghost.body, 1, 0.8],
			[0.62, ghost.light, 0.72, 0.9]
		] as const
	).map(([share, color, far, alpha]) => ({
		offset: [0, 0.9, 0],
		band: {
			shape: 'along',
			facing: 'camera',
			...own('tail'),
			from: -long * far,
			to: 1.3,
			width: wide * share,
			color: hot(color, 1.25),
			alpha,
			fadeIn: 0.12,
			fade: 0.3
		}
	}))

/** The light of the dead over a body: it takes the colour of the living off it */
const ghostly = (size: number): FxPart => ({
	offset: [0, 1, 0.2],
	particles: {
		...shared('glow', 'soft'),
		rate: 12,
		lifetime: 0.3,
		speed: 0,
		size: [[0, size * 0.9, size]],
		color: hot(ghost.body, 1.3),
		alpha: [
			[0, 0],
			[0.5, 0.6],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE * 1.3,
		local: true
	}
})
/** The note of a horn, thrown out of it */
const notes = (count: number): FxPart => ({
	offset: [0, 2.6, 0],
	particles: {
		...own('horn_note'),
		flipbook: { columns: 2, rows: 1, upright: true, fps: 0, random: true },
		shape: { type: 'ring', radius: 0.8 },
		bursts: [{ at: 0, count }],
		lifetime: [0.7, 1.1],
		speed: [3, 6],
		drag: 0.5,
		size: [
			[0, 0.25],
			[0.3, 0.65],
			[1, 0.5]
		],
		angle: [-0.3, 0.3],
		color: [bone.light, bone.body],
		alpha: [
			[0, 1],
			[0.6, 1],
			[1, 0]
		],
		blend: 'alpha'
	}
})

const RADIUS = 3
/** How far behind it a bellwether is followed, and how long what it treads stays green: that far */
const TRAIN = { long: 9, wide: 3, seconds: 9 / 4.9 }
export const effects: Effects = {
	// the maul, from one side and from the other: broad and slow, and the wind of it in the grass
	'herdfather:blow': once(...swing(bone, 1.95, { arc: 2.7, tip: 0.1, roll: 0.3, broad: 0.55, time: 0.34, high: 1.35 }), blown(1)),
	'herdfather:blow-back': once(...swing(bone, 1.95, { arc: 2.7, way: -1, tip: 0.06, roll: 0.3, broad: 0.55, time: 0.34, high: 1.35 }), blown(-1)),
	// both hands, over the head and into the ground: moss light in it
	'herdfather:blow-hard': once(
		...swing(moss, 2.2, { arc: 1.7, tip: 0.35, broad: 0.8, time: 0.4, high: 1.7 }),
		...placed(0, 0, 1.35, ...cracked(0.95, 1.6), shock(bone, 1.5, 0.35, { broad: 0.5 }), ...dusted(DUST, 1.1, 5), clods(10, 5, 0.34)),
		shakes(0.08, 0.18)
	),
	'herdfather:blow-hits': once(...impact(bone, 0.95), ...dusted(DUST, 0.8, 4), clods(5, 4, 0.26)),
	'herdfather:blow-hits-hard': once(...impact(bone, 1.45), ...antlers(moss, 2.1, 0.4, 0.5, 1.5), ...dusted(DUST, 1.3, 6), clods(12, 6, 0.4)),

	// what he walks up, a step at a time
	'herdfather:road': lasts(
		...raised(0.35, ribbon(moss.body, 1, 0.5, 0.55), ribbon(moss.light, 0.35, 0.35, 0.8)),
		clouding(DUST, 7, 0.7, 0.5, 0.7, { shape: { type: 'cylinder', radius: 0.5, height: 0.1 }, direction: [0, 0.5, 0] }),
		moting(moss, 5, 0.2, { radius: 0.6, high: 0.6, up: 0.8 })
	),
	'herdfather:arrives': once(...impact(bone, 1.2), ...antlers(moss, 2.2, 0.4, 0.8, 1.7), ...dusted(DUST, 1.5, 5), { shake: 0.1 }),

	'herdfather:digs': {
		params: { time: 0.3 },
		parts: [
			{
				for: (p) => p.time as number,
				...clouding(DUST, 34, 0.8, 1.6, 0.6, {
					shape: { type: 'cylinder', radius: 0.7, height: 0.1 },
					direction: [
						[-0.4, 0.3, -1],
						[0.4, 0.8, -0.4]
					]
				})
			},
			clods(8, 4, 0.22)
		]
	},
	'herdfather:antlertoss': once(
		...antlers(bone, 2.5, 0.5, 0.3, 2.3),
		...before(0.9, flare(bone, 2.4, 0.14)),
		// (up off the ground, with them in the middle of it)
		{
			for: 0.45,
			band: {
				...own('wind'),
				from: [0.6, 1.1],
				to: [0.9, 1.7],
				rise: [
					[0, 0.3],
					[0.5, 3],
					[1, 3.4]
				],
				repeat: [2, 1],
				spin: 9,
				color: bone.light,
				alpha: [
					[0, 1],
					[0.5, 0.8],
					[1, 0]
				]
			}
		},
		...dusted(DUST, 1.9, 5),
		clods(14, 6.5),
		lit(bone.body, 1, 5, 0.25),
		{ shake: 0.16 },
		// (and down behind him)
		...after(0.5, ...dusted(DUST, 1.9, 9), ...cracked(1.5, 2), clods(14, 6), { shake: 0.2 })
	),
	'herdfather:overback': { length: 0.55, parts: raised(0.9, ribbon(bone.light, 1, 0.3, 0.75), clouding(DUST, 18, 0.8, 0.4, 0.7)) },

	'herdfather:stamps': once(
		shock(moss, RADIUS, 0.45),
		...dusted(DUST, 1.9, 6),
		clods(16, 5.5),
		rising(moss, RADIUS * 0.8, 16, 1, 0.24),
		lit(moss.body, 1.1, 6, 0.35),
		{ shake: 0.14 }
	),
	'herdfather:gravemoss': {
		params: { time: 6 },
		loop: true,
		stop: 'fade',
		fade: 0.5,
		parts: [
			// (it grows out from his hoof, and withers from its edge in)
			{
				for: (p) => p.time as number,
				band: {
					shape: 'along',
					...mine('moss'),
					ground: true,
					from: -RADIUS * 1.06,
					to: RADIUS * 1.06,
					width: RADIUS * 2.12,
					color: [
						[0, hot('#ffffff', 1.3)],
						[0.1, '#ffffff'],
						[1, '#ffffff']
					],
					erode: [
						[0, 1],
						[0.09, 0],
						[0.9, 0],
						[1, 1]
					],
					soft: 0.25,
					lit: true
				}
			},
			// a light that beats out through it, as often as it heals to be seen
			{
				for: 1.2,
				...shock(moss, RADIUS * 0.97, 1.2, { broad: 0.3 })
			},
			{
				offset: [0, 0.1, 0],
				band: {
					...own('beams'),
					from: RADIUS * 0.97,
					to: RADIUS * 1.0,
					rise: 0.55,
					repeat: [7, 1],
					spin: 0.12,
					color: hot(moss.light, 1.2),
					far: moss.body,
					alpha: 0.65,
					fadeIn: 0.4,
					fade: 0.4
				}
			},
			{
				offset: [0, 0.1, 0],
				particles: {
					texture: 'plus',
					shape: { type: 'cylinder', radius: RADIUS * 0.85, height: 0.1 },
					direction: [0, 1, 0],
					rate: 9,
					lifetime: [0.9, 1.4],
					speed: [0.7, 1.3],
					size: [
						[0, 0],
						[0.2, 0.2, 0.34],
						[1, 0.1]
					],
					color: [moss.heart, moss.light],
					alpha: [
						[0, 1],
						[0.6, 0.9],
						[1, 0]
					],
					blend: 'alpha'
				}
			}
		]
	},

	'herdfather:breath': {
		params: { time: 0.3 },
		parts: [
			{
				for: (p) => p.time as number,
				band: {
					...own('wind'),
					from: [2.4, 0.3],
					to: [2.8, 0.5],
					rise: [0.6, 2.2],
					repeat: [3, 1],
					spin: 3,
					color: bone.light,
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 0.9]
					]
				}
			}
		]
	},
	'herdfather:gatherhorn': once(
		...antlers(ghost, 2.6, 0.5, 1.6, 2.9),
		strewn(mine('moss'), 40, 1.5, 0.9, { lit: true, shape: { type: 'box', size: [1.6, 0, 2.4] } }),
		...raised(2.4, flare(bone, 2, 0.15)),
		...dusted(DUST, 1.3, 5),
		lit(ghost.body, 1, 7, 0.5)
	),
	// the ram with the bell, and the green it treads, as far back as it is followed
	'herdfather:bellwether': {
		loop: true,
		stop: 'fade',
		fade: 0.4,
		parts: [
			{ model: { src: 'folk/thunderram.glb', clip: 'Walking_A', loop: true, turn: 0, scale: 1.7, fadeIn: 0.25, fade: 0.4 } },
			...streams(2.4, 2.6),
			ghostly(3.4),
			{
				offset: [0, 1.5, 1],
				particles: {
					...mine('antlers'),
					rate: 16,
					lifetime: 0.1,
					speed: 0,
					size: 2,
					color: hot(ghost.light, 1.5),
					alpha: 0.95,
					blend: 'alpha',
					front: BEFORE,
					local: true
				}
			},
			over(mine('sign_bell'), hot(bone.body, 1.7), 1.25, 3.4),
			glows(ghost.body, 1, 5),
			// (it rings: as the drums of the mountain do, in waves with a broken edge)
			{
				offset: [0, 1.3, 1.5],
				particles: {
					...mine('drumskin'),
					rate: 1.3,
					lifetime: 0.7,
					speed: 0,
					size: [
						[0, 0.5],
						[1, 4.2]
					],
					color: hot(bone.light, 1.5),
					alpha: [
						[0, 0.8],
						[0.5, 0.35],
						[1, 0]
					],
					blend: 'alpha',
					front: BEFORE,
					local: true
				}
			},
			strewn(mine('moss'), 5, 2.5, TRAIN.seconds, { lit: true, shape: { type: 'box', size: [1, 0, 0] } }),
			...[-1, 1].map((side) => ({
				...strewn(mine('moss'), 4, 0.9, TRAIN.seconds, { lit: true, shape: { type: 'box', size: [0.5, 0, 0] } }),
				offset: [side * (TRAIN.wide - 0.3), 0.07, 0] as [number, number, number]
			})),
			{
				offset: [0, 0.2, 0],
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'box', size: [TRAIN.wide * 1.8, 0.1, 0.4] },
					direction: [0, 1, 0],
					rate: 26,
					lifetime: [0.9, TRAIN.seconds],
					speed: [0.3, 0.9],
					noise: 0.4,
					size: [
						[0, 0],
						[0.2, 0.16, 0.3],
						[1, 0]
					],
					color: [hot(moss.light, 1.5), hot(ghost.light, 1.4)],
					blend: 'alpha'
				}
			}
		]
	},
	'herdfather:butts': once(
		...impact(ghost, 1.5),
		shown(mine('antlers'), ghost.light, 2.6, 0.45, { high: 1.2 }),
		...before(1.2, shown(mine('sign_bell'), bone.light, 1.1, 0.6, { high: 1.6 })),
		...dusted(DUST, 1.4, 6),
		clods(9, 5.5),
		lit(ghost.body, 1, 6, 0.3),
		shakes(0.14)
	),
	// (wind at the heels, and a bell over the head that says what nobody can do to them)
	'herdfather:mustered': lasts(
		arrows(true, hot(moss.light, 1.3), 6),
		strewn(mine('moss'), 7, 0.75, 0.8, { lit: true }),
		...raised(0.3, ribbon(moss.light, 0.8, 0.45, 0.7)),
		over(mine('sign_bell'), hot(bone.light, 1.4), 0.62, 2.95)
	),
	// called back: the horn, and the way they come
	'herdfather:turns': once(
		...antlers(ghost, 3.4, 0.6, 3, 4.4),
		...[0, 0.12].flatMap((at) =>
			after(at, { ...fan(ghost, 6, 2.2, 0.5, { color: hot(ghost.body, 1.5), far: hot(ghost.light, 1.2), alpha: 0.7 }), offset: [0, 0.1, 0] })
		),
		...raised(2.6, flare(bone, 2.4, 0.15)),
		notes(10),
		lit(bone.body, 1, 8, 0.4),
		shakes(0.2, 0.5)
	),

	'herdfather:drums': {
		params: { time: 0.6 },
		parts: [
			...[0, 0.18, 0.36, 0.52].flatMap((at) =>
				after(at, {
					for: 0.4,
					band: {
						...own('shockwave'),
						ground: true,
						from: [0.6, 4.3],
						to: [1.2, 5],
						repeat: [7, 1],
						color: ghost.light,
						far: ghost.body,
						alpha: [
							[0, 0.9],
							[1, 0]
						]
					}
				})
			),
			{
				for: (p) => p.time as number,
				...clouding(DUST, 44, 1, 1, 0.9, { shape: { type: 'box', size: [10, 0.1, 2] }, direction: [0, 1, 0] })
			},
			{
				for: (p) => p.time as number,
				...moting(ghost, 60, 0.3, { radius: 4.2, high: 0.3, up: 2.4 })
			},
			{ shake: { strength: 0.3, time: 0.8 } }
		]
	},
	'herdfather:stampede': once(
		...antlers(ghost, 5, 1, 3, 5.4),
		...raised(1.6, flare(ghost, 4, 0.16)),
		shock(ghost, 5, 0.5, { broad: 0.3 }),
		...dusted(DUST, 4, 9),
		lit(ghost.body, 1.5, 11, 0.8),
		{ shake: { strength: 0.45, time: 1.4 } }
	),
	'herdfather:ram': {
		loop: true,
		stop: 'fade',
		fade: 0.3,
		parts: [
			{ model: { src: 'folk/thunderram.glb', clip: 'Running_A', loop: true, turn: 0, scale: 1.25, fadeIn: 0.2, fade: 0.35 } },
			...streams(2.3, 4),
			ghostly(2.6),
			{
				offset: [0, 1.35, 0.9],
				particles: {
					...mine('antlers'),
					rate: 16,
					lifetime: 0.1,
					speed: 0,
					size: 1.35,
					color: hot(ghost.light, 1.5),
					alpha: 0.9,
					blend: 'alpha',
					front: BEFORE,
					local: true
				}
			},
			...raised(0.15, ribbon(ghost.body, 1.5, 0.5, 0.45)),
			// (the ground after them)
			{
				offset: [0, 0.06, 0],
				particles: {
					texture: 'soft',
					rate: 11,
					shape: { type: 'box', size: [0.5, 0, 0] },
					lifetime: 1.5,
					speed: 0,
					billboard: 'flat',
					size: 0.62,
					color: '#1c2414',
					alpha: [
						[0, 0.7],
						[0.5, 0.5],
						[1, 0]
					],
					blend: 'alpha'
				}
			},
			{ ...clouding('#a9b89a', 11, 1, 1.4, 0.8, { shape: { type: 'sphere', radius: 0.4 } }), offset: [0, 0.1, -0.6] }
		]
	},
	'herdfather:runover': once(...impact(ghost, 1.5), ...antlers(ghost, 1.7, 0.4, 0.6, 1.7), ...dusted(DUST, 1.7, 5), clods(12, 6.5), { shake: 0.16 }),
	'herdfather:trampled': lasts(
		...[0, 1, 2].map((i): FxPart => ({
			offset: [0, 1.1, 0],
			orbit: { radius: 0.6, turns: 0.9, phase: i / 3 },
			particles: {
				...own('sign_star'),
				rate: 14,
				lifetime: 0.11,
				speed: 0,
				size: 0.46,
				color: hot(ghost.light, 1.2),
				alpha: 1,
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		})),
		...halo(ghost, 1, 1.2),
		clouding(DUST, 5, 0.6, 0.4, 0.7)
	)
}

export const spells: Spells = {
	longroad: spell(moss.body, undefined, { hits: 'herdfather:arrives' }, { quiet: true }),
	antlertoss: spell(
		bone.body,
		'Melee_2H_Attack_Chop',
		{ stirs: 'herdfather:digs', cast: 'herdfather:antlertoss', on: 'target' },
		{ fx: 'herdfather:overback', quiet: true }
	),
	gravemoss: spell(
		moss.body,
		'Melee_2H_Attack_Chop',
		{
			stirs: 'herdfather:digs',
			cast: 'herdfather:stamps',
			on: 'caster',
			zone: 'herdfather:gravemoss'
		},
		{ quiet: true }
	),
	gatherhorn: spell(
		bone.body,
		CHEER,
		{
			stirs: 'herdfather:breath',
			cast: 'herdfather:gatherhorn',
			on: 'caster',
			flies: 'herdfather:bellwether',
			offBody: true,
			flat: 0,
			hits: 'herdfather:butts'
		},
		{ quiet: true }
	),
	stampede: spell(ghost.body, ULTIMATE, {
		stirs: 'herdfather:drums',
		cast: 'herdfather:stampede',
		on: 'caster',
		flies: 'herdfather:ram',
		offBody: true,
		flat: 0,
		hits: 'herdfather:runover',
		// (the second press only calls them back)
		secret: 1.9
	}),
	'rc.herdturns': spell(ghost.body, undefined, { strike: 'herdfather:turns' }),
	'rc.longroad': wears(moss.body, 'herdfather:road'),
	'rc.tossed': wears(bone.body, 'st:stunned'),
	'rc.mustered': wears(moss.body, 'herdfather:mustered'),
	'rc.trampled': wears(ghost.body, 'herdfather:trampled')
}
