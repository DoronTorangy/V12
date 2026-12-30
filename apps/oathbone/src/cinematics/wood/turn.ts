/** Somebody lives here: the turn. Behind a curtain of silk there is a street, and it is a better one than hers. She sees it, and does it all the same */
import { CURTAIN, FLOOR } from '../../game/missions/wood/places'
import { environments } from '../../look/environments'
import { dress, talk } from '../kit'
import { at, held, lampBeside, lit, music, says, seen as face, somebody, sound, staged, steps, thing } from './stage'

/** Where she stops, before a doorstep, and what stands on it */
const HERS = at(CURTAIN.x + 21, CURTAIN.z + 8.2)
const STEP = at(HERS.x + 0.55, HERS.z + 0.5)
/** Somebody's supper, across the street from it; he goes down on a knee beside it, and comes from there to her */
const BOWL = at(HERS.x - 2.4, HERS.z + 1.9)
const KNEELS = at(BOWL.x - 0.95, BOWL.z - 0.1)
const HIS = at(HERS.x - 2.7, HERS.z - 0.3)
/** Down the street, to the white hall */
const DOWN = at(CURTAIN.x + 62, CURTAIN.z + 14)

/** The street's evening, darker than in the game: what is seen is seen by its own lamps, and these hang beside faces */
const DUSK = {
	...environments.woodDusk,
	light: { ...environments.woodDusk.light, ambient: 0.95, ambientColor: [0.4, 0.44, 0.74] as [number, number, number], sun: 1, sunUp: 38 },
	lamps: { ...environments.woodDusk.lamps, brightness: 1.15 }
}

