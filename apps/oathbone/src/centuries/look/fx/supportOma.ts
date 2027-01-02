/** Oma, the Glazemother: painted clay, the glaze over it, and the kiln it came out of. What she shields wears the frieze of one of her jars */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	BEFORE,
	BREAST,
	after,
	before,
	closes,
	cloud,
	cooling,
	cracked,
	dome,
	fade,
	flames,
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
	ribbon,
	rising,
	shaft,
	shards,
	shared,
	shock,
	sparks,
	tail,
	type Palette,
	slag
} from './parts'
import { CHOP, type Effects, RAISE, spell, type Spells, THROW, ULTIMATE, wears } from './style'
import {
	across,
	during,
	flown,
	hoop,
	hoopOnce,
	kept,
	lasts,
	meanwhile,
	once,
	placed,
	shakes,
	shedBy,
	shown,
	sweptBy,
	washed,
	type Swept
} from './supportParts'

const kiln = PALETTES.glazemother
/** Her clay, baked: redder than her light, so that a jar of hers is not one of Corm's */
const clay: Palette = { deep: '#6a2410', body: '#d8683a', light: '#ffc890', heart: '#fff4e0' }
const WARE = ['#d8683a', '#f4dcb0', '#8a3418']
const frieze = mine('frieze')

/** As wide as her splinters cut, and her wall burns */
const SPLINTERS = 2.6
const WALL = { half: 2.5, heat: 2.8, time: 4 }
/** When each plate of the shell falls off, one every half second as the rules have it: no two beside each other */
const FALLS_OFF = [0.5, 2.5, 1.5, 3.5, 2, 4, 1, 3]
/** One plate of the shell fired round somebody, and what glows at its edges: four below, four over them, each leaning in */
const plate = (i: number): FxPart[] => {
	const upper = i > 3
	const turn = ((i % 4) + (upper ? 0.5 : 0)) * (Math.PI / 2) + 0.35
	const off = FALLS_OFF[i]
	const life = off + 0.5
	const comes = 0.05 * (i % 4) + (upper ? 0.1 : 0)
	const share = (seconds: number) => Math.min(0.99, seconds / life)
	const [low, high] = upper ? [1.02, 0.72] : [1.12, 1.08]
	/** From all sides, and shut */
	const shuts = (radius: number): [number, number][] => [
		[0, radius + 0.8],
		[share(0.16), radius - 0.06],
		[share(0.24), radius],
		[1, radius]
	]
	const falls = (age: number) => {
		const since = Math.max(0, age - off)
		return [Math.sin(turn) * since * 2.2, (upper ? 1.02 : 0.02) + since * 1.2 - since * since * 9, Math.cos(turn) * since * 2.2] as const
	}
	const shape = { turn, arc: upper ? 1.5 : 1.38, rise: upper ? 0.92 : 1.08, bulge: 0.1, fadeIn: 0.05, fade: 0.1 }
	const name = (i + (upper ? 1 : 0)) % 2 ? 2 : 1
	return [
		{
			at: comes,
			for: life,
			path: falls,
			band: {
				...mine(`clayplate_${name}`),
				...shape,
				from: shuts(low),
				to: shuts(high),
				// (white from the kiln, and baked as it cools)
				color: [
					[0, hot(kiln.heart, 1.8)],
					[share(0.35), hot(kiln.body, 1.5)],
					[share(0.9), hot(clay.body, 1.25)],
					[1, hot(clay.body, 1.05)]
				],
				alpha: [
					[0, 1],
					[share(off + 0.25), 1],
					[1, 0]
				]
			}
		},
		{
			at: comes,
			for: life,
			path: falls,
			band: {
				...mine(`clayglow_${name}`),
				...shape,
				from: shuts(low + 0.02),
				to: shuts(high + 0.02),
				color: hot(kiln.light, 2),
				// (dull while it holds, bright as it is about to go)
				alpha: [
					[0, 1],
					[share(0.9), 0.55],
					[share(Math.max(0.95, off - 0.4)), 0.6],
					[share(off), 1],
					[1, 0]
				]
			}
		}
	]
}

/** The fire on one brick of her wall: tongues round it and out of its top */
const brickFire = (x: number): FxPart => ({
	...flames(x % 2 ? kiln : slag, 0, 0, 2, 0.7, {
		bursts: undefined,
		shape: { type: 'cylinder', radius: 0.55, height: 1.3 },
		rate: 15,
		front: 0.6
	}),
	for: WALL.time,
	offset: [x, 0.35, 0]
})
/** Embers off all the ground that burns, so many a second */
const embers = (many: number): FxPart => ({
	offset: [0, 0.2, 0],
	particles: {
		...shared('ember', 'spark'),
		shape: { type: 'cylinder', radius: WALL.heat * 0.9, height: 0.2 },
		direction: [0, 1, 0],
		rate: many,
		lifetime: [0.6, 1.2],
		speed: [0.8, 2.6],
		noise: 0.8,
		size: [
			[0, 0.14, 0.3],
			[1, 0]
		],
		color: [
			[0, kiln.heart],
			[0.5, hot(kiln.body, 1.3)],
			[1, fade(slag.deep, 0)]
		],
		blend: 'alpha'
	}
})

