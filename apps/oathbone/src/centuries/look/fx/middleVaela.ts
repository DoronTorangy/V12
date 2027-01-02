/** Vaela, the Krakenbride: black water, ink, and the pink inside of what comes up out of them */
import type { FxDef, FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import { lasts, meanwhile, once, placed, shakes } from './middleParts'
import {
	after,
	ANY_WAY,
	BEFORE,
	before,
	breaking,
	cloud,
	clouding,
	cracked,
	drops,
	fade,
	flare,
	gather,
	hot,
	impact,
	inHand,
	kindled,
	lit,
	mine,
	moting,
	over,
	own,
	type ParticleDef,
	pooled,
	raised,
	reach,
	ringWall,
	shaft,
	shock,
	splash,
	stained,
	stamp
} from './parts'
import { type Effects, RAISE, spell, type Spells, ULTIMATE, wears } from './style'

const deep = PALETTES.krakenbride
/** Water that the deep shines through */
const black = { deep: '#140c40', body: '#3c34b4', light: '#8ea2ff', heart: '#e6f2ff' }
const INK = '#1c1238'
const SUCKER = '#ff8ab4'
const ROCKS = ['#6a7a80', '#3d4a58']
/** How far each reaches (`heroes/vaela.ts`) */
const GRASP = 2
const CLOUD = 2.8
const RISE = 3.4

const blot = { ...own('ink'), flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true } } as const
/** Ink thrown: it lands in splats and runs */
const thrownInk = (count: number, size: number, speed: number, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		...blot,
		shape: { type: 'hemisphere', radius: 0.3 },
		bursts: [{ at: 0, count }],
		lifetime: [0.4, 0.85],
		speed: [speed * 0.3, speed],
		gravity: 8,
		size: [
			[0, size * 0.4],
			[0.3, size],
			[1, size * 1.2]
		],
		angle: ANY_WAY,
		rotation: [-2, 2],
		color: [
			[0, hot('#c8b4ff', 1.2)],
			[0.3, '#8464c8', '#5a3f94'],
			[1, '#2a1a48']
		],
		alpha: [
			[0, 1],
			[0.6, 0.9],
			[1, 0]
		],
		erode: true,
		blend: 'alpha',
		...more
	}
})
/** The suckered inside of an arm, drawn on the ground by what turns under it */
const coiled = (radius: number, time: number, spin: number): FxPart =>
	stamp(
		'suckers',
		[
			[0, hot('#ffe0ea', 1.5)],
			[0.3, hot(SUCKER, 1.4)],
			[1, '#b04078']
		],
		radius,
		time,
		{
			spin: [
				[0, spin * 3],
				[0.4, spin],
				[1, spin * 0.3]
			]
		}
	)
/** Before it comes: the ground goes dark, and something turns under it, quicker and quicker */
const turning = (radius: number): FxPart[] =>
	meanwhile(
		pooled(fade(INK, 0.85), radius, {
			from: [-radius * 0.4, -radius * 1.08],
			to: [radius * 0.4, radius * 1.08],
			width: [radius * 0.8, radius * 2.16],
			alpha: [0, 1]
		}),
		{
			band: {
				shape: 'along',
				...own('suckers'),
				ground: true,
				from: [-radius * 0.4, -radius * 0.95],
				to: [radius * 0.4, radius * 0.95],
				width: [radius * 0.8, radius * 1.9],
				color: [SUCKER, hot('#ffd0e0', 1.4)],
				alpha: [0.2, 1],
				spin: [2, 9]
			}
		},
		{
			band: {
				...own('ripplering'),
				ground: true,
				from: [radius, radius * 0.2],
				to: [radius * 1.1, radius * 0.5],
				repeat: [4, 1],
				spin: -2,
				color: hot(deep.light, 1.2),
				alpha: [0.2, 1]
			}
		}
	)

/** An arm that only comes up to strike: played on it as it comes */
export const armStrikes: FxDef = once(
	...raised(0.3, flare(deep, 2.4, 0.16)),
	pooledFor(1.1, 1.1),
	coiled(1.1, 0.9, 3),
	splash(black, 6, 1.9, 0.6, 0.65),
	shock(black, 1.6, 0.45, { solid: true, picture: 'ripplering' }),
	...after(0.25, ...raised(0.8, drops(black, { count: 16, speed: 7, size: 0.28 }))),
	thrownInk(5, 0.8, 5),
	lit(deep.body, 0.9, 5, 0.4),
	shakes(0.1, 0.2)
)
function pooledFor(radius: number, time: number): FxPart {
	return {
		for: time,
		...pooled(fade(INK, 0.9), radius, {
			alpha: [
				[0, 0],
				[0.1, 1],
				[0.7, 0.9],
				[1, 0]
			]
		})
	}
}

