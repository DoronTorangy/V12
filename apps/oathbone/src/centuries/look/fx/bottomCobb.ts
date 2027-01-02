/** Cobb, the Slagbarrel: two barrels of fired clay, what comes out of them, and slag off the ladle */
import type { FxBand, FxDef, FxPart, Gradient } from '@v12-engine/client'
import { ahead, lasts, meanwhile, once, onWeapon, placed, shakes, stays, walled } from './bottomParts'
import { PALETTES } from './colors'
import {
	after,
	ANY_WAY,
	before,
	BREAST,
	burningUp,
	cloud,
	clouding,
	cracked,
	fade,
	fireball,
	fireRing,
	flames,
	flare,
	gather,
	halo,
	hot,
	impact,
	inHand,
	kindled,
	lit,
	mine,
	moting,
	own,
	pooled,
	raised,
	ribbon,
	shared,
	shards,
	shock,
	sparks,
	stained,
	stamp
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
/** One turn of a loaded barrel: a clay shell that goes round him, hot at its foot */
const shell = (phase: number): FxPart => ({
	orbit: { radius: 0.95, turns: 0.9, phase, height: 1.5 },
	model: { src: 'folk/keg_shot.glb', turn: 0.4, scale: 0.55, spin: 5, fadeIn: 0.1, fade: 0.15 }
})

export const effects: Effects = {
	// Two Barrels: each of the spray
	'slagbarrel:pellet': pellet,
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
	'slagbarrel:pours': once(
		...raised(0.3, ...fireball(2.2, 0.5)),
		shock(slag, POOL * 1.1, 0.4),
		{
			particles: {
				...own('drop'),
				shape: { type: 'hemisphere', radius: 0.5 },
				bursts: [{ at: 0, count: 26 }],
				lifetime: [0.4, 0.8],
				speed: [3, 7.5],
				gravity: 13,
				billboard: 'stretched',
				stretch: [1.2, 2],
				size: [0.55, 0.25],
				color: [hot(slag.light, 1.7), hot(slag.body, 1.5)],
				alpha: 1,
				blend: 'alpha'
			}
		},
		lit(slag.body, 1.5, 7, 0.4),
		shakes(0.1, 0.2)
	),
	'slagbarrel:slag': lasts(
		// its crust, the fire under it, and the seams it breaks open along
		pooled('#3a120a', POOL * 0.98, { spin: 0.03, alpha: 0.95 }),
		pooled(hot(slag.body, 1.5), POOL * 0.96, { spin: -0.05, alpha: 0.7 }),
		{
			band: {
				shape: 'along',
				...own('goldseams'),
				ground: true,
				from: -POOL * 0.68,
				to: POOL * 0.68,
				width: POOL * 1.36,
				repeat: [1, 1],
				spin: 0.07,
				ends: 0.1,
				color: hot('#ffe070', 1.9),
				fadeIn: 0.25,
				fade: 0.4
			}
		},
		{
			band: {
				...own('shockwave'),
				ground: true,
				from: POOL * 0.84,
				to: POOL,
				repeat: [4, 1],
				spin: 0.2,
				color: hot('#ffb838', 1.8),
				far: hot(slag.body, 1.5),
				fadeIn: 0.15,
				fade: 0.4
			}
		},
		{
			band: {
				...burningUp(slag),
				from: POOL * 0.9,
				to: POOL * 0.97,
				rise: 0.75,
				repeat: [7, 1],
				color: hot('#ffd060', 1.7),
				far: hot(slag.body, 1.6),
				fadeIn: 0.2,
				fade: 0.4
			}
		},
		flames(slag, POOL * 0.75, 0, 0.9, 0.7, { bursts: undefined, rate: 16 }),
		// (it blisters)
		{
			offset: [0, 0.08, 0],
			particles: {
				texture: 'bubble',
				shape: { type: 'cylinder', radius: POOL * 0.75, height: 0.05 },
				rate: 12,
				lifetime: [0.3, 0.6],
				speed: 0.2,
				size: [
					[0, 0.1],
					[0.85, 0.5, 0.8],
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
	'slagbarrel:cools': once(stained('#140c0ac0', POOL * 0.95, 3), cloud(SMOKE, 6, 0.9, 0.9, 1.4)),
	'slagbarrel:scalded': once(...before(0.7, sparks(slag, { count: 6, speed: 4, size: 0.18, life: 0.4 }), flames(slag, 0.45, 5, 0.8, 0.45))),

	// Load on the Run
	'slagbarrel:runs': lasts(
		...walled(2.8, 0.42, 1.2, { ...burningUp(slag), repeat: [2, 1], color: hot('#ffd060', 1.7), far: hot(slag.body, 1.6) }),
		{
			band: {
				shape: 'along',
				...own('tail'),
				ground: true,
				from: -3,
				to: 0.5,
				width: 1.6,
				color: hot('#ffc050', 1.7),
				far: hot(slag.body, 1.5),
				fadeIn: 0.05,
				fade: 0.35
			}
		},
		...before(0.6, flames(slag, 0.45, 0, 0.9, 0.5, { bursts: undefined, rate: 90 }), clouding(SMOKE, 50, 0.7, 0.8, 0.6))
	),
	// both are in: two shells go up, and snap shut
	'slagbarrel:snaps': once(
		...before(1.4, flare(slag, 2.4, 0.14), sparks(slag, { count: 18, speed: 7, size: 0.22, life: 0.45 })),
		shock(slag, 1.6, 0.35),
		...[-1, 1].map((side): FxPart => ({
			for: 0.5,
			path: (age) => [side * (0.5 + age * 1.6), 1.7 + age * 6.5 - age * age * 15, -age * 0.8],
			model: { src: 'folk/keg_shot.glb', scale: 0.6, turn: side, spin: 12, tumble: 9, fade: 0.1 }
		})),
		...shards(CLAY, 6, 0.26, { high: 1.3, speed: 4 })
	),

	// The Whole Keg
	'slagbarrel:keg-drawn': once(
		gather(slag, 2, 90, 0.26),
		...meanwhile(
			{
				band: {
					...own('molten'),
					shape: 'along',
					ground: true,
					from: [-0.6, -2],
					to: [0.6, 2],
					width: [1.2, 4],
					color: hot(slag.light, 1.6),
					alpha: [0.2, 1]
				}
			},
			{ band: { ...burningUp(slag), from: [2.6, 0.9], to: [2.8, 1.1], rise: [0.4, 1.8], repeat: [4, 1], alpha: [0.3, 1] } }
		)
	),
	'slagbarrel:in-hand': inHand(slag, 0.8),
	'slagbarrel:keg': once(
		...raised(1, ...fireball(3.2, 0.6), flare(slag, 5.5, 0.16)),
		fireRing(slag, 2.6, 2, 0.7),
		shock(slag, 3.4, 0.5),
		...after(0.1, shock(slag, 2.6, 0.55)),
		stamp('sigil_kiln', burning, 2.5, 1.4, { spin: 0.4 }),
		...cracked(1.8, 4, slag),
		...raised(1, sparks(slag, { count: 46, speed: 13, size: 0.3, life: 0.8 })),
		...shards(CLAY, 15, 0.4, { high: 1, speed: 8 }),
		cloud(SMOKE, 9, 1.4, 4.5, 1.2),
		lit(slag.body, 2.2, 10, 0.6),
		shakes(0.4, 0.4)
	),
	'slagbarrel:keg-on': lasts(
		...halo(slag, 1, 1.5),
		{
			band: {
				...burningUp(slag),
				from: 0.95,
				to: 1.08,
				rise: 1,
				repeat: [4, 1],
				spin: 0.5,
				color: hot('#ffd060', 1.7),
				far: hot(slag.body, 1.6),
				fadeIn: 0.15,
				fade: 0.3
			}
		},
		// the keg goes round him on its chain, its fuse lit
		{
			orbit: { radius: 1.05, turns: 0.45, height: 1 },
			model: { src: 'folk/powder_keg.glb', turn: 0, scale: 0.72, spin: 1.5, fadeIn: 0.1, fade: 0.2 }
		},
		{
			orbit: { radius: 1.05, turns: 0.45, height: 1.85 },
			particles: {
				...shared('ember', 'spark'),
				shape: { type: 'hemisphere', radius: 0.05 },
				rate: 40,
				lifetime: [0.15, 0.35],
				speed: [1.5, 3.5],
				gravity: 5,
				billboard: 'stretched',
				stretch: [2, 4],
				size: [0.24, 0.05],
				color: [hot(slag.heart, 1.8), hot(slag.light, 1.6)],
				alpha: 1,
				blend: 'alpha'
			}
		},
		{
			orbit: { radius: 1.05, turns: 0.45, height: 1.4 },
			trail: { color: fade(slag.light, 0.9), width: 0.4, time: 0.45, soft: true, blend: 'alpha', taper: true }
		},
		...onWeapon(slag, 0.55),
		{ point: 'launch', ...flames(slag, 0.15, 0, 0.75, 0.4, { bursts: undefined, rate: 24 }) },
		moting(slag, 12, 0.26, { radius: 0.8, high: 1.4, up: 2 }),
		{ light: { color: slag.body, intensity: 0.6, range: 4.5, fade: 0.3, flicker: 0.25 } }
	),
	'slagbarrel:keg-spent': once(cloud(SMOKE, 7, 1, 2.2, 1.1), ...shards(CLAY, 9, 0.34, { high: 1, speed: 4 }), shock(slag, 1.8, 0.35))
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
		hits: 'slagbarrel:scalded'
	}),
	loadontherun: spell(slag.body, undefined, { rushes: 'slagbarrel:runs', lands: 'slagbarrel:snaps', quiet: true }),
	wholekeg: spell(slag.body, ULTIMATE, {
		stirs: 'slagbarrel:keg-drawn',
		hands: 'slagbarrel:in-hand',
		cast: 'slagbarrel:keg',
		on: 'caster',
		quiet: true
	}),
	'rc.keg': wears(slag.body, 'slagbarrel:keg-on', 'slagbarrel:keg-spent')
}
