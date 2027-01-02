/** How the top's heroes' abilities and states look (`heroes/top.ts`). Names of effects begin with the hero's: `<hero>:<what>` */
import type { FxDef, FxPart } from '@v12-engine/client'
import { gold, PALETTES } from './colors'
import {
	after,
	before,
	BREAST,
	breaks,
	closes,
	cloud,
	cold,
	cooling,
	cracked,
	dome,
	drops,
	dusted,
	fade,
	fan,
	flare,
	footed,
	furrowed,
	gather,
	halo,
	hot,
	impact,
	kindled,
	lit,
	mine,
	missile,
	moting,
	motes,
	over,
	own,
	pooled,
	raised,
	reach,
	ribbon,
	ringWall,
	rising,
	shaft,
	shards,
	shock,
	slashed,
	sparks,
	splash,
	stab,
	stamp,
	sweep,
	tail,
	tied
} from './parts'
import { CHEER, CHOP, type Effects, SLICE, spell, type Spells, SPIN, STAB, ULTIMATE, wears } from './style'

const once = (...parts: FxPart[]): FxDef => ({ parts })
const lasts = (...parts: FxPart[]): FxDef => ({ loop: true, parts })
const shakes = (strength: number, time = 0.3): FxPart => ({ shake: { strength, time } })
/** What a blow is swung with, while it is being swung: light drawn in to it, and the trail of where it goes */
const swung = (of: typeof gold, size = 1): FxDef => once(gather(of, 1.1 * size, 46, 0.18), kindled(of, 1.2 * size), ribbon(of.light, 0.6 * size, 0.3))

// ---- Orsen, the Tidesworn: the sea, his anchor and its rope

const sea = PALETTES.tidesworn
const ROPE = '#e8cc98'

const orsen: Effects = {
	'tidesworn:counted': lasts(footed('sigil_tide', fade(sea.light, 0.4), 1, { spin: 0.25 })),
	'tidesworn:struck': once(...before(1.1, drops(sea, { count: 14, speed: 6, size: 0.26 })), ...impact(sea, 1.1)),
	'tidesworn:coils': once(gather(sea, 1, 40, 0.16), kindled(gold, 0.9)),
	'tidesworn:hook': missile(sea, 0.34, { model: ['fx_anchor', 0.5], rate: 34, bits: { ...own('drop'), gravity: 7 }, long: 6 }),
	'tidesworn:line': lasts(tied('rope', hot(ROPE, 1.3), 0.32, { ripple: { height: 0.18, length: 2.2, speed: 3 } })),
	'tidesworn:hooked': once(...impact(sea, 1.4), ...before(1.1, drops(sea, { count: 18, speed: 7, size: 0.28 })), {
		for: 0.45,
		offset: [0, 0.9, 0],
		band: { ...own('rope'), from: [1.8, 0.75], to: [1.9, 0.82], rise: 0.2, repeat: [8, 1], spin: 9, color: ROPE, lit: true, fade: 0.1 }
	}),
	// (three turns of it round whoever is roped, and the rope itself goes back to him)
	'tidesworn:roped': lasts(
		...[0.55, 0.85, 1.15].map((high, i): FxPart => ({
			offset: [0, high, 0],
			band: {
				...own('rope'),
				from: 0.98,
				to: 1.02,
				rise: 0.24,
				tip: i % 2 ? 0.14 : -0.12,
				repeat: [8, 1],
				color: hot(ROPE, 1.3),
				lit: true,
				fadeIn: 0.1,
				fade: 0.2
			}
		})),
		footed('sigil_tide', fade(sea.light, 0.7), 0.9, { spin: -0.5 })
	),
	'tidesworn:tether': lasts(tied('rope', hot(ROPE, 1.3), 0.34)),
	// a stamp and a call: the ring comes in to him
	'tidesworn:standfast': once(
		flare(gold, 2.6, 0.16),
		stamp('sigil_tide', cooling(gold), 2.2, 1.2, {
			spin: [
				[0, 3],
				[0.3, 0.3],
				[1, 0]
			]
		}),
		shock({ ...gold, body: '#e8704a' }, 4, 0.5, { from: 1.1, solid: true, broad: 0.3 }),
		...after(0.15, reach('#ffb08a', 4, 0.6)),
		ringWall('chain', gold, 1.5, 0.5, 0.9, { repeat: [14, 1], spin: 3, color: gold.light, lit: true }),
		...dusted('#c9b48c', 2.2, 5),
		lit(gold.body, 1, 6, 0.4),
		shakes(0.12)
	),
	'tidesworn:highshield': lasts(dome(sea, mine('film'), { spin: 0.4 }), {
		offset: [0, 0.1, 0],
		band: {
			...own('wavecrest'),
			from: 0.98,
			to: 1.05,
			rise: 0.5,
			repeat: [3, 1],
			spin: 1.2,
			color: hot(sea.light, 1.2),
			far: '#ffffff',
			alpha: 0.8,
			fadeIn: 0.15,
			fade: 0.25
		}
	}),
	'tidesworn:highshield-breaks': once(...breaks(sea, [sea.light, sea.body], 8), ...before(1.1, drops(sea, { count: 18, speed: 5, size: 0.26 })))
}

