/** Vesh, the Silkreaver: white silk, one red thread in it, and cuts so quick that they are seen when she is gone */
import type { FxBand, FxDef, FxPart } from '@v12-engine/client'
import {
	after,
	BEFORE,
	before,
	drifting,
	fade,
	flare,
	hot,
	lit,
	mine,
	own,
	type Palette,
	raised,
	ribbon,
	shared,
	shock,
	sparks,
	stained,
	sweep,
	tied
} from './parts'
import { shakes, swing } from './jungleParts'
import { CHOP, type Effects, SLICE, spell, type Spells, STAB, ULTIMATE, wears } from './style'

const red: Palette = { deep: '#6a0420', body: '#f01c44', light: '#ff8ca4', heart: '#fff2f4' }
const silk: Palette = { deep: '#8a7ab0', body: '#d8ccf0', light: '#f6f0ff', heart: '#ffffff' }
const TATTERS = ['#ffffff', '#d8ccf0', '#e8143c']

const once = (...parts: FxPart[]): FxDef => ({ parts })
const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
const winding = (...parts: FxPart[]): FxDef => ({ params: { time: 0.3 }, parts })

/** One cut across somebody, longer than they are wide: white at its heart, red about it. `turn` how it leans */
const cut = (of: Palette, size: number, turn: number, time = 0.26): FxPart[] =>
	(
		[
			[1.25, hot(of.body, 1.6), 0.9],
			[1, hot(of.heart, 1.6), 1]
		] as const
	).map(([share, color, alpha]) => ({
		particles: {
			...mine('cut'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			speed: 0,
			angle: turn,
			size: [
				[0, size * share * 0.5],
				[0.2, size * share],
				[1, size * share * 1.15]
			],
			color,
			alpha: [
				[0, alpha],
				[0.5, alpha],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE * 1.6
		}
	}))
const tatters = (count: number, speed = 4, high = 1): FxPart[] => drifting('scrap', TATTERS, count, 0.3, { high, wide: 0.5, speed, life: 1.3 })
/** Her web on the ground, spun out from a spot */
const web = (size: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		...own('web'),
		ground: true,
		from: [
			[0, -size * 0.2],
			[0.12, -size],
			[1, -size]
		],
		to: [
			[0, size * 0.2],
			[0.12, size],
			[1, size]
		],
		width: [
			[0, size * 0.4],
			[0.12, size * 2],
			[1, size * 2]
		],
		color: [
			[0, '#ffffff'],
			[0.3, silk.light],
			[1, silk.body]
		],
		alpha: [
			[0, 1],
			[0.5, 0.9],
			[1, 0]
		],
		...more
	}
})

const REACH = 3.2
const FAN = 1.5

