/** How what Aldrec does looks (`heroes/aldrec.ts`): what drowned in the harbour, and the cold light of a crown */
import type { FxPart } from '@v12-engine/client'
import { HALL } from '../../heroes/aldrec'
import { PALETTES } from './colors'
import {
	before,
	BREAST,
	cold,
	cooling,
	cracked,
	drops,
	fade,
	flare,
	gather,
	halo,
	hot,
	impact,
	kindled,
	lit,
	mine,
	moting,
	over,
	own,
	raised,
	ribbon,
	ringWall,
	rising,
	shaft,
	shock,
	slashed,
	splash,
	stained,
	stamp,
	sweep
} from './parts'
import { SLICE, type Effects, spell, type Spells, wears } from './style'
import { once, lasts, shakes, swipe, meanwhile, strip, ahead } from './topParts'

const harbour = PALETTES.aldrec
const DARK = '#061a20'
/** The swords the hall stands on, two by two, from its middle */
const PILLARS = [-3.9, -1.3, 1.3, 3.9].flatMap((z) => [[-HALL.half - 0.1, z] as const, [HALL.half + 0.1, z] as const])

/** Water that runs off somebody who has been down there, and leaps up round their feet */
const SEEPS: FxPart = {
	offset: [0, 0.3, 0],
	particles: {
		...own('splash'),
		flipbook: { columns: 4, rows: 2, upright: true },
		shape: { type: 'ring', radius: 0.55 },
		rate: 11,
		lifetime: [0.35, 0.55],
		speed: 0,
		size: [
			[0, 0.35, 0.5],
			[1, 0.8, 1.1]
		],
		color: hot(harbour.light, 1.1),
		blend: 'alpha'
	}
}

