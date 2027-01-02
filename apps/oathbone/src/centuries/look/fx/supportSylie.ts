/** Sylie, the Palewing: the moon and what flies to it, a needle cut from a bone and the thread in its eye */
import type { FxPart } from '@v12-engine/client'
import { mending, PALETTES } from './colors'
import {
	after,
	before,
	BREAST,
	cooling,
	dome,
	drops,
	edge,
	fade,
	feathers,
	flare,
	gather,
	halo,
	hot,
	impact,
	kindled,
	lit,
	mends,
	mine,
	motes,
	own,
	type Palette,
	pooled,
	raised,
	ribbon,
	ringWall,
	rising,
	shaft,
	shared,
	shock,
	tail
} from './parts'
import { CHOP, type Effects, RAISE, spell, type Spells, SPIN, ULTIMATE, wears } from './style'
import { disc, flown, glow, hoop, hoopOnce, kept, lasts, meanwhile, moths, once, runsOut, shakes, shown, washed } from './supportParts'

const pale = PALETTES.palewing
/** Moonlight itself: whiter, and blue under it */
const moon: Palette = { deep: '#3a4a9a', body: '#9ab4f8', light: '#e4ecff', heart: '#ffffff' }
const BONE = '#fff2d8'
const WING = '#f6f0ff'
const disk = mine('moondisc')

/** As wide as her pool is, her moonlight falls, and nobody of hers dies */
const WELL = 2.4
const FALL = 3.4
const RISE = { wide: 7, time: 3 }

/** The moon on the ground: it opens, lies there and is gone */
const moonOn = (radius: number, time: number, strength: number): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		...disk,
		ground: true,
		from: [
			[0, -radius * 0.3],
			[0.12, -radius],
			[1, -radius]
		],
		to: [
			[0, radius * 0.3],
			[0.12, radius],
			[1, radius]
		],
		width: [
			[0, radius * 0.6],
			[0.12, radius * 2],
			[1, radius * 2]
		],
		color: cooling(moon),
		alpha: [
			[0, 0],
			[0.1, strength],
			[0.6, strength * 0.7],
			[1, 0]
		],
		spin: 0.06
	}
})
/** A moth by itself, as what flies: one beat of its wings after another, as a single long one would stay behind where the flight ends */
const moth = (size: number): FxPart => ({
	particles: {
		...own('moth'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 16, loop: true },
		rate: 4,
		bursts: [{ at: 0, count: 1 }],
		lifetime: 0.26,
		speed: 0,
		size,
		color: hot(WING, 1.3),
		alpha: 1,
		blend: 'alpha',
		local: true
	}
})

