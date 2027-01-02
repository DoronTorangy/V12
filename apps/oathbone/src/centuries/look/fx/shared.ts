/**
 * What is nobody's own: the states everybody can be in, by plain names (`st:stunned`), and what happens to anybody (`rc:crit`, `rc:levelup`). A hero's
 * state that is one of these says so: `wears(color, 'st:slowed')`. Each state shows one thing in one place, so that several can be read at once: over
 * the head what one cannot do, round the body what is on one, at the feet how one moves
 */
import type { FxDef, FxPart } from '@v12-engine/client'
import { fierce, gold, mending, plain } from './colors'
import {
	after,
	amber,
	arrows,
	BEFORE,
	before,
	bile,
	breaks,
	burningUp,
	closes,
	cloud,
	clouding,
	cold,
	cracked,
	dome,
	dream,
	drops,
	fade,
	feathers,
	flare,
	gust,
	halo,
	hot,
	impact,
	lit,
	mends,
	mine,
	missile,
	moon,
	motes,
	moting,
	over,
	own,
	type Palette,
	raised,
	rising,
	shaft,
	shards,
	shock,
	slag,
	slashed,
	sparks,
	stained,
	stamp,
	storm,
	stronger,
	water
} from './parts'
import { type Effects, type Spells, wears } from './style'

const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
const once = (...parts: FxPart[]): FxDef => ({ parts })

// ---- over the head: what one cannot do

/** Stars that go round over the head, and the track they go on */
const stunned = (of: Palette): FxDef =>
	lasts(
		...[0, 1, 2].map((i): FxPart => ({
			offset: [0, 2.6, 0],
			orbit: { radius: 0.5, turns: 0.9, phase: i / 3 },
			particles: { ...own('sign_star'), rate: 14, lifetime: 0.11, speed: 0, size: 0.46, color: of.light, alpha: 1, blend: 'alpha', local: true }
		})),
		{ offset: [0, 2.6, 0], band: { ...mine('aim_line'), from: 0.42, to: 0.58, color: of.body, alpha: 0.6, fadeIn: 0.1, fade: 0.15 } }
	)
/** Lids of light and a struck-out mouth: no abilities */
const silenced = lasts(over(mine('sign_silence'), '#e6d4ff', 0.85), {
	offset: [0, 1.85, 0],
	band: { ...own('wind'), from: 0.38, to: 0.44, rise: 0.25, repeat: [2, 1], spin: 3, color: '#a878e0', alpha: 0.85, fadeIn: 0.1, fade: 0.2 }
})
const feared = lasts(
	over(own('sign_dread'), '#c8a0ff', 0.9),
	clouding('#3a2450', 9, 0.7, 0.5, 0.9, { shape: { type: 'cylinder', radius: 0.4, height: 1.6 } }),
	moting({ deep: '#2a1040', body: '#7a3ac0', light: '#c8a0ff', heart: '#f4eaff' }, 6, 0.16)
)
const charmed = lasts(over(mine('sign_heart'), '#ff8ac0', 0.85), {
	offset: [0, 0.6, 0],
	particles: {
		...mine('sign_heart'),
		shape: { type: 'cylinder', radius: 0.5, height: 1 },
		direction: [0, 1, 0],
		rate: 5,
		lifetime: [0.7, 1.1],
		speed: [0.6, 1.1],
		noise: 0.5,
		size: [
			[0, 0],
			[0.2, 0.16, 0.3],
			[1, 0.1]
		],
		color: [dream.light, dream.body],
		alpha: [
			[0, 1],
			[0.6, 0.9],
			[1, 0]
		],
		blend: 'alpha'
	}
})
const marked = (color: string): FxDef => lasts(over(mine('sign_mark'), color, 0.8))

// ---- at the feet: how one moves

