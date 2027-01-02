/** Ghesh, the Thornmantle: dead wood, thorns, and a green venom in them. What it does is grown, and not cast */
import type { FxBand, FxDef, FxPart } from '@v12-engine/client'
import {
	after,
	BEFORE,
	before,
	breaking,
	cloud,
	clouding,
	drifting,
	dusted,
	flare,
	hot,
	impact,
	mine,
	motes,
	moting,
	own,
	type Palette,
	raised,
	ribbon,
	shock,
	sparks,
	splash
} from './parts'
import { type Effects, RAISE, spell, type Spells, wears } from './style'

const venom: Palette = { deep: '#2c6a10', body: '#8ae03c', light: '#dcff8c', heart: '#fbffe8' }
/** Its canes: brown at the foot, pale where they are young */
const WOOD = '#8a6440'
const YOUNG = '#d8c088'
const EARTH = '#7a6248'
const LEAVES = ['#8a7a3a', '#5f7a34', '#a8683a']
const BARK = ['#5a4634', '#8a7050']

const once = (...parts: FxPart[]): FxDef => ({ parts })
const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
const winding = (...parts: FxPart[]): FxDef => ({ params: { time: 0.3 }, parts })

const leaves = (count: number, speed = 4, high = 0.9, size = 0.4): FxPart[] =>
	drifting('scrap', LEAVES, count, size, { high, wide: 0.6, speed, life: 1.6 })
