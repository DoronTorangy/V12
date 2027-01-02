/** Ilka, the Skyquiver: white feathers, a wind that is seen by what it carries, and the sun's own gold on her great one */
import type { FxBand, FxCurve, FxPart, ParticleDef } from '@v12-engine/client'
import { COLUMN, RAIN } from '../../heroes/ilka'
import { ahead, goesIn, lane, lasts, meanwhile, once, onWeapon, placed, planted, shakes, through, torn } from './bottomParts'
import { gold, PALETTES } from './colors'
import {
	ANY_WAY,
	arrows,
	BEFORE,
	before,
	BREAST,
	cloud,
	clouding,
	cooling,
	fan,
	feathers,
	flare,
	gather,
	gust,
	hot,
	impact,
	inHand,
	kindled,
	lit,
	mine,
	own,
	raised,
	reach,
	ribbon,
	shaft,
	shared,
	shock,
	sparks
} from './parts'
import { type Effects, spell, type Spells, ULTIMATE, wears } from './style'

const sky = PALETTES.skyquiver
const PLUMES = ['#ffffff', '#cfe6fa', '#8fc4e8']
const DUST = '#d8cbb0'
/** How far each reaches (`heroes/ilka.ts`) */
const LIFTS = COLUMN.radius
const FANNED = { length: 9, angle: 0.95 }

/** Feathers that go round somebody: so many, so far out */
const circling = (count: number, radius: number, high: number, turns: number, size: number): FxPart[] =>
	Array.from({ length: count }, (_, i) => ({
		orbit: { radius, turns, phase: i / count, height: high, bob: 0.12 },
		particles: {
			...mine('quill'),
			rate: 30,
			lifetime: 0.05,
			speed: 0,
			size,
			stretch: 1,
			angle: 0.5 + i,
			color: hot('#ffffff', 1.1),
			alpha: 1,
			blend: 'alpha',
			local: true
		}
	}))
