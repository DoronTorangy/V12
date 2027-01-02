/** How what Liss does looks (`heroes/liss.ts`): a moth's wing, moonlight, silk */
import type { FxPart, ParticleDef } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	before,
	BREAST,
	closes,
	cooling,
	dome,
	fade,
	flare,
	gather,
	hot,
	kindled,
	lit,
	mine,
	motes,
	moting,
	over,
	own,
	raised,
	ribbon,
	slashed,
	tail,
	tied,
	TORN
} from './parts'
import { SPIN, STAB, type Effects, spell, type Spells, wears } from './style'
import { once, lasts, shakes, swipe } from './topParts'

const moth = PALETTES.veildancer
const MOON = { deep: '#54489a', body: '#b8a8f0', light: '#f4ecff', heart: '#ffffff' }
const DUST = moth

/** Small moths, let go where they are told: they beat their wings and are gone upwards */
const fluttering = (when: Pick<ParticleDef, 'rate' | 'bursts'>): FxPart => ({
	offset: [0, 0.4, 0],
	particles: {
		...own('moth'),
		flipbook: { columns: 2, rows: 2, upright: true, fps: 14, loop: true, random: true },
		shape: { type: 'sphere', radius: 0.7 },
		direction: [
			[-0.6, 0.7, -0.6],
			[0.6, 1, 0.6]
		],
		...when,
		lifetime: [0.9, 1.5],
		speed: [0.8, 1.9],
		noise: 1.3,
		size: [
			[0, 0],
			[0.15, 0.32, 0.5],
			[1, 0.25]
		],
		color: hot(moth.light, 1.3),
		alpha: [
			[0, 1],
			[0.7, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: 1.4
	}
})
/**
 * Cloth left behind, `long` cells back from where the effect is and bellied out `belly` to one side: threads of many lengths side by side, so that its
 * end is ragged and it opens as it hangs. Each is a brush stroke, gathered where she is
 */
const cloth = (belly: number, side: 1 | -1, long: number, wide: number, color: string, far: string, time: number): FxPart[] =>
	[0.8, 1, 0.72, 0.94, 0.62].map((share, i): FxPart => {
		const half = (long * share) / 2
		const out = belly * (0.55 + 0.2 * i)
		const radius = (half * half + out * out) / (2 * out)
		const across = wide * (i % 2 ? 0.45 : 0.75)
		return {
			for: time * (1 - 0.07 * i),
			offset: [-side * (radius - out), 0.9, -half],
			band: {
				...own('tail'),
				from: [
					[0, radius - across * 0.5],
					[1, radius - across * 0.35]
				],
				to: [
					[0, radius + across * 0.5],
					[1, radius + across * 0.85]
				],
				rise: 0.35,
				arc: 2 * Math.asin(half / radius),
				turn: (side * Math.PI) / 2,
				ends: side > 0 ? [0.03, 0.1] : [0.1, 0.03],
				repeat: [side, 1],
				color: hot(i % 2 ? far : color, 1.15),
				soft: 0.18,
				erode: [
					[0, 0.18],
					[0.25, 0.4],
					[1, 1]
				]
			}
		}
	})

export const effects: Effects = {
	'veildancer:curtain': lasts(moting(DUST, 7, 0.2), {
		offset: [0, 0.9, 0],
		band: {
			...own('silk'),
			from: 0.75,
			to: 0.85,
			rise: 0.3,
			arc: 2.2,
			ends: 0.4,
			spin: 2.4,
			color: hot(moth.light, 1.2),
			alpha: 0.6,
			fadeIn: 0.2,
			fade: 0.2
		}
	}),
	'veildancer:through': {
		loop: true,
		stop: 'fade',
		fade: 0.15,
		parts: [
			{ offset: [0, 1.5, 0.6], ...tail(MOON, 3.4, 1.7) },
			{ offset: [0, 0.6, 0], ...moting(DUST, 40, 0.24, { radius: 0.5, high: 1.6, up: 0.4 }) }
		]
	},
	// what she wore on her way hangs in the air behind her, bellied out as cloth is, and comes apart
	'veildancer:slipped': once(
		...cloth(1.1, 1, 5.2, 1.3, moth.light, MOON.light, 0.75),
		...cloth(0.6, -1, 4.4, 1, moth.body, MOON.body, 0.9),
		{ ...motes(DUST, 16, 0.24, { speed: 1.6, time: 1.1, wide: 0.9 }), offset: [0, 1, -2] },
		{ ...fluttering({ bursts: [{ at: 0, count: 4 }] }), offset: [0, 1, -1.6] }
	),
	'veildancer:cuts': once(...slashed(MOON, 0.95), ...before(1.1, motes(DUST, 14, 0.24, { speed: 4 }))),
	'veildancer:cut': lasts(over(own('moth'), hot(moth.light, 1.2), 0.42)),
	'veildancer:draws': once(closes(MOON, 0.3), ...before(1.1, motes(DUST, 26, 0.26, { speed: 4 })), ...raised(BREAST, flare(MOON, 2, 0.12))),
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
	'veildancer:unveils': once(...before(1.1, motes(DUST, 20, 0.24, { speed: 3 }))),
	// she throws both wings open: what comes off their tails are two sickles of moonlight
	'veildancer:moontails': once(
		...[1, -1].flatMap((side): FxPart[] => [
			{
				offset: [side * 0.5, 1, 0],
				for: 0.3,
				band: {
					...own('slash'),
					from: [
						[0, 0.6],
						[1, 1.6]
					],
					to: [
						[0, 1.6],
						[0.25, 2.5]
					],
					arc: [
						[0, 0.6],
						[0.4, 1.7],
						[1, 1.2]
					],
					narrow: 0.9,
					turn: side * 1.2,
					spin: side * 5,
					ends: side > 0 ? [0.6, 0.03] : [0.03, 0.6],
					color: cooling(MOON),
					far: '#ffffff',
					erode: [
						[0, 0],
						[0.5, 0.08],
						[1, 1]
					]
				}
			},
			{
				...motes(DUST, 12, 0.24, {
					speed: 6
				}),
				offset: [side * 0.5, 1, 0]
			}
		]),
		...raised(1, flare(MOON, 2.2, 0.13)),
		lit(moth.body, 0.8, 6, 0.3)
	),
	// one of them in the air: it turns over and over, and dust off a wing falls behind it
	'veildancer:tail': {
		loop: true,
		stop: 'finish',
		parts: [
			...(
				[
					[1, 2.1, 0, MOON.light, 1.7],
					[0.9, 1.7, 2.4, moth.body, 1.3]
				] as const
			).map(([high, wide, turn, color, strong]): FxPart => ({
				offset: [0, high, 0],
				band: {
					shape: 'along',
					...mine('moonblade'),
					from: -wide / 2,
					to: wide / 2,
					width: wide,
					turn,
					spin: 15,
					color: hot(color, strong),
					fadeIn: 0.04,
					fade: 0.12
				}
			})),
			{ offset: [0, 0.9, 0], ...ribbon(MOON.light, 0.9, 0.28) },
			{ offset: [0, 0.8, 0], ...ribbon(moth.body, 1.5, 0.42) },
			// (what it cuts of the grass it goes over)
			{ offset: [0, 0.08, 0], trail: { color: fade(MOON.deep, 0.55), width: 1.5, time: 0.6, soft: true, blend: 'alpha', taper: true } },
			{ offset: [0, 0.9, 0], ...moting(DUST, 30, 0.2, { radius: 0.5, high: 0.3, up: -0.3 }) }
		]
	},
	'veildancer:bows': once(gather(MOON, 1.3, 60, 0.2), kindled(MOON, 1.4)),
	// two cuts that cross, and a curtain is pulled shut behind the one she means
	'veildancer:onlydance': once(
		...before(1.2, flare(MOON, 3, 0.16)),
		...slashed(MOON, 1.7),
		...[1, -1].map((side): FxPart => ({
			for: 0.7,
			offset: [0, 0.1, 0],
			band: {
				...mine('veil'),
				from: 1.5,
				to: 1.75,
				rise: [
					[0, 2.6],
					[1, 2.1]
				],
				arc: [
					[0, 0.25],
					[0.35, 1.5],
					[1, 1.5]
				],
				turn: side * 1.9,
				spin: [
					[0, -side * 7],
					[0.25, -side * 2],
					[0.4, 0]
				],
				ends: 0.25,
				repeat: [1, 1],
				color: hot(moth.light, 1.3),
				far: hot(moth.body, 1.2),
				erode: TORN
			}
		})),
		...before(1.2, motes(DUST, 36, 0.3, { speed: 6, time: 1.4, wide: 0.6 })),
		fluttering({ bursts: [{ at: 0, count: 9 }] }),
		lit(moth.body, 1.4, 8, 0.6),
		shakes(0.2, 0.3)
	),
	// each of the two: dust and moths off the ground where they step, cuts left hanging between them, and a curtain at their back that shuts out the rest
	'veildancer:faces': lasts(
		...(
			[
				[1.45, 2.3, 1.75, 0.8, 0.05, moth.light, moth.body],
				[1.7, 2.1, 1.5, 0.75, -0.07, moth.body, MOON.deep]
			] as const
		).map(([far, arc, high, alpha, drift, color, top]): FxPart => ({
			offset: [0, 0.1, 0],
			band: {
				...mine('veil'),
				from: far,
				to: far + 0.3,
				rise: high,
				arc,
				turn: Math.PI,
				ends: 0.3,
				repeat: [far < 1.5 ? 2 : 1, 1],
				scroll: [drift, 0],
				color: hot(color, 1.25),
				far: hot(top, 1.2),
				alpha,
				fadeIn: 0.35,
				fade: 0.4
			}
		})),
		{ offset: [0, 0.07, 0], trail: { color: fade(moth.light, 0.5), width: 0.9, time: 1.3, soft: true, blend: 'alpha', taper: true } },
		moting(DUST, 16, 0.24, { radius: 0.7, high: 0.3, up: 1.3 }),
		fluttering({ rate: 2.2 }),
		{
			offset: [0, 1.2, 1.1],
			particles: {
				...mine('cut'),
				shape: { type: 'sphere', radius: 0.5 },
				rate: 2.6,
				lifetime: 0.42,
				speed: 0,
				angle: [-0.9, 0.9],
				size: [
					[0, 0.6],
					[0.15, 1.9],
					[1, 2.2]
				],
				color: hot(MOON.light, 1.5),
				alpha: [
					[0, 1],
					[0.4, 0.9],
					[1, 0]
				],
				blend: 'alpha',
				front: 1.4
			}
		}
	),
	// her silk from the one to the other, wound about itself, with a length of veil hung in it
	'veildancer:thread': lasts(
		tied('silk', fade(moth.body, 0.75), 1.25, {
			...mine('veil'),
			every: 1.6,
			scroll: [0.25, 0],
			ripple: { height: 0.22, length: 2.6, speed: 0.6 },
			bulge: -0.2
		}),
		tied('silk', hot(moth.light, 1.5), 0.6, { scroll: [0.6, 0], ripple: { height: 0.3, length: 2.2, speed: 0.9 }, bulge: 0.35 }),
		tied('silk', hot(MOON.body, 1.4), 0.42, { scroll: [-0.8, 0], ripple: { height: 0.34, length: 1.7, speed: -1.1 }, bulge: -0.1 })
	),
	// ---- her blows: a quick cut of silk and light, and the third as if the moon went through them
	...Object.fromEntries(
		(
			[
				['blow', 1, 0.25],
				['blow-back', -1, -0.3]
			] as const
		).map(([name, way, roll]) => [
			`veildancer:${name}`,
			once(swipe(cooling(MOON), moth.body, { length: 2.2, inner: 0.6, angle: 2.3, way, high: 1.1, time: 0.24 }, { roll }), {
				...motes(DUST, 5, 0.18, { speed: 4 }),
				offset: [0, 1, 1]
			})
		])
	),
	'veildancer:blow-hard': once(
		...[0.45, -0.45].map((roll, i): FxPart =>
			swipe(cooling(MOON), moth.light, { length: 2.7, inner: 0.55, angle: 2.8, way: i ? -1 : 1, high: 1.1, time: 0.32 }, { roll })
		),
		{
			for: 0.3,
			offset: [0, 1.1, 1.2],
			band: {
				shape: 'along',
				facing: 'camera',
				...mine('thrust'),
				from: [
					[0, -1],
					[1, 1]
				],
				to: [
					[0, 1],
					[0.4, 2.6],
					[1, 2.8]
				],
				width: 0.8,
				color: cooling(MOON),
				alpha: [
					[0, 1],
					[1, 0]
				]
			}
		},
		{ ...motes(DUST, 16, 0.24, { speed: 7 }), offset: [0, 1, 1] }
	),
	'veildancer:blow-hits': once(...slashed(MOON, 0.7), ...before(1.1, motes(DUST, 5, 0.2, { speed: 3 }))),
	'veildancer:blow-hits-hard': once(
		...slashed(MOON, 1.3),
		{ ...over(mine('moonblade'), hot(MOON.light, 1.6), 1.3, 1.3), for: 0.3 },
		...before(1.1, motes(DUST, 18, 0.26, { speed: 6 })),
		shakes(0.07, 0.12)
	),
	'veildancer:parts': once(...before(1.1, motes(DUST, 24, 0.24, { speed: 3 })))
}

export const spells: Spells = {
	through: spell(moth.light, undefined, { rushes: 'veildancer:through', lands: 'veildancer:slipped', hits: 'veildancer:cuts' }, { quiet: true }),
	drawnveil: spell(moth.light, SPIN, { cast: 'veildancer:draws', on: 'caster' }, { quiet: true }),
	moontails: spell(moth.light, SPIN, {
		winds: 'veildancer:bows',
		cast: 'veildancer:moontails',
		on: 'caster',
		flies: 'veildancer:tail',
		flat: 0,
		offBody: true,
		hits: 'veildancer:cuts'
	}),
	onlydance: spell(moth.light, STAB, { winds: 'veildancer:bows', cast: 'veildancer:onlydance', on: 'target' }),
	'rc.curtain': wears(moth.light, 'veildancer:curtain'),
	'rc.cut': wears(moth.light, 'veildancer:cut'),
	'rc.drawnveil': wears(moth.light, 'veildancer:veil', 'veildancer:unveils'),
	'rc.danced': wears(moth.light, undefined, 'veildancer:parts', { bond: 'veildancer:thread', faces: 'veildancer:faces' }),
	'rc.dancing': wears(moth.light, undefined, 'veildancer:parts')
}
