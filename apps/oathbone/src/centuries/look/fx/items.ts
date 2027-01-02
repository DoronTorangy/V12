/** How vows and what is carried look (`vows.ts`, `items.ts`). Names of effects begin with `item:` */
import type { FxDef, FxPart, FxPath } from '@v12-engine/client'
import { SPLITS, TOLLS } from '../../items'
import { gold, mending, plain } from './colors'
import {
	after,
	amber,
	arrows,
	BEFORE,
	before,
	breaking,
	breaks,
	BREAST,
	closes,
	cloud,
	cold,
	cooling,
	dome,
	drops,
	edge,
	fade,
	furrowed,
	feathers,
	flare,
	halo,
	hot,
	impact,
	lit,
	mends,
	mine,
	motes,
	moting,
	over,
	own,
	type Palette,
	raised,
	ribbon,
	rising,
	shaft,
	shards,
	shock,
	slag,
	slashed,
	sparks,
	stab,
	stamp,
	tied
} from './parts'
import { placed } from './bottomParts'
import { type Effects, spell, type Spells, wears } from './style'
import { disc, hoop, hoopOnce, kept, lasts, moths, once, shakes, shown, washed } from './supportParts'

const rope: Palette = { deep: '#3a2814', body: '#a87c44', light: '#e8c890', heart: '#fff4dc' }
const night: Palette = { deep: '#10142c', body: '#4a5aa8', light: '#a8b8f8', heart: '#eef2ff' }
const dusk: Palette = { deep: '#0a0818', body: '#221c4c', light: '#5a4ca8', heart: '#8c7ce0' }
const sand: Palette = { deep: '#4a3610', body: '#d8a840', light: '#ffe49a', heart: '#fffbe6' }
const iron: Palette = { deep: '#22262c', body: '#8a94a4', light: '#d8e0ec', heart: '#ffffff' }
const lamp: Palette = { deep: '#0c3a3a', body: '#3cb8a8', light: '#a8fff0', heart: '#f0fffc' }
const wine: Palette = { deep: '#3a0a1c', body: '#b0304c', light: '#ff9aa8', heart: '#fff0e8' }
const moth: Palette = { deep: '#33304a', body: '#9a8cc8', light: '#e4dcfa', heart: '#ffffff' }
const red: Palette = { deep: '#4a0808', body: '#e03020', light: '#ff8470', heart: '#fff0e6' }
const deep: Palette = { deep: '#06204a', body: '#2078e8', light: '#7cc8ff', heart: '#f0faff' }
const hare: Palette = { deep: '#24401c', body: '#8ccc68', light: '#d4f8b0', heart: '#fbfff0' }
const bark: Palette = { deep: '#2c1a0c', body: '#9a6a38', light: '#e0b878', heart: '#fff2d4' }
const whet: Palette = { deep: '#4a3410', body: '#f0a830', light: '#ffe08c', heart: '#ffffff' }
const water: Palette = { deep: '#04222c', body: '#1f9a9c', light: '#8ff2e4', heart: '#f2fffc' }
const tar: Palette = { deep: '#020608', body: '#14343c', light: '#4fb0b4', heart: '#c8fff6' }
const crowed: Palette = { deep: '#14121f', body: '#4a4468', light: '#b8b0e0', heart: '#ffffff' }
const thorn: Palette = { deep: '#1c2c10', body: '#6a8a3a', light: '#c8e088', heart: '#f8ffe0' }
const king: Palette = { deep: '#4a2408', body: '#f09a20', light: '#ffe08a', heart: '#fffdf0' }
const bronze: Palette = { deep: '#2c1a08', body: '#b87a30', light: '#f4cc80', heart: '#fff6dc' }
const DUST = '#d8ccb0'

/** So far: the horn is heard, the dust blown, the lantern seen into the water, the string cuts */
const HEARD = 8
const BLOWN = 9
const LIT = { wide: 7, time: 5 }
const NINE = 3.5
const CROW_MODEL = 'harrowfell/crow.glb'
const crowAt: [number, number, number] = [0, 0, 0]
/** Over somebody's head, in a small ring */
const overHead: FxPath = (age) => {
	const turn = age * 0.55 * Math.PI * 2
	crowAt[0] = Math.cos(turn) * 1.15
	crowAt[1] = 3.1 + Math.sin(age * 3) * 0.14 + Math.max(0, 0.5 - age) * 5
	crowAt[2] = Math.sin(turn) * 1.15
	return crowAt
}
/** Out of a hand, ahead and up */
const leaving: FxPath = (age) => {
	crowAt[0] = 0
	crowAt[1] = 2 + age * 3.2
	crowAt[2] = 0.4 + age * 5 + age * age * 3
	return crowAt
}

/** Something said with a picture over whoever it is, once */
const told = (name: string, of: Palette, size = 1.3, high = 2.6): FxPart => shown(mine(name), cooling(of), size, 0.7, high)
/** A chain or a rope between two, for as long as it holds */
const tie = (of: Palette, picture: 'rope' | 'chain', wide: number): FxDef =>
	lasts(
		tied('rope', fade(of.body, 0.35), wide * 2.6, { ...own('glow'), texture: 'soft', lit: false }),
		tied(picture, hot(of.light, 1.35), wide, { lit: false })
	)