/** A ring that lies round the feet */
const round = (color: string, more: Partial<Extract<FxPart, { band: unknown }>['band']> = {}): FxPart => ({
	band: { ...own('shockwave'), ground: true, from: 0.62, to: 1, repeat: [3, 1], color, alpha: 0.85, fadeIn: 0.12, fade: 0.25, ...more }
})
const slowed = (of: Palette): FxDef =>
	lasts(arrows(false, of.heart, 5), round(of.light, { far: of.body, spin: -0.7 }), {
		band: { ...own('pool'), shape: 'along', ground: true, from: -1, to: 1, width: 2, color: of.body, alpha: 0.5, fadeIn: 0.15, fade: 0.3 }
	})
const hasted = (of: Palette): FxDef =>
	lasts(
		arrows(true, of.light, 6),
		...halo(of, 0.9, 1.4),
		{ offset: [0, 0.3, 0], trail: { color: fade(of.light, 0.7), width: 0.7, time: 0.4, soft: true, blend: 'alpha', taper: true } },
		{ band: { ...own('wind'), from: 0.75, to: 1.05, rise: 0.55, repeat: [2, 1], spin: 6, color: of.heart, far: of.light, fadeIn: 0.15, fade: 0.3 } }
	)
/** Held by the feet: brambles that stand round them, and a hoop of light that is shut */
const rooted = (of: Palette): FxDef =>
	lasts(
		{
			band: {
				...mine('coral'),
				from: [
					[0, 1.05],
					[1, 1.05]
				],
				to: 0.7,
				rise: 1.15,
				bulge: 0.2,
				repeat: [3, 1],
				color: of.light,
				far: of.heart,
				fadeIn: 0.08,
				fade: 0.25
			}
		},
		{ band: { ...mine('aim_line'), ground: true, from: 0.95, to: 1.2, color: of.light, fadeIn: 0.1, fade: 0.25 } }
	)
const airborne = lasts(
	{ band: { ...own('wind'), from: 0.55, to: 1.1, rise: 2, repeat: [2, 1], spin: 8, color: '#ffffff', fadeIn: 0.05, fade: 0.25 } },
	{ band: { ...own('wind'), from: 0.4, to: 0.8, rise: 1.3, repeat: [2, 1], spin: -10, color: '#cfe6f8', fadeIn: 0.05, fade: 0.25 } },
	round('#e6f4ff', { spin: 4, alpha: 0.7 })
)

// ---- round the body: what is on one

const burning = (of: Palette): FxDef =>
	lasts(
		{
			band: {
				...burningUp(of),
				from: 0.85,
				to: 0.55,
				rise: 1.5,
				bulge: 0.1,
				repeat: [2, 1],
				spin: 0.3,
				alpha: 0.9,
				fadeIn: 0.15,
				fade: 0.3
			}
		},
		moting(of, 12, 0.22, { up: 2.4 }),
		{ light: { color: of.body, intensity: 0.5, range: 3.5, fade: 0.3, flicker: 0.3 } }
	)
const VENOM: Palette = { deep: '#22400c', body: '#7ac82c', light: '#c8f870', heart: '#f4ffd0' }
const poisoned = lasts(
	...halo(VENOM, 0.95, 1.1),
	moting(VENOM, 14, 0.42, { radius: 0.6, up: 1 }),
	clouding('#86c038', 9, 0.9, 0.35, 0.9, { shape: { type: 'cylinder', radius: 0.6, height: 1.6 }, lit: false, alpha: [0.7, 0], front: BEFORE })
)
const bleeding = lasts(
	{
		offset: [0, 1, 0],
		particles: {
			...own('drop'),
			shape: { type: 'cylinder', radius: 0.6, height: 0.9 },
			rate: 22,
			lifetime: [0.45, 0.7],
			speed: [0.3, 1.2],
			gravity: 7,
			billboard: 'stretched',
			stretch: [1.2, 2.2],
			size: [0.42, 0.2],
			color: [hot('#ff3038', 1.4), hot('#c01018', 1.2)],
			blend: 'alpha',
			front: BEFORE * 1.3
		}
	},
	...halo({ deep: '#500008', body: '#c01a20', light: '#ff5a50', heart: '#ffd0c0' }, 0.85, 0.9)
)
/** Less comes back to who has it: a torn heart */
const wounded = lasts(over(mine('sign_wound'), '#ff6a6a', 0.7))
/** Less stands between them and a blow: cracks that run round them */
const exposed = (of: Palette): FxDef =>
	lasts(
		{ ...dome(of, own('goldseams'), { alpha: 0.75, spin: 0.15, repeat: [3, 1], color: of.body, far: of.light }) },
		moting(of, 4, 0.14, { up: -0.8 })
	)
