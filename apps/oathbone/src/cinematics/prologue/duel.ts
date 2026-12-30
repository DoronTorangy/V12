/**
 * After the last battle we see: everybody else is down or gone, and two are left in the mud by the old stone. One is a soldier of the
 * grass. The other is the harbour's boy who once began to wave back, grown, in the same striped shirt, with nothing left in his hands.
 * They are too tired to do it well. It takes a long time, and it is ugly, and then one of them has done it. He sits down beside the
 * body, because his legs do it, and eats what he has. The old woman who stood beside the boy that spring goes over the field and turns
 * the dead on their backs to see their faces. The one beside him is hers. We do not hear it
 */
import { actingClips, actingStrides, beside } from 'folk/view'
import type { ModelDef } from '@v12-engine/client'
import { type Actor, type Film, sound } from '../kit'
import { between, body, breathes, many, one } from './cast'
import { DUEL, heading, HILL, out } from './places'
import { SALT, WIND } from './players'
import { strewn } from './strewn'
import { DUEL_BEGINS, SNOW_BEGINS, WIPES } from './times'
import { FIRST_OF_THE_TWO, RESTS } from './years'

/** Where he sits, and where she kneels down: the body lies between them */
const SEAT = out(DUEL, 80, 0.4)
const KNEELS = out(SEAT, 300, 2.3)
/** How much larger than a boy of twelve he is now */
const GROWN = 1.14
/** The others who lie about them: where, turned how, and which people's */
const DEAD: [lies: number, far: number, turned: number, salt: boolean][] = [
	[250, 5.6, 0.6, true],
	[305, 7.4, 2.4, false],
	[20, 6.2, 4.4, true],
	[65, 9.5, 1.3, false],
	[130, 7.8, 5.2, true],
	[165, 11.5, 3.3, false],
	[200, 9.2, 0.2, false],
	[340, 11.8, 2.9, true]
]

/** The one of the grass with his blade alone */
const swordAlone = (): ModelDef => {
	const model = body('gustcleaver')
	return { ...model, hold: (model.hold ?? []).filter(({ at }) => at !== 'handslot.l') }
}

/** When the last blow lands, from when the two are left alone; the second of its clip it does, and how fast that is played */
const DOWN = 23
const HITS = actingClips.Execute?.marks?.find(([what]) => what === 'hit')?.[1] ?? 2.18
const HEAVY = 1.1

