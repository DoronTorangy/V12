/** How what Maren does looks (`heroes/maren.ts`): the reef that grew on her, and her pike */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	after,
	breaks,
	BREAST,
	cloud,
	cooling,
	cracked,
	dome,
	dusted,
	fade,
	flare,
	footed,
	furrowed,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	moting,
	own,
	raised,
	ribbon,
	shards,
	sparks,
	splash,
	stab,
	tail
} from './parts'
import { CHEER, CHOP, STAB, type Effects, spell, type Spells, wears } from './style'
import { once, lasts, shakes, meanwhile, ahead } from './topParts'

const reef = PALETTES.reefpiker
const foam = PALETTES.tidesworn
const CORAL = [reef.body, reef.light, '#c9405a']
/** Coral standing up in a ring */
const hedge = (from: number, high: number, more = {}): FxPart => ({
	band: {
		...mine('coral'),
		from,
		to: from * 1.08,
		rise: high,
		repeat: [Math.max(3, Math.round(from * 4)), 1],
		color: hot(reef.body, 1.25),
		far: hot(reef.light, 1.3),
		fadeIn: 0.12,
		fade: 0.2,
		...more
	}
})

/** A bush of it, of one of three kinds; `grown` when it stands there for as long as its effect does, and else it shoots up past its height first. It sinks as it goes */
const bush = (kind: 1 | 2 | 3, size: number, at = 0, grown = false): FxPart => ({
	at,
	model: {
		src: `harrowfell/coral_${kind}.glb`,
		turn: kind * 2.3 + size * 7,
		scale: grown
			? size
			: [
					[0, size * 0.2],
					[0.03, size * 1.25],
					[0.06, size],
					[1, size]
				],
		fadeIn: 0.05,
		fade: 0.35,
		sink: true
	}
})

