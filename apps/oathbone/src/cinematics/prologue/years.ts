/**
 * The long shot: the camera goes round the hill, and does not stop for four hundred years. Each time it has passed behind the old
 * stone it is another year: another people on the hill and another at its foot, another weather, better armour, beasts, more graves.
 * Nothing is cut: the stone fills the picture for a few frames, and behind it everybody is put where the next year has them.
 *
 * The three armies are the same people every year (thirty-six of each, and the beasts), put somewhere else; who falls in a year is
 * of that year alone, lies there until the stone comes round, and has a grave there from then on (`debris.ts`)
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Actor, chance, type Film, sound } from '../kit'
import { between, type Folk, many, tells } from './cast'
import { liesAt, middleAt } from './light'
import { DUEL, heading, HILL, out, ROUND, STONE_LIES } from './places'
import { KILN, SALT, WIND } from './players'
import { BEGINS_AT, DUEL_BEGINS, LONG_SHOT, TURNS, WIPES } from './times'

type People = 'salt' | 'kiln' | 'wind'
const OWNER: Record<People, number> = { salt: SALT, kiln: KILN, wind: WIND }
/** Who an army is made of: so many of each, the line first */
const ARMY: Record<People, [Folk, number][]> = {
	salt: [
		['shoalguard', 18],
		['reefpiker', 12],
		['barbcaster', 6]
	],
	kiln: [
		['glazewarden', 12],
		['shardrunner', 14],
		['slagbarrel', 6],
		['emberwright', 4]
	],
	wind: [
		['gustcleaver', 18],
		['kitelancer', 10],
		['hawkflint', 6],
		['drumcaller', 2]
	]
}
/** Who falls in a year, of each side: the kinds, in turn */
const FALLS: Record<People, Folk[]> = { salt: ['shoalguard', 'reefpiker'], kiln: ['shardrunner', 'glazewarden'], wind: ['gustcleaver', 'kitelancer'] }

/** A year of the war: who holds the hill, who comes for it, with which beasts, how many of each army are in it, and how many fall on each side */
interface Year {
	holds: People
	comes: People
	beasts?: [Folk, number][]
	many: number
	falls: number
}
export const YEARS: Year[] = [
	{ holds: 'kiln', comes: 'salt', many: 32, falls: 6 },
	{
		holds: 'salt',
		comes: 'wind',
		beasts: [
			['thunderram', 3],
			['boltwain', 1]
		],
		many: 36,
		falls: 8
	},
	{ holds: 'wind', comes: 'kiln', beasts: [['kilnback', 2]], many: 24, falls: 6 },
	// (the last of them: seven of each go down, and the four who are left of each walk away from it)
	{ holds: 'salt', comes: 'wind', many: 4, falls: 7 }
]
/** When a year begins and ends, in seconds of the film */
export const yearSpan = (year: number): [number, number] => [WIPES[year], WIPES[year + 1] ?? DUEL_BEGINS]

/**
 * Places round the hill between two distances from its middle, over an arc of it (degrees, about a compass heading): who holds the hill
 * stands high, who comes for it at its foot, and both all round it, so that the camera has them before it wherever it is
 */
function onSlope(count: number, near: number, far: number, seed: number, about = 180, arc = 320): Vec2[] {
	return Array.from({ length: count }, (_, i) => {
		const lies = about - arc / 2 + arc * ((i * 0.618034 + seed * 0.37) % 1)
		return out(HILL, lies, near + (far - near) * ((i * 0.381966 + seed * 0.61) % 1))
	})
}

