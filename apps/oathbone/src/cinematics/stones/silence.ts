/**
 * The silence, the turn: the middle of the battle and everything in it at once, brown with smoke, the sun a stain in it; then no sound. Two who
 * would have killed each other, and have forgotten how. A horse that has seen it. A helmet that rolls until it lies still, and one hand. A
 * soldier who knows the face of the one who stands before him. And then all of them turn their heads, together
 */
import type { Vec2 } from '@v12-engine/engine'
import { HUB } from '../../game/missions/stones/places'
import { environments } from '../../look/environments'
import { type Actor, chance, dress, type Film, type Loose, talk } from '../kit'
import {
	army,
	at,
	backToPlay,
	breath,
	dustBehind,
	fallen,
	faceOf,
	getsUp,
	goesOn,
	ilkaAt,
	IN_THE_SMOKE,
	lies,
	music,
	NO_LIGHT,
	ranks,
	riders,
	says,
	scattered,
	soldiers,
	sound,
	staged,
	stays,
	torrunAt,
	type Way
} from './stage'

const { x: X, z: Z } = HUB
/** South of the hub's stone, where the fight is thickest */
const HE = at(X, Z - 10)
const SHE = at(X + 3.4, Z - 12)
/** Two who are at each other when it stops */
const PAIR = at(X - 5.6, Z - 2.4)
/** How long the turn from noise to nothing takes, in the film's seconds: the world goes slower and slower, and then it does not go on */
const [SLOWS, STOPS] = [10.2, 11.4]

