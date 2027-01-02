/** Cobb, the Slagbarrel: two barrels of fired clay, what comes out of them, and slag off the ladle */
import type { FxBand, FxDef, FxPart, Gradient } from '@v12-engine/client'
import { ahead, goesIn, lane, lasts, meanwhile, once, onWeapon, placed, prints, shakes, stays, through, torn } from './bottomParts'
import { PALETTES } from './colors'
import {
	ANY_WAY,
	BEFORE,
	before,
	BREAST,
	cloud,
	clouding,
	cracked,
	fade,
	fireball,
	flames,
	flare,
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
	raised,
	ribbon,
	shared,
	shards,
	shock,
	sparks,
	stained
} from './parts'
import { type Effects, spell, type Spells, THROW, ULTIMATE, wears } from './style'

const slag = PALETTES.slagbarrel
const SMOKE: Gradient = [
	[0, '#8a7468'],
	[1, '#3a3230']
]
const CLAY = ['#b8623a', '#7a3a24', '#e09a5a']
/** How far each reaches (`heroes/cobb.ts`): the fan, the near part of it that hurts more, the pool */
const FAN = { length: 4.5, near: 2.2, angle: 1 }
const POOL = 2.1

const burning: Gradient = [
	[0, hot('#fff4d0', 2)],
	[0.25, hot('#ffc858', 1.8)],
	[0.6, hot('#ff5a14', 1.6)],
	[1, '#8a1c08']
]
/** Fire thrown out of the muzzle over a fan of the ground, as far as it says */
const blown = (length: number, time: number, high: number, more: Partial<FxBand> = {}): FxPart => ({
	offset: [0, high, 0],
	for: time,
	band: {
		...mine('blastfan'),
		...(high < 0.2 && { ground: true }),
		from: [
			[0, 0.3],
			[0.3, 0.5],
			[1, length * 0.4]
		],
		to: [
			[0, length * 0.45],
			[0.22, length],
			[1, length]
		],
		arc: FAN.angle,
		ends: 0.05,
		repeat: [1, 1],
		color: burning,
		far: [
			[0, hot('#ffd870', 1.8)],
			[0.4, hot('#ff6a1c', 1.6)],
			[1, '#a02808']
		],
		erode: [
			[0, 0],
			[0.3, 0.08],
			[1, 1]
		],
		...more
	}
})
/** Lumps of hot clay that fly off ahead */
const shot = (count: number, speed: number, size: number, life: number): FxPart => ({
	particles: {
		...shared('ember', 'spark'),
		shape: { type: 'box', size: [0.3, 0.2, 0.3] },
		direction: ahead(0.5, 0.12),
		bursts: [{ at: 0, count }],
		lifetime: [life * 0.6, life],
		speed: [speed * 0.7, speed],
		drag: 0.3,
		gravity: 1.5,
		billboard: 'stretched',
		stretch: [4, 8],
		size: [
			[0, size],
			[1, size * 0.3]
		],
		color: [
			[0, hot(slag.heart, 1.8)],
			[0.4, hot(slag.light, 1.7)],
			[1, hot(slag.body, 1.4)]
		],
		alpha: 1,
		blend: 'alpha'
	}
})
/** The pellet itself: a hot lump and the line it draws */
const pellet: FxDef = lasts(
	{
		particles: {
			...shared('flare', 'flare'),
			rate: 34,
			lifetime: 0.08,
			speed: 0,
			size: [[0, 0.5, 0.75]],
			angle: ANY_WAY,
			color: hot(slag.heart, 1.8),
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
			from: -2,
			to: 0.25,
			width: 0.46,
			color: hot(slag.light, 1.7),
			fadeIn: 0.04,
			fade: 0.1
		}
	},
	ribbon(slag.body, 0.16, 0.22)
)
/** Where the lumps of a poured puddle lie, in shares of how far it burns (to the side, ahead, how large, how turned): together they fill that, and no more */
const LUMPS = [
	[0, 0.05, 1.75, 0.3],
	[0.05, -0.05, 1.7, 1.9],
	[-0.05, 0, 1.7, 3.6],
	[-0.5, 0.36, 0.95, 2.2],
	[0.55, 0.22, 0.85, 4.1],
	[0.35, -0.55, 0.9, 5.4],
	[-0.5, -0.38, 0.9, 1.2],
	[0.1, 0.62, 0.8, 5]
] as const
const BOOT = { shape: 'along', ground: true, ...own('pool'), from: -0.3, to: 0.3, width: 0.34 } as const
const TONGUE = { shape: 'along', ground: true } as const
/** The puddle in one colour, its lumps so large */
const puddle = (color: FxBand['color'], size: number, alpha: number): FxPart[] =>
	LUMPS.map(([x, z, large, turn], i): FxPart => {
		const half = (large * POOL * size) / 2
		return {
			offset: [x * POOL, 0, z * POOL],
			band: { ...TONGUE, ...mine('gob'), from: -half, to: half, width: half * 2, turn, color, alpha, fadeIn: 0.08 + i * 0.03, fade: 0.5 }
		}
	})
