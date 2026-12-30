/** The chapel: the turn. What he came for is not there. He asks somebody, politely; what he does then is seen on Ashka's face alone */
import type { MapEnvironment } from '@v12-engine/engine'
import { ALTAR, CHAPEL } from '../../game/missions/gallowmere/places'
import { environments } from '../../look/environments'
import { talk } from '../kit'
import { ashkaAt, at, backToPlay, COLD, faceOf, GOLD, lamp, music, says, skarnethAt, somebody, sound, staged, thing } from './stage'

const { x: X, z: Z } = ALTAR
const STAND = at(X + 8.4, Z)
const HE = at(X + 5.7, Z + 0.2)
/** Who still lives there, against the foot of a column */
const LIES = at(X + 4.8, Z - 3)
const OVER = at(LIES.x - 0.2, LIES.z + 1.25)
const SHE = at(X - 1.4, Z + 0.6)

const DIM = {
	...environments.gallowmere,
	sky: [0.05, 0.06, 0.08],
	light: {
		...environments.gallowmere.light,
		ambient: 0.5,
		ambientColor: [0.52, 0.6, 0.78],
		ground: [0.2, 0.2, 0.24],
		sun: 0.7,
		sunColor: [0.7, 0.8, 1],
		sunAround: 80,
		sunUp: 36
	},
	fog: { color: [0.06, 0.07, 0.1], start: 14, end: 52 },
	weather: undefined
} satisfies MapEnvironment
/** By the candles, and by what the window leaves */
const CANDLES = [
	lamp(10, at(STAND.x - 0.8, Z + 1.7), 1.9, GOLD, 2, 8),
	lamp(11, at(STAND.x - 0.8, Z - 1.7), 1.7, GOLD, 1.5, 7),
	lamp(12, at(X, Z + 3), 2.2, GOLD, 1.4, 8)
]
const WINDOW = [
	lamp(13, at(HE.x + 1.6, Z + 1.4), 3.2, COLD, 1.5, 7),
	lamp(14, at(SHE.x + 1.6, Z - 1.6), 2.3, COLD, 0.7, 6),
	lamp(15, at(LIES.x + 1.2, LIES.z + 1.6), 1.6, COLD, 0.9, 5)
]

