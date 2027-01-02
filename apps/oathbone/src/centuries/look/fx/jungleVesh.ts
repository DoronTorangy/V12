/** Vesh, the Silkreaver: white silk, one red thread in it, and cuts so quick that they are seen when she is gone */
import type { FxBand, FxDef, FxPart } from '@v12-engine/client'
import {
	after,
	BEFORE,
	before,
	cloud,
	drifting,
	fade,
	flare,
	hot,
	lit,
	mine,
	own,
	type Palette,
	raised,
	reach,
	ribbon,
	shared,
	shock,
	sparks,
	sweep,
	tied
} from './parts'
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
/** How far the Red Thread goes from her */
const THREAD = 6.5

export const effects: Effects = {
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

	'silkreaver:gathers': winding(
		web(THREAD, 0.35, {
			color: hot(red.body, 1.3),
			alpha: [
				[0, 0],
				[0.5, 0.7],
				[1, 0.8]
			]
		}),
		{
			for: (p) => p.time as number,
			band: {
				...own('silk'),
				from: [5, 0.6],
				to: [5.2, 0.8],
				rise: [0.4, 2.2],
				repeat: [6, 1],
				spin: 6,
				color: hot(red.light, 1.3),
				alpha: [
					[0, 0],
					[0.3, 1],
					[1, 1]
				]
			}
		}
	),
	// every thread there is pulled tight at once, and then only the edge of how far she goes
	'silkreaver:redthread': once(
		...raised(1.9, flare(red, 5, 0.16)),
		web(THREAD, 1.5, {
			from: -THREAD,
			to: THREAD,
			width: THREAD * 2,
			color: [
				[0, hot(red.heart, 1.4)],
				[0.15, hot(red.body, 1.15)],
				[1, red.deep]
			],
			erode: [
				[0, 0],
				[0.5, 0.05],
				[1, 1]
			],
			alpha: 0.9
		}),
		shock(red, THREAD, 0.5, { broad: 0.25 }),
		reach(hot(red.body, 1.2), THREAD, 2.1, {
			alpha: [
				[0, 0.8],
				[0.9, 0.6],
				[1, 0]
			]
		}),
		...raised(1.9, ...[0.3, 1.35, 2.4].flatMap((turn, i) => after(i * 0.05, ...cut(red, 6, turn, 0.26)))),
		...tatters(14, 8, 1.6),
		cloud('#3a1420', 6, 1.2, 3.4, 0.7),
		lit(red.body, 1.8, 11, 0.8),
		{ shake: 0.25 }
	),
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
	// (the rules play these two by name for each of the eight, `heroes/vesh.ts`)
	'thread-cuts': once(
		...raised(1.9, ...cut(red, 4.4, 0.75, 0.24), ...after(0.05, ...cut(silk, 3.6, -0.6, 0.22)), flare(red, 2, 0.11)),
		...raised(1.9, sparks(red, { count: 12, speed: 9, size: 0.2, life: 0.4 }))
	),
	'thread-line': {
		length: 1.1,
		params: { dx: 1, dz: 0 },
		parts: [
			{
				offset: [0, 1.5, 0],
				for: 1.1,
				particles: {
					texture: 'streak',
					bursts: [{ at: 0, count: 1 }],
					lifetime: 1.1,
					speed: 0,
					billboard: 'flat',
					angle: ({ dx, dz }) => Math.atan2(dz as number, dx as number),
					size: [
						[0, 0.9],
						[0.1, 0.4],
						[1, 0.12]
					],
					stretch: ({ dx, dz }) => (Math.hypot(dx as number, dz as number) + 1.6) / 0.4,
					color: [
						[0, '#ffffff'],
						[0.12, hot(red.light, 1.4)],
						[0.5, hot(red.body, 1.5)],
						[1, red.deep]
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
	redthread: spell(red.body, ULTIMATE, { winds: 'silkreaver:spins', stirs: 'silkreaver:gathers', cast: 'silkreaver:redthread', on: 'caster' }),
	'rc.cocooned': wears(silk.body, 'silkreaver:cocooned', 'silkreaver:tears'),
	'rc.threading': wears(red.body, 'silkreaver:threading')
}