// ---- Aldrec: what drowned in the harbour, and the cold light of a crown

const harbour = PALETTES.aldrec
const DARK = '#061a20'
const KNEE = 5

const aldrec: Effects = {
	'aldrec:draws': once(gather(harbour, 1.6, 60, 0.2), kindled(cold, 1.5), ribbon(harbour.light, 0.9, 0.35)),
	// (the harbour comes up round his feet as the blade goes back)
	'aldrec:stirs': once({
		for: (p) => p.time,
		band: { ...own('ripplering'), ground: true, from: [3.4, 0.5], to: [4.2, 1.1], repeat: [5, 1], color: harbour.light, alpha: [0, 0.9] }
	}),
	'aldrec:keelcut': once(
		...sweep(harbour, 4.2, 2.8, 0.42, { high: 1, inner: 0.6 }),
		...after(0.1, fan(harbour, 4.2, 2.8, 0.55, { ...own('wavecrest'), repeat: [4, 1] })),
		// (from here on it cuts deepest: the edge that is left shining)
		{
			at: 0.12,
			for: 0.5,
			band: {
				...mine('aim_fill'),
				ground: true,
				from: 2.7,
				to: 4.2,
				arc: 2.8,
				ends: 0.04,
				color: hot(harbour.light, 1.6),
				alpha: [
					[0, 0.8],
					[0.3, 0.45],
					[1, 0]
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
	'aldrec:kingsword': once(
		...raised(BREAST, flare(cold, 3, 0.15)),
		stamp('sigil_crown', cooling(cold), 2.4, 1.7, { ...mine('sigil_crown'), spin: 0.12 }),
		shock(cold, 4, 0.55, { broad: 0.3 }),
		...after(0.12, shock(harbour, 4.1, 0.8, { solid: true, broad: 0.3, picture: 'ripplering' })),
		shaft(cold, 1.6, 6, 0.8),
		splash(harbour, 5, 1.5, 1.6),
		rising(cold, 3, 24, 1.2),
		lit(cold.body, 1.2, 8, 0.7),
		shakes(0.12)
	),
	'aldrec:ordered': lasts(...halo(harbour, 0.95, 1), over(mine('sign_crown'), hot(cold.light, 1.3), 0.5), moting(cold, 7, 0.22)),
	'aldrec:guarding': lasts(...halo(harbour, 0.9, 0.9), moting(harbour, 6, 0.2)),
	'aldrec:court': once(
		{
			for: (p) => p.time,
			...pooled(fade(DARK, 0.75), KNEE, {
				alpha: [
					[0, 0],
					[1, 0.9]
				]
			})
		},
		{
			for: (p) => p.time,
			band: { ...own('ripplering'), ground: true, from: [KNEE - 0.5, 0.8], to: [KNEE, 1.4], repeat: [6, 1], color: harbour.light, alpha: [0.3, 1] }
		},
		gather(harbour, 2.2, 60, 0.26)
	),
	// the harbour stands up all round, as far as it reaches, and comes down on them
	'aldrec:knee': once(
		...raised(BREAST, flare(cold, 4.4, 0.18)),
		ringWall('wavecrest', harbour, KNEE - 0.3, 3, 1, { repeat: [7, 1], spin: 0.5, color: hot(harbour.body, 1.3), far: '#ffffff' }),
		{
			for: 2.6,
			...pooled(fade(DARK, 0.7), KNEE, {
				alpha: [
					[0, 0],
					[0.08, 1],
					[0.7, 0.7],
					[1, 0]
				]
			})
		},
		stamp(
			'sigil_crown',
			[
				[0, hot(cold.heart, 1.8)],
				[0.3, hot(cold.light, 1.6)],
				[1, hot(cold.body, 1.2)]
			],
			KNEE * 0.72,
			2.4,
			{ ...mine('sigil_crown'), spin: 0.06 }
		),
		...[0, 0.16, 0.32].flatMap((at) => after(at, shock(harbour, KNEE, 0.8, { solid: true, broad: 0.22, picture: 'ripplering' }))),
		...after(0.08, reach(hot(cold.light, 1.4), KNEE, 1.6)),
		shaft(cold, 2.4, 9, 1),
		splash(harbour, 12, 2, 3.8),
		drops(harbour, { count: 56, speed: 10, size: 0.34, wide: 3 }),
		rising(cold, KNEE - 0.6, 40, 1.8),
		lit(cold.body, 2, 12, 1.2),
		shakes(0.42, 0.5)
	),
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

// ---- Maren: the reef that grew on her, and her pike

const reef = PALETTES.reefpiker
const foam = PALETTES.tidesworn
const CORAL = [reef.body, reef.light, '#c9405a']
/** Coral standing up in a ring */
const hedge = (from: number, high: number, more = {}): FxPart => ({
	band: {
		...mine('coral'),
		from,
		to: from * 1.08,
		rise: high,
		repeat: [Math.max(3, Math.round(from * 4)), 1],
		color: hot(reef.body, 1.25),
		far: hot(reef.light, 1.3),
		fadeIn: 0.12,
		fade: 0.2,
		...more
	}
})

const maren: Effects = {
	'reefpiker:set': once(gather(reef, 0.9, 40, 0.15), kindled(reef, 1)),
	'reefpiker:thrust': once(
		...stab(reef, 5.5, 0.5, 0.34, 1.3),
		furrowed(5.5, 0.45, 1.8),
		{ offset: [0, 1.3, 5.3], ...flare(reef, 1.7, 0.16) },
		{
			offset: [0, 1, 1],
			...sparks(reef, {
				count: 22,
				speed: 13,
				size: 0.2,
				life: 0.4,
				way: [
					[-0.2, 0, 0.8],
					[0.2, 0.25, 1]
				]
			})
		}
	),
	'reefpiker:run-through': once(...impact(reef, 1.3), ...raised(1.1, ...shards(CORAL, 6, 0.28, { high: 0.2, speed: 4, wide: 0.3 }))),
	'reefpiker:pricked': lasts(hedge(0.85, 0.6), footed('sigil_tide', fade(reef.body, 0.5), 0.9)),
	'reefpiker:grows': once(closes(reef), ...dusted('#e8b8a8', 1.5, 4), ...shards(CORAL, 8, 0.28, { high: 0.3, speed: 3.5, wide: 0.9 })),
	'reefpiker:reef': lasts(hedge(1, 1.15), dome(reef, mine('coral'), { repeat: [3, 1], rise: 2.2, alpha: 0.38 }), moting(reef, 5, 0.18)),
	'reefpiker:crumbles': once(...breaks(reef, CORAL, 10)),
	// it is broken, and goes off as far as it cuts
	'reefpiker:bursts': once(
		...raised(BREAST, flare(reef, 3.2, 0.16)),
		shock(reef, 3.2, 0.4, { solid: true, broad: 0.45 }),
		{
			for: 0.55,
			...hedge(2.9, 1, {
				from: [
					[0, 0.8],
					[0.3, 2.9],
					[1, 3]
				],
				to: [
					[0, 0.9],
					[0.3, 3.1],
					[1, 3.2]
				],
				rise: [
					[0, 0.5],
					[0.3, 1.3],
					[1, 0.2]
				],
				repeat: [9, 1]
			})
		},
		...shards(CORAL, 24, 0.4, { high: 1, speed: 8, wide: 0.8 }),
		lit(reef.body, 1, 6, 0.3),
		shakes(0.16, 0.2)
	),
	'reefpiker:vault': {
		loop: true,
		stop: 'fade',
		fade: 0.2,
		parts: [
			{ offset: [0, 1.1, 0], ...tail(reef, 3.4, 1.5, { alpha: 0.8 }) },
			{ offset: [0, 1.2, 0], ...ribbon(reef.light, 0.5, 0.35) }
		]
	},
	'reefpiker:lands': once(...dusted('#d8b89c', 1.5, 6), shock(reef, 1.5, 0.35), ...shards(CORAL, 6, 0.24, { high: 0.2, speed: 4, wide: 0.5 })),
	// the line: water thrown up along it as it is drawn, then a hedge of coral and the sea's edge that stays
	'reefpiker:saltmarsh': once(
		...[-3.4, -1.15, 1.15, 3.4].flatMap((x, i) => after(Math.abs(i - 1.5) * 0.05, { ...splash(foam, 2, 1.9, 0.6, 0.6), offset: [x, 0.8, 0] })),
		{
			for: 0.5,
			offset: [0, 0.1, 0],
			band: {
				shape: 'along',
				...own('tail'),
				ground: true,
				turn: Math.PI / 2,
				from: -4.5,
				to: 4.5,
				width: [
					[0, 0.8],
					[0.3, 3],
					[1, 3.6]
				],
				color: hot(foam.light, 1.4),
				ends: 0.1,
				alpha: [
					[0, 1],
					[1, 0]
				]
			}
		},
		lit(reef.body, 1, 7, 0.4),
		shakes(0.25, 0.3)
	),
	'reefpiker:line': lasts(
		...[1, -1].map((way): FxPart => ({
			band: {
				shape: 'along',
				...own('wavecrest'),
				ground: true,
				turn: (way * Math.PI) / 2,
				from: -4.5,
				to: 4.5,
				width: 1.1,
				every: 3,
				color: hot(foam.light, 1.3),
				far: '#ffffff',
				ends: 0.04,
				alpha: 0.8,
				fadeIn: 0.15,
				fade: 0.3
			},
			offset: [0, 0, way * 0.3]
		})),
		// (clumps of it all along, so that it stands whichever way it is looked at)
		...[-4, -2.4, -0.8, 0.8, 2.4, 4].map((x, i): FxPart => ({
			...hedge(0.42, i % 2 ? 1.7 : 1.25, { to: 0.78, repeat: [2, 1], spin: 0 }),
			offset: [x, 0, i % 2 ? 0.1 : -0.1]
		})),
		{
			offset: [0, 0.3, 0],
			particles: {
				...own('drop'),
				shape: { type: 'box', size: [9, 0.2, 0.3] },
				direction: [
					[-0.1, 1, -0.3],
					[0.1, 1, 0.3]
				],
				rate: 60,
				lifetime: [0.4, 0.7],
				speed: [2, 4.5],
				gravity: 9,
				size: [
					[0, 0.16, 0.32],
					[1, 0.06]
				],
				color: foam.light,
				blend: 'alpha'
			}
		}
	),
	'reefpiker:behind': lasts(...halo(foam, 0.9, 1.1))
}

// ---- Corm, the Glazewarden: a jar, its lid, and the fire it came out of

const glaze = PALETTES.glazewarden
const WARE = ['#c8642c', '#f2c678', '#3c8a94']
const LID = 1.9
const jar = (more = {}): FxPart => dome(glaze, mine('glaze'), { repeat: [2, 1], ...more })

const corm: Effects = {
	'glazewarden:heaves': swung(glaze),
	// the lid comes down: its seal in the ground, as wide as it is
	'glazewarden:lid': once(
		flare(glaze, 2.8, 0.14),
		{
			for: 0.16,
			offset: [0, 0, 0],
			band: {
				...mine('glaze'),
				from: LID,
				to: 0.2,
				rise: [
					[0, 3.2],
					[1, 0.3]
				],
				repeat: [4, 1],
				color: hot(glaze.body, 1.3)
			}
		},
		...after(
			0.1,
			stamp('sigil_kiln', cooling(glaze), LID, 0.9),
			shock(glaze, LID * 1.02, 0.35, { solid: true, broad: 0.4 }),
			...cracked(LID, 2.5, glaze),
			...shards(WARE, 14, 0.34, { high: 0.2, speed: 6, wide: 1 }),
			cloud(['#d8b890d0', '#a88c6840'], 6, 1.2, 3, 0.8),
			lit(glaze.body, 1, 5, 0.3),
			shakes(0.25, 0.25)
		)
	),
	'glazewarden:wet': lasts(pooled(hot(glaze.body, 1.4), LID, { ...mine('glaze'), alpha: 0.85, spin: 0.15 }), {
		particles: {
			...own('drop'),
			shape: { type: 'cylinder', radius: LID * 0.85, height: 0.1 },
			direction: [0, 1, 0],
			rate: 12,
			lifetime: [0.4, 0.7],
			speed: [0.5, 1.4],
			size: [
				[0, 0.06],
				[1, 0.2]
			],
			color: glaze.light,
			blend: 'alpha'
		}
	}),
	'glazewarden:struck': once(...impact(glaze, 1.2), ...raised(1, ...shards(WARE, 6, 0.26, { high: 0.2, speed: 4, wide: 0.3 }))),
	'glazewarden:glazeguard': once(closes(glaze), ...before(1.1, flare(glaze, 2.2, 0.15)), shock(glaze, 1.9, 0.4), lit(glaze.body, 0.8, 5, 0.4)),
	'glazewarden:glazed': lasts(jar({ alpha: 0.5, spin: 0.35 }), ...halo(glaze, 1)),
	'glazewarden:cracks': once(...breaks(glaze, WARE, 14), ...dusted('#d8b890', 1.3, 3)),
	// he rolls: the jar turning about him, the ground torn up behind it
	'glazewarden:rolls': {
		loop: true,
		stop: 'fade',
		fade: 0.25,
		parts: [
			{
				offset: [0, 1.5, 0],
				band: {
					...own('wind'),
					from: 1.5,
					to: 1.55,
					rise: 0.9,
					roll: Math.PI / 2,
					repeat: [2, 1],
					spin: 14,
					color: hot(glaze.light, 1.3),
					alpha: 0.8,
					fadeIn: 0.08
				}
			},
			{ offset: [0, 1, -0.4], ...tail(glaze, 4.2, 2.2, { alpha: 0.8 }) },
			{
				offset: [0, 0.2, -0.8],
				particles: {
					...own('billow'),
					flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true },
					rate: 26,
					lifetime: [0.4, 0.8],
					speed: [0.4, 1.4],
					direction: [
						[-0.5, 0.3, -1],
						[0.5, 1, -0.3]
					],
					size: [
						[0, 0.6],
						[1, 1.7]
					],
					color: ['#d8b890c0', '#a88c6800'],
					blend: 'alpha'
				}
			}
		]
	},
	'glazewarden:stops': once(
		...dusted('#d8b890', 1.7, 7),
		shock(glaze, 1.7, 0.35, { solid: true }),
		...shards(WARE, 10, 0.3, { high: 0.3, speed: 5, wide: 0.7 }),
		shakes(0.18, 0.2)
	),
	'glazewarden:lifts': once(gather(glaze, 1.6, 60, 0.2), kindled(glaze, 1.6)),
	// whoever it is goes into the jar: the kiln opens under them, and the lid shuts
	'glazewarden:takenin': once(
		stamp('sigil_kiln', cooling(glaze), 2.3, 1.2, {
			spin: [
				[0, 6],
				[0.4, 0.6],
				[1, 0]
			]
		}),
		...before(1.2, flare(glaze, 3.4, 0.18)),
		shock(glaze, 2.8, 0.45, { from: 1.2, solid: true, broad: 0.35 }),
		ringWall('beams', glaze, 1.5, 3.2, 0.9, { repeat: [4, 1], spin: 2, color: hot(glaze.light, 1.5) }),
		closes(glaze, 0.5),
		...after(0.3, ...shards(WARE, 14, 0.34, { high: 0.5, speed: 5, wide: 1 }), shock(glaze, 2.6, 0.4)),
		rising(glaze, 1.8, 24, 1.2),
		lit(glaze.body, 1.6, 8, 0.7),
		shakes(0.25, 0.3)
	),
	'glazewarden:inside': lasts(jar({ alpha: 0.95, spin: 0.5 }), ...halo(glaze, 1.1, 1.6), moting(glaze, 8, 0.24)),
	'glazewarden:out': once(...breaks(glaze, WARE, 18), shock(glaze, 2, 0.4, { solid: true }), ...before(1.1, flare(glaze, 2.4, 0.15)))
}

// ---- Liss, the Veildancer: a moth's wing, moonlight, silk

const moth = PALETTES.veildancer
const MOON = { deep: '#54489a', body: '#b8a8f0', light: '#f4ecff', heart: '#ffffff' }
const DUST = moth

const liss: Effects = {
	'veildancer:curtain': lasts(moting(DUST, 5, 0.18), footed('sigil_moth', fade(moth.light, 0.45), 0.9, { spin: 0.3 })),
	'veildancer:through': {
		loop: true,
		stop: 'fade',
		fade: 0.25,
		parts: [
			{ offset: [0, 1.5, 0.6], ...tail(MOON, 4.6, 1.9) },
			{ offset: [-0.7, 1.9, 0], ...ribbon(moth.light, 0.35, 0.45) },
			{ offset: [0.7, 1.1, 0], ...ribbon(moth.body, 0.35, 0.45) },
			{ offset: [0, 0.6, 0], ...moting(DUST, 40, 0.24, { radius: 0.5, high: 1.6, up: 0.4 }) }
		]
	},
	'veildancer:cuts': once(...slashed(MOON, 0.95), ...before(1.1, motes(DUST, 14, 0.24, { speed: 4 }))),
	'veildancer:cut': lasts(over(own('moth'), hot(moth.light, 1.2), 0.42)),
	'veildancer:draws': once(closes(MOON, 0.3), ...before(1.1, motes(DUST, 22, 0.26, { speed: 4 })), shock(MOON, 1.7, 0.35)),
	'veildancer:veil': lasts(
		dome(MOON, mine('veil'), { spin: 2.6, alpha: 0.45 }),
		{
			offset: [0, 0.1, 0],
			band: {
				...own('silk'),
				from: 1.05,
				to: 1.2,
				rise: 0.9,
				repeat: [2, 1],
				spin: -3.4,
				color: hot(moth.light, 1.2),
				alpha: 0.6,
				fadeIn: 0.08,
				fade: 0.2
			}
		},
		moting(DUST, 16, 0.22)
	),
	'veildancer:unveils': once(...before(1.1, motes(DUST, 16, 0.24, { speed: 3 })), shock(MOON, 1.4, 0.3)),
	// both tails sweep all the way round: the inner sheet of silk, and the outer edge where it cuts
	'veildancer:moontails': once(
		...[0, Math.PI].map((turn): FxPart => ({
			offset: [0, turn ? 1.5 : 0.7, 0],
			for: turn ? 0.42 : 0.34,
			band: {
				...own('slash'),
				from: [
					[0, 1],
					[1, 2]
				],
				to: [
					[0, 2.4],
					[0.25, 3.4]
				],
				arc: [
					[0, 1],
					[0.4, 2.3],
					[1, 1.7]
				],
				narrow: 0.9,
				turn,
				spin: 9,
				ends: [0.6, 0.03],
				color: cooling(MOON),
				far: '#ffffff',
				erode: [
					[0, 0],
					[0.5, 0.08],
					[1, 1]
				]
			}
		})),
		{
			for: 0.5,
			band: {
				...mine('aim_fill'),
				ground: true,
				from: 2.1,
				to: 3.4,
				color: hot(MOON.body, 1.3),
				alpha: [
					[0, 0],
					[0.1, 0.16],
					[0.5, 0.12],
					[1, 0]
				]
			}
		},
		{
			for: 0.5,
			band: {
				...own('shockwave'),
				ground: true,
				from: [
					[0, 1.6],
					[0.3, 2.9]
				],
				to: [
					[0, 2],
					[0.3, 3.4]
				],
				repeat: [6, 1],
				spin: 3,
				color: cooling(MOON),
				far: '#ffffff',
				erode: [
					[0, 0],
					[0.4, 0.1],
					[1, 1]
				]
			}
		},
		...raised(0.8, motes(DUST, 30, 0.24, { speed: 7, wide: 1.2, time: 0.9 })),
		lit(moth.body, 0.8, 6, 0.3)
	),
	'veildancer:bows': once(gather(MOON, 1.3, 60, 0.2), kindled(MOON, 1.4)),
	// the lights go down round the two of them, and the moon is on the one
	'veildancer:onlydance': once(
		shaft(MOON, 2.6, 10, 1.1),
		stamp('sigil_moth', cooling(MOON), 2.6, 1.6, {
			spin: [
				[0, 4],
				[0.3, 0.4],
				[1, 0.1]
			]
		}),
		...before(1.2, flare(MOON, 3.6, 0.18)),
		...slashed(MOON, 1.3),
		shock(MOON, 3, 0.55, { broad: 0.35 }),
		{
			for: 0.9,
			offset: [0, 0.1, 0],
			band: {
				...mine('veil'),
				from: [0.9, 2.6],
				to: [1.2, 3],
				rise: [3, 1.4],
				repeat: [4, 1],
				spin: 3,
				color: hot(moth.light, 1.2),
				alpha: [
					[0, 0],
					[0.2, 0.8],
					[1, 0]
				]
			}
		},
		...before(1.2, motes(DUST, 50, 0.3, { speed: 6, time: 1.6, wide: 0.6 })),
		lit(moth.body, 1.6, 9, 0.8),
		shakes(0.2, 0.3)
	),
	'veildancer:partner': lasts(
		footed('sigil_moth', hot(moth.light, 1.3), 1.25, { spin: 0.7 }),
		...halo(MOON, 1.25, 0.9),
		{
			band: {
				...own('beams'),
				from: 1.15,
				to: 1,
				rise: 1.4,
				repeat: [3, 1],
				spin: 0.7,
				color: hot(moth.light, 1.3),
				alpha: 0.55,
				fadeIn: 0.2,
				fade: 0.4
			}
		},
		moting(DUST, 8, 0.24)
	),
	'veildancer:thread': lasts(tied('silk', hot(moth.light, 1.3), 0.3, { scroll: [0.6, 0], alpha: 0.85 })),
	'veildancer:parts': once(...before(1.1, motes(DUST, 18, 0.24, { speed: 3 })), shock(MOON, 1.6, 0.4))
}

export const effects: Effects = { ...orsen, ...aldrec, ...maren, ...corm, ...liss }

/** The crown's own light, in the colour its ground is marked in */
const CROWN = cold.light
export const spells: Spells = {
	// Orsen. The anchor and the wave are the campaign's: as wide here as there
	countedhouses: wears(sea.light),
	breaker: spell(sea.light, CHOP, { winds: 'heaves-anchor', cast: 'breaker', on: 'caster', hits: 'tidesworn:struck' }),
	hawser: spell(sea.light, SLICE, { winds: 'tidesworn:coils', flies: 'tidesworn:hook', line: 'tidesworn:line', hits: 'tidesworn:hooked' }),
	standfast: spell(gold.light, CHEER, { cast: 'tidesworn:standfast', on: 'caster' }),
	highwater: spell(sea.light, ULTIMATE, {
		winds: 'tide-gathers-high',
		stirs: 'tide-draws',
		cast: 'highwater',
		on: 'caster',
		flies: 'wave',
		flat: 0,
		offBody: true,
		hits: 'tidesworn:struck'
	}),
	'rc.counted': wears(sea.light, 'tidesworn:counted'),
	'rc.roped': wears(ROPE, 'tidesworn:roped', undefined, { bond: 'tidesworn:tether' }),
	'rc.highshield': wears(sea.light, 'tidesworn:highshield', 'tidesworn:highshield-breaks'),
	// Aldrec
	keelcut: spell(harbour.light, SLICE, { winds: 'aldrec:draws', stirs: 'aldrec:stirs', cast: 'aldrec:keelcut', on: 'caster', hits: 'aldrec:cut' }),
	drownedlung: spell(harbour.light, 'Drown', { winds: 'harbour-gathers', cast: 'drownedlung', on: 'target' }),
	kingsword: spell(CROWN, 'Command', { winds: 'king-speaks', cast: 'aldrec:kingsword', on: 'caster' }, { quiet: true }),
	knee: spell(harbour.light, 'Command', {
		winds: 'harbour-gathers',
		hands: 'harbour-in-hand',
		stirs: 'aldrec:court',
		cast: 'aldrec:knee',
		on: 'caster',
		hits: 'aldrec:cut'
	}),
	'rc.drowning': wears(harbour.light, 'drowning'),
	'rc.ordered': wears(CROWN, 'aldrec:ordered'),
	'rc.guarding': wears(CROWN, 'aldrec:guarding'),
	'rc.kneeling': wears(CROWN, 'aldrec:kneeling'),
	'rc.risen': wears(CROWN, 'st:chilled'),
	// Maren
	longthrust: spell(reef.light, STAB, { winds: 'reefpiker:set', cast: 'reefpiker:thrust', on: 'caster', hits: 'reefpiker:run-through' }),
	deadreef: spell(
		reef.light,
		CHEER,
		{ cast: 'reefpiker:grows', on: 'caster', strike: 'reefpiker:bursts', hits: 'reefpiker:run-through' },
		{ quiet: true }
	),
	vault: spell(reef.light, undefined, { rushes: 'reefpiker:vault', lands: 'reefpiker:lands' }, { quiet: true }),
	saltmarsh: spell(reef.light, CHOP, { winds: 'reefpiker:set', cast: 'reefpiker:saltmarsh', zone: 'reefpiker:line', hits: 'reefpiker:run-through' }),
	'rc.pricked': wears(reef.light, 'reefpiker:pricked'),
	'rc.deadreef': wears(reef.light, 'reefpiker:reef', 'reefpiker:crumbles'),
	'rc.behindthegap': wears(foam.light, 'reefpiker:behind'),
	// Corm
	lid: spell(glaze.light, CHOP, { winds: 'glazewarden:heaves', cast: 'glazewarden:lid', zone: 'glazewarden:wet', hits: 'glazewarden:struck' }),
	glazeguard: spell(glaze.light, 'Melee_Blocking', { cast: 'glazewarden:glazeguard', on: 'caster' }, { quiet: true }),
	roll: spell(glaze.light, undefined, {
		stirs: 'glazewarden:lifts',
		rushes: 'glazewarden:rolls',
		lands: 'glazewarden:stops',
		hits: 'glazewarden:struck'
	}),
	takenin: spell(glaze.light, SLICE, { winds: 'glazewarden:lifts', cast: 'glazewarden:takenin', on: 'target' }),
	'rc.glazed': wears(glaze.light, 'glazewarden:glazed', 'glazewarden:cracks'),
	'rc.takenalong': wears(glaze.light, 'st:airborne'),
	'rc.sheltered': wears(glaze.light, 'glazewarden:inside', 'glazewarden:out'),
	'rc.takenin': wears(glaze.light, 'glazewarden:inside', 'glazewarden:out'),
	// Liss
	through: spell(moth.light, undefined, { rushes: 'veildancer:through', hits: 'veildancer:cuts' }, { quiet: true }),
	drawnveil: spell(moth.light, SPIN, { cast: 'veildancer:draws', on: 'caster' }, { quiet: true }),
	moontails: spell(moth.light, SPIN, { winds: 'veildancer:bows', cast: 'veildancer:moontails', on: 'caster', hits: 'veildancer:cuts' }),
	onlydance: spell(moth.light, STAB, { winds: 'veildancer:bows', cast: 'veildancer:onlydance', on: 'target' }),
	'rc.curtain': wears(moth.light, 'veildancer:curtain'),
	'rc.cut': wears(moth.light, 'veildancer:cut'),
	'rc.drawnveil': wears(moth.light, 'veildancer:veil', 'veildancer:unveils'),
	'rc.danced': wears(moth.light, 'veildancer:partner', 'veildancer:parts', { bond: 'veildancer:thread' }),
	'rc.dancing': wears(moth.light, 'veildancer:partner', 'veildancer:parts')
}
