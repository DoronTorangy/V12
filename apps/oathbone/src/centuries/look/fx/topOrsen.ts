/** How what Orsen does looks (`heroes/orsen.ts`): the sea, his anchor and its rope */
import type { FxPart } from '@v12-engine/client'
import { ANCHOR, TIDE } from '../../heroes/orsen'
import { gold, PALETTES } from './colors'
import {
	after,
	before,
	breaks,
	BREAST,
	cloud,
	clouding,
	cooling,
	cracked,
	dome,
	drops,
	dusted,
	fade,
	flare,
	footed,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	missile,
	own,
	raised,
	ringWall,
	shards,
	splash,
	stained,
	stamp,
	tied
} from './parts'
import { CHEER, CHOP, SLICE, ULTIMATE, type Effects, spell, type Spells, wears } from './style'
import { once, lasts, shakes, swipe, meanwhile, strip, ahead } from './topParts'

const sea = PALETTES.tidesworn
const ROPE = '#e8cc98'

export const effects: Effects = {
	'tidesworn:counted': lasts(footed('sigil_tide', fade(sea.light, 0.4), 1, { spin: 0.25 })),
	'tidesworn:struck': once(...before(1.1, drops(sea, { count: 14, speed: 6, size: 0.26 })), ...impact(sea, 1.1)),
	'tidesworn:coils': once(gather(sea, 1, 40, 0.16), kindled(gold, 0.9)),
	'tidesworn:hook': missile(sea, 0.34, { model: ['fx_anchor', 0.5], rate: 34, bits: { ...own('drop'), gravity: 7 }, long: 6 }),
	'tidesworn:line': lasts(tied('rope', hot(ROPE, 1.3), 0.32, { ripple: { height: 0.18, length: 2.2, speed: 3 } })),
	'tidesworn:hooked': once(...impact(sea, 1.4), ...before(1.1, drops(sea, { count: 18, speed: 7, size: 0.28 })), {
		for: 0.45,
		offset: [0, 0.9, 0],
		band: { ...own('rope'), from: [1.8, 0.75], to: [1.9, 0.82], rise: 0.2, repeat: [8, 1], spin: 9, color: ROPE, lit: true, fade: 0.1 }
	}),
	// (three turns of it round whoever is roped, and the rope itself goes back to him)
	'tidesworn:roped': lasts(
		...[0.55, 0.85, 1.15].map((high, i): FxPart => ({
			offset: [0, high, 0],
			band: {
				...own('rope'),
				from: 0.98,
				to: 1.02,
				rise: 0.24,
				tip: i % 2 ? 0.14 : -0.12,
				repeat: [8, 1],
				color: hot(ROPE, 1.3),
				lit: true,
				fadeIn: 0.1,
				fade: 0.2
			}
		})),
		footed('sigil_tide', fade(sea.light, 0.7), 0.9, { spin: -0.5 })
	),
	'tidesworn:tether': lasts(tied('rope', hot(ROPE, 1.3), 0.34)),
	// he stands the anchor up before him: links of its chain snap tight all round, and whoever is near is pulled by them
	'tidesworn:standfast': once(
		...raised(BREAST, flare(gold, 2.6, 0.16)),
		...[0, 1, 2, 3, 4, 5].map((i): FxPart => ({
			at: 0.03 * (i % 3),
			for: 0.5,
			offset: [0, 0.7, 0],
			band: {
				shape: 'along',
				facing: 'camera',
				...own('chain'),
				turn: (i * Math.PI) / 3 + 0.3,
				from: [
					[0, 3.6],
					[0.4, 0.9],
					[1, 0.7]
				],
				to: [
					[0, 4],
					[0.4, 2.6],
					[1, 1]
				],
				width: 0.5,
				every: 0.9,
				color: hot(gold.light, 1.3),
				lit: true,
				fadeIn: 0.05,
				fade: 0.12
			}
		})),
		ringWall('chain', gold, 1.3, 0.55, 0.9, { repeat: [12, 1], spin: 2, color: gold.light, lit: true }),
		...after(0.2, stamp('sigil_tide', cooling(gold), 1.5, 1, { spin: 0.4 }), ...dusted('#c9b48c', 1.5, 5)),
		lit(gold.body, 1, 6, 0.4),
		shakes(0.14)
	),
	'tidesworn:highshield': lasts(dome(sea, mine('film'), { spin: 0.4 }), {
		offset: [0, 0.1, 0],
		band: {
			...own('wavecrest'),
			from: 0.98,
			to: 1.05,
			rise: 0.5,
			repeat: [3, 1],
			spin: 1.2,
			color: hot(sea.light, 1.2),
			far: '#ffffff',
			alpha: 0.8,
			fadeIn: 0.15,
			fade: 0.25
		}
	}),
	// ---- Breaker: it falls out of the air ahead, and water bursts up through the ground it breaks
	'tidesworn:falls': once(
		{
			for: 0.16,
			offset: [0, 0.2, 0],
			band: {
				...own('beams'),
				from: 0.5,
				to: 0.9,
				rise: [
					[0, 6],
					[1, 0.5]
				],
				repeat: [2, 1],
				color: hot(sea.heart, 1.5),
				far: sea.light
			}
		},
		...raised(0.7, flare(sea, 3.6, 0.14)),
		...cracked(ANCHOR.radius, 4),
		// (a crown of water thrown outward, torn in pieces: no even ring)
		...[0, 1, 2, 3, 4].map((i): FxPart => ({
			at: 0.015 * ((i * 2) % 5),
			for: 0.55 + 0.05 * (i % 3),
			band: {
				...own('wavecrest'),
				from: [
					[0, 0.5],
					[0.35, ANCHOR.radius * 0.72],
					[1, ANCHOR.radius * 0.8]
				],
				to: [
					[0, 0.7],
					[0.35, ANCHOR.radius],
					[1, ANCHOR.radius * 1.04]
				],
				rise: [
					[0, 0.3],
					[0.25, i % 2 ? 2.1 : 1.3],
					[1, 0.1]
				],
				arc: 0.95,
				turn: (i * Math.PI * 2) / 5 + 0.3,
				ends: 0.18,
				repeat: [1, 1],
				color: cooling(sea),
				far: '#ffffff',
				erode: [
					[0, 0],
					[0.5, 0.1],
					[1, 1]
				]
			}
		})),
		splash(sea, 7, 2.4, 1, 0.7),
		drops(sea, { count: 40, speed: 10, size: 0.32, life: 0.9, wide: 0.8 }),
		...shards(['#7a6a50', '#a8926c', '#5a4c3a'], 10, 0.3, { high: 0.3, speed: 6, wide: 0.9 }),
		cloud(['#d8ecf4d0', '#a8c4d040'], 6, 1.3, 3, 0.9),
		stained('#0e3348b0', ANCHOR.radius * 0.8, 3.5),
		lit(sea.body, 1.4, 7, 0.4),
		shakes(0.38, 0.3)
	),
	// (as long as it is stuck: water wells up round it)
	'tidesworn:stuck': lasts({
		particles: {
			...own('drop'),
			shape: { type: 'ring', radius: 0.7 },
			direction: [
				[-0.3, 1, -0.3],
				[0.3, 1, 0.3]
			],
			rate: 16,
			lifetime: [0.35, 0.6],
			speed: [1.5, 3],
			gravity: 8,
			size: [
				[0, 0.1, 0.2],
				[1, 0.04]
			],
			color: sea.light,
			blend: 'alpha'
		}
	}),
	'tidesworn:rope': lasts(tied('rope', hot(ROPE, 1.3), 0.3, { bulge: -0.5 })),
	// it ploughs home: earth and water thrown up by it, and the furrow it leaves
	'tidesworn:hauled': {
		loop: true,
		stop: 'finish',
		parts: [
			{ offset: [0, 0.12, 0], trail: { color: fade('#3a2c1e', 0.6), width: 1.2, time: 1.1, soft: true, blend: 'alpha', taper: true } },
			{ offset: [0, 0.2, 0], trail: { color: fade(sea.light, 0.85), width: 0.8, time: 0.35, soft: true, blend: 'alpha', taper: true } },
			{
				offset: [0, 0.3, 0],
				particles: {
					...own('splash'),
					flipbook: { columns: 4, rows: 2, upright: true },
					shape: { type: 'ring', radius: 0.5 },
					rate: 26,
					lifetime: [0.35, 0.5],
					speed: 0,
					size: [
						[0, 0.9, 1.3],
						[1, 1.5, 2]
					],
					color: hot(sea.light, 1.2),
					blend: 'alpha'
				}
			},
			{
				offset: [0, 0.2, 0],
				particles: {
					...own('shard'),
					shape: { type: 'ring', radius: 0.5 },
					direction: [
						[-0.8, 0.8, -0.8],
						[0.8, 1, 0.8]
					],
					rate: 40,
					lifetime: [0.4, 0.7],
					speed: [3, 6],
					gravity: 14,
					size: [0.14, 0.3],
					color: ['#8a7454', '#5a4a36'],
					blend: 'alpha'
				}
			},
			clouding(['#c8b898a0', '#a8987800'], 22, 1.3, 0.8, 0.7)
		]
	},
	'tidesworn:comes-loose': once(
		...shards(['#7a6a50', '#a8926c'], 6, 0.24, { high: 0.2, speed: 4, wide: 0.4 }),
		drops(sea, { count: 14, speed: 5, size: 0.24 }),
		cloud(['#c8b898b0', '#a8987820'], 4, 0.9, 1.6, 0.6)
	),
	// ---- Highwater: the water runs in from behind him and stands up at his back
	'tidesworn:draws-in': once(
		...[-1.9, -0.95, 0, 0.95, 1.9].flatMap((x, i): FxPart[] =>
			meanwhile({
				offset: [x, 0.05, 0],
				...strip(0, 1, 0.6, {
					...own('tail'),
					from: [
						[0, -9 - (i % 2)],
						[1, -2.2]
					],
					to: [
						[0, -6 - (i % 3)],
						[1, 0.6]
					],
					color: hot(i % 2 ? sea.body : sea.light, 1.4),
					alpha: [
						[0, 0],
						[0.3, 0.9],
						[1, 0.9]
					]
				})
			})
		),
		...meanwhile({
			offset: [0, 0, -0.9],
			band: {
				...own('wavecrest'),
				from: 1.5,
				to: 1.9,
				rise: [
					[0, 0.1],
					[1, 2.8]
				],
				arc: 2.6,
				turn: Math.PI,
				ends: 0.15,
				repeat: [2, 1],
				color: hot(sea.body, 1.3),
				far: '#ffffff'
			}
		}),
		shakes(0.16, 0.5)
	),
	// and goes: what is left behind on the ground is a wet road
	'tidesworn:highwater': once(
		...raised(BREAST, flare(sea, 4.4, 0.16)),
		{
			for: 0.6,
			...strip(-1, 5, TIDE.wide, {
				...own('wind'),
				ends: [0.1, 0.5],
				from: [
					[0, -1.5],
					[1, 3.5]
				],
				to: [
					[0, 1],
					[0.4, 6],
					[1, 7]
				],
				color: cooling(sea),
				alpha: [
					[0, 1],
					[1, 0]
				]
			})
		},
		{ ...splash(sea, 8, 2.6, 2, 0.7), offset: [0, 0.6, 1] },
		cloud(['#e4f4fcd0', '#a8c4d030'], 9, 2, 5, 1.2),
		...after(0.3, {
			for: 4.2,
			...strip(0.5, TIDE.far, TIDE.wide * 0.95, {
				...mine('spill'),
				to: [
					[0, 1],
					[0.25, TIDE.far]
				],
				every: 6,
				color: fade('#1a5a86', 0.5),
				ends: 0.08,
				fadeIn: 0.2,
				fade: 1
			})
		}),
		lit(sea.body, 1.8, 10, 0.7),
		shakes(0.5, 0.9)
	),
	// what comes back: lower, darker, and all of it drags along the ground
	'tidesworn:ebb': {
		loop: true,
		stop: 'finish',
		parts: [
			{ model: { src: 'folk/fx_wave.glb', turn: 0, scale: 0.72, fadeIn: 0.3, fade: 0.5, sink: true } },
			...[-1.9, 1.9].map((x): FxPart => ({
				offset: [x, 0, -0.3],
				band: {
					shape: 'along',
					facing: 'up',
					...own('wavecrest'),
					turn: Math.PI / 2,
					from: -1,
					to: 1,
					width: 1.1,
					color: hot(sea.body, 1.3),
					far: '#ffffff',
					ends: 0.1,
					fadeIn: 0.25,
					fade: 0.4
				}
			})),
			strip(-4.5, 0.8, TIDE.wide, {
				...own('tail'),
				every: 2.6,
				scroll: [-0.9, 0],
				color: hot(sea.light, 1.2),
				far: sea.body,
				ends: [0.5, 0.06],
				alpha: 0.75,
				fadeIn: 0.3,
				fade: 0.5
			}),
			{
				offset: [0, 0.2, 0.6],
				particles: {
					...own('splash'),
					flipbook: { columns: 4, rows: 2, upright: true },
					shape: { type: 'box', size: [5.2, 0.1, 0.5] },
					rate: 22,
					lifetime: [0.35, 0.55],
					speed: 0,
					size: [
						[0, 0.6, 1],
						[1, 1.1, 1.6]
					],
					color: hot(sea.light, 1.2),
					blend: 'alpha'
				}
			}
		]
	},
	// ---- his blows: the anchor swung round, and the sea that comes after it
	...Object.fromEntries(
		(
			[
				['blow', 1],
				['blow-back', -1]
			] as const
		).map(([name, way]) => [
			`tidesworn:${name}`,
			once(
				swipe(cooling(sea), '#ffffff', { length: 2.5, angle: 2.5, way, high: 0.9, time: 0.36 }, { ...own('wavecrest'), rise: 0.35, repeat: [2, 1] }),
				{ ...drops(sea, { count: 10, speed: 6, size: 0.2, way: ahead(0.7) }), offset: [0, 0.9, 0.9] }
			)
		])
	),
	'tidesworn:blow-hard': once(
		...[0, 1].map((i): FxPart =>
			swipe(
				cooling(sea),
				'#ffffff',
				{ length: 2.8 - i * 0.6, angle: 3, way: 1, high: 0.5 + i * 0.7, time: 0.45 },
				{ ...own('wavecrest'), rise: 0.7, repeat: [3, 1] }
			)
		),
		{ ...splash(sea, 4, 1.5, 0.7, 0.55), offset: [0, 0.5, 1.3] },
		{ ...drops(sea, { count: 22, speed: 8, size: 0.26, way: ahead(0.8) }), offset: [0, 0.8, 0.9] },
		shakes(0.1, 0.15)
	),
	'tidesworn:blow-hits': once(...impact(sea, 0.9), ...before(1.1, drops(sea, { count: 9, speed: 5, size: 0.22 }))),
	'tidesworn:blow-hits-hard': once(...impact(gold, 1.3), ...before(1.1, drops(sea, { count: 18, speed: 7, size: 0.28 })), {
		...splash(sea, 3, 1.5, 0.3, 0.5),
		offset: [0, 0.8, 0]
	}),
	'tidesworn:highshield-breaks': once(...breaks(sea, [sea.light, sea.body], 8), ...before(1.1, drops(sea, { count: 18, speed: 5, size: 0.26 })))
}

