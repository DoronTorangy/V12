/** Malcor: dark glass that breaks, masks, moths, and a sun put out. Nothing here says which of the three is him */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import { lasts, meanwhile, moths, once, shakes } from './middleParts'
import {
	after,
	arrows,
	BEFORE,
	before,
	breaking,
	BREAST,
	cloud,
	clouding,
	edge,
	fade,
	flare,
	footed,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mine,
	over,
	own,
	type Palette,
	pooled,
	raised,
	reach,
	ribbon,
	shared,
	shock,
	slashed,
	stamp,
	thing
} from './parts'
import { type Effects, RAISE, spell, type Spells, THROW, ULTIMATE, wears } from './style'

const dusk = PALETTES.duskregent
/** What he has others by: the rose of a dream */
const charm: Palette = { deep: '#7a1450', body: '#ff5ab0', light: '#ffb0dc', heart: '#fff2fa' }
const NIGHT = '#12081e'
const GLASS = ['#f4ecff', '#b890f0', '#5a2a90']
/** How far each reaches (`heroes/malcor.ts`) */
const COURT = 2.5
const ECLIPSE = 6

const pieces = (count: number, size: number, speed: number, high = 1.2): FxPart[] => breaking('shard', GLASS, count, size, { high, speed })
/** Pieces of glass that hang about something and turn, catching the light */
const hanging = (rate: number, size: number, radius: number, high: number): FxPart[] =>
	GLASS.slice(0, 2).map((color): FxPart => ({
		offset: [0, 0.4, 0],
		particles: {
			...own('shard'),
			flipbook: { columns: 4, rows: 1, fps: 0, random: true },
			shape: { type: 'cylinder', radius, height: high, rim: true },
			rate: rate / 2,
			lifetime: [0.7, 1.1],
			speed: [0.05, 0.25],
			size: [
				[0, 0],
				[0.2, size * 0.7, size],
				[0.8, size * 0.7, size],
				[1, 0]
			],
			angle: [0, 6.28],
			rotation: [-2, 2],
			color: hot(color, 1.3),
			alpha: 1,
			blend: 'alpha',
			local: true,
			front: BEFORE
		}
	}))
