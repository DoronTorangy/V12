/** Bram, the Herdfather: antlers of old bone, moss off the graves, and the herds that are dead, in a pale green light */
import type { FxDef, FxPart } from '@v12-engine/client'
import {
	after,
	arrows,
	BEFORE,
	before,
	clouding,
	dusted,
	flare,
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
	shock,
	stamp
} from './parts'
import { CHEER, type Effects, spell, type Spells, ULTIMATE, wears } from './style'

const bone: Palette = { deep: '#6a4a24', body: '#e0bc78', light: '#fff0c8', heart: '#ffffff' }
const moss: Palette = { deep: '#1e5a1c', body: '#62c83c', light: '#d4ff8c', heart: '#fbffe8' }
/** What is left of the herds */
const ghost: Palette = { deep: '#1c6a5a', body: '#4ae0b0', light: '#c4ffe6', heart: '#ffffff' }
const DUST = '#b39a72'
const TURF = ['#6b4a2a', '#5a8a2c']

const once = (...parts: FxPart[]): FxDef => ({ parts })
const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })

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
const clods = (count: number, speed: number, size = 0.46): FxPart => ({
	offset: [0, 0.15, 0],
	particles: {
		...own('shard'),
		fallback: 'dot',
		flipbook: { columns: 4, rows: 1, fps: 0, random: true },
		shape: { type: 'hemisphere', radius: 0.5 },
		bursts: [{ at: 0, count }],
		lifetime: [0.5, 0.9],
		speed: [speed * 0.4, speed],
		gravity: 12,
		size: [
			[0, size * 0.5, size],
			[0.8, size * 0.5, size],
			[1, 0]
		],
		angle: [0, 6.28],
		rotation: [-8, 8],
		color: [[0, TURF[0], TURF[1]]],
		blend: 'alpha',
		lit: true
	}
})

const RADIUS = 3
export const effects: Effects = {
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
		...after(0.5, ...dusted(DUST, 1.9, 9), shock(bone, 1.9, 0.4, { broad: 0.7 }), clods(14, 6), { shake: 0.2 })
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
		...antlers(bone, 3.4, 1, 3.4, 4.9),
		// the call, three times, as far as it is heard
		...[0, 0.16, 0.32].flatMap((at, i) => after(at, shock(i % 2 ? moss : bone, 8, 0.65, { broad: 0.14 }))),
		stamp(
			'sigil_wind',
			[
				[0, bone.heart],
				[0.3, hot(bone.light, 1.3)],
				[1, hot(moss.body, 1.2)]
			],
			2.4,
			1.1,
			{ spin: 0.6 }
		),
		...raised(2.4, flare(bone, 2.2, 0.15)),
		{
			offset: [0, 2.6, 0],
			particles: {
				...own('horn_note'),
				flipbook: { columns: 2, rows: 1, upright: true, fps: 0, random: true },
				shape: { type: 'ring', radius: 0.8 },
				bursts: [{ at: 0, count: 8 }],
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
		},
		lit(bone.body, 1, 8, 0.6)
	),
	'herdfather:mustered': lasts(arrows(true, hot(moss.light, 1.2), 5), ...halo(moss, 0.95, 1.5), ...raised(0.3, ribbon(moss.light, 0.7, 0.4, 0.6))),
	// (the next blow is in them: small antlers over the head, and a light at the breast)
	'herdfather:charging': lasts(over(mine('antlers'), hot(bone.light, 1.5), 1.05, 2.95), moting(bone, 7, 0.2, { radius: 0.5, high: 1.2, up: 1.2 })),
	'herdfather:charged': once(...antlers(bone, 1.9, 0.35, 0.9, 1.5), ...impact(bone, 1)),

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
			// (the light it is made of, blown back off it)
			...[
				[1, ghost.body, 2.9, 0.8],
				[0.62, ghost.light, 2.1, 0.9]
			].map(([share, color, long, alpha]): FxPart => ({
				offset: [0, 0.9, 0],
				band: {
					shape: 'along',
					facing: 'camera',
					...own('tail'),
					from: -(long as number) * 1.4,
					to: 1.3,
					width: 2.3 * (share as number),
					color: hot(color as string, 1.25),
					alpha: alpha as number,
					fadeIn: 0.12,
					fade: 0.3
				}
			})),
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
	gatherhorn: spell(bone.body, CHEER, { stirs: 'herdfather:breath', cast: 'herdfather:gatherhorn', on: 'caster' }, { quiet: true }),
	stampede: spell(ghost.body, ULTIMATE, {
		stirs: 'herdfather:drums',
		cast: 'herdfather:stampede',
		on: 'caster',
		flies: 'herdfather:ram',
		offBody: true,
		flat: 0,
		hits: 'herdfather:runover'
	}),
	'rc.longroad': wears(moss.body, 'herdfather:road'),
	'rc.tossed': wears(bone.body, 'st:stunned'),
	'rc.mustered': wears(moss.body, 'herdfather:mustered'),
	'rc.charging': wears(bone.body, 'herdfather:charging', 'herdfather:charged'),
	'rc.trampled': wears(ghost.body, 'herdfather:trampled')
}