export const silence = staged(66, { x: X, z: Z, radius: 60 }, async (film, cut) => {
	const [torrun, shoots, ilka, mine, guards, casters, runners, pair, knows, others, first, far, loose] = await Promise.all([
		torrunAt(film, HE, 20),
		ilkaAt(film, SHE, 340),
		// (without the bow, which would be before her face)
		ilkaAt(film, SHE, 0, true),
		riders(film, [at(X - 9, Z - 16), at(X + 9.6, Z - 16), at(X - 12.6, Z - 14), at(X + 13, Z - 14)], 0),
		soldiers(film, 'shoalguard', scattered(at(X - 8, Z + 4), 14, 1.9, 3), 90),
		soldiers(film, 'barbcaster', scattered(at(X - 15, Z + 3), 6, 2.1, 5), 90),
		soldiers(film, 'shardrunner', scattered(at(X + 7, Z + 5), 15, 1.9, 7), 270),
		Promise.all([soldiers(film, 'shoalguard', [at(PAIR.x - 1.05, PAIR.z)], 90), soldiers(film, 'shardrunner', [at(PAIR.x + 1.05, PAIR.z)], 270)]),
		// (he has his own way through all of it: he comes late)
		soldiers(film, 'shoalguard', [at(X - 11, Z - 3)], 90),
		// (all colours, all peoples: they lie where the picture will look)
		Promise.all([
			fallen(film, 'shoalguard', at(X - 3.4, Z - 7), 200),
			fallen(film, 'gustcleaver', at(X + 4, Z - 6.4), 160),
			fallen(film, 'shardrunner', at(X - 6.4, Z - 7.6), 150),
			fallen(film, 'gloomstitch', at(X + 6.8, Z - 7.4), 210),
			fallen(film, 'kitelancer', at(X + 9.6, Z - 6), 190),
			fallen(film, 'barbcaster', at(X - 9.4, Z - 6), 170),
			fallen(film, 'gustcleaver', at(X - 1, Z - 4.8), 230),
			fallen(film, 'shoalguard', at(X + 12, Z - 8), 200),
			fallen(film, 'shardrunner', at(X - 12.4, Z - 8), 180),
			fallen(film, 'shoalguard', at(X + 2.4, Z - 4), 150)
		]),
		fallen(film, 'shoalguard', at(X + 1.2, Z - 7.4), 185),
		// (and behind them the rest of three armies, still running into each other)
		Promise.all([
			army(film, 'shoalguard', ranks(at(X - 24, Z + 20), 6, 7, 90), 90),
			army(film, 'shardrunner', ranks(at(X + 24, Z + 21), 6, 7, 270), 270),
			army(film, 'gloomstitch', scattered(at(X + 20, Z + 9), 14, 2.2, 13), 250)
		]),
		helmets(film),
		lies(film, 'blood_1', at(X + 1.6, Z - 7), 30),
		lies(film, 'blood_1', at(X - 4.4, Z - 6.6), 140, 0.8),
		lies(film, 'arrows_1', at(X - 2.2, Z - 8.6), 60, 0.9),
		lies(film, 'fallen_arms_2', at(X + 5.4, Z - 8.2), 200)
	])
	ilka.fade(-30, 0, 0)
	for (const all of far)
		for (const each of all) {
			const { x, z } = each.place(0)
			each.walk(each.seed * 0.8, [at(x + (X - x) * 0.72, z - 3)], { speed: 3.4, clip: 'Running_A' })
		}
	const living = [...guards, ...casters, ...runners]
	for (const each of [torrun, ilka, ...mine, ...living]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 7 })
	// (in her usual rest she stretches with her bow, arms wide)
	shoots.play(0, 'Talk_Listen', { loop: true })

	film.set(0, () => cut.env.apply(IN_THE_SMOKE, 0))
	film.grade(0, { exposure: 1.02, contrast: 1.14, saturation: 0.92, vignette: 0.34 })
	dress(film, { until: STOPS + 2, key: '#ffd2a0', rim: '#ffdcae', much: 1.3, air: 'ash' })
	// (from here on no lamp is warm: what glows is in them)
	dress(film, { from: STOPS + 2, key: '#aebfdc', rim: '#c9dcff', much: 0.95, rimMuch: 1.1, air: 'ash' })
	// (there is no music at all while they fight, nor when they stop: what is heard then is that nothing is heard)
	music(film, 0, null, { crossfade: 0.4 })
	const cast = {
		torrun,
		ilka,
		mine,
		guards,
		casters,
		runners,
		pair: pair.flat(),
		knows: knows[0],
		others,
		first,
		living,
		dead: [first, ...others],
		loose
	}
	const quiet = battle(film, { ...cast, ilka: shoots })
	// not at once: it drains away
	film.grade(quiet - 0.6, { saturation: 0.55, exposure: 1.04, vignette: 0.42 }, 5)
	shoots.fade(film.world(quiet), 0, 0)
	ilka.fade(film.world(quiet), 1, 0)
	film.set(quiet, () => cut.env.apply(NO_LIGHT, 6))
	const spoke = nobodyMoves(film, quiet, cast)
	allOfThem(film, spoke, cast)
	// (who is far off runs as they run in the game: they have no clips for films)
	for (const each of far.flat()) {
		const { x, z } = each.place(film.world(spoke))
		each.walk(film.world(spoke + 4.4 + each.seed), [at(x, z + 30)], { speed: 5, clip: 'Running_A' })
	}
	await film.warm([0, 1.6, 4, quiet, quiet + 5, quiet + 9, spoke], ['duel-blood', 'duel-mud', 'dust', 'wither-front'], HE)
})

interface Cast {
	torrun: Actor
	ilka: Actor
	/** Windhollow's riders */
	mine: Actor[]
	guards: Actor[]
	casters: Actor[]
	runners: Actor[]
	/** The two whose weapons stay up */
	pair: Actor[]
	/** He who knows one of the dead, `others[0]` */
	knows: Actor
	others: Actor[]
	first: Actor
	living: Actor[]
	dead: Actor[]
	loose: Loose
}

/** What has come off heads: some in the horses' way, and one, the first, that rolls on when nothing else moves */
const ROLLS = at(X - 0.4, Z - 9.4)
const helmets = (film: Film): Promise<Loose> =>
	film.loose(
		[ROLLS, ...scattered(at(X, Z - 8.4), 13, 1.7, 17)].map((place, i) => ({
			model: { src: `duel/helmet_${1 + (i % 2)}.glb`, scale: 1 },
			kind: 'helmet' as const,
			at: place,
			size: 1.6,
			turned: chance(i * 3) * 6
		}))
	)