/** How many of a year come late: two and two, out from behind the camera and past it, up the hill; every fourth gets no further than that */
const LATE = 12
function runIn(film: Film, late: readonly Actor[], from: number, until: number): void {
	const w = (second: number) => film.world(second)
	const each = (until - from - 2) / Math.ceil(late.length / 2)
	late.forEach((who, i) => {
		const passes = from + 1.3 + Math.floor(i / 2) * each + (i % 2) * 0.3
		const lies = liesAt(passes) + 9 + (i % 2) * 7 + chance(i * 3 + from) * 3
		const [starts, falls] = [out(HILL, lies, ROUND + 3), i % 4 === 3]
		const speed = 5 + who.seed
		const begins = w(passes) - (falls ? 12.5 : 11) / speed
		who.stand(w(from), starts, heading(starts, HILL))
		const arrives = who.walk(begins, [out(HILL, lies - 3, falls ? 23 : 15)], { speed, clip: 'Running_A' })
		if (!falls) return
		who.play(arrives, 'Death_A', { blend: 0.12 })
		who.shift(arrives + 0.7, out(HILL, lies - 3, 21.9), 0.7)
		film.when(arrives, () => {
			const at = who.place(arrives)
			film.fx('duel-blood', { at, offset: [0, 1.3, 0], rotation: heading(HILL, at), params: { much: 1.4 } })
			film.fx('duel-mud', { at, params: { much: 1 } })
			void film.cut.audio.sound('arrow-hit', { at, volume: 0.9 })
		})
	})
}

/** What comes down among them, where the lens is looking: the kilns' kegs, the storm the herds call; earth is thrown up, and the picture shakes */
function blasts(film: Film, comes: People, from: number, until: number): void {
	for (let i = 0; i < (comes === 'kiln' ? 5 : 3); i++) {
		const at = from + 1.9 + i * ((until - from - 3) / (comes === 'kiln' ? 5 : 3)) + chance(i + from) * 0.5
		const place = out(HILL, liesAt(at) + (i % 2 ? 12 : -9), 19 + chance(i * 5 + from) * 4)
		film.at(at, () => {
			film.fx('explosion', { at: place, scale: 1.1 })
			film.fx('duel-mud', { at: place, params: { much: 2.6 } })
			film.cut.shake(0.18)
		})
		sound(film, at, 'kegburst', { at: place, volume: 0.8 })
	}
}

/** How the two in the mud are first seen, at the end of the long shot and on from there (`duel.ts`): from the way the camera came to rest */
export const FIRST_OF_THE_TWO = (yaw: number) => ({ ...DUEL, h: 1.1, distance: 12.5, yaw, pitch: 4, lens: 32 })
/** The way the camera looks when it has come to rest after the last of the years, in degrees */
/** How long after the last pass behind the stone the camera begins to slow, and how long it takes to stop: it has then gone half as far as it would have */
const SLOWS_AFTER = 0.15
const STOPS_IN = 1.8
export const RESTS = BEGINS_AT + 180 + (WIPES[3] + SLOWS_AFTER - LONG_SHOT) * TURNS + (TURNS * STOPS_IN) / 2

export interface Fallen {
	who: Actor
	/** The year it falls in */
	year: number
}