/** Her three blows: the flat of the paddle, the back of it, and the rim of the plate pushed at them */
const BLOWS: Record<'one' | 'two' | 'three', Swept> = {
	one: { at: [-0.15, 2.18, 0.35], radius: 2.35, inner: 1.35, tip: 0.18, roll: 0.7, from: 1.9, to: -1, before: 0.09, takes: 0.14 },
	two: { at: [0.5, 2.33, 0.29], radius: 2.3, inner: 1.3, tip: 0.25, roll: 0, from: -1.5, to: 1.9, before: 0.09, takes: 0.14 },
	three: { at: [0, 2, 0], radius: 2, inner: 0.95, tip: 0.1, roll: 0.15, from: -1.1, to: 1, before: 0.05, takes: 0.09 }
}
/** Crumbs of hot clay off what she strikes with */
const crumbs = (of: Swept, rate: number, size: number, point?: string) =>
	shedBy(
		of,
		{
			...shared('ember', 'spark'),
			shape: { type: 'sphere', radius: 0.3 },
			rate,
			lifetime: [0.2, 0.45],
			speed: [0.2, 1.2],
			gravity: 5,
			size: [
				[0, size * 0.5, size],
				[1, 0]
			],
			color: [
				[0, kiln.heart],
				[0.4, hot(kiln.body, 1.4)],
				[1, clay.deep]
			],
			alpha: [
				[0, 1],
				[1, 0]
			],
			blend: 'alpha',
			front: 0.6
		},
		point
	)
const arc = (of: Swept) => sweptBy(of, fade(clay.deep, 0.7), [hot(clay.light, 1.3), clay.body])

