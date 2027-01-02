/** Ghesh, the Thornmantle: dead wood, thorns, and a green venom in them. What it does is grown, and not cast */
import type { FxBand, FxDef, FxPart, Gradient, ParticleDef } from '@v12-engine/client'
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
import { shakes, swing, uneven } from './jungleParts'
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

/** Thorns that shoot up out of the ground on a spot, and go back into it */
const thorns = (radius: number, high: number, time: number): FxPart => ({
	for: time,
	band: hedge(radius, high, 0.25, {
		rise: [
			[0, 0.1],
			[0.18, high * 1.2],
			[0.6, high],
			[1, 0.05]
		],
		repeat: [3, 1],
		far: hot(venom.light, 1.1)
	})
})
/** How many lengths the hedge is made of: each has as much of it as the next, and nowhere is there a way through that the rules do not know of */
const LENGTHS = 12
/** One length of it: tufts of every size, leaning every way, their feet in the earth. They shoot up past their height, stand, and go back down */
const tufts = (i: number, count: number, low: number, high: number, color: Gradient, more: Partial<ParticleDef> = {}): FxPart => {
	const turn = ((i + uneven(i, -0.2, 0.2)) / LENGTHS) * Math.PI * 2
	const far = RING - WIDE / 2
	return {
		at: uneven(i, 0, 0.12, 1),
		offset: [Math.cos(turn) * far, 0.75, Math.sin(turn) * far],
		particles: {
			...mine('thornbush'),
			shape: { type: 'cylinder', radius: 0.75, height: 0.05 },
			bursts: [{ at: 0, count }],
			lifetime: (p) => [(p.time as number) * 0.95, p.time as number],
			speed: 0,
			stretch: [0.8, 1.15],
			angle: [-0.3, 0.3],
			size: [
				[0, 0],
				[0.035, low * 1.15, high * 1.25],
				[0.07, low * 0.95, high * 0.95],
				[0.1, low, high],
				[0.94, low, high],
				[1, 0]
			],
			color,
			alpha: 1,
			blend: 'alpha',
			lit: true,
			...more
		}
	}
}
/** Earth broken open along the ring: cracks and crumbs lying every way, and no edge to them */
const broken = (time: (p: { time?: unknown }) => number, opens: number): FxPart[] =>
	(
		[
			['billow', 26, 1.5, '#3a2a1ce0', 0.05],
			['cracks', 15, 2.1, '#ffffff', 0.08]
		] as const
	).map(([picture, count, size, color, up]) => ({
		offset: [0, up, 0],
		particles: {
			...own(picture),
			...(picture === 'billow' && { flipbook: { columns: 2, rows: 2, fps: 0, random: true } }),
			shape: { type: 'ring', radius: RING - WIDE / 2 },
			bursts: [{ at: 0, count }],
			lifetime: (p) => [time(p) * 0.9, time(p)],
			speed: 0,
			billboard: 'flat',
			angle: [0, 6.28],
			size: [
				[0, size * 0.2],
				[opens, size * 0.7, size * 1.2],
				[1, size * 0.7, size * 1.2]
			],
			color,
			alpha: [
				[0, 0],
				[opens, 0.9],
				[0.85, 0.9],
				[1, 0]
			],
			blend: 'alpha',
			lit: true
		}
	}))
/** The edge of its scythes: old bone, green where the venom runs */
const BONE: Palette = { deep: '#5a4a2c', body: '#8ae03c', light: '#fff0c8', heart: '#fffbe8' }

