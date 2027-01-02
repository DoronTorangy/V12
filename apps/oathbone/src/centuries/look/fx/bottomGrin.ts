/** Grin, the Spitejaw: yellow bile, ivory teeth, and the fire it bites them out of its own jaw with */
import type { FxBand, FxPart, ParticleDef } from '@v12-engine/client'
import { ahead, goesIn, lane, lasts, meanwhile, once, onWeapon, placed, shakes, spray, through, torn, walled } from './bottomParts'
import { PALETTES } from './colors'
import {
	ANY_WAY,
	arrows,
	BEFORE,
	before,
	cloud,
	clouding,
	cooling,
	fade,
	fireball,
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
	ribbon,
	shock,
	slag,
	sparks
} from './parts'
import { type Effects, RAISE, spell, type Spells, ULTIMATE, wears } from './style'

const bile = PALETTES.spitejaw
/** Brighter, for what has to shine on grass */
const acid: Palette = { deep: '#3c5200', body: '#a8e000', light: '#e6ff4a', heart: '#fdffd0' }
/** What its teeth burn with */
const EMBER: Palette = { ...slag, body: '#ff7a18', light: '#ffb838' }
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

/** A tooth in the air, end over end */
const flying = (size: number): FxPart[] => [
	{
		particles: {
			...mine('tooth'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: 6,
			speed: 0,
			size,
			angle: ANY_WAY,
			rotation: -16,
			color: IVORY,
			alpha: 1,
			blend: 'alpha',
			front: 0.4,
			local: true
		}
	}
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

	// what it spits: a tooth, and the third is a great one with the gum still on it. Lit, they burn
	'spitejaw:shot-leaves': once(flare(acid, 1.3, 0.1), gobs(3, 0.5, 4), spray(acid, 6, 5, 0.26, { shape: 'point', direction: ahead(0.4, 0.5) })),
	'spitejaw:shot': lasts(...flying(0.95), ...torn(acid, 2.6, 0.8), spray(acid, 0, 1.6, 0.26, { bursts: undefined, rate: 22 })),
	'spitejaw:shot-heavy': lasts(...flying(1.7), ...torn(acid, 4, 1.6), spray(acid, 0, 2.6, 0.4, { bursts: undefined, rate: 46 })),
	'spitejaw:shot-lit': lasts(
		...flying(1.05),
		...torn(EMBER, 4, 1.5),
		ribbon('#fff0b8', 0.22, 0.2),
		flames(slag, 0.2, 0, 1, 0.45, { bursts: undefined, rate: 60 })
	),
	'spitejaw:shot-lit-heavy': lasts(
		...flying(1.8),
		...torn(EMBER, 5.4, 2.3),
		ribbon('#fff0b8', 0.34, 0.25),
		flames(slag, 0.3, 0, 1.4, 0.5, { bursts: undefined, rate: 76 }),
		{ light: { color: slag.body, intensity: 0.5, range: 4, fade: 0.15 } }
	),
	'spitejaw:shot-hits': goesIn(flare(acid, 1.5, 0.1), gobs(4, 0.7, 4.5), spray(acid, 9, 6, 0.32, { shape: 'point', direction: ahead(0.9, 1) })),
	'spitejaw:shot-hits-heavy': goesIn(
		flare(acid, 2.8, 0.13),
		...through(acid, 2.6, 1.5, 0.2),
		gobs(9, 1.1, 6.5),
		thrownTeeth(4, 7, 0.5),
		spray(acid, 16, 9, 0.44, { shape: 'point', direction: ahead(0.9, 1) }),
		shakes(0.08, 0.12)
	),

	// Burning Teeth
	// its jaw is a furnace: fire between the teeth, fire run back along its skull, and it drools it
	'spitejaw:burning': lasts(
		...onWeapon(slag, 0.55),
		{ point: 'launch', ...flames(slag, 0.2, 0, 1.15, 0.5, { bursts: undefined, rate: 44, front: BEFORE }) },
		{ point: 'launch', offset: [0, 0.1, -0.35], ...flames(slag, 0.16, 0, 0.8, 0.4, { bursts: undefined, rate: 22, front: BEFORE }) },
		// (its teeth, white hot in it)
		{
			point: 'launch',
			particles: {
				...mine('tooth'),
				shape: { type: 'sphere', radius: 0.26 },
				rate: 26,
				lifetime: 0.22,
				speed: 0,
				size: [[0, 0.3, 0.5]],
				angle: [-0.5, 0.5],
				color: [hot('#fff4d0', 1.9), hot('#ffc860', 1.8)],
				alpha: 1,
				blend: 'alpha',
				front: BEFORE,
				local: true
			}
		},
		{
			point: 'launch',
			particles: {
				...own('drop'),
				shape: { type: 'sphere', radius: 0.15 },
				direction: [0, -1, 0],
				rate: 13,
				lifetime: [0.35, 0.55],
				speed: [0.2, 1],
				gravity: 7,
				billboard: 'stretched',
				stretch: [1.4, 2.6],
				size: [[0, 0.22, 0.42]],
				color: [hot(slag.light, 1.8), hot(slag.body, 1.7)],
				alpha: 1,
				blend: 'alpha'
			}
		},
		{ point: 'launch', ...clouding('#5a4a40', 7, 0.5, 0.9, 0.9, { alpha: [0.55, 0] }) },
		moting(slag, 10, 0.22, { radius: 0.4, high: 1.1, up: 2 }),
		{ light: { color: slag.body, intensity: 0.45, range: 3.5, fade: 0.25, flicker: 0.3 } }
	),
	'spitejaw:lights': once(
		{ point: 'launch', ...flare(slag, 2.2, 0.14) },
		{ point: 'launch', ...flames(slag, 0.3, 14, 1.3, 0.5, { front: BEFORE }) },
		{ point: 'launch', ...sparks(slag, { count: 18, speed: 8, size: 0.22, life: 0.45 }) }
	),
	'spitejaw:scorched': once(
		...before(
			1.1,
			...fireball(1, 0.3),
			flare(EMBER, 2, 0.11),
			...through(EMBER, 2.8, 1.2, 0.2),
			flames(slag, 0.35, 9, 1.1, 0.5),
			sparks(slag, { count: 10, speed: 8, size: 0.22, life: 0.4, way: ahead(0.8, 0.9) }),
			thrownTeeth(2, 5, 0.4)
		)
	),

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
	// its jaw opens for them: a breath drawn in from as far as there are teeth of it in anybody
	'spitejaw:every-tooth': once(
		{
			for: 1.3,
			...fangs(2.1, 1.9, {
				from: [
					[0, 1.2],
					[0.12, 2.3],
					[0.8, 2.2],
					[1, 1]
				],
				to: [
					[0, 1],
					[0.12, 3],
					[0.8, 2.8],
					[1, 0.3]
				],
				rise: [
					[0, 0.3],
					[0.12, 1.7],
					[0.8, 1.6],
					[1, 2.2]
				],
				repeat: [4, 1],
				fade: 0.15
			})
		},
		// (and it shuts on the last of them)
		shuts(1.9, 2.2, 0.35, 1.3),
		...raised(1.4, flare(acid, 4, 0.15)),
		...[0, 0.16, 0.32].map((at): FxPart => ({
			at,
			for: 0.5,
			band: {
				...own('wind'),
				ground: true,
				from: [ALL * 0.8, 0.6],
				to: [ALL, 1.6],
				repeat: [3, 1],
				spin: 2.5,
				color: hot(acid.light, 1.4),
				alpha: [
					[0, 0],
					[0.4, 0.8],
					[1, 1]
				]
			}
		})),
		{ for: 1.5, ...pooled(fade('#1c2400', 0.7), 2.4, { alpha: [1, 0] }) },
		...raised(1, gobs(10, 1, 8)),
		lit(acid.body, 1.4, 9, 0.5),
		shakes(0.3, 0.35)
	),
	'spitejaw:tooth-home': lasts(...flying(1.5), ...torn(acid, 3.4, 1.05), ribbon(acid.light, 0.34, 0.35), {
		offset: [0, -1.1, 0],
		band: {
			shape: 'along',
			...own('tail'),
			ground: true,
			from: -2.2,
			to: 0.4,
			width: 1.1,
			color: hot(acid.body, 1.3),
			alpha: 0.7,
			fadeIn: 0.05,
			fade: 0.2
		}
	}),
	'spitejaw:tooth-bites': once(
		...before(1.1, flare(acid, 1.6, 0.1), spray(acid, 6, 7, 0.34, { shape: 'point', direction: ahead(0.7, 0.8) })),
		...placed(0, 1.1, 0, ...through(acid, 1.8, 0.8, 0.16))
	),
	// back in its jaw, with a click
	'spitejaw:tooth-in': once(...before(1.5, flare(acid, 1.1, 0.09)), {
		for: 0.2,
		band: { ...own('shockwave'), ground: true, from: [0.9, 0.3], to: [1.2, 0.5], color: hot(acid.light, 1.5), alpha: [0.9, 0] }
	}),
	// torn out of them, all at once
	'spitejaw:bitten': once(
		...before(1.1, flare(acid, 3.6, 0.15), gobs(10, 1.3, 7), spray(acid, 18, 9, 0.44), {
			particles: {
				...mine('cut'),
				bursts: [{ at: 0, count: 3 }],
				lifetime: 0.24,
				speed: 0,
				angle: ANY_WAY,
				size: [2.4, 4.6],
				color: cooling(acid),
				blend: 'alpha'
			}
		}),
		{
			for: 1.1,
			...pooled(fade(acid.body, 0.6), 1.15, {
				alpha: [
					[0, 0],
					[0.1, 1],
					[0.6, 0.8],
					[1, 0]
				]
			})
		},
		lit(acid.body, 1.1, 6, 0.35),
		shakes(0.25, 0.22)
	)
}

export const spells: Spells = {
	// (and the teeth on their way home, which are its own as well)
	sourspit: spell(bile.body, undefined, {
		flies: 'spitejaw:tooth-home',
		flat: 1.15,
		offBody: true,
		hits: 'spitejaw:tooth-bites',
		strike: 'spitejaw:tooth-in',
		quiet: true
	}),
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
