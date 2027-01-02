/** Mother Rend: bones and birth. Her ribs run over the ground, what she plants beats in an amber light, and small hands come up when she calls */
import type { FxBand, FxDef, FxPart } from '@v12-engine/client'
import {
	after,
	BEFORE,
	before,
	cloud,
	clouding,
	dusted,
	flare,
	hot,
	lit,
	mine,
	over,
	own,
	type Palette,
	raised,
	shared,
	shock,
	slashed,
	sparks,
	splash
} from './parts'
import { type Effects, spell, type Spells, ULTIMATE, wears } from './style'

const gore: Palette = { deep: '#5a0c10', body: '#d42c28', light: '#ff9a78', heart: '#fff0dc' }
/** (the same, and never pale: pale blood is pink on grass) */
const blood: Palette = { deep: '#5a0c10', body: '#a81818', light: '#d83028', heart: '#ff6a50' }
/** The light a child of hers lies in */
const amber: Palette = { deep: '#8a3408', body: '#ff8a24', light: '#ffd070', heart: '#fff8e0' }
const BONE = '#f0dcb8'
const DUST = '#8a6a54'
const FLESH = '#c88a78'

const once = (...parts: FxPart[]): FxDef => ({ parts })
const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
const winding = (...parts: FxPart[]): FxDef => ({ params: { time: 0.35 }, parts })

/** A pool of blood that spreads and sinks in */
const pool = (radius: number, time: number, alpha = 0.8): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		...own('pool'),
		ground: true,
		from: [
			[0, -radius * 0.3],
			[0.2, -radius],
			[1, -radius]
		],
		to: [
			[0, radius * 0.3],
			[0.2, radius],
			[1, radius]
		],
		width: [
			[0, radius * 0.6],
			[0.2, radius * 2],
			[1, radius * 2]
		],
		color: [gore.body, gore.deep],
		alpha: [
			[0, alpha],
			[0.6, alpha],
			[1, 0]
		]
	}
})
/** Small clawed hands that reach up in a ring, and are drawn down again */
const reaching = (radius: number, high: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...mine('hands'),
		from: radius,
		to: radius * 0.86,
		rise: [
			[0, 0.05],
			[0.2, high * 1.15],
			[0.35, high * 0.92],
			[0.5, high * 1.05],
			[0.7, high],
			[1, 0.05]
		],
		repeat: [Math.max(2, Math.round((radius * 6.28) / (high * 1.6))), 1],
		color: gore.body,
		far: '#ffd8c0',
		...more
	}
})
/** The child itself, curled up, in front of whoever carries it */
const child = (
	size: number,
	more: Partial<Extract<FxPart, { particles: unknown }>['particles']>
): Extract<FxPart, { particles: unknown }>['particles'] => ({
	...mine('child'),
	bursts: [{ at: 0, count: 1 }],
	speed: 0,
	size,
	color: hot(amber.light, 1.7),
	blend: 'alpha',
	front: BEFORE * 1.4,
	local: true,
	...more
})

const SCREAM = 5.5
const WIDE = 1.4
const STRIDE = 5

