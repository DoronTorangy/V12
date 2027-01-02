/** Torrun, the Stormshepherd: branching lightning, wool-cloud, and a wind one can see */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import { crackling, fork, lane, lasts, meanwhile, once, placed, shakes } from './middleParts'
import {
	after,
	before,
	bolt,
	BREAST,
	cloud,
	clouding,
	cooling,
	cracked,
	edge,
	flare,
	gather,
	gust,
	HELD,
	hot,
	inHand,
	kindled,
	lightning,
	lit,
	own,
	pooled,
	raised,
	shaft,
	shock,
	sparks,
	stained,
	stamp
} from './parts'
import { CHOP, type Effects, RAISE, spell, type Spells, ULTIMATE, wears } from './style'

const storm = PALETTES.stormshepherd
const wind = { deep: '#4a7a9a', body: '#9ad0ec', light: '#e0f6ff', heart: '#ffffff' }
const DUST = '#d2b888'
/** How far each reaches (`heroes/torrun.ts`) */
const SKY = 2.3
const TEMPEST = 5.5
const WALL = 3.2

const wool = (count: number, size: number, speed: number, time = 1.2, more = {}): FxPart =>
	cloud(['#c4d2ea', '#5c6c92'], count, size, speed, time, { ...own('wool'), ...more })
/** Light that runs out through the ground from where a bolt went in, and is gone with it */
const earthed = (radius: number, time = 0.7): FxPart[] => [
	...cracked(radius * 0.9, 2.6),
	stained('#141a2890', radius * 0.7, 2.6),
	stamp('molten', cooling(storm), radius, time, {
		from: -radius,
		to: radius,
		width: radius * 2,
		alpha: [
			[0, 1],
			[0.4, 0.9],
			[1, 0]
		]
	})
]

