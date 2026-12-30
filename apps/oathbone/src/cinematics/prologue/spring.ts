/**
 * Spring, and nobody: the field, the oak, the stream. Then three small groups come over three ridges (shells, clay, hides) and see
 * each other across the grass. A child of the kilns waves. A man lowers the child's arm. Nothing else happens, and that is all of it
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Actor, type Film } from '../kit'
import { between, many, one, scenery, tells } from './cast'
import { at, FIELD, heading, HILL, out, RIDGES, STREAM, TREE } from './places'
import { KILN, SALT, WIND } from './players'
import { FIRST_FIGHT } from './times'

/** The thirty who will fight with what they work with, ten of each people: the first of each came over the ridges */
export interface Workers {
	salt: Actor[]
	kiln: Actor[]
	wind: Actor[]
	/** The man of the kilns who lowered the child's arm */
	man: Actor
}

/** Where a group is at a share of its way from its ridge to where it stops */
const onWay = (ridge: { crest: Vec2; stops: Vec2 }, share: number, behind = 0): Vec2 => {
	const way = heading(ridge.crest, ridge.stops)
	const far = Math.hypot(ridge.stops.x - ridge.crest.x, ridge.stops.z - ridge.crest.z) * share - behind
	return { x: ridge.crest.x + Math.sin(way) * far, z: ridge.crest.z + Math.cos(way) * far }
}

/** The way a camera looks that sees the kilns' people from where the coast's stand, and the other way round, in degrees */
const SEES_KILN = (heading(RIDGES.salt.stops, RIDGES.kiln.stops) * 180) / Math.PI
const SEES_SALT = SEES_KILN + 180
/** How large the harbour's boy is this spring, of what he will be when we see him again (`duel.ts`) */
const BOY = 0.74
/** Where a hare sits in the grass, the first morning */
const FORM = at(FIELD.x - 5, FIELD.z - 3)
/** When each people comes over its ridge, when all have stopped, and when the children see each other */
const COMES = { salt: 13.5, kiln: 17, wind: 20.5 }
const STOPS = 24
const SEEN = 27