export const effects: Effects = {
	// ---- a moth leaves whoever she healed, for one of theirs
	'palewing:moth': lasts(
		moth(1.7),
		glow(fade(pale.body, 0.7), 1.6),
		ribbon(pale.light, 0.45, 0.45),
		{
			particles: {
				...shared('flare', 'flare'),
				shape: { type: 'sphere', radius: 0.25 },
				rate: 24,
				lifetime: [0.4, 0.8],
				speed: [0.1, 0.5],
				gravity: 0.6,
				size: [
					[0, 0.12, 0.24],
					[1, 0]
				],
				color: [pale.heart, pale.body],
				blend: 'alpha'
			}
		},
		{ light: { color: pale.body, intensity: 0.35, range: 3, fade: 0.2 } }
	),
	'palewing:burns': once(...impact(pale, 0.9), ...before(1.2, motes(pale, 16, 0.26, { speed: 3.4 })), ...moths(hot(WING, 1.2), 2, 0.6, 2, 1)),

	// ---- the needle
	'palewing:threads': once(gather(pale, 0.9, 40, 0.15), kindled(pale, 1)),
	'palewing:needle': lasts(
		{ ...tail(pale, 2, 0.6, { alpha: 0.5 }) },
		flown(mine('needle'), 2.9, hot(BONE, 1.6), 1.35),
		ribbon(moon.light, 0.3, 0.4),
		ribbon(pale.body, 0.7, 0.18, 0.5),
		{ light: { color: pale.body, intensity: 0.35, range: 3.5, fade: 0.2 } }
	),
	// (the thread runs after it from her hand)
	'palewing:thread': lasts({
		band: {
			shape: 'along',
			facing: 'camera',
			toward: true,
			...own('silk'),
			width: 0.26,
			every: 1,
			bulge: -0.3,
			ripple: { height: 0.25, length: 2.4, speed: 5 },
			color: hot(pale.light, 1.4),
			fadeIn: 0.05,
			fade: 0.3
		}
	}),
	'palewing:pricks': once(
		...impact(pale, 1.2),
		...before(1.2, motes(pale, 14, 0.24, { speed: 4 })),
		hoopOnce(own('silk'), pale, [1.9, 0.8], 0.8, 0.35, 0.4, { spin: 8 })
	),
	// it is in them, its thread round them, and the next one will draw it tight
	'palewing:needled': lasts(
		kept(mine('needle'), hot(BONE, 1.3), 1.35, 1.5, { angle: -2.4 }),
		hoop(own('silk'), hot(pale.light, 1.35), 0.92, 0.35, 0.3, { tip: 0.14, spin: 1.1 }),
		hoop(own('silk'), hot(pale.body, 1.5), 0.96, 0.75, 0.3, { tip: -0.18, spin: -0.9 }),
		...halo(pale, 0.95, 1)
	),

	// ---- the well
	'palewing:gathers': once(gather(moon, 1.1, 46, 0.2), kindled(pale, 1.4)),
	'palewing:well-opens': once(
		...meanwhile({
			band: {
				...own('ripplering'),
				ground: true,
				from: [WELL - 0.5, 0.1],
				to: [WELL, 0.6],
				repeat: [4, 1],
				color: moon.light,
				alpha: [0.2, 1]
			}
		})
	),
	'palewing:well-lit': once(
		flare(moon, 2.6, 0.15),
		shaft(moon, 2.4, 7, 0.8),
		shock(moon, WELL, 0.5, { solid: true, picture: 'ripplering' }),
		drops(moon, { count: 16, speed: 5, size: 0.24, wide: 1 }),
		...moths(hot(WING, 1.2), 5, 0.6, 2.6, 1.6),
		lit(moon.body, 1, 7, 0.6)
	),
	'palewing:well': lasts(
		pooled('#2c3fa8c8', WELL * 0.96, { fade: 0.5 }),
		disc(disk, hot(moon.light, 1.45), WELL * 0.74, { spin: 0.08, alpha: 0.85 }),
		{
			band: {
				...own('ripplering'),
				ground: true,
				from: WELL - 0.6,
				to: WELL,
				repeat: [4, 1],
				spin: 0.2,
				color: hot(moon.light, 1.25),
				fadeIn: 0.25,
				fade: 0.5
			}
		},
		// (rings that go out over it, as from a drop)
		{
			offset: [0, 0.08, 0],
			particles: {
				...shared('ring', 'ring'),
				rate: 1,
				lifetime: 1.8,
				speed: 0,
				billboard: 'flat',
				size: [
					[0, 0.3],
					[1, WELL * 1.9]
				],
				color: moon.light,
				alpha: [
					[0, 0],
					[0.2, 0.6],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		{
			band: {
				...own('beams'),
				from: WELL * 0.95,
				to: WELL,
				rise: 1.5,
				repeat: [5, 1],
				spin: 0.25,
				color: hot(moon.light, 1.2),
				alpha: 0.42,
				fadeIn: 0.3,
				fade: 0.5
			}
		},
		{
			offset: [0, 0.1, 0],
			particles: {
				texture: 'plus',
				shape: { type: 'cylinder', radius: WELL * 0.8, height: 0.1 },
				direction: [0, 1, 0],
				rate: 9,
				lifetime: [0.9, 1.5],
				speed: [0.9, 1.7],
				size: [
					[0, 0],
					[0.2, 0.2, 0.34],
					[1, 0.08]
				],
				color: [moon.heart, mending.light],
				alpha: [
					[0, 1],
					[0.7, 0.9],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		{ light: { color: moon.body, intensity: 0.7, range: 5, fade: 0.5 } }
	),
	'palewing:well-closes': once(shock(moon, WELL, 0.5, { from: 1.1, picture: 'ripplering' }), rising(moon, WELL * 0.7, 14, 1)),

	// ---- moonlight comes down round her
	'palewing:falls': once(
		...raised(BREAST, flare(moon, 3.4, 0.16)),
		moonOn(FALL, 1.1, 0.85),
		ringWall('beams', moon, FALL, 4.6, 0.85, { repeat: [7, 1], spin: 0.4, alpha: 0.9 }),
		shaft(moon, 3.4, 8, 0.6),
		shock(moon, FALL, 0.45, { broad: 0.35 }),
		washed(moon.body, FALL, 0.5, 0.3),
		...raised(0.6, motes(pale, 26, 0.28, { speed: 6, wide: 1.2, time: 1.2 })),
		...moths(hot(WING, 1.2), 7, 0.65, 4, 1.5),
		...feathers(['#ffffff'], 6, 0.4, { high: 1.6, speed: 4 }),
		lit(moon.body, 1.3, 9, 0.7),
		shakes(0.1, 0.2)
	),
	'palewing:lit': once(...impact(moon, 1.1), shaft(moon, 1.2, 5, 0.35), ...before(1.1, motes(moon, 12, 0.24, { speed: 3.4 }))),

	// ---- the moon is up, and for as long as it is nobody dies
	'palewing:night': once(
		...meanwhile(
			{
				band: {
					...own('beams'),
					from: [RISE.wide, 1.4],
					to: [RISE.wide, 1.6],
					rise: [0.5, 3.4],
					repeat: [7, 1],
					spin: 0.8,
					color: moon.light,
					alpha: [0.1, 1]
				}
			},
			rising(moon, 2.4, 20, 0.6)
		),
		gather(moon, 1.8, 60, 0.26)
	),
	'palewing:moonrise': once(
		...raised(BREAST, flare(moon, 5, 0.2)),
		// (the whole moon stands up behind her, and then lies over the ground)
		shown(disk, [hot(moon.heart, 1.4), moon.light], 4.4, 1.3, 4.6, {
			front: 0,
			direction: [0, 1, 0],
			speed: 2.6,
			velocity: [1, 0.1],
			alpha: [
				[0, 0],
				[0.15, 0.75],
				[0.6, 0.6],
				[1, 0]
			]
		}),
		{
			for: RISE.time,
			band: {
				shape: 'along',
				...disk,
				ground: true,
				from: [
					[0, -1],
					[0.1, -RISE.wide],
					[1, -RISE.wide]
				],
				to: [
					[0, 1],
					[0.1, RISE.wide],
					[1, RISE.wide]
				],
				width: [
					[0, 2],
					[0.1, RISE.wide * 2],
					[1, RISE.wide * 2]
				],
				color: [
					[0, hot(moon.heart, 1.4)],
					[0.2, moon.light],
					[1, moon.body]
				],
				alpha: [
					[0, 0],
					[0.08, 0.7],
					[0.25, 0.42],
					[0.85, 0.36],
					[1, 0]
				],
				spin: 0.05
			}
		},
		{
			for: RISE.time,
			band: {
				...own('beams'),
				from: RISE.wide - 0.25,
				to: RISE.wide,
				rise: [
					[0, 0.4],
					[0.1, 4],
					[0.3, 2.2],
					[0.88, 1.8],
					[1, 0.1]
				],
				repeat: [13, 1],
				spin: 0.12,
				color: hot(moon.light, 1.3),
				alpha: [
					[0, 0],
					[0.08, 1],
					[0.3, 0.7],
					[0.88, 0.55],
					[1, 0]
				]
			}
		},
		{ ...edge(hot(moon.light, 1.3), RISE.wide, { fade: 0.3 }), for: RISE.time - 0.3 },
		runsOut(own('shockwave'), moon, RISE.wide, 0.6, { alpha: 0.6, color: [hot(moon.light, 1.4), moon.body] }),
		...after(0.12, ringWall('beams', pale, 2, 5, 1, { repeat: [5, 1], spin: 1.2 })),
		...moths(hot(WING, 1.25), 18, 0.85, 6.5, 2.6),
		rising(moon, RISE.wide - 1, 50, 2.4, 0.32),
		lit(moon.body, 2, 13, 1.4),
		shakes(0.2, 0.4)
	),
	'palewing:moonlit': lasts(
		kept(mine('moonblade'), hot(moon.light, 1.5), 0.85, 2.9),
		disc(disk, hot(moon.light, 1.15), 1.2, { spin: 0.4, alpha: 0.85 }),
		dome(moon, mine('film'), { alpha: 0.5, color: hot(moon.body, 1.5), far: '#ffffff' }),
		{
			band: {
				...own('beams'),
				from: 1.05,
				to: 1,
				rise: 2.1,
				repeat: [3, 1],
				spin: 0.8,
				color: hot(moon.light, 1.4),
				alpha: 0.75,
				fadeIn: 0.15,
				fade: 0.3
			}
		}
	),
	'palewing:sets': once(...mends(moon, 10), ...before(1.1, flare(moon, 2, 0.15)), ...moths(hot(WING, 1.2), 3, 0.6, 2, 1.2))
}

export const spells: Spells = {
	totheflame: spell(pale.light, undefined, { flies: 'palewing:moth', hits: 'palewing:burns', quiet: true }),
	boneneedle: spell(pale.light, CHOP, {
		winds: 'palewing:threads',
		flies: 'palewing:needle',
		line: 'palewing:thread',
		flat: 1.3,
		hits: 'palewing:pricks'
	}),
	moonwell: spell(
		moon.light,
		RAISE,
		{
			winds: 'palewing:gathers',
			omen: 'palewing:well-opens',
			cast: 'palewing:well-lit',
			zone: 'palewing:well',
			over: 'palewing:well-closes'
		},
		{ quiet: true }
	),
	moonfall: spell(moon.light, SPIN, { winds: 'palewing:gathers', cast: 'palewing:falls', on: 'caster', hits: 'palewing:lit' }),
	moonrise: spell(
		moon.light,
		ULTIMATE,
		{ winds: 'palewing:gathers', stirs: 'palewing:night', cast: 'palewing:moonrise', on: 'caster' },
		{ quiet: true }
	),
	'rc.needled': wears(pale.light, 'palewing:needled'),
	'rc.moonlit': wears(moon.light, 'palewing:moonlit', 'palewing:sets')
}