export const effects: Effects = {
	// ---- the paddle, flat and then its back; and the rim of the plate, hot from the kiln
	'glazemother:trail-1': once(arc(BLOWS.one), crumbs(BLOWS.one, 90, 0.2)),
	'glazemother:trail-2': once(arc(BLOWS.two), crumbs(BLOWS.two, 90, 0.2)),
	'glazemother:trail-3': once(
		sweptBy(BLOWS.three, fade(slag.body, 0.85), [hot(kiln.heart, 1.6), kiln.light], { ends: 0.3, rise: 0.25 }, 0.24),
		crumbs(BLOWS.three, 240, 0.32, 'other')
	),
	'glazemother:blow-hits': once(
		...before(1.1, flare(clay, 1.2, 0.1)),
		...raised(1, ...shards(WARE, 4, 0.22, { high: 0.1, speed: 4, wide: 0.2 })),
		...raised(0.9, cloud(['#e0b890b0', '#a8806820'], 3, 0.7, 1.4, 0.45))
	),
	'glazemother:blow-hits-hard': once(
		...before(1.1, flare(kiln, 2.3, 0.14)),
		shown(own('goldseams'), cooling(kiln), 1.7, 0.2, 1.1),
		...raised(1, ...shards(WARE, 11, 0.34, { high: 0.1, speed: 7, wide: 0.3 })),
		...raised(0.9, cloud(['#e0b890c0', '#a8806820'], 5, 1, 2.2, 0.6)),
		shakes(0.08, 0.12)
	),

	'glazemother:shapes': once(gather(clay, 1.1, 46, 0.2), kindled(kiln, 1.2)),
	// a piece of a great jar, its broken point ahead
	'glazemother:sherd': lasts(
		{ ...tail(clay, 3, 1.1, { alpha: 0.85 }) },
		ribbon(kiln.light, 0.4, 0.3),
		flown(mine('sherd'), 1.5, hot(clay.light, 1.25), 1.5, { far: hot(clay.body, 1.5) }),
		{
			particles: {
				...own('shard'),
				fallback: 'dot',
				flipbook: { columns: 4, rows: 1, fps: 0, random: true },
				rate: 22,
				lifetime: [0.3, 0.55],
				speed: [0.3, 1.4],
				gravity: 6,
				size: [
					[0, 0.14, 0.3],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-8, 8],
				color: clay.light,
				blend: 'alpha',
				lit: true
			}
		},
		{ light: { color: kiln.body, intensity: 0.4, range: 4, fade: 0.2 } }
	),
	'glazemother:sticks': once(...impact(clay, 1), ...raised(1, ...shards(WARE, 6, 0.26, { high: 0.1, speed: 4, wide: 0.3 }))),
	// it stays in them, hot at its edge, until somebody hits it
	'glazemother:stuck': lasts(
		kept(mine('sherd'), hot(clay.light, 1.3), 0.95, 1.45, { angle: -2.3 }),
		// (a seam of fire runs out of it into them, over and over)
		{
			offset: [0, 1.45, 0],
			particles: {
				...own('goldseams'),
				rate: 1.6,
				lifetime: 0.6,
				speed: 0,
				size: [
					[0, 0.5],
					[1, 1.9]
				],
				angle: [0, 6.28],
				color: hot(kiln.body, 1.8),
				alpha: [
					[0, 1],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE * 1.4,
				local: true
			}
		},
		moting(kiln, 6, 0.22)
	),
	// and then it goes off in them
	'glazemother:set-off': once(
		...before(1.2, flare(kiln, 3.4, 0.16)),
		shown(own('goldseams'), cooling(kiln), 2.6, 0.32, 1.2),
		...impact(kiln, 1.5),
		shock(clay, 1.9, 0.4, { solid: true }),
		...raised(0.9, ...shards(WARE, 18, 0.38, { high: 0.2, speed: 8, wide: 0.4 })),
		...cracked(1.2, 1.8, kiln),
		lit(kiln.body, 1, 5, 0.3),
		shakes(0.1, 0.15)
	),

	'glazemother:wets': once(gather(kiln, 1, 46, 0.18), kindled(kiln, 1.3)),
	// the glaze runs up round them and is fired at once
	'glazemother:glazes': once(
		closes(kiln, 0.4),
		hoopOnce(frieze, kiln, [2, 1.05], 0.5, 1.1, 0.5, { spin: 5 }),
		...before(1.2, flare(kiln, 2.4, 0.16)),
		rising(kiln, 0.9, 12, 0.9),
		lit(kiln.body, 0.8, 5, 0.35)
	),
	'glazemother:skin': lasts(
		dome(clay, mine('film'), { alpha: 0.42, far: hot(kiln.light, 1.3), spin: 0.2 }),
		hoop(frieze, hot(kiln.light, 1.35), 1, 0.45, 0.95, { bulge: 0.14, far: hot(clay.light, 1.2), spin: 0.55, alpha: 0.95 })
	),
	// (broken or not: what is left of it runs off; the splinters are their own)
	'glazemother:lets-go': once(hoopOnce(frieze, kiln, [1, 1.35], 0.5, 1, 0.4), ...before(1.1, flare(kiln, 1.5, 0.14)), rising(kiln, 0.7, 10, 0.8)),
	'glazemother:splinters': once(
		...raised(BREAST, flare(kiln, 3.2, 0.16)),
		hoopOnce(frieze, clay, [1, SPLINTERS * 0.9], 0.6, 1, 0.34, { repeat: [5, 1] }),
		shock(clay, SPLINTERS, 0.42, { solid: true, broad: 0.45 }),
		washed(kiln.body, SPLINTERS, 0.4, 0.22),
		...shards(WARE, 30, 0.42, { high: 1.1, speed: 9, wide: 0.8 }),
		sparks(kiln, { count: 20, speed: 9, size: 0.18 }),
		lit(kiln.body, 1, 6, 0.3),
		shakes(0.16, 0.2)
	),
	'glazemother:cut': once(...impact(clay, 1), ...raised(1, ...shards(WARE, 5, 0.26, { high: 0.1, speed: 4, wide: 0.3 }))),

	// the ground she lays it on glows before the bricks are there
	'glazemother:lays': once(
		...meanwhile({
			band: {
				shape: 'along',
				...own('goldseams'),
				ground: true,
				turn: Math.PI / 2,
				from: [-0.5, -WALL.half],
				to: [0.5, WALL.half],
				width: 1.3,
				every: 2,
				color: hot(kiln.light, 1.5),
				alpha: [0.2, 1]
			}
		})
	),
	'glazemother:wall-rises': once(
		...during(
			0.45,
			across(WALL.half, 3.4, {
				...own('beams'),
				repeat: [4, 1],
				color: cooling(kiln),
				alpha: [
					[0, 1],
					[1, 0]
				]
			})
		),
		// (told here and not on the ground that stays: that one does not know which way the wall stands)
		...[-2, -1, 0, 1, 2].map(brickFire),
		...[-2, 0, 2].flatMap((x) => placed(x, 0, 0, cloud(['#d8a888c0', '#8a6a5830'], 3, 0.9, 2.2, 0.8))),
		...[-1.6, 1.6].flatMap((x) => placed(x, 0, 0, ...shards(WARE, 7, 0.32, { high: 0.5, speed: 5, wide: 0.6 }))),
		lit(kiln.body, 1, 6, 0.4),
		shakes(0.22, 0.25)
	),
	// hot brick: fire out of every one of them, and the ground round it baked as far as it burns
	'glazemother:wall': lasts(
		pooled(fade(clay.deep, 0.5), WALL.heat),
		{
			band: {
				...own('goldseams'),
				ground: true,
				from: 0.2,
				to: WALL.heat,
				repeat: [4, 1],
				color: hot(slag.body, 1.7),
				far: fade(slag.body, 0.35),
				fadeIn: 0.2,
				fade: 0.6
			}
		},
		embers(18),
		{ light: { color: slag.body, intensity: 0.7, range: 6, fade: 0.4, flicker: 0.25 } }
	),
	'glazemother:wall-falls': once(
		...[-2, 0, 2].flatMap((x) => placed(x, 0, 0, cloud(['#b89a88b0', '#7a665820'], 3, 0.9, 1.4, 1))),
		...[-1.5, 1.5].flatMap((x) => placed(x, 0, 0, ...shards(WARE, 7, 0.34, { high: 0.9, speed: 3, wide: 0.7 })))
	),

	// the fire of the kiln is drawn up out of the ground to her hands
	'glazemother:draws': once(
		...meanwhile(rising(kiln, 1.1, 34, 0.5, 0.3), {
			band: {
				...own('goldseams'),
				ground: true,
				from: [2.6, 0.2],
				to: [3.2, 1.1],
				repeat: [5, 1],
				color: hot(kiln.light, 1.5),
				alpha: [0.2, 1]
			}
		}),
		gather(kiln, 2, 60, 0.26)
	),
	// it goes up through the roof: a chimney of it, her frieze wound up round it, and sherds of every jar that ever burst
	'glazemother:fires': once(
		...raised(BREAST, flare(kiln, 4.6, 0.16)),
		shaft(slag, 3.4, 10, 0.8),
		shaft(kiln, 1.9, 12, 0.95),
		// (the fire of the kiln stands up out of the ground round her, and the clay with it)
		...[0, 0.1].map((at, i): FxPart => ({
			at,
			...flames(i ? kiln : slag, 1.5, 22, 1.5, 0.75, { shape: { type: 'ring', radius: 1.3 }, direction: [0, 1, 0], speed: [1.5, 4.5] })
		})),
		...cracked(2.4, 2.4, kiln),
		...shards(WARE, 20, 0.42, { high: 1.6, speed: 9, wide: 0.5 }),
		rising(kiln, 1.3, 60, 1.9, 0.34),
		lit(kiln.body, 1.6, 10, 0.9),
		shakes(0.24, 0.35)
	),
	// each of hers, wherever they are: white hot, then glazed, and the seams open in it until the last of it falls off
	'glazemother:fired': lasts(
		...during(0.45, ...before(1.1, flare(kiln, 3.2, 0.2)), shaft(kiln, 0.9, 7, 0.5)),
		lit(kiln.body, 1, 6, 0.5),
		...Array.from({ length: 8 }, (_, i) => plate(i)).flat(),
		moting(kiln, 8, 0.2),
		...FALLS_OFF.flatMap((at) => after(at, ...shards(WARE, 4, 0.3, { high: 1.1, speed: 3.4, wide: 0.9 })))
	),
	'glazemother:fired-gone': once(
		...before(1.1, flare(kiln, 1.6, 0.14)),
		...shards(WARE, 12, 0.34, { high: 1.1, speed: 4.4, wide: 0.6 }),
		...raised(0.6, cloud(['#e0b890b0', '#a8806820'], 3, 0.9, 1.6, 0.6))
	)
}

export const spells: Spells = {
	staples: wears(kiln.light),
	potsherd: spell(clay.light, THROW, {
		winds: 'glazemother:shapes',
		flies: 'glazemother:sherd',
		flat: 1.3,
		strike: 'glazemother:sticks',
		on: 'target',
		hits: 'glazemother:set-off'
	}),
	secondskin: spell(
		kiln.light,
		RAISE,
		{ winds: 'glazemother:wets', cast: 'glazemother:glazes', strike: 'glazemother:splinters', on: 'target', hits: 'glazemother:cut' },
		{ quiet: true }
	),
	firewall: spell(slag.body, CHOP, {
		winds: 'glazemother:wets',
		omen: 'glazemother:lays',
		cast: 'glazemother:wall-rises',
		zone: 'glazemother:wall',
		over: 'glazemother:wall-falls'
	}),
	secondfiring: spell(
		kiln.light,
		ULTIMATE,
		{ winds: 'glazemother:wets', stirs: 'glazemother:draws', cast: 'glazemother:fires', on: 'caster' },
		{ quiet: true }
	),
	'rc.sherd': wears(clay.light, 'glazemother:stuck'),
	'rc.reskinned': wears(kiln.light, 'glazemother:skin', 'glazemother:lets-go'),
	'rc.refired': wears(kiln.light, 'glazemother:fired', 'glazemother:fired-gone')
}
