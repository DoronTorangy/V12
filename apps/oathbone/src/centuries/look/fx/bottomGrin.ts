/** Grin, the Spitejaw: yellow bile, ivory teeth, and the fire it bites them out of its own jaw with */
import type { FxBand, FxPart, Gradient, ParticleDef } from '@v12-engine/client'
import { ahead, lane, lasts, meanwhile, once, shakes, spray, walled } from './bottomParts'
import { PALETTES } from './colors'
import {
	after,
	ANY_WAY,
	arrows,
	BEFORE,
	before,
	burningUp,
	cloud,
	clouding,
	cooling,
	fade,
	flames,
	flare,
	footed,
	gather,
	hot,
	impact,
	inHand,
	kindled,
	lit,
	mine,
	moting,
	own,
	type Palette,
	pooled,
	raised,
	reach,
	ribbon,
	shaft,
	shock,
	slag,
	sparks,
	stamp
} from './parts'
import { type Effects, RAISE, spell, type Spells, ULTIMATE, wears } from './style'

const bile = PALETTES.spitejaw
/** Brighter, for what has to shine on grass */
const acid: Palette = { deep: '#3c5200', body: '#a8e000', light: '#e6ff4a', heart: '#fdffd0' }
const IVORY = hot('#fff2cc', 1.45)
/** How far each reaches (`heroes/grin.ts`) */
const SPAT = { length: 8, width: 0.8 }
const ALL = 10

const blot = mine('gob')
/** Gobs of it that fly off and burst */
const gobs = (count: number, size: number, speed: number, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		...blot,
		shape: { type: 'hemisphere', radius: 0.3 },
		bursts: [{ at: 0, count }],
		lifetime: [0.35, 0.75],
		speed: [speed * 0.3, speed],
		gravity: 9,
		size: [
			[0, size * 0.35],
			[0.2, size * 0.6, size],
			[0.75, size * 0.5, size * 0.8],
			[1, 0]
		],
		angle: ANY_WAY,
		rotation: [-2, 2],
		color: [
			[0, hot(acid.heart, 1.4)],
			[0.3, hot(acid.light, 1.4), hot(acid.body, 1.3)],
			[1, hot(acid.body, 1)]
		],
		alpha: [
			[0, 1],
			[0.6, 0.95],
			[1, 0]
		],
		blend: 'alpha',
		...more
	}
})
/** Teeth thrown off something, tumbling */
const thrownTeeth = (count: number, speed: number, size: number, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		...mine('tooth'),
		shape: { type: 'hemisphere', radius: 0.4 },
		bursts: [{ at: 0, count }],
		lifetime: [0.5, 0.95],
		speed: [speed * 0.4, speed],
		gravity: 11,
		size: [
			[0, size * 0.7, size],
			[0.8, size * 0.7, size],
			[1, 0]
		],
		angle: ANY_WAY,
		rotation: [-12, 12],
		color: IVORY,
		alpha: 1,
		blend: 'alpha',
		...more
	}
})
/** One tooth stuck in somebody: so far round them, so high, turned the way it went in */
const stuck = (round: number, high: number, size: number): FxPart => ({
	offset: [Math.sin(round) * 0.62, high, Math.cos(round) * 0.62],
	particles: {
		...mine('tooth'),
		rate: 10,
		bursts: [{ at: 0, count: 1 }],
		lifetime: 0.16,
		speed: 0,
		angle: Math.PI + Math.sin(round) * 1.2,
		size,
		color: IVORY,
		alpha: 1,
		blend: 'alpha',
		front: BEFORE,
		local: true
	}
})
/** A ring of fangs that stands up round a place */
const fangs = (radius: number, high: number, more: Partial<FxBand> = {}): FxPart => ({
	band: {
		...mine('teeth'),
		from: radius,
		to: radius * 0.82,
		rise: high,
		repeat: [Math.max(1, Math.round(radius * 1.6)), 1],
		color: IVORY,
		far: '#ffffff',
		...more
	}
})
/** They shut: out and low, then up and in over whoever is there */
const shuts = (radius: number, high: number, time: number, at = 0): FxPart => ({
	at,
	for: time,
	...fangs(radius, high, {
		from: [
			[0, radius * 1.7],
			[0.22, radius],
			[1, radius * 0.95]
		],
		to: [
			[0, radius * 2.3],
			[0.22, radius * 0.35],
			[1, radius * 0.3]
		],
		rise: [
			[0, high * 0.15],
			[0.22, high],
			[1, high * 0.9]
		],
		fade: 0.15
	})
})
const souring: Gradient = [
	[0, hot(acid.heart, 1.6)],
	[0.3, hot(acid.light, 1.5)],
	[1, hot(acid.body, 1.1)]
]