export const turn = staged(64, { ...CURTAIN, radius: 40 }, async (film, cut) => {
	// it has grown dark by the time she stands before it: the light there is hangs in the trees
	film.set(0, () => cut.env.apply(DUSK, 0))
	const [ashka, fusewick, shoe] = await Promise.all([
		somebody(film, 'cinderhart', at(CURTAIN.x - 8, CURTAIN.z - 5.2), 50, { bare: true }),
		somebody(film, 'fusewick', at(CURTAIN.x - 9.6, CURTAIN.z - 5), 50, { bare: true }),
		thing(film, 'moth_shoe', STEP, { yaw: 200, scale: 1.45, high: 0.02 })
	])
	const inHand = shoe ? [shoe] : []
	await Promise.all([lampBeside(film, at(CURTAIN.x + 0.6, CURTAIN.z - 1.8), 2.6, 1.1), lampBeside(film, at(HERS.x + 1.4, HERS.z - 1.9), 2.8, 0.4)])
	await thing(film, 'moth_bowl', BOWL, { yaw: 30, scale: 1.4 })
	film.grade(0, { exposure: 0.94, contrast: 1.12, vignette: 0.42, saturation: 0.86 })
	dress(film, { key: '#ffb878', rim: '#93a0ff', much: 0.54, rimMuch: 1.35, air: 'scales' })
	film.fade(0, 1.2, 1, 0)

	// boots in the fern; a curtain, and light through it
	const door = at(CURTAIN.x - 1.6, CURTAIN.z - 0.6)
	const there = ashka.walk(0, [door], { speed: 1.5 })
	fusewick.walk(0.2, [at(door.x - 1.9, door.z - 1)], { speed: 1.5 })
	for (const [who, volume] of [
		[ashka, 0.4],
		[fusewick, 0.25]
	] as const)
		steps(film, who, 0, there + 0.4, { volume })
	film.shot(0, 2.5, { on: ashka, h: 0.5, distance: 4, yaw: 268, pitch: 2, lens: 30 }, { to: { distance: 3.5 }, of: [], handheld: 0.12 })
	film.shot(
		2.5,
		there - 0.1,
		{ x: door.x - 1, z: door.z - 0.6, h: 1.9, distance: 8.6, yaw: 14, pitch: 3, lens: 36 },
		{ to: { distance: 7.4 }, of: [], ease: 'steady', handheld: 0.08 }
	)
	ashka.play(there, ['Push_Aside', 'Interact'], { then: 'Free_Idle' })
	sound(film, there + 0.6, 'on-silk', door, 0.8)
	sound(film, there + 1.3, 'voice-ashka-breath', door, 0.35)
	face(film, there - 0.1, there + 3, ashka, at(door.x + 5, door.z + 4), { aside: 18, push: 0.86 })

	// a street in the trees
	const seen = there + 3
	// (glass and a harp, for a street in the trees; none at all while she says what she will do)
	music(film, 0, null, { crossfade: 1.5 })
	music(film, seen - 0.6, 'wood-danger', { crossfade: 1.5, volume: 0.6 })
	film.shot(
		seen,
		seen + 4.6,
		{ x: CURTAIN.x + 20, z: CURTAIN.z + 7.4, h: 2.2, distance: 15, yaw: 72, pitch: 3, lens: 44 },
		{ to: { x: CURTAIN.x + 25, h: 2.4 }, of: [], ease: 'steady' }
	)
	sound(film, seen + 0.3, 'lamp-lit', at(HERS.x + 6, HERS.z + 2), 0.7)
	film.during(seen, film.seconds, () => {
		const steam = film.fx('bowl-steam', { at: { ...BOWL, y: FLOOR + 0.45 } })
		return () => steam?.stop()
	})

	// somebody was here a moment ago: supper, still hot, and her boots go by behind it
	const by = seen + 4.4
	ashka.stand(by, at(HERS.x - 5, HERS.z - 1.6), 1.2).face(ashka.walk(by + 0.2, [HERS], { speed: 1.7 }) + 0.05, STEP, 0.3)
	steps(film, ashka, by, by + 3.6, { volume: 0.45 })
	fusewick.fade(by, 0, 0).fade(seen + 7.2, 1, 0)
	film.shot(
		seen + 4.6,
		seen + 7.2,
		{ ...BOWL, h: 0.42, distance: 2.5, yaw: 196, pitch: 5, lens: 34 },
		{ to: { distance: 2.3 }, of: [], ease: 'steady', aperture: 2, focus: [0, 2.6] }
	)
	lit(film, seen + 4.6, seen + 9, at(BOWL.x + 0.7, BOWL.z + 0.6), { high: 1.7, much: 0.22 })
	// who makes fires feels for what is left of one
	fusewick.stand(seen + 7.2, KNEELS, Math.PI / 2).play(seen + 7.2, ['Hand_Over_Ash', 'OneKnee_Idle', 'Interact'], { loop: true, from: 0.6 })
	film.shot(
		seen + 7.2,
		seen + 9.1,
		{ x: BOWL.x - 0.5, z: BOWL.z, h: 1.06, distance: 5, yaw: 300, pitch: 9, lens: 34 },
		{ to: { distance: 4.7 }, of: [fusewick], aperture: 2.8, focus: [-0.5, 0.4] }
	)
	// and somebody who is not tall
	const picks = seen + 9.4
	ashka.play(picks, ['Pick_Up', 'Interact'], { then: 'Holds_Small' })
	sound(film, picks + 0.4, 'duel-armour', HERS, 0.35)
	lit(film, seen + 9.1, picks + 2, at(STEP.x + 0.8, STEP.z - 0.9), { high: 1.8, much: 0.2 })
	film.shot(
		seen + 9.1,
		picks + 2,
		{ ...STEP, h: 0.3, distance: 3.3, yaw: 296, pitch: 8, lens: 32 },
		{ to: { distance: 2.6 }, of: [], ease: 'steady', aperture: 2.4 }
	)
	// how small it is in her hands; and then she who holds it
	const holds = { x: Math.sin(0.83) * 0.44, z: Math.cos(0.83) * 0.44 }
	film.shot(
		picks + 2,
		picks + 4.6,
		{ x: HERS.x + holds.x * 0.6, z: HERS.z + holds.z * 0.6, h: 2.35, distance: 4, yaw: 254, pitch: -5, lens: 26 },
		{ of: [ashka], keep: inHand, to: { distance: 3.6 }, ease: 'steady', aperture: 2, focus: [-0.5, 0.35] }
	)

	const [town, see, frightened, mine, home, four] = talk(film, picks + 4.4, [
		says(fusewick, 'wood.turn.fusewick.town', { to: DOWN, gesture: false }),
		says(ashka, 'wood.turn.ashka.see', { to: null, gesture: false, after: 0.6 }),
		says(fusewick, 'wood.turn.fusewick.frightened', { to: ashka, gesture: ['openHand', 'point'], after: 1 }),
		says(ashka, 'wood.turn.ashka.mine', { to: fusewick, gesture: false, stands: true, after: 0.7 }),
		says(fusewick, 'wood.turn.fusewick.home', { to: ashka, gesture: 'bothHands', after: 0.6 }),
		says(ashka, 'wood.turn.ashka.four', { to: fusewick, gesture: false, stands: true, after: 0.8 })
	])
	// he says it from where he kneels, and gets up from it
	face(film, picks + 4.6, town[1] + 0.2, fusewick, DOWN, { near: 'breast', aside: 34, turns: false, pitch: 4, rise: -0.4 })
	fusewick.play(town[1] + 0.2, ['OneKnee_Up', 'Free_Idle'], { rate: 1.3, then: 'Free_Idle' })
	fusewick.face(fusewick.walk(town[1] + 1.5, [HIS], { speed: 1.7 }) + 0.3, HERS, 0.4)
	steps(film, fusewick, town[1] + 1.5, see[1] + 1.4, { volume: 0.25 })
	face(film, town[1] + 0.2, see[1] + 0.4, ashka, DOWN, { aside: 20, turns: false, keep: inHand })
	const [f, m, h, n] = [frightened[0], mine[1], home[1], four[0]]
	face(film, see[1] + 0.4, f + 2.9, fusewick, ashka, { near: 'breast', aside: 34 })
	// (what he speaks of, in her hands; the thumb goes over it)
	film.shot(
		f + 2.9,
		f + 4.5,
		{ x: HERS.x + holds.x, z: HERS.z + holds.z, h: 2.05, distance: 2.5, yaw: 236, pitch: 20, lens: 20 },
		{ of: [], to: { distance: 2.4 }, ease: 'steady', aperture: 2 }
	)
	lit(film, f + 2.9, f + 4.5, at(HERS.x + 1.4, HERS.z + 0.2), { high: 3, much: 0.24 })
	face(film, f + 4.5, frightened[1] + 0.3, fusewick, ashka, { aside: 46 })
	face(film, frightened[1] + 0.3, m + 0.3, ashka, fusewick, { aside: -20, keep: inHand, pitch: -4 })
	face(film, m + 0.3, h + 0.4, fusewick, ashka, { near: 'breast', aside: 36, pitch: 6 })
	face(film, h + 0.4, n + 3.7, ashka, fusewick, { near: 'breast', aside: -24, keep: inHand, pitch: -3 })
	// (he has counted it too)
	face(film, n + 3.7, n + 5.6, fusewick, ashka, { aside: 44, turns: false })
	fusewick.acting.gesture(n + 3.5, n + 6, 'lookDown', 0.9)
	face(film, n + 5.6, four[1] + 0.3, ashka, fusewick, { near: 'eyes', aside: -18, keep: inHand, push: 0.86 })
	// (in the shots that are his alone it would lie in the air: she who holds it is out of their way)
	for (const [from, until] of [
		[picks + 4.6, town[1] + 0.2],
		[see[1] + 0.4, f + 2.9],
		[f + 4.5, frightened[1] + 0.3],
		[m + 0.3, h + 0.4],
		[n + 3.7, n + 5.6]
	])
		shoe?.fade(from, 0, 0).fade(until, 1, 0)

	// back exactly where it was
	const down = four[1] + 0.5
	music(film, down, null, { crossfade: 3 })
	// (planned after the shots that turn her: said at once, she would begin to turn in the middle of her line)
	film.plan(() => {
		ashka.face(film.world(down), STEP, 0.4)
		// (and only then is it known where her hands are, all the while she has it; it touches the ground as the clip lets go of it)
		held(shoe, ashka, picks + 1.45, down + 1, { ahead: 0.64, high: 1.84, rise: 1.5 })
		shoe?.shift(down + 1.8, STEP, 0.7, 'soft').lift(down + 1.8, 0.02, 1)
	})
	ashka.play(down + 0.3, ['Set_Down', 'Interact'], { then: 'Free_Idle' })
	sound(film, down + 0.8, 'knee', HERS, 0.4)
	sound(film, down + 1.8, 'on-clay', STEP, 0.25)
	lit(film, four[1] + 0.3, down + 3.6, at(STEP.x + 0.8, STEP.z - 0.9), { high: 1.8, much: 0.2 })
	film.shot(
		four[1] + 0.3,
		down + 3.6,
		{ ...STEP, h: 0.3, distance: 3.1, yaw: 296, pitch: 8, lens: 32 },
		{ to: { distance: 2.4 }, of: [], ease: 'steady', aperture: 2.4 }
	)
	const [burn] = talk(film, down + 4.4, [says(ashka, 'wood.turn.ashka.burn', { to: DOWN, gesture: false })])
	film.plan(() => ashka.face(film.world(down + 3.5), DOWN, 0.6))
	// (and nothing more for as long as a breath is)
	const wide = burn[1] + 1.3
	const hears = burn[0] + 2.4
	face(film, down + 3.6, hears, ashka, DOWN, { aside: 20, turns: false })
	// (his hands, which are to do it)
	fusewick
		.stand(hears - 0.3, at(HERS.x - 1.3, HERS.z - 2.6), 1.1)
		.play(hears - 0.2, ['Chains_Off', 'Free_LookDown'], { from: 0.9, then: 'Free_Idle' })
	face(film, hears, hears + 1.7, fusewick, DOWN, { near: 'body', aside: -36, pitch: 4, turns: false, rise: 0.25 })
	face(film, hears + 1.7, wide, ashka, DOWN, { near: 'eyes', aside: 16, turns: false, push: 0.88 })
	sound(film, burn[1] + 0.2, 'heartbeat', HERS, 0.5)
	// (the street once more, with everything in it where it was. She goes; he stays before it a little longer)
	ashka.walk(wide + 0.3, [at(HERS.x - 2.6, HERS.z - 0.9), at(HERS.x - 9, HERS.z - 3.4)], { speed: 1.7 })
	steps(film, ashka, wide + 0.3, wide + 4, { volume: 0.5 })
	fusewick.play(wide, 'Free_Idle', { loop: true })
	film.shot(
		wide,
		wide + 4.2,
		{ x: HERS.x + 3, z: HERS.z - 0.8, h: 1.7, distance: 12.5, yaw: 76, pitch: 3, lens: 40 },
		{ to: { distance: 13.6 }, of: [], ease: 'steady' }
	)
	music(film, burn[1] - 0.6, 'loss-under', { crossfade: 0.5 })
	film.fade(wide + 3, wide + 4.2, 0, 1)
	film.seconds = wide + 4.3
	film.set(film.seconds - 0.05, () => cut.env.apply(environments.woodDusk, 0))
	await film.warm([0, seen + 0.2, picks, picks + 6])
})
