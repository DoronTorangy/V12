/** Josk, the Hawkflint: brass and powder, straw and burrs, the blanket he was carried out in, and the glass he looks through */
import type { FxPart, Gradient } from '@v12-engine/client'
import { ahead, goesIn, lane, lasts, meanwhile, once, placed, shakes, through, torn } from './bottomParts'
import { PALETTES } from './colors'
import {
	ANY_WAY,
	BEFORE,
	before,
	BREAST,
	cloud,
	clouding,
	cooling,
	cracked,
	flare,
	gather,
	hot,
	kindled,
	lit,
	mine,
	over,
	own,
	type Palette,
	ribbon,
	shaft,
	shards,
	shock,
	sparks
} from './parts'
import { type Effects, spell, type Spells, ULTIMATE, wears } from './style'

const brass = PALETTES.hawkflint
/** What is seen through the glass: whoever is in it is about to be shot */
const glass: Palette = { deep: '#6a0a08', body: '#ff3418', light: '#ff9a50', heart: '#fff0d8' }
const STRAW = ['#e8cc80', '#c09a50', '#8a7a3a']
const POWDER: Gradient = [
	[0, '#e8dcc8'],
	[1, '#a89a88']
]
const HIGH = 1.3
/** How high his muzzle is as he aims, and how far a Long Shot flies (`heroes/josk.ts`) */
const MUZZLE = 1.6
const LONG = 14
/** How near is close enough to be seen under the blanket (`heroes/josk.ts`) */
const CLOSE = 2.5

/** Straw and burrs thrown up */
const straw = (count: number, speed: number, size: number, wide = 0.6): FxPart => ({
	offset: [0, 0.3, 0],
	particles: {
		...own('splinter'),
		fallback: 'dot',
		flipbook: { columns: 4, rows: 1, fps: 0, random: true },
		shape: { type: 'hemisphere', radius: wide },
		bursts: [{ at: 0, count }],
		lifetime: [0.5, 1],
		speed: [speed * 0.35, speed],
		gravity: 8,
		size: [
			[0, size, size * 1.5],
			[0.8, size, size * 1.5],
			[1, 0]
		],
		angle: ANY_WAY,
		rotation: [-9, 9],
		color: [hot(STRAW[0], 1.3), hot(STRAW[1], 1.2)],
		alpha: 1,
		blend: 'alpha'
	}
})
/** The glass on the ground or in the air: its ring turns in on whoever is in it */
const sighted = (size: number, color = glass.body): FxPart => ({
	band: {
		shape: 'along',
		...mine('scope'),
		ground: true,
		from: -size,
		to: size,
		width: size * 2,
		color: hot(color, 1.7),
		fadeIn: 0.1,
		fade: 0.15
	}
})
/** What a rifle does as it goes off: a tongue of fire ahead, a cross of it, and the smoke */
const muzzle = (of: Palette, size: number): FxPart[] =>
	placed(
		0,
		BREAST * 0.85,
		1.1,
		flare(of, 2 * size, 0.1),
		{
			for: 0.16,
			band: {
				shape: 'along',
				facing: 'camera',
				...mine('thrust'),
				from: [0, size],
				to: [
					[0, size],
					[0.3, 2.6 * size],
					[1, 3 * size]
				],
				width: [1.7 * size, 0.3 * size],
				color: cooling(of)
			}
		},
		...[-1, 1].map((side): FxPart => ({
			for: 0.12,
			band: {
				shape: 'along',
				facing: 'camera',
				...mine('thrust'),
				turn: side * 1.35,
				from: 0,
				to: [0.5 * size, 1.5 * size],
				width: [0.7 * size, 0.2 * size],
				color: cooling(of)
			}
		})),
		sparks(of, { count: Math.round(16 * size), speed: 13 * size, size: 0.2, life: 0.35, way: ahead(0.35) }),
		cloud(POWDER, Math.round(6 * size), 0.7 * size, 3.5 * size, 0.9, { shape: 'point', direction: ahead(0.4, 0.5) })
	)