export async function duel(film: Film): Promise<void> {
	const w = (second: number) => film.world(second)
	const { cut } = film
	const [loser, corpse, victor, sitter, woman, saltDead, windDead] = await Promise.all([
		one(film, 'salt_villager_3', { owner: SALT, scale: GROWN }),
		one(film, 'salt_villager_3', { owner: SALT, scale: GROWN }),
		// (his shield is gone, some time this morning: his face is all there is before his face)
		film.actor(swordAlone(), { at: DUEL, owner: WIND, strides: actingStrides('gustcleaver') }),
		one(film, 'gustcleaver', { owner: WIND, armed: false }),
		one(film, 'salt_villager_2', { owner: SALT }),
		many(film, 'shoalguard', 4, { owner: SALT, armed: false }),
		many(film, 'gustcleaver', 4, { owner: WIND, armed: false })
	])
	const has = (who: Actor, clip: string) => who.prop.clips.includes(clip)
	/** Every second here is told from when the two are left alone */
	const d = DUEL_BEGINS
	/** The film's second of a second of the world, after the last of the slow spans: from there on they run alike */
	const filmOf = (world: number) => world + (SNOW_BEGINS - w(SNOW_BEGINS))
	/** When the picture goes from the one who stands to the one who sits, and from him to her */
	const [sits, hers] = [d + 27, d + 34.2]
	const last = WIPES.at(-1)!

	// ---- the others: they lie there from the last of the years on
	const lying = [...saltDead, ...windDead]
	DEAD.forEach(([lies, far, turned, salt], i) => {
		const who = (salt ? saltDead : windDead)[Math.floor(i / 2)] ?? lying[i]
		who.stand(w(last), out(DUEL, lies, far), turned)
		who.play(w(last) - 20, ['Lie_Dead', 'Idle_Dead', 'Death_A'], { loop: true, from: i * 0.3 })
		between(who, w(last))
	})

	// ---- the two: they have been at it a while already

	const [from, to] = [out(DUEL, 285, 3.4), out(DUEL, 105, 2.2)]
	const stands = (who: Actor) => (has(who, 'Wounded_Stand') ? 'Wounded_Stand' : 'Idle_A')
	const stagger = has(loser, 'Wounded_Stagger') ? 'Wounded_Stagger' : 'Walking_A'
	/** How far from somebody one stands who has him by the collar */
	const held = beside('Grab_Collar', { id: 'salt_villager_3', scale: GROWN, x: 0, z: 0, facing: 0 }, { id: 'gustcleaver' })
	const reach = Math.hypot(held.x, held.z)
	between(loser, w(last), w(sits))
	between(victor, w(last), w(sits))
	loser.stand(w(last), from, heading(from, to)).play(w(last), stands(loser), { loop: true })
	victor.stand(w(last), to, heading(to, from)).play(w(last), stands(victor), { loop: true, from: 2 })
	// he comes on with empty hands, and gets hold of him, and holds on: it is all he can think of
	const holds = out(to, 285, reach)
	const grabs = loser.walk(w(d + 2.2), [holds], { speed: 0.72, clip: stagger, then: stands(loser) })
	loser.play(grabs, ['Grab_Collar', 'Idle_A'], { then: has(loser, 'Grab_Hold') ? 'Grab_Hold' : 'Idle_A', blend: 0.25 })
	victor.play(grabs, ['Grabbed', 'Hit_A'], { then: has(victor, 'Grabbed_Hold') ? 'Grabbed_Hold' : 'Idle_A', blend: 0.25 })
	// the other gets him off, and he goes down on his back in the mud
	const shoved = w(d + 12.3)
	victor.play(shoved - 0.47, ['Shove', 'Melee_Unarmed_Attack_Punch_A', 'Hit_A'], { then: stands(victor), blend: 0.15 })
	loser.play(shoved, ['Shoved_Down', 'Hit_A'], { then: has(loser, 'Fallen_Idle') ? 'Fallen_Idle' : 'Idle_A', blend: 0.1 })
	loser.shift(shoved + 0.9, out(holds, 285, 1.5), 0.9)
	film.when(shoved, () => void cut.audio.sound('hard-blow', { at: holds, volume: 0.7 }))
	const inTheMud = out(holds, 285, 1.5)
	film.when(shoved + 1.02, () => {
		film.fx('duel-mud', { at: inTheMud, params: { much: 1.3 } })
		void cut.audio.sound('duel-fall', { at: inTheMud, volume: 0.8 })
		cut.shake(0.12)
	})
	// he gets up. Nobody would. He comes again
	loser.play(w(d + 15), ['Fallen_Up', 'Idle_A'], { then: stands(loser) })
	const again = loser.walk(w(d + 17.4), [out(to, 285, 1.5)], { speed: 0.72, clip: stagger, then: stands(loser) })
	// a blow he does not even lift an arm against; he is on his knees, and then on his hands
	film.strike(victor, loser, film.filmed(again) + 0.25, { react: false, plain: true, then: stands(victor) })
	loser.play(again + 0.25, ['Kneel_Down', 'Hit_A'], { rate: 1.2, then: 'Kneel_Idle', blend: 0.15 })
	// and the other does it, slowly, because he has to lift it first
	const lands = w(d + DOWN)
	const lifts = lands - HITS / HEAVY
	const under = beside('Execute', { id: 'gustcleaver', ...victor.place(lifts), facing: heading(to, from) }, { id: 'salt_villager_3', scale: GROWN })
	loser.shift(lifts + 0.4, under, 0.8).face(lifts + 0.4, under.facing, 0.8)
	victor.play(lifts, 'Execute', { rate: HEAVY, then: stands(victor), blend: 0.2 })
	victor.face(lifts + 0.2, heading(to, from), 0.2)
	// (he hears it come; then he falls as something falls that nobody holds any more)
	loser.play(lifts + 0.9, 'Executed', { rate: HEAVY, from: 0.9 * HEAVY, blend: 0.45 })
	loser.ends(lands)
	/** Where he lies, and the moments of it: the blade that is lifted, and what it does */
	const lain = loser.place(w(d + DOWN))
	film.when(again + 0.3, () => {
		film.fx('duel-blood', { at: lain, offset: [0, 1.2, 0], rotation: heading(to, from), params: { much: 0.5 } })
		void cut.audio.sound('duel-cut', { at: lain, volume: 0.8 })
	})
	film.when(again + 1.1, () => {
		film.fx('duel-mud', { at: lain, params: { much: 0.7 } })
		void cut.audio.sound('duel-fall', { at: lain, volume: 0.6 })
	})
	film.when(w(d + DOWN), () => {
		film.fx('duel-blood', { at: lain, offset: [0, 0.4, 0], rotation: heading(to, from), params: { much: 0.8 } })
		film.fx('duel-mud', { at: lain, params: { much: 1.1 } })
		film.fx('blood-pool', { at: out(lain, 300, 0.3), params: { size: 1.1, seconds: 400, color: [0.12, 0.01, 0.012] } })
		void cut.audio.sound('duel-maul', { at: lain, volume: 0.7 })
		void cut.audio.sound('duel-cut', { at: lain, volume: 1 })
		cut.shake(0.3)
	})
	// feet in the wet, each step of his; and breath before their mouths, for as long as they have it
	for (const [starts, ends] of [
		[w(d + 2.2), grabs],
		[w(d + 17.4), again]
	])
		for (let at = starts; at < ends; at += 0.62)
			film.when(at, () => {
				film.fx('duel-step', { at: loser.place(at), params: { much: 0.6 } })
				void cut.audio.sound('duel-step', { at: loser.place(at), volume: 0.5 })
			})
	breathes(film, loser, d - 2, film.filmed(again), 1.15)
	breathes(film, victor, d - 1.6, sits, 1.4)
	await strewn(
		film,
		[loser, victor, woman],
		[
			{ at: shoved + 1.02, place: inTheMud },
			{ at: again + 1.1, place: lain },
			{ at: w(d + DOWN), place: lain }
		]
	)
	victor.play(w(d + 24.8), ['Look_Round', 'Idle_A'], { then: stands(victor), blend: 0.6 })

	// ---- he sits; he eats

	between(sitter, w(sits), w(SNOW_BEGINS))
	between(corpse, w(sits), w(SNOW_BEGINS))
	sitter.stand(w(sits), SEAT, heading(SEAT, out(SEAT, 150, 5)))
	sitter.play(w(sits + 0.2), ['Sit_Down', 'OneKnee_Down', 'Idle_A'], {
		then: has(sitter, 'Sit_Eat') ? 'Sit_Eat' : has(sitter, 'Sit_Fire') ? 'Sit_Fire' : 'Idle_A'
	})
	if (!has(sitter, 'Sit_Eat')) sitter.acting.gesture(sits + 4, SNOW_BEGINS, 'eat', 1, 'r')
	// the body, on its face where it fell, until she turns it: it lies where her hands will find it (`beside`)
	const facedown = has(corpse, 'Turned_Body') && has(woman, 'Turn_Body') && !!actingClips.Turn_Body?.pair
	const kneeling = { id: 'salt_villager_2', ...KNEELS, facing: heading(KNEELS, SEAT) }
	const lies = facedown
		? beside('Turn_Body', kneeling, { id: 'salt_villager_3', scale: GROWN })
		: { ...out(KNEELS, (kneeling.facing * 180) / Math.PI, 0.9), facing: kneeling.facing + 1.5 }
	corpse.stand(w(sits), lies, lies.facing)
	corpse.play(w(sits) - 1, facedown ? 'Turned_Body' : ['Lie_Dead', 'Death_A'], facedown ? { rate: 0.0001 } : { loop: true })

	// ---- she goes from one to the next

	const first = out(DUEL, 20, 6.2)
	const slow = has(woman, 'Tired_Walk') ? 'Tired_Walk' : 'Walking_A'
	const over = out(first, 300, 1.2)
	between(woman, w(sits), w(SNOW_BEGINS))
	// she stands over one who is not hers; and comes on, to the one beside whom somebody sits and eats
	woman.stand(w(sits), over, heading(over, first))
	woman.play(w(sits), ['Stand_Over', 'Idle_A'], { loop: true })
	const far = Math.hypot(over.x - KNEELS.x, over.z - KNEELS.z)
	const arrives = woman.walk(w(hers + 2.4) - far / 0.85, [KNEELS], { speed: 0.85, clip: slow, then: 'Idle_A' })
	woman.face(arrives + 0.1, SEAT, 0.5)
	const down = arrives + 0.5
	woman.play(down, ['Kneel_Down', 'Idle_A'], { then: has(woman, 'Kneel_Idle') ? 'Kneel_Idle' : 'Idle_A' })
	const turns = down + 2.2
	woman.play(turns, ['Turn_Body', 'Interact', 'Idle_A'], {
		then: has(woman, 'Hold_Dead') ? 'Hold_Dead' : has(woman, 'Kneel_Idle') ? 'Kneel_Idle' : 'Idle_A'
	})
	// (she has him in her lap then, and rocks; both begin on the same beat)
	const holdsHim = turns + (actingClips.Turn_Body?.seconds ?? 5)
	if (has(woman, 'Hold_Dead')) woman.play(holdsHim, 'Hold_Dead', { loop: true, blend: 0.7 })
	if (facedown) corpse.play(turns, 'Turned_Body').play(holdsHim, ['Dead_Held', 'Lie_Dead'], { loop: true, blend: 0.7 })
	/** The second of the film she sees who it is */
	const sees = filmOf(turns + 2.45)
	woman.acting.gesture(sees + 0.5, sees + 4.2, 'cry', 1)

	// ---- what is heard, and what is not: from the second she sees him, nothing at all
	film.set(sees, () => {
		for (const bus of ['effects', 'ambience', 'music'] as const) cut.audio.volume(bus, 0, 0.12)
	})
	film.set(SNOW_BEGINS + 0.5, () => {
		cut.audio.volume('effects', 1, 3)
		cut.audio.volume('music', 1, 3)
		cut.audio.volume('ambience', 0.5, 4)
	})
	sound(film, d + 23.2, 'crows-leave', { at: HILL, volume: 0.5 })

	// ---- how it is seen

	// (all by the second he has him by the collar, and by the one he comes again)
	const [holdsAt, comesAgain] = [film.filmed(grabs), film.filmed(again)]
	// the two of them and nobody else, small, in what is left of the field: the camera has only just stopped
	film.shot(d, d + 4, FIRST_OF_THE_TWO(RESTS), { to: { distance: 10.2 }, of: [loser, victor], handheld: 0.07 })
	// his face: we know it. He has grown
	film.close(d + 4, d + 6.4, loser, { size: 'breast', past: victor, handheld: 0.18, aperture: 1.8 })
	// what he goes to: over his shoulder, and one foot drawn after the other
	film.shot(
		d + 6.4,
		d + 7.8,
		{ on: loser, h: 0.95, distance: 3.3, yaw: 122, pitch: -5, lens: 34 },
		{ to: { distance: 3 }, of: [victor], keep: [loser], handheld: 0.26, aperture: 2.4, focus: [1.2, 1.2] }
	)
	// from the side, both in it: he has him by the collar, and neither knows what comes next
	film.shot(
		d + 7.8,
		holdsAt + 1.1,
		{ ...out(to, 285, 0.4), h: 1.25, distance: 4.4, yaw: 16, pitch: 0, lens: 30 },
		{ to: { distance: 3.8, yaw: 10 }, of: [loser, victor], handheld: 0.34 }
	)
	// the other one's face over a fist: it is no older
	film.shot(
		holdsAt + 1.1,
		d + 12,
		{ on: victor, eyes: -0.08, distance: 2.7, yaw: 72, pitch: -6, lens: 24 },
		{ to: { distance: 2.45 }, of: [victor], keep: [loser], handheld: 0.26, aperture: 1.8 }
	)
	// off him; and down, on his back in the mud
	film.shot(
		d + 12,
		d + 14.3,
		{ ...out(holds, 285, 0.7), h: 1.2, distance: 6, yaw: 338, pitch: -1, lens: 32 },
		{ to: { ...out(holds, 285, 1.4), h: 0.95, distance: 5.4 }, of: [loser], keep: [victor], handheld: 0.34, ease: 'out' }
	)
	// stay down: he does not
	film.shot(
		d + 14.3,
		comesAgain - 0.5,
		{ ...out(holds, 285, 1.3), h: 0.8, distance: 3.6, yaw: 250, pitch: 1, lens: 30 },
		{ to: { distance: 3.3, h: 1 }, of: [loser], keep: [victor], handheld: 0.18, aperture: 2 }
	)
	film.shot(
		comesAgain - 0.5,
		film.filmed(lifts) + 0.5,
		{ ...out(to, 285, 0.9), h: 1, distance: 4.8, yaw: 30, pitch: -2, lens: 32 },
		{ to: { distance: 4.2, h: 0.8 }, of: [loser, victor], handheld: 0.32 }
	)
	// from the mud, as he would see it if he looked up: it goes as high as it will, and stays there for a breath
	film.shot(
		film.filmed(lifts) + 0.5,
		d + DOWN - 0.3,
		{ on: victor, h: 1.95, distance: 4.4, yaw: 74, pitch: -15, lens: 38 },
		{ to: { distance: 4.1 }, of: [victor], keep: [loser], handheld: 0.12 }
	)
	// and what it comes down on
	film.shot(
		d + DOWN - 0.3,
		d + 24.8,
		{ ...lain, h: 0.7, distance: 3.9, yaw: 56, pitch: 1, lens: 34 },
		{ to: { distance: 3.6, h: 0.5 }, of: [loser], keep: [victor], handheld: 0.2, aperture: 2.8 }
	)
	// who still stands: he looks for anybody, and there is nobody
	film.shot(
		d + 24.8,
		d + 26,
		{ on: victor, eyes: -0.12, distance: 3, yaw: 128, pitch: -3, lens: 24 },
		{ to: { distance: 2.8 }, of: [victor], handheld: 0.12, aperture: 1.8 }
	)
	film.shot(
		d + 26,
		sits,
		{ on: victor, h: 1.5, distance: 9.5, yaw: 292, pitch: 4, lens: 32 },
		{ to: { distance: 10.4 }, of: [victor], handheld: 0.05 }
	)
	// still: he sits, he eats. Behind him somebody small goes from one of the dead to the next
	const three = out(SEAT, 300, 1.1)
	film.shot(
		sits,
		sits + 3.4,
		{ ...three, h: 0.95, distance: 6.6, yaw: 342, pitch: 3, lens: 32 },
		{ to: { distance: 6 }, of: [sitter], keep: [corpse, woman], aperture: 5 }
	)
	// his mouth goes. The lens leaves him for who is behind him
	film.shot(
		sits + 3.4,
		hers,
		{ on: sitter, h: 1.05, distance: 2.8, yaw: 340, pitch: 0, lens: 28 },
		{ to: { distance: 2.6 }, of: [sitter], keep: [woman, corpse], aperture: 2, focus: [0, 0], handheld: 0.05 }
	)
	// she comes to the one beside him, and kneels. He does not look up
	film.shot(
		hers,
		filmOf(turns) + 1.6,
		{ ...three, h: 0.9, distance: 4.9, yaw: 326, pitch: 1, lens: 30 },
		{ to: { distance: 4.2 }, of: [woman, sitter], keep: [corpse], handheld: 0.06, aperture: 4 }
	)
	// her face as she turns him over (she bends over him: the lens is where her head is then, not where she kneels)
	const FACE_FROM = (heading(KNEELS, SEAT) * 180) / Math.PI + 180 + 24
	const bent = out(KNEELS, FACE_FROM + 156, 0.35)
	film.shot(
		filmOf(turns) + 1.6,
		sees + 2,
		{ ...bent, h: 0.84, distance: 2.5, yaw: FACE_FROM, pitch: 2, lens: 24 },
		{ to: { distance: 2.2 }, of: [woman], keep: [corpse], handheld: 0.06, aperture: 1.8 }
	)
	// what she sees: he is still in his striped shirt. And one who chews, and has stopped
	film.shot(
		sees + 2,
		sees + 3.7,
		{ ...out(KNEELS, (kneeling.facing * 180) / Math.PI, 0.5), h: 0.55, distance: 3.1, yaw: FACE_FROM - 40, pitch: 16, lens: 28 },
		{ to: { distance: 2.9 }, of: [corpse], keep: [woman], handheld: 0.05, aperture: 2.2 }
	)
	// and all of it from far off: the three of them, the stone, the hill, and the first flakes
	film.shot(
		sees + 3.7,
		SNOW_BEGINS,
		{ ...three, h: 1.8, distance: 10, yaw: 24, pitch: 7, lens: 32 },
		{ to: { distance: 12.5, h: 2.2 }, of: [], ease: 'steady' }
	)
}
