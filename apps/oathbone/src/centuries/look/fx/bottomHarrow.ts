/** Harrow, the Whalebane: irons, tarred rope and cold water, and the last iron, which he has kept in the fire */
import type { FxPart } from '@v12-engine/client'
import { ahead, goesIn, lane, lasts, meanwhile, once, onWeapon, placed, shakes, spray, through, torn, walled } from './bottomParts'
import { PALETTES } from './colors'
import {
	after,
	BEFORE,
	before,
	BREAST,
	cloud,
	clouding,
	cooling,
	cracked,
	fade,
	flare,
	gather,
	halo,
	hot,
	kindled,
	lit,
	mine,
	moting,
	own,
	type Palette,
	pooled,
	ribbon,
	shaft,
	shards,
	shock,
	sparks,
	splash,
	tied
} from './parts'
import { type Effects, spell, type Spells, THROW, ULTIMATE, wears } from './style'

const cold = PALETTES.whalebane
/** The last iron, red from the fire */
const fired: Palette = { deep: '#5c0a06', body: '#ff2c0c', light: '#ff8430', heart: '#ffe6a8' }
const blood: Palette = { deep: '#4a0008', body: '#d01824', light: '#ff6a58', heart: '#ffe0d0' }
const ROPE = '#f0d6a0'
/** How far out on either side a thrown lance hits (`heroes/harrow.ts`), and how high it flies */
const LANCE = 0.6
const HIGH = 1.2

/** What a lance drags along under it: the ground torn open as wide as it hits, and spray to either side */
const wake = (of: Palette, long: number, wide: number): FxPart[] => [
	{
		offset: [0, 0.05 - HIGH, 0],
		band: {
			shape: 'along',
			...own('tail'),
			ground: true,
			from: -long,
			to: 0.9,
			width: wide * 2,
			color: hot(of.light, 1.4),
			alpha: 0.85,
			fadeIn: 0.05,
			fade: 0.2
		}
	},
	...[-1, 1].map((side): FxPart => ({
		offset: [side * wide * 0.5, 0.1 - HIGH, 0],
		particles: {
			...own('drop'),
			direction: [
				[side * 0.3, 0.5, -0.5],
				[side * 0.9, 1, 0]
			],
			rate: 46,
			lifetime: [0.25, 0.5],
			speed: [2, 4.5],
			gravity: 12,
			billboard: 'stretched',
			stretch: [1.4, 2.4],
			size: [0.3, 0.1],
			color: [hot(of.heart, 2), hot(of.light, 2)],
			alpha: 1,
			blend: 'alpha'
		}
	}))
]
/** The air going round its shaft */
const whistling = (of: Palette, long: number, wide: number): FxPart[] =>
	[0, 1].map((side) => ({
		band: {
			shape: 'along',
			facing: 'camera',
			...own('silk'),
			from: -long,
			to: wide * 0.4,
			width: wide * (side ? 0.75 : 1),
			every: wide * 2.4,
			scroll: [side ? 2.5 : 4, 0],
			ends: [0.7, 0.1],
			color: hot(side ? of.heart : of.light, 1.4),
			alpha: 0.8,
			fadeIn: 0.05,
			fade: 0.14
		}
	}))
/** Turns of wet rope round somebody: they are drawn tight */
const wound = (time: number): FxPart[] =>
	[0.6, 0.95, 1.3].map((high, i) => ({
		for: time,
		offset: [0, high, 0],
		band: {
			...own('rope'),
			from: [
				[0, 1.35],
				[0.2, 0.92],
				[1, 0.92]
			],
			to: [
				[0, 1.42],
				[0.2, 0.98],
				[1, 0.98]
			],
			rise: 0.26,
			tip: i % 2 ? 0.16 : -0.14,
			repeat: [8, 1],
			spin: [
				[0, 9],
				[0.3, 0],
				[1, 0]
			],
			color: hot(ROPE, 1.2),
			lit: true,
			fade: 0.15
		}
	}))