export const effects: Effects = {
	'aldrec:draws': once(gather(harbour, 1.6, 60, 0.2), kindled(cold, 1.5), ribbon(harbour.light, 0.9, 0.35)),
	// (the harbour comes up round his feet as the blade goes back)
	'aldrec:stirs': once({
		for: (p) => p.time,
		band: { ...own('ripplering'), ground: true, from: [3.4, 0.5], to: [4.2, 1.1], repeat: [5, 1], color: harbour.light, alpha: [0, 0.9] }
	}),
	'aldrec:keelcut': once(
		...sweep({ ...harbour, body: '#1d6a72', light: '#3fa79c' }, 4.2, 2.8, 0.36, { high: 1, inner: 0.72 }),
		// (from here on it cuts deepest: the edge of it is white water, torn to shreds as it runs)
		{
			at: 0.1,
			for: 0.6,
			band: {
				...own('wavecrest'),
				from: 2.7,
				to: [
					[0, 3.6],
					[0.3, 4.2],
					[1, 4.3]
				],
				rise: [
					[0, 0.3],
					[0.25, 1.3],
					[1, 0.1]
				],
				arc: 2.8,
				ends: 0.12,
				repeat: [5, 1],
				scroll: [0.25, 0],
				color: hot(harbour.body, 1.2),
				far: '#ffffff',
				erode: [
					[0, 0],
					[0.35, 0.1],
					[1, 1]
				]
			}
		},
		{ ...splash(harbour, 7, 1.7, 1.4, 0.6), offset: [0, 0.6, 2.9] },
		{
			...drops(harbour, {
				count: 34,
				speed: 9,
				size: 0.3,
				wide: 1.2,
				way: [
					[-0.9, 0.2, 0.3],
					[0.9, 0.9, 1]
				]
			}),
			offset: [0, 0.5, 2]
		},
		{ for: 2.6, band: { ...own('furrow'), ground: true, from: 3.2, to: 3.9, arc: 2.5, ends: 0.2, color: '#ffffff90', fade: 1 } },
		lit(harbour.body, 1, 6, 0.3),
		shakes(0.16, 0.2)
	),
	'aldrec:cut': once(...slashed(harbour, 0.8), ...before(1.1, drops(harbour, { count: 12, speed: 6, size: 0.24 }))),
	// ---- Drowned Lung: the water stands up round one of them, over their head, and stays in there with them
	'aldrec:fills': once(
		ringWall('wavecrest', harbour, 1.15, 3, 0.75, { repeat: [3, 1], spin: 2.2, color: hot(harbour.body, 1.25), far: '#ffffff' }),
		...before(1.2, drops(harbour, { count: 22, speed: 6, size: 0.28 })),
		splash(harbour, 4, 1.7, 0.7, 0.6),
		stained('#0a2a30b0', 1.3, 4),
		lit(harbour.body, 1, 5, 0.4)
	),
	'aldrec:lung': lasts(
		{
			offset: [0, 0.15, 0],
			band: {
				...own('wavecrest'),
				from: 0.95,
				to: 1.02,
				rise: 1.35,
				repeat: [3, 1],
				spin: 0.9,
				color: fade(harbour.body, 0.8),
				far: harbour.light,
				alpha: 0.75,
				fadeIn: 0.2,
				fade: 0.35
			}
		},
		// (and their breath goes up out of it)
		{
			offset: [0, 1.6, 0],
			particles: {
				...own('ring'),
				shape: { type: 'cylinder', radius: 0.5, height: 0.5 },
				direction: [
					[-0.2, 1, -0.2],
					[0.2, 1, 0.2]
				],
				rate: 14,
				lifetime: [0.5, 1],
				speed: [0.8, 1.8],
				size: [
					[0, 0.1, 0.2],
					[1, 0.25, 0.4]
				],
				color: hot(harbour.light, 1.2),
				blend: 'alpha',
				front: 2
			}
		}
	),
	'aldrec:kingsword': once(
		...raised(BREAST, flare(cold, 3, 0.15)),
		stamp('sigil_crown', cooling(cold), 2.4, 1.7, { ...mine('sigil_crown'), spin: 0.12 }),
		shock(harbour, 2.6, 0.7, { solid: true, broad: 0.3, picture: 'ripplering' }),
		shaft(cold, 1.6, 6, 0.8),
		splash(harbour, 5, 1.5, 1.6),
		rising(cold, 3, 24, 1.2),
		lit(cold.body, 1.2, 8, 0.7),
		shakes(0.12)
	),
	'aldrec:ordered': lasts(SEEPS, over(mine('sign_crown'), hot(cold.light, 1.3), 0.5), moting(cold, 7, 0.22)),
	'aldrec:guarding': lasts(SEEPS, moting(harbour, 6, 0.2)),
	// ---- On Your Knees: a hall that lies on the harbour's ground stands up ahead of him, two rows of his dead men's swords for its pillars
	// (while he raises it: black water runs out along its length, and where the pillars will be it boils)
	'aldrec:court': once(
		...meanwhile({
			...strip(0, HALL.length, HALL.half, {
				...mine('spill'),
				to: [
					[0, 0.6],
					[1, HALL.length]
				],
				every: 5,
				color: fade(DARK, 0.8),
				ends: [0.02, 0.12]
			})
		}),
		// (and where the swords will come up through it, it boils)
		...PILLARS.map(([x, z], i): FxPart => ({
			for: (p) => p.time,
			offset: [x, 0.25, z + HALL.length / 2],
			particles: {
				...own('splash'),
				flipbook: { columns: 4, rows: 2, upright: true },
				shape: { type: 'ring', radius: 0.15 },
				rate: 7 + (i % 3),
				lifetime: [0.3, 0.45],
				speed: 0,
				size: [
					[0, 0.4, 0.6],
					[1, 0.9, 1.2]
				],
				color: hot(harbour.light, 1.2),
				blend: 'alpha'
			}
		})),
		gather(harbour, 2.2, 60, 0.26)
	),
	'aldrec:raises': once(...raised(BREAST, flare(cold, 4.4, 0.18)), splash(harbour, 5, 1.6, 1.4), lit(cold.body, 1.4, 8, 0.5), shakes(0.45, 0.6)),
	'aldrec:hall': {
		stop: 'finish',
		parts: [
			...meanwhile(
				// its floor: black water, and the crown worked into it three times over
				strip(-HALL.length / 2, HALL.length / 2, HALL.half * 1.08, {
					...mine('spill'),
					every: 5,
					scroll: [0.05, 0],
					color: fade(DARK, 0.82),
					ends: 0.05,
					fadeIn: 0.1,
					fade: 0.6
				}),
				...[-3, 0, 3].map((z, i): FxPart => ({
					offset: [0, 0.02, z],
					...strip(-1.35, 1.35, 1.35, {
						...mine('sign_crown'),
						turn: -Math.PI / 2,
						color: [
							[0, hot(cold.heart, 1.8)],
							[0.12 + i * 0.04, hot(cold.light, 1.1)],
							[1, hot(cold.body, 0.9)]
						],
						alpha: 0.7,
						fadeIn: 0.12 * i + 0.05,
						fade: 0.5
					})
				})),
				// the water stands along both sides of it, low, and runs the way he looks
				...[-1, 1].map((side): FxPart => ({
					offset: [side * HALL.half, 0, 0],
					band: {
						shape: 'along',
						facing: 'up',
						...own('wavecrest'),
						from: -HALL.length / 2,
						to: HALL.length / 2,
						width: [
							[0, 0.2],
							[0.08, 1.5],
							[0.2, 0.75],
							[1, 0.6]
						],
						every: 2.4,
						scroll: [-0.35, 0],
						color: hot(harbour.body, 1.3),
						far: harbour.light,
						alpha: 0.85,
						ends: 0.06,
						fadeIn: 0.05,
						fade: 0.5
					}
				}))
			),
			...PILLARS.flatMap(([x, z], i): FxPart[] => {
				const at = 0.05 * (i >> 1)
				return [
					{
						at,
						for: (p) => p.time - at,
						offset: [x, 0, z],
						model: {
							src: 'folk/drowned_crownblade.glb',
							turn: x > 0 ? Math.PI / 2 : -Math.PI / 2,
							scale: [
								[0, 0.8],
								[0.04, 2.9],
								[0.08, 2.6],
								[1, 2.6]
							],
							fadeIn: 0.05,
							fade: 0.6,
							sink: true
						}
					},
					{ ...splash(harbour, 2, 1.5, 0.3, 0.6), at, offset: [x, 0.6, z] }
				]
			}),
			{
				...drops(harbour, { count: 40, speed: 8, size: 0.3, wide: 2.4 }),
				offset: [0, 0.3, 0]
			},
			{ at: 0.2, ...rising(cold, HALL.half, 18, 2) },
			lit(cold.body, 1.3, 11, 2.6)
		]
	},
	// (whoever raises a hand: the crown comes down on them like a hammer)
	'aldrec:bows': once(
		{ ...over(mine('sign_crown'), hot(cold.light, 1.8), 1.8), for: 0.35 },
		shaft(cold, 1, 5, 0.45),
		...impact(cold, 1.5),
		...cracked(1.5, 2.5),
		...before(1.1, drops(harbour, { count: 20, speed: 7, size: 0.28 })),
		shakes(0.3, 0.25)
	),
	// ---- his blows: a drowned king's sword, and how much of the harbour comes with it goes by how near he is to death (`topBlows.ts`)
	...Object.fromEntries(
		(
			[
				['blow', 1],
				['blow-back', -1]
			] as const
		).map(([name, way]) => [
			`aldrec:${name}`,
			once(swipe(cooling(cold), harbour.body, { length: 2.5, angle: 2.4, way, high: 1, time: 0.32 }), {
				...drops(harbour, { count: 8, speed: 5, size: 0.2, way: ahead(0.7) }),
				offset: [0, 0.9, 1]
			})
		])
	),
	'aldrec:blow-hard': once(
		swipe(cooling(cold), harbour.body, { length: 2.9, angle: 2.9, way: 1, high: 1.1, time: 0.4 }),
		swipe(cooling(harbour), '#ffffff', { length: 2.7, angle: 2.7, way: 1, high: 0.3, time: 0.5 }, { ...own('wavecrest'), rise: 0.7, repeat: [3, 1] }),
		{ ...drops(harbour, { count: 20, speed: 8, size: 0.26, way: ahead(0.8) }), offset: [0, 0.8, 1.2] },
		shakes(0.1, 0.15)
	),
	'aldrec:blow-hits': once(...slashed(cold, 0.9), ...before(1.1, drops(harbour, { count: 8, speed: 5, size: 0.2 }))),
	'aldrec:blow-hits-hard': once(...slashed(cold, 1.4), ...impact(harbour, 1.1), ...before(1.1, drops(harbour, { count: 18, speed: 7, size: 0.26 }))),
	// (pressed down by the crown over them)
	'aldrec:kneeling': lasts(over(mine('sign_crown'), hot(cold.light, 1.5), 0.95), ...halo(harbour, 1), {
		offset: [0, 0, 0],
		band: {
			...own('beams'),
			from: 0.95,
			to: 0.8,
			rise: 2.4,
			repeat: [3, 1],
			spin: -0.4,
			scroll: [0, 1.2],
			color: hot(cold.light, 1.3),
			alpha: 0.32,
			fadeIn: 0.1,
			fade: 0.25
		}
	})
}