export const chapel = staged(46, { ...CHAPEL, radius: 60 }, async (film, cut) => {
	const [skarneth, ashka, castellan, lit, out, near, far, ...dead] = await Promise.all([
		skarnethAt(film, at(X - 1, Z + 0.3), 90),
		ashkaAt(film, SHE, 84),
		somebody(film, 'reefpiker', LIES, 20, { owner: 3, bare: true, name: 'castellan' }),
		thing(film, 'bone_stand_lit', STAND, { yaw: 270, scale: 1.1 }),
		thing(film, 'bone_stand', STAND, { yaw: 270, scale: 1.1 }),
		thing(film, 'candles', at(X + 1.4, Z + 3.4)),
		thing(film, 'candles', at(X + 7.4, Z - 3.4)),
		...[
			['shoalguard', 1.6, -2.4, 40],
			['barbcaster', 2.6, 2.6, 200],
			['shoalguard', 6.6, 3, 130],
			['pearlseer', -3.4, -2.2, 300],
			['barbcaster', -4.6, 2.4, 80]
		].map(([who, dx, dz, degrees]) => somebody(film, who as 'shoalguard', at(X + Number(dx), Z + Number(dz)), Number(degrees), { owner: 3 }))
	])
	for (const each of dead) each.play(-20, 'Death_A')
	castellan.play(-20, 'Fallen_Idle', { loop: true })
	out?.fade(-30, 0, 0)
	ashka.play(-20, 'Free_Idle', { loop: true })
	film.set(0, () => cut.env.apply({ ...DIM, lights: [...CANDLES, WINDOW[1], WINDOW[2]] }, 0))
	film.grade(0, { exposure: 1.35, vignette: 0.36, saturation: 0.86 })
	film.fade(0, 1.6, 1, 0)
	music(film, 0, null, { crossfade: 2 })

	// an empty stand with the shape of a long bone worn into the velvet. Somebody comes to it
	const there = skarneth.walk(0.2, [HE], { speed: 1.5, clip: 'Walking_A', then: 'Free_Idle' })
	film.shot(
		0,
		there - 0.6,
		{ x: STAND.x, z: Z, h: 1.35, distance: 3.4, yaw: 40, pitch: 20, lens: 30 },
		{ of: [], to: { distance: 2.7 }, ease: 'steady' }
	)
	// nothing in his face moves. All the candles go out
	const dark = there + 1.9
	faceOf(film, there - 0.6, dark + 1.8, skarneth, STAND, { near: 'breast', aside: 26, turns: false })
	film.set(dark, () => cut.env.apply({ lights: [...WINDOW, lamp(16, at(X + 8, Z - 1.4), 3, COLD, 1, 7)] }, 0.12))
	film.grade(dark, { exposure: 1.42, vignette: 0.42, saturation: 0.7 }, 0.2)
	lit?.fade(dark, 0, 0)
	out?.fade(dark, 1, 0)
	for (const each of [near, far]) each?.fade(dark, 0, 0.08)
	sound(film, dark, 'fades', STAND, 0.6)
	const asks = dark + 1.9
	const [where, moved] = talk(film, asks, [
		says(skarneth, 'gallowmere.chapel.skarneth.where', { to: LIES, gesture: false }),
		says(castellan, 'gallowmere.chapel.castellan.moved', { to: skarneth, gesture: false, stands: true, after: 0.8, seconds: 5.4, loud: 0.6 })
	])
	faceOf(film, dark + 1.8, where[1] + 0.4, skarneth, LIES, { near: 'face', aside: 20 })
	film.shot(
		where[1] + 0.4,
		moved[1] + 0.3,
		{ on: castellan, h: 0.95, distance: 3.3, yaw: 218, pitch: 7, lens: 26 },
		{ of: [castellan], to: { distance: 3 }, ease: 'steady' }
	)
	// he picks him up as one picks up a cup: his back is before it. Then only she is seen
	const lifts = moved[1] + 0.3
	skarneth.stand(lifts, OVER, Math.PI + 0.1).play(lifts, 'Grab_Collar', { then: 'Grab_Hold' })
	film.shot(
		lifts,
		lifts + 1.2,
		{ x: OVER.x, z: OVER.z, h: skarneth.tall * 0.5, distance: 6.6, yaw: 190, pitch: 0, lens: 32 },
		{ of: [], keep: [skarneth, castellan] }
	)
	castellan.lift(lifts + 0.5, 0.9, 0.7)
	const face = lifts + 1.2
	const hears = face + 1.8
	sound(film, hears, 'on-shell', OVER, 0.8)
	ashka.face(face - 0.1, OVER, 0.01)
	faceOf(film, face, hears + 2.4, ashka, OVER, { near: 'face', aside: -20, turns: false })
	castellan.lift(hears + 1, 0, 0.6).play(hears + 1, 'Death_A', { from: 1 })
	// he wipes his hand
	const wipes = hears + 2.4
	const TURNED = at(X + 3.6, Z - 0.6)
	skarneth.stand(wipes, TURNED, -Math.PI / 2 + 0.2).play(wipes, 'Holds_Small', { loop: true })
	const [rude, what, collect] = talk(film, wipes + 0.7, [
		says(skarneth, 'gallowmere.chapel.skarneth.rude', { to: ashka, gesture: false }),
		says(ashka, 'gallowmere.chapel.ashka.what', { to: skarneth, gesture: false, after: 0.9 }),
		says(skarneth, 'gallowmere.chapel.skarneth.collect', { to: ashka, gesture: false, after: 1.1 })
	])
	music(film, rude[0], 'skarneth', { crossfade: 4, volume: 0.6 })
	film.set(wipes, () =>
		cut.env.apply({ lights: [lamp(17, at(TURNED.x - 1.8, Z + 1.2), 3, COLD, 1.8, 7), WINDOW[1], lamp(16, at(X + 8, Z - 1.4), 3, COLD, 1, 7)] }, 0)
	)
	faceOf(film, wipes, rude[1] + 0.3, skarneth, SHE, { near: 'breast', aside: 24, turns: false })
	faceOf(film, rude[1] + 0.3, what[1] + 0.3, ashka, TURNED, { near: 'face', aside: -20 })
	faceOf(film, what[1] + 0.3, collect[1] + 0.2, skarneth, SHE, { near: 'face', aside: 24, turns: false })
	// (what she thinks of it is the end of it)
	const ends = collect[1] + 2.4
	faceOf(film, collect[1] + 0.2, ends, ashka, TURNED, { near: 'face', aside: -20 })
	film.fade(ends - 0.7, ends, 0, 1)
	film.set(ends, () => cut.env.apply({ ...environments.gallowmere, lights: [] }, 0))
	film.grade(ends, { exposure: 1, vignette: 0, saturation: 1 }, 0)
	film.fade(ends + 0.05, ends + 0.9, 1, 0)
	backToPlay(film, ends, at(CHAPEL.x, CHAPEL.z - 8))
	await film.warm([0, dark, lifts, wipes, ends])
})