/** Chips of dark iron and wet rope off whoever an iron went into */
const chips = (count: number, speed: number, size = 0.3): FxPart[] => shards(['#3c4a52', '#7d929a', ROPE], count, size, { speed })

export const effects: Effects = {
	// his plain irons: cold water torn off them, and every third goes right through
	'whalebane:shot-leaves': once(flare(cold, 1.5, 0.1), spray(cold, 10, 7, 0.24, { shape: 'point', direction: ahead(0.35, 0.5) })),
	'whalebane:shot': lasts(...torn(cold, 3.6, 1), ribbon(cold.light, 0.2, 0.2)),
	'whalebane:shot-heavy': lasts(...torn(cold, 5.4, 1.7), ...whistling(cold, 3, 1), ribbon(cold.heart, 0.3, 0.3), {
		light: { color: cold.body, intensity: 0.4, range: 3.5, fade: 0.15 }
	}),
	'whalebane:shot-hits': goesIn(
		...through(cold, 2.4, 1, 0.18),
		flare(cold, 2, 0.11),
		spray(cold, 12, 8, 0.34, { shape: 'point', direction: ahead(0.9, 0.9) })
	),
	'whalebane:shot-hits-heavy': goesIn(
		...through(cold, 4, 1.7, 0.24),
		flare(cold, 3.4, 0.14),
		spray(cold, 24, 12, 0.46, { shape: 'point', direction: ahead(0.8, 0.9) }),
		...chips(8, 7, 0.36),
		shakes(0.07, 0.12)
	),

	// Run Through
	'whalebane:weighs': once(gather(cold, 1.3, 60, 0.2), kindled(cold, 1.5), ribbon(cold.light, 0.5, 0.25)),
	'whalebane:throws': once(
		...placed(0, BREAST, 0.9, flare(cold, 2.4, 0.14), sparks(cold, { count: 16, speed: 11, size: 0.2, life: 0.35, way: ahead(0.35) })),
		cloud('#c9d8d8', 4, 0.8, 2.4, 0.6),
		shock(cold, 1.7, 0.3, { picture: 'ripplering' })
	),
	'whalebane:lance': lasts(
		{ model: { src: 'folk/lance_flight.glb', turn: 0, scale: 1.5 } },
		...torn(cold, 5.5, 1.3),
		...wake(cold, 4.5, LANCE),
		...whistling(cold, 4, 1.1),
		ribbon(cold.heart, 0.22, 0.3),
		{ light: { color: cold.body, intensity: 0.5, range: 4, fade: 0.2 } }
	),
	'whalebane:run-through': once(
		...placed(0, 1.15, 0, ...through(cold, 4.2, 1.6, 0.28)),
		...before(1.1, flare(cold, 2.4, 0.13), spray(cold, 22, 11, 0.38, { shape: 'point', direction: ahead(0.5, 0.7) })),
		...placed(0, 1.1, 0, ...chips(8, 7)),
		shakes(0.08, 0.15)
	),

	// Sea Legs: he goes over with the wave
	'whalebane:rolls': lasts(
		...walled(3, 0.55, 1.3, { ...own('wavecrest'), repeat: [2, 1], scroll: [1.2, 0], color: hot(cold.body, 1.4), far: '#ffffff' }),
		{
			band: { shape: 'along', ...own('tail'), ground: true, from: -3, to: 0.7, width: 2, color: hot(cold.light, 1.4), fadeIn: 0.05, fade: 0.3 }
		},
		// (the wave he goes over with, before him)
		{
			offset: [0, 0, 0.2],
			band: {
				...own('wavecrest'),
				from: 1,
				to: 1.4,
				rise: 1.2,
				arc: 2.6,
				ends: 0.25,
				repeat: [1, 1],
				color: hot(cold.body, 1.4),
				far: '#ffffff',
				fadeIn: 0.04,
				fade: 0.2
			}
		},
		...before(0.5, spray(cold, 0, 5, 0.42, { bursts: undefined, rate: 130, shape: { type: 'hemisphere', radius: 0.7 } }))
	),
	'whalebane:lands': once(shock(cold, 2, 0.45, { solid: true, picture: 'ripplering' }), splash(cold, 5, 1.3, 0.8, 0.5), spray(cold, 16, 6, 0.26)),
	'whalebane:sealegs': lasts(
		...halo(cold, 0.95, 1.2),
		{
			band: {
				...own('wavecrest'),
				from: 0.9,
				to: 1.08,
				rise: 0.55,
				repeat: [3, 1],
				spin: 2.4,
				color: hot(cold.body, 1.3),
				far: '#ffffff',
				alpha: 0.9,
				fadeIn: 0.15,
				fade: 0.25
			}
		},
		...onWeapon(blood, 0.3),
		moting(cold, 6, 0.2)
	),
	// the iron is still in them, and it runs
	'whalebane:bleeds': lasts(
		{ offset: [0.1, 1.25, 0], model: { src: 'folk/harpoon_shot.glb', turn: 0.9, scale: 2.5, fadeIn: 0.05, fade: 0.2 } },
		{
			offset: [0, 1.1, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.6, height: 0.5 },
				rate: 24,
				lifetime: [0.4, 0.65],
				speed: [0.3, 1.4],
				gravity: 8,
				billboard: 'stretched',
				stretch: [1.2, 2.2],
				size: [0.42, 0.2],
				color: [hot(blood.light, 1.2), hot(blood.body, 1.3)],
				alpha: 1,
				blend: 'alpha',
				front: BEFORE * 1.3
			}
		},
		pooled(fade(blood.body, 0.7), 0.9, { spin: 0 })
	),

	// Barrel
	'whalebane:iron': lasts({ model: { src: 'folk/lance_flight.glb', turn: 0, scale: 1.05 } }, ...torn(cold, 3.4, 0.9), ...wake(cold, 2.4, 0.45), {
		light: { color: cold.body, intensity: 0.4, range: 3.5, fade: 0.2 }
	}),
	'whalebane:rope': lasts(tied('rope', hot(ROPE, 1.4), 0.4, { ripple: { height: 0.3, length: 2.4, speed: 4 } })),
	'whalebane:hooked': once(
		...placed(0, 1.15, 0, ...through(cold, 2.4, 1.1, 0.22)),
		...before(1.1, flare(cold, 2.2, 0.13), spray(cold, 16, 7, 0.3)),
		...wound(0.75),
		shakes(0.14, 0.2)
	),
	// (from whoever drags it to the barrel, as thick as an arm: it has to be seen that the two are one)
	'whalebane:line': lasts(tied('rope', hot(ROPE, 1.5), 0.34, { bulge: -0.5 })),
	// on whoever drags it: two turns of the rope, and water running off
	'whalebane:dragging': lasts(
		...[0.75, 1.05].map((high, i): FxPart => ({
			offset: [0, high, 0],
			band: {
				...own('rope'),
				from: 0.82,
				to: 0.9,
				rise: 0.24,
				tip: i ? 0.16 : -0.14,
				repeat: [8, 1],
				color: hot(ROPE, 1.2),
				lit: true,
				fadeIn: 0.1,
				fade: 0.15
			}
		})),
		{
			offset: [0, 1, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.7, height: 0.3 },
				rate: 12,
				lifetime: [0.35, 0.55],
				speed: [0.2, 0.8],
				gravity: 8,
				billboard: 'stretched',
				stretch: [1.2, 2],
				size: [0.28, 0.12],
				color: [hot(cold.heart, 1.6), hot(cold.light, 1.6)],
				alpha: 1,
				blend: 'alpha',
				front: BEFORE
			}
		}
	),
	// on the barrel: where it can be hit is said by a ring that beats, and it ploughs the ground wet
	'whalebane:barrel': lasts(
		{
			band: {
				...own('wavecrest'),
				from: 0.62,
				to: 0.95,
				rise: 0.35,
				repeat: [3, 1],
				spin: 1.6,
				color: hot(cold.body, 1.3),
				far: '#ffffff',
				fadeIn: 0.1,
				fade: 0.2
			}
		},
		{ offset: [0, 0.5, 0], ...ribbon(ROPE, 0.5, 0.5) },
		{
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.5, height: 0.2 },
				rate: 20,
				lifetime: [0.3, 0.5],
				speed: [1, 2.6],
				gravity: 9,
				billboard: 'stretched',
				stretch: [1.3, 2.2],
				size: [0.3, 0.12],
				color: [hot(cold.heart, 1.8), hot(cold.light, 1.8)],
				alpha: 1,
				blend: 'alpha'
			}
		}
	),
	'whalebane:barrel-breaks': once(
		...placed(0, 0.5, 0, ...shards(['#6b4428', '#8d6238', '#3a2a20', ROPE], 16, 0.42, { speed: 6 })),
		splash(cold, 6, 1.2, 0.9, 0.5),
		spray(cold, 18, 6, 0.3),
		shock(cold, 1.5, 0.35, { solid: true, picture: 'ripplering' })
	),

	// The Last Iron
	'whalebane:last-drawn': once(
		gather(fired, 2, 90, 0.28),
		kindled(fired, 2.4),
		...meanwhile(
			{
				particles: {
					...own('burst'),
					rate: 20,
					lifetime: 0.1,
					speed: 0,
					angle: [0, 6.28],
					size: 0.9,
					color: hot(fired.light, 1.5),
					alpha: 1,
					blend: 'alpha',
					front: BEFORE,
					local: true
				}
			},
			{ light: { color: fired.body, intensity: 0.9, range: 6, fade: 0.2 } }
		)
	),
	'whalebane:last-breath': once(
		...meanwhile(
			{
				band: {
					...mine('aim_line'),
					ground: true,
					from: [3.3, 0.7],
					to: [3.9, 1.1],
					color: hot(fired.body, 1.5),
					alpha: [
						[0, 0],
						[0.3, 0.9],
						[1, 1]
					]
				}
			},
			{
				band: {
					...own('wind'),
					ground: true,
					from: [1.6, 0.4],
					to: [3.6, 1.6],
					repeat: [3, 1],
					spin: [2, 9],
					color: hot(fired.light, 1.3),
					alpha: [
						[0, 0],
						[0.4, 0.8],
						[1, 1]
					]
				}
			},
			moting(fired, 26, 0.26, { radius: 1.3, high: 0.4, up: 2.6 })
		)
	),
	'whalebane:last-thrown': once(
		...placed(0, BREAST, 1, flare(fired, 4, 0.16), sparks(fired, { count: 34, speed: 16, size: 0.26, life: 0.45, way: ahead(0.45) })),
		shock(fired, 3, 0.4, { solid: true }),
		cloud('#8a7468', 7, 1.2, 4, 0.9),
		lit(fired.body, 1.6, 8, 0.35),
		shakes(0.25, 0.25)
	),
	'whalebane:last': lasts(
		{ model: { src: 'folk/lance_flight.glb', turn: 0, scale: 2.2 } },
		...torn(fired, 9, 2.3),
		...wake(fired, 7, 0.8),
		...whistling(fired, 7, 1.9),
		ribbon(fired.heart, 0.4, 0.4),
		clouding('#5a3a34', 24, 0.9, 0.5, 0.7),
		{ light: { color: fired.body, intensity: 1.1, range: 7, fade: 0.3 } }
	),
	'whalebane:last-hits': once(
		...placed(0, 1.2, 0, ...through(fired, 6.5, 2.6, 0.32)),
		...before(1.1, flare(fired, 4.6, 0.18), spray(blood, 34, 11, 0.42, { shape: 'point', direction: ahead(0.7, 0.9) })),
		// it stands in them, and out of them behind
		{ for: 2, offset: [0, 1.25, 0.5], model: { src: 'folk/lance_flight.glb', turn: 0, scale: 1.35, fade: 0.3 } },
		...after(0.1, shock(fired, 2.6, 0.55, { solid: true, broad: 0.3 })),
		...cracked(2, 5, fired),
		...behind(),
		shaft(fired, 1.6, 7, 0.5),
		cloud('#8a7468', 8, 1.4, 4.5, 1.1),
		lit(fired.body, 2, 9, 0.6),
		shakes(0.45, 0.4)
	),
	// the rope holds: drawn tight from his hand to them, glowing at their end, and it beats while he can go after it
	'whalebane:holds': lasts(tied('rope', hot(ROPE, 1.6), 0.46, { bulge: 0 }), {
		band: {
			shape: 'along',
			facing: 'camera',
			toward: true,
			...mine('aim_line'),
			width: 0.95,
			every: 2.4,
			scroll: [-2.2, 0],
			color: hot(fired.light, 1.5),
			alpha: 0.65,
			fadeIn: 0.1,
			fade: 0.15
		}
	}),
	'whalebane:roped': lasts(
		...[0.8, 1.15].map((high, i): FxPart => ({
			offset: [0, high, 0],
			band: {
				...own('rope'),
				from: 0.86,
				to: 0.94,
				rise: 0.26,
				tip: i ? 0.18 : -0.16,
				repeat: [8, 1],
				color: hot(ROPE, 1.3),
				lit: true,
				fadeIn: 0.05,
				fade: 0.15
			}
		})),
		...halo(fired, 1.05, 1.3)
	),
	// he goes along his own rope, over the ground
	'whalebane:goes': lasts(
		...placed(0, 1.1, 0, ...torn(cold, 5, 2)),
		...walled(3.4, 0.5, 1, { ...own('wavecrest'), repeat: [2, 1], scroll: [1.4, 0], color: hot(cold.body, 1.4), far: '#ffffff' }),
		...before(0.5, spray(cold, 0, 5, 0.38, { bursts: undefined, rate: 90, shape: { type: 'hemisphere', radius: 0.6 } }))
	)
}