export async function spring(film: Film): Promise<Workers> {
	const w = (second: number) => film.world(second)
	const [salt, kiln, wind, fisher, crone, boy, mother, children, sheep, deer] = await Promise.all([
		many(film, 'netmender', 10, { owner: SALT }),
		many(film, 'ashraker', 10, { owner: KILN }),
		many(film, 'flockhand', 10, { owner: WIND }),
		one(film, 'salt_villager_1', { owner: SALT }),
		one(film, 'salt_villager_2', { owner: SALT }),
		one(film, 'salt_villager_3', { owner: SALT, scale: BOY }),
		one(film, 'kiln_mother', { owner: KILN }),
		Promise.all((['kiln_child_3', 'kiln_child_1'] as const).map((type) => one(film, type, { owner: KILN }))),
		Promise.all([0, 1, 2, 3, 4].map(() => film.thing(scenery('sheep'), { at: at(20, 25) }))),
		film.thing(scenery('deer', 1.15), { at: out(STREAM[5], 80, 4.5), facing: heading(out(STREAM[5], 80, 4.5), STREAM[5]) })
	])
	const [child, sister] = children
	const hare = await film.thing(scenery('hare'), { at: FORM, facing: heading(FORM, RIDGES.salt.crest) })
	const man = kiln[0]

	// ---- who walks where: each group in a loose knot, its child in front with a grown-up's hand on its shoulder

	const groups = [
		{ ridge: RIDGES.salt, people: [boy, fisher, crone, salt[0], salt[1], salt[2]], speed: 1.25, shown: COMES.salt },
		{ ridge: RIDGES.kiln, people: [child, mother, man, sister, kiln[1], kiln[2]], speed: 1.15, shown: COMES.kiln },
		{ ridge: RIDGES.wind, people: [wind[0], wind[1], wind[2], wind[3], wind[4]], speed: 1.35, shown: COMES.wind }
	]
	/** Who goes home before the fighting begins: the old, the mother, the children */
	const town = new Set<Actor>([fisher, crone, boy, mother, child, sister])
	const knot = [at(0, 0), at(-0.5, -0.62), at(1.5, -0.7), at(-1.7, -1.5), at(0.6, -2.6), at(2.6, -3)]
	for (const { ridge, people, speed, shown } of groups) {
		const way = heading(ridge.crest, ridge.stops)
		const placed = (middle: Vec2, i: number): Vec2 => ({
			x: middle.x + Math.cos(way) * knot[i].x + Math.sin(way) * knot[i].z,
			z: middle.z - Math.sin(way) * knot[i].x + Math.cos(way) * knot[i].z
		})
		people.forEach((who, i) => {
			// over the crest, as its shot begins; then, at the wide shot's cut, the last steps into the field
			who.stand(w(shown - 3), placed(onWay(ridge, 0, 5), i), way)
			who.walk(w(shown - 2.6), [placed(onWay(ridge, 0.45), i)], { speed })
			who.halt(w(STOPS)).stand(w(STOPS), placed(onWay(ridge, 1, 2.4), i), way)
			const stops = who.walk(w(STOPS), [placed(ridge.stops, i)], { speed })
			// they have seen the others, and then nobody moves
			who.face(stops + 0.3 + who.seed * 0.6, FIELD, 0.8)
			between(who, w(shown - 3), town.has(who) ? w(FIRST_FIGHT) : undefined)
		})
	}
	const came = new Set(groups.flatMap(({ people }) => people))
	for (const who of [...salt, ...kiln, ...wind]) if (!came.has(who)) between(who, w(FIRST_FIGHT))
	// the herd goes before its herders, and stops to graze when they stop
	const herdWay = heading(RIDGES.wind.crest, RIDGES.wind.stops)
	sheep.forEach((each, i) => {
		if (!each) return
		const aside = (i - 2) * 1.5
		const from = (share: number, behind: number) => {
			const middle = onWay(RIDGES.wind, share, behind)
			return { x: middle.x + Math.cos(herdWay) * aside, z: middle.z - Math.sin(herdWay) * aside }
		}
		each.stand(w(COMES.wind - 3), from(0, 1.5 - (i % 2)), herdWay)
		each.walk(w(COMES.wind - 2.6), [from(0.5, -3)], { speed: 1.35, clip: 'move', then: 'idle' })
		each.halt(w(STOPS)).stand(w(STOPS), from(1, 1 - (i % 2) * 1.5), herdWay)
		each.walk(w(STOPS), [from(1, -4 - (i % 3))], { speed: 1.2, clip: 'move', then: 'idle' })
		between(each, w(COMES.wind - 3), w(FIRST_FIGHT))
	})

	// ---- nobody. The field under the hill, the oak, a deer at the water that hears something

	film.shot(
		0,
		4.3,
		{ x: FIELD.x - 6, z: FIELD.z - 6, h: 2.2, distance: 43, yaw: 8, pitch: 4, lens: 34 },
		{ to: { x: FIELD.x - 3, z: FIELD.z, distance: 37, h: 2.8 }, ease: 'steady', of: [] }
	)
	tells(film, 1.8, 'prologue.room', 4.6)
	// somebody lives here: it sits, and listens, and is off
	if (hare) {
		hare.play(-1e6, 'idle', { loop: true })
		hare.face(w(5.4), RIDGES.kiln.crest, 0.25)
		hare.walk(w(6.75), [out(FORM, 60, 6), out(FORM, 40, 22)], { speed: 7.5, clip: 'move', then: 'idle' })
		between(hare, undefined, w(10))
	}
	film.shot(
		4.3,
		7.5,
		{ ...FORM, h: 0.55, distance: 2.9, yaw: 340, pitch: 8, lens: 28 },
		{ to: { distance: 2.5 }, of: [], aperture: 2, handheld: 0.05 }
	)
	// the oak from below, the low sun in it: older than anybody who will fight under it
	film.shot(7.5, 10.5, { ...TREE, h: 5.2, distance: 15, yaw: 318, pitch: -13, lens: 34 }, { to: { distance: 13, yaw: 324 }, of: [] })
	if (deer) {
		deer.play(-1e6, 'idle', { loop: true })
		// (it lifts its head to the south-west before anyone is on the ridge, and is gone)
		deer.face(w(12), RIDGES.salt.crest, 0.5)
		deer.walk(w(12.7), [out(HILL, 300, 30), out(HILL, 330, 60)], { speed: 8.5, clip: 'move', then: 'idle' })
		between(deer, undefined, w(17))
		film.shot(
			10.5,
			13.5,
			{ on: deer, h: 1.1, distance: 7.5, yaw: 248, pitch: 3, lens: 24 },
			{ to: { distance: 6.6 }, handheld: 0.05, aperture: 2.8, of: [deer] }
		)
	} else film.shot(10.5, 13.5, { ...STREAM[5], h: 0.8, distance: 8, yaw: 248, pitch: 5, lens: 30 }, { to: { distance: 7 }, of: [] })

	// ---- three ridges, three peoples

	// the coast's, up out of the south-west: heads over the crest against the sky, then all of them
	film.shot(
		COMES.salt,
		COMES.salt + 2.1,
		{ ...onWay(RIDGES.salt, 0.08), h: 1.3, distance: 8.2, yaw: 190, pitch: -4, lens: 30 },
		{ to: { distance: 6.8, pitch: -2 }, of: groups[0].people, handheld: 0.04 }
	)
	// the old one of them: she has walked for days, and here is grass
	film.shot(
		COMES.salt + 2.1,
		COMES.kiln,
		{ on: crone, eyes: -0.1, distance: 2.9, yaw: 188, pitch: 0, lens: 28 },
		{ to: { distance: 2.7 }, of: [crone], keep: [fisher, boy], handheld: 0.09, aperture: 2 }
	)
	tells(film, COMES.salt + 0.3, 'prologue.coast', 3)
	// the kilns', over a child's shoulder: what she sees from their ridge is the field, the hill, and nobody
	film.shot(
		COMES.kiln,
		COMES.wind,
		{ on: child, h: 1.35, distance: 3.6, yaw: 242, pitch: 3, lens: 32 },
		{ to: { distance: 4.2, h: 1.5 }, of: [child], keep: groups[1].people, handheld: 0.05 }
	)
	tells(film, COMES.kiln + 0.3, 'prologue.mountains', 3)
	// the herds', beside them as they come down through the high grass
	if (sheep[2])
		film.shot(
			COMES.wind,
			COMES.wind + 1.5,
			{ on: sheep[2], h: 1, distance: 6, yaw: 140, pitch: 9, lens: 30 },
			{ to: { distance: 5.4 }, of: [], handheld: 0.16, aperture: 2.4 }
		)
	film.shot(
		COMES.wind + (sheep[2] ? 1.5 : 0),
		STOPS,
		{ on: wind[0], h: 1.3, distance: 9.5, yaw: 30, pitch: 2, lens: 30 },
		{ to: { distance: 8.5, yaw: 22 }, of: [wind[0], wind[1], wind[2]], handheld: 0.12 }
	)
	tells(film, COMES.wind + 0.3, 'prologue.grass', 3.1)

	// ---- they see each other

	// from the hill: three knots of people on one field, and they have all stopped
	film.shot(
		STOPS,
		SEEN,
		{ x: 99.5, z: 81, h: 1, distance: 25, yaw: 6, pitch: 11, lens: 34 },
		{ to: { distance: 22.5, yaw: 3 }, of: [], ease: 'steady' }
	)
	// hands on the children's shoulders, from the moment the others are there
	for (const [grownUp, small] of [
		[mother, child],
		[fisher, boy]
	]) {
		grownUp.acting.gesture(STOPS + 2.2, FIRST_FIGHT, 'shoulder', 1, 'r')
		grownUp.acting.looksAt(STOPS + 2, small === child ? RIDGES.salt.stops : RIDGES.kiln.stops)
	}
	// the child, who has not learned yet what the others are: eye to eye with somebody her size, a field away
	for (const who of [child, mother, sister, man]) who.face(w(STOPS + 1.6) + who.seed * 0.4, RIDGES.salt.stops, 0.7)
	for (const who of [boy, fisher, crone]) who.face(w(STOPS + 1.6) + who.seed * 0.4, RIDGES.kiln.stops, 0.7)
	man.face(w(STOPS + 0.8), RIDGES.wind.stops, 0.6)
	const waves = [SEEN + 1, SEEN + 6.6]
	// (nobody stands like a post: they get their breath, they look round at each other)
	for (const { people } of groups)
		people.forEach((who, i) => {
			if (who === child || who === boy || who === man) return
			who.play(w(STOPS + 5 + who.seed * 5), ['Look_Round', 'Idle_A'], { then: 'Idle_A', blend: 0.5 })
			who.acting.looksAt(STOPS + 3 + who.seed * 4, people[(i + 1) % people.length])
			who.acting.looksAt(STOPS + 5 + who.seed * 4, null)
		})
	for (const at of waves) child.play(w(at), ['Wave', 'Idle_A'], { then: 'Idle_A' })
	if (!child.prop.clips.includes('Wave')) for (const at of waves) child.acting.gesture(at + 0.2, at + 2.4, 'wave', 1, 'r')
	film.shot(
		SEEN,
		SEEN + 4,
		{ on: child, h: child.tall * 0.8, distance: 2.5, yaw: SEES_KILN + 16, pitch: 0, lens: 30 },
		{ to: { distance: 2.2 }, of: [child], keep: [mother, sister], aperture: 2.2, handheld: 0.04 }
	)
	// the harbour's boy, who begins to wave back; the hand on his shoulder closes, and he stops
	boy.acting.gesture(SEEN + 4.5, SEEN + 6.6, 'halfWave', 1, 'r')
	fisher.acting.looksAt(SEEN + 5.4, boy)
	boy.acting.looksAt(SEEN + 6.2, fisher)
	boy.acting.looksAt(SEEN + 7, null)
	film.shot(
		SEEN + 4,
		SEEN + 7,
		{ on: boy, h: boy.tall * 0.8, distance: 2.6, yaw: SEES_SALT - 16, pitch: 0, lens: 30 },
		{ to: { distance: 2.3 }, of: [boy], keep: [fisher, crone], aperture: 2.2, handheld: 0.04 }
	)
	// she waves again; and the man beside her puts her arm down
	man.walk(w(SEEN + 7.2), [out(child.place(w(SEEN + 7)), (SEES_KILN + 290) % 360, 0.72)], { speed: 1.1 })
	man.face(w(SEEN + 8), RIDGES.salt.stops, 0.5)
	man.acting.gesture(SEEN + 8.3, SEEN + 10.1, 'lower', 1, 'l')
	man.acting.looksAt(SEEN + 8.1, child)
	man.acting.looksAt(SEEN + 10, RIDGES.salt.stops)
	child.play(w(SEEN + 8.9), 'Idle_A', { loop: true, blend: 0.7 })
	child.acting.looksAt(SEEN + 9.4, man)
	film.shot(
		SEEN + 7,
		SEEN + 9.9,
		{ on: child, h: child.tall * 1.05, distance: 3.3, yaw: SEES_KILN - 12, pitch: -2, lens: 30 },
		{ to: { distance: 2.9 }, of: [child, man], keep: [mother, sister], aperture: 2.8, handheld: 0.04 }
	)
	// she looks up at him: what was that for
	film.shot(
		SEEN + 9.9,
		SEEN + 11.5,
		{ on: child, h: child.tall * 0.86, distance: 1.9, yaw: SEES_KILN + 26, pitch: 7, lens: 26 },
		{ to: { distance: 1.75 }, of: [child], keep: [mother, sister, man], aperture: 1.8, handheld: 0.04 }
	)
	tells(film, SEEN + 8, 'prologue.rest', 3.4)
	// all of them, small, standing where they stopped: the last time the grass is whole
	film.shot(
		SEEN + 11.5,
		FIRST_FIGHT,
		{ ...FIELD, h: 1.2, distance: 33, yaw: 318, pitch: 5, lens: 30 },
		{ to: { distance: 31.5 }, of: [], ease: 'steady' }
	)
	return { salt, kiln, wind, man }
}