export const effects: Effects = {
	'stormshepherd:gathers': once(
		gather(storm, 1.2, 50, 0.2),
		kindled(storm, 1.5),
		...meanwhile({ ...crackling(storm, 26, 1.3, 0.3, 0.3), offset: [0, 0, 0] })
	),
	'stormshepherd:in-hand': inHand(storm),

	// ---- Forklight
	'stormshepherd:leaps': {
		length: 0.42,
		parts: [
			...bolt(storm, 3.3, 0.42, { toward: true, bulge: 0.4 }),
			...after(0.05, ...bolt(storm, 1.5, 0.26, { toward: true, bulge: -0.5 })),
			{
				for: 0.3,
				band: {
					shape: 'along',
					facing: 'camera',
					toward: true,
					texture: 'soft',
					repeat: [0.5, 1],
					width: [2.2, 0.5],
					bulge: 0.4,
					color: hot(storm.body, 1.5),
					alpha: [0.95, 0]
				}
			}
		]
	},
	'stormshepherd:forked': once(
		...before(1.2, flare(storm, 2.8, 0.18), sparks(storm, { count: 18, speed: 9, size: 0.2 })),
		{ for: 0.45, ...crackling(storm, 46, 1.5) },
		shock(storm, 1.5, 0.3),
		lit(storm.body, 1, 5, 0.25)
	),

	// ---- Headwind: it stands across the way for as long as it blows
	'stormshepherd:headwind': lasts(
		// (one over the other, each running against the last, so that it has a body from wherever one looks)
		...[0.5, 1.3, 2.1, 2.9].flatMap((high, i): FxPart[] => {
			const way = i % 2 ? -1 : 1
			const wide = 1.7 - i * 0.1
			const sheet = { shape: 'along', turn: Math.PI / 2, from: -WALL, to: WALL, ends: 0.05, fadeIn: 0.1 + i * 0.05, fade: 0.3 } as const
			return placed(
				0,
				high,
				0,
				{ band: { ...sheet, ...own('tail'), width: wide * 1.5, repeat: [2, 1], scroll: [way * 1.7, 0], color: hot(wind.body, 1.1), alpha: 0.32 } },
				{ band: { ...sheet, ...own('wind'), width: wide, repeat: [2, 1], scroll: [way * 2.2, 0], color: hot('#ffffff', 1.3) } }
			)
		}),
		// (and it turns on itself all along)
		...[-0.78, -0.26, 0.26, 0.78].flatMap((share, i) =>
			placed(share * WALL, 0, 0, {
				band: {
					...own('wind'),
					from: 0.55,
					to: 0.85,
					rise: 3.3,
					repeat: [2, 1],
					spin: (i % 2 ? -1 : 1) * 9,
					color: hot('#ffffff', 1.3),
					far: wind.light,
					fadeIn: 0.1,
					fade: 0.3
				}
			})
		),
		// (its foot, and the way it throws them)
		{
			band: {
				shape: 'along',
				turn: Math.PI / 2,
				...own('wind'),
				ground: true,
				from: -WALL,
				to: WALL,
				width: 1.5,
				repeat: [3, 1],
				scroll: [2.4, 0],
				color: '#ffffff',
				fadeIn: 0.1,
				fade: 0.3
			}
		},
		...placed(
			0,
			0,
			0.3,
			lane(2.4, WALL * 0.9, {
				...own('wind'),
				repeat: [1, 2],
				scroll: [-1.6, 0],
				ends: [0.1, 0.5],
				color: wind.light,
				alpha: 0.75,
				fadeIn: 0.15,
				fade: 0.3
			})
		),
		clouding(DUST, 12, 0.8, 1.6, 0.7, {
			shape: { type: 'box', size: [WALL * 2, 0.2, 0.8] },
			direction: [
				[-0.3, 0.2, 0.5],
				[0.3, 0.6, 1]
			]
		})
	),
	'stormshepherd:blown': once(
		gust('#ffffff', 1, 2.2, 0.5, 9),
		...before(1.1, flare(wind, 1.8, 0.14)),
		cloud(DUST, 4, 0.8, 2.6, 0.7),
		shock(wind, 1.6, 0.35)
	),

	// ---- Skybreak: the cloud is there before the bolt
	'stormshepherd:sky-darkens': once(
		...meanwhile(
			pooled('#1a2448a0', SKY, { alpha: [0, 0.8] }),
			{
				band: {
					...own('lightning'),
					ground: true,
					flipbook: { columns: 2, rows: 2, fps: 20, loop: true },
					from: [SKY * 0.9, 0.2],
					to: [SKY * 1.1, 0.9],
					repeat: [3, 1],
					spin: 2.5,
					color: hot(storm.light, 1.5),
					alpha: [0.3, 1]
				}
			},
			{
				...clouding(['#a8b8d8', '#46527a'], 26, 1.7, -1.6, 0.7, {
					...own('wool'),
					shape: { type: 'ring', radius: 1.9 },
					alpha: [
						[0, 0],
						[0.3, 0.9],
						[0.7, 0.8],
						[1, 0]
					]
				}),
				offset: [0, 5, 0]
			},
			{ ...crackling(storm, 18, 2.2, 1.2, 0.3), offset: [0, 5.2, 0] }
		)
	),
	'stormshepherd:skybreak': once(
		...lightning(storm, 11, 4.6, 0.42),
		...placed(1.3, 0, 0.5, ...after(0.07, ...lightning(storm, 8, 2.5, 0.26))),
		...placed(-1.2, 0, -0.7, ...after(0.13, ...lightning(storm, 8, 2.5, 0.26))),
		shaft(storm, 2.6, 11, 0.3, { color: hot(storm.body, 1.4), alpha: [0.8, 0] }),
		...raised(0.4, flare(storm, 5, 0.17)),
		{ ...wool(7, 1.5, 3, 0.9), offset: [0, 5, 0] },
		...earthed(SKY * 0.95),
		shock(storm, SKY, 0.42, { broad: 0.45 }),
		...after(0.06, shock({ deep: DUST, body: DUST, light: '#efe2c4', heart: '#ffffff' }, SKY * 1.05, 0.7, { solid: true, broad: 0.3 })),
		sparks(storm, { count: 34, speed: 12, size: 0.22, wide: 0.7 }),
		cloud(DUST, 6, 1.1, 3, 0.9),
		lit('#cfe8ff', 2.4, 10, 0.4),
		shakes(0.32)
	),
	'stormshepherd:shocked': once(...before(1.2, flare(storm, 1.9, 0.14)), { for: 0.4, ...crackling(storm, 34, 1.3) }),

	// ---- Tempest
	'stormshepherd:herds': once(
		...meanwhile(
			{
				band: {
					...own('wind'),
					ground: true,
					from: [TEMPEST, 0.6],
					to: [TEMPEST * 1.15, 2],
					repeat: [5, 2],
					spin: 2.4,
					color: '#ffffff',
					alpha: [0.2, 1]
				}
			},
			pooled('#1a244890', TEMPEST, { alpha: [0, 0.8] }),
			{
				band: {
					...own('stormveil'),
					from: [TEMPEST, 1],
					to: [TEMPEST * 0.95, 1.3],
					rise: [0.6, 3.4],
					repeat: [3, 1],
					spin: 3,
					color: '#8fa2cc',
					alpha: [0, 0.7]
				}
			},
			crackling(storm, 30, 1.9, 1, 3.4)
		)
	),
	'stormshepherd:breaks': once(
		...lightning(storm, 12, 5.4, 0.45),
		...raised(BREAST, flare(storm, 6, 0.18)),
		shock(storm, TEMPEST, 0.6, { broad: 0.35 }),
		...after(0.1, shock({ deep: DUST, body: DUST, light: '#efe2c4', heart: '#ffffff' }, TEMPEST, 0.9, { solid: true, broad: 0.25 })),
		...earthed(2.8, 0.9),
		wool(8, 1.9, 8, 1),
		sparks(storm, { count: 44, speed: 15, size: 0.24, wide: 1 }),
		lit('#cfe8ff', 2.4, 14, 0.6),
		shakes(0.5, 0.55)
	),
	'stormshepherd:tempest': lasts(
		edge(hot(storm.light, 1.4), TEMPEST, { spin: 0.5 }),
		pooled('#1a244870', TEMPEST),
		// (what goes round in it, low, and the wall of it)
		{
			band: { ...own('wind'), ground: true, from: 0.9, to: TEMPEST, repeat: [4, 2], spin: 1.9, color: '#ffffff', alpha: 0.75, fadeIn: 0.3, fade: 0.6 }
		},
		{
			band: {
				...own('stormveil'),
				from: TEMPEST * 0.93,
				to: TEMPEST * 1.02,
				rise: 1.5,
				bulge: 0.3,
				repeat: [4, 1],
				spin: 1.1,
				color: '#a8badc',
				far: '#dce8fa',
				alpha: 0.75,
				fadeIn: 0.3,
				fade: 0.7
			}
		},
		{
			band: {
				...own('wind'),
				from: TEMPEST,
				to: TEMPEST * 0.95,
				rise: 2.4,
				repeat: [5, 1],
				spin: 2.2,
				color: '#ffffff',
				alpha: 0.85,
				fadeIn: 0.3,
				fade: 0.6
			}
		},
		// a bolt now here, now there, and where it goes in
		...[1.6, 2.9, 4].map((out, i): FxPart => ({
			orbit: { radius: out, turns: 0.37 + i * 0.19, phase: i / 3 },
			offset: [0, 3.2, 0],
			particles: {
				...fork,
				rate: 2.6,
				lifetime: [0.16, 0.28],
				speed: 0,
				angle: Math.PI / 2,
				size: 5.2,
				color: [
					[0, hot(storm.heart, 2)],
					[0.35, hot(storm.light, 1.7)],
					[1, hot(storm.body, 1.6)]
				],
				alpha: HELD,
				blend: 'alpha'
			}
		})),
		crackling(storm, 9, 1.4, 0.7, 2.4),
		{ light: { color: storm.light, intensity: 0.7, range: 9, fade: 0.4, flicker: 0.6 } }
	),
	'stormshepherd:struck': once({ for: 0.25, ...crackling(storm, 26, 1.2) }),

	// (the names on his arm: now and then one of them lights up)
	'stormshepherd:names': lasts(crackling(storm, 1.6, 1, 0.5, 1.4))
}

export const spells: Spells = {
	forklight: spell(storm.body, RAISE, { winds: 'stormshepherd:gathers', leaps: 'stormshepherd:leaps', strike: 'stormshepherd:forked', on: 'target' }),
	headwind: spell(wind.body, RAISE, { winds: 'stormshepherd:gathers', zone: 'stormshepherd:headwind', hits: 'stormshepherd:blown' }),
	skybreak: spell(storm.body, CHOP, {
		winds: 'stormshepherd:gathers',
		hands: 'stormshepherd:in-hand',
		waits: 'stormshepherd:sky-darkens',
		strike: 'stormshepherd:skybreak',
		hits: 'stormshepherd:shocked'
	}),
	tempest: spell(storm.body, ULTIMATE, {
		winds: 'stormshepherd:gathers',
		hands: 'stormshepherd:in-hand',
		stirs: 'stormshepherd:herds',
		cast: 'stormshepherd:breaks',
		on: 'caster',
		zone: 'stormshepherd:tempest',
		hits: 'stormshepherd:struck'
	}),
	'rc.name': wears(storm.body, 'stormshepherd:names')
}
