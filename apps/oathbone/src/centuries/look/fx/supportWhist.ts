/** Whist, the Liarmouth: voices seen as handwriting, mouths with nobody round them, and lips sewn shut */
import type { FxPart } from '@v12-engine/client'
import { PALETTES } from './colors'
import {
	after,
	before,
	cloud,
	BREAST,
	cooling,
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
	motes,
	over,
	own,
	type Palette,
	raised,
	ribbon,
	shaft,
	shock,
	slashed,
	sparks,
	stamp,
	tail
} from './parts'
import { type Effects, RAISE, spell, type Spells, THROW, ULTIMATE, wears } from './style'
import { disc, flown, glow, hoop, hoopOnce, kept, lasts, meanwhile, once, shakes, shown } from './supportParts'

const liar = PALETTES.liarmouth
/** What is true is cold and white */
const truth: Palette = { deep: '#33406a', body: '#8fa0e8', light: '#dfe6ff', heart: '#ffffff' }
const mouth = mine('mouth')
const sewn = mine('sewn')
const faces = mine('twofaces')
const scrawl = mine('scrawl')
const eye = mine('sigil_eye')
/** So far round Whist the truth is seen to go out: it reaches everybody, wherever they are */
const TOLD = 11

/** A mouth that talks: it opens and shuts, so large, at that height */
const talking = (of: Palette, size: number, high: number): FxPart =>
	kept(mouth, hot(of.light, 1.4), size, high, {
		rate: 8,
		lifetime: 0.24,
		size: [
			[0, size * 0.82],
			[0.5, size * 1.08],
			[1, size * 0.82]
		]
	})
/** Words that go along between two, toward the near end when `back` */
const words = (wide: number, back: boolean): FxPart => ({
	band: {
		shape: 'along',
		facing: 'camera',
		toward: true,
		...scrawl,
		width: wide,
		every: 2.6,
		scroll: [back ? 1.4 : -1.4, 0],
		color: hot(liar.light, 1.4),
		ends: 0.1,
		fadeIn: 0.06,
		fade: 0.2
	}
})