export const effects: Effects = {
	'krakenbride:gathers': once(
		gather(deep, 1.2, 46, 0.2),
		kindled(deep, 1.4),
		...meanwhile(clouding(['#7456b8', INK], 20, 0.6, 0.4, 0.5, { front: BEFORE }))
	),
	'krakenbride:in-hand': inHand(deep),

	// ---- Black Water: it grows as it goes
	'krakenbride:spear': lasts(
		...(
			[
				[own('tail'), black.body, 1.5, 3, -5.4, 0.1],
				[own('tail'), black.light, 1.3, 1.9, -3.8, 0.5],
				[mine('thrust'), black.heart, 1.6, 2.8, -4, 2.2]
			] as const
		).map(([picture, color, shine, wide, long, ahead]): FxPart => ({
			for: 0.6,
			band: {
				shape: 'along',
				facing: 'camera',
				...picture,
				from: [-1.5, long],
				to: [ahead * 0.6, ahead],
				width: [wide * 0.55, wide],
				color: hot(color, shine),
				ends: [0.5, 0],
				fade: 0.14
			}
		})),
		// (on the ground under it, the wake)
		...placed(0, -0.95, 0, {
			for: 0.6,
			band: {
				shape: 'along',
				...own('wavecrest'),
				ground: true,
				turn: 0,
				from: [-1, -4.5],
				to: 0.4,
				width: [1, 1.3],
				color: fade(INK, 0.8),
				far: black.body,
				ends: [0.6, 0.05],
				fade: 0.35
			}
		}),
		{ trail: { color: fade('#4a38a0', 0.75), width: 1.1, time: 0.45, soft: true, blend: 'alpha', taper: true } },
		{
			particles: {
				...own('drop'),
				shape: { type: 'sphere', radius: 0.35 },
				rate: 70,
				lifetime: [0.25, 0.5],
				speed: [0.8, 2.6],
				gravity: 9,
				billboard: 'stretched',
				stretch: [1.4, 2.4],
				size: [
					[0, 0.16, 0.34],
					[1, 0.08]
				],
				color: [black.heart, black.body],
				alpha: [1, 0],
				blend: 'alpha'
			}
		},
		{ ...thrownInk(0, 0.7, 1.5, { bursts: undefined, rate: 15, lifetime: [0.25, 0.45], gravity: 3 }) },
		{ light: { color: deep.body, intensity: 0.6, range: 4, fade: 0.2 } }
	),
	'krakenbride:soaked': once(...impact(deep, 1.25), ...before(1.1, drops(black, { count: 18, speed: 7, size: 0.3 }), thrownInk(3, 0.6, 5)), {
		...splash(black, 3, 1.7, 0.4, 0.55)
	}),

	// ---- Grasp
	'krakenbride:stirs': once(...turning(GRASP)),
	'krakenbride:grasp': once(
		...raised(0.5, flare(deep, 3.6, 0.17)),
		pooledFor(GRASP, 2.2),
		...cracked(GRASP * 0.95, 4),
		coiled(GRASP * 0.95, 1.3, 2.4),
		ringWall('wavecrest', black, GRASP, 1.9, 0.6, { repeat: [5, 1], color: hot(black.body, 1.3), far: hot('#dfe8ff', 1.2) }),
		shock(deep, GRASP, 0.45, { broad: 0.35, picture: 'ripplering' }),
		splash(black, 9, 2.3, 1.2, 0.75),
		thrownInk(12, 1, 7),
		...breaking('shard', ROCKS, 14, 0.36, { high: 0.1, speed: 7, wide: 1.2 }),
		drops(black, { count: 30, speed: 9, size: 0.3, wide: 1.2 }),
		reach(hot(deep.light, 1.3), GRASP, 0.6),
		lit(deep.body, 1.3, 7, 0.5),
		shakes(0.24)
	),
	// (at the foot of an arm, as long as it stands)
	'krakenbride:foot': lasts(
		pooled(fade(INK, 0.9), 0.75, { spin: 0.6 }),
		{
			band: {
				...own('ripplering'),
				ground: true,
				from: 0.62,
				to: 0.82,
				repeat: [2, 1],
				spin: 1.4,
				color: '#7a78c8',
				alpha: 0.6,
				fadeIn: 0.2,
				fade: 0.4
			}
		},
		moting(deep, 2, 0.18, { radius: 0.7, high: 0.4 })
	),

	// ---- Inkcloud: it lies low, so that whoever is in it is seen
	'krakenbride:inkcloud': lasts(
		pooled(fade(INK, 0.92), CLOUD, { spin: 0.25 }),
		{
			for: 0.6,
			band: {
				...own('ripplering'),
				ground: true,
				from: [0, CLOUD * 0.7],
				to: [0.8, CLOUD],
				repeat: [5, 1],
				color: deep.heart,
				far: deep.light,
				alpha: [1, 0]
			}
		},
		...after(0, thrownInk(7, 0.85, 8)),
		{
			band: {
				...own('ripplering'),
				ground: true,
				from: CLOUD * 0.72,
				to: CLOUD,
				repeat: [5, 1],
				spin: 0.5,
				color: hot(deep.body, 1.3),
				far: hot(deep.light, 1.3),
				fadeIn: 0.3,
				fade: 0.5
			}
		},
		...[0, 1].map((i): FxPart => ({
			band: {
				shape: 'along',
				...own('suckers'),
				ground: true,
				turn: i * Math.PI,
				from: -CLOUD * 0.8,
				to: CLOUD * 0.8,
				width: CLOUD * 1.6,
				color: fade(i ? '#c070d8' : '#8a7af0', 0.6),
				spin: i ? -0.9 : -0.6,
				fadeIn: 0.4,
				fade: 0.6
			}
		})),
		clouding(
			[
				[0, '#8a6ad0', '#5e469c'],
				[1, '#33224e', INK]
			],
			15,
			1.35,
			0.5,
			1.5,
			{
				bursts: [{ at: 0, count: 10 }],
				shape: { type: 'cylinder', radius: CLOUD * 0.78, height: 0.3 },
				direction: [0, 0.2, 0],
				alpha: [
					[0, 0],
					[0.25, 0.62],
					[0.6, 0.45],
					[1, 0]
				],
				lit: false,
				wind: 0,
				gravity: 0
			}
		),
		{
			offset: [0, 0.2, 0],
			particles: {
				...blot,
				shape: { type: 'cylinder', radius: CLOUD * 0.8, height: 0.3 },
				direction: [0, 1, 0],
				rate: 7,
				lifetime: [0.7, 1.2],
				speed: [0.3, 0.9],
				size: [
					[0, 0.4],
					[0.4, 1.1],
					[1, 1.3]
				],
				angle: ANY_WAY,
				rotation: [-0.8, 0.8],
				color: [deep.light, '#7456b8'],
				alpha: [
					[0, 0],
					[0.3, 0.9],
					[1, 0]
				],
				erode: true,
				blend: 'alpha'
			}
		},
		{ light: { color: deep.body, intensity: 0.5, range: 5, fade: 0.4 } }
	),
	'krakenbride:settles': once(shock(deep, CLOUD, 0.5, { from: 1, picture: 'ripplering' }), cloud(['#5e469c', INK], 5, 1.1, 1, 0.9, { lit: false })),

	// ---- Krakenrise
	'krakenbride:deep-turns': once(...turning(RISE), { shake: { strength: 0.16, time: 1 } }),
	'krakenbride:deep-boils': once(
		...meanwhile(
			pooled(fade(INK, 0.95), RISE, { spin: 2, fadeIn: 0, fade: 0.1 }),
			{
				band: {
					shape: 'along',
					...own('suckers'),
					ground: true,
					from: [-RISE * 0.95, -RISE * 0.3],
					to: [RISE * 0.95, RISE * 0.3],
					width: [RISE * 1.9, RISE * 0.6],
					color: [hot(SUCKER, 1.3), hot('#fff0f6', 1.8)],
					spin: 11
				}
			},
			{
				band: {
					...own('ripplering'),
					ground: true,
					from: [RISE * 0.8, RISE * 0.1],
					to: [RISE, RISE * 0.4],
					repeat: [5, 1],
					spin: 3,
					color: hot(deep.heart, 1.3)
				}
			},
			{
				...splash(black, 0, 1.3, RISE * 0.7, 0.4),
				particles: { ...(splash(black, 0, 1.3, RISE * 0.7, 0.4) as { particles: ParticleDef }).particles, bursts: undefined, rate: 26 }
			}
		),
		shakes(0.22, 0.5)
	),
	'krakenbride:krakenrise': once(
		...raised(1, flare(deep, 7, 0.18)),
		// (the arm of it itself, out of the middle, as high as a tower)
		{ for: 1.5, model: { src: 'folk/krakenarm.glb', clip: 'Raise', scale: 2.7, turn: 0, fade: 0.5, sink: true } },
		pooledFor(RISE, 3.4),
		...cracked(RISE * 0.95, 6),
		coiled(RISE * 0.96, 2, 1.6),
		ringWall('wavecrest', black, RISE, 3.6, 0.95, { repeat: [6, 1], spin: 0.5, color: hot(black.body, 1.3), far: hot('#e8f0ff', 1.3) }),
		...after(0.06, ringWall('wavecrest', deep, RISE * 0.6, 4.6, 0.7, { repeat: [4, 1], spin: -0.8, color: hot(black.light, 1.1), far: '#ffffff' })),
		shaft(deep, 3.4, 9, 0.5, { color: hot(deep.light, 1.3), alpha: [0.8, 0] }),
		...[0, 0.16, 0.34].flatMap((at) => after(at, shock(black, RISE, 0.75, { solid: true, broad: 0.25, picture: 'ripplering' }))),
		splash(black, 14, 3, 2.3, 0.95),
		thrownInk(14, 1.1, 12),
		...breaking('shard', ROCKS, 26, 0.45, { high: 0.1, speed: 10, wide: 2.2 }),
		drops(black, { count: 60, speed: 13, size: 0.4, life: 1.2, wide: 2.2 }),
		stained('#0a0822a0', RISE * 0.8, 6),
		reach(hot(SUCKER, 1.4), RISE, 1.3),
		lit(deep.body, 2.4, 12, 1),
		shakes(0.6, 0.7)
	),

	// ---- what stays on them
	'krakenbride:wet': lasts(over(own('drop'), hot('#8ec4ff', 1.3), 0.62), {
		offset: [0, 1.5, 0],
		particles: {
			...own('drop'),
			shape: { type: 'cylinder', radius: 0.45, height: 0.6 },
			direction: [0, -1, 0],
			rate: 8,
			lifetime: [0.35, 0.6],
			speed: [0.1, 0.4],
			gravity: 5,
			billboard: 'stretched',
			stretch: [1.4, 2.4],
			size: [0.2, 0.12],
			color: [black.heart, '#6a8cff'],
			blend: 'alpha',
			front: BEFORE
		}
	}),
	'krakenbride:dries': once(...raised(0.8, drops(black, { count: 8, speed: 3, size: 0.22 }))),
	'krakenbride:inked': lasts(
		pooled(fade(INK, 0.85), 0.9),
		// (it runs down them, out of their eyes)
		...[
			[1.15, 1, 0.55, '#5a3f94'],
			[1.25, 0.8, 0.5, '#8464c8']
		].map(([high, rise, wide, color], i): FxPart => ({
			offset: [0, high as number, 0],
			band: {
				...mine('glaze'),
				from: (wide as number) + 0.14,
				to: wide as number,
				rise: rise as number,
				turn: i * 1.3,
				repeat: [2, 1],
				spin: i ? 0.2 : -0.15,
				color: color as string,
				far: INK,
				fadeIn: 0.15,
				fade: 0.3
			}
		})),
		{
			offset: [0, 1.7, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.5, height: 0.5 },
				direction: [0, -1, 0],
				rate: 12,
				lifetime: [0.4, 0.7],
				speed: [0.1, 0.4],
				gravity: 4,
				billboard: 'stretched',
				stretch: [1.6, 2.8],
				size: [
					[0, 0.1],
					[0.3, 0.3],
					[1, 0.14]
				],
				color: ['#9a7ad8', '#3a2860'],
				blend: 'alpha',
				front: BEFORE
			}
		}
	)
}