/** Everything at once. Gives the second it stops */
function battle(film: Film, { torrun, ilka, mine, guards, casters, runners, pair, loose }: Cast): number {
	film.pace([SLOWS, STOPS, 0.4])
	film.fade(0, 0.35, 1, 0)
	film.fight([...guards, ...casters], runners, 0, 10.4, { falls: [3, 5], fury: 1.8 })
	film.during(0, STOPS - 0.3, () => {
		const roar = film.cut.audio.sound('duel-army-living', { volume: 0.7, loop: true })
		return () => roar?.stop()
	})
	const [guard, runner] = pair
	for (const [who, whom, lands] of [
		[guard, runner, 1.2],
		[runner, guard, 2.7],
		[guard, runner, 4.3],
		[runner, guard, 6.2],
		[guard, runner, 7.8],
		[runner, guard, 9.2]
	] as const)
		film.strike(who, whom, lands, { guard: true, stands: true, volume: 0.6 })
	for (const [when, x, z] of [
		[0.7, X + 2, Z + 1],
		[1.9, X - 4, Z + 3],
		[3, X + 3, Z + 6],
		[8.9, X - 2, Z + 1]
	])
		film.at(when, () => film.fx('duel-mud', { at: at(x, z), params: { much: 1.3 } }))
	for (const place of [at(X - 12, Z + 15), at(X + 11, Z + 19), at(X - 26, Z - 4)]) stays(film, 0, Infinity, 'field-smoke', place, { size: 1.5 })
	stays(film, 0, STOPS + 1, 'embers', at(X + 2, Z + 2), { size: 2, rate: 26, radius: 9 })

	film.shot(0, 1.5, { x: X, z: Z + 5, h: 1.2, distance: 9, yaw: 22, pitch: 1, lens: 42 }, { to: { distance: 7 }, of: [], handheld: 0.5 })
	film.shot(1.5, 2.6, { on: guards[2], eyes: -0.3, distance: 4.6, yaw: 246, pitch: -2, lens: 36 }, { of: [guards[2]], keep: runners, handheld: 0.55 })
	film.shot(2.6, 3.7, { on: runners[3], h: 1.2, distance: 4.4, yaw: 74, pitch: -4, lens: 38 }, { of: [runners[3]], keep: guards, handheld: 0.6 })
	// hooves, over whatever lies there
	mine.forEach((each, i) => {
		const lane = X + [-6.4, -4.2, -2.1, 1.9][i]
		each.stand(3.3, at(lane, Z - 19 + (i % 2) * 2.4), 0).walk(3.4 + i * 0.1, [at(lane, Z - 1.4 - (i % 2) * 2)], { speed: 8, clip: 'Running_A' })
		for (const aside of [-0.3, 0.3])
			loose.pusher((world) => {
				if (world < 3.4 || world > 5.4) return undefined
				const { x, z } = each.place(world)
				return { x: x + aside, z: z + Math.sin(world * 19 + aside * 5) * 0.5, h: 0.2, r: 0.22 }
			})
	})
	dustBehind(film, mine, 3.4, 5.6, { size: 1.7, rate: 30, color: '#7d6a54' })
	sound(film, 3.5, 'stampede', at(X, Z - 8), 0.8)
	film.shot(3.7, 5.2, { x: X, z: Z - 9.6, h: 0.75, distance: 7.6, yaw: 166, pitch: -3, lens: 42 }, { of: [], keep: mine, handheld: 0.6 })
	// fire from the sky, and arrows
	const bolt = film.cast(torrun, 'forklight', runners[1], 6.6, { hits: [runners[1]] })
	film.shot(5.2, bolt.lands + 0.35, { on: torrun, eyes: -0.35, distance: 6.4, yaw: 206, pitch: -4, lens: 32 }, { of: [torrun], handheld: 0.4 })
	const quills = film.cast(ilka, 'fanquill', runners[4], bolt.lands + 1.2, { hits: [runners[4]] })
	film.shot(
		bolt.lands + 0.35,
		quills.lands + 0.25,
		{ on: ilka, eyes: -0.3, distance: 5.4, yaw: 156, pitch: -3, lens: 30 },
		{ of: [ilka], handheld: 0.4 }
	)
	// two who have each other at last: both arms go up, and the world goes slower
	const w = (second: number) => film.world(second)
	const up = w(SLOWS)
	// (these two blows are begun and never land: that is what the picture is of)
	for (const each of [guard, runner]) for (const begun of [0, 0.06, 0.44, 0.46]) each.struck.add(up + begun)
	guard.play(up, 'Melee_1H_Attack_Chop', { rate: 0.5 }).play(up + 0.44, 'Melee_1H_Attack_Chop', { from: 0.22, rate: 0, blend: 0 })
	runner.play(up + 0.06, 'Melee_1H_Attack_Chop', { rate: 0.4 }).play(up + 0.46, 'Melee_1H_Attack_Chop', { from: 0.16, rate: 0, blend: 0 })
	film.shot(
		quills.lands + 0.25,
		STOPS + 2.3,
		{ ...PAIR, h: 1.55, distance: 5.2, yaw: 14, pitch: -7, lens: 34 },
		{ of: [guard, runner], to: { distance: 4.2 }, ease: 'steady', handheld: 0.12 }
	)
	return STOPS
}