const bark = (count: number, speed = 5, high = 0.9): FxPart[] => breaking('splinter', BARK, count, 0.55, { high, speed, wide: 0.5 })
/** A hedge of thorns standing round a place: `radius` its far side, leaning in by `leans` */
const hedge = (radius: number, high: number, leans: number, more: Partial<FxBand> = {}): FxBand => ({
	...mine('brambles'),
	from: radius,
	to: radius - leans,
	rise: high,
	repeat: [Math.max(2, Math.round((radius * 6.28) / (high * 1.5))), 1],
	color: WOOD,
	far: YOUNG,
	lit: true,
	...more
})
/** One of its two forelegs as it shuts on somebody, from the one side or the other */
const scythe = (size: number, side: number, time: number): FxPart[] =>
	(
		[
			[1.07, hot(venom.deep, 1.5), 0.8],
			[1, hot('#fff4d8', 1.25), 1]
		] as const
	).map(([share, color, alpha]) => ({
		offset: [0, 0, 0],
		for: time,
		particles: {
			...mine(side > 0 ? 'scythe' : 'scythe_left'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: time,
			speed: 0,
			// (open, and then shut)
			angle: side * 2.1,
			rotation: [
				[0, (-side * 0.9 * 2.6) / (time * 0.45)],
				[0.4, 0],
				[1, 0]
			],
			size: [
				[0, size * share * 0.8],
				[0.3, size * share],
				[1, size * share * 1.04]
			],
			color,
			alpha: [
				[0, 0],
				[0.08, alpha],
				[0.6, alpha],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE * 1.6
		}
	}))

const RING = 4
const WIDE = 0.8

export const effects: Effects = {
	// its venom in somebody: green drops that fall, and a bramble round them that they carry along
	'thornmantle:venom': lasts(
		{
			offset: [0, 1, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.5, height: 0.9 },
				rate: 16,
				lifetime: [0.4, 0.65],
				speed: [0.1, 0.5],
				gravity: 7,
				billboard: 'stretched',
				stretch: [1.2, 2.2],
				size: [0.34, 0.16],
				color: [hot(venom.body, 1.4), venom.deep],
				blend: 'alpha',
				front: BEFORE
			}
		},
		{
			offset: [0, 0.55, 0],
			band: {
				...mine('brambles'),
				from: 0.78,
				to: 0.74,
				rise: 0.42,
				repeat: [5, 1],
				spin: 0.5,
				color: hot(venom.body, 1.3),
				far: hot(venom.light, 1.2),
				fadeIn: 0.15,
				fade: 0.25
			}
		},
		moting(venom, 4, 0.2, { up: 0.6 }),
		// (a puddle of it, and no ring: a green ring is how one's own side is marked)
		{
			band: {
				shape: 'along',
				...own('pool'),
				ground: true,
				from: -0.85,
				to: 0.85,
				width: 1.7,
				spin: 0.3,
				color: hot(venom.body, 1.1),
				alpha: 0.7,
				fadeIn: 0.3,
				fade: 0.3
			}
		}
	),
	'thornmantle:bites': once(...before(1, { ...splash(venom, 2, 0.8, 0.2, 0.35) }, sparks(venom, { count: 6, speed: 4, size: 0.16, life: 0.35 }))),

	'thornmantle:crouches': winding({
		for: (p) => p.time as number,
		...clouding(EARTH, 30, 0.7, 1.2, 0.5, { shape: { type: 'cylinder', radius: 0.7, height: 0.1 } })
	}),
	'thornmantle:springs': {
		length: 0.45,
		parts: [
			...raised(1.1, ribbon(venom.body, 1.3, 0.3, 0.7), ribbon(venom.heart, 0.35, 0.24, 0.95)),
			// (both scythes held out ahead of it)
			...[1, -1].map((side): FxPart => ({
				offset: [0, 1.3, 0],
				band: {
					shape: 'along',
					...mine(side > 0 ? 'scythe_left' : 'scythe'),
					from: 0.3,
					to: 2.7,
					width: 1.9,
					turn: side * 0.55,
					color: hot('#fff0cc', 1.2),
					fadeIn: 0.05,
					fade: 0.12
				}
			})),
			...leaves(8, 2.4)
		]
	},
	'thornmantle:lands': once(...dusted(EARTH, 1.5, 5), ...leaves(6, 3, 0.3)),
	'thornmantle:snaps': once(
		...raised(1.5, ...scythe(3, 1, 0.45), ...scythe(3, -1, 0.45)),
		...after(0.14, ...before(1.2, flare(venom, 2, 0.13), sparks(venom, { count: 16, speed: 8, size: 0.2, life: 0.4 })), ...bark(6, 4, 1), {
			flash: { color: '#dcff8c', time: 0.1 }
		})
	),

	// bark closes over it from the feet up
	'thornmantle:hardens': winding(
		{
			for: (p) => p.time as number,
			band: hedge(1.25, 2.6, 0.5, {
				rise: [
					[0, 0.2],
					[1, 2.8]
				],
				from: [1.7, 1.1],
				to: [1.5, 0.5],
				repeat: [3, 1],
				spin: 1.4,
				fadeIn: 0.08
			})
		},
		{
			for: (p) => p.time as number,
			...clouding(EARTH, 20, 0.7, 0.8, 0.6, { shape: { type: 'cylinder', radius: 0.9, height: 0.1 } })
		}
	),
	'thornmantle:stands': once(
		...leaves(16, 3.5, 2),
		cloud(EARTH, 5, 0.9, 1.6, 0.8),
		shock({ deep: EARTH, body: EARTH, light: YOUNG, heart: YOUNG }, 1.5, 0.45, { solid: true })
	),
	// (only its own side knows: a ring of thorns at its foot)
	'thornmantle:branch': lasts({
		band: {
			...mine('brambles'),
			ground: true,
			from: 0.72,
			to: 1.05,
			repeat: [7, 1],
			color: hot(venom.body, 1.2),
			alpha: 0.7,
			fadeIn: 0.4,
			fade: 0.3
		}
	}),
	'thornmantle:wakes': once(...bark(18, 7, 1.4), ...leaves(14, 5, 1.6), ...dusted(EARTH, 1.7, 6), { shake: 0.1 }),
	// what it has in hand for the first strike
	'thornmantle:ambush': lasts(
		...[0, 0.5].map((phase): FxPart => ({
			offset: [0, 1.3, 0],
			orbit: { radius: 0.9, turns: 0.9, phase },
			trail: { color: [...hot(venom.light, 1), 0.75], width: 0.2, time: 0.36, soft: true, blend: 'alpha', taper: true }
		})),
		{
			offset: [0, 2.9, 0],
			particles: {
				...mine('claws'),
				rate: 2,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.95,
				speed: 0,
				angle: 0.9,
				size: [
					[0, 0.6],
					[0.25, 0.95],
					[1, 0.85]
				],
				color: hot(venom.light, 1.4),
				alpha: [
					[0, 0],
					[0.25, 1],
					[0.7, 1],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		}
	),
	'thornmantle:strikes': once(...impact(venom, 1.2), ...bark(10, 6)),

	// (quietly: nobody should be told which of the two is the husk)
	'thornmantle:sheds': once(...leaves(12, 3.4, 1.2), cloud(EARTH, 6, 1, 2, 0.8)),
	'thornmantle:runs': lasts(
		...raised(0.3, ribbon(venom.body, 0.9, 0.45, 0.6), ribbon(venom.light, 0.3, 0.35, 0.85)),
		{
			offset: [0, 0.4, 0],
			particles: {
				...own('scrap'),
				fallback: 'dot',
				flipbook: { columns: 4, rows: 1, fps: 0, random: true },
				shape: { type: 'cylinder', radius: 0.6, height: 0.8 },
				rate: 12,
				lifetime: [0.5, 0.9],
				speed: [0.2, 0.9],
				gravity: 0.6,
				noise: 0.8,
				size: [
					[0, 0.2, 0.36],
					[1, 0.1]
				],
				angle: [0, 6.28],
				rotation: [-4, 4],
				color: [[0, LEAVES[0], LEAVES[1]]],
				alpha: [
					[0, 1],
					[0.7, 1],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		{
			band: {
				...own('wind'),
				from: 0.75,
				to: 1.05,
				rise: 0.55,
				repeat: [2, 1],
				spin: 6,
				color: venom.heart,
				far: venom.light,
				fadeIn: 0.15,
				fade: 0.3
			}
		}
	),

	'thornmantle:calls': winding(
		{
			for: (p) => p.time as number,
			particles: {
				...own('burst'),
				rate: 18,
				lifetime: 0.14,
				speed: 0,
				angle: [0, 6.28],
				size: 1,
				color: venom.light,
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{
			for: (p) => p.time as number,
			...clouding(EARTH, 16, 0.7, 0.8, 0.5, { shape: { type: 'cylinder', radius: 0.7, height: 0.1 } })
		}
	),
	// where it is called the ground heaves, all along the ring
	'thornmantle:heaves': {
		params: { time: 0.4 },
		parts: [
			{
				for: (p) => p.time as number,
				band: {
					...own('furrow'),
					ground: true,
					from: RING - WIDE,
					to: RING,
					repeat: [9, 1],
					color: '#ffffff',
					alpha: [
						[0, 0],
						[1, 0.9]
					]
				}
			},
			{
				for: (p) => p.time as number,
				...clouding(EARTH, 50, 0.7, 0.5, 0.6, { shape: { type: 'ring', radius: RING - WIDE / 2 }, direction: [0, 1, 0] })
			}
		]
	},
	'thornmantle:bursts': once(
		...[0, 1].map((i): FxPart => ({
			at: i * 0.04,
			offset: [0, 0.2, 0],
			particles: {
				...own('splinter'),
				fallback: 'dot',
				flipbook: { columns: 4, rows: 1, fps: 0, random: true },
				shape: { type: 'ring', radius: RING - WIDE / 2 },
				direction: [
					[-0.4, 1, -0.4],
					[0.4, 1, 0.4]
				],
				bursts: [{ at: 0, count: 26 }],
				lifetime: [0.5, 0.9],
				speed: [3, 7],
				gravity: 13,
				size: [
					[0, 0.35, 0.65],
					[0.85, 0.35, 0.65],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-9, 9],
				color: BARK[i],
				blend: 'alpha',
				lit: true
			}
		})),
		{
			offset: [0, 0.2, 0],
			...cloud(EARTH, 22, 0.9, 1.2, 0.9, { shape: { type: 'ring', radius: RING - WIDE / 2 } })
		},
		shock(venom, RING + 0.15, 0.45, { broad: 0.3, from: 0.7 }),
		{ light: { color: venom.body, intensity: 0.7, range: 8, fade: 0.3 }, for: 0.2 },
		{ shake: 0.28 }
	),
	'thornmantle:thicket': {
		params: { time: 4 },
		loop: true,
		stop: 'fade',
		fade: 0.3,
		parts: [
			// the torn ground it stands in
			{
				band: {
					...own('furrow'),
					ground: true,
					from: RING - WIDE - 0.1,
					to: RING + 0.1,
					repeat: [9, 1],
					color: '#ffffffe0',
					fadeIn: 0.1,
					fade: 0.4
				}
			},
			// canes, three deep: they shoot up past their height, stand, and go back into the ground
			...[
				[RING, 2.1, -0.25, 0],
				[RING - WIDE / 2, 2.8, 0.05, 0.06],
				[RING - WIDE, 1.8, 0.4, 0.1]
			].map(([radius, high, leans, at], i): FxPart => ({
				for: (p) => (p.time as number) - at,
				at,
				band: hedge(radius, high, leans, {
					turn: i * 0.7,
					rise: [
						[0, 0.05],
						[0.035, high * 1.22],
						[0.07, high * 0.94],
						[0.1, high],
						[0.94, high],
						[1, 0.05]
					],
					color: i === 1 ? '#a87c4c' : WOOD,
					far: i === 1 ? hot(YOUNG, 1.1) : YOUNG
				})
			})),
			// the venom that shines in between
			{
				offset: [0, 0.05, 0],
				band: {
					...own('beams'),
					from: RING - WIDE / 2,
					to: RING - WIDE / 2,
					rise: 1.1,
					repeat: [9, 1],
					spin: 0.1,
					color: hot(venom.body, 1.2),
					far: venom.light,
					alpha: 0.75,
					fadeIn: 0.3,
					fade: 0.3
				}
			},
			{
				offset: [0, 0.4, 0],
				...motes(venom, 0, 0.26),
				particles: {
					...(motes(venom, 0, 0.26) as Extract<FxPart, { particles: unknown }>).particles,
					bursts: undefined,
					rate: 16,
					shape: { type: 'ring', radius: RING - WIDE / 2 },
					lifetime: [0.8, 1.4],
					speed: [0.2, 0.7],
					gravity: -0.5
				}
			}
		]
	},
	'thornmantle:withers': once({ offset: [0, 0.1, 0], ...cloud(EARTH, 16, 0.8, 0.6, 0.8, { shape: { type: 'ring', radius: RING - WIDE / 2 } }) }),
	'thornmantle:torn': once(
		...before(1, flare(venom, 1.8, 0.13), sparks(venom, { count: 12, speed: 7, size: 0.2, life: 0.4 })),
		{
			for: 0.45,
			band: hedge(1, 1.9, 0.2, {
				rise: [
					[0, 0.1],
					[0.2, 2.1],
					[0.6, 1.9],
					[1, 0.1]
				],
				repeat: [3, 1]
			})
		},
		...bark(10, 6),
		{ flash: { color: '#dcff8c', time: 0.12 } }
	),
	// slowed: a piece of it comes along, wound round the legs
	'thornmantle:thorned': lasts(
		{
			band: hedge(0.95, 1.15, 0.05, { repeat: [3, 1], lit: false, spin: -0.3, color: '#b08850', far: hot(venom.light, 1.2), fadeIn: 0.1, fade: 0.25 })
		},
		{
			offset: [0, 1.7, 0],
			particles: {
				...mine('sign_slow'),
				shape: { type: 'ring', radius: 0.7 },
				direction: [0, -1, 0],
				rate: 5,
				lifetime: [0.6, 0.9],
				speed: [1, 1.5],
				size: [
					[0, 0.3],
					[0.3, 0.55],
					[1, 0.42]
				],
				color: hot(venom.light, 1.3),
				alpha: [
					[0, 0],
					[0.25, 1],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		}
	)
}
export const spells: Spells = {
	thornvenom: spell(venom.body, undefined, { hits: 'thornmantle:bites' }, { quiet: true }),
	scythesnap: spell(venom.body, undefined, {
		stirs: 'thornmantle:crouches',
		rushes: 'thornmantle:springs',
		lands: 'thornmantle:lands',
		hits: 'thornmantle:snaps'
	}),
	deadbranch: spell(WOOD, undefined, { stirs: 'thornmantle:hardens', cast: 'thornmantle:stands', on: 'caster' }, { quiet: true }),
	shedhusk: spell(WOOD, undefined, { cast: 'thornmantle:sheds' }, { quiet: true }),
	thicket: spell(venom.body, RAISE, {
		winds: 'thornmantle:calls',
		omen: 'thornmantle:heaves',
		cast: 'thornmantle:bursts',
		zone: 'thornmantle:thicket',
		over: 'thornmantle:withers',
		hits: 'thornmantle:torn'
	}),
	'rc.venom': wears(venom.body, 'thornmantle:venom'),
	'rc.deadbranch': wears(WOOD, 'thornmantle:branch', 'thornmantle:wakes'),
	'rc.ambush': wears(venom.body, 'thornmantle:ambush', 'thornmantle:strikes'),
	'rc.shed': wears(WOOD, 'st:unseen'),
	'rc.runs': wears(venom.body, 'thornmantle:runs'),
	'rc.skin': wears(WOOD),
	'rc.thorned': wears(venom.body, 'thornmantle:thorned')
}