export const spells: Spells = {
	blackwater: spell(deep.body, RAISE, {
		winds: 'krakenbride:gathers',
		flies: 'krakenbride:spear',
		flat: 1.1,
		offBody: true,
		hits: 'krakenbride:soaked'
	}),
	grasp: spell(deep.body, RAISE, {
		winds: 'krakenbride:gathers',
		hands: 'krakenbride:in-hand',
		omen: 'krakenbride:stirs',
		cast: 'krakenbride:grasp',
		hits: 'krakenbride:soaked'
	}),
	inkcloud: spell(deep.body, RAISE, {
		winds: 'krakenbride:gathers',
		hands: 'krakenbride:in-hand',
		zone: 'krakenbride:inkcloud',
		over: 'krakenbride:settles',
		hits: 'krakenbride:soaked'
	}),
	// (what a third mark does to somebody is told as its ability's too, so the blast is that of its own list alone)
	krakenrise: spell(
		deep.body,
		ULTIMATE,
		{
			winds: 'krakenbride:gathers',
			hands: 'krakenbride:in-hand',
			omen: 'krakenbride:deep-turns',
			waits: 'krakenbride:deep-boils',
			hits: 'krakenbride:soaked'
		},
		{ effects: { after: { options: { strike: 'krakenbride:krakenrise' } } } }
	),
	'rc.wet': wears('#8ec4ff', 'krakenbride:wet', 'krakenbride:dries'),
	'rc.inked': wears(deep.body, 'krakenbride:inked'),
	'rc.armstrong': wears(deep.body, 'krakenbride:foot')
}