/** The crown's own light, in the colour its ground is marked in */
const CROWN = cold.light
export const spells: Spells = {
	keelcut: spell(harbour.light, SLICE, { winds: 'aldrec:draws', stirs: 'aldrec:stirs', cast: 'aldrec:keelcut', on: 'caster', hits: 'aldrec:cut' }),
	drownedlung: spell(harbour.light, 'Drown', { winds: 'harbour-gathers', cast: 'aldrec:fills', on: 'target' }),
	kingsword: spell(CROWN, 'Command', { winds: 'king-speaks', cast: 'aldrec:kingsword', on: 'caster' }, { quiet: true }),
	knee: spell(harbour.light, 'Command', {
		winds: 'harbour-gathers',
		hands: 'harbour-in-hand',
		stirs: 'aldrec:court',
		cast: 'aldrec:raises',
		on: 'caster',
		zone: 'aldrec:hall',
		hits: 'aldrec:bows'
	}),
	'rc.inhall': wears(CROWN),
	'rc.drowning': wears(harbour.light, 'aldrec:lung'),
	'rc.ordered': wears(CROWN, 'aldrec:ordered'),
	'rc.guarding': wears(CROWN, 'aldrec:guarding'),
	'rc.kneeling': wears(CROWN, 'aldrec:kneeling'),
	'rc.risen': wears(CROWN, 'st:chilled')
}