const shielded = (of: Palette): FxDef => lasts(dome(of), { ...dome(of, mine('film'), { spin: -0.18, from: 1, to: 0.2, alpha: 0.5, far: of.light }) })
const hardened = (of: Palette): FxDef =>
	lasts(
		{
			offset: [0, 0.35, 0],
			band: {
				...own('goldseams'),
				from: 0.72,
				to: 0.62,
				rise: 1.3,
				bulge: 0.12,
				repeat: [3, 1],
				spin: 0.4,
				color: hot(of.light, 1.6),
				far: hot(of.body, 1.4),
				fadeIn: 0.15,
				fade: 0.25
			}
		},
		...halo(of)
	)
const unseen = lasts({
	band: {
		...mine('veil'),
		from: 0.8,
		to: 0.35,
		rise: 2.1,
		bulge: 0.25,
		repeat: [2, 1],
		spin: 0.5,
		color: '#c4b4e8',
		alpha: 0.4,
		fadeIn: 0.3,
		fade: 0.3
	}
})
const untouchable = lasts(dome(gold, mine('film'), { alpha: 0.9 }), {
	band: { ...own('beams'), from: 0.9, to: 0.8, rise: 1.6, repeat: [3, 1], spin: 0.8, color: gold.light, alpha: 0.5, fadeIn: 0.1, fade: 0.3 }
})

// ---- what happens to anybody