/** The sun with the moon before it: a black disc, and the fire round its rim. `high` over the ground, `size` across */
const blackSun = (high: number, size: number, time: number): FxPart[] => [
	{
		offset: [0, high, 0],
		particles: {
			...own('burst'),
			bursts: [{ at: 0, count: 2 }],
			lifetime: time,
			speed: 0,
			angle: [0, 6.28],
			rotation: [-0.3, 0.3],
			size: [
				[0, size * 0.3],
				[0.1, size * 2.5],
				[0.2, size * 2],
				[1, size * 2.2]
			],
			color: [
				[0, hot('#ffffff', 2)],
				[0.2, hot(charm.light, 1.6)],
				[1, hot(dusk.body, 1.4)]
			],
			alpha: [
				[0, 0],
				[0.05, 1],
				[0.75, 0.8],
				[1, 0]
			],
			blend: 'alpha'
		}
	},
	{
		offset: [0, high, 0],
		particles: {
			...shared('halo', 'ring'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			speed: 0,
			size: [
				[0, size * 0.3],
				[0.1, size * 1.75],
				[0.2, size * 1.5],
				[1, size * 1.55]
			],
			color: [
				[0, hot('#ffffff', 1.8)],
				[0.2, charm.light],
				[1, dusk.light]
			],
			alpha: [
				[0, 0],
				[0.05, 1],
				[0.8, 1],
				[1, 0]
			],
			blend: 'alpha',
			order: 1
		}
	},
	{
		offset: [0, high, 0],
		particles: {
			texture: 'dot',
			bursts: [{ at: 0, count: 5 }],
			lifetime: time,
			speed: 0,
			size: [
				[0, size * 0.2],
				[0.1, size * 1.45],
				[0.2, size * 1.3],
				[1, size * 1.3]
			],
			color: '#0a0412',
			alpha: [
				[0, 0],
				[0.05, 1],
				[0.85, 1],
				[1, 0]
			],
			blend: 'alpha',
			order: 2
		}
	}
]
/** Three mirrors stand up round a spot, and go to pieces */
const court = (time: number): FxPart[] => [
	...[0, 1, 2].map((i): FxPart => {
		const way = (i * Math.PI * 2) / 3 + 0.5
		return {
			...thing('fx_mirror', 1.45, time, { turn: way, fade: 0.08, sink: false }),
			at: i * 0.04,
			offset: [Math.sin(way) * COURT, 0, Math.cos(way) * COURT]
		}
	}),
	...after(
		time,
		...pieces(36, 0.42, 7),
		...before(1.3, flare(dusk, 3.6, 0.16)),
		shock(dusk, 3.2, 0.45),
		cloud(['#7a4aa0', '#3a1a5a'], 5, 1, 2.6, 0.9)
	)
]
/** The mask that is put on somebody, and the three threads it hangs by */
const puppet: FxPart[] = [
	...[0, 2.1, 4.2].map((way, i): FxPart => ({
		offset: [Math.sin(way) * 0.5, 1.1 + (i % 2) * 0.35, Math.cos(way) * 0.5],
		band: {
			shape: 'along',
			facing: 'camera',
			...own('silk'),
			turn: 0,
			from: 0,
			to: 0.02,
			rise: 3.2,
			width: 0.16,
			color: hot(charm.light, 1.4),
			alpha: 0.9,
			fadeIn: 0.1,
			fade: 0.2
		}
	}))
]

export const effects: Effects = {
	'duskregent:gathers': once(...meanwhile(gather(dusk, 1.2, 44)), kindled(dusk, 1.3)),

	// ---- Splinter
	'duskregent:shard': lasts(
		// (a long piece of glass, edge on, with a white heart; what it leaves is night)
		...(
			[
				[own('tail'), dusk.deep, 1, 1.5, -3.4, 0.2],
				[mine('thrust'), dusk.body, 1.5, 1.5, -2, 1.5],
				[mine('thrust'), dusk.heart, 1.8, 0.7, -1.2, 1.3]
			] as const
		).map(([picture, color, shine, wide, long, ahead]): FxPart => ({
			band: { shape: 'along', facing: 'camera', ...picture, from: long, to: ahead, width: wide, color: hot(color, shine), fadeIn: 0.04, fade: 0.1 }
		})),
		ribbon(dusk.light, 0.3, 0.25),
		...GLASS.slice(0, 2).map((color): FxPart => ({
			particles: {
				...own('shard'),
				flipbook: { columns: 4, rows: 1, fps: 0, random: true },
				shape: { type: 'sphere', radius: 0.25 },
				rate: 24,
				lifetime: [0.3, 0.55],
				speed: [0.3, 1.5],
				gravity: 3,
				size: [
					[0, 0.2, 0.36],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-8, 8],
				color: hot(color, 1.3),
				alpha: 1,
				blend: 'alpha'
			}
		})),
		{ light: { color: dusk.body, intensity: 0.45, range: 4, fade: 0.15 } }
	),
	'duskregent:cut': once(...slashed(dusk, 0.62), ...pieces(14, 0.4, 7)),

	// ---- Mirrorcourt
	'duskregent:court': once(
		...court(0.45),
		stamp('sigil_mask', [dusk.light, dusk.body], 2.2, 1.1, { spin: 0.6 }),
		moths('#3a1a52', 10, 0.55, 4, 1.8),
		lit(dusk.body, 1.2, 6, 0.7)
	),

	// (an image of his, however it goes)
	'duskregent:image-breaks': once(
		...pieces(30, 0.5, 7),
		...before(1.5, flare(dusk, 3.4, 0.16)),
		{
			for: 0.35,
			offset: [0, 0.05, 0],
			band: {
				...own('goldseams'),
				from: [0.9, 1.5],
				to: [0.5, 1.2],
				rise: [3.2, 3.8],
				repeat: [3, 1],
				color: hot(dusk.light, 1.6),
				far: dusk.body,
				erode: [
					[0, 0],
					[1, 1]
				]
			}
		},
		shock(dusk, 1.6, 0.4),
		moths('#3a1a52', 6, 0.5, 3, 1.4)
	),

	// ---- Enthrall
	'duskregent:thread': lasts(
		...(
			[
				[own('silk'), charm.body, 0.55, 1],
				[mine('aim_line'), charm.heart, 0.18, 1.6]
			] as const
		).map(([picture, color, wide, shine]): FxPart => ({
			band: {
				shape: 'along',
				facing: 'camera',
				toward: true,
				...picture,
				width: wide,
				every: 1.2,
				bulge: -0.3,
				scroll: [0.8, 0],
				ripple: { height: 0.14, length: 2.6, speed: 2 },
				color: hot(color, shine),
				fadeIn: 0.1,
				fade: 0.4
			}
		}))
	),
	'duskregent:masked': once(
		{
			for: 0.5,
			path: (age) => [0, Math.max(1.7, 4 - age * age * 14), 0],
			model: {
				src: 'folk/fx_mask.glb',
				turn: 0,
				scale: [
					[0, 0.5],
					[0.15, 1.3],
					[0.4, 0.8],
					[1, 0.7]
				],
				fadeIn: 0.06,
				fade: 0.25
			}
		},
		...after(0.36, ...before(1.4, flare(charm, 3.2, 0.16)), shock(charm, 1.8, 0.4), moths('#ff8ad0', 9, 0.45, 3.4, 1.4)),
		stamp('sigil_mask', [hot(charm.light, 1.4), charm.body], 1.6, 1.2, { spin: 1.2 }),
		lit(charm.body, 1.2, 5, 0.7)
	),
	'duskregent:enthralled': lasts(
		...puppet,
		{ offset: [0, 2.5, 0], model: { src: 'folk/fx_mask.glb', turn: 0, scale: 0.62, fadeIn: 0.1, fade: 0.2 } },
		footed('sigil_mask', fade(charm.body, 0.9), 1, { spin: 1.6 }),
		moths('#ff8ad0', 0, 0.3, 0.8, 0.8, { bursts: undefined, rate: 8, local: true, front: BEFORE })
	),
	'duskregent:let-go': once(...before(1.4, flare(charm, 1.8, 0.14)), moths('#ff8ad0', 5, 0.35, 3, 1)),

	// ---- Eclipse
	'duskregent:light-goes': once(
		...meanwhile(
			{
				band: {
					...own('beams'),
					ground: true,
					from: [ECLIPSE * 1.05, 0.6],
					to: [ECLIPSE * 0.7, 0],
					repeat: [10, 1],
					color: [hot(dusk.light, 1.3), hot('#ffe0a0', 1.5)],
					alpha: [
						[0, 0],
						[0.3, 0.9],
						[1, 1]
					]
				}
			},
			pooled(fade(NIGHT, 0.6), ECLIPSE, { fadeIn: 0.35, fade: 0.05 }),
			edge(hot(dusk.body, 1.3), ECLIPSE, { fadeIn: 0.2, fade: 0.05 })
		)
	),
	'duskregent:eclipse': once(
		{ for: 2.2, ...pooled(fade('#1c0a30', 0.85), ECLIPSE, { fadeIn: 0.05, fade: 1 }) },
		...blackSun(7.4, 2.7, 2.2),
		// (its crown, thrown down on the ground)
		{
			for: 1.6,
			band: {
				...own('beams'),
				ground: true,
				from: [
					[0, 0.4],
					[0.3, ECLIPSE * 0.62],
					[1, ECLIPSE * 0.72]
				],
				to: [
					[0, 1],
					[0.25, ECLIPSE],
					[1, ECLIPSE]
				],
				repeat: [12, 1],
				spin: 0.12,
				color: [hot(charm.light, 1.5), hot(dusk.body, 1.4)],
				alpha: [
					[0, 1],
					[0.6, 0.8],
					[1, 0]
				]
			}
		},
		stamp('sigil_mask', [hot(dusk.light, 1.5), dusk.body], 3.4, 2.2, { spin: 0.15 }),
		shock({ ...dusk, body: '#c02a8a' }, ECLIPSE, 0.5),
		...after(0.1, shock({ deep: NIGHT, body: NIGHT, light: dusk.deep, heart: dusk.body }, ECLIPSE, 0.9, { solid: true, broad: 0.4 })),
		reach(hot(dusk.light, 1.4), ECLIPSE, 2.2),
		...raised(BREAST, flare(charm, 5, 0.18)),
		moths('#1c0a2c', 30, 0.95, 8, 2),
		moths(dusk.body, 10, 0.7, 7, 1.8),
		cloud(['#4a2a68', NIGHT], 9, 2, 8, 1.3),
		lit('#c02a8a', 2, 12, 1),
		shakes(0.45, 0.6)
	),
	'duskregent:darkened': once(...impact(dusk, 1.3)),

	// ---- what is on them
	'duskregent:terrified': lasts(over(own('sign_dread'), '#f4dcff', 1, 2.9), {
		...clouding(['#5a3a7a', NIGHT], 12, 0.7, 0.5, 0.7, { direction: [0, 1, 0] }),
		offset: [0, 0.5, 0]
	}),
	// (a little of the dark went with them: a black sun of their own)
	'duskregent:benighted': lasts(
		...(
			[
				[shared('halo', 'ring'), dusk.light, 0.8, 0],
				[{ texture: 'dot' } as const, '#0a0412', 0.7, 1]
			] as const
		).map(([picture, color, size, order]): FxPart => ({
			orbit: { radius: 0.8, turns: 0.35, height: 2.3, bob: 0.12 },
			particles: {
				...picture,
				rate: order ? 24 : 12,
				lifetime: 0.25,
				speed: 0,
				size,
				color,
				alpha: [
					[0, 0],
					[0.3, 1],
					[0.7, 1],
					[1, 0]
				],
				blend: 'alpha',
				local: true,
				front: BEFORE,
				order
			}
		})),
		pooled(fade(NIGHT, 0.45), 1.1, { spin: 0.4 }),
		moths('#5a2a80', 0, 0.36, 0.7, 0.9, { bursts: undefined, rate: 7, front: BEFORE })
	),
	'duskregent:glassed': lasts(
		{
			offset: [0, 0.05, 0],
			band: {
				...own('goldseams'),
				from: 0.95,
				to: 0.6,
				rise: 2.3,
				bulge: 0.4,
				repeat: [2, 1],
				color: hot(dusk.light, 1.6),
				far: hot(dusk.body, 1.4),
				alpha: 0.85,
				fadeIn: 0.1,
				fade: 0.3
			}
		},
		...hanging(9, 0.36, 0.95, 1.8),
		over(mine('sign_mark'), hot(dusk.light, 1.5), 0.8),
		arrows(false, dusk.light, 4)
	),
	'duskregent:unglassed': once(...pieces(12, 0.3, 4))
}

export const spells: Spells = {
	splinter: spell(dusk.body, THROW, { winds: 'duskregent:gathers', flies: 'duskregent:shard', flat: 1.2, hits: 'duskregent:cut' }),
	// (on the ground, not on him: one of the three would be marked by it)
	mirrorcourt: spell(dusk.body, RAISE, { leaves: 'duskregent:court', quiet: true, secret: 10.5 }),
	enthrall: spell(charm.body, RAISE, { winds: 'duskregent:gathers', tie: 'duskregent:thread', holds: true, cast: 'duskregent:masked', on: 'target' }),
	eclipse: spell(dusk.body, ULTIMATE, {
		winds: 'duskregent:gathers',
		stirs: 'duskregent:light-goes',
		leaves: 'duskregent:eclipse',
		hits: 'duskregent:darkened'
	}),
	'rc.enthralled': wears(charm.body, 'duskregent:enthralled', 'duskregent:let-go'),
	'rc.terrified': wears(dusk.body, 'duskregent:terrified'),
	'rc.benighted': wears(dusk.body, 'duskregent:benighted'),
	'rc.glassed': wears(dusk.body, 'duskregent:glassed', 'duskregent:unglassed'),
	'rc.likeness': wears(dusk.body)
}