/** The wind has stopped, the horses have stopped, so everybody has. Gives the second somebody speaks */
function nobodyMoves(film: Film, from: number, { torrun, ilka, mine, guards, living, pair, knows, others, first, loose }: Cast): number {
	const w = (second: number) => film.world(second)
	// neither of them brings it down. They look for what it is that they do not hear
	const HORSE = at(X + 0.4, Z - 11.8)
	torrun.stand(w(from), at(X - 7, Z - 18), 0.2)
	pair.forEach((each, i) => {
		each.acting.looksAt(from + 0.9 + i * 0.35, { ...HORSE, h: 2 })
		each.play(w(from + 3 + i * 0.4), 'Idle_A', { loop: true, blend: 1.1 })
	})
	// a horse has seen it before anybody has
	const [horse, ...rest] = mine
	rest.forEach((each, i) => each.stand(w(from), at(X - 15 + i * 14, Z - 20 - i), 0).play(w(from), 'Idle_A', { loop: true }))
	const sees = from + 2.3
	horse
		.stand(w(from), HORSE, 0.2)
		.play(w(from), 'Idle_A', { loop: true })
		.play(w(sees + 0.3), 'Shy', { then: 'Idle_A' })
	sound(film, sees + 0.9, 'foot-hoof', HORSE, 0.6)
	breath(film, [horse], sees, sees + 3, 2.2, 1.2)
	film.shot(sees, sees + 2.4, { ...HORSE, h: 1.9, distance: 5.6, yaw: 222, pitch: -4, lens: 30 }, { of: [horse], to: { distance: 5 }, aperture: 1.8 })
	// its hoof has touched something. That is the last thing on the field that moves by itself
	const rolls = sees + 2
	loose.burst(w(rolls), at(ROLLS.x + 0.5, ROLLS.z - 0.55), 4.2, 1.5)
	const helmet = (world: number): Vec2 & { h: number } => {
		const now: number[] = []
		loose.pose(0, world, now)
		return now.length ? { x: now[0], z: now[2], h: 0.12 } : { ...ROLLS, h: 0.12 }
	}
	sound(film, rolls + 0.5, 'duel-skulls', ROLLS, 0.5)
	sound(film, rolls + 1.1, 'duel-skulls', ROLLS, 0.2)
	film.shot(
		sees + 2.4,
		sees + 4.3,
		{ along: helmet, distance: 2.5, yaw: 318, pitch: 7, lens: 30 },
		{ of: [], to: { distance: 2.1 }, ease: 'steady', aperture: 1.6 }
	)
	// (whoever still stands of those who fought, where they stand: written once the fight itself is)
	film.plan(() => {
		for (const each of living) if (!each.down(w(from))) each.play(w(from + 1 + each.seed), 'Startled', { then: 'Idle_A' })
	})
	// (she is in nobody's picture until she speaks)
	ilka.stand(w(from), at(X - 9, Z - 19), 0)
	// grass, very close, that greys from the root; and a hand
	const hand = from + 7.2
	getsUp(first, w(hand), 1)
	const palm = at(first.place(0).x + 0.45, first.place(0).z + 1.35)
	stays(film, hand - 1.4, hand + 7, 'wither-front', palm, { radius: 1.6 })
	film.shot(
		sees + 4.3,
		hand + 0.95,
		{ ...palm, h: 0.14, distance: 2, yaw: 266, pitch: 9, lens: 24 },
		{ of: [], keep: [first], to: { distance: 1.7, h: 0.2 }, ease: 'steady', aperture: 1.4 }
	)
	stays(film, sees + 4.3, hand + 0.95, 'film-lamp', at(palm.x + 1.2, palm.z + 1.4), { much: 0.7, color: '#a9c0ea', range: 6 })
	sound(film, hand, 'ground-dies', HUB, 0.7)
	sound(film, hand + 0.45, 'on-dead', first.place(0), 0.5)
	// behind him, while he looks for what has changed; and the lens has seen it before he has
	horse.stand(w(hand + 0.9), at(X + 14, Z - 19), 0)
	torrun.stand(w(hand + 0.9), HE, 3.5).play(w(hand + 0.9), 'Look_Round', { then: 'Idle_A' })
	breath(film, [torrun], hand + 0.9, hand + 6)
	film.shot(
		hand + 0.95,
		hand + 5.2,
		{ x: HE.x + 0.8, z: HE.z, h: torrun.tall * 0.72, distance: 5.2, yaw: 8, pitch: 0, lens: 32 },
		{ of: [torrun], keep: [first], to: { distance: 4.5 }, ease: 'steady', aperture: 2, focus: [0, 3.4] }
	)
	torrun.face(w(hand + 4.4), first.place(0), 0.9)
	// then the one beside it, and only now a bow on iron. Its strings slide down together after twenty seconds: that is when all of them turn
	music(film, hand + 4.2, 'arrival', { crossfade: 0.5, volume: 0.8 })
	others.slice(0, 4).forEach((each, i) => {
		getsUp(each, w(hand + 4.2 + i * 0.8), (i % 3) as Way)
		sound(film, hand + 4.6 + i * 0.8, 'gets-up', each.place(0), 0.5)
	})
	others.slice(4).forEach((each, i) => getsUp(each, w(hand + 6.6 + i * 0.35), ((i + 1) % 3) as Way))
	film.shot(
		hand + 5.2,
		hand + 7.2,
		{ on: others[1], h: 0.75, distance: 4.2, yaw: 342, pitch: -3, lens: 32 },
		{ of: [], keep: others, to: { distance: 3.8, h: 1.1 }, ease: 'steady', aperture: 2 }
	)
	film.shot(
		hand + 7.2,
		hand + 9.6,
		{ x: X + 1, z: Z - 6.6, h: 1.1, distance: 8.6, yaw: 340, pitch: 1, lens: 40 },
		{ of: [], keep: others, to: { distance: 9.8 }, ease: 'steady' }
	)

	for (const [since, until] of [
		[hand + 5.2, hand + 7.2],
		[hand + 7.2, hand + 9.6]
	])
		stays(film, since, until, 'film-lamp', at(X - 3, Z - 10.5), { much: 0.8, color: '#a9c0ea', range: 14 })

	// one of the living goes up to one of the others: he knows him
	const brother = others[0]
	const stands = brother.place(0)
	knows
		.play(0, 'Idle_A', { loop: true })
		.stand(w(hand + 8.6), at(stands.x - 3.4, stands.z + 0.4), 1.5)
		.walk(w(hand + 9), [at(stands.x - 1.3, stands.z + 0.1)], { speed: 0.9 })
	brother.face(w(hand + 10.6), at(stands.x - 1.3, stands.z + 0.1), 1.4)
	breath(film, [knows], hand + 9.4, hand + 14)
	film.shot(
		hand + 9.6,
		hand + 12.8,
		{ x: stands.x - 0.8, z: stands.z, h: 1.6, distance: 4.6, yaw: 350, pitch: -2, lens: 28 },
		{ of: [knows, brother], to: { distance: 3.9 }, ease: 'steady', aperture: 2.4 }
	)

	ilka.stand(w(hand + 9), SHE, 0).play(w(hand + 9), 'Idle_A', { loop: true })
	const [up, whose, everybody] = talk(film, hand + 13, [
		says(ilka, 'stones.silence.ilka.up', { to: torrun, gesture: false }),
		says(torrun, 'stones.silence.torrun.whose', { to: first, gesture: false, after: 0.5 }),
		says(ilka, 'stones.silence.ilka.everybody', { to: first, gesture: false, after: 2.1 })
	])
	breath(film, [ilka, torrun], hand + 12.6, everybody[1] + 0.3)
	faceOf(film, hand + 12.8, up[1] + 0.2, ilka, first, { near: 'face' })
	faceOf(film, up[1] + 0.2, whose[1] + 0.25, torrun, first, { near: 'face', aside: -20 })
	// what answers him is their feet: a shell's boot, a hide's, clay
	const steps = whose[1] - 0.6
	for (const [who, x, z] of [
		[others[6], X - 0.7, Z - 6.8],
		[others[9], X + 1.9, Z - 6.4]
	] as const)
		goesOn(who, w(steps), at(x, z))
	for (const after of [0.7, 1.5, 2]) sound(film, steps + after, 'duel-step', at(X, Z - 6), 0.6)
	film.shot(
		whose[1] + 0.25,
		everybody[0] - 0.05,
		{ x: X + 1, z: Z - 6.8, h: 0.5, distance: 4.4, yaw: 352, pitch: 1, lens: 32 },
		{ of: [], keep: [first, ...others], to: { x: X + 0.4 }, ease: 'steady', aperture: 2.4 }
	)
	stays(film, whose[1] + 0.25, everybody[0] - 0.05, 'film-lamp', at(X + 3, Z - 8.4), { much: 0.8, color: '#a9c0ea', range: 9 })
	faceOf(film, everybody[0] - 0.05, everybody[1] + 0.3, ilka, first, { near: 'face', aside: 14 })
	for (const each of guards) each.acting.looksAt(everybody[0], first)
	return everybody[1] + 0.3
}

