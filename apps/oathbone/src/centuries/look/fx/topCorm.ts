/** How what Corm does looks (`heroes/corm.ts`): a jar, its lid, and the fire it came out of */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	after,
	before,
	breaks,
	closes,
	cloud,
	cooling,
	cracked,
	dome,
	dusted,
	fade,
	flare,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	moting,
	own,
	pooled,
	raised,
	ringWall,
	rising,
	shards,
	shock,
	stamp
} from './parts'
import { CHOP, SLICE, type Effects, spell, type Spells, wears } from './style'
import { shedBy, sweptBy, type Swept } from './supportParts'
import { once, lasts, shakes, swung } from './topParts'

const glaze = PALETTES.glazewarden
const WARE = ['#c8642c', '#f2c678', '#3c8a94']
const LID = 1.9
const jar = (more = {}): FxPart => dome(glaze, mine('glaze'), { repeat: [2, 1], ...more })

/** Glaze that runs down him and drips off */
const DRIPS: FxPart = {
	offset: [0, 1.5, 0],
	particles: {
		...own('drop'),
		shape: { type: 'ring', radius: 0.85 },
		direction: [0, -1, 0],
		rate: 12,
		lifetime: [0.35, 0.6],
		speed: [0.5, 1],
		gravity: 9,
		size: [
			[0, 0.12, 0.2],
			[1, 0.08]
		],
		color: [glaze.light, glaze.body],
		blend: 'alpha'
	}
}
/** The band of pictures round its belly */
const FIRED: FxPart = {
	offset: [0, 0.75, 0],
	band: {
		...mine('frieze'),
		from: 1.12,
		to: 1.12,
		rise: 0.6,
		repeat: [4, 1],
		spin: 0.5,
		color: hot(glaze.light, 1.2),
		lit: true,
		fadeIn: 0.15,
		fade: 0.2
	}
}

/** The way what is in his hands goes: over his head from his right, and down before him; and from his left, level, across him */
const DOWN: Swept = { at: [-0.1, 1.1, 0], radius: 2.2, inner: 0.7, tip: 0.2, roll: -0.4, from: -2, to: 0.45, before: 0.15, takes: 0.16 }
const DOOR: Swept = { at: [0, 1, 0], radius: 2.2, inner: 0.8, tip: 0.1, roll: 0, from: 1.5, to: -0.9, before: 0.15, takes: 0.18 }
/** Something as heavy as a door goes through the air: a broad dark body of fired clay, its edge still glowing, and crumbs of it */
const heaved = (way: Swept, strong = 1): FxPart[] => [
	sweptBy(way, hot('#a8481c', 1.3), hot('#e08040', 1.4), { rise: 0.3, soft: 0.2 }, 0.26),
	sweptBy(
		{ ...way, inner: way.radius * 0.72, radius: way.radius * 1.04 },
		hot(glaze.body, 1.4),
		[hot(glaze.heart, 1.8), hot(glaze.light, 1.5)],
		{ rise: 0.3 },
		0.18
	),
	shedBy(way, {
		...own('shard'),
		flipbook: { columns: 4, rows: 1, fps: 0, random: true },
		blend: 'alpha',
		rate: 90 * strong,
		lifetime: [0.25, 0.5],
		speed: [0.5, 2],
		gravity: 8,
		size: [0.14, 0.3],
		color: glaze.light,
		front: 1.4
	})
]