export const effects: Effects = {
	// two of her legs at once, side by side, thin as wire: one white, one red
	'silkreaver:blow': once(
		...swing(silk, 2, { arc: 1.9, roll: 0.55, broad: 0.24, high: 1.5, time: 0.3 }),
		...after(0.05, ...swing(red, 1.75, { arc: 1.9, roll: 0.55, broad: 0.26, high: 1, time: 0.32 }))
	),
	'silkreaver:blow-back': once(
		...swing(silk, 2, { arc: 1.9, way: -1, roll: 0.55, broad: 0.24, high: 1.5, time: 0.3 }),
		...after(0.05, ...swing(red, 1.75, { arc: 1.9, way: -1, roll: 0.55, broad: 0.26, high: 1, time: 0.32 }))
	),
	// the third from both sides, shut like scissors
	'silkreaver:blow-hard': once(
		...swing(red, 2.2, { arc: 1.7, roll: 0.9, broad: 0.34, high: 1.2, time: 0.38 }),
		...swing(red, 2.2, { arc: 1.7, way: -1, roll: 0.9, broad: 0.34, high: 1.2, time: 0.38 }),
		...tatters(4, 4, 1.2)
	),
	'silkreaver:blow-hits': once(
		...raised(1.1, ...cut(silk, 1.9, 0.5, 0.2), ...after(0.05, ...cut(red, 2.1, 0.7, 0.26))),
		...before(1.1, sparks(red, { count: 7, speed: 7, size: 0.17, life: 0.35 }))
	),
	'silkreaver:blow-hits-hard': once(
		...raised(1.1, ...cut(red, 3.4, 0.8, 0.3), ...cut(red, 3.4, -0.8, 0.3), flare(red, 1.8, 0.12)),
		...before(1.1, sparks(red, { count: 16, speed: 9, size: 0.2, life: 0.45 })),
		...tatters(6, 5),
		stained('#4a041890', 0.8, 2.2)
	),

	'silkreaver:spins': winding(
		{
			for: (p) => p.time as number,
			band: { ...own('silk'), from: [1, 0.25], to: [1.1, 0.35], rise: 0.5, repeat: [2, 1], spin: 12, color: silk.light, fadeIn: 0.06 }
		},
		{
			for: (p) => p.time as number,
			particles: {
				...shared('flare', 'flare'),
				rate: 26,
				lifetime: 0.12,
				speed: 0,
				size: 1,
				color: red.light,
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		}
	),

	// one from her left, one from her right
	'silkreaver:drawnblades': once(
		...sweep({ ...red, light: silk.heart, heart: '#ffffff' }, REACH, FAN, 0.3, { high: 1.3, way: 1, inner: 0.4 }),
		...after(0.25, ...sweep(red, REACH, FAN, 0.36, { high: 1, way: -1, inner: 0.3 })),
		// what both leave in the ground, as far as they reach
		...[0, 0.25].map((at, i): FxPart => ({
			at: at + 0.06,
			for: 0.7,
			band: {
				...own('slash'),
				ground: true,
				from: REACH * (0.5 + i * 0.1),
				to: REACH,
				arc: FAN,
				narrow: 1,
				color: [hot(i ? red.body : silk.light, 1.5), red.deep],
				alpha: 0.85,
				erode: [
					[0, 0],
					[0.3, 0.05],
					[1, 1]
				]
			}
		})),
		...after(0.3, lit(red.body, 0.8, 5, 0.25))
	),
	'silkreaver:cuts': once(
		...raised(1.3, ...cut(silk, 2.3, 0.6), ...after(0.25, ...cut(red, 3, -0.7, 0.3))),
		...before(
			1.2,
			sparks(red, { count: 10, speed: 7, size: 0.2, life: 0.4 }),
			...after(0.25, flare(red, 1.5, 0.13), sparks(red, { count: 14, speed: 9, size: 0.22, life: 0.45 }))
		)
	),

	'silkreaver:throws': {
		loop: true,
		parts: [
			{
				band: {
					shape: 'along',
					facing: 'camera',
					...own('silk'),
					from: -2.8,
					to: 0.3,
					width: 1.1,
					scroll: [2, 0],
					color: hot(silk.light, 1.2),
					ends: [0.6, 0.05]
				}
			},
			{ band: { shape: 'along', facing: 'camera', ...own('web'), from: -0.85, to: 0.85, width: 1.7, color: '#ffffff' } },
			{
				particles: {
					...shared('glow', 'soft'),
					rate: 24,
					lifetime: 0.14,
					speed: 0,
					size: 1.4,
					color: fade(silk.body, 0.6),
					blend: 'alpha',
					local: true
				}
			}
		]
	},
	'silkreaver:line': lasts(tied('silk', hot(silk.light, 1.2), 0.34, { ripple: { height: 0.12, length: 1.8, speed: 4 } })),
	// wound up from head to foot, the web it hangs in spread on the ground
	'silkreaver:cocooned': lasts(
		...before(1.2, flare(silk, 2.4, 0.15)),
		{ model: { src: 'folk/silk_cocoon.glb', turn: 0, fadeIn: 0.1, scale: 1.2 } },
		web(1.5, 1.6, { alpha: 0.95 }),
		// (the silk itself, round and round it)
		...[
			[1.02, 0.6, 0.9],
			[1.06, -0.45, 0.75]
		].map(([out, spin, alpha]): FxPart => ({
			offset: [0, 0.05, 0],
			band: {
				...own('silk'),
				from: 0.72 * out,
				to: 0.35 * out,
				rise: 2.15,
				bulge: 0.5,
				repeat: [3, 3],
				spin,
				color: hot('#ffffff', 1.15),
				alpha,
				fadeIn: 0.25,
				fade: 0.08
			}
		})),
		{
			for: 0.6,
			band: {
				...own('silk'),
				from: 1,
				to: 0.95,
				rise: [
					[0, 0.2],
					[1, 2.4]
				],
				repeat: [4, 1],
				spin: 16,
				color: '#ffffff',
				alpha: [
					[0, 1],
					[0.7, 1],
					[1, 0]
				]
			}
		},
		// (what is in it is still alive, and is being cut: a red light that beats)
		{
			offset: [0, 1.25, 0],
			particles: {
				...shared('glow', 'soft'),
				rate: 2.5,
				lifetime: 0.4,
				speed: 0,
				size: [
					[0, 0.8],
					[0.3, 2],
					[1, 1.2]
				],
				color: red.body,
				alpha: [
					[0, 0],
					[0.3, 0.6],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		}
	),
	'silkreaver:tears': once(
		...raised(1.9, ...cut(red, 3.4, 0.8), ...after(0.05, ...cut(red, 3.4, -0.8))),
		...raised(1.9, flare(silk, 3, 0.14)),
		...tatters(26, 7, 1.8),
		shock(silk, 2, 0.35),
		sparks(red, { count: 16, speed: 8, size: 0.2 })
	),

	'silkreaver:anchored': {
		length: 0.9,
		parts: [
			tied('silk', hot(red.light, 1.3), 0.4, { ripple: { height: 0.06, length: 1.4, speed: 9 } }),
			{
				for: 0.5,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					...mine('aim_line'),
					width: [0.7, 0.2],
					color: hot(red.body, 1.6),
					alpha: [
						[0, 1],
						[1, 0]
					]
				}
			}
		]
	},
	'silkreaver:along': {
		length: 0.5,
		parts: raised(1.2, ribbon(red.body, 1.5, 0.28, 0.8), ribbon(silk.heart, 0.5, 0.34, 0.95))
	},
	'silkreaver:arrives': once(
		...raised(1.9, ...cut(red, 5, 0.35, 0.32), ...after(0.07, ...cut(silk, 4.4, -0.9, 0.3))),
		...raised(1.9, flare(red, 2.6, 0.14), sparks(red, { count: 22, speed: 11, size: 0.22 })),
		web(2.2, 1.1, { color: [hot(silk.light, 1.2), hot(red.body, 1.2)] }),
		...tatters(8),
		lit(red.body, 1, 5, 0.25),
		{ shake: 0.12 }
	),

	// the thread drawn out of her, round and round her hands
	'silkreaver:gathers': winding(
		{
			for: (p) => p.time as number,
			band: {
				...own('silk'),
				from: [2.6, 0.5],
				to: [2.8, 0.7],
				rise: [0.5, 2.2],
				repeat: [5, 1],
				spin: 14,
				color: hot(red.light, 1.4),
				far: hot(red.body, 1.6),
				alpha: [
					[0, 0],
					[0.3, 1],
					[1, 1]
				]
			}
		},
		...raised(1.5, {
			for: (p) => p.time as number,
			particles: {
				...shared('flare', 'flare'),
				rate: 30,
				lifetime: 0.1,
				speed: 0,
				size: 1.5,
				color: hot(red.light, 1.4),
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		})
	),
	// each cut of it, on whoever it goes through
	'silkreaver:redthread': once(
		...raised(1.5, ...cut(red, 5.6, 0.2, 0.34), ...after(0.05, ...cut(silk, 4.2, -1, 0.26)), flare(red, 2.6, 0.13)),
		...raised(1.5, sparks(red, { count: 20, speed: 11, size: 0.22, life: 0.45 })),
		web(1.9, 1.2, { color: [hot(red.light, 1.3), hot(red.body, 1.2)] }),
		...tatters(8, 6, 1.4),
		lit(red.body, 1.1, 6, 0.3),
		shakes(0.12, 0.2)
	),
	'silkreaver:through': {
		length: 0.7,
		parts: raised(1.3, ribbon(red.body, 1.3, 0.5, 0.9), ribbon(silk.heart, 0.4, 0.55, 1))
	},
	// slack between them as long as it lasts, so that it is seen to be pulled tight
	'silkreaver:thread': lasts(
		tied('silk', hot(red.body, 1.9), 0.42, { ripple: { height: 0.22, length: 2.6, speed: 3 } }),
		tied('silk', hot(red.light, 1.7), 0.15, { ripple: { height: 0.22, length: 2.6, speed: 3 } })
	),
	'silkreaver:held': lasts(tied('silk', hot(red.body, 1.6), 0.16, { ripple: { height: 0.3, length: 3.2, speed: 2 }, alpha: 0.75 })),
	// sewn in: loops of it round them, and its stitches in the ground about their feet
	'silkreaver:sewn': lasts(
		...[0.55, 1.05].map((high, i): FxPart => ({
			offset: [0, high, 0],
			band: {
				...own('silk'),
				from: 0.78 - i * 0.1,
				to: 0.7 - i * 0.1,
				rise: 0.34,
				tip: i ? 0.22 : -0.2,
				repeat: [3, 1],
				spin: i ? 1.6 : -1.3,
				color: hot(red.light, 1.5),
				far: hot(red.body, 1.8),
				fadeIn: 0.1,
				fade: 0.15
			}
		})),
		{
			band: {
				...mine('stitches'),
				ground: true,
				from: 0.72,
				to: 1.16,
				repeat: [4, 1],
				spin: 0.5,
				color: hot(red.body, 1.7),
				fadeIn: 0.15,
				fade: 0.2
			}
		}
	),
	// pulled tight: it goes through them, the harder the farther it was drawn out
	'thread-tight': {
		parts: [
			...raised(1.3, ...cut(red, 5, 1.57, 0.3), ...after(0.04, ...cut(red, 6, 0, 0.34), ...cut(silk, 4, 0.1, 0.22)), flare(red, 3, 0.14)),
			{
				offset: [0, 1.1, 0],
				for: 0.16,
				band: {
					...own('silk'),
					from: [
						[0, 1.7],
						[1, 0.25]
					],
					to: [
						[0, 1.9],
						[1, 0.35]
					],
					rise: 0.5,
					repeat: [4, 1],
					color: hot(red.light, 1.8)
				}
			},
			{
				offset: [0, 1.2, 0],
				particles: {
					...shared('spark', 'spark'),
					shape: { type: 'sphere', radius: 0.2 },
					bursts: [{ at: 0.05, count: 22 }],
					lifetime: [0.3, 0.55],
					speed: [5, 12],
					billboard: 'stretched',
					stretch: [2, 4],
					gravity: 14,
					size: [0.12, 0.24],
					color: hot(red.body, 1.9),
					blend: 'alpha',
					front: BEFORE
				}
			},
			...tatters(12, 7, 1.4),
			stained('#4a0418b0', 1.3, 2.6),
			lit(red.body, 1.2, 6, 0.3),
			shakes(0.18, 0.25)
		]
	},
	'silkreaver:threading': lasts(
		...raised(1.1, ribbon(red.body, 0.9, 0.5, 0.85), ribbon(red.heart, 0.28, 0.9, 0.95)),
		{
			offset: [0, 0.15, 0],
			band: {
				...own('silk'),
				from: 1,
				to: 0.75,
				rise: 2,
				bulge: 0.2,
				repeat: [3, 1],
				spin: 10,
				color: hot(red.light, 1.4),
				far: hot(red.body, 1.5),
				fadeIn: 0.05,
				fade: 0.2
			}
		},
		{ band: { ...mine('aim_line'), ground: true, from: 0.75, to: 1.15, color: hot(red.body, 1.5), fadeIn: 0.1, fade: 0.3 } },
		{ light: { color: red.body, intensity: 0.7, range: 4, fade: 0.2 } }
	),
	// (the rules play this one and `thread-tight` by name, `heroes/vesh.ts`)
	// straight as a wire between two of them
	'thread-line': {
		length: 0.55,
		parts: raised(
			1.2,
			...(
				[
					[0.75, hot(red.body, 2)],
					[0.24, hot(silk.heart, 1.8)]
				] as const
			).map(([wide, color]): FxPart => ({
				for: 0.5,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					...mine('aim_line'),
					width: [
						[0, wide * 0.4],
						[0.15, wide],
						[1, wide * 0.15]
					],
					color,
					alpha: [
						[0, 1],
						[0.6, 0.9],
						[1, 0]
					]
				}
			}))
		)
	}
}

export const spells: Spells = {
	sixeyes: spell(red.body, undefined, {}, { quiet: true }),
	drawnblades: spell(red.body, SLICE, { cast: 'silkreaver:drawnblades', on: 'caster', hits: 'silkreaver:cuts' }),
	cocoon: spell(silk.body, STAB, { winds: 'silkreaver:spins', flies: 'silkreaver:throws', line: 'silkreaver:line', flat: 1.4 }),
	webline: spell(red.body, CHOP, {
		winds: 'silkreaver:spins',
		tie: 'silkreaver:anchored',
		anchored: true,
		rushes: 'silkreaver:along',
		lands: 'silkreaver:arrives'
	}),
	redthread: spell(red.body, ULTIMATE, { stirs: 'silkreaver:gathers', cast: 'silkreaver:redthread', on: 'target', rushes: 'silkreaver:through' }),
	'rc.cocooned': wears(silk.body, 'silkreaver:cocooned', 'silkreaver:tears'),
	'rc.threading': wears(red.body, 'silkreaver:threading'),
	'rc.onthread': wears(red.body, 'silkreaver:sewn', undefined, { bond: 'silkreaver:held' }),
	'rc.threadline': wears(red.body, undefined, undefined, { bond: 'silkreaver:thread' })
}