export const effects: Effects = {
	'reefpiker:set': once(gather(reef, 0.9, 40, 0.15), kindled(reef, 1)),
	'reefpiker:thrust': once(
		...stab(reef, 5.5, 0.5, 0.34, 1.3),
		furrowed(5.5, 0.45, 1.8),
		{ offset: [0, 1.3, 5.3], ...flare(reef, 1.7, 0.16) },
		{
			offset: [0, 1, 1],
			...sparks(reef, {
				count: 22,
				speed: 13,
				size: 0.2,
				life: 0.4,
				way: [
					[-0.2, 0, 0.8],
					[0.2, 0.25, 1]
				]
			})
		}
	),
	'reefpiker:run-through': once(...impact(reef, 1.3), ...raised(1.1, ...shards(CORAL, 6, 0.28, { high: 0.2, speed: 4, wide: 0.3 }))),
	'reefpiker:pricked': lasts(hedge(0.85, 0.6), footed('sigil_tide', fade(reef.body, 0.5), 0.9)),
	// (a piece of the wall behind her)
	'reefpiker:coral': lasts(
		bush(1, 1.3, 0, true),
		{ ...bush(1, 0.95, 0.05, true), offset: [0.35, 0, 0.3] },
		// (its pale tips, painted: the models alone are as dark as the sea floor)
		...[0.32, -0.18].map((z, i): FxPart => ({
			at: 0.06 * i,
			offset: [0, 0, z],
			band: {
				shape: 'along',
				facing: 'up',
				...mine('coral'),
				turn: Math.PI / 2 + (i ? 0.25 : -0.2),
				from: -0.62,
				to: 0.62,
				width: i ? 2.9 : 1.9,
				color: hot(reef.body, 1.25),
				far: hot(reef.light, 1.9),
				lit: true,
				fadeIn: 0.1,
				fade: 0.3
			}
		}))
	),
	'reefpiker:coral-falls': once(...shards(CORAL, 9, 0.32, { high: 0.6, speed: 5, wide: 0.5 }), ...dusted('#e8b8a8', 0.9, 3)),
	'reefpiker:grows': once(
		...raised(BREAST, flare(reef, 2.2, 0.14)),
		...dusted('#e8b8a8', 1.5, 4),
		...shards(CORAL, 8, 0.28, { high: 0.3, speed: 3.5, wide: 0.9 })
	),
	'reefpiker:reef': lasts(hedge(1, 1.15), dome(reef, mine('coral'), { repeat: [3, 1], rise: 2.2, alpha: 0.38 }), moting(reef, 5, 0.18)),
	'reefpiker:crumbles': once(...breaks(reef, CORAL, 10)),
	// it is broken, and goes off as far as it cuts
	'reefpiker:bursts': once(
		...raised(BREAST, flare(reef, 3.2, 0.16)),
		// (it shoots up out of the ground all round her, no two as far out, and is gone again)
		...[0, 1, 2, 3, 4, 5, 6, 7].map((i): FxPart => {
			const way = (i * Math.PI) / 4 + 0.25 * (i % 2)
			const far = 2.5 - 0.7 * (i % 2)
			return {
				...bush(1, 1 + 0.25 * (i % 2), 0.02 * (i % 4)),
				for: 0.6,
				offset: [Math.sin(way) * far, 0, Math.cos(way) * far]
			}
		}),
		{
			for: 0.55,
			...hedge(2.9, 1, {
				from: [
					[0, 0.8],
					[0.3, 2.9],
					[1, 3]
				],
				to: [
					[0, 0.9],
					[0.3, 3.1],
					[1, 3.2]
				],
				rise: [
					[0, 0.5],
					[0.3, 1.3],
					[1, 0.2]
				],
				repeat: [9, 1]
			})
		},
		...shards(CORAL, 24, 0.4, { high: 1, speed: 8, wide: 0.8 }),
		lit(reef.body, 1, 6, 0.3),
		shakes(0.16, 0.2)
	),
	'reefpiker:vault': {
		loop: true,
		stop: 'fade',
		fade: 0.2,
		parts: [
			{ offset: [0, 1.1, 0], ...tail(reef, 3.4, 1.5, { alpha: 0.8 }) },
			{ offset: [0, 1.2, 0], ...ribbon(reef.light, 0.5, 0.35) }
		]
	},
	// (she comes down on the butt of the pike: coral springs up at her feet, and sand goes the way she came)
	'reefpiker:lands': once(
		...cracked(1.5, 1.8),
		...(
			[
				[0.95, 0.5, 0.85],
				[-0.9, 0.7, 0.7],
				[0.15, 1.25, 1]
			] as const
		).map(([x, z, size], i): FxPart => ({ ...bush(1, size, 0.03 * i), for: 0.5, offset: [x, 0, z] })),
		{ ...cloud(['#e8c8a8d0', '#b8987820'], 8, 1.1, 3.6, 0.6), offset: [0, 0.2, 0.5] },
		...shards(CORAL, 8, 0.28, { high: 0.2, speed: 5, wide: 0.6 })
	),
	// the line: water thrown up along it as it is drawn, then a hedge of coral and the sea's edge that stays
	'reefpiker:saltmarsh': once(
		...[-3.4, -1.15, 1.15, 3.4].flatMap((x, i) => after(Math.abs(i - 1.5) * 0.05, { ...splash(foam, 2, 1.9, 0.6, 0.6), offset: [x, 0.8, 0] })),
		{
			for: 0.5,
			offset: [0, 0.1, 0],
			band: {
				shape: 'along',
				...own('tail'),
				ground: true,
				turn: Math.PI / 2,
				from: -4.5,
				to: 4.5,
				width: [
					[0, 0.8],
					[0.3, 3],
					[1, 3.6]
				],
				color: hot(foam.light, 1.4),
				ends: 0.1,
				alpha: [
					[0, 1],
					[1, 0]
				]
			}
		},
		lit(reef.body, 1, 7, 0.4),
		shakes(0.25, 0.3)
	),
	'reefpiker:line': {
		stop: 'finish',
		parts: meanwhile(
			...[1, -1].map((way): FxPart => ({
				band: {
					shape: 'along',
					...own('wavecrest'),
					ground: true,
					turn: (way * Math.PI) / 2,
					from: -4.5,
					to: 4.5,
					width: 1.7,
					every: 3,
					color: hot(foam.light, 1.3),
					far: '#ffffff',
					ends: 0.04,
					alpha: 0.8,
					fadeIn: 0.15,
					fade: 0.3
				},
				offset: [0, 0, way * 0.85]
			})),
			// (and bushes of it all along, no two as high)
			...[-4.2, -3.1, -2.1, -1, 0, 1.05, 2.1, 3.2, 4.2].map((x, i): FxPart => ({
				...bush(1, 1.15 + 0.35 * ((i * 2) % 3), 0.03 * Math.abs(i - 4)),
				offset: [x, 0, i % 2 ? 0.16 : -0.16]
			})),
			{
				offset: [0, 0.3, 0],
				particles: {
					...own('drop'),
					shape: { type: 'box', size: [9, 0.2, 0.3] },
					direction: [
						[-0.1, 1, -0.3],
						[0.1, 1, 0.3]
					],
					rate: 60,
					lifetime: [0.4, 0.7],
					speed: [2, 4.5],
					gravity: 9,
					size: [
						[0, 0.16, 0.32],
						[1, 0.06]
					],
					color: foam.light,
					blend: 'alpha'
				}
			}
		)
	},
	'reefpiker:behind': lasts({
		offset: [0, 0.05, 0],
		band: {
			...own('wavecrest'),
			from: 0.85,
			to: 0.95,
			rise: 0.55,
			repeat: [4, 1],
			spin: 0.5,
			color: hot(foam.body, 1.3),
			far: '#ffffff',
			alpha: 0.75,
			fadeIn: 0.15,
			fade: 0.25
		}
	}),
	// ---- her blows: the pike goes in straight, twice the length of an arm; with the very point of it coral stays in them
	...Object.fromEntries(
		[0.25, -0.25].map((side, i) => [
			i ? 'reefpiker:blow-back' : 'reefpiker:blow',
			once(
				{
					for: 0.2,
					offset: [side, 1.1, 0.4],
					band: {
						shape: 'along',
						facing: 'camera',
						...mine('thrust'),
						turn: -side * 0.25,
						from: [
							[0, 0],
							[1, 1.6]
						],
						to: [
							[0, 1.4],
							[0.3, 3],
							[1, 3.1]
						],
						width: 0.55,
						color: cooling(reef),
						alpha: [
							[0, 1],
							[0.5, 0.9],
							[1, 0]
						]
					}
				},
				{ offset: [side, 1.1, 0.8], ...sparks(reef, { count: 6, speed: 9, size: 0.13, life: 0.25, way: ahead(0.15, 0.15) }) }
			)
		])
	),
	'reefpiker:blow-hard': once(
		{
			for: 0.28,
			offset: [0, 1.15, 0.4],
			band: {
				shape: 'along',
				facing: 'camera',
				...mine('thrust'),
				from: [
					[0, 0],
					[1, 1.4]
				],
				to: [
					[0, 1.6],
					[0.25, 3.5],
					[1, 3.6]
				],
				width: 1.1,
				color: cooling(reef),
				alpha: [
					[0, 1],
					[0.5, 0.9],
					[1, 0]
				]
			}
		},
		{ offset: [0, 1.15, 1], ...sparks(reef, { count: 14, speed: 13, size: 0.17, life: 0.32, way: ahead(0.2, 0.25) }) }
	),
	'reefpiker:blow-hits': once(...impact(reef, 0.8), ...raised(1.1, ...shards(CORAL, 3, 0.2, { high: 0.2, speed: 3, wide: 0.2 }))),
	'reefpiker:blow-hits-hard': once(
		...impact(reef, 1.3),
		...raised(1.1, ...shards(CORAL, 9, 0.3, { high: 0.3, speed: 5, wide: 0.3 })),
		shakes(0.07, 0.12)
	)
}

export const spells: Spells = {
	longthrust: spell(reef.light, STAB, { winds: 'reefpiker:set', cast: 'reefpiker:thrust', on: 'caster', hits: 'reefpiker:run-through' }),
	deadreef: spell(
		reef.light,
		CHEER,
		{ cast: 'reefpiker:grows', on: 'caster', strike: 'reefpiker:bursts', hits: 'reefpiker:run-through' },
		{ quiet: true }
	),
	vault: spell(reef.light, undefined, { rushes: 'reefpiker:vault', lands: 'reefpiker:lands' }, { quiet: true }),
	saltmarsh: spell(reef.light, CHOP, { winds: 'reefpiker:set', cast: 'reefpiker:saltmarsh', zone: 'reefpiker:line', hits: 'reefpiker:run-through' }),
	'rc.pricked': wears(reef.light, 'reefpiker:pricked'),
	'rc.deadreef': wears(reef.light, 'reefpiker:reef', 'reefpiker:crumbles'),
	'rc.behindthegap': wears(foam.light, 'reefpiker:behind')
}