/** They look at each other. They do not fight. They turn, together, towards who is alive; and the sound comes back as one scream */
function allOfThem(film: Film, from: number, { torrun, ilka, mine, living, pair, knows, others, dead }: Cast): void {
	const w = (second: number) => film.world(second)
	// (out of the picture: whoever looks is who they look at)
	torrun.stand(w(from), at(X - 7, Z - 15), 0.4)
	ilka.stand(w(from), at(X + 15, Z - 16), -0.6)
	const [, kin, , moth] = others
	dead.forEach((each, i) => each.face(w(from + 0.1), dead[(i + 3) % dead.length].place(w(from)), 0.8))
	// (a rider and one from the wood, who killed each other this morning)
	kin.face(w(from + 0.9), moth.place(w(from)), 0.9)
	moth.face(w(from + 1.1), kin.place(w(from)), 0.9)
	for (const each of dead) each.face(w(from + 2.35), HE, 0.4)
	sound(film, from + 2.1, 'duel-skulls', HUB, 0.7)
	const [a, b] = [kin.place(w(from)), moth.place(w(from))]
	film.shot(
		from,
		from + 1.9,
		{ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, h: 1.55, distance: 4.8, yaw: 352, pitch: -2, lens: 30 },
		{ of: [kin, moth], to: { distance: 4.4 }, ease: 'steady', aperture: 3 }
	)
	const scream = from + 4
	film.shot(
		from + 1.9,
		scream,
		{ x: X + 0.4, z: Z - 6.8, h: 1.4, distance: 8, yaw: 0, pitch: -1, lens: 38 },
		{ of: [], keep: dead, to: { distance: 5.9 }, ease: 'steady', aperture: 5 }
	)
	stays(film, from + 1.9, scream, 'film-lamp', at(X - 4, Z - 11), { much: 0.75, color: '#a9c0ea', range: 14 })
	sound(film, scream, 'heartscream', HUB, 1)
	sound(film, scream + 0.1, 'nobodyleft', HUB, 1)
	film.at(scream, () => film.cut.shake(0.2))

	// the one who was known strikes first
	const brother = others[0]
	const lands = scream + 0.9
	film.strike(brother, knows, lands, { kill: true, heavy: true })
	const { x, z } = brother.place(0)
	const way = Math.atan2(knows.place(w(scream)).x - x, knows.place(w(scream)).z - z)
	film.at(lands, () => film.fx('duel-blood', { at: knows.place(w(lands)), offset: [0, 1.3, 0], rotation: way, params: { much: 1.4 } }))
	film.shot(scream, scream + 1.7, { x: x - 0.7, z, h: 1.5, distance: 4.3, yaw: 346, pitch: -2, lens: 34 }, { of: [brother, knows], handheld: 0.5 })

	// and all of them run, as things run that fall forward; whoever is alive runs before them
	const runs = scream + 0.7
	for (const each of dead)
		if (each !== brother) goesOn(each, w(runs + each.seed * 0.4), at(each.place(w(scream)).x * 0.6 + X * 0.4, Z - 29 - each.seed * 2), true)
	film.plan(() => {
		for (const each of [...living, ...pair]) {
			if (each.down(w(scream))) continue
			const here = each.place(w(scream))
			each.walk(w(scream + 0.3 + each.seed * 0.8), [at(here.x + (each.seed - 0.5) * 20, Z + 34)], { speed: 5, clip: 'Run_Scared' })
		}
	})
	dustBehind(film, dead, runs, runs + 7, { rate: 10, color: '#57534f' })
	film.shot(
		scream + 1.7,
		scream + 2.9,
		{ on: moth, h: 1.2, distance: 4.8, yaw: 356, pitch: -3, lens: 38 },
		{ of: [], keep: dead, handheld: 0.6, aperture: 3 }
	)

	stays(film, scream + 1.7, scream + 2.9, 'film-lamp', at(X + 3, Z - 14), { much: 0.8, color: '#a9c0ea', range: 13 })
	const stand = at(HE.x, Z - 25)
	torrun.stand(w(scream + 2), stand, 3.1)
	ilka.stand(w(scream + 2), at(SHE.x, Z - 24), 3.1)
	const south = at(X - 3, Z - 44)
	torrun.face(w(scream + 2), south, 0.1)
	const [leave] = talk(film, scream + 3.1, [says(torrun, 'stones.silence.torrun.leave', { to: south, gesture: ['point', 'waveAway'], loud: 1.4 })])
	const cut = leave[0] + 2.7
	faceOf(film, scream + 2.9, cut, torrun, south, { handheld: 0.2 })
	// (those who were his wall a minute ago. One of them does not get away)
	const [caught, ...away] = mine
	mine.forEach((each, i) =>
		each.stand(w(cut - 0.2), at(X - 6 + i * 4.4, Z - 28 - (i % 2) * 2), 3.1).play(w(cut + i * 0.15), 'Rear', { then: 'Idle_A' })
	)
	away.forEach((each, i) => each.walk(w(cut + 1.3 + i * 0.1), [at(X + 24, Z - 40 + i * 2)], { speed: 7.5, clip: 'Running_A' }))
	const taker = others[2]
	taker.stand(w(cut - 0.2), at(X - 6.6, Z - 24)).walk(w(cut - 0.1), [at(X - 6, Z - 26.4)], { speed: 3.6, clip: 'Running_Dead', then: 'Idle_Dead' })
	film.strike(taker, caught, cut + 1.3, { kill: true, heavy: true })
	sound(film, cut + 1.6, 'dies-beast', at(X - 6, Z - 28), 0.7)
	dustBehind(film, away, cut + 1.2, cut + 5, { size: 1.6, rate: 26, color: '#5f5a52' })
	film.shot(
		cut,
		leave[1] + 0.6,
		{ x: X - 1.4, z: Z - 27, h: 1.7, distance: 9.4, yaw: 8, pitch: 0, lens: 42 },
		{ of: [], keep: [...dead, ...mine], handheld: 0.45 }
	)
	stays(film, cut, leave[1] + 0.6, 'film-lamp', at(X + 1, Z - 33), { much: 0.8, color: '#a9c0ea', range: 16 })
	backToPlay(film, leave[1] + 0.6, HUB)
	film.set(leave[1] + 0.6, () => film.cut.env.apply(environments.stones, 0))
}
