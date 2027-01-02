/** Sylie, the Palewing: the moon and what flies to it, a needle cut from a bone and the thread in its eye */
import type { FxPart } from '@v12-engine/client'
import { mending, PALETTES } from './colors'
import {
	BEFORE,
	BREAST,
	after,
	before,
	drops,
	fade,
	feathers,
	flare,
	gather,
	hot,
	impact,
	kindled,
	lit,
	mends,
	mine,
	motes,
	moting,
	own,
	pooled,
	raised,
	ribbon,
	rising,
	shaft,
	shared,
	shock,
	tail,
	type Palette
} from './parts'
import { ROAD } from '../../heroes/sylie'
import { lane } from './bottomParts'
import { CHOP, type Effects, RAISE, spell, type Spells, SPIN, ULTIMATE, wears } from './style'
import { disc, flown, glow, hoop, hoopOnce, kept, lasts, meanwhile, moths, once, placed, shakes, shedBy, sweptBy, type Swept } from './supportParts'

const pale = PALETTES.palewing
/** Moonlight itself: whiter, and blue under it */
const moon: Palette = { deep: '#3a4a9a', body: '#9ab4f8', light: '#e4ecff', heart: '#ffffff' }
const BONE = '#fff2d8'
const WING = '#f6f0ff'
const disk = mine('moondisc')
/** Mist that stands over a piece of her road and rises off it: so far along, so many puffs a second */
const mist = (far: number, rate: number): FxPart => ({
	offset: [0, 0.25, far],
	particles: {
		...own('billow'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
		shape: { type: 'box', size: [ROAD.width * 1.5, 0.15, 4.6] },
		direction: [0, 1, 0],
		rate,
		bursts: [{ at: 0, count: 5 }],
		lifetime: [1.1, 1.9],
		speed: [0.35, 0.95],
		noise: 0.4,
		size: [
			[0, 0.5, 0.8],
			[1, 1.5, 2.3]
		],
		angle: [0, 6.28],
		rotation: [-0.4, 0.4],
		color: [hot(moon.light, 1.2), hot(moon.body, 1.3)],
		alpha: [
			[0, 0],
			[0.25, 0.34],
			[1, 0]
		],
		blend: 'alpha'
	}
})

/** As wide as her pool is */
const WELL = 2.4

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

/** Her three blows: down from the right shoulder, up again from the left, and once round in the air */
const BLOWS: Record<'one' | 'two' | 'three', Swept> = {
	one: { at: [-0.21, 2.18, 0.28], radius: 2.65, inner: 1.5, tip: 0.33, roll: 0.75, from: 1.6, to: -1.3, before: 0.09, takes: 0.14 },
	two: { at: [0.18, 2.41, 0.35], radius: 2.5, inner: 1.35, tip: -0.38, roll: -2.5, from: 1.9, to: -1.9, before: 0.1, takes: 0.15 },
	three: { at: [-0.13, 1.45, 0.05], radius: 2.95, inner: 1.4, tip: 0.33, roll: -0.32, from: -2.8, to: 1.45, before: 0.12, takes: 0.19 }
}
/** Dust off her blade, let go where it was: it hangs a moment in the arc it drew */
const dust = (of: Swept, rate: number, size: number) =>
	shedBy(of, {
		...shared('flare', 'flare'),
		shape: { type: 'sphere', radius: 0.3 },
		rate,
		lifetime: [0.15, 0.4],
		speed: [0.1, 0.9],
		gravity: 0.6,
		size: [
			[0, size * 0.4, size],
			[1, 0]
		],
		color: [
			[0, pale.heart],
			[0.5, pale.light],
			[1, pale.body]
		],
		alpha: [
			[0, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: 0.6
	})
const arc = (of: Swept) => sweptBy(of, fade(pale.body, 0.75), [hot(pale.heart, 1.5), pale.light])

export const effects: Effects = {
	// ---- the blade goes, and the dust of her wings shows where it went
	'palewing:trail-1': once(arc(BLOWS.one), dust(BLOWS.one, 130, 0.24)),
	'palewing:trail-2': once(arc(BLOWS.two), dust(BLOWS.two, 130, 0.24)),
	'palewing:trail-3': once(
		sweptBy(BLOWS.three, fade(moon.body, 0.9), [hot(moon.heart, 1.7), moon.light], {}, 0.26),
		sweptBy({ ...BLOWS.three, radius: 2.1, inner: 0.7 }, fade(pale.deep, 0.5), fade(pale.body, 0.8), {}, 0.2),
		dust(BLOWS.three, 220, 0.34)
	),
	'palewing:blow-hits': once(
		...before(1.2, flare(pale, 1.3, 0.1), motes(pale, 9, 0.22, { speed: 4, time: 0.5 })),
		...moths(hot(WING, 1.2), 1, 0.45, 2, 0.8)
	),
	'palewing:blow-hits-hard': once(
		...before(1.2, flare(moon, 2.2, 0.14), motes(moon, 20, 0.3, { speed: 6, time: 0.7 })),
		...moths(hot(WING, 1.25), 4, 0.6, 3, 1.1),
		...feathers(['#ffffff'], 3, 0.36, { high: 1.1, speed: 3.5 }),
		shakes(0.05, 0.1)
	),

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
		// (and the thread it was on, still wound loosely about them: each turn open at its ends)
		hoop(own('silk'), hot(pale.light, 1.35), 0.72, 1, 0.3, { arc: 3.6, ends: 0.35, tip: 0.3, spin: 1.1 }),
		hoop(own('silk'), hot(pale.body, 1.5), 0.68, 1.45, 0.3, { arc: 3.2, ends: 0.35, tip: -0.35, spin: -0.9 })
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

	// ---- the lantern: it opens in her hand, and they are out
	'palewing:opens': once(gather(moon, 1.3, 60, 0.2), kindled(moon, 1.8), ...moths(hot(WING, 1.2), 3, 0.45, 1.2, 0.5)),
	'palewing:swarm': lasts(
		glow(fade(moon.body, 0.8), 2.6),
		ribbon(moon.light, 0.5, 0.5),
		ribbon(pale.body, 1.1, 0.35, 0.4),
		...[
			[0, 0, 1.5],
			[0.55, 0.3, 1.05],
			[-0.5, 0.15, 1.15],
			[0.2, -0.4, 0.9],
			[-0.25, 0.55, 0.85]
		].map(([x, y, size], i): FxPart => ({ ...moth(size), at: i * 0.03, offset: [x, y, -0.35 * i] })),
		// (who cannot keep up)
		{
			particles: {
				...own('moth'),
				flipbook: { columns: 2, rows: 2, upright: true, fps: 14, loop: true, random: true },
				shape: { type: 'sphere', radius: 0.5 },
				rate: 20,
				lifetime: [0.35, 0.7],
				speed: [0.4, 1.4],
				noise: 1.6,
				size: [
					[0, 0.3, 0.55],
					[1, 0.1]
				],
				color: [hot(WING, 1.25), moon.light],
				alpha: [
					[0, 1],
					[0.5, 0.9],
					[1, 0]
				],
				blend: 'alpha',
				front: BEFORE
			}
		},
		{ light: { color: moon.body, intensity: 0.7, range: 5, fade: 0.2 } }
	),
	// (round whoever they come to, whichever side: once about them, and on)
	'palewing:lights': once(
		...before(1.2, flare(moon, 1.9, 0.12)),
		hoopOnce(own('silk'), moon, [1.5, 0.95], 1, 0.5, 0.4, { spin: 11, tip: 0.25 }),
		...moths(hot(WING, 1.25), 4, 0.65, 2.6, 0.9)
	),
	'palewing:lit': once(...impact(pale, 1.25), ...before(1.1, motes(pale, 16, 0.26, { speed: 4.4 }))),

	// ---- a road of it, from her feet to as far as it goes
	'palewing:night': once(
		...meanwhile(
			...[1.5, 5, 9, 12.5].map((far): FxPart => ({
				offset: [0, 0.1, far],
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'box', size: [ROAD.width * 1.5, 0.1, 3.4] },
					direction: [0, 1, 0],
					rate: 26,
					lifetime: [0.3, 0.6],
					speed: [0.5, 1.6],
					size: [
						[0, 0],
						[0.3, 0.16, 0.34],
						[1, 0]
					],
					color: hot(moon.light, 1.5),
					blend: 'alpha'
				}
			}))
		),
		gather(moon, 1.8, 60, 0.26)
	),
	'palewing:moonrise': once(
		...raised(BREAST, flare(moon, 4.2, 0.16)),
		...moths(hot(WING, 1.25), 8, 0.9, 3.4, 1.4),
		// (a breath of it goes ahead, down the whole way)
		{
			offset: [0, 0.4, 0.4],
			particles: {
				...own('billow'),
				flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
				direction: [
					[-0.07, 0.02, 1],
					[0.07, 0.07, 1]
				],
				bursts: [{ at: 0, count: 26 }],
				lifetime: [0.5, 0.75],
				speed: [4, 27],
				velocity: [
					[0, 1],
					[1, 0.3]
				],
				size: [
					[0, 0.5],
					[1, 1.4, 2.2]
				],
				angle: [0, 6.28],
				color: [hot(moon.heart, 1.3), hot(moon.body, 1.4)],
				alpha: [
					[0, 0.8],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		lit(moon.body, 1.4, 9, 0.6),
		shakes(0.16, 0.3)
	),
	'palewing:road': lasts(
		// (the light itself, on the grass: blue where it is thin, and the same again over it, whiter and not quite still)
		...[0, 1].map((i): FxPart => ({
			for: ROAD.time + 0.6,
			...lane(ROAD.length, ROAD.width * 1.3, {
				...mine('moonroad'),
				to: [
					[0, 1],
					[0.1, ROAD.length],
					[1, ROAD.length]
				],
				...(i && { ripple: { height: 0.12, length: 5, speed: 0.5 } }),
				color: i ? hot(moon.light, 1.45) : hot('#5f7cf0', 1.5),
				alpha: i ? 0.42 : 0.72,
				fadeIn: 0.08,
				fade: 0.6
			})
		})),
		mist(2.2, 6),
		mist(6.8, 6),
		mist(11.4, 6),
		// (one moon, risen where it ends)
		{
			for: ROAD.time + 0.6,
			path: (age: number) => [0, Math.min(1, age / 0.5) ** 0.5 * 1.5, ROAD.length - 0.7] as const,
			...kept(shared('glow', 'soft'), fade(moon.body, 0.55), 4.6, 0.6, { front: 0 })
		},
		{
			for: ROAD.time + 0.6,
			path: (age: number) => [0, Math.min(1, age / 0.5) ** 0.5 * 1.5, ROAD.length - 0.7] as const,
			...kept(disk, hot(moon.light, 1.35), 2.1, 0.6, { front: 0.1 })
		},
		...[1.5, 5, 8.5, 12].flatMap((far) =>
			placed(0, 0.1, far, {
				particles: {
					...own('moth'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 13, loop: true, random: true },
					shape: { type: 'box', size: [ROAD.width * 1.6, 0.2, 3.2] },
					direction: [0, 1, 0],
					rate: 3.4,
					bursts: [{ at: 0.1, count: 2 }],
					lifetime: [1.1, 2],
					speed: [0.7, 1.9],
					noise: 1.5,
					size: [
						[0, 0],
						[0.2, 0.5, 0.95],
						[1, 0.4]
					],
					color: hot(WING, 1.25),
					alpha: [
						[0, 0],
						[0.2, 1],
						[0.7, 1],
						[1, 0]
					],
					blend: 'alpha'
				}
			})
		),
		{ light: { color: moon.body, intensity: 0.9, range: 9, fade: 0.5 }, offset: [0, 2, 3.5] },
		{ light: { color: moon.body, intensity: 1, range: 9, fade: 0.5 }, offset: [0, 2, 11] }
	),
	'palewing:road-ends': once(
		...[2, 7, 12].flatMap((far, i) =>
			after(i * 0.05, ...placed(0, 0, far, ...moths(hot(WING, 1.2), 4, 0.8, 2.6, 1.4), rising(moon, ROAD.width, 10, 1, 0.26)))
		)
	),
	// (who stands on it: the same light goes up off them, and a moon over them says that they cannot fall)
	'palewing:moonlit': lasts(
		glow(fade(moon.body, 0.4), 2.6),
		moting(moon, 14, 0.3, { radius: 0.7, high: 1.6, up: 1.2 }),
		kept(mine('moonblade'), hot(moon.light, 1.5), 0.8, 2.9)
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
	moonfall: spell(
		moon.light,
		SPIN,
		{ winds: 'palewing:opens', flies: 'palewing:swarm', strike: 'palewing:lights', on: 'target', hits: 'palewing:lit' },
		{ quiet: true }
	),
	moonrise: spell(
		moon.light,
		ULTIMATE,
		{
			winds: 'palewing:gathers',
			stirs: 'palewing:night',
			cast: 'palewing:moonrise',
			on: 'caster',
			zone: 'palewing:road',
			over: 'palewing:road-ends',
			ownGround: true
		},
		{ quiet: true }
	),
	'rc.needled': wears(pale.light, 'palewing:needled'),
	'rc.moonlit': wears(moon.light, 'palewing:moonlit', 'palewing:sets')
}