/** Iron teeth that stand round somebody and shut */
const jaws = (time: number): FxPart => ({
	for: time,
	band: {
		...mine('teeth'),
		from: [
			[0, 1.5],
			[0.08, 0.95],
			[1, 0.95]
		],
		to: [
			[0, 2.3],
			[0.08, 0.55],
			[1, 0.55]
		],
		rise: [
			[0, 0.1],
			[0.08, 1.15],
			[1, 1.1]
		],
		repeat: [2, 1],
		color: hot('#c8ccd0', 1.25),
		far: '#ffffff',
		lit: true,
		fade: 0.25
	}
})

export const effects: Effects = {
	// his plain shots: one clean line, and the fourth, off the marked stock, like a door slammed
	'hawkflint:shot-leaves': once(
		flare(brass, 1.7, 0.08),
		{
			for: 0.12,
			band: { shape: 'along', facing: 'camera', ...mine('thrust'), from: [0, 0.6], to: [0.6, 2.4], width: [1, 0.2], color: cooling(brass) }
		},
		cloud(POWDER, 4, 0.5, 2, 0.8, { shape: 'point', direction: ahead(0.3, 0.4) })
	),
	'hawkflint:shot': lasts(...torn(brass, 5, 0.42), ribbon('#fff6dc', 0.12, 0.32)),
	'hawkflint:shot-heavy': lasts(
		...torn(brass, 8, 1.1),
		ribbon('#ffffff', 0.24, 0.4),
		{ ...clouding(POWDER, 44, 0.35, 0.3, 0.6) },
		{
			light: { color: brass.body, intensity: 0.5, range: 4, fade: 0.15 }
		}
	),
	'hawkflint:shot-hits': goesIn(
		...through(brass, 1.8, 0.5, 0.15),
		flare(brass, 1.5, 0.09),
		sparks(brass, { count: 9, speed: 10, size: 0.18, life: 0.3, way: ahead(0.6, 0.6) })
	),
	'hawkflint:shot-hits-heavy': goesIn(
		...through(brass, 5, 1.5, 0.26),
		flare(brass, 3.6, 0.14),
		sparks(brass, { count: 26, speed: 15, size: 0.28, life: 0.5, way: ahead(0.5, 0.6) }),
		...shards(['#d8b060', '#7a5a2c'], 6, 0.28, { high: 0, speed: 7 }),
		lit(brass.body, 1, 5, 0.18),
		shakes(0.14, 0.14)
	),

	// Long Shot: he looks along the barrel, and the line says how far
	'hawkflint:aims': once(gather(brass, 0.8, 40, 0.14), kindled(brass, 1.1)),
	'hawkflint:looks-along': once(
		...meanwhile(
			{
				offset: [0, MUZZLE, 0.9],
				band: {
					shape: 'along',
					facing: 'camera',
					...mine('aim_line'),
					from: 0,
					to: [
						[0, 2],
						[0.5, LONG],
						[1, LONG]
					],
					width: [0.5, 0.1],
					ends: [0, 0.5],
					color: hot(brass.heart, 1.7),
					alpha: [0.2, 1]
				}
			},
			// (the glass closes on it)
			{
				offset: [0, MUZZLE, 0.9],
				band: {
					...mine('scope'),
					shape: 'round',
					from: 0,
					to: [1.5, 0.5],
					tip: Math.PI / 2,
					color: hot(brass.light, 1.5),
					alpha: [0, 1]
				}
			}
		)
	),
	'hawkflint:longshot': once(
		...muzzle(brass, 1.7),
		// the line it leaves in the air from the muzzle on, drawn as fast as it flies: it hangs there a moment, and goes from him outward
		...(
			[
				[0.6, brass.body, 1.5, 0.75],
				[0.2, '#ffffff', 1.6, 1]
			] as const
		).map(([wide, color, strong, alpha]): FxPart => ({
			for: 0.95,
			offset: [0, MUZZLE - 0.2, 0.9],
			band: {
				shape: 'along',
				facing: 'camera',
				...own('silk'),
				from: [
					[0, 0],
					[0.55, 0],
					[1, LONG * 0.75]
				],
				to: [
					[0, 0.5],
					[0.44, LONG],
					[1, LONG]
				],
				width: [
					[0, wide],
					[0.4, wide],
					[1, wide * 0.5]
				],
				every: 5,
				ends: [0.05, 0.1],
				color: hot(color, strong),
				alpha: [
					[0, alpha],
					[0.5, alpha],
					[1, 0]
				]
			}
		})),
		// (the ground under it: dust jumps off it)
		{
			for: 0.8,
			...lane(LONG, 0.45, {
				...own('tail'),
				to: [
					[0, 1],
					[0.5, LONG],
					[1, LONG]
				],
				color: hot(brass.light, 1.3),
				alpha: [
					[0, 0.45],
					[0.5, 0.35],
					[1, 0]
				]
			})
		},
		...[0.1, 0.2, 0.3].map((at, i): FxPart => ({ at, ...cloud('#c8b48a', 3, 0.5, 1.2, 0.7), offset: [0, 0.2, 2.5 + i * 3.6] })),
		shock(brass, 1.6, 0.25, { solid: true }),
		lit(brass.body, 1.6, 7, 0.2),
		shakes(0.2, 0.18)
	),
	'hawkflint:bullet': lasts(
		...torn(brass, 6, 1.15),
		{
			particles: {
				...own('burst'),
				rate: 40,
				lifetime: 0.06,
				speed: 0,
				angle: ANY_WAY,
				size: [[0, 1.1, 1.6]],
				color: hot(brass.heart, 1.9),
				alpha: 1,
				blend: 'alpha',
				local: true
			}
		},
		{ light: { color: brass.body, intensity: 0.5, range: 4, fade: 0.15 } }
	),
	'hawkflint:shot-through': once(
		...placed(0, 1.2, 0, ...through(brass, 5.5, 1.9, 0.3)),
		...before(1.2, flare(brass, 3.4, 0.14), sparks(brass, { count: 24, speed: 15, size: 0.28, life: 0.5, way: ahead(0.5, 0.6) })),
		...placed(0, 1.1, 0, ...shards(['#d8b060', '#7a5a2c'], 6, 0.3, { speed: 7 })),
		shakes(0.14, 0.15)
	),

	// The Blanket
	'hawkflint:lies-down': once(straw(26, 5, 0.5, 0.9), ...cloudedOut(), {
		for: 0.45,
		offset: [0, 0.05, 0],
		band: {
			...mine('blanket'),
			from: [
				[0, 2.1],
				[0.6, 1.05],
				[1, 1]
			],
			to: [
				[0, 1.3],
				[0.6, 0.15],
				[1, 0.1]
			],
			rise: [
				[0, 3.4],
				[0.6, 2],
				[1, 1.7]
			],
			bulge: 0.5,
			repeat: [2, 1],
			spin: 1.5,
			color: '#d89a58',
			far: '#b0683c',
			lit: true,
			alpha: [
				[0, 0],
				[0.25, 1],
				[1, 0.9]
			],
			fade: 0.15
		}
	}),
	// what his own side sees: the blanket over him, and how near somebody has to come
	'hawkflint:blanket': lasts(
		{
			offset: [0, 0.03, 0],
			band: {
				...mine('blanket'),
				from: 1.05,
				to: 0.35,
				rise: 0.75,
				bulge: 0.3,
				repeat: [2, 1],
				color: hot('#f0a050', 1.7),
				far: hot('#d8643c', 1.6),
				fadeIn: 0.25,
				fade: 0.2
			}
		},
		straws(1.12),
		{ band: { ...mine('aim_line'), ground: true, from: CLOSE - 0.1, to: CLOSE + 0.1, color: brass.light, alpha: 0.55, fadeIn: 0.3, fade: 0.2 } }
	),
	'hawkflint:throws-off': once(straw(18, 5, 0.48, 0.8), cloud('#c8b48a', 4, 0.8, 2.4, 0.7), {
		for: 0.4,
		offset: [0, 0.1, 0],
		band: {
			...mine('blanket'),
			from: [1.05, 2],
			to: [0.35, 1.5],
			rise: [0.8, 2],
			repeat: [2, 1],
			spin: 4,
			color: hot('#f0a050', 1.7),
			erode: [
				[0, 0],
				[1, 1]
			]
		}
	}),

	// Burr Trap
	'hawkflint:sets': once(straw(14, 3.5, 0.45, 0.4), cloud('#c8b48a', 3, 0.6, 1.4, 0.6), shock(brass, 1, 0.4, { solid: true })),
	'hawkflint:snaps': once(
		jaws(1),
		...before(0.8, flare(brass, 2.6, 0.13), sparks(brass, { count: 22, speed: 9, size: 0.22, life: 0.45 })),
		straw(26, 7, 0.5, 0.8),
		...shards(['#9aa0a4', '#6a5a3c'], 8, 0.34, { high: 0.5, speed: 5 }),
		shock(brass, 2, 0.35),
		cloud('#c8b48a', 5, 0.8, 3, 0.7),
		shakes(0.16, 0.2)
	),
	// (burrs that stick to them, and an eye on them)
	'hawkflint:burred': lasts(over(mine('sign_mark'), hot(brass.body, 1.5), 0.85), sighted(1.15, brass.body), {
		offset: [0, 0.4, 0],
		particles: {
			...own('burst'),
			shape: { type: 'cylinder', radius: 0.75, height: 1.4, rim: true },
			rate: 9,
			lifetime: [0.7, 1],
			speed: 0.05,
			angle: ANY_WAY,
			size: [0.42, 0.3],
			color: [STRAW[1], STRAW[2]],
			alpha: [
				[0, 1],
				[0.8, 1],
				[1, 0]
			],
			blend: 'alpha',
			lit: true,
			front: BEFORE,
			local: true
		}
	}),

	// One Breath
	'hawkflint:aimed-at': lasts(
		{
			band: {
				shape: 'along',
				...mine('scope'),
				ground: true,
				from: -1.6,
				to: 1.6,
				width: 3.2,
				spin: 0.5,
				color: hot(glass.body, 1.8),
				fadeIn: 0.15,
				fade: 0.12
			}
		},
		{ band: { ...mine('aim_fill'), ground: true, from: 0, to: 1.35, color: hot(glass.body, 1.4), alpha: 0.16, fadeIn: 0.15, fade: 0.12 } },
		// the glass draws in on them, as long as the breath is (a second and a half)
		{
			for: 1.5,
			band: {
				...mine('aim_line'),
				ground: true,
				from: [4.4, 1.3],
				to: [4.9, 1.6],
				color: [hot(glass.light, 1.4), hot(glass.body, 2)],
				alpha: [0.4, 1]
			}
		},
		over(mine('scope'), hot(glass.body, 1.8), 1.25, 2.9)
	),
	/** From him to whoever he aims at, and round him as he holds his breath */
	'hawkflint:breath': lasts(
		...(
			[
				[0.16, glass.heart, 2, 1],
				[0.8, glass.body, 1.6, 0.6]
			] as const
		).map(([wide, color, strong, alpha]): FxPart => ({
			band: {
				shape: 'along',
				facing: 'camera',
				toward: true,
				...mine('aim_line'),
				width: wide,
				color: hot(color, strong),
				alpha,
				fadeIn: 0.15,
				fade: 0.08
			}
		})),
		{
			offset: [0, -1.1, 0],
			band: {
				shape: 'along',
				toward: true,
				ground: true,
				...mine('aim_arrows'),
				width: 0.9,
				every: 1.5,
				scroll: [2.2, 0],
				color: hot(glass.body, 1.6),
				alpha: 0.75,
				fadeIn: 0.15,
				fade: 0.08
			}
		},
		{
			for: 1.5,
			offset: [0, -1.15, 0],
			band: {
				...own('wind'),
				ground: true,
				from: [2.2, 0.5],
				to: [3, 1],
				repeat: [2, 1],
				spin: [1, 7],
				color: hot(brass.light, 1.4),
				alpha: [0.2, 1]
			}
		},
		{ for: 1.5, offset: [0, 0.2, 0], ...moted() }
	),
	'hawkflint:one-breath': lasts(
		...torn(glass, 13, 1.9),
		...torn(brass, 7, 0.9),
		{
			particles: {
				...own('burst'),
				rate: 50,
				lifetime: 0.06,
				speed: 0,
				angle: ANY_WAY,
				size: [[0, 2, 2.8]],
				color: hot(glass.heart, 2),
				alpha: 1,
				blend: 'alpha',
				local: true
			}
		},
		ribbon(glass.light, 0.7, 0.45, 0.9),
		ribbon('#ffffff', 0.25, 0.55, 1),
		{
			offset: [0, 0.05 - HIGH, 0],
			band: {
				shape: 'along',
				...own('tail'),
				ground: true,
				from: -9,
				to: 0.5,
				width: 1.6,
				color: hot(glass.light, 1.5),
				alpha: 0.85,
				fadeIn: 0.03,
				fade: 0.35
			}
		},
		{ light: { color: glass.body, intensity: 0.6, range: 5, fade: 0.25 } }
	),
	/** From the muzzle to the bullet, as long as it flies, and a while after: the smoke of it hangs there */
	'hawkflint:goes-off': {
		stop: 'finish',
		parts: muzzleAtHand()
	},
	'hawkflint:breathed-out': once(
		...placed(0, 1.2, 0, ...through(glass, 9, 3, 0.4)),
		...before(1.1, flare(glass, 5, 0.17), sparks(glass, { count: 40, speed: 17, size: 0.3, life: 0.6, way: ahead(0.5) })),
		shock(glass, 3.2, 0.45),
		...cracked(1.6, 4, glass),
		shaft(glass, 1.4, 7, 0.45),
		cloud(POWDER, 8, 1.3, 4.5, 1),
		lit(glass.light, 1.3, 7, 0.5),
		shakes(0.45, 0.35)
	)
}
function cloudedOut(): FxPart[] {
	return [cloud('#c8b48a', 6, 0.9, 2.8, 0.8), shock(brass, 1.9, 0.45, { solid: true })]
}
/** Stalks that stand round the edge of it */
function straws(radius: number): FxPart {
	return {
		band: {
			...mine('brambles'),
			from: radius,
			to: radius * 1.15,
			rise: 0.55,
			repeat: [3, 1],
			color: hot('#c8b058', 1.4),
			far: hot('#f0dc90', 1.5),
			alpha: 0.8,
			fadeIn: 0.25,
			fade: 0.2
		}
	}
}
function moted(): { particles: NonNullable<Extract<FxPart, { particles: unknown }>['particles']> } {
	return {
		particles: {
			...own('burst'),
			rate: 18,
			lifetime: 0.1,
			speed: 0,
			angle: ANY_WAY,
			size: [[0, 0.5, 0.9]],
			color: hot(glass.light, 1.8),
			alpha: 1,
			blend: 'alpha',
			front: BEFORE,
			local: true
		}
	}
}
function muzzleAtHand(): FxPart[] {
	return [
		{ for: 0.1, ...flare(glass, 4.2, 0.13) },
		sparks(glass, { count: 30, speed: 12, size: 0.24, life: 0.4 }),
		cloud(POWDER, 9, 1, 3.5, 1.1),
		{ for: 0.7, band: { shape: 'along', facing: 'camera', toward: true, ...own('tail'), width: [1.2, 0.5], color: '#e8dcc8', alpha: [0.8, 0] } },
		lit(glass.light, 0.9, 6, 0.3),
		shakes(0.3, 0.25)
	]
}