/** The tongue of it that lies back the way the ladle came, for as long as the puddle does */
const tongue = (color: FxBand['color'], size: number, alpha: number): FxPart[] =>
	(
		[
			[0, -1.05, 1, 0.5],
			[0.12, -0.72, 1.15, 2],
			[-0.08, -1.36, 0.55, 3.9]
		] as const
	).map(([x, z, large, turn]): FxPart => {
		const half = (large * POOL * 0.62 * size) / 2
		return {
			for: 3.9,
			offset: [x * POOL, 0, z * POOL],
			band: { ...TONGUE, ...mine('gob'), from: -half * 1.25, to: half * 1.25, width: half * 2, turn, color, alpha, fadeIn: 0.06, fade: 0.5 }
		}
	})
/** Hotter than his slag as it lies: what the keg throws */
const LAVA: Palette = { ...slag, body: '#ff8a1c', light: '#ffc040' }
/** What slag thrown flat leaves on the ground under its whole way, as fast as it flies: burning, then black */
const FLIES = 6.4
const streak: FxPart = stays(
	once(
		...(
			[
				[0.62, 2, '#1a0a06', 0.9],
				[0.44, 1.3, LAVA.body, 1],
				[0.2, 0.9, '#fff0b0', 1]
			] as const
		).map(([wide, time, color, alpha], i): FxPart => ({
			for: time,
			offset: [0, -1.2, 0],
			...lane(FLIES, wide, {
				...mine('spill'),
				every: 2.6,
				to: [
					[0, 0.6],
					[0.25 / time, FLIES],
					[1, FLIES]
				],
				width: [
					[0, wide * 2],
					[0.3, wide * 2],
					[1, wide * (i ? 0.5 : 1.8)]
				],
				ends: [0.1, 0.3],
				color: i ? hot(color, 1.7) : color,
				alpha: [
					[0, alpha],
					[0.55, alpha * 0.9],
					[1, 0]
				]
			})
		}))
	)
)
const streaks: FxPart[] = [streak, { offset: [0, -1.1, 0], ...flames(slag, 0.2, 0, 0.8, 0.8, { bursts: undefined, rate: 44 }) }]
/** A lump of the keg's: wide, ragged and dripping */
const molten: FxPart[] = [
	...torn(LAVA, 2.6, 1.5),
	{
		particles: {
			...shared('glow', 'soft'),
			rate: 40,
			lifetime: 0.12,
			speed: 0,
			size: [[0, 0.9, 1.4]],
			angle: ANY_WAY,
			color: [hot('#fff0b0', 1.9), hot(slag.light, 1.8)],
			alpha: 1,
			blend: 'alpha',
			local: true
		}
	},
	{
		particles: {
			...own('drop'),
			shape: { type: 'sphere', radius: 0.25 },
			rate: 46,
			lifetime: [0.25, 0.5],
			speed: [0.5, 2.5],
			gravity: 11,
			billboard: 'stretched',
			stretch: [1.2, 2.2],
			size: [[0, 0.2, 0.42]],
			color: [hot(slag.light, 1.8), hot(slag.body, 1.6)],
			alpha: 1,
			blend: 'alpha'
		}
	}
]
/** One turn of a loaded barrel: a clay shell that goes round him, hot at its foot */
const shell = (phase: number): FxPart => ({
	orbit: { radius: 0.95, turns: 0.9, phase, height: 1.5 },
	model: { src: 'folk/keg_shot.glb', turn: 0.4, scale: 0.55, spin: 5, fadeIn: 0.1, fade: 0.15 }
})

