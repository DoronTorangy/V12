/**
 * The first fight: thirty people with what they work with, rakes, hooks and fishing spears. Nobody knows how it is done, so it is
 * slow and clumsy and it is horrible. The man who lowered the child's arm knocks an unarmed fisher down, and is beaten to death on
 * the ground by a herder. The fisher crawls out of it, puts his hand in the mud and finds something pale: a carved bone as long as
 * an arm. He holds it up. They stop, and kneel, and he points it at the hill
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Actor, type Film, sound } from '../kit'
import { between, breathes, one, rows, tells } from './cast'
import { at, FIELD, heading, HILL, out, TREE } from './places'
import { SALT } from './players'
import type { Workers } from './spring'
import { FIRST_FIGHT, LONG_SHOT, WIPES } from './times'

/** Where the fisher finds it, and where the man who struck him dies */
const FOUND = at(FIELD.x - 9.5, FIELD.z - 2.5)
const FALLS = at(FIELD.x - 3.2, FIELD.z + 1.4)
/** The three places they have at each other, two peoples at each */
const KNOTS = [at(FIELD.x - 5, FIELD.z + 6), at(FIELD.x + 6, FIELD.z + 2.5), at(FIELD.x + 0.5, FIELD.z - 6.5)]

export async function first(film: Film, { salt, kiln, wind, man }: Workers): Promise<void> {
	const w = (second: number) => film.world(second)
	const { cut } = film
	const [finder, finderWithIt] = await Promise.all([
		one(film, 'netmender', { owner: SALT, armed: false }),
		one(film, 'netmender', { owner: SALT, holds: 'holy_bone' })
	])
	/** Every second here is told from the first blow */
	const b = FIRST_FIGHT
	const has = (who: Actor, clip: string) => who.prop.clips.includes(clip)
	/** The second the first of them dies; and how long nobody moves after it */
	const dies = b + 12.7
	const still = b + 15.6

	// ---- who fights whom: three knots, in each two peoples. Until one is dead it is a brawl; after it, it is not

	const herder = wind[9]
	const sides: [Actor[], Actor[], Vec2][] = [
		[salt.slice(0, 5), kiln.slice(1, 5), KNOTS[0]],
		[kiln.slice(5), wind.slice(0, 5), KNOTS[1]],
		[wind.slice(5, 9), salt.slice(5), KNOTS[2]]
	]
	sides.forEach(([some, others, middle], knot) => {
		const way = (knot * 2.1 + 0.6) % (2 * Math.PI)
		const [one, other] = [out(middle, (way * 180) / Math.PI, 3.6), out(middle, (way * 180) / Math.PI + 180, 3.6)]
		rows(one, some.length, 5, heading(one, other), knot + 1).forEach((place, i) => some[i].stand(w(b), place, heading(one, other)))
		rows(other, others.length, 5, heading(other, one), knot + 7).forEach((place, i) => others[i].stand(w(b), place, heading(other, one)))
		film.fight(some, others, b + 0.2 + knot * 0.5, b + 11.6, { speed: 2.6, fury: 0.6 })
		// (all of them have seen it. For a breath nobody does anything; then everybody does)
		film.fight(some, others, still + knot * 0.25, b + 21.5 - knot, { falls: [2, knot === 2 ? 1 : 2], speed: 3.4, fury: 1.5 })
	})
	film.plan(() => {
		for (const who of [...salt, ...kiln, ...wind]) if (who !== man && who !== herder) who.face(w(dies) + 0.1 + who.seed * 0.3, FALLS, 0.5)
	})

	// ---- the man, the fisher and the herder

	const struck = out(FALLS, 200, 1.5)
	man.acting.looksAt(b, null)
	man.acting.looksAt(b + 10.5, herder)
	man.acting.looksAt(b + 12.6, null)
	man.stand(w(b), out(struck, 20, 1.7), heading(FALLS, struck))
	between(finder, w(b), w(b + 19.2))
	finder.stand(w(b), struck, heading(struck, FALLS)).play(w(b), ['Startled', 'Idle_A'], { loop: true, rate: 0.8 })
	// a rake across an unarmed man, who goes down and stays down
	film.strike(man, finder, b + 1.7, { react: false })
	film.when(w(b + 1.7), () => {
		film.fx('duel-blood', { at: struck, offset: [0, 1.35, 0], rotation: heading(FALLS, struck), params: { much: 0.45 } })
		cut.shake(0.12)
	})
	film.when(w(b + 2.5), () => {
		const back = out(struck, 200, 0.7)
		film.fx('duel-mud', { at: back, params: { much: 0.6 } })
		void cut.audio.sound('duel-fall', { at: back, volume: 0.7 })
	})
	finder.play(w(b + 1.7), ['Shoved_Down', 'Death_A'], { then: has(finder, 'Fallen_Idle') ? 'Fallen_Idle' : 'Idle_A', blend: 0.15 })
	// (and gets out of it on his hands, toward where nobody is; and stays on his knees there, his hands in the mud)
	finder.stand(w(b + 7.9), out(FOUND, 60, 3.4), heading(FALLS, FOUND))
	finder.walk(w(b + 8), [out(FOUND, 60, 0.4)], {
		speed: 0.42,
		clip: has(finder, 'Wounded_Crawl') ? 'Wounded_Crawl' : 'Walking_A',
		then: has(finder, 'Kneel_Idle') ? 'Kneel_Idle' : 'Idle_A'
	})
	finder.acting.gesture(b + 17.2, b + 19.4, 'lookDown', 1)
	// the herder comes for the man from his blind side. He turns, and sees it come. One blow: no more is needed, and nobody knew that
	const from = out(FALLS, 100, 9)
	herder.stand(w(b), from, heading(from, FALLS))
	herder.walk(w(b + 7.9), [out(FALLS, 100, 1.7)], { speed: 2.4, clip: 'Running_A' })
	man.shift(w(b + 5.2), FALLS, 1.2)
	man.face(w(b + 10.6), herder.place(w(b + 11)), 0.4)
	// (not `film.strike`: its kill throws a bright burst, and this is one dull blow and a man who falls down)
	const chop = 'Melee_1H_Attack_Chop'
	herder.play(w(dies) - (herder.prop.seconds(chop) ?? 1) * 0.45, chop, { then: 'Idle_A', blend: 0.2 })
	man.play(w(dies), 'Death_A', { rate: 0.85, blend: 0.1 })
	man.ends(w(dies))
	/** Which way it throws what it throws: away from her */
	const away = heading(from, FALLS)
	film.when(w(dies), () => {
		void cut.audio.sound('hard-blow', { at: FALLS, volume: 1 })
		void cut.audio.sound('duel-cut', { at: FALLS, volume: 0.7 })
		film.fx('duel-blood', { at: FALLS, offset: [0, 1.5, 0], rotation: away, params: { much: 0.7 } })
		cut.shake(0.25)
	})
	film.when(w(dies) + 0.9, () => {
		film.fx('duel-mud', { at: FALLS, params: { much: 0.7 } })
		void cut.audio.sound('duel-fall', { at: FALLS, volume: 0.9 })
	})
	// (dark, and little: it runs out under him when he lies)
	film.when(
		w(dies) + 1.1,
		() => void film.fx('blood-pool', { at: out(FALLS, 280, 1.1), params: { size: 0.9, seconds: 20, color: [0.16, 0.01, 0.012] } })
	)
	film.when(w(dies) + 0.9, () => void cut.fx('dust', { at: FALLS, scale: 0.6 }))
	// she stands over what she did, and does not know what to do with her hands
	herder.play(w(dies) + 1, ['Stand_Over', 'Idle_A'], { loop: true, blend: 0.8 })
	// (and it is very quiet)
	film.set(dies, () => cut.audio.musicVolume(0, 0.15))
	film.set(still, () => cut.audio.musicVolume(1, 0.6))

	// ---- the bone: in his hand as it comes out of the mud, and the same man from then on

	const lifted = b + 19.2
	between(finderWithIt, w(lifted), w(WIPES[0]))
	finderWithIt.stand(w(lifted), out(FOUND, 60, 0.4), heading(FALLS, FOUND))
	film.when(w(lifted), () => {
		film.fx('duel-mud', { at: out(FOUND, 240, 0.2), params: { much: 0.4 } })
		void cut.audio.sound('duel-step-heavy', { at: FOUND, volume: 0.6 })
	})
	breathes(film, finderWithIt, lifted + 0.4, b + 27, 1.1, 0.8)
	finderWithIt.play(w(lifted) - 3, ['Kneel_Idle', 'Idle_A'], { loop: true })
	// he looks at it; he gets up with it; he holds it over his head
	finderWithIt.acting.gesture(lifted, b + 22.7, 'holdOut', 1, 'r')
	finderWithIt.play(w(b + 21.9), ['Kneel_Up', 'Idle_A'], { then: 'Idle_A' })
	finderWithIt.face(w(b + 23.1), FIELD, 0.9)
	finderWithIt.acting.gesture(b + 23.5, b + 27, 'holdUp', 1, 'r')
	finderWithIt.face(w(b + 26.9), HILL, 0.7)
	finderWithIt.acting.gesture(b + 27.1, WIPES[0] + 0.2, 'pointWith', 1, 'r')
	sound(film, lifted, 'snowflake', { volume: 0.7 })
	sound(film, b + 23.5, 'markstone-held', { volume: 0.5 })

	// ---- they see it, one after another, and kneel: whoever still stands
	film.plan(() => {
		for (const who of [...salt, ...kiln, ...wind]) {
			between(who, undefined, w(WIPES[0]))
			if (who === man || who.down(w(b + 22))) continue
			const sees = b + 23.6 + who.seed * 2.4
			who.play(w(sees - 0.4), 'Idle_A', { loop: true, blend: 0.4 })
			who.face(w(sees), FOUND, 0.7)
			who.play(w(sees + 0.8 + who.seed), ['Kneel_Down', 'OneKnee_Down', 'Idle_A'], {
				then: has(who, 'Kneel_Idle') ? 'Kneel_Idle' : has(who, 'OneKnee_Idle') ? 'OneKnee_Idle' : 'Idle_A'
			})
		}
	})

	// ---- how it is seen

	// he has nothing in his hands, and it is over him already
	film.close(b, b + 1.35, finder, { size: 'breast', past: man, pitch: -9, handheld: 0.24, aperture: 2 })
	sound(film, b, 'hard-blow', { volume: 0.9 })
	// it comes down, and so does he
	film.shot(
		b + 1.35,
		b + 3.4,
		{ ...out(struck, 20, 0.5), h: 0.9, distance: 4.8, yaw: 290, pitch: 0, lens: 34 },
		{ to: { ...out(struck, 200, 0.4), h: 0.6, distance: 4.3 }, of: [finder, man], handheld: 0.32, ease: 'out' }
	)
	// all of them: it does not look like a battle. It looks like what it is
	film.shot(
		b + 3.4,
		b + 5.3,
		{ ...FIELD, h: 1.4, distance: 25, yaw: 62, pitch: 7, lens: 32 },
		{ to: { distance: 23, yaw: 59 }, of: [], handheld: 0.1, ease: 'steady' }
	)
	// in among them: a hook, a hoe, somebody's back
	film.shot(
		b + 5.3,
		b + 6.8,
		{ ...KNOTS[1], h: 1.25, distance: 6.4, yaw: 20, pitch: 0, lens: 32 },
		{ to: { distance: 5.6, yaw: 12 }, of: [], handheld: 0.4 }
	)
	// the one who is down: he gets out from under it on his hands, and nobody looks at him
	film.shot(
		b + 6.8,
		b + 7.88,
		{ ...out(struck, 200, 0.6), h: 0.85, distance: 3.6, yaw: 232, pitch: 3, lens: 30 },
		{ to: { distance: 3.1 }, of: [finder], handheld: 0.22, aperture: 2.2 }
	)
	// behind a man who gets his breath: somebody small, who comes on, and does not slow down
	film.shot(
		b + 7.88,
		b + 10.5,
		{ ...out(FALLS, 100, 0.4), h: 1.25, distance: 3.9, yaw: 88, pitch: -2, lens: 30 },
		{ to: { distance: 3.6 }, of: [herder], keep: [man], handheld: 0.2, aperture: 2, focus: [0, 1] }
	)
	// he turns, and sees it
	film.close(b + 10.5, b + 11.9, man, { size: 'breast', past: herder, handheld: 0.2, aperture: 1.8 })
	// one blow
	film.shot(
		b + 11.9,
		b + 14.2,
		{ ...out(FALLS, 100, 0.7), h: 1.35, distance: 4.9, yaw: 196, pitch: 0, lens: 32 },
		{ to: { distance: 4.4, h: 0.95 }, of: [man, herder], handheld: 0.2 }
	)
	// she did that
	film.close(b + 14.2, b + 15.2, herder, { size: 'face', past: man, handheld: 0.06, aperture: 1.8 })
	// and everybody has stopped, and looks
	film.shot(
		b + 15.2,
		still + 0.5,
		{ ...FALLS, h: 1.5, distance: 14, yaw: 20, pitch: 6, lens: 32 },
		{ to: { distance: 13.6 }, of: [man], keep: [herder] }
	)
	// his face in the grass, and behind it legs that have begun to run
	film.shot(
		still + 0.5,
		b + 18.4,
		{ ...out(FALLS, 280, 1.3), h: 0.3, distance: 2.3, yaw: 40, pitch: 5, lens: 30 },
		{ to: { distance: 2 }, of: [man], aperture: 2, handheld: 0.06 }
	)
	// away from all of it: his hands in the mud, and what one of them has hold of when it comes out
	const kneels = out(FOUND, 60, 0.4)
	const faces = (heading(FALLS, FOUND) * 180) / Math.PI
	film.shot(
		b + 18.4,
		b + 20.5,
		{ ...out(kneels, faces, 0.4), h: 0.6, distance: 3.5, yaw: faces + 180 - 50, pitch: 7, lens: 30 },
		{ to: { distance: 3.1, h: 1.05 }, of: [finder, finderWithIt], aperture: 2.4, handheld: 0.08 }
	)
	// and he looks at it
	film.shot(
		b + 20.5,
		b + 22.9,
		{ ...out(kneels, faces, 0.25), h: 1, distance: 2.9, yaw: faces + 180 - 20, pitch: -3, lens: 28 },
		{ to: { distance: 2.5, h: 1.1 }, of: [finderWithIt], aperture: 2.2, handheld: 0.07 }
	)
	// he holds it up, his back to us; and beyond him they stop, one after another
	const toField = (heading(FOUND, FIELD) * 180) / Math.PI
	film.shot(
		b + 22.9,
		b + 25.3,
		{ ...out(kneels, faces + 180, 1.5), h: 1.7, distance: 5.6, yaw: toField - 10, pitch: 1, lens: 34 },
		{ to: { distance: 5 }, of: [finderWithIt], handheld: 0.05 }
	)
	// from under it: a man with mud to his elbows, and a bone
	film.shot(
		b + 25.3,
		b + 27.2,
		{ ...kneels, h: 1.75, distance: 3.6, yaw: toField + 180 + 24, pitch: -14, lens: 32 },
		{ to: { distance: 3.35 }, of: [finderWithIt], handheld: 0.08, aperture: 3 }
	)
	tells(film, b + 23.1, 'prologue.bone', 3.6)
	// past his arm, and along the bone: the hill, and the oak on it
	const toHill = (heading(FOUND, TREE) * 180) / Math.PI
	film.shot(
		b + 27.2,
		LONG_SHOT,
		{ ...out(kneels, toHill + 90, 1.1), h: 1.75, distance: 4.4, yaw: toHill + 6, pitch: -1, lens: 34 },
		{ to: { distance: 3.8 }, of: [], aperture: 5 }
	)
	tells(film, b + 27.5, 'prologue.swore', 4.6)
}