/** What came out behind them, on the ground */
function behind(): FxPart[] {
	return [
		{
			for: 0.7,
			...lane(5, 0.9, {
				...mine('thrust'),
				from: [0, 1.5],
				to: [
					[0, 1],
					[0.2, 5],
					[1, 5.4]
				],
				color: cooling(fired),
				alpha: [
					[0, 1],
					[0.5, 0.9],
					[1, 0]
				]
			})
		}
	]
}

export const spells: Spells = {
	runthrough: spell(cold.body, THROW, {
		winds: 'whalebane:weighs',
		cast: 'whalebane:throws',
		on: 'caster',
		flies: 'whalebane:lance',
		flat: HIGH,
		hits: 'whalebane:run-through'
	}),
	sealegs: spell(cold.body, undefined, { rushes: 'whalebane:rolls', lands: 'whalebane:lands', quiet: true }),
	'rc.sealegs': wears(cold.body, 'whalebane:sealegs'),
	'rc.bleeding': wears(blood.body, 'whalebane:bleeds'),
	reelin: spell(cold.body, THROW, {
		winds: 'whalebane:weighs',
		flies: 'whalebane:iron',
		flat: HIGH,
		line: 'whalebane:rope',
		hits: 'whalebane:hooked'
	}),
	'rc.barreled': wears(cold.body, 'whalebane:dragging'),
	'rc.adrift': wears(cold.body, undefined, undefined, { bond: 'whalebane:line' }),
	'rc.lastrope': wears(fired.body, 'whalebane:roped', undefined, { bond: 'whalebane:holds' }),
	lastiron: spell(fired.body, ULTIMATE, {
		winds: 'whalebane:last-drawn',
		stirs: 'whalebane:last-breath',
		cast: 'whalebane:last-thrown',
		on: 'caster',
		flies: 'whalebane:last',
		flat: HIGH,
		hits: 'whalebane:last-hits',
		rushes: 'whalebane:goes',
		lands: 'whalebane:lands'
	})
}
