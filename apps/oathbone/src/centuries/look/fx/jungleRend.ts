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
	own,
	type Palette,
	raised,
	ribbon,
	shared,
	slashed,
	sparks,
	splash
} from './parts'
import { clods, shakes, shown, swing, uneven } from './jungleParts'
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
/** Ground torn open and wet, `radius` wide and ragged: blots of it over one another, and sinew that runs out of it over the grass. It sinks away from its edge */
const torn = (radius: number, time: number, count = 9): FxPart[] => {
	const blot = (wide: number, size: number, many: number, color: string, alpha: number, high: number): FxPart => ({
		offset: [0, high, 0],
		particles: {
			...own('ink'),
			flipbook: { columns: 2, rows: 2, fps: 0, random: true },
			shape: { type: 'cylinder', radius: wide, height: 0.02 },
			bursts: [{ at: 0, count: many }],
			lifetime: [time * 0.8, time],
			speed: 0,
			billboard: 'flat',
			angle: [0, 6.28],
			size: [
				[0, size * 0.2, size * 0.3],
				[0.12, size * 0.7, size * 1.25],
				[0.65, size * 0.72, size * 1.3],
				[1, size * 0.3, size * 0.6]
			],
			color,
			alpha: [
				[0, 0],
				[0.06, alpha],
				[0.7, alpha],
				[1, 0]
			],
			blend: 'alpha',
			lit: true
		}
	})
	return [
		{
			decal: {
				...own('cracks'),
				size: [radius * 1.7, radius * 2.3],
				count: 2,
				spread: radius * 0.25,
				color: '#2a0808e0',
				time: time * 1.4,
				fade: time * 0.7
			}
		},
		blot(radius * 0.62, radius * 1.05, count, '#3a0a0c', 0.95, 0.05),
		blot(radius * 0.45, radius * 0.7, count, '#8a1618', 0.9, 0.08),
		// the wet inside of it, in two pieces that do not lie on one another
		...[0, 1].map((i): FxPart => ({
			offset: [uneven(i, -0.35, 0.35, 2) * radius, 0.09 + i * 0.01, uneven(i, -0.35, 0.35, 3) * radius],
			particles: {
				...mine('torn'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: time * 0.95,
				speed: 0,
				billboard: 'flat',
				angle: [0, 6.28],
				size: [
					[0, radius * 0.4],
					[0.1, radius * (2.1 - i * 0.5)],
					[0.7, radius * (2.1 - i * 0.5)],
					[1, radius * 1.1]
				],
				color: i ? '#a83c34' : '#7c2a26',
				alpha: [
					[0, 0],
					[0.05, 1],
					[0.7, 1],
					[1, 0]
				],
				erode: true,
				blend: 'alpha',
				lit: true
			}
		})),
		// sinew
		...[0, 1].map((i): FxPart => ({
			offset: [uneven(i, -0.3, 0.3) * radius, 0.1 + i * 0.02, uneven(i, -0.3, 0.3, 1) * radius],
			particles: {
				...own('molten'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: time * 0.95,
				speed: 0,
				billboard: 'flat',
				angle: [i * 1.3, i * 1.3 + 0.6],
				size: [
					[0, radius * 0.5],
					[0.16, radius * (3 - i * 0.6)],
					[0.7, radius * (3.1 - i * 0.6)],
					[1, radius * 1.2]
				],
				color: i ? '#a8382e' : '#6a1014',
				alpha: [
					[0, 0],
					[0.08, 1],
					[0.7, 0.9],
					[1, 0]
				],
				blend: 'alpha',
				lit: true
			}
		}))
	]
}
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
const STRIDE = 4.5

/** Three of her claws side by side, through the air: bone at the edge, and red behind them */
const TALON: Palette = { deep: '#5a0c10', body: '#d42c28', light: '#ffe6c4', heart: '#fff6e4' }
const rake = (way: number, reach: number, time: number, tip = 0.15): FxPart[] =>
	[0, 1, 2].flatMap((i) =>
		after(i * 0.025, ...swing(TALON, reach - i * 0.3, { arc: 2 - i * 0.2, way, roll: 0.35, tip, broad: 0.2, high: 1.75 - i * 0.38, time }))
	)

export const effects: Effects = {
	// three rakes at once, from the one side and from the other
	'motherrend:blow': once(...rake(1, 2.1, 0.32)),
	'motherrend:blow-back': once(...rake(-1, 2.1, 0.32)),
	// the third with both hands, and her ribs bite with them
	'motherrend:blow-hard': once(...rake(1, 2.3, 0.38, 0.35), ...rake(-1, 2.3, 0.38, 0.35), ...dusted(DUST, 1, 4)),
	'motherrend:blow-hits': once(shown(mine('claws'), gore.body, 1.7, 0.3, { angle: 0.5, strong: 1.7 }), ...before(1, splash(blood, 2, 1.1, 0.2, 0.4))),
	'motherrend:blow-hits-hard': once(
		shown(mine('claws'), BONE, 2.5, 0.3, { angle: 0.7, strong: 1.35 }),
		...after(0.07, shown(mine('claws'), gore.body, 2.4, 0.34, { angle: -0.6, strong: 1.8 }), ...before(1, splash(blood, 4, 1.7, 0.28, 0.5))),
		...torn(0.7, 1.6, 3),
		shakes(0.07, 0.18)
	),

	// (the rules play it once for each side, `heroes/rend.ts`) her ribs fly open and strike, out to where they end
	'rend-rib': {
		length: 0.9,
		parts: [
			{
				offset: [0, 0.1, 0],
				for: 0.85,
				band: {
					shape: 'along',
					toward: true,
					ground: true,
					...mine('ribs'),
					width: 3.1,
					color: [hot(BONE, 1.4), '#b89a80'],
					alpha: [
						[0, 1],
						[0.6, 1],
						[1, 0]
					],
					ends: [0.02, 0.08]
				}
			},
			{
				offset: [0, 1, 0],
				for: 0.32,
				band: {
					shape: 'along',
					toward: true,
					facing: 'camera',
					...mine('ribs'),
					width: [
						[0, 1],
						[0.3, 2.4],
						[1, 2]
					],
					color: hot(BONE, 1.35),
					alpha: [
						[0, 1],
						[0.6, 0.95],
						[1, 0]
					]
				}
			},
			...before(1, splash(blood, 3, 1.5, 0.26, 0.5)),
			shakes(0.1, 0.2)
		]
	},
	// all of them, at that one: she marks whom
	'motherrend:atthatone': once(
		shown(mine('claws'), gore.body, 3.8, 0.45, { angle: 0.5, strong: 1.8, high: 1.4 }),
		...after(0.08, shown(mine('claws'), BONE, 3.4, 0.4, { angle: -0.7, strong: 1.35, high: 1.4 })),
		// (hands come up round them, and hold them for those who come)
		reaching(1.5, 2.2, 1.3, { color: hot(gore.body, 1.2) }),
		{ ...reaching(0.95, 1.5, 1.1, { turn: 0.6 }), at: 0.06 },
		...torn(1.3, 1.6, 5),
		...raised(1.5, flare(gore, 2.6, 0.14)),
		lit(gore.body, 1, 5, 0.35)
	),
	'motherrend:leaps': {
		length: 0.5,
		parts: [
			...raised(0.6, ribbon(amber.body, 0.75, 0.28, 0.85), ribbon(gore.body, 0.3, 0.34, 0.9)),
			{ ...clouding(DUST, 12, 0.5, 0.4, 0.4, { shape: { type: 'cylinder', radius: 0.3, height: 0.1 } }) }
		]
	},
	'motherrend:bites': once(
		shown(mine('claws'), BONE, 1.5, 0.26, { angle: 0.6, strong: 1.35, high: 0.9 }),
		...before(0.8, splash(blood, 2, 1, 0.2, 0.4)),
		...dusted(DUST, 0.7, 3)
	),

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
		...torn(1, 1.4, 4)
	),
	// it grows in them, and its heart is seen to beat
	'motherrend:carrying': lasts(
		{
			offset: [0, 1.25, 0],
			particles: {
				...shared('glow', 'soft'),
				rate: 4.8,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.5,
				speed: 0,
				size: [
					[0, 1.5],
					[0.25, 2.1],
					[1, 1.6]
				],
				color: hot(amber.body, 1.5),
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
			// (dark against its own light, as through skin)
			particles: child(1, {
				color: '#4a1006',
				front: BEFORE * 1.7,
				bursts: [{ at: 0, count: 1 }],
				rate: 2.4,
				lifetime: 0.52,
				size: [
					[0, 0.95],
					[0.25, 1.15],
					[1, 0.95]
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
		...torn(1.5, 2, 5),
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
	// (their wounds stay open: nothing over their heads, nothing under them)
	'motherrend:rent': lasts(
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
		// (and what runs out of them)
		{
			offset: [0, 1.2, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.4, height: 0.6 },
				direction: [0, -1, 0],
				rate: 5,
				lifetime: [0.35, 0.6],
				speed: [0.2, 0.8],
				gravity: 7,
				size: [
					[0, 0.12, 0.2],
					[0.8, 0.12, 0.2],
					[1, 0]
				],
				color: blood.body,
				alpha: 1,
				blend: 'alpha',
				front: BEFORE
			}
		}
	),

	// the ground tears before anything comes out of it
	'motherrend:calls': winding(
		{
			for: (p) => p.time as number,
			offset: [0, 0.07, 0],
			particles: {
				...own('molten'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.6,
				speed: 0,
				billboard: 'flat',
				angle: [0, 6.28],
				size: [
					[0, 0.6],
					[1, 6.6]
				],
				color: gore.deep,
				alpha: [
					[0, 0],
					[0.3, 1],
					[1, 1]
				],
				blend: 'alpha'
			}
		},
		{ for: (p) => p.time as number, ...clouding(DUST, 34, 0.5, 0.7, 0.5, { shape: { type: 'cylinder', radius: 2, height: 0.1 } }) },
		// (and hands try it from below, here and there)
		...[0, 1, 2].map((i): FxPart => ({
			for: (p) => p.time as number,
			offset: [Math.cos(i * 2.3) * 1.9, 0, Math.sin(i * 2.3) * 1.9],
			band: { ...mine('hands'), from: 0.35, to: 0.3, rise: [0, 1], repeat: [1, 1], color: gore.deep, far: FLESH }
		}))
	),
	'motherrend:litter': once(
		...torn(3, 3.2),
		// each of the six out of a hole of its own, one after another: hands at the rim, a wet burst, and it is up
		...Array.from({ length: 6 }, (_, i): FxPart[] => {
			const turn = ((i + uneven(i, -0.25, 0.25)) / 6) * Math.PI * 2
			const far = uneven(i, 1.3, 2.3, 1)
			const [x, z] = [Math.cos(turn) * far, Math.sin(turn) * far]
			const high = uneven(i, 1.3, 2.2, 2)
			return after(
				uneven(i, 0, 0.28, 3),
				{ offset: [x, 0.5, z], ...splash(blood, 2, uneven(i, 1.1, 1.8, 4), 0.25, 0.6) },
				{ ...reaching(uneven(i, 0.45, 0.75, 5), high, uneven(i, 1.1, 1.9, 6), { repeat: [1, 1], turn: i, spin: 0.15 }), offset: [x, 0, z] },
				{ ...clods(['#4a2420', '#7a5040'], 5, 6, 0.4), offset: [x, 0.2, z] }
			)
		}).flat(),
		// sinew that whips up at the edge, and falls back
		...Array.from({ length: 5 }, (_, i): FxPart => {
			const turn = (i / 5) * Math.PI * 2 + uneven(i, 0, 0.8)
			const far = uneven(i, 2.3, 3, 1)
			return {
				...reaching(0.3, uneven(i, 0.7, 1.2, 2), uneven(i, 1.5, 2.4, 3), { repeat: [1, 1], color: gore.deep }),
				offset: [Math.cos(turn) * far, 0, Math.sin(turn) * far]
			}
		}),
		...raised(1.9, flare(amber, 3, 0.14)),
		cloud(DUST, 9, 1, 3, 0.8),
		lit(amber.body, 1.5, 9, 0.7),
		{ shake: 0.3 }
	),
	// (six wear it at once: a warmth that comes off them, and no more)
	'motherrend:mothered': lasts({
		offset: [0, 0.3, 0],
		particles: {
			...shared('ember', 'spark'),
			shape: { type: 'cylinder', radius: 0.45, height: 0.5 },
			rate: 6,
			lifetime: [0.5, 0.9],
			speed: [0.5, 1.4],
			size: [
				[0, 0.26],
				[1, 0]
			],
			color: hot(amber.body, 1.6),
			blend: 'alpha',
			front: 0.8
		}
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
	thelitter: spell(gore.body, ULTIMATE, {
		stirs: 'motherrend:calls',
		cast: 'motherrend:litter',
		on: 'caster',
		quiet: true,
		// (sent at somebody, they leap: nobody is born again)
		secret: 15.5,
		rushes: 'motherrend:leaps',
		lands: 'motherrend:bites'
	}),
	'rc.atthatone': spell(gore.body, undefined, { strike: 'motherrend:atthatone', on: 'target' }),
	'rc.ribsopen': wears(BONE),
	'rc.carrying': wears(amber.body, 'motherrend:carrying', 'motherrend:born'),
	'rc.rent': wears(gore.body, 'motherrend:rent'),
	'rc.mothered': wears(amber.body, 'motherrend:mothered')
}