/** A ring of light round their feet, no more than a glimmer */
const faint = (of: Palette, radius: number, alpha = 0.45): FxPart => ({
	band: { ...mine('aim_line'), ground: true, from: radius - 0.2, to: radius + 0.2, color: hot(of.light, 1.2), alpha, fadeIn: 0.12, fade: 0.3 }
})
/** Small crosses going up in them, so many a second: healed little by little */
const crosses = (of: Palette, rate: number): FxPart => ({
	offset: [0, 0.5, 0],
	particles: {
		texture: 'plus',
		shape: { type: 'cylinder', radius: 0.55, height: 0.9 },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.7, 1.1],
		speed: [0.7, 1.3],
		size: [
			[0, 0],
			[0.2, 0.34, 0.46],
			[1, 0.08]
		],
		color: [of.light, of.body],
		alpha: [
			[0, 1],
			[0.7, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE
	}
})
/** Rings going out over the ground round their feet, one after another: so many a second, so wide */
const ripples = (of: Palette, rate: number, wide: number): FxPart => ({
	offset: [0, 0.07, 0],
	particles: {
		texture: 'ring',
		rate,
		lifetime: 1,
		speed: 0,
		billboard: 'flat',
		size: [
			[0, wide * 0.3],
			[1, wide]
		],
		color: hot(of.light, 1.2),
		alpha: [
			[0, 0.8],
			[1, 0]
		],
		blend: 'alpha',
		local: true
	}
})
/** Green leaves thrown up, that sway down again */
const leaves = (count: number, speed: number): FxPart[] => feathers(['#7cb844', '#a8d868'], count, 0.3, { high: 1, speed })

export const effects: Effects = {
	// ---- the vows
	// (left behind: a shape of where they were, drawn out thin; `rc:blink` is where they are)
	'item:slipped': once(
		hoopOnce(own('veilwall'), cold, [0.8, 0.15], 0, 2.6, 0.4, { spin: 7, alpha: [1, 0] }),
		cloud('#cfe0f4', 8, 1.3, 1.2, 0.7),
		shock(cold, 1.6, 0.35),
		lit(cold.body, 0.8, 5, 0.3)
	),
	'item:mends': once(
		shaft(mending, 1.3, 5, 0.6),
		...mends(mending, 14),
		told('sign_heart', mending, 1, 3),
		shock(mending, 2.4, 0.5),
		...raised(BREAST, flare(mending, 2.2, 0.16)),
		lit(mending.body, 1, 6, 0.5)
	),
	// a great brand comes down on a beast
	'item:claims': once(
		{
			for: 0.16,
			path: (age) => [0, 1.2 + 7 * (1 - age / 0.16), 0],
			band: { shape: 'along', facing: 'camera', ...own('shaft'), from: 0, to: 0.01, rise: 4, width: 1.1, color: hot(amber.light, 1.5) }
		},
		...after(
			0.13,
			...impact(amber, 2),
			stamp('sign_mark', cooling(amber), 1.9, 1, { ...mine('sign_mark') }),
			shock(amber, 2.8, 0.45, { solid: true }),
			told('sign_mark', amber, 2, 2.4),
			sparks(amber, { count: 30, speed: 10, size: 0.28 }),
			lit(amber.body, 1.6, 8, 0.45),
			shakes(0.25, 0.3)
		)
	),
	// (the tower that is called on answers)
	'item:tower-answers': once(
		shaft(cold, 2.4, 12, 1),
		...[0, 0.3, 0.6].flatMap((at) => after(at, shock(cold, 3.6, 0.7))),
		stamp('sigil', cooling(cold), 3, 1.6),
		rising(cold, 2, 24, 1.4, 0.3),
		lit(cold.body, 1.6, 11, 1)
	),
	'item:hobbles': once(
		...impact(rope, 1),
		hoopOnce(own('rope'), rope, [2, 0.85], 0.3, 0.36, 0.35, { repeat: [7, 1], spin: 9 }),
		lit(rope.body, 0.7, 4, 0.3)
	),
	'item:throws': once({ for: 0.35, ...tied('rope', hot(rope.light, 1.35), 0.26, { lit: false }) }),
	// (a rope about their shins and a ball on it)
	'item:hobbled': lasts(
		hoop(own('chain'), hot(iron.light, 1.25), 0.72, 0.28, 0.24, { repeat: [7, 1], spin: 0.5 }),
		hoop(own('chain'), hot(iron.light, 1.25), 0.78, 0.62, 0.24, { repeat: [7, 1], spin: -0.5, tip: 0.14 }),
		...halo(wine, 1, 1),
		over(mine('sign_slow'), hot('#ff9a8a', 1.2), 0.75),
		arrows(false, '#ff9a8a', 4)
	),
	'item:unbinds': once(
		...breaks(gold, ['#c8d0dc', '#8a94a4', '#ffe6a0'], 16),
		hoopOnce(own('chain'), iron, [0.8, 2.3], 0.8, 0.3, 0.4, { repeat: [7, 1], spin: 3, alpha: [1, 0] }),
		shock(gold, 2.2, 0.4, { solid: true }),
		...raised(BREAST, flare(gold, 2.6, 0.16)),
		rising(gold, 0.8, 18, 1, 0.24),
		lit(gold.body, 1, 6, 0.35)
	),

	// ---- with a button of their own
	'item:unseen-now': once(...breaks(night, ['#a8b8f8', '#4a5aa8', '#dfe6ff'], 16), cloud('#2c3460', 9, 1.5, 1, 0.8), shock(night, 1.8, 0.4)),
	// time stands: gold glass about them, its sand, and a clock's ring that stops
	'item:stops': once(
		closes(sand, 0.2),
		...raised(BREAST, flare(sand, 3, 0.18)),
		shock(sand, 2.6, 0.45, { solid: true }),
		sparks(sand, { count: 24, speed: 7, size: 0.24 }),
		lit(sand.body, 1.3, 7, 0.4)
	),
	'item:stopped': lasts(
		dome(sand, mine('film'), { alpha: 0.85, color: hot(sand.light, 1.2) }),
		over(mine('sign_hourglass'), hot(sand.light, 1.4), 1.3, 3),
		disc(own('sigil'), hot(sand.light, 1.3), 1.5, { spin: 0.05 }),
		moting(sand, 14, 0.2, { radius: 0.9, high: 2, up: -0.5 }),
		{ light: { color: sand.body, intensity: 0.8, range: 5, fade: 0.3 } }
	),
	'item:goes-on': once(...breaks(sand, [sand.light, sand.body], 18), shock(sand, 2, 0.35)),
	// a stone over water: where it touched, rings
	'item:skips': once(
		...[0, 0.05, 0.1].flatMap((at, i) =>
			after(at, {
				...shock(cold, 1 + i * 0.55, 0.45, { picture: 'ripplering' })
			})
		),
		cloud(DUST, 7, 1, 1.4, 0.6),
		...raised(1, flare(cold, 1.8, 0.14)),
		lit(cold.body, 0.7, 5, 0.25)
	),
	'item:chains': once(
		...impact(iron, 1.2),
		...[0.5, 1, 1.5].map((high, i) => hoopOnce(own('chain'), iron, [2.2, 0.8], high, 0.3, 0.3 + i * 0.05, { repeat: [7, 1], spin: i % 2 ? -8 : 8 })),
		lit(iron.body, 0.8, 5, 0.3),
		shakes(0.08, 0.14)
	),
	'item:chained': lasts(
		...[0.45, 1.05, 1.6].map((high, i) =>
			hoop(own('chain'), hot(iron.light, 1.3), 0.82 - i * 0.07, high, 0.26, { repeat: [7, 1], tip: i % 2 ? 0.2 : -0.2, spin: i % 2 ? 0.4 : -0.4 })
		),
		...halo(wine, 1, 1)
	),
	'item:chain': tie(iron, 'chain', 0.32),
	// the lantern is let down: everything in its round is seen as long as its light is there
	'item:lantern': {
		range: 90,
		parts: [
			shaft(lamp, 2, 9, 0.7),
			shock(lamp, LIT.wide, 0.6, { broad: 0.25 }),
			{ for: LIT.time, ...washed(lamp.body, LIT.wide, LIT.time, 0.14) },
			{ for: LIT.time, ...edge(hot(lamp.light, 1.2), LIT.wide, { spin: 0.06 }) },
			{
				for: LIT.time,
				...disc(own('sigil'), hot(lamp.light, 1.2), 1.6, { spin: 0.4 })
			},
			{ for: LIT.time, offset: [0, 2.2, 0], ...kept({ texture: 'flare', fallback: 'flare' }, hot(lamp.heart, 1.4), 1.5, 2.2, { angle: [0, 6.28] }) },
			{ for: LIT.time, ...moting(lamp, 14, 0.28, { radius: LIT.wide * 0.8, high: 1, up: 0.7 }) },
			{ for: LIT.time, offset: [0, 2, 0], light: { color: lamp.body, intensity: 1.3, range: 9, fade: 0.4 } }
		]
	},
	'item:horn': once(
		...[0, 0.12, 0.24].flatMap((at) =>
			after(
				at,
				shock(amber, HEARD, 0.6, { broad: 0.1 }),
				hoopOnce(mine('beat'), amber, [0.6, HEARD], 0.3, 0.8, 0.6, { repeat: [7, 1], alpha: [0.9, 0] })
			)
		),
		...raised(BREAST, flare(amber, 3, 0.18)),
		cloud(DUST, 10, 1.2, 3, 0.8),
		lit(amber.body, 1.1, 8, 0.4),
		shakes(0.14, 0.25)
	),
	'item:herded': lasts(
		...[-0.35, 0.35].map((side): FxPart => ({ offset: [side, 0.3, 0], ...ribbon(amber.light, 0.34, 0.45, 0.85) })),
		...halo(amber, 1, 1.3),
		arrows(true, hot(amber.light, 1.2), 5)
	),
	'item:ties': once(
		hoopOnce(own('rope'), gold, [1.9, 0.85], 1, 0.34, 0.45, { repeat: [7, 1], spin: 7 }),
		shock(gold, 1.8, 0.4),
		...raised(1, flare(gold, 1.9, 0.16)),
		lit(gold.body, 0.8, 5, 0.35)
	),
	'item:swings': once(cloud(DUST, 8, 1, 1.6, 0.5), shock(gold, 1.3, 0.3)),
	'item:swinging': lasts(...[-0.4, 0.4].map((side): FxPart => ({ offset: [side, 1, 0], ...ribbon(gold.light, 0.4, 0.4, 0.95) }))),
	'item:linked': lasts(hoop(own('rope'), hot(gold.light, 1.35), 0.8, 1, 0.26, { repeat: [7, 1], tip: 0.16, spin: 0.5 }), ...halo(gold, 1, 1.2)),
	'item:link': tie(gold, 'rope', 0.26),
	'item:stitches': once(
		...[0.5, 1.1, 1.7].map((high, i) =>
			hoopOnce(mine('stitches'), moth, [1.9, 0.95], high, 0.4, 0.35 + i * 0.07, { repeat: [3, 1], spin: i % 2 ? -7 : 7 })
		),
		closes(moth, 0.35),
		...mends(moth, 6),
		...moths(moth.light, 6, 0.5, 2, 1),
		lit(moth.body, 0.9, 5, 0.4)
	),
	'item:stitched': lasts(
		dome(moth, mine('film'), { alpha: 0.7 }),
		hoop(mine('stitches'), hot(moth.light, 1.35), 1.15, 0.75, 0.42, { repeat: [4, 1], spin: 0.3 }),
		...halo(moth, 1.15, 1)
	),
	'item:cloth-tears': once(...breaks(moth, [moth.light, moth.body], 12)),

	// ---- used up
	'item:eats': once(...mends(mending, 5), shards(['#a8683c', '#d89a5c', '#7a2c1c'], 8, 0.2, { high: 1.6, speed: 2.5 })[0]),
	'item:fed': lasts(...halo(mending, 0.95, 0.8), {
		offset: [0, 0.5, 0],
		particles: {
			texture: 'plus',
			shape: { type: 'cylinder', radius: 0.5, height: 0.8 },
			direction: [0, 1, 0],
			rate: 2.5,
			lifetime: [0.7, 1.1],
			speed: [0.6, 1.1],
			size: [
				[0, 0],
				[0.2, 0.2, 0.3],
				[1, 0.08]
			],
			color: [mending.heart, mending.light],
			alpha: [1, 0],
			blend: 'alpha'
		}
	}),
	'item:candle-set': once(shock(amber, 1.3, 0.4), ...raised(0.7, flare(amber, 1.4, 0.16)), motes(amber, 10, 0.2), lit(amber.body, 0.8, 5, 0.5)),
	'item:dust': once(
		shock(sand, BLOWN, 0.8, { broad: 0.14 }),
		cloud(DUST, 26, 1.8, 9, 1.1),
		...after(0.1, cloud('#efe4c8', 18, 1.3, 7, 0.9)),
		motes(sand, 30, 0.24, { speed: 7, time: 1.3, wide: 1 }),
		...raised(1, flare(sand, 2.2, 0.16))
	),
	'item:drinks': once(
		...mends(wine, 8),
		shock(wine, 1.9, 0.45),
		rising(wine, 0.7, 18, 1.1, 0.24),
		...raised(BREAST, flare(wine, 2, 0.16)),
		lit(wine.body, 0.9, 5, 0.4)
	),
	// (for three minutes: hardly more than a warmth at their feet)
	'item:wine': lasts(moting(wine, 2, 0.16, { up: 0.6 }), disc(own('softring'), fade(wine.body, 0.4), 0.8, { spin: 0 })),

	// ---- what the traders in the jungle have
	'item:drinks-red': once(
		...mends(red, 10),
		told('sign_heart', red, 0.9, 2.9),
		...raised(BREAST, flare(red, 1.8, 0.16)),
		drops(red, { count: 8, speed: 3.5, size: 0.2 }),
		lit(red.body, 0.9, 5, 0.4)
	),
	'item:red': lasts(faint(red, 0.95), crosses(red, 5), {
		orbit: { radius: 0.75, turns: 0.7, height: [0.2, 1.9], climb: 1.6 },
		...ribbon(red.light, 0.24, 0.5, 0.9)
	}),
	'item:drinks-deep': once(
		...[0, 0.14].flatMap((at, i) => after(at, shock(deep, 1.5 + i * 0.6, 0.5, { picture: 'ripplering' }))),
		rising(deep, 0.7, 20, 1.1, 0.28),
		drops(deep, { count: 12, speed: 4, size: 0.22 }),
		...raised(BREAST, flare(deep, 2, 0.16)),
		lit(deep.body, 1, 5, 0.4)
	),
	// (it stands round their feet as water does, and goes up into them)
	'item:deep': lasts(
		faint(deep, 0.95),
		ripples(deep, 1.4, 2.6),
		...[0, 0.5].map((phase): FxPart => ({
			orbit: { radius: 0.78, turns: 0.6, phase, height: [0.1, 1.9], climb: 2 },
			...ribbon(deep.light, 0.24, 0.5, 0.9)
		})),
		moting(deep, 8, 0.42, { radius: 0.65, high: 1, up: 1.3 })
	),
	'item:oils-feet': once(
		hoopOnce(own('wind'), hare, [0.5, 1.9], 0.1, 0.7, 0.5, { repeat: [2, 1], spin: 9 }),
		shock(hare, 1.9, 0.4),
		cloud('#dcebcc', 6, 0.9, 1.8, 0.6),
		drops(hare, { count: 7, speed: 2.5, size: 0.16 }),
		lit(hare.body, 0.7, 4, 0.3)
	),
	'item:harefoot': lasts(
		// (a wind of their own: it runs round their ankles, and lies behind them as they go)
		...[0, 1 / 3, 2 / 3].map((phase, i): FxPart => ({
			orbit: { radius: 0.72 + i * 0.13, turns: 1.3, phase, height: 0.18 + i * 0.2, wobble: 0.12 },
			...ribbon(i === 1 ? hare.heart : hare.light, 0.26, 0.34, 0.85)
		})),
		...[-0.35, 0.35].map((side): FxPart => ({ offset: [side, 0.2, 0], ...ribbon(hare.light, 0.36, 0.5, 0.85) })),
		faint(hare, 0.9, 0.25)
	),
	'item:drinks-bark': once(
		closes(bark, 0.35),
		...breaking('splinter', [bark.light, bark.body], 14, 0.4, { high: 0.4, speed: 4, wide: 0.7 }),
		shock(bark, 2, 0.4, { solid: true }),
		...leaves(12, 3),
		lit(bark.body, 0.9, 5, 0.35)
	),
	// (bark has grown about them: its cracks are seen and not its boards, so that they are)
	'item:barked': lasts(
		dome(bark, mine('film'), { alpha: 0.6, spin: 0.1, color: hot(bark.body, 1.35), far: hot(bark.light, 1.2) }),
		...[0, 0.5].map((phase): FxPart => ({
			orbit: { radius: 1.02, turns: 0.3, phase, height: 0.9, bob: 0.25 },
			particles: {
				...own('plume'),
				flipbook: { columns: 4, rows: 1, upright: true, fps: 0, random: true },
				rate: 5,
				lifetime: [0.7, 1.1],
				speed: [0.1, 0.5],
				gravity: 0.6,
				angle: [0, 6.28],
				size: [
					[0, 0],
					[0.25, 0.3, 0.42],
					[1, 0]
				],
				color: ['#a8dc60', '#6cb03c'],
				blend: 'alpha',
				front: BEFORE
			}
		})),
		faint(thorn, 1.05, 0.35)
	),
	'item:bark-falls': once(
		...breaks(bark, [], 0),
		...breaking('splinter', [bark.light, bark.body, '#6a4424'], 18, 0.42, { high: 1.1, speed: 4.5, wide: 0.7 }),
		...leaves(6, 2)
	),
	// a stone drawn along the edge
	'item:whets': once(
		{ point: 'edge', ...flare(whet, 2.2, 0.22) },
		...[0, 0.14, 0.28].flatMap((at) => after(at, { point: 'edge', ...sparks(whet, { count: 12, speed: 6, size: 0.24, life: 0.5 }) })),
		shock(whet, 1.5, 0.35),
		lit(whet.body, 0.8, 5, 0.4)
	),
	// (for forty seconds: a light that runs off the end of what they hold, a glint, now and then a spark)
	'item:whetted': lasts(
		{ point: 'edge', ...ribbon(whet.light, 0.3, 0.28, 0.9) },
		{
			point: 'edge',
			particles: {
				...own('burst'),
				rate: 1.1,
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.45,
				speed: 0,
				angle: [0, 6.28],
				size: [
					[0, 0],
					[0.3, 1],
					[1, 0]
				],
				color: hot(whet.light, 1.7),
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{
			point: 'edge',
			particles: {
				texture: 'soft',
				rate: 12,
				lifetime: 0.16,
				speed: 0,
				size: 0.6,
				color: fade(whet.body, 0.55),
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{
			point: 'edge',
			particles: {
				texture: 'fx/ember.png',
				fallback: 'spark',
				shape: { type: 'sphere', radius: 0.12 },
				rate: 5,
				lifetime: [0.25, 0.5],
				speed: [0.8, 2.4],
				gravity: 7,
				billboard: 'stretched',
				stretch: [1.5, 3],
				size: [
					[0, 0.1, 0.18],
					[1, 0]
				],
				color: [whet.heart, whet.body],
				blend: 'alpha',
				front: BEFORE
			}
		}
	),
	// (dark closes up over them from the feet, and there is nobody)
	'item:salves': once(
		hoopOnce(mine('veil'), dusk, [1.4, 0.5], 0, 2.5, 0.55, { repeat: [2, 1], spin: 6 }),
		cloud([dusk.body, dusk.deep], 9, 1.3, 0.8, 1, { front: BEFORE }),
		shock(dusk, 1.8, 0.45),
		...before(1.1, motes(night, 20, 0.32, { speed: 2, time: 1.1, wide: 0.7, up: 0.6 }))
	),
	'item:crow-leaves': once(
		{ for: 0.9, path: leaving, model: { src: CROW_MODEL, clip: 'move', loop: true, turn: 0, scale: 2, fade: 0.3 } },
		...feathers(['#2a2838', '#4a4860'], 6, 0.34, { high: 2, speed: 2 })
	),
	'item:crow-finds': once(
		...feathers(['#2a2838', '#4a4860'], 10, 0.4, { high: 2.4, speed: 3 }),
		shock(crowed, 1.8, 0.35),
		...raised(2.6, flare(crowed, 2, 0.16)),
		lit(crowed.body, 0.7, 5, 0.3)
	),
	// (over them wherever they go, and an eye under it: both sides know)
	'item:crowed': lasts(
		{ path: overHead, model: { src: CROW_MODEL, clip: 'move', loop: true, turn: 0, spin: -0.55 * Math.PI * 2, scale: 1.7, fade: 0.3 } },
		faint(crowed, 0.95),
		moting(crowed, 3, 0.2, { high: 2.6, up: -0.5 })
	),

	// ---- by themselves
	'item:roams': lasts(...[-0.3, 0.3].map((side): FxPart => ({ offset: [side, 0.15, 0], ...ribbon(DUST, 0.22, 0.35, 0.5) }))),
	// a thread pulled through the air from the one to the other, and a stitch of it where it goes in
	'item:thread': lasts(
		tied('silk', hot(gold.body, 1.3), 1, { ...own('glow'), texture: 'soft', lit: false }),
		tied('silk', hot(gold.heart, 1.8), 0.55, { ...mine('stitches') })
	),
	'item:threaded': lasts(
		hoop(mine('stitches'), hot(gold.light, 1.45), 0.95, 1, 0.34, { repeat: [3, 1], spin: 1.6 }),
		crosses(gold, 12),
		...halo(gold, 0.95, 1)
	),
	// ---- a hard blow goes on through: a wedge of gold light along the ground behind whoever took it, as long as it reaches
	'item:splits': once(
		furrowed(SPLITS.length, SPLITS.width, 0.9),
		...stab(king, SPLITS.length * 1.15, SPLITS.width * 0.55, 0.4, 0.6),
		...[0.35, 0.65, 0.95].flatMap((far, i) =>
			after(0.03 * i, ...placed(0, 0.1, SPLITS.length * far, flare(king, 1.5 - i * 0.25, 0.22), cloud(DUST, 4, 0.6, 1.4, 0.5)))
		),
		lit(king.body, 0.9, 5, 0.22)
	),
	'item:split': once(...slashed(king, 0.9)),
	'item:tripped': lasts(hoop(own('rope'), hot(rope.light, 1.3), 0.7, 0.25, 0.24, { repeat: [7, 1], spin: 1.2 }), arrows(false, '#ff9a8a', 4)),
	// the fifth nail: three great ones stand in the ground round them, and do not let go
	'item:pinned': lasts(
		...[0, 1 / 3, 2 / 3].map((phase): FxPart => ({
			orbit: { radius: 0.85, turns: 0, phase, height: 0.55 },
			...kept(mine('nail'), hot(iron.light, 1.3), 1.5, 0, { angle: -Math.PI / 2 })
		})),
		hoop(own('chain'), hot(iron.light, 1.3), 0.85, 0.2, 0.22, { repeat: [7, 1], spin: 0 }),
		...halo(slag, 1.05, 1.2)
	),
	// the crown's wave: it gathers where they fell, and stands up as far as it hits
	'item:drowns': {
		parts: [
			{ for: 0.35, ...disc(own('sigil'), hot(water.light, 1.3), 1.1, { spin: -4 }) },
			{ for: 0.35, ...moting(water, 40, 0.3, { radius: 1.6, high: 0.4, up: 2.4 }) }
		]
	},
	'item:drowned': once(
		shock(water, 3, 0.4, { solid: true }),
		hoopOnce(own('shockwave'), water, [0.5, 3], 0, 1.5, 0.45, { repeat: [3, 1], alpha: [1, 0] }),
		...after(0.07, shock(water, 2.6, 0.5, { picture: 'ripplering' })),
		shaft(water, 1.6, 4.5, 0.35),
		drops(water, { count: 26, speed: 8, size: 0.3 }),
		lit(water.body, 1.3, 7, 0.35)
	),
	// (black water runs off them, and stands round their feet)
	'item:soaked': lasts(
		{ ...disc(own('pool'), fade(tar.deep, 0.9), 1.15, { spin: 0 }) },
		ripples(tar, 1.7, 1.4),
		moting({ ...tar, body: tar.light }, 26, 0.3, { radius: 0.7, high: 2, up: -2.6 }),
		...halo(tar, 1.1, 1.1)
	),
	// a bell of bronze over them, struck: rings of it, upright and along the ground, as far as it is heard
	'item:tolls': once(
		told('sign_bell', bronze, 2.1, 3.2),
		shock(bronze, TOLLS, 0.5, { broad: 0.12 }),
		...after(0.14, shock(bronze, TOLLS, 0.55, { broad: 0.08 })),
		hoopOnce(own('shockwave'), bronze, [0.7, TOLLS * 0.8], 0.5, 0.9, 0.45, { repeat: [3, 1], alpha: [0.9, 0] }),
		lit(bronze.body, 1, 8, 0.35),
		shakes(0.1, 0.2)
	),
	// ---- the horn's next blow: horns of light on what they hold, and a ram's butt where it lands
	'item:ramming': lasts({ point: 'edge', ...ribbon(amber.light, 0.42, 0.3, 0.95) }, over(mine('antlers'), hot(amber.light, 1.9), 1.35)),
	'item:rams': once(
		...impact(amber, 1.7),
		shock(amber, 1.9, 0.3, { solid: true }),
		...breaking('splinter', ['#e8c890', '#8a6a40'], 10, 0.3, { high: 0.8, speed: 6 }),
		lit(amber.body, 1, 5, 0.25)
	),
	'item:bitten': lasts(
		...[0, 0.5].map((phase): FxPart => ({ orbit: { radius: 0.8, turns: 2.4, phase, height: 1.2 }, ...ribbon(whet.light, 0.3, 0.2, 1) }))
	),
	// the chain runs in
	'item:drags': once(
		...impact(iron, 1.4),
		...[0.5, 1.2].map((high, i) => hoopOnce(own('chain'), iron, [0.9, 2], high, 0.34, 0.3, { repeat: [7, 1], spin: i ? -12 : 12, alpha: [1, 0] })),
		cloud(DUST, 8, 1, 2, 0.5),
		shakes(0.1, 0.16)
	),
	'item:noosed': lasts(
		dome(rope, mine('film'), { alpha: 0.7 }),
		hoop(own('rope'), hot(rope.light, 1.3), 1.15, 0.5, 0.3, { repeat: [9, 1], tip: 0.18, spin: 0.5 }),
		hoop(own('rope'), hot(rope.light, 1.3), 1.05, 1.3, 0.3, { repeat: [9, 1], tip: -0.18, spin: -0.5 })
	),
	'item:noose-gives': once(...breaks(rope, [rope.light, rope.body], 12)),
	// (the next blow is the hard one: a blade's edge goes round them)
	'item:honed': lasts(
		...[0, 0.5].map((phase): FxPart => ({ orbit: { radius: 0.9, turns: 1, phase, height: 1.1 }, ...ribbon('#ffb0a0', 0.24, 0.3, 0.9) })),
		...halo(wine, 0.95, 0.8)
	),
	'item:strung': once(shock(plain, NINE, 0.3, { broad: 0.16 }), ...slashed(plain, 1)),
	'item:sawn': once(...slashed(wine, 0.8)),
	'item:from-dark': once(...slashed(night, 1.5), ...before(1.2, flare(night, 2.4, 0.16)), lit(night.body, 0.8, 5, 0.25)),
	// (as many nails in them as there are times: one more goes round)
	'item:nailed': lasts(
		...[0, 1 / 3, 2 / 3].map((phase): FxPart => ({
			orbit: { radius: 0.72, turns: 0.25, phase, height: 1.7 },
			...kept(mine('nail'), hot(iron.light, 1.3), 0.62, 0, { angle: 2.6 })
		})),
		...halo(slag, 0.95, 0.7)
	),
	'item:echoes': once(
		...[0, 0.08].flatMap((at) => after(at, hoopOnce(own('shockwave'), night, [0.3, 1.8], 1, 0.6, 0.35, { repeat: [3, 1], alpha: [1, 0] }))),
		...impact(night, 1.2)
	),
	'item:tolled': lasts(over(mine('sign_bell'), hot(bronze.light, 1.2), 0.7), ...halo(bronze, 1, 0.8), arrows(false, '#ff9a8a', 3)),
	'item:pricked': once(...slashed(thorn, 0.8), shards([thorn.light, thorn.body], 6, 0.24, { high: 1.2, speed: 4 })[0]),
	'item:shroud': lasts(
		dome(moth, mine('veil'), { alpha: 0.5, spin: 0.25 }),
		...[0, 0.5].map((phase): FxPart => ({ orbit: { radius: 1.05, turns: 0.35, phase, height: 1.5 }, ...ribbon(moth.light, 0.2, 0.4, 0.7) }))
	),
	'item:shroud-stops': once(
		...breaks(moth, [moth.light, moth.body], 14),
		...moths(moth.light, 10, 0.6, 4, 1),
		shock(moth, 2, 0.35),
		lit(moth.body, 0.9, 5, 0.3)
	)
}

const quiet = { quiet: true }
export const spells: Spells = {
	'rc.slip': spell(cold.light, undefined, { leaves: 'item:slipped', cast: 'rc:blink', on: 'caster' }, quiet),
	'rc.mend': spell(mending.light, undefined, { cast: 'item:mends', on: 'caster', strike: 'item:mends' }, quiet),
	'rc.claim': spell(amber.light, undefined, { cast: 'item:claims', on: 'target' }, quiet),
	'rc.fetch': spell(cold.light, undefined, { cast: 'item:tower-answers', on: 'target' }, quiet),
	'rc.hobble': spell(rope.light, undefined, { tie: 'item:throws', cast: 'item:hobbles', on: 'target' }, quiet),
	'rc.unbind': spell(gold.light, undefined, { cast: 'item:unbinds', on: 'caster' }, quiet),
	'rc.hobbled': wears(rope.light, 'item:hobbled'),

	'rc.unseen': {
		...spell(night.light, undefined, { cast: 'item:unseen-now', on: 'caster', worn: 'st:unseen' }, quiet),
		aura: 'centuries',
		marker: false
	},
	'rc.stop': spell(sand.light, undefined, { cast: 'item:stops', on: 'caster' }, quiet),
	'rc.skip': spell(iron.light, undefined, { leaves: 'item:skips', cast: 'rc:blink', on: 'caster' }, quiet),
	'rc.chain': spell(iron.light, undefined, { cast: 'item:chains', strike: 'item:drags', on: 'target' }, quiet),
	'rc.light': spell(lamp.light, undefined, { cast: 'item:lantern' }, quiet),
	'rc.horn': spell(amber.light, undefined, { cast: 'item:horn', on: 'caster', hits: 'item:rams' }, quiet),
	'rc.tie': spell(gold.light, undefined, { leaves: 'item:swings', cast: 'item:ties', on: 'target', rushes: 'item:swinging' }, quiet),
	'rc.stitch': spell(moth.light, undefined, { cast: 'item:stitches', on: 'target' }, quiet),
	'rc.eat': spell(mending.light, undefined, { cast: 'item:eats', on: 'caster' }, quiet),
	'rc.candle': spell(amber.light, undefined, { cast: 'item:candle-set' }, quiet),
	'rc.dust': spell(sand.light, undefined, { cast: 'item:dust', on: 'caster' }, quiet),
	'rc.drink': spell(wine.light, undefined, { cast: 'item:drinks', on: 'caster' }, quiet),
	'rc.drinkred': spell(red.light, undefined, { cast: 'item:drinks-red', on: 'caster' }, quiet),
	'rc.drinkdeep': spell(deep.light, undefined, { cast: 'item:drinks-deep', on: 'caster' }, quiet),
	'rc.oilfeet': spell(hare.light, undefined, { cast: 'item:oils-feet', on: 'caster' }, quiet),
	'rc.drinkbark': spell(bark.light, undefined, { cast: 'item:drinks-bark', on: 'caster' }, quiet),
	'rc.oilblade': spell(whet.light, undefined, { cast: 'item:whets', on: 'caster' }, quiet),
	'rc.salve': spell(night.light, undefined, { cast: 'item:salves', on: 'caster' }, quiet),
	'rc.crow': spell(crowed.light, undefined, { leaves: 'item:crow-leaves', cast: 'item:crow-finds', on: 'target' }, quiet),

	// by themselves: on each one they hurt
	'rc.splitting': spell(king.light, undefined, { strike: 'item:splits', on: 'target', hits: 'item:split' }, quiet),
	'rc.crownwave': spell(water.light, undefined, { waits: 'item:drowns', strike: 'item:drowned' }, quiet),
	'rc.tolling': spell(bronze.light, undefined, { strike: 'item:tolls' }, quiet),
	'rc.ninefold': spell(plain.light, undefined, { hits: 'item:strung' }, quiet),
	'rc.sawing': spell(wine.light, undefined, { hits: 'item:sawn' }, quiet),
	'rc.cutting': spell(wine.light, undefined, { hits: 'item:sawn' }, quiet),
	'rc.fromdark': spell(night.light, undefined, { hits: 'item:from-dark' }, quiet),
	'rc.echo': spell(night.light, undefined, { hits: 'item:echoes' }, quiet),
	'rc.thorns': spell(thorn.light, undefined, { hits: 'item:pricked' }, quiet),

	'rc.roaming': wears(DUST, 'item:roams'),
	'rc.noosed': wears(rope.light, 'item:noosed', 'item:noose-gives'),
	'rc.honed': wears(wine.light, 'item:honed'),
	'rc.wounded': wears(wine.light, 'st:wounded'),
	'rc.nailed': wears(iron.light, 'item:nailed'),
	'rc.pyre.burn': wears(slag.light, 'st:burning'),
	'rc.stopped': wears(sand.light, 'item:stopped', 'item:goes-on'),
	'rc.tolled': wears(sand.light, 'item:tolled'),
	'rc.shroud': wears(moth.light, 'item:shroud', 'item:shroud-stops'),
	'rc.shroud.spent': wears(moth.light),
	'rc.chained': wears(iron.light, 'item:chained', undefined, { bond: 'item:chain' }),
	'rc.lanternlit': wears(lamp.light),
	'rc.threaded': wears(gold.light, 'item:threaded', undefined, { bond: 'item:thread' }),
	'rc.threaded.spent': wears(gold.light),
	'rc.ramming': wears(amber.light, 'item:ramming'),
	'rc.rammed': wears(amber.light, 'st:slowed'),
	'rc.tripped': wears(rope.light, 'item:tripped'),
	'rc.pinned': wears(iron.light, 'item:pinned'),
	'rc.pinned.spent': wears(iron.light),
	'rc.echoed': wears(night.light),
	'rc.soaked': wears(tar.light, 'item:soaked'),
	'rc.tolled.spent': wears(bronze.light),
	'rc.bitten': wears(whet.light, 'item:bitten'),
	'rc.crowed': wears(crowed.light, 'item:crowed'),
	'rc.herded': wears(amber.light, 'item:herded'),
	'rc.linked': wears(gold.light, 'item:linked', undefined, { bond: 'item:link' }),
	'rc.stitched': wears(moth.light, 'item:stitched', 'item:cloth-tears'),
	'rc.fed': wears(mending.light, 'item:fed'),
	'rc.oathwine': wears(wine.light, 'item:wine'),
	'rc.redphial': wears(red.light, 'item:red'),
	'rc.deepphial': wears(deep.light, 'item:deep'),
	'rc.harefoot': wears(hare.light, 'item:harefoot'),
	'rc.barked': wears(bark.light, 'item:barked', 'item:bark-falls'),
	'rc.whetted': wears(whet.light, 'item:whetted'),
	'rc.salved': wears(night.light, 'st:unseen')
}
