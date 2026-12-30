/**
 * The offer: the opening. The nursery of chapter 2 with every fire in the mountain out, and somebody sits on a child's bed who was not let in. He is
 * polite, he is the only one who came, and he lights with one hand what nobody else could. What he wants for it hangs on the wall
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { CAMP, NURSERY } from '../../game/missions/gallowmere/places'
import { environments } from '../../look/environments'
import { line, talk } from '../kit'
import {
	ashkaAt,
	at,
	backToPlay,
	bedAt,
	BLUE,
	breath,
	COLD,
	faceOf,
	GOLD,
	held,
	HERS,
	lamp,
	LIES,
	music,
	omaAt,
	type Rgb,
	says,
	skarnethAt,
	sleepers,
	sound,
	staged,
	thing,
	WARM,
	WHITE
} from './stage'

const { x: X, z: Z } = NURSERY
/** The oven at the east end, its mouth to the west */
const OVEN = at(X + 7.4, Z)
const HER_BED = bedAt(HERS, true)
/** He sits on the edge of the bed beside hers, his face down the room */
const SITS = at(HER_BED.x + 1.15, Z + 1.5)
const STOPS = at(X - 1.2, Z - 0.1)
const COMES = at(X - 8.4, Z)
const OMA = at(X - 3.4, Z + 0.7)
/** Where the bone hangs, on the south wall */
const WALL = at(X - 0.4, Z - 3.92)
const BY_WALL = at(X - 0.4, Z - 3)

/** The light of the oven, as white as snow, then gold; and one lamp each for those who speak */
const lights = (fire: number, color: Rgb, cold: number): Pick<MapEnvironment, 'lights'> => ({
	lights: [
		...(fire > 0 ? [lamp(1, at(OVEN.x - 0.9, Z), 1.1, color, 1.3 * fire, 13), lamp(2, at(X + 2, Z), 2.6, color, 0.6 * fire, 12)] : []),
		lamp(3, at(SITS.x - 2.6, Z - 1.4), 2.8, COLD, 1.5 * cold, 7),
		lamp(4, at(STOPS.x + 2, Z + 1.6), 2.6, COLD, 1.5 * cold, 7),
		lamp(5, at(X - 6, Z - 1), 2.8, COLD, cold, 9)
	]
})