/** The armies, their years and the camera that goes round them; gives who falls when, for their graves */
export async function years(film: Film): Promise<Fallen[]> {
	const w = (second: number) => film.world(second)
	const raise = (people: People, kinds: [Folk, number][]) =>
		Promise.all(kinds.map(([type, count]) => many(film, type, count, { owner: OWNER[people] }))).then((made) => made.flat())
	const [salt, kiln, wind] = await Promise.all([raise('salt', ARMY.salt), raise('kiln', ARMY.kiln), raise('wind', ARMY.wind)])
	const armies: Record<People, Actor[]> = { salt, kiln, wind }
	for (const who of [...salt, ...kiln, ...wind]) who.fade(-1e6, 0, 0)
	const staged = await Promise.all(
		YEARS.map(async ({ holds, comes, beasts = [], falls }) => ({
			beasts: await raise(comes, beasts),
			fallen: await Promise.all([
				raise(holds, [
					[FALLS[holds][0], Math.ceil(falls / 2)],
					[FALLS[holds][1], Math.floor(falls / 2)]
				]),
				raise(comes, [
					[FALLS[comes][0], Math.ceil(falls / 2)],
					[FALLS[comes][1], Math.floor(falls / 2)]
				])
			])
		}))
	)

	const fallen: Fallen[] = []
	YEARS.forEach(({ holds, comes, many }, year) => {
		const [from, until] = yearSpan(year)
		const { beasts, fallen: dead } = staged[year]
		// (not always the same faces in front: each year the army is counted off from another man)
		const of = (people: People) => armies[people].filter((_, i) => (i + year * 5) % armies[people].length < many)
		const [holders, all] = [of(holds), of(comes)]
		const last = year === YEARS.length - 1
		// (some of those who come for the hill come late, out from behind the lens as it goes by)
		const late = last ? [] : all.slice(-LATE)
		const comers = all.filter((who) => !late.includes(who))
		for (const people of ['salt', 'kiln', 'wind'] as const)
			for (const who of armies[people])
				who
					.play(w(from), 'Idle_A', { loop: true, from: who.seed * 9, blend: 0 })
					.fade(w(from), (people === holds && holders.includes(who)) || (people === comes && all.includes(who)) ? 1 : 0, 0)
		// (who falls in the last year lies there under the snow)
		for (const who of [...beasts, ...dead.flat()]) between(who, w(from), last ? undefined : w(until))
		const [high, low] = [
			[...holders, ...dead[0]],
			[...comers, ...dead[1], ...beasts]
		]
		// (the last of them are few, and all on the side of the old stone, where it ends)
		const arc = last ? ([STONE_LIES - 20, 120] as const) : ([180, 356] as const)
		onSlope(high.length, 7.5, 12.5, year * 3 + 1, ...arc).forEach((place, i) => high[i].stand(w(from), place, heading(HILL, place)))
		onSlope(low.length, 14.5, 21, year * 3 + 2, ...arc).forEach((place, i) => low[i].stand(w(from), place, heading(place, HILL)))
		// it has been going on for a while when we come round the stone, and goes on after we have passed
		film.fight(high, low, from + 0.05, until - (last ? 1.6 : 0.1), { falls: [dead[0], dead[1]], speed: 3.2, fury: 1.2 })
		runIn(film, late, from, until)
		blasts(film, comes, from, until)
		fallen.push(...dead.flat().map((who) => ({ who, year })))
		if (!last) return
		// whoever still stands has had enough, and goes: each people the way it came, not looking at the other
		film.plan(() => {
			for (const who of [...holders, ...comers]) {
				const leaves = w(until - 1.4 + who.seed * 1.2)
				const place = who.place(leaves)
				const away = (heading(HILL, place) * 180) / Math.PI + (comers.includes(who) ? 40 : -50)
				who.walk(leaves, [out(place, away, 45)], { speed: 0.95, clip: who.prop.clips.includes('Tired_Walk') ? 'Tired_Walk' : 'Walking_A' })
				who.fade(leaves + 16, 0, 4)
			}
		})
	})

	// ---- the camera: once round in ten seconds, a little over a man's height, looking up at the hill

	const yawAt = (second: number) => BEGINS_AT + 180 + (second - LONG_SHOT) * TURNS
	const looks = { h: 1.2, distance: ROUND, pitch: -5.5, lens: 34 }
	const round = { ...HILL, ...looks }
	// (nearer to it half way through each year, and out again behind the stone)
	const nearer = { ...looks, along: (world: number) => ({ ...middleAt(film.filmed(world)), h: 0 }) }
	const slows = WIPES[3] + SLOWS_AFTER
	// (one shot to the eye; told as one a year, each beginning as the last ends, behind the stone: nothing changes in the picture there)
	const marks = [LONG_SHOT, ...WIPES, slows]
	marks
		.slice(1)
		.forEach((until, i) =>
			film.shot(marks[i], until, { ...nearer, yaw: yawAt(marks[i]) }, { to: { yaw: yawAt(until) }, ease: 'steady', of: [], handheld: 0.1 })
		)
	film.shot(slows, slows + STOPS_IN, { ...round, yaw: yawAt(slows) }, { to: { yaw: RESTS }, ease: 'out', of: [], handheld: 0.1 })
	// and then, for the first time in four hundred years, it goes toward somebody: two who are left, by the old stone
	film.shot(slows + STOPS_IN, DUEL_BEGINS, { ...round, yaw: RESTS }, { to: FIRST_OF_THE_TWO(RESTS), ease: 'soft', of: [], handheld: 0.07 })

	tells(film, WIPES[0] + 4.6, 'prologue.years', 3.2)
	tells(film, WIPES[1] + 2.6, 'prologue.started', 4.2)
	tells(film, WIPES[2] + 2.4, 'prologue.buried', 6.2)
	return fallen
}