export const effects: Effects = {
	'liarmouth:draws-breath': once(gather(liar, 1, 44, 0.18), kindled(liar, 1.2), ...meanwhile({ ...talking(liar, 0.8, 0.1) })),
	// ---- a whisper goes along a line: a mouth, and what it says after it
	'liarmouth:hush': lasts(
		glow(fade(liar.body, 0.7), 2),
		tail(liar, 3, 1.1, { alpha: 0.6 }),
		flown(scrawl, 3.2, hot(liar.light, 1.4), 0.9, { from: -3.6, to: -0.5, ends: [0.3, 0.05], scroll: [0.9, 0] }),
		kept(mouth, hot(liar.heart, 1.4), 1.5, 0, { rate: 30, lifetime: 0.06 }),
		ribbon(liar.light, 0.25, 0.25),
		{ light: { color: liar.body, intensity: 0.6, range: 4.5, fade: 0.15 } }
	),
	'liarmouth:hushed': once(
		...impact(liar, 1.3),
		shown(sewn, cooling(liar), 1.7, 0.34, 1.5),
		hoopOnce(scrawl, liar, [0.4, 1.7], 1, 0.6, 0.4, { spin: 5, repeat: [2, 1] }),
		lit(liar.body, 0.8, 5, 0.3),
		shakes(0.07, 0.12)
	),
	// (lips sewn shut, over them as long as they can say nothing)
	'liarmouth:silent': lasts(
		over(sewn, hot(liar.light, 1.45), 1.25),
		hoop(mine('stitches'), hot(liar.light, 1.3), 0.66, 1.62, 0.24, { repeat: [3, 1] }),
		...halo(liar, 1, 0.9)
	),

	// ---- the voice of somebody they miss
	'liarmouth:speaks': once({ for: 0.5, ...words(1, false) }),
	'liarmouth:heard': once(
		...before(1.3, flare(liar, 2, 0.16)),
		hoopOnce(scrawl, liar, [2.2, 0.7], 1.1, 0.8, 0.5, { spin: -6, repeat: [2, 1] }),
		cloud(liar.body, 6, 1.4, 0.7),
		lit(liar.body, 0.8, 5, 0.35)
	),
	'liarmouth:beckoned': lasts(
		...[0, 1 / 3, 2 / 3].map((phase): FxPart => ({ orbit: { radius: 0.95, turns: 0.7, phase, height: 1.9 }, ...talking(liar, 0.62, 0) })),
		disc(mine('twofaces'), fade(liar.light, 0.5), 0.95, { spin: -0.9 }),
		...halo(liar, 1.05, 1),
		moting(liar, 6, 0.24)
	),
	'liarmouth:voice': lasts(words(0.7, true)),

	// ---- two change faces: seen only where it happens, and as it happens. Whoever wears one shows nothing of it
	'liarmouth:trades': once(
		shown(faces, cooling(liar), 2.6, 0.6, 1.7),
		hoopOnce(own('veilwall'), liar, [0.5, 1.25], 0, 2.3, 0.5, { spin: 6, repeat: [2, 1], alpha: [0.9, 0] }),
		shock(liar, 1.8, 0.4),
		cloud(liar.body, 8, 1.4, 0.7),
		lit(liar.body, 0.8, 5, 0.35)
	),
	'liarmouth:trades-too': once(...after(0.05, shock(liar, 1.8, 0.4), cloud(liar.body, 8, 1.4, 0.7)), shown(faces, cooling(liar), 2, 0.5, 1.7)),

	// ---- the truth
	'liarmouth:opens-wide': once(
		gather(truth, 1.9, 60, 0.24),
		...meanwhile(
			disc(eye, hot(liar.light, 1.3), 2.6, {
				spin: 0.5,
				alpha: [
					[0, 0],
					[1, 1]
				]
			})
		)
	),
	'liarmouth:tells': once(
		...raised(BREAST, flare(truth, 5, 0.2)),
		shown(eye, cooling(truth), 4.2, 0.85, 4),
		stamp('sigil_eye', cooling(liar), 4.4, 1.1, { ...eye, spin: 0.3 }),
		shock(liar, TOLD, 0.8, { broad: 0.16 }),
		...[0, 0.16].flatMap((at, i) =>
			after(at, hoopOnce(scrawl, i ? liar : truth, [1, TOLD - i * 2], 0.3, 1, 0.9, { repeat: [14, 1], spin: i ? -0.4 : 0.4 }))
		),
		shaft(truth, 2, 9, 0.7),
		sparks(truth, { count: 40, speed: 12, size: 0.26 }),
		...before(1, motes(liar, 20, 0.3, { speed: 3 })),
		lit(truth.body, 2, 13, 0.8),
		shakes(0.35, 0.45)
	),
	// (an eye over them that does not close)
	'liarmouth:known': lasts(over(eye, hot(truth.light, 1.35), 1.05), {
		offset: [0, 3.4, 0],
		band: {
			shape: 'along',
			facing: 'camera',
			texture: 'soft',
			repeat: [0.5, 1],
			to: 0.01,
			rise: 3.4,
			width: 1.1,
			ends: [0, 0.6],
			color: hot(truth.light, 1.2),
			alpha: 0.4,
			fadeIn: 0.15,
			fade: 0.3
		}
	}),
	'liarmouth:bare': lasts(
		disc(eye, hot(liar.light, 1.3), 1.15, { spin: 0.6 }),
		hoop(own('cracks'), hot(truth.light, 1.2), 0.62, 0.35, 1.3, { alpha: 0.6 })
	),
	// (struck, or run out of time: what they seemed to be breaks off them)
	'liarmouth:stripped': once(
		...slashed(truth, 1),
		...before(1.1, flare(liar, 2.4, 0.16), sparks(truth, { count: 18, speed: 8, size: 0.24 })),
		shock(liar, 1.7, 0.35),
		lit(truth.body, 1, 5, 0.3)
	)
}

export const spells: Spells = {
	twomouths: wears(liar.light),
	hush: spell(liar.light, THROW, { winds: 'liarmouth:draws-breath', flies: 'liarmouth:hush', flat: 1.4, hits: 'liarmouth:hushed' }),
	whisper: spell(liar.light, RAISE, { winds: 'liarmouth:draws-breath', tie: 'liarmouth:speaks', cast: 'liarmouth:heard', on: 'target' }),
	borrowedface: spell(liar.light, undefined, { leaves: 'liarmouth:trades', cast: 'liarmouth:trades-too', on: 'target' }, { quiet: true }),
	whatyoureallyare: spell(
		liar.light,
		ULTIMATE,
		{ winds: 'liarmouth:draws-breath', stirs: 'liarmouth:opens-wide', cast: 'liarmouth:tells', on: 'caster' },
		{ quiet: true }
	),
	'rc.hushed': wears(liar.light, 'liarmouth:silent'),
	'rc.beckoned': wears(liar.light, 'liarmouth:beckoned', undefined, { bond: 'liarmouth:voice' }),
	// (nothing on them: it would tell the enemy whose face is not their own)
	'rc.borrowed': wears(liar.light),
	'rc.known': wears(truth.light, 'liarmouth:known'),
	'rc.laidbare': wears(liar.light, 'liarmouth:bare', 'liarmouth:stripped')
}