export const effects: Effects = {
	// Sourspit: teeth left in whoever it hits
	'spitejaw:toothed': lasts(
		stuck(0.5, 1.35, 0.75),
		stuck(2.3, 1, 0.62),
		stuck(4.3, 1.6, 0.68),
		stuck(5.5, 0.85, 0.6),
		{
			offset: [0, 0.9, 0],
			particles: {
				...own('drop'),
				shape: { type: 'cylinder', radius: 0.6, height: 0.8 },
				rate: 7,
				lifetime: [0.45, 0.7],
				speed: [0.1, 0.5],
				gravity: 6,
				billboard: 'stretched',
				stretch: [1.2, 2],
				size: [0.4, 0.2],
				color: hot(acid.light, 1.6),
				alpha: 1,
				blend: 'alpha',
				front: BEFORE
			}
		},
		footed('pool', fade(acid.body, 0.4), 0.85, { spin: 0.2 })
	),

	// Burning Teeth
	'spitejaw:burning': lasts(
		{ point: 'launch', ...flames(slag, 0.16, 0, 0.8, 0.42, { bursts: undefined, rate: 26, front: BEFORE }) },
		fangs(1, 0.42, { spin: 0.7, color: hot('#ffd070', 1.6), far: hot(slag.body, 1.6), fadeIn: 0.15, fade: 0.2 }),
		{
			band: {
				...burningUp(slag),
				from: 0.92,
				to: 1,
				rise: 0.6,
				repeat: [4, 1],
				alpha: 0.85,
				fadeIn: 0.15,
				fade: 0.25
			}
		},
		moting(slag, 9, 0.22, { radius: 0.7, up: 1.8 })
	),
	'spitejaw:lights': once(
		...before(1.3, flare(slag, 1.9, 0.14), sparks(slag, { count: 12, speed: 6, size: 0.2, life: 0.4 })),
		shock(slag, 1.5, 0.35)
	),
	'spitejaw:scorched': once(...before(1, flare(slag, 1.3, 0.1), flames(slag, 0.35, 6, 0.9, 0.45), thrownTeeth(2, 5, 0.4))),

	// Bile
	'spitejaw:retches': once(
		gather(acid, 1, 50, 0.2),
		kindled(acid, 1.5),
		...meanwhile({ ...gobs(0, 0.4, 1, { bursts: undefined, rate: 22, front: BEFORE }) })
	),
	'spitejaw:gob': lasts(
		{
			particles: {
				...blot,
				rate: 46,
				lifetime: 0.14,
				speed: 0,
				angle: ANY_WAY,
				size: [[0, 1.5, 2.1]],
				color: [hot(acid.light, 1.5), hot(acid.body, 1.4)],
				alpha: 1,
				blend: 'alpha',
				local: true
			}
		},
		{
			band: {
				shape: 'along',
				facing: 'camera',
				...own('tail'),
				from: -3.4,
				to: 0.6,
				width: 1.7,
				color: hot(acid.light, 1.4),
				far: hot(acid.body, 1.3),
				fadeIn: 0.05,
				fade: 0.15
			}
		},
		spray(acid, 0, 3.4, 0.45, { bursts: undefined, rate: 90, shape: { type: 'sphere', radius: 0.5 } }),
		{ light: { color: acid.body, intensity: 0.4, range: 3.5, fade: 0.2 } }
	),
	'spitejaw:splashed': once(
		...impact(acid, 1),
		...before(1, gobs(6, 1.1, 5), spray(acid, 14, 7, 0.42, { shape: 'point', direction: ahead(0.8, 1) })),
		shakes(0.06, 0.12)
	),
	// as long and as wide as it slows, from its mouth on
	'spitejaw:bile': lasts(
		lane(SPAT.length, SPAT.width, {
			...mine('spill'),
			width: SPAT.width * 2.3,
			repeat: [4, 1],
			ends: 0.03,
			color: '#1c2800',
			alpha: 0.95,
			fadeIn: 0.2,
			fade: 0.8
		}),
		lane(SPAT.length, SPAT.width, {
			...mine('spill'),
			width: SPAT.width * 1.95,
			to: [SPAT.length, SPAT.length],
			repeat: [4, 1],
			ends: 0.03,
			color: hot(acid.body, 1.15),
			far: hot(acid.body, 1.15),
			alpha: 0.92,
			fadeIn: 0.25,
			fade: 0.7
		}),
		lane(SPAT.length, SPAT.width * 0.62, {
			...mine('spill'),
			repeat: [3, 1],
			scroll: [0.06, 0],
			ends: 0.06,
			color: hot(acid.light, 1.35),
			alpha: 0.65,
			fadeIn: 0.35,
			fade: 0.5
		}),
		...[0, 1, 2, 3].map((i): FxPart => ({
			offset: [0, 0.1, 1 + i * 2],
			particles: {
				texture: 'bubble',
				shape: { type: 'box', size: [1.2, 0.02, 1.9] },
				rate: 4,
				lifetime: [0.35, 0.7],
				speed: 0.15,
				size: [
					[0, 0.1],
					[0.85, 0.4, 0.75],
					[1, 0]
				],
				color: hot(acid.light, 1.6),
				alpha: 1,
				blend: 'alpha'
			}
		})),
		...[1, 3].map((i): FxPart => ({
			...clouding('#b8d048', 3, 0.9, 0.3, 1.3, { shape: { type: 'box', size: [1.2, 0.2, 3.6] }, lit: false, alpha: [0.35, 0] }),
			offset: [0, 0.4, i * 2]
		}))
	),
	'spitejaw:biled': lasts(arrows(false, hot(acid.light, 1.4), 5), footed('pool', fade(acid.body, 0.85), 1, { spin: 0.4 }), {
		offset: [0, 0.2, 0],
		particles: {
			...own('drop'),
			shape: { type: 'cylinder', radius: 0.65, height: 1 },
			direction: [0, -1, 0],
			rate: 14,
			lifetime: [0.35, 0.6],
			speed: [0.4, 1.2],
			gravity: 3,
			billboard: 'stretched',
			stretch: [1.4, 2.4],
			size: [0.45, 0.25],
			color: hot(acid.light, 1.6),
			alpha: 1,
			blend: 'alpha',
			front: BEFORE
		}
	}),

	// On All Fours
	'spitejaw:drops': once(
		cloud('#a8987c', 7, 0.9, 3.4, 0.8),
		shock(acid, 2, 0.4, { solid: true }),
		...raised(0.4, gobs(5, 0.7, 4)),
		...[-0.5, 0, 0.5].map((turn): FxPart => ({
			for: 1.2,
			band: {
				shape: 'along',
				...mine('claws'),
				ground: true,
				turn: Math.PI + turn,
				from: 0.4,
				to: [0.8, 2],
				width: 1.1,
				color: '#2a2010c0',
				fade: 0.5
			}
		}))
	),
	'spitejaw:allfours': lasts(
		...walled(2.6, 0.5, 0.9, { ...own('wind'), repeat: [1, 1], scroll: [3, 0], color: hot(acid.light, 1.4) }),
		...raised(0.5, ribbon(acid.body, 1, 0.45, 0.7), ribbon(acid.heart, 0.3, 0.35)),
		{
			band: { ...own('wind'), from: 0.8, to: 1.1, rise: 0.5, repeat: [2, 1], spin: 8, color: hot(acid.light, 1.5), fadeIn: 0.1, fade: 0.2 }
		},
		arrows(true, hot(acid.light, 1.4), 7),
		{ ...clouding('#a8987c', 18, 0.6, 0.8, 0.6), offset: [0, 0.15, 0] },
		spray(acid, 0, 2.5, 0.36, { bursts: undefined, rate: 16 })
	),

	// Every Last Tooth
	'spitejaw:gapes': once(
		...meanwhile(
			pooled(fade('#1c2400', 0.75), 2.6, { alpha: [0, 1] }),
			{
				...fangs(2.4, 1.6, { from: [1.2, 2.5], to: [1.3, 3.1], rise: [0.2, 1.7], repeat: [5, 1], spin: 1 })
			},
			moting(acid, 30, 0.3, { radius: 2, high: 0.4, up: 3 })
		),
		gather(acid, 2, 80, 0.26)
	),
	'spitejaw:in-hand': inHand(acid, 0.7),
	// its own jaw snaps shut, and the sound of it goes out as far as there are teeth of it in anybody
	'spitejaw:every-tooth': once(
		shuts(2.5, 2.4, 0.5),
		...after(
			0.1,
			...raised(1.4, flare(acid, 5, 0.16)),
			{
				for: 0.5,
				band: {
					...mine('teeth'),
					from: [
						[0, 1],
						[1, ALL - 0.5]
					],
					to: [
						[0, 1.3],
						[1, ALL]
					],
					rise: [
						[0, 1.2],
						[0.7, 1],
						[1, 0]
					],
					repeat: [18, 1],
					color: hot('#f4ffb0', 1.5),
					far: '#ffffff',
					alpha: [
						[0, 1],
						[0.7, 0.9],
						[1, 0]
					]
				}
			},
			shock(acid, ALL, 0.6, { broad: 0.2 }),
			shock(acid, 4.5, 0.45),
			reach(hot(acid.light, 1.5), ALL, 0.7),
			stamp('sigil_mask', souring, 2.8, 1),
			...raised(1, thrownTeeth(16, 10, 0.6), gobs(10, 1, 8)),
			shaft(acid, 1.6, 6, 0.4),
			cloud('#8a9a50', 8, 1.2, 4.5, 1),
			lit(acid.body, 1.4, 9, 0.5),
			shakes(0.35, 0.4)
		)
	),
	// (and there they go off, every one of them at once)
	'spitejaw:bitten': once(
		shuts(1.1, 2.3, 0.45),
		...after(
			0.1,
			...impact(acid, 1.9),
			...before(
				1.1,
				flare(acid, 4, 0.17),
				gobs(12, 1.4, 7),
				thrownTeeth(16, 10, 0.75),
				sparks(slag, { count: 18, speed: 11, size: 0.26, life: 0.5 }),
				{
					particles: {
						...mine('cut'),
						bursts: [{ at: 0, count: 3 }],
						lifetime: 0.24,
						speed: 0,
						angle: ANY_WAY,
						size: [2.6, 5],
						color: cooling(acid),
						blend: 'alpha'
					}
				}
			),
			shock(acid, 2.6, 0.45, { solid: true }),
			{
				for: 1.6,
				...pooled(fade(acid.body, 0.9), 1.6, {
					alpha: [
						[0, 0],
						[0.1, 1],
						[0.6, 0.8],
						[1, 0]
					]
				})
			},
			lit(acid.body, 1.2, 6, 0.4),
			shakes(0.25, 0.25)
		)
	)
}

export const spells: Spells = {
	sourspit: spell(bile.body, undefined, { quiet: true }),
	'rc.tooth': { ...wears(acid.body, 'spitejaw:toothed'), counter: { max: 6 } },
	burningteeth: spell(slag.body, undefined, { cast: 'spitejaw:lights', on: 'caster', hits: 'spitejaw:scorched', quiet: true }),
	'rc.burningteeth': wears(slag.body, 'spitejaw:burning'),
	bile: spell(acid.body, RAISE, {
		winds: 'spitejaw:retches',
		flies: 'spitejaw:gob',
		flat: 0.9,
		hits: 'spitejaw:splashed',
		zone: 'spitejaw:bile'
	}),
	'rc.biled': wears(acid.body, 'spitejaw:biled'),
	onallfours: spell(acid.body, undefined, { cast: 'spitejaw:drops', on: 'caster', quiet: true }),
	'rc.allfours': wears(acid.body, 'spitejaw:allfours'),
	everylasttooth: spell(
		acid.body,
		ULTIMATE,
		{ stirs: 'spitejaw:gapes', hands: 'spitejaw:in-hand', cast: 'spitejaw:every-tooth', on: 'caster', hits: 'spitejaw:bitten' },
		{ quiet: true }
	)
}