export const spells: Spells = {
	countedhouses: wears(sea.light),
	// (pressed again it is the anchor that shows it)
	breaker: spell(sea.light, CHOP, { winds: 'heaves-anchor', cast: 'tidesworn:falls', hits: 'tidesworn:struck', secret: ANCHOR.stuck + 0.1 }),
	hawser: spell(sea.light, SLICE, { winds: 'tidesworn:coils', flies: 'tidesworn:hook', line: 'tidesworn:line', hits: 'tidesworn:hooked' }),
	standfast: spell(gold.light, CHEER, { cast: 'tidesworn:standfast', on: 'caster' }),
	highwater: spell(sea.light, ULTIMATE, {
		winds: 'tide-gathers-high',
		stirs: 'tidesworn:draws-in',
		cast: 'tidesworn:highwater',
		on: 'caster',
		flies: 'wave',
		flies2: 'tidesworn:ebb',
		flat: 0,
		offBody: true,
		hits: 'tidesworn:struck'
	}),
	'rc.anchorrope': wears(ROPE, undefined, undefined, { bond: 'tidesworn:rope' }),
	'rc.anchorhaul': wears(sea.light, 'tidesworn:hauled'),
	'rc.counted': wears(sea.light, 'tidesworn:counted'),
	'rc.roped': wears(ROPE, 'tidesworn:roped', undefined, { bond: 'tidesworn:tether' }),
	'rc.highshield': wears(sea.light, 'tidesworn:highshield', 'tidesworn:highshield-breaks')
}