export const effects: Effects = {
	'glazewarden:heaves': swung(glaze),
	// the lid comes down: its seal in the ground, as wide as it is
	'glazewarden:lid': once(
		flare(glaze, 2.8, 0.14),
		{
			for: 0.16,
			offset: [0, 0, 0],
			band: {
				...mine('glaze'),
				from: LID,
				to: 0.2,
				rise: [
					[0, 3.2],
					[1, 0.3]
				],
				repeat: [4, 1],
				color: hot(glaze.body, 1.3)
			}
		},
		...after(
			0.1,
			stamp('sigil_kiln', cooling(glaze), LID, 0.9),
			// (glaze splashed out from under it, in tongues)
			...[0, 1, 2, 3, 4, 5, 6].map((i): FxPart => ({
				for: 0.45 + 0.05 * (i % 3),
				band: {
					...mine('glaze'),
					ground: true,
					arc: 0.7,
					turn: (i * Math.PI * 2) / 7,
					ends: 0.2,
					from: [
						[0, 0.3],
						[1, LID * 0.75]
					],
					to: [
						[0, 0.6],
						[0.3, LID * (i % 2 ? 1.05 : 0.85)],
						[1, LID * (i % 2 ? 1.1 : 0.9)]
					],
					color: cooling(glaze),
					erode: [
						[0, 0],
						[0.4, 0.1],
						[1, 1]
					]
				}
			})),
			...cracked(LID, 2.5, glaze),
			...shards(WARE, 14, 0.34, { high: 0.2, speed: 6, wide: 1 }),
			cloud(['#d8b890d0', '#a88c6840'], 6, 1.2, 3, 0.8),
			lit(glaze.body, 1, 5, 0.3),
			shakes(0.25, 0.25)
		)
	),
	'glazewarden:wet': lasts(
		// (a puddle of it, dark and thick, and its skin creeps)
		pooled('#8a4218f0', LID * 1.02, { spin: 0.12 }),
		{ ...pooled(fade(glaze.body, 0.38), LID * 0.72, { spin: -0.3 }), offset: [0.25, 0.02, 0.2] },
		{ ...pooled(fade(glaze.light, 0.22), LID * 0.42, { spin: 0.5 }), offset: [-0.45, 0.03, -0.3] },
		{
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: LID * 0.85, height: 0.1 },
				direction: [0, 1, 0],
				rate: 12,
				lifetime: [0.4, 0.7],
				speed: [0.5, 1.4],
				size: [
					[0, 0.06],
					[1, 0.2]
				],
				color: glaze.light,
				blend: 'alpha'
			}
		}
	),
	'glazewarden:struck': once(...impact(glaze, 1.2), ...raised(1, ...shards(WARE, 6, 0.26, { high: 0.2, speed: 4, wide: 0.3 }))),
	'glazewarden:glazeguard': once(closes(glaze), ...before(1.1, flare(glaze, 2.2, 0.15)), shock(glaze, 1.9, 0.4), lit(glaze.body, 0.8, 5, 0.4)),
	'glazewarden:glazed': lasts(jar({ alpha: 0.5, spin: 0.35 }), DRIPS),
	'glazewarden:cracks': once(...breaks(glaze, WARE, 14), ...dusted('#d8b890', 1.3, 3)),
	// he rolls: the jar turning about him, and a jar is not round: it comes down hard on its belly, left and right by turns, and the ground with it
	'glazewarden:rolls': {
		loop: true,
		stop: 'finish',
		parts: [
			...[0.7, -0.7].map((side): FxPart => ({
				offset: [side, 1.5, 0],
				band: {
					...mine('frieze'),
					from: 1.45,
					to: 1.5,
					rise: 0.75 * Math.sign(side),
					roll: Math.PI / 2,
					repeat: [5, 1],
					spin: 11,
					color: hot(glaze.light, 1.1),
					far: hot(glaze.body, 1.2),
					alpha: 0.75,
					fadeIn: 0.1,
					fade: 0.15
				}
			})),
			// (the rut it leaves, and earth out of it on both sides)
			{ offset: [0, 0.1, 0], trail: { color: '#4a3826b0', width: 2.1, time: 1.6, blend: 'alpha', soft: true, taper: true } },
			...[-1, 1].map((side): FxPart => ({
				offset: [side * 0.9, 0.2, -0.3],
				particles: {
					...own('shard'),
					direction: [
						[side * 0.2, 0.5, -1],
						[side * 1, 1, -0.2]
					],
					rate: 26,
					lifetime: [0.4, 0.75],
					speed: [3, 7],
					gravity: 15,
					size: [0.14, 0.36],
					color: ['#c8a070', '#5c4630'],
					blend: 'alpha'
				}
			})),
			{
				offset: [0, 0.3, -1],
				particles: {
					...own('billow'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
					shape: { type: 'box', size: [1.6, 0.1, 0.4] },
					rate: 30,
					lifetime: [0.6, 1.2],
					speed: [0.6, 2],
					direction: [
						[-0.6, 0.4, -1],
						[0.6, 1, -0.2]
					],
					size: [
						[0, 0.9],
						[1, 2.8]
					],
					color: ['#d8b890c8', '#a88c6800'],
					blend: 'alpha'
				}
			},
			...[0, 1, 2, 3, 4, 5].flatMap((i): FxPart[] => {
				const side = i % 2 ? 0.6 : -0.6
				return after(
					0.08 + i * 0.2,
					...[
						cloud(['#e4c8a0d8', '#a88c6820'], 4, 1, 3.4, 0.6),
						...cracked(0.9, 1.8),
						...shards(['#8a6a48', '#5c4630'], 5, 0.3, { high: 0.1, speed: 6, wide: 0.4 })
					].map((part) => ({ ...part, offset: [side, 0.1, 0.2] as [number, number, number] })),
					shakes(0.1 + i * 0.025, 0.14)
				)
			})
		]
	},
	'glazewarden:stops': once(
		...dusted('#d8b890', 2.1, 10),
		...cracked(1.9, 3),
		{ ...cloud(['#e4c8a0d8', '#a88c6820'], 8, 1.6, 6, 0.9), offset: [0, 0.3, 0.8] },
		...shards([...WARE, '#8a6a48'], 18, 0.36, { high: 0.3, speed: 7, wide: 0.8 }),
		shakes(0.34, 0.3)
	),
	'glazewarden:lifts': once(gather(glaze, 1.6, 60, 0.2), kindled(glaze, 1.6)),
	// whoever it is goes into the jar: the kiln opens under them, and the lid shuts
	'glazewarden:takenin': once(
		stamp('sigil_kiln', cooling(glaze), 2.3, 1.2, {
			spin: [
				[0, 6],
				[0.4, 0.6],
				[1, 0]
			]
		}),
		...before(1.2, flare(glaze, 3.4, 0.18)),
		ringWall('beams', glaze, 1.5, 3.2, 0.9, { repeat: [4, 1], spin: 2, color: hot(glaze.light, 1.5) }),
		closes(glaze, 0.5),
		...after(0.3, ...shards(WARE, 14, 0.34, { high: 0.5, speed: 5, wide: 1 }), shock(glaze, 2.6, 0.4)),
		rising(glaze, 1.8, 24, 1.2),
		lit(glaze.body, 1.6, 8, 0.7),
		shakes(0.25, 0.3)
	),
	'glazewarden:inside': lasts(jar({ alpha: 0.95, spin: 0.5 }), FIRED, DRIPS, moting(glaze, 8, 0.24)),
	// ---- his blows, as the clips go: the pestle from over his head, the door with its edge ahead, and both arms down with the whole jar behind them
	'glazewarden:trail-1': once(...heaved(DOWN)),
	'glazewarden:trail-2': once(...heaved(DOOR)),
	'glazewarden:trail-3': once(...heaved({ ...DOWN, radius: 2.55 }, 1.2), ...heaved({ ...DOWN, radius: 2.55, roll: 0.4, from: 2, to: -0.45 }, 1.2)),
	'glazewarden:blow-hard': once(
		{ ...cloud(['#e4c8a0d0', '#a88c6820'], 9, 1.4, 4.5, 0.7), offset: [0, 0.2, 1.6] },
		...cracked(1.7, 2.2).map((part) => ({ ...part, offset: [0, 0, 1.6] as [number, number, number] })),
		...raised(0.3, ...shards(WARE, 9, 0.34, { high: 0.2, speed: 6, wide: 0.9 })).map((part) => ({
			...part,
			offset: [0, 0.3, 1.6] as [number, number, number]
		})),
		shakes(0.18, 0.2)
	),
	'glazewarden:blow-hits': once(
		...impact(glaze, 1.35),
		...raised(1, ...shards(WARE, 8, 0.3, { high: 0.2, speed: 5, wide: 0.3 })),
		...dusted('#d8b890', 0.8, 3)
	),
	'glazewarden:blow-hits-hard': once(
		...impact(glaze, 1.9),
		...raised(1, ...shards(WARE, 11, 0.32, { high: 0.3, speed: 6, wide: 0.3 })),
		...dusted('#d8b890', 1.1, 3)
	),
	'glazewarden:out': once(...breaks(glaze, WARE, 18), shock(glaze, 2, 0.4, { solid: true }), ...before(1.1, flare(glaze, 2.4, 0.15)))
}

export const spells: Spells = {
	lid: spell(glaze.light, CHOP, { winds: 'glazewarden:heaves', cast: 'glazewarden:lid', zone: 'glazewarden:wet', hits: 'glazewarden:struck' }),
	glazeguard: spell(glaze.light, 'Melee_Blocking', { cast: 'glazewarden:glazeguard', on: 'caster' }, { quiet: true }),
	roll: spell(glaze.light, undefined, {
		stirs: 'glazewarden:lifts',
		rushes: 'glazewarden:rolls',
		lands: 'glazewarden:stops',
		hits: 'glazewarden:struck'
	}),
	takenin: spell(glaze.light, SLICE, { winds: 'glazewarden:lifts', cast: 'glazewarden:takenin', on: 'target' }),
	'rc.glazed': wears(glaze.light, 'glazewarden:glazed', 'glazewarden:cracks'),
	'rc.takenalong': wears(glaze.light, 'st:airborne'),
	'rc.sheltered': wears(glaze.light, 'glazewarden:inside', 'glazewarden:out'),
	'rc.takenin': wears(glaze.light, 'glazewarden:inside', 'glazewarden:out')
}