export const effects: Effects = {
	// its forelegs come down from above, one after the other, and venom is flung off them
	'thornmantle:blow': once(
		...swing(BONE, 2.05, { arc: 2.3, roll: 0.5, tip: 0.3, broad: 0.55, high: 1.7, time: 0.36 }),
		...raised(1.1, sparks(venom, { count: 5, speed: 5, size: 0.18, life: 0.4 }))
	),
	'thornmantle:blow-back': once(
		...swing(BONE, 2.05, { arc: 2.3, way: -1, roll: 0.5, tip: 0.3, broad: 0.55, high: 1.7, time: 0.36 }),
		...raised(1.1, sparks(venom, { count: 5, speed: 5, size: 0.18, life: 0.4 }))
	),
	// the third with both of them, and they shut
	'thornmantle:blow-hard': once(
		...swing(BONE, 2.3, { arc: 2, roll: 0.75, tip: 0.3, broad: 0.55, high: 1.6, time: 0.42 }),
		...swing(BONE, 2.3, { arc: 2, way: -1, roll: 0.75, tip: 0.3, broad: 0.55, high: 1.6, time: 0.42 }),
		...leaves(5, 3)
	),
	'thornmantle:blow-hits': once(
		...before(1, splash(venom, 1.7, 0.8, 0.18, 0.3), sparks(venom, { count: 7, speed: 6, size: 0.17, life: 0.35 })),
		...bark(3, 4)
	),
	'thornmantle:blow-hits-hard': once(
		...raised(1, ...scythe(2.1, 1, 0.36), ...scythe(2.1, -1, 0.36)),
		...after(0.1, ...before(1, flare(venom, 1.8, 0.12), sparks(venom, { count: 14, speed: 7, size: 0.2, life: 0.4 })), ...bark(7, 5)),
		thorns(0.95, 1.1, 0.5)
	),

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
				alpha: 0.4,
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
	'thornmantle:stands': once(...leaves(16, 3.5, 2), cloud(EARTH, 5, 0.9, 1.6, 0.8), ...dusted(EARTH, 1.5, 5)),
	// (only its own side knows: a dead leaf comes off it now and then, and a little of the venom shines through the bark)
	'thornmantle:branch': lasts(
		{
			offset: [0, 1.7, 0],
			particles: {
				...own('scrap'),
				fallback: 'dot',
				flipbook: { columns: 4, rows: 1, fps: 0, random: true },
				shape: { type: 'cylinder', radius: 0.6, height: 0.6 },
				direction: [0, -1, 0],
				rate: 3,
				lifetime: [1, 1.6],
				speed: [0.3, 0.7],
				gravity: 0.5,
				noise: 0.6,
				size: [
					[0, 0.24, 0.36],
					[0.8, 0.24, 0.36],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-2, 2],
				color: [[0, LEAVES[0], LEAVES[2]]],
				alpha: 1,
				blend: 'alpha',
				lit: true,
				front: 0.8
			}
		},
		moting(venom, 3, 0.16, { radius: 0.5, high: 1.5, up: 0.4 })
	),
	'thornmantle:wakes': once(...bark(18, 7, 1.4), ...leaves(14, 5, 1.6), ...dusted(EARTH, 1.7, 6), { shake: 0.1 }),
	// what it has in hand for the first strike
	'thornmantle:ambush': lasts(
		moting(venom, 5, 0.18, { radius: 0.55, high: 1.6, up: 0.8 }), // (it runs down its blades, and drips)
		{
			offset: [0, 1.9, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.75, height: 0.3 },
				direction: [0, -1, 0],
				rate: 4,
				lifetime: [0.45, 0.7],
				speed: [0.1, 0.4],
				gravity: 7,
				size: [
					[0, 0.1],
					[0.3, 0.2, 0.28],
					[0.85, 0.2, 0.28],
					[1, 0]
				],
				color: hot(venom.body, 1.3),
				alpha: 0.9,
				blend: 'alpha',
				front: BEFORE
			}
		}
	),
	'thornmantle:strikes': once(...impact(venom, 1.2), ...bark(10, 6)),

	// (quietly: nobody should be told which of the two is the husk)
	'thornmantle:sheds': once(...leaves(12, 3.4, 1.2), cloud(EARTH, 6, 1, 2, 0.8)),
	// (what is left of its bark comes off behind it)
	'thornmantle:runs': lasts(...raised(0.3, ribbon(venom.body, 0.5, 0.28, 0.35)), {
		offset: [0, 0.4, 0],
		particles: {
			...own('scrap'),
			fallback: 'dot',
			flipbook: { columns: 4, rows: 1, fps: 0, random: true },
			shape: { type: 'cylinder', radius: 0.6, height: 0.8 },
			rate: 14,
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
	}),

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
			...broken((p) => (p.time as number) + 0.3, 0.55),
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
		{ light: { color: venom.body, intensity: 0.7, range: 8, fade: 0.3 }, for: 0.2 },
		{ shake: 0.28 }
	),
	'thornmantle:thicket': {
		params: { time: 4 },
		loop: true,
		stop: 'fade',
		fade: 0.3,
		parts: [
			// the broken ground it stands in
			...broken((p) => (p.time as number) + 0.4, 0.03),
			...Array.from({ length: LENGTHS }, (_, i) => tufts(i, 6, 1.5, uneven(i, 2.3, 3.5, 2), [[0, '#6a4c36', '#c09a68']])),
			// (the venom has got up into some)
			...[1, 4, 6, 9].map((i) => tufts(i, 1, 1.6, 2.2, '#8fb04a')),
			// clods and torn off thorns that lie at its foot
			...[own('shard'), own('splinter')].map((picture, i): FxPart => ({
				offset: [0, 0.12, 0],
				for: 0.1,
				particles: {
					...picture,
					flipbook: { columns: 4, rows: 1, fps: 0, random: true },
					shape: { type: 'ring', radius: RING + (i ? 0.25 : -WIDE - 0.05) },
					direction: [
						[-1, 0, -1],
						[1, 0, 1]
					],
					bursts: [{ at: 0, count: 20 }],
					lifetime: [3.2, 3.9],
					speed: [0.2, 1.6],
					velocity: [
						[0, 1],
						[0.12, 0],
						[1, 0]
					],
					angle: [0, 6.28],
					size: [
						[0, 0.24, 0.55],
						[0.9, 0.24, 0.55],
						[1, 0]
					],
					color: [[0, BARK[0], EARTH]],
					alpha: 1,
					blend: 'alpha',
					lit: true
				}
			})),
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
	// (the rules play these two by name, `heroes/ghesh.ts`) the thorns shut behind it
	'hedge-takes': once(
		...leaves(16, 4.5, 1.3, 0.45),
		...bark(8, 4, 1),
		{
			for: 0.4,
			band: {
				...mine('brambles'),
				from: [
					[0, 1.9],
					[1, 0.3]
				],
				to: [
					[0, 1.5],
					[1, 0.1]
				],
				rise: 2.3,
				repeat: [4, 1],
				spin: 5,
				color: hot(venom.body, 1.2),
				far: hot(venom.light, 1.3),
				fade: 0.1
			}
		},
		...raised(1.2, flare(venom, 2, 0.14))
	),
	// and open, farther on: whoever stands there has that long to see it
	'hedge-gives': once(
		{
			for: 0.6,
			band: {
				...mine('brambles'),
				from: [
					[0, 0.3],
					[0.25, 1.35],
					[1, 1.7]
				],
				to: [
					[0, 0.1],
					[0.25, 1.9],
					[1, 2.5]
				],
				rise: [
					[0, 3.2],
					[0.3, 2.4],
					[1, 0.1]
				],
				repeat: [4, 1],
				spin: -2,
				color: hot(venom.body, 1.3),
				far: hot(venom.light, 1.4),
				fade: 0.1
			}
		},
		...leaves(20, 6, 1.5, 0.45),
		...bark(14, 7, 1.2),
		...dusted(EARTH, 1.6, 6),
		shock(venom, 1.9, 0.35, { broad: 0.3 }),
		shakes(0.1, 0.2)
	),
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
		hits: 'thornmantle:torn',
		// (stepping through it is another thing)
		secret: 4.6,
		// (the hedge is its own edge)
		ownGround: true
	}),
	'rc.venom': wears(venom.body, 'thornmantle:venom'),
	'rc.deadbranch': wears(WOOD, 'thornmantle:branch', 'thornmantle:wakes'),
	'rc.ambush': wears(venom.body, 'thornmantle:ambush', 'thornmantle:strikes'),
	'rc.shed': wears(WOOD, 'st:unseen'),
	'rc.inhedge': wears(venom.body),
	'rc.hedged': wears(venom.body, 'st:unseen'),
	'rc.runs': wears(venom.body, 'thornmantle:runs'),
	'rc.skin': wears(WOOD),
	'rc.thorned': wears(venom.body, 'thornmantle:thorned')
}