export const offer = staged(98, { ...CAMP, radius: 60 }, async (film, cut) => {
	const [skarneth, ashka, oma, { children, hers }, bone, ...wood] = await Promise.all([
		skarnethAt(film, SITS, 262),
		ashkaAt(film, COMES, 90),
		omaAt(film, at(X - 8.4, Z + 0.8), 90),
		sleepers(film, 0, [HERS + 1]),
		thing(film, 'holy_bone', WALL, { yaw: 90, high: 1.7 }),
		...[0, 1, 2].map((k) => thing(film, 'board_s', COMES, { yaw: 60 * k, scale: 0.8 }))
	])
	film.set(0, () => cut.env.apply({ ...BLUE, ...lights(0, WHITE, 1) }, 0))
	film.grade(0, { exposure: 1.4, vignette: 0.34, saturation: 0.86 })
	film.fade(0, 2.4, 1, 0)
	music(film, 0, null, { crossfade: 1.5 })
	sound(film, 0, 'squall', undefined, 0.4)
	line(film, 1, 'narrator', { key: 'gallowmere.offer.narrator' }, { seconds: 8 })

	// forty beds, and nothing burns. Then somebody runs
	skarneth
		.fade(-30, 0, 0)
		.fade(9.2, 1, 0)
		.lift(-20, LIES - 0.1, 0)
		.play(-20, ['Sit_Fire'], { loop: true })
	oma.fade(-30, 0, 0)
	film.shot(0, 5.4, { x: X + 5.4, z: Z + 1.9, h: 0.75, distance: 3.6, yaw: 306, pitch: 13, lens: 34 }, { to: { x: X + 3.6 }, of: [], ease: 'steady' })
	const runs = 5.2
	const stops = ashka.walk(runs, [STOPS], { speed: 2.9, clip: 'Running_A', then: 'Free_Idle' })
	for (const [i, each] of wood.entries()) {
		held(each, ashka, runs - 0.2, stops + 0.3, { ahead: 0.5, high: 1.25 + i * 0.12 })
		each?.lift(stops + 0.32, 0.06 + i * 0.05, 0.3, 'in').shift(stops + 0.32, at(STOPS.x + 0.7 + i * 0.3, STOPS.z - 0.5 + i * 0.5), 0.35)
	}
	sound(film, stops + 0.6, 'on-wood', STOPS, 0.5)
	film.shot(
		5.4,
		stops + 0.9,
		{ x: X - 3, z: Z, h: 1.5, distance: 7.6, yaw: 268, pitch: 6, lens: 32 },
		{ of: [ashka], to: { distance: 6.6 }, ease: 'steady' }
	)
	// what she sees: a bed, and who sits on it
	const seen = stops + 0.9
	film.shot(
		seen,
		seen + 4,
		{ x: SITS.x - 0.4, z: SITS.z - 0.1, h: 1.35, distance: 6.4, yaw: 74, pitch: 5, lens: 34 },
		{ of: [skarneth], keep: children, to: { distance: 5.4 }, ease: 'steady' }
	)
	const said = seen + 4.1
	const [away, shivers] = talk(film, said, [
		says(ashka, 'gallowmere.offer.ashka.away', { to: skarneth, gesture: false }),
		says(skarneth, 'gallowmere.offer.skarneth.shivering', { to: hers, gesture: false, stands: true, after: 0.7 })
	])
	faceOf(film, seen + 4, away[1] + 0.4, ashka, skarneth, { near: 'face', aside: -20 })
	faceOf(film, away[1] + 0.4, shivers[1] + 0.4, skarneth, STOPS, { near: 'breast', aside: 24, turns: false })

	// his hand over the ash. It catches: white, and then gold
	const kneels = shivers[1] + 0.4
	const lit = kneels + 2.4
	const golden = lit + 1.5
	const BY_OVEN = at(OVEN.x - 1.75, Z + 0.15)
	skarneth
		.stand(kneels, BY_OVEN, Math.PI / 2)
		.lift(kneels, 0, 0)
		.play(kneels, 'Light_Fire', { from: 0 })
	film.shot(
		kneels,
		lit + 2.6,
		{ x: OVEN.x - 0.9, z: Z, h: 1, distance: 3.6, yaw: 28, pitch: 12, lens: 30 },
		{ of: [], keep: [skarneth], to: { distance: 3.1 }, ease: 'steady' }
	)
	sound(film, lit, 'kiln-stirs', OVEN, 0.9)
	// (nothing plays in the cold. His tune comes with the warmth, and goes as he gives them what they asked for)
	music(film, golden, 'skarneth', { crossfade: 4, volume: 0.55 })
	film.set(lit, () => cut.env.apply({ ...lights(0.5, WHITE, 1) }, 0.3))
	film.set(golden, () =>
		cut.env.apply({ ...WARM, light: { ...WARM.light, ambient: 0.46, ambientColor: [0.72, 0.62, 0.62], sun: 0.36 }, ...lights(1, GOLD, 0.35) }, 1.8)
	)
	film.grade(golden, { exposure: 1.12, vignette: 0.32, saturation: 0.94 }, 1.8)
	film.during(lit, 1e6, () => {
		const fire = film.fx('torch', { at: OVEN, offset: [-0.35, 0.55, 0], scale: 1.5 })
		return () => fire?.stop()
	})
	// she breathes in
	const breathes = lit + 2.6
	film.shot(
		breathes,
		breathes + 3,
		{ x: HER_BED.x, z: HER_BED.z + 0.45, h: LIES + 0.28, distance: 2.3, yaw: 318, pitch: 26, lens: 24 },
		{ of: hers ? [hers] : [], to: { distance: 2 }, ease: 'steady' }
	)
	skarneth
		.stand(breathes, SITS, (258 * Math.PI) / 180)
		.lift(breathes, LIES - 0.1, 0)
		.play(breathes, ['Sit_Fire'], { loop: true, blend: 0 })
	const NEARER = at(X + 0.6, Z - 0.3)
	ashka.stand(breathes, NEARER, Math.PI / 2).play(breathes, 'Free_Idle', { loop: true })

	// what is said
	oma
		.stand(breathes, OMA, Math.PI / 2)
		.fade(breathes, 1, 0)
		.play(breathes, 'Free_Idle', { loop: true })
	const speaks = breathes + 3.2
	const [what, neighbour, you, brine, done, , token, ask, dawn] = talk(film, speaks, [
		says(ashka, 'gallowmere.offer.ashka.what', { to: skarneth, gesture: false }),
		says(skarneth, 'gallowmere.offer.skarneth.neighbour', { to: ashka, gesture: false, stands: true, after: 0.8 }),
		says(ashka, 'gallowmere.offer.ashka.you', { to: skarneth, gesture: false, after: 0.6 }),
		says(skarneth, 'gallowmere.offer.skarneth.brinehold', { to: ashka, gesture: false, stands: true, after: 0.5 }),
		says(ashka, 'gallowmere.offer.ashka.done', { to: skarneth, gesture: false, after: 0.7 }),
		says(skarneth, 'gallowmere.offer.skarneth.coast', { to: ashka, gesture: false, stands: true, after: 0.4 }),
		says(skarneth, 'gallowmere.offer.skarneth.bone', { to: ashka, gesture: false, stands: true, after: 0.7 }),
		says(oma, 'gallowmere.offer.oma.ask', { to: ashka, gesture: false, after: 0.6 }),
		says(skarneth, 'gallowmere.offer.skarneth.dawn', { to: oma, gesture: false, stands: true, after: 0.8 })
	])
	const HIM = { turns: false, aside: 24 } as const
	faceOf(film, breathes + 3, what[1] + 0.3, ashka, skarneth, { near: 'breast', aside: -20 })
	// (both, once: how large he is, and how small he has made himself)
	film.shot(
		what[1] + 0.3,
		neighbour[1] + 0.3,
		{ x: (SITS.x + NEARER.x) / 2, z: Z + 0.6, h: 1.4, distance: 7.2, yaw: 14, pitch: 6, lens: 36 },
		{ of: [skarneth, ashka], to: { distance: 6.6 }, ease: 'steady' }
	)
	faceOf(film, neighbour[1] + 0.3, you[1] + 0.2, ashka, skarneth, { near: 'face', aside: -20 })
	faceOf(film, you[1] + 0.2, brine[1] + 0.3, skarneth, NEARER, { near: 'breast', ...HIM })
	faceOf(film, brine[1] + 0.3, done[1] + 0.2, ashka, skarneth, { near: 'face', aside: -20 })
	faceOf(film, done[1] + 0.2, token[1] + 0.3, skarneth, NEARER, { near: 'face', ...HIM })
	faceOf(film, token[1] + 0.3, ask[1] + 0.3, oma, ashka, { near: 'breast', aside: 18 })
	faceOf(film, ask[1] + 0.3, dawn[1] + 0.4, skarneth, OMA, { near: 'face', ...HIM })

	// she looks at the girl. At forty beds. And takes it off the wall
	const looks = dawn[1] + 0.4
	ashka.face(looks, HER_BED, 0.6).face(looks + 2, COMES, 0.9)
	faceOf(film, looks, looks + 2, ashka, HER_BED, { near: 'face', aside: -18, turns: false })
	// (with her eyes: neither of them stands in the picture)
	for (const each of [ashka, oma]) each.fade(looks + 2, 0, 0).fade(looks + 4.4, 1, 0)
	film.shot(
		looks + 2,
		looks + 4.4,
		{ x: X - 3, z: Z + 0.2, h: 0.9, distance: 5.6, yaw: 272, pitch: 9, lens: 38 },
		{ of: [], to: { x: X - 5 }, ease: 'steady' }
	)
	const takes = looks + 4.4
	ashka.stand(takes, at(BY_WALL.x + 0.1, BY_WALL.z + 0.2), Math.PI).play(takes, 'Press_Stone', { rate: 0.9 })
	film.shot(
		takes,
		takes + 2.6,
		{ x: WALL.x, z: WALL.z + 0.5, h: ashka.tall * 0.66, distance: 5, yaw: 250, pitch: 3, lens: 30 },
		{ of: [ashka], to: { distance: 4.5 }, ease: 'steady' }
	)
	const gives = takes + 2.6
	music(film, gives, null, { crossfade: 2.5 })
	const HANDS = at(SITS.x - 1.5, Z + 0.1)
	const HE = at(HANDS.x + 0.95, HANDS.z + 0.1)
	const SHE = at(HANDS.x - 0.95, HANDS.z - 0.1)
	// (he gets up for it: only now is it seen how far up that goes)
	ashka.stand(gives, SHE, Math.PI / 2).play(gives, 'Hand_Over', { then: 'Free_Idle' })
	skarneth
		.stand(gives, HE, -Math.PI / 2)
		.lift(gives, 0, 0)
		.play(gives, 'Take_Over', { then: 'Holds_Small', blend: 0 })
	if (bone) {
		held(bone, ashka, takes + 1.5, gives + 1.2, { ahead: 0.62, high: 1.5 })
		held(bone, skarneth, gives + 1.3, gives + 7, { ahead: 0.66, high: 1.75 })
	}
	film.shot(
		gives,
		gives + 1.9,
		{ x: HANDS.x, z: HANDS.z, h: 1.6, distance: 3.2, yaw: 8, pitch: 4, lens: 26 },
		{ of: [], keep: [ashka, skarneth], to: { distance: 2.8 }, ease: 'steady' }
	)
	film.shot(
		gives + 1.9,
		gives + 5,
		{ x: HANDS.x + 0.2, z: HANDS.z, h: skarneth.tall * 0.52, distance: 7.4, yaw: 16, pitch: -2, lens: 34 },
		{ of: [skarneth, ashka], to: { distance: 6.8 }, ease: 'steady' }
	)

	// he is gone. She says it, and nothing changes
	const alone = gives + 5
	skarneth.fade(alone, 0, 0)
	bone?.fade(alone, 0, 0)
	const LAST = at(X + 3.4, Z - 0.2)
	ashka.stand(alone, LAST, Math.PI / 2).play(alone, 'Free_Idle', { loop: true })
	oma.stand(alone, at(LAST.x - 2, Z + 0.7), Math.PI / 2 + 0.3)
	music(film, alone, 'loss-under', { crossfade: 3, volume: 0.65 })
	const [answer, know] = talk(film, alone + 0.7, [
		says(oma, 'gallowmere.offer.oma.answer', { to: ashka, gesture: false }),
		says(ashka, 'gallowmere.offer.ashka.know', { to: OVEN, gesture: false, stands: true, unheard: true, after: 1, seconds: 5.6 })
	])
	faceOf(film, alone, answer[1] + 0.3, oma, ashka, { near: 'face', aside: 18 })
	faceOf(film, answer[1] + 0.3, know[1] + 0.2, ashka, OVEN, { near: 'face', aside: -24 })
	// the gold goes down the room, bed by bed
	const goes = know[1] + 0.2
	film.set(goes - 0.1, () => cut.env.apply({ ...WARM, ...lights(1.1, GOLD, 0) }, 2.4))
	film.shot(
		goes,
		goes + 4.4,
		{ x: X + 0.5, z: Z, h: 1.1, distance: 9.6, yaw: 88, pitch: 9, lens: 38 },
		{ of: [], to: { distance: 11 }, ease: 'steady' }
	)
	film.fade(goes + 3.2, goes + 4.4, 0, 1)
	breath(film, [ashka, oma, ...children.slice(0, 12)], 1, lit)
	const out = goes + 4.5
	film.set(out - 0.05, () => cut.env.apply({ ...environments.gallowmere, lights: [] }, 0))
	film.grade(out - 0.05, { exposure: 1, vignette: 0, saturation: 1 }, 0)
	film.fade(out, out + 1, 1, 0)
	music(film, out, null, { crossfade: 2 })
	backToPlay(film, out, at(CAMP.x + 10, CAMP.z + 22))
	await film.warm([0, 6, seen, lit + 1, speaks, gives, out])
})