export const effects: Effects = {
	// Two Barrels: each of the spray
	'slagbarrel:pellet': pellet,
	// the straight one is the heaviest of the five, and the last shell he has goes off like two
	'slagbarrel:shot-leaves': once(
		...fireball(0.9, 0.22),
		flare(slag, 2, 0.1),
		shot(10, 15, 0.24, 0.22),
		cloud(SMOKE, 4, 0.7, 2.6, 0.8, { shape: 'point', direction: ahead(0.4, 0.35) }),
		lit(slag.body, 1, 5, 0.15)
	),
	'slagbarrel:shot': lasts(...torn(slag, 2.8, 0.85), ribbon(slag.heart, 0.2, 0.16)),
	'slagbarrel:shot-heavy': lasts(...torn(slag, 4, 1.5), { ...clouding(SMOKE, 40, 0.5, 0.4, 0.5) }, ribbon(slag.heart, 0.34, 0.2)),
	'slagbarrel:shot-hits': goesIn(
		...fireball(0.8, 0.24),
		flare(slag, 1.9, 0.1),
		sparks(slag, { count: 12, speed: 9, size: 0.24, life: 0.4, way: ahead(0.9, 0.9) }),
		...shards(CLAY, 3, 0.26, { high: 0, speed: 5 })
	),
	'slagbarrel:shot-hits-heavy': goesIn(
		...fireball(1.5, 0.32),
		flare(slag, 3.2, 0.13),
		...through(slag, 2.6, 1.6, 0.2),
		sparks(slag, { count: 22, speed: 12, size: 0.3, life: 0.5, way: ahead(0.9, 0.9) }),
		...shards(CLAY, 7, 0.34, { high: 0, speed: 7 }),
		lit(slag.body, 1, 5, 0.18),
		shakes(0.1, 0.13)
	),
	'slagbarrel:pellet-in': once(flare(slag, 0.9, 0.1), sparks(slag, { count: 5, speed: 5, size: 0.16, life: 0.3 })),
	'slagbarrel:peppered': once(
		...before(1.1, flare(slag, 1.2, 0.1), sparks(slag, { count: 8, speed: 7, size: 0.18, life: 0.35 })),
		cloud('#8a7468', 1, 0.6, 1, 0.4)
	),
	// (empty: they smoke, and the next two go round until they are in)
	'slagbarrel:loading': lasts(
		shell(0),
		shell(0.5),
		{
			band: {
				...own('goldseams'),
				ground: true,
				from: 0.8,
				to: 1.05,
				arc: 4.2,
				ends: [0.6, 0.02],
				repeat: [3, 1],
				spin: 5.5,
				color: hot(slag.light, 1.5),
				fadeIn: 0.1,
				fade: 0.15
			}
		},
		{ point: 'launch', ...clouding(SMOKE, 9, 0.5, 0.5, 0.9) }
	),
	'slagbarrel:loaded': once(
		...before(1.2, flare(slag, 1.9, 0.13), sparks(slag, { count: 10, speed: 5, size: 0.18, life: 0.35 })),
		shock(slag, 1.3, 0.3)
	),

	// Both At Once
	'slagbarrel:both-drawn': once(gather(slag, 1, 70, 0.2), kindled(slag, 1.7)),
	// (where he stood, and not where it throws him)
	'slagbarrel:both': once(
		stays(
			once(
				blown(FAN.length, 0.5, 0.06),
				blown(FAN.length * 0.94, 0.36, BREAST * 0.62, { arc: FAN.angle * 0.9 }),
				// (up close it is white hot)
				{
					for: 0.34,
					band: {
						...mine('blastfan'),
						ground: true,
						from: 0.2,
						to: [
							[0, FAN.near * 0.5],
							[0.2, FAN.near],
							[1, FAN.near]
						],
						arc: FAN.angle,
						color: hot('#fff0c0', 2),
						far: hot('#ffb040', 1.8),
						erode: [
							[0, 0],
							[0.4, 0.1],
							[1, 1]
						]
					}
				},
				...placed(0, BREAST * 0.75, 0.8, flare(slag, 3.2, 0.1), ...fireball(1.5, 0.4), shot(36, 19, 0.3, 0.26)),
				{
					...cloud(SMOKE, 9, 0.9, 5.5, 0.9, { shape: { type: 'box', size: [0.5, 0.2, 0.5] }, direction: ahead(0.45, 0.3) }),
					offset: [0, 0.8, 1]
				},
				// what it leaves: the same fan, burnt
				{
					for: 2.6,
					band: { ...mine('blastfan'), ground: true, from: 0.15, to: FAN.length, arc: FAN.angle, color: '#1a0e0a90', fadeIn: 0.1, fade: 1.2 }
				},
				lit(slag.body, 2, 8, 0.35),
				shakes(0.3, 0.22)
			)
		)
	),
	'slagbarrel:torn': once(...impact(slag, 1.5), ...before(1.1, ...fireball(1.3, 0.35)), ...shards(CLAY, 9, 0.34, { high: 1.1, speed: 6 }), {
		for: 0.35,
		offset: [0, 0.9, 0],
		band: { shape: 'along', facing: 'camera', ...mine('thrust'), from: [-0.6, 0.6], to: [0.8, 2.8], width: [1.8, 0.5], color: burning, alpha: [1, 0] }
	}),
	// he is thrown back by it
	'slagbarrel:recoils': {
		parts: [
			...raised(0.7, ribbon('#c8a890', 0.9, 0.3)),
			{ ...clouding(SMOKE, 34, 0.7, 0.8, 0.6), offset: [0, 0.3, 0] },
			{ band: { shape: 'along', ...own('furrow'), ground: true, from: -2, to: 0.2, width: 0.9, color: '#ffffffb0', ends: [0.5, 0.1], fade: 0.8 } }
		]
	},
	'slagbarrel:digs-in': once(cloud('#b09a7c', 5, 0.7, 2.2, 0.7), shock(slag, 1.3, 0.3, { solid: true })),

	// Slag Ladle
	'slagbarrel:ladle': once(
		gather(slag, 1.1, 60, 0.2),
		kindled(slag, 1.6),
		...meanwhile({ ...flames(slag, 0.25, 0, 0.7, 0.4, { bursts: undefined, rate: 26 }) })
	),
	// it comes over in one throw, long and thin behind and heavy ahead
	'slagbarrel:pours': once(
		...tongue('#2c0e08', 1.15, 0.97),
		...tongue(hot(slag.body, 1.5), 0.95, 0.95),
		...tongue(hot('#ffb030', 1.7), 0.5, 0.8),
		...raised(0.3, ...fireball(2, 0.5)),
		{
			for: 0.45,
			band: {
				...TONGUE,
				...own('tail'),
				from: [
					[0, -POOL * 2.2],
					[1, -POOL * 0.6]
				],
				to: [
					[0, -POOL],
					[0.25, POOL * 0.9],
					[1, POOL]
				],
				width: [1.1, 1.8],
				color: burning,
				alpha: [
					[0, 1],
					[0.5, 1],
					[1, 0]
				]
			}
		},
		{
			particles: {
				...own('drop'),
				shape: { type: 'hemisphere', radius: 0.7 },
				direction: ahead(0.9, 0.9),
				bursts: [{ at: 0, count: 30 }],
				lifetime: [0.35, 0.75],
				speed: [2, 7.5],
				gravity: 13,
				billboard: 'stretched',
				stretch: [1.2, 2.4],
				size: [[0, 0.25, 0.6]],
				color: [hot(slag.light, 1.7), hot(slag.body, 1.5)],
				alpha: 1,
				blend: 'alpha'
			}
		},
		lit(slag.body, 1.5, 7, 0.4),
		shakes(0.1, 0.2)
	),
	// uneven: lumps of it run into each other, and a tongue of it lies back the way the ladle came
	'slagbarrel:slag': lasts(
		...puddle('#2c0e08', 1.12, 0.97),
		...puddle(hot(slag.body, 1.5), 0.96, 0.95),
		...puddle(hot('#ffb030', 1.7), 0.6, 0.8),
		{
			band: {
				shape: 'along',
				...own('molten'),
				ground: true,
				from: -POOL * 0.85,
				to: POOL * 0.85,
				width: POOL * 1.7,
				turn: 0.7,
				color: hot('#fff0a0', 2),
				fadeIn: 0.25,
				fade: 0.4
			}
		},
		// (it burns in tongues here and there, not all the way round)
		...LUMPS.map(([x, z, size], i): FxPart => ({
			...flames(slag, size * 0.55, 0, 0.75 + (i % 3) * 0.25, 0.7, { bursts: undefined, rate: 5 + (i % 2) * 4 }),
			offset: [x * POOL, 0.05, z * POOL]
		})),
		// (it blisters)
		{
			offset: [0, 0.08, 0],
			particles: {
				texture: 'bubble',
				shape: { type: 'cylinder', radius: POOL * 0.7, height: 0.05 },
				rate: 12,
				lifetime: [0.3, 0.6],
				speed: 0.2,
				size: [
					[0, 0.1],
					[0.85, 0.35, 0.8],
					[1, 0]
				],
				color: hot('#ffd060', 1.7),
				alpha: 1,
				blend: 'alpha'
			}
		},
		clouding(SMOKE, 6, 0.8, 0.5, 1.2, { shape: { type: 'cylinder', radius: POOL * 0.7, height: 0.2 }, alpha: [0.4, 0] }),
		moting(slag, 10, 0.24, { radius: POOL * 0.8, high: 0.3, up: 2.2 }),
		{ offset: [0, 0.6, 0], light: { color: slag.body, intensity: 0.7, range: 5, fade: 0.5, flicker: 0.25 } }
	),
	'slagbarrel:cools': once(
		...puddle('#140c0a', 1, 0.75).map((part): FxPart => ({ ...part, for: 1.2 })),
		stained('#140c0ac0', POOL * 0.9, 3),
		cloud(SMOKE, 6, 0.9, 0.9, 1.4)
	),
	'slagbarrel:scalded': once(...before(0.7, sparks(slag, { count: 6, speed: 4, size: 0.18, life: 0.4 }), flames(slag, 0.45, 5, 0.8, 0.45))),

	// Load on the Run: embers off his heels, and a belt of shells round him that he feeds from
	'slagbarrel:sets-off': once(
		shock(slag, 1.5, 0.3),
		cloud('#b09a7c', 6, 0.7, 2.4, 0.7),
		...before(1.1, flare(slag, 1.6, 0.11), sparks(slag, { count: 12, speed: 6, size: 0.2, life: 0.4 }))
	),
	'slagbarrel:runs': lasts(
		...[-0.28, 0.28].map((side): FxPart => ({
			offset: [side, 0.08, 0],
			trail: { color: fade(slag.light, 0.9), width: 0.7, time: 0.8, soft: true, blend: 'alpha', taper: true }
		})),
		{ ...flames(slag, 0.4, 0, 0.7, 0.45, { bursts: undefined, rate: 40 }), offset: [0, 0.15, 0] },
		{ ...clouding(SMOKE, 12, 0.6, 0.6, 0.7), offset: [0, 0.2, 0] },
		...[0, 0.25, 0.5, 0.75].map((phase): FxPart => ({
			orbit: { radius: 0.92, turns: 0.8, phase, height: 1.05 },
			model: { src: 'folk/keg_shot.glb', turn: 1.57, scale: 0.55, fadeIn: 0.1, fade: 0.15 }
		})),
		// (each of them lit at its foot)
		...[0, 0.25, 0.5, 0.75].map((phase): FxPart => ({
			orbit: { radius: 0.92, turns: 0.8, phase, height: 1.05 },
			trail: { color: hot(slag.light, 1.6), width: 0.24, time: 0.16, taper: true }
		})),
		{
			offset: [0, 1.05, 0],
			band: {
				...own('goldseams'),
				from: 0.85,
				to: 0.99,
				rise: 0.1,
				repeat: [4, 1],
				spin: 5,
				color: hot(slag.light, 1.5),
				alpha: 0.8,
				fadeIn: 0.1,
				fade: 0.15
			}
		}
	),
	// one is in: it jumps up off his hand, and the breech snaps shut on it
	'slagbarrel:snaps': once(
		...before(1.5, flare(slag, 1.7, 0.12), sparks(slag, { count: 9, speed: 6, size: 0.2, life: 0.35 })),
		{
			for: 0.42,
			path: (age) => [0.5 - age * 0.9, 1.9 + age * 6.5 - age * age * 17, 0.2],
			model: { src: 'folk/keg_shot.glb', scale: 0.75, turn: 1, spin: 14, tumble: 9, fade: 0.08 }
		},
		{
			for: 0.25,
			band: { ...own('shockwave'), ground: true, from: [0.5, 1.1], to: [0.8, 1.45], color: hot(slag.light, 1.6), alpha: [1, 0] }
		}
	),

	// The Whole Keg
	'slagbarrel:keg-drawn': once(
		gather(slag, 2, 90, 0.26),
		kindled(slag, 2),
		...meanwhile({ point: 'launch', ...flames(slag, 0.3, 0, 1, 0.4, { bursts: undefined, rate: 40, front: BEFORE }) })
	),
	'slagbarrel:in-hand': inHand(slag, 0.8),
	'slagbarrel:keg': once(
		...raised(1, ...fireball(3.4, 0.6), flare(slag, 5.5, 0.16)),
		stays(once(...cracked(1.8, 4, slag))),
		...raised(1, sparks(slag, { count: 46, speed: 13, size: 0.3, life: 0.8 })),
		...shards(CLAY, 15, 0.4, { high: 1, speed: 8 }),
		cloud(SMOKE, 9, 1.4, 4.5, 1.2),
		lit(slag.body, 2.2, 10, 0.6),
		shakes(0.4, 0.4)
	),
	// all of it on him: the keg hangs roped under his barrels with its fuse lit, they glow, and the ground burns where he treads
	'slagbarrel:keg-on': lasts(
		{
			point: 'launch',
			offset: [0, -0.95, 0],
			model: { src: 'folk/powder_keg.glb', turn: 0, scale: 0.8, fadeIn: 0.1, fade: 0.2 }
		},
		...[-0.84, -0.6].map((high): FxPart => ({
			point: 'launch',
			offset: [0, high, 0],
			band: { ...own('rope'), from: 0.36, to: 0.41, rise: 0.17, repeat: [7, 1], color: '#f0d9a8', lit: true, fadeIn: 0.1, fade: 0.2 }
		})),
		...[-0.3, 0.3].map((side): FxPart => ({
			point: 'launch',
			offset: [side, -0.55, 0],
			band: {
				...own('rope'),
				shape: 'along',
				facing: 'camera',
				from: 0,
				to: 0.02,
				rise: 0.6,
				width: 0.17,
				repeat: [3, 1],
				color: '#f0d9a8',
				lit: true,
				fadeIn: 0.1,
				fade: 0.2
			}
		})),
		{
			point: 'launch',
			offset: [0.1, -0.1, 0],
			particles: {
				...shared('ember', 'spark'),
				shape: { type: 'hemisphere', radius: 0.05 },
				rate: 60,
				lifetime: [0.15, 0.4],
				speed: [1.5, 4],
				gravity: 6,
				billboard: 'stretched',
				stretch: [2, 5],
				size: [0.26, 0.05],
				color: [hot(slag.heart, 1.9), hot(slag.light, 1.7)],
				alpha: 1,
				blend: 'alpha',
				front: BEFORE
			}
		},
		...onWeapon(slag, 0.38),
		{ point: 'launch', ...flames(slag, 0.16, 0, 1, 0.45, { bursts: undefined, rate: 34, front: BEFORE }) },
		// (the heat off the barrels)
		{ point: 'launch', ...clouding(SMOKE, 9, 0.6, 0.9, 1, { alpha: [0.6, 0] }) },
		moting(slag, 16, 0.26, { radius: 0.5, high: 1.3, up: 2.4 }),
		prints(
			once(
				{
					for: 2.2,
					band: {
						...BOOT,
						color: '#160a06',
						alpha: [
							[0, 0.9],
							[0.5, 0.75],
							[1, 0]
						]
					}
				},
				{ for: 0.9, band: { ...BOOT, width: 0.24, color: hot(slag.light, 1.7), far: hot(slag.body, 1.6), alpha: [1, 0] } },
				flames(slag, 0.12, 3, 0.55, 0.5)
			)
		),
		{ light: { color: slag.body, intensity: 0.6, range: 4.5, fade: 0.3, flicker: 0.25 } }
	),
	// and what comes out of it: a wall of fire at the muzzle, five lumps through everybody, and the ground burning under each
	'slagbarrel:molten': lasts(...molten, ...streaks),
	'slagbarrel:shot-keg': lasts(
		stays(
			once(
				blown(FAN.length * 0.95, 0.42, 0, { arc: 1.15 }),
				blown(FAN.length * 0.55, 0.26, 0.05, { arc: 1, color: hot('#fff0c0', 2), far: hot('#ffb040', 1.8) }),
				...fireball(1.5, 0.3),
				shot(20, 19, 0.3, 0.28),
				shakes(0.14, 0.14)
			)
		),
		...molten,
		...streaks
	),
	'slagbarrel:molten-in': goesIn(
		...fireball(1.5, 0.3),
		...through(LAVA, 4.4, 2, 0.26),
		flare(slag, 2.6, 0.12),
		sparks(slag, { count: 14, speed: 12, size: 0.28, life: 0.45, way: ahead(0.7, 0.7) }),
		lit(slag.body, 0.9, 5, 0.18)
	),
	// (the same on whoever a piece of the spray goes through, at the height of their breast)
	'slagbarrel:molten-through': once(
		...before(
			1.1,
			...fireball(1.5, 0.3),
			...through(LAVA, 4.4, 2, 0.26),
			flare(slag, 2.6, 0.12),
			sparks(slag, { count: 14, speed: 12, size: 0.28, life: 0.45, way: ahead(0.7, 0.7) })
		)
	),
	'slagbarrel:keg-spent': once(cloud(SMOKE, 7, 1, 2.2, 1.1), ...shards(CLAY, 9, 0.34, { high: 1, speed: 4 }))
}