/** Feathers the wind takes along, up and round */
const swept = (rate: number, radius: number, size: number, up: number): FxPart => ({
	particles: {
		...own('plume'),
		fallback: 'dot',
		flipbook: { columns: 4, rows: 1, fps: 0, random: true },
		shape: { type: 'cylinder', radius, height: 0.3 },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.6, 1.1],
		speed: [up * 0.5, up],
		noise: 2,
		size: [size * 1.4, size * 2.4],
		angle: ANY_WAY,
		rotation: [-8, 8],
		color: ['#ffffff', sky.light],
		alpha: [
			[0, 1],
			[0.7, 1],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** One length of a whirlwind: the grey-blue body of it, and the white that streaks round on it */
const funnel = (at: number, high: number, from: number, to: number, spin: number): FxPart[] => {
	const opens = (radius: number): FxCurve => [
		[0, radius * 0.5],
		[0.15, radius],
		[1, radius * 1.05]
	]
	const shape: Partial<FxBand> = {
		from: opens(from),
		to: opens(to),
		rise: [
			[0, high * 0.3],
			[0.15, high * 1.05],
			[1, high]
		]
	}
	return [
		{
			at,
			for: 1,
			band: {
				...own('stormveil'),
				...shape,
				repeat: [2, 1],
				spin,
				color: hot('#ffffff', 1.15),
				far: hot(sky.body, 1.35),
				alpha: 0.95,
				erode: [
					[0, 0.25],
					[0.6, 0.3],
					[1, 1]
				]
			}
		},
		{
			at,
			for: 1,
			band: {
				...own('wind'),
				...shape,
				repeat: [2, 2],
				spin: spin * 1.35,
				color: hot('#ffffff', 1.4),
				alpha: [
					[0, 0],
					[0.1, 1],
					[0.7, 1],
					[1, 0]
				]
			}
		}
	]
}
/** A wing of light at either side of who glides */
const wings = (time?: number): FxPart[] =>
	[-1, 1].map((side) => ({
		...(time && { for: time }),
		offset: [side * 0.4, 2, -0.1],
		band: {
			shape: 'along',
			facing: 'camera',
			...own('firewing'),
			turn: side * 1.95,
			from: 0,
			to: [
				[0, 0.8],
				[0.3, 3.2],
				[1, 3]
			],
			width: 2.2 * side,
			color: hot('#ffffff', 1.5),
			far: hot(sky.body, 1.5),
			fadeIn: 0.05,
			fade: 0.25
		}
	}))

/** Along the strip as the rain goes (the rules' own pace), so high; `off`: so far before or behind the middle of it */
const walks =
	(high: number, off = 0) =>
	(age: number): readonly [number, number, number] => [0, high, Math.min(Math.max(age - RAIN.first, 0) * RAIN.speed, RAIN.length) + off]

/** The edges of the strip, told by quills of hers that stand there from its first moment on, no two alike */
const EDGE: FxPart[] = Array.from({ length: 20 }, (_, i): FxPart => {
	const [side, row] = [i % 2 ? 1 : -1, i >> 1]
	return {
		at: row * 0.025,
		...planted(side * RAIN.width, 0.3 + row * 1.72, 1.15 + ((i * 7) % 5) * 0.12, 0.15 + ((i * 3) % 4) * 0.1, {
			color: row % 3 ? hot('#ffffff', 1.35) : hot(gold.light, 1.5),
			fade: 0.5
		})
	}
})
/** Arrows left standing where it rained: to the side, ahead, how high, how far they lean */
const FALLEN = Array.from({ length: 24 }, (_, i) => {
	const x = (((i * 0.618) % 1) * 2 - 1) * RAIN.width * 0.85
	return [x, 0.4 + i * 0.65, 1 + ((i * 5) % 7) * 0.09, -0.35 - ((i * 3) % 5) * 0.12] as const
})
const fallen = (x: number, z: number, high: number, lean: number): FxPart =>
	planted(x, z, high, lean, { ...own('tail'), width: 0.2, color: '#8a6a3c', far: hot('#fff0c8', 1.5), fade: 0.9 })
const BEDS = [0.9, 3.4, 6, 8.5, 11.2, 13.8, 15.6].map((far, i) => [far, i % 2 ? 0.25 : -0.25, i * 2.1] as const)
/** One kind of arrow in the rain */
const falling = (more: Partial<ParticleDef>): FxPart => ({
	path: walks(7.4, -1.9),
	particles: {
		...own('volley'),
		fallback: 'spark',
		shape: { type: 'box', size: [RAIN.width * 1.9, 0.9, RAIN.deep * 0.9] },
		direction: [0, -1, 0.26],
		lifetime: 0.35,
		speed: [19, 23],
		billboard: 'stretched',
		blend: 'alpha',
		...more
	}
})

export const effects: Effects = {
	// her plain arrows: a white line through the air, and every third the wind itself goes with it
	'skyquiver:shot-leaves': once(flare(sky, 1.2, 0.09), {
		for: 0.16,
		band: { ...own('shockwave'), from: 0.1, to: [0.2, 1.1], tip: Math.PI / 2, color: hot(sky.light, 1.5), alpha: [0.9, 0] }
	}),
	'skyquiver:shot': lasts(...torn(sky, 3.2, 0.6), ribbon('#ffffff', 0.16, 0.24)),
	'skyquiver:shot-heavy': lasts(...torn(sky, 5, 1.2), ribbon('#ffffff', 0.26, 0.34), swept(16, 0.2, 0.3, 0.6), {
		band: {
			...own('wind'),
			from: 0.25,
			to: 0.75,
			rise: 0.3,
			tip: Math.PI / 2,
			repeat: [2, 1],
			spin: 16,
			color: hot(sky.light, 1.5),
			alpha: 0.9,
			fadeIn: 0.05,
			fade: 0.12
		}
	}),
	'skyquiver:shot-hits': goesIn(...through(sky, 2, 0.7, 0.16), flare(sky, 1.7, 0.1), ...feathers(PLUMES, 3, 0.7, { high: 0, speed: 3.2, life: 0.9 })),
	'skyquiver:shot-hits-heavy': goesIn(
		...through(sky, 3.4, 1.2, 0.2),
		flare(sky, 2.9, 0.13),
		{
			for: 0.22,
			band: { ...own('shockwave'), from: [0.2, 0.9], to: [0.5, 1.9], tip: Math.PI / 2, color: hot(sky.light, 1.5), alpha: [1, 0] }
		},
		sparks(sky, { count: 10, speed: 9, size: 0.2, life: 0.35, way: ahead(0.7) }),
		...feathers(PLUMES, 7, 0.85, { high: 0, speed: 4.4, life: 1.2 })
	),

	// Still Air: nothing round her moves but this
	'skyquiver:still': lasts(
		{
			band: {
				...own('wind'),
				ground: true,
				from: 0.55,
				to: 1.05,
				repeat: [2, 1],
				spin: 0.9,
				color: hot(sky.light, 1.2),
				alpha: 0.55,
				fadeIn: 0.4,
				fade: 0.15
			}
		},
		...circling(3, 0.85, 1, 0.2, 0.5),
		...onWeapon(sky, 0.35)
	),
	'skyquiver:still-gone': once(shock(sky, 1.5, 0.3), ...feathers(PLUMES, 4, 0.78, { high: 1.1, speed: 2.4, life: 1 })),

	// Fanquill
	'skyquiver:draws': once(gather(sky, 1.2, 50, 0.18), kindled(sky, 1.5), {
		for: (p) => p.time,
		band: { ...own('wind'), from: [1.6, 0.5], to: [1.9, 0.7], rise: 0.4, repeat: [2, 1], spin: 8, color: hot(sky.light, 1.2), alpha: [0, 1] }
	}),
	'skyquiver:fanquill': once(
		...placed(0, BREAST, 0.7, flare(sky, 2.8, 0.14), sparks(sky, { count: 18, speed: 12, size: 0.2, life: 0.35, way: ahead(0.7) })),
		fan(sky, 4.2, FANNED.angle, 0.34, { ...own('wind'), repeat: [2, 1] }),
		{
			offset: [0, 1.2, 0],
			for: 0.28,
			band: {
				...own('slash'),
				from: [0.6, 2.2],
				to: [1.3, 3.2],
				arc: 1.3,
				narrow: 1,
				color: hot(sky.light, 1.5),
				far: '#ffffff',
				erode: [0, 1]
			}
		},
		...feathers(PLUMES, 12, 0.97, { high: 1.5, speed: 4.5, life: 1.6 }),
		shock(sky, 1.6, 0.3)
	),
	'skyquiver:arrow': lasts(
		{ model: { src: 'folk/arrow_flight.glb', turn: 0, scale: 0.95 } },
		...torn(sky, 2.6, 0.62),
		{
			offset: [0, -1.1, 0],
			band: {
				shape: 'along',
				...own('tail'),
				ground: true,
				from: -1.8,
				to: 0.4,
				width: 0.7,
				color: hot(sky.light, 1.2),
				alpha: 0.6,
				fadeIn: 0.05,
				fade: 0.15
			}
		},
		{
			particles: {
				...own('plume'),
				fallback: 'dot',
				flipbook: { columns: 4, rows: 1, fps: 0, random: true },
				rate: 7,
				lifetime: [0.4, 0.8],
				speed: [0.2, 0.8],
				gravity: 1,
				size: 0.7,
				angle: ANY_WAY,
				rotation: [-4, 4],
				color: '#ffffff',
				alpha: [
					[0, 1],
					[0.7, 1],
					[1, 0]
				],
				blend: 'alpha'
			}
		}
	),
	'skyquiver:pierced': once(
		...impact(sky, 1),
		...before(1.1, {
			for: 0.2,
			particles: {
				...mine('cut'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.2,
				speed: 0,
				angle: [-0.2, 0.2],
				size: [1.6, 3],
				color: cooling(sky),
				blend: 'alpha'
			}
		}),
		...feathers(PLUMES, 6, 0.83, { high: 1.3, speed: 3.4, life: 1.2 })
	),

	// Updraft
	'skyquiver:wind-turns': once(
		...meanwhile(
			{
				band: {
					...own('wind'),
					ground: true,
					from: [1.2, 0.1],
					to: [LIFTS * 1.05, LIFTS * 0.8],
					repeat: [3, 1],
					spin: [3, 12],
					color: hot('#ffffff', 1.3),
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
					from: [LIFTS, 0.5],
					to: [LIFTS * 1.1, 0.8],
					rise: [0.1, 1.2],
					repeat: [3, 1],
					spin: [4, 11],
					color: hot(sky.light, 1.3),
					alpha: [0.3, 1]
				}
			},
			clouding(DUST, 18, 0.6, 0.8, 0.5, { shape: { type: 'ring', radius: 1.5 } }),
			swept(20, 1.5, 0.3, 1.4)
		)
	),
	// a funnel, each part of it quicker and wider than what is under it, standing on all the ground it lifts
	'skyquiver:updraft': once(
		...funnel(0, 2.4, LIFTS, 0.9, 10),
		...raised(1.9, ...funnel(0.02, 2.6, 0.8, LIFTS * 1.15, 8)),
		{
			for: 0.9,
			band: {
				...own('wind'),
				ground: true,
				from: 0.3,
				to: LIFTS,
				repeat: [3, 1],
				spin: 9,
				color: hot('#ffffff', 1.3),
				alpha: [
					[0, 1],
					[0.7, 0.9],
					[1, 0]
				]
			}
		},
		shock(sky, LIFTS * 1.05, 0.4),
		reach(hot(sky.light, 1.4), LIFTS, 0.9),
		shaft(sky, 1.5, 6, 0.4),
		cloud(DUST, 9, 1, 3, 0.9),
		{ for: 0.7, ...swept(70, LIFTS * 0.8, 0.44, 7) },
		lit(sky.body, 1, 6, 0.5),
		shakes(0.14, 0.25)
	),

	// what is left of it: thinner, so that whoever stands in it is seen, and an arrow on the ground says which way it helps
	'skyquiver:column': lasts(
		{
			band: {
				...own('wind'),
				ground: true,
				from: 0.4,
				to: LIFTS,
				repeat: [3, 1],
				spin: 5,
				color: hot('#ffffff', 1.25),
				alpha: 0.75,
				fadeIn: 0.3,
				fade: 0.4
			}
		},
		...(['stormveil', 'wind'] as const).map((picture, i): FxPart => ({
			band: {
				...own(picture),
				from: LIFTS * 0.9,
				to: LIFTS * 1.15,
				rise: 3.4,
				bulge: -0.5,
				repeat: [2, 1 + i],
				spin: i ? 7 : 5,
				color: hot('#ffffff', 1.3),
				far: hot(sky.body, 1.4),
				alpha: i ? 0.8 : 0.4,
				...(!i && { erode: 0.3 }),
				fadeIn: 0.3,
				fade: 0.4
			}
		})),
		swept(15, LIFTS * 0.7, 0.34, 5),
		...circling(3, LIFTS * 0.95, 1.5, 0.8, 0.8)
	),
	'skyquiver:column-drops': once(shock(sky, LIFTS, 0.35), ...feathers(PLUMES, 9, 0.9, { high: 1.8, wide: 1.4, speed: 1.6, life: 1.6 })),
	// the wind is with her: it streams past her, the way she looks
	'skyquiver:tailwind': lasts(
		...[-0.55, 0.55].map((side): FxPart => ({
			offset: [side, 1.3, 0],
			band: {
				shape: 'along',
				facing: 'camera',
				...own('wind'),
				from: -1.4,
				to: 1.8,
				width: 0.6,
				scroll: [-2.5, 0],
				ends: [0.5, 0.5],
				color: hot(sky.light, 1.4),
				alpha: 0.8,
				fadeIn: 0.1,
				fade: 0.2
			}
		}))
	),

	// Falcon Step
	'skyquiver:glides': {
		parts: [
			...wings(),
			...raised(0.9, ribbon(sky.light, 1, 0.4), ribbon('#ffffff', 0.3, 0.3)),
			{
				band: {
					shape: 'along',
					...own('wind'),
					ground: true,
					from: -3,
					to: 0.6,
					width: 1.8,
					scroll: [2.5, 0],
					color: hot('#ffffff', 1.3),
					ends: [0.5, 0.1],
					fadeIn: 0.05,
					fade: 0.3
				}
			},
			...before(1, swept(80, 0.6, 0.45, 0.8))
		]
	},
	'skyquiver:alights': once(
		...wings(0.28),
		shock(sky, 1.9, 0.4),
		gust(sky.light, 1, 1.4, 0.4, 9),
		cloud(DUST, 5, 0.7, 2.2, 0.7),
		...feathers(PLUMES, 9, 0.97, { high: 1, speed: 3.6, life: 1.5 })
	),
	'skyquiver:falcon': lasts(
		{
			band: {
				...own('wind'),
				from: 0.75,
				to: 1.08,
				rise: 0.7,
				repeat: [2, 1],
				spin: 9,
				color: hot('#ffffff', 1.3),
				far: hot(sky.body, 1.3),
				fadeIn: 0.15,
				fade: 0.3
			}
		},
		...circling(2, 0.9, 1.2, 1.1, 0.7),
		arrows(true, hot(sky.light, 1.4), 7),
		...onWeapon(gold, 0.4)
	),

	// Arrowfall: what goes up is hers, what comes down is the sun's
	'skyquiver:sky-drawn': once(gather(gold, 2.2, 90, 0.26), kindled(gold, 2.4)),
	'skyquiver:in-hand': inHand(gold, 0.7),
	'skyquiver:wind-lifts': once(
		...meanwhile(
			{
				band: {
					...own('wind'),
					from: [2.4, 0.7],
					to: [2.7, 0.95],
					rise: [0.2, 3],
					repeat: [3, 1],
					spin: [4, 9],
					color: hot(gold.light, 1.2),
					alpha: [0.2, 1]
				}
			},
			swept(30, 1.2, 0.4, 5)
		)
	),
	'skyquiver:at-the-sun': once(
		...raised(2, flare(gold, 4, 0.16)),
		shaft(gold, 1.6, 15, 0.45),
		...raised(2, {
			particles: {
				...own('volley'),
				fallback: 'spark',
				direction: [
					[-0.12, 1, -0.12],
					[0.12, 1, 0.12]
				],
				bursts: [0, 0.05, 0.1].map((at) => ({ at, count: 6 })),
				lifetime: [0.4, 0.55],
				speed: [22, 30],
				billboard: 'stretched',
				stretch: 2.2,
				size: 1.3,
				color: hot(gold.light, 1.5),
				alpha: [
					[0, 1],
					[0.7, 1],
					[1, 0]
				],
				blend: 'alpha'
			}
		}),
		shock(gold, 2.6, 0.4),
		...feathers(PLUMES, 12, 1.01, { high: 1.6, speed: 5, life: 1.8 }),
		lit(gold.body, 1.5, 7, 0.4)
	),
	// the rain: a piece of it `deep` long that walks down the strip. Before it, the grass lies flat and the shadows of the arrows run over it; her quills
	// stand along the edges; behind it, what came down sticks in the ground for a while
	'skyquiver:arrowfall': lasts(
		lane(RAIN.length, RAIN.width * 1.25, {
			...shared('glow', 'soft'),
			color: '#0a1405',
			alpha: 0.5,
			fadeIn: 0.15,
			fade: 0.5
		}),
		lane(RAIN.length, RAIN.width, {
			...own('wind'),
			every: 5,
			scroll: [-0.9, 0],
			color: '#0e1a08',
			alpha: 0.75,
			ends: [0.04, 0.08],
			fadeIn: 0.15,
			fade: 0.5
		}),
		lane(RAIN.length, RAIN.width * 0.85, {
			...own('wind'),
			every: 3.4,
			scroll: [-1.5, 0],
			color: hot('#e8f4c0', 1.2),
			alpha: 0.5,
			ends: [0.06, 0.1],
			fadeIn: 0.2,
			fade: 0.4
		}),
		// (in five squares: where a particle starts is not turned the way the effect is)
		...[0, 1, 2, 3, 4].map((i): FxPart => ({
			offset: [0, 0.06, 1.8 + i * 3.1],
			particles: {
				...own('volley'),
				fallback: 'soft',
				shape: { type: 'box', size: [RAIN.width * 1.5, 0.01, RAIN.width * 1.5] },
				direction: [0, 0, 1],
				billboard: 'flat',
				angle: Math.PI,
				rate: 9,
				lifetime: [0.45, 0.8],
				speed: [3.5, 5.5],
				size: [[0, 1.5, 2.6]],
				color: '#060c03',
				alpha: [
					[0, 0],
					[0.35, 0.85],
					[0.8, 0.8],
					[1, 0]
				],
				blend: 'alpha'
			}
		})),
		...EDGE,
		...FALLEN.map(([x, z, high, lean]): FxPart => ({ at: RAIN.first + z / RAIN.speed, for: 1.7, ...fallen(x, z, high, lean) })),
		// (the light it falls out of)
		{
			path: walks(0),
			band: {
				shape: 'along',
				...shared('glow', 'soft'),
				ground: true,
				from: -RAIN.deep * 0.7,
				to: RAIN.deep * 0.7,
				width: RAIN.width * 2.6,
				color: hot(gold.light, 1.3),
				alpha: 0.45,
				fadeIn: 0.15,
				fade: 0.35
			}
		},
		// the arrows, leaning the way it walks: many thin ones far up in it, fewer that can be told apart, and now and then one close by
		falling({
			rate: 90,
			size: [[0, 0.15, 0.26]],
			stretch: [10, 24],
			alpha: 0.8,
			color: ['#d8c088', hot(gold.light, 1.2)],
			...shared('ember', 'spark')
		}),
		falling({ rate: 62, size: [[0, 0.9, 1.7]], stretch: [2, 3.2], alpha: [0.55, 0.9], color: ['#c8b078', hot('#ffe9b0', 1.3)] }),
		falling({ rate: 12, size: [[0, 1.7, 2.3]], stretch: [2.2, 2.8], alpha: 1, color: hot('#fff2c8', 1.7) }),
		// (where they go in)
		{
			path: walks(0.25),
			particles: {
				...own('burst'),
				shape: { type: 'box', size: [RAIN.width * 2, 0.1, RAIN.deep] },
				rate: 40,
				lifetime: 0.11,
				speed: 0,
				angle: ANY_WAY,
				size: [[0, 0.3, 0.9]],
				color: hot(gold.light, 1.8),
				alpha: 1,
				blend: 'alpha'
			}
		},
		{
			path: walks(0.2),
			...clouding(DUST, 26, 0.7, 1.4, 0.55, { shape: { type: 'box', size: [RAIN.width * 2, 0.1, RAIN.deep] }, direction: [0, 1, 0] })
		},
		{ path: walks(3), light: { color: gold.body, intensity: 0.8, range: 8, fade: 0.4, flicker: 0.15 } },
		...BEDS.map(([far, side, turn]): FxPart => ({
			at: RAIN.first + far / RAIN.speed,
			for: 2,
			offset: [side, 0, far],
			model: { src: 'folk/arrow_bed.glb', turn, scale: 0.46, fadeIn: 0.04, fade: 0.9 }
		}))
	),
	// (what fell last stands a while longer)
	'skyquiver:arrowfall-ends': once(
		...FALLEN.filter(([, z]) => z > 8).map(([x, z, high, lean]): FxPart => ({ for: 0.5 + (z - 8) * 0.1, ...fallen(x, z, high, lean) })),
		...BEDS.filter(([far]) => far > 8).map(([far, side, turn]): FxPart => ({
			for: 0.5 + (far - 8) * 0.1,
			offset: [side, 0, far],
			model: { src: 'folk/arrow_bed.glb', turn, scale: 0.46, fade: 0.8 }
		})),
		...[4, 9, 14].flatMap((far) => placed(0, 0, far, ...feathers(PLUMES, 3, 0.9, { high: 0.8, wide: 1.4, speed: 2, life: 1.6 })))
	),
	'skyquiver:rained-on': once(
		...before(1.1, sparks(gold, { count: 8, speed: 6, size: 0.18, life: 0.35 }), flare(gold, 1.3, 0.1), {
			particles: {
				...mine('cut'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.18,
				speed: 0,
				angle: [1.1, 1.9],
				size: [1.2, 2.2],
				color: cooling(gold),
				blend: 'alpha',
				front: BEFORE
			}
		})
	)
}

export const spells: Spells = {
	stillair: spell(sky.body, undefined, { quiet: true }),
	'rc.stillair': wears(sky.body, 'skyquiver:still', 'skyquiver:still-gone'),
	fanquill: spell(sky.body, 'Ranged_Bow_Release', {
		winds: 'skyquiver:draws',
		cast: 'skyquiver:fanquill',
		on: 'caster',
		flies: 'skyquiver:arrow',
		flat: 1.2,
		hits: 'skyquiver:pierced'
	}),
	updraft: spell(sky.body, 'Ranged_Bow_Release', {
		winds: 'skyquiver:draws',
		waits: 'skyquiver:wind-turns',
		strike: 'skyquiver:updraft',
		zone: 'skyquiver:column',
		over: 'skyquiver:column-drops'
	}),
	'rc.tailwind': wears(sky.body, 'skyquiver:tailwind'),
	'rc.underrain': wears(gold.body),
	falconstep: spell(sky.body, undefined, { rushes: 'skyquiver:glides', lands: 'skyquiver:alights', quiet: true }),
	'rc.falcon': wears(sky.body, 'skyquiver:falcon'),
	arrowfall: spell(gold.body, ULTIMATE, {
		winds: 'skyquiver:sky-drawn',
		hands: 'skyquiver:in-hand',
		stirs: 'skyquiver:wind-lifts',
		cast: 'skyquiver:at-the-sun',
		on: 'caster',
		zone: 'skyquiver:arrowfall',
		over: 'skyquiver:arrowfall-ends',
		hits: 'skyquiver:rained-on',
		ownGround: true
	})
}
