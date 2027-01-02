/** Oma, the Glazemother: painted clay, the glaze over it, and the kiln it came out of. What she shields wears the frieze of one of her jars */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	after,
	before,
	BEFORE,
	BREAST,
	closes,
	cloud,
	cooling,
	cracked,
	dome,
	fade,
	flames,
	flare,
	footed,
	gather,
	halo,
	hot,
	impact,
	kindled,
	lit,
	mine,
	moting,
	own,
	type Palette,
	pooled,
	raised,
	ribbon,
	ringWall,
	rising,
	shared,
	shaft,
	shards,
	shock,
	slag,
	sparks,
	stamp,
	tail
} from './parts'
import { CHOP, type Effects, RAISE, spell, type Spells, THROW, ULTIMATE, wears } from './style'
import { across, during, flown, hoop, hoopOnce, kept, lasts, meanwhile, once, placed, runsOut, shakes, shown, washed } from './supportParts'

const kiln = PALETTES.glazemother
/** Her clay, baked: redder than her light, so that a jar of hers is not one of Corm's */
const clay: Palette = { deep: '#6a2410', body: '#d8683a', light: '#ffc890', heart: '#fff4e0' }
const WARE = ['#d8683a', '#f4dcb0', '#8a3418']
const frieze = mine('frieze')

/** As wide as her splinters cut, her wall burns, and her breath goes */
const SPLINTERS = 2.6
const WALL = { half: 2.5, heat: 2.8, time: 4 }
const BREATH = 7.5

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

export const effects: Effects = {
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
		{
			offset: [0, 1.45, 0],
			particles: {
				texture: 'ring',
				rate: 1.4,
				lifetime: 0.7,
				speed: 0,
				size: [
					[0, 1.9],
					[1, 0.9]
				],
				color: hot(kiln.body, 1.6),
				alpha: [
					[0, 0],
					[0.5, 1],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE * 1.4,
				local: true
			}
		},
		footed('molten', hot(kiln.body, 1.7), 1.1, { spin: 0 }),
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
		shock(kiln, 2, 0.45),
		rising(kiln, 0.9, 12, 0.9),
		lit(kiln.body, 0.8, 5, 0.35)
	),
	'glazemother:skin': lasts(
		dome(clay, mine('film'), { alpha: 0.42, far: hot(kiln.light, 1.3), spin: 0.2 }),
		hoop(frieze, hot(kiln.light, 1.35), 1, 0.45, 0.95, { bulge: 0.14, far: hot(clay.light, 1.2), spin: 0.55, alpha: 0.95 }),
		...halo({ ...clay, light: kiln.body }, 1, 1.1)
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
		shock(kiln, WALL.heat, 0.45, { broad: 0.35 }),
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

	// the kiln's mouth opens under her and the heat is drawn in to it from as far as it will reach
	'glazemother:draws': once(
		...meanwhile(
			{
				band: {
					...own('goldseams'),
					ground: true,
					from: [BREATH - 1.4, 0.3],
					to: [BREATH, 1.4],
					repeat: [7, 1],
					color: hot(kiln.light, 1.4),
					alpha: [0.2, 1]
				}
			},
			rising(kiln, 1.6, 20, 0.6)
		),
		gather(kiln, 2, 60, 0.26)
	),
	// and it breathes out: a ring of her frieze, as tall as she is, goes out over all of her own with the fire behind it
	'glazemother:fires': once(
		...raised(BREAST, flare(kiln, 5, 0.18)),
		shaft(kiln, 2.4, 9, 0.9),
		stamp('sigil_kiln', cooling(kiln), 3.4, 2, {
			spin: [
				[0, 3],
				[0.3, 0.3],
				[1, 0]
			]
		}),
		hoopOnce(frieze, kiln, [2, BREATH], 0.05, 2, 0.7, { repeat: [14, 1], spin: 0.5, far: hot(clay.light, 1.4) }),
		runsOut(own('goldseams'), kiln, BREATH, 1.1, { repeat: [9, 1] }),
		shock(kiln, BREATH, 0.7, { broad: 0.3, solid: true }),
		washed(kiln.body, BREATH, 0.8, 0.16),
		...after(0.1, ringWall('beams', kiln, 1.9, 4, 1.2, { repeat: [5, 1], spin: 0.8 })),
		rising(kiln, BREATH - 0.8, 70, 1.8, 0.32),
		lit(kiln.body, 2, 13, 1.1),
		shakes(0.3, 0.45)
	),
	'glazemother:fired': lasts(
		footed('sigil_kiln', hot(kiln.light, 1.25), 1.15, { spin: 0.4 }),
		hoop(frieze, hot(kiln.light, 1.4), 0.86, 0.5, 0.55, { spin: -0.5, far: hot(clay.body, 1.5) }),
		moting(kiln, 9, 0.26, { radius: 0.6, up: 1.4 })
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
	'rc.refired': wears(kiln.light, 'glazemother:fired')
}