export const spells: Spells = {
	twobarrels: spell(slag.body, undefined, {
		flies: 'slagbarrel:pellet',
		flat: 1.3,
		strike: 'slagbarrel:pellet-in',
		hits: 'slagbarrel:peppered',
		quiet: true
	}),
	'rc.loading': wears(slag.body, 'slagbarrel:loading', 'slagbarrel:loaded'),
	'rc.barrels': wears(slag.body),
	bothatonce: spell(slag.body, undefined, {
		winds: 'slagbarrel:both-drawn',
		cast: 'slagbarrel:both',
		on: 'caster',
		hits: 'slagbarrel:torn',
		rushes: 'slagbarrel:recoils',
		lands: 'slagbarrel:digs-in'
	}),
	slagladle: spell(slag.body, THROW, {
		winds: 'slagbarrel:ladle',
		cast: 'slagbarrel:pours',
		zone: 'slagbarrel:slag',
		over: 'slagbarrel:cools',
		hits: 'slagbarrel:scalded',
		ownGround: true
	}),
	loadontherun: spell(slag.body, undefined, { cast: 'slagbarrel:sets-off', on: 'caster', quiet: true }),
	'rc.loadrun': wears(slag.body, 'slagbarrel:runs'),
	'rc.shellin': wears(slag.body, 'slagbarrel:snaps'),
	wholekeg: spell(slag.body, ULTIMATE, {
		stirs: 'slagbarrel:keg-drawn',
		hands: 'slagbarrel:in-hand',
		cast: 'slagbarrel:keg',
		on: 'caster',
		// (his shots while it lasts)
		flies: 'slagbarrel:molten',
		flat: 1.25,
		hits: 'slagbarrel:molten-through',
		quiet: true
	}),
	'rc.keg': wears(slag.body, 'slagbarrel:keg-on', 'slagbarrel:keg-spent')
}