export const spells: Spells = {
	markedstock: spell(brass.body, undefined, { quiet: true }),
	// (a mark on the stock for each, and with three the next shot is the one)
	'rc.notch': { ...wears(brass.body), counter: { max: 3 } },
	longshot: spell(brass.body, undefined, {
		winds: 'hawkflint:aims',
		stirs: 'hawkflint:looks-along',
		cast: 'hawkflint:longshot',
		on: 'caster',
		flies: 'hawkflint:bullet',
		offBody: true,
		flat: HIGH,
		hits: 'hawkflint:shot-through'
	}),
	blanket: spell(brass.body, undefined, { cast: 'hawkflint:lies-down', on: 'caster', quiet: true }),
	'rc.blanket': wears(brass.body, 'hawkflint:blanket', 'hawkflint:throws-off'),
	burrtrap: spell(brass.body, undefined, { cast: 'hawkflint:sets', hits: 'hawkflint:snaps', quiet: true }),
	'rc.burred': wears(brass.body, 'hawkflint:burred'),
	onebreath: spell(glass.body, ULTIMATE, {
		flies: 'hawkflint:one-breath',
		offBody: true,
		flat: HIGH,
		line: 'hawkflint:goes-off',
		hits: 'hawkflint:breathed-out'
	}),
	'rc.aimedat': wears(glass.body, 'hawkflint:aimed-at', undefined, { bond: 'hawkflint:breath' })
}