/** A last hit's glint: a coin that leaps up and is gone */
const goldUp = once(
	{
		offset: [0, 0.9, 0],
		particles: {
			...mine('coin'),
			direction: [
				[-0.2, 1, -0.2],
				[0.2, 1, 0.2]
			],
			bursts: [{ at: 0, count: 5 }],
			lifetime: [0.55, 0.75],
			speed: [4.5, 6.5],
			gravity: 11,
			size: [
				[0, 0.35],
				[0.2, 0.62],
				[1, 0.42]
			],
			rotation: [-3, 3],
			color: hot('#ffc23a', 1.3),
			alpha: [
				[0, 1],
				[0.8, 1],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE
		}
	},
	...before(1.1, flare(gold, 1.9, 0.16), sparks(gold, { count: 8, speed: 4, size: 0.12, life: 0.5 }))
)

/** A crown of light that goes up round whoever rises a level, and the sign of it on the ground */
const levelUp = once(
	stamp(
		'../centuries/fx/sigil_crown',
		[
			[0, gold.heart],
			[0.4, gold.light],
			[1, gold.body]
		],
		1.7,
		1.5,
		{ ...mine('sigil_crown'), spin: 0.5 }
	),
	shock(gold, 2.6, 0.6),
	...after(0.12, shock(gold, 1.9, 0.5)),
	{
		for: 1.1,
		band: {
			...own('beams'),
			from: 0.95,
			to: 1.05,
			rise: [
				[0, 0.3],
				[0.25, 3.3],
				[1, 3.8]
			],
			repeat: [3, 1],
			spin: 1.4,
			color: gold.light,
			far: gold.body,
			alpha: [
				[0, 0],
				[0.15, 1],
				[0.6, 0.8],
				[1, 0]
			]
		}
	},
	shaft(gold, 1.5, 5, 0.7),
	rising(gold, 1, 26, 1.3, 0.22),
	lit(gold.body, 2, 7, 0.9)
)
/** A hero falls: the light goes out of them, up, and the ground takes them */
const falls = (of: Palette): FxDef =>
	once(
		...raised(1, flare(of, 3, 0.22)),
		shock(of, 3.4, 0.7),
		...after(0.1, shock({ deep: '#3a3038', body: '#5a4c54', light: '#7a6a70', heart: '#a89a98' }, 3, 0.9, { solid: true, broad: 0.4 })),
		cloud('#6a5c62', 8, 1.2, 3, 1.4),
		shaft(of, 1.6, 7, 1.3),
		...after(0.15, rising(of, 0.9, 34, 1.9, 0.26)),
		...cracked(1.5, 7),
		lit(of.body, 2.6, 8, 1),
		{ shake: { strength: 0.3, time: 0.35 } }
	)
/** The way home opens under them, brighter until they go */
const recall: FxDef = {
	params: { time: 6 },
	loop: false,
	stop: 'fade',
	fade: 0.3,
	parts: [
		{
			for: (p) => p.time as number,
			band: {
				shape: 'along',
				...mine('sigil_crown'),
				ground: true,
				from: [
					[0, -0.6],
					[0.08, -1.5]
				],
				to: [
					[0, 0.6],
					[0.08, 1.5]
				],
				width: [
					[0, 1.2],
					[0.08, 3]
				],
				spin: [
					[0, 0.4],
					[1, 3]
				],
				color: cold.light,
				alpha: [
					[0, 0],
					[0.08, 0.8],
					[1, 1]
				],
				fade: 0.3
			}
		},
		{
			for: (p) => p.time as number,
			band: {
				...own('beams'),
				from: 1.25,
				to: 1.15,
				rise: [
					[0, 0.2],
					[0.8, 1.6],
					[1, 4]
				],
				repeat: [3, 1],
				spin: 0.8,
				color: cold.light,
				far: cold.body,
				alpha: [
					[0, 0],
					[0.15, 0.55],
					[1, 1]
				],
				fade: 0.3
			}
		},
		{ for: (p) => p.time as number, ...moting(cold, 14, 0.2, { radius: 1.1, high: 0.3, up: 1.6 }) },
		{ for: (p) => p.time as number, light: { color: cold.body, intensity: 0.7, range: 5, fade: 0.3 } }
	]
}
const returns = once(
	shaft(cold, 2, 8, 0.7),
	...raised(1, flare(cold, 2.6, 0.2)),
	shock(cold, 2.8, 0.55),
	rising(cold, 1, 28, 1.3, 0.24),
	...feathers(['#ffffff', '#cfe0f4'], 8, 0.36, { high: 1.4 }),
	lit(cold.body, 2, 7, 0.7)
)

/** A tower's shot, where it lands, and the tower coming down: the light in it goes out over the ground, and the ground breaks */
const towerLands = (of: Palette): FxDef =>
	once(...impact(of, 1.5), shock(of, 1.6, 0.35, { solid: true }), stained('#1a120cb0', 0.9, 2.5), {
		light: { color: of.body, intensity: 0.7, range: 4, fade: 0.25 }
	})
const towerFalls = (of: Palette): FxDef => ({
	range: 90,
	parts: [
		shaft(of, 3, 14, 1.1),
		...raised(3, flare(of, 7, 0.22)),
		shock(of, 8, 0.8, { solid: true, broad: 0.3 }),
		...after(0.5, shock({ ...of, light: '#e8d8b8', body: '#b09a78' }, 6, 1.1, { broad: 0.4 }), ...cracked(3.5, 9)),
		...shards(['#8a8378', '#5f5a55', of.body], 30, 0.7, { high: 2.5, speed: 9, wide: 1.5 }),
		{ light: { color: of.body, intensity: 2, range: 14, fade: 1 } },
		{ shake: { strength: 0.5, time: 0.9 } }
	]
})
export const towers = {
	sworn: { flies: missile(amber, 0.42, { rate: 20 }), lands: towerLands(amber), falls: towerFalls(amber) },
	forsworn: { flies: missile(cold, 0.42, { rate: 20 }), lands: towerLands(cold), falls: towerFalls(cold) }
}

export const effects: Effects = {
	'st:stunned': stunned(gold),
	'st:silenced': silenced,
	'st:feared': feared,
	'st:charmed': charmed,
	'st:marked': marked('#ff5a48'),
	'st:slowed': slowed(plain),
	'st:chilled': slowed(cold),
	'st:hasted': hasted({ deep: '#1c5a3a', body: '#5ad0a0', light: '#c8ffe8', heart: '#ffffff' }),
	'st:rooted': rooted({ deep: '#2a3a14', body: '#8a9a4a', light: '#e0f090', heart: '#fbffe0' }),
	'st:chained': rooted(plain),
	'st:airborne': airborne,
	'st:burning': burning(slag),
	'st:poisoned': poisoned,
	'st:bleeding': bleeding,
	'st:wounded': wounded,
	'st:exposed': exposed(fierce),
	'st:shielded': shielded(storm),
	'st:shield-breaks': once(...breaks(storm)),
	'st:hardened': hardened(gold),
	'st:stronger': { loop: true, parts: stronger(fierce) },
	'st:magic': { loop: true, parts: stronger(storm) },
	'st:mending': { loop: true, parts: [...stronger(mending), moting(mending, 6, 0.2)] },
	'st:unseen': unseen,
	'st:untouchable': untouchable,

	'rc:crit': once(...slashed(fierce, 1.35), ...before(1.1, flare(fierce, 2.6, 0.16)), { flash: { color: '#ffd8a0', time: 0.12 } }, { shake: 0.08 }),
	'rc:hit': once(...impact(plain, 0.9)),
	'rc:cut': once(...slashed(plain, 0.9)),
	'rc:mend': once(...mends(mending)),
	'rc:shield': once(closes(storm), ...raised(1.1, flare(storm, 1.6, 0.15))),
	'rc:gold': goldUp,
	'rc:levelup': levelUp,
	'rc:falls': falls(cold),
	'rc:falls.enemy': falls(amber),
	'rc:recall': recall,
	'rc:returns': returns,
	'rc:blink': once(
		...raised(1, flare(moon, 1.9, 0.16), motes(moon, 18, 0.2)),
		gust(moon.light, 0.8, 2, 0.35, 9),
		shock(moon, 1.5, 0.35),
		cloud(['#cfc4e4', '#8a7cac'], 4, 0.8, 1.6, 0.7)
	),
	'rc:cleanse': once(...mends(water, 4), ...raised(1, drops(water, { count: 16, speed: 5, size: 0.2 })), shock(water, 1.9, 0.4)),
	'rc:burst': once(...impact(bile, 1.3), ...dustedAway())
}
function dustedAway(): FxPart[] {
	return [cloud('#8a7c68', 5, 0.9, 2.4, 0.8), shock(plain, 1.8, 0.35)]
}

const red = '#ff6a50'
const pale = '#d8e8f4'
const magic = '#9ac0ff'
const good = '#ffe6a0'
/** Every state of the mode's own, and of items and vows, that is no hero's. A state with no word here falls back by what it does (`fallback.ts`) */
export const spells: Spells = {
	'rc.stunned': wears(good, 'st:stunned'),
	'rc.thrown': wears(pale, 'st:airborne'),
	'rc.rooted': wears('#c8e070', 'st:rooted'),
	'rc.slowed': wears(pale, 'st:slowed'),
	'rc.charred': wears(red, 'st:burning'),
	'rc.marked': wears(red, 'st:marked'),
	'rc.outward': wears(good, 'st:hasted'),
	'rc.bone.salt': wears(magic, 'st:shielded', 'st:shield-breaks'),
	'rc.bone.storm': wears(good, 'st:hasted'),
	'rc.bone.dusk': wears(magic, undefined),
	// (told elsewhere, or nothing to look at)
	...Object.fromEntries(
		['grown', 'unmoved', 'bearing', 'lamped', 'inside', 'left', 'young', 'armstrong', 'likeness', 'called', 'underfoot', 'snapped'].map((id) => [
			`rc.${id}`,
			wears(pale)
		])
	)
}