export const effects: Effects = {
	'motherrend:bends': winding({
		for: (p) => p.time as number,
		...clouding(DUST, 30, 0.7, 1, 0.5, { shape: { type: 'cylinder', radius: 0.8, height: 0.1 } })
	}),
	// her ribs, laid down one after the other along the way she goes, and standing there a moment
	'motherrend:ribs': once(
		{
			for: 1,
			band: {
				shape: 'along',
				...mine('ribs'),
				ground: true,
				from: 0,
				to: [
					[0, 0.4],
					[0.33, STRIDE],
					[1, STRIDE]
				],
				width: 2.4,
				repeat: [1.5, 1],
				color: [hot(BONE, 1.2), '#b89a80'],
				alpha: [
					[0, 1],
					[0.65, 1],
					[1, 0]
				],
				ends: [0.02, 0.06]
			}
		},
		{
			for: 0.8,
			band: {
				shape: 'along',
				...own('pool'),
				ground: true,
				from: 0,
				to: [
					[0, 0.4],
					[0.4, STRIDE],
					[1, STRIDE]
				],
				width: 1.5,
				color: gore.deep,
				alpha: [
					[0, 0.6],
					[0.5, 0.6],
					[1, 0]
				]
			}
		}
	),
	'motherrend:rushes': {
		length: 0.5,
		parts: [
			// (the cage she runs on, round her)
			...[-1, 1].map((side): FxPart => ({
				offset: [0, 0.9, 0],
				band: {
					shape: 'along',
					...mine('ribs'),
					from: -1.6,
					to: 1.3,
					width: 2,
					turn: side * 0.16,
					scroll: [-3, 0],
					color: hot(BONE, 1.15),
					alpha: 0.8,
					fadeIn: 0.05,
					fade: 0.12,
					ends: 0.15
				}
			})),
			{ ...clouding(DUST, 26, 0.7, 0.8, 0.6, { shape: { type: 'cylinder', radius: 0.5, height: 0.1 } }) }
		]
	},
	'motherrend:stops': once(...dusted(DUST, 1.5, 5), { shake: 0.08 }),
	'motherrend:gores': once(...slashed(gore, 1.1, 1.5), ...before(1, splash(blood, 3, 1.6, 0.26, 0.5)), { flash: { color: '#ff9a78', time: 0.1 } }),

	'motherrend:plants': winding({
		for: (p) => p.time as number,
		particles: {
			...shared('glow', 'soft'),
			rate: 30,
			lifetime: 0.16,
			speed: 0,
			size: [0.5, 1.5],
			color: amber.body,
			alpha: 0.8,
			blend: 'alpha',
			front: BEFORE,
			local: true
		}
	}),
	'motherrend:planted': once(
		...before(1.4, flare(amber, 2, 0.14), sparks(amber, { count: 12, speed: 6, size: 0.2, life: 0.4 }), splash(blood, 3, 1.5, 0.26, 0.5)),
		pool(1.3, 1.4, 0.6)
	),
	// it grows in them, and its heart is seen to beat
	'motherrend:carrying': lasts(
		{
			offset: [0, 1.25, 0],
			particles: {
				...shared('glow', 'soft'),
				rate: 2.4,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.5,
				speed: 0,
				size: [
					[0, 1.3],
					[0.25, 2.3],
					[1, 1.5]
				],
				color: amber.body,
				alpha: [
					[0, 0],
					[0.25, 0.85],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{
			offset: [0, 1.25, 0],
			particles: child(1, {
				bursts: [{ at: 0, count: 1 }],
				rate: 2.4,
				lifetime: 0.52,
				size: [
					[0, 1],
					[0.25, 1.2],
					[1, 1]
				],
				alpha: [
					[0, 0],
					[0.2, 1],
					[0.75, 1],
					[1, 0]
				]
			})
		},
		// veins that have taken hold of the ground under them
		{
			band: {
				...own('suckers'),
				ground: true,
				from: 0.35,
				to: 0.95,
				repeat: [3, 1],
				spin: 0.2,
				color: gore.body,
				alpha: 0.85,
				fadeIn: 0.4,
				fade: 0.3
			}
		},
		{
			offset: [0, 1, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.4, height: 0.5 },
				rate: 7,
				lifetime: [0.35, 0.55],
				speed: [0.1, 0.4],
				gravity: 8,
				size: [0.26, 0.14],
				color: [hot(gore.body, 1.3), gore.deep],
				blend: 'alpha',
				front: BEFORE
			}
		}
	),
	'motherrend:born': once(
		...raised(
			1.5,
			flare(amber, 3, 0.16),
			{
				for: 0.5,
				particles: child(1.2, {
					lifetime: 0.5,
					local: false,
					size: [
						[0, 1.2],
						[0.3, 2.6],
						[1, 3]
					],
					color: [hot(amber.heart, 1.4), hot(amber.body, 1.4)],
					alpha: [
						[0, 1],
						[0.4, 0.9],
						[1, 0]
					]
				})
			},
			splash(blood, 5, 2.4, 0.34, 0.7),
			sparks(amber, { count: 14, speed: 8, size: 0.2 })
		),
		pool(1.9, 2),
		shock(gore, 1.9, 0.4),
		lit(amber.body, 0.9, 5, 0.3),
		{ shake: 0.1 }
	),

	'motherrend:breathes': winding({
		offset: [0, 1.9, 0],
		for: (p) => p.time as number,
		band: {
			...own('wind'),
			facing: 'camera',
			from: [1.9, 0.3],
			to: [2.3, 0.5],
			repeat: [2, 1],
			spin: 9,
			color: gore.light,
			far: gore.body,
			alpha: [
				[0, 0],
				[0.4, 0.9],
				[1, 1]
			]
		}
	}),
	// wave after wave of it, each as wide as the cone, until they lie down at its end
	'motherrend:scream': once(
		...[0, 0.16].map((at, i): FxPart => ({
			at,
			for: 0.6,
			band: {
				...mine('scream'),
				ground: true,
				from: [
					[0, 0],
					[0.4, 0.3],
					[1, 1.6]
				],
				to: [
					[0, 0.9],
					[0.4, SCREAM * (1 - i * 0.16)],
					[1, SCREAM]
				],
				arc: WIDE,
				ends: 0.03,
				repeat: [0.8, 1],
				color: [hot(i ? amber.light : gore.light, 1.5), hot(i ? amber.body : gore.body, 1.6)],
				alpha: [
					[0, 1],
					[0.6, 1],
					[1, 0]
				]
			}
		})),
		// (and the same standing at the height of their heads, so that it goes through them and not under them)
		{
			offset: [0, 1.5, 0],
			for: 0.42,
			band: {
				...mine('scream'),
				from: [0, SCREAM * 0.5],
				to: [0.8, SCREAM],
				arc: WIDE,
				ends: 0.06,
				repeat: [0.6, 1],
				color: [hot(gore.heart, 1.5), hot(gore.light, 1.4)],
				alpha: [
					[0, 0.9],
					[0.5, 0.7],
					[1, 0]
				]
			}
		},
		{
			at: 0.1,
			for: 1.1,
			band: {
				...own('furrow'),
				ground: true,
				from: 0.8,
				to: SCREAM,
				arc: WIDE,
				ends: 0.1,
				repeat: [3, 1],
				color: '#a07060',
				alpha: [
					[0, 0.5],
					[0.4, 0.45],
					[1, 0]
				]
			}
		},
		...raised(1.9, flare(gore, 2, 0.14)),
		lit(gore.body, 0.9, 6, 0.3),
		{ shake: 0.16 }
	),
	'motherrend:screamed': once(
		...before(1.5, flare(gore, 1.9, 0.13), sparks(gore, { count: 12, speed: 7, size: 0.2, life: 0.4 }), splash(blood, 2, 1.3, 0.24, 0.5)),
		{ flash: { color: '#ff9a78', time: 0.12 } }
	),
	// torn open: the wound is over them, and they bleed light
	'motherrend:rent': lasts(
		over(mine('sign_wound'), hot(gore.body, 1.6), 0.85),
		{
			offset: [0, 1.1, 0],
			particles: {
				...mine('claws'),
				rate: 1.6,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.62,
				speed: 0,
				angle: [0.4, 1.1],
				size: [
					[0, 0.7],
					[0.2, 1.5],
					[1, 1.4]
				],
				color: [hot(gore.light, 1.4), hot(gore.body, 1.5)],
				alpha: [
					[0, 0],
					[0.2, 0.95],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{ band: { ...mine('aim_line'), ground: true, from: 0.7, to: 0.98, color: hot(gore.body, 1.3), alpha: 0.5, fadeIn: 0.15, fade: 0.3 } }
	),

	'motherrend:calls': winding(
		{
			for: (p) => p.time as number,
			band: {
				shape: 'along',
				...own('pool'),
				ground: true,
				from: [-0.4, -3],
				to: [0.4, 3],
				width: [0.8, 6],
				color: gore.deep,
				alpha: [
					[0, 0],
					[0.3, 0.7],
					[1, 0.8]
				]
			}
		},
		{
			for: (p) => p.time as number,
			band: { ...mine('hands'), from: 3, to: 2.6, rise: [0, 0.9], repeat: [8, 1], color: gore.deep, far: FLESH }
		}
	),
	'motherrend:litter': once(
		pool(3.4, 2.6, 0.85),
		reaching(3.1, 1.9, 1.5),
		{ ...reaching(1.9, 2.4, 1.3, { turn: 0.5 }), at: 0.08 },
		// one burst for each of the six
		...Array.from({ length: 6 }, (_, i): FxPart[] => {
			const turn = (i / 6) * Math.PI * 2
			return after(
				0.05 + (i % 3) * 0.07,
				{ offset: [Math.cos(turn) * 1.8, 0.5, Math.sin(turn) * 1.8], ...splash(blood, 3, 1.5, 0.3, 0.6) },
				{
					offset: [Math.cos(turn) * 1.8, 0.9, Math.sin(turn) * 1.8],
					for: 0.45,
					particles: child(1, {
						lifetime: 0.45,
						size: [
							[0, 0.8],
							[0.35, 1.9],
							[1, 2.1]
						],
						color: [hot(amber.heart, 1.4), hot(amber.body, 1.5)],
						alpha: [
							[0, 1],
							[0.4, 0.9],
							[1, 0]
						]
					})
				}
			)
		}).flat(),
		shock(gore, 4, 0.5),
		...raised(1.9, flare(amber, 4, 0.16)),
		cloud(DUST, 10, 1, 3, 0.8),
		lit(amber.body, 1.5, 9, 0.7),
		{ shake: 0.3 }
	),
	// (six wear it at once: a ring and no more)
	'motherrend:mothered': lasts({
		band: { ...mine('aim_line'), ground: true, from: 0.55, to: 0.85, color: hot(amber.body, 1.4), alpha: 0.5, fadeIn: 0.2, fade: 0.3 }
	})
}

export const spells: Spells = {
	everyoneschild: spell(amber.body, undefined, {}, { quiet: true }),
	ribstride: spell(BONE, undefined, {
		stirs: 'motherrend:bends',
		cast: 'motherrend:ribs',
		on: 'caster',
		rushes: 'motherrend:rushes',
		lands: 'motherrend:stops',
		hits: 'motherrend:gores'
	}),
	withchild: spell(amber.body, 'Birth', { winds: 'motherrend:plants', cast: 'motherrend:planted', on: 'target' }),
	heartscream: spell(gore.body, 'Scream', { stirs: 'motherrend:breathes', cast: 'motherrend:scream', on: 'caster', hits: 'motherrend:screamed' }),
	thelitter: spell(gore.body, ULTIMATE, { stirs: 'motherrend:calls', cast: 'motherrend:litter', on: 'caster', quiet: true }),
	'rc.carrying': wears(amber.body, 'motherrend:carrying', 'motherrend:born'),
	'rc.rent': wears(gore.body, 'motherrend:rent'),
	'rc.mothered': wears(amber.body, 'motherrend:mothered')
}
