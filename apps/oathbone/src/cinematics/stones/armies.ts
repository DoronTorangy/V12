/**
 * Four armies, the opening: a family among its cattle before sunrise, a joke, and then what is coming over the grass from every side. It is
 * nearly dark while they talk, and the camp's fires are all the light there is on them; the sun comes up on the last picture, behind everybody
 */
import type { Vec2 } from '@v12-engine/engine'
import { beside } from 'folk/view'
import { CAMP, STONES } from '../../game/missions/stones/places'
import { environments } from '../../look/environments'
import { maps } from '../../maps'
import { type Actor, chance, dress, type Film, talk } from '../kit'
import {
	army,
	at,
	backToPlay,
	breath,
	cattle,
	dustBehind,
	faceOf,
	FIRST_LIGHT,
	ilkaAt,
	kellOn,
	lies,
	music,
	ranks,
	riders,
	says,
	scattered,
	soldiers,
	sound,
	staged,
	stays,
	SUNRISE,
	torrunAt,
	towards
} from './stage'

/** On the edge of the good grass, over the camp: he with his cow, she with what she has seen */
const HE = at(156, 69)
const BROTHER = at(154.2, 70.6)
const SHE = at(157.8, 72.4)
const WEST = at(100, 110)
const NORTH = at(152, 160)
const EAST = at(210, 112)
/** The fire behind them, where those sit who came back from yesterday, and the one of them who will not ride today */
const FIRE = at(151.4, 63.6)
const HURT = at(153.4, 64.9)
/** What did not live to see the good grass */
const CARCASS = at(166.4, 74.6)
/** Where the two of them stand in the last picture, and everybody before them */
const LOOKOUT = at(154.6, 88)

export const armies = staged(78, { x: 150, z: 100, radius: 110 }, async (film, cut) => {
	const lifted = beside('Carry_Shoulder_Walk', { id: 'gustcleaver', ...at(143, 69.6), facing: towards(100) }, { id: 'gustcleaver' })
	const [torrun, ilka, kell, mounted, herd, band, brine, forge, moth, sitting, hurt, nurse, bearer, borne, crow] = await Promise.all([
		torrunAt(film, HE, 60, true),
		ilkaAt(film, at(161, 84), 200, true),
		kellOn.foot(film, at(151, 72.6), 110, true),
		kellOn.horse(film, at(152, 71.6), 60),
		cattle(film, [at(157.6, 69.9), at(161.4, 67.4), at(147.6, 61.4), at(163.6, 71.2), at(149, 67.6), at(159.6, 63.6), at(166.8, 67.8)], 210),
		riders(film, [at(146.4, 72), at(143.6, 70.4), at(144.6, 74.4)], 40),
		army(film, 'shoalguard', ranks(at(84, 128), 9, 7, 90), 90),
		army(film, 'shardrunner', ranks(at(150, 190), 9, 7, 180), 180),
		army(film, 'gloomstitch', scattered(at(214, 128), 40, 2.4, 9), 270),
		soldiers(film, 'gustcleaver', [at(150, 62.8), at(151.8, 62)], 40, true),
		soldiers(film, 'gustcleaver', [HURT], 250, true),
		soldiers(film, 'gustcleaver', [at(154.7, 64.5)], 290, true),
		soldiers(film, 'gustcleaver', [at(143, 69.6)], 100, true),
		soldiers(film, 'gustcleaver', [at(lifted.x, lifted.z)], 280, true),
		lies(film, 'crow', at(CARCASS.x - 0.2, CARCASS.z - 0.1), 200, 0.9),
		lies(film, 'dead_cow', CARCASS, 80),
		lies(film, 'bones_1', at(CARCASS.x - 2.3, CARCASS.z + 1.4), 30, 0.8)
	])
	for (const each of [ilka, mounted, ...band]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 7 })
	for (const each of herd) each.play(0, 'graze', { loop: true, from: each.seed * 5 })
	mounted.fade(0, 0, 0)
	const [cow] = herd
	cow.face(0, towards(250), 0)
	const [wounded] = hurt
	camp(film, { sitting, wounded, nurse: nurse[0], bearer: bearer[0], borne: borne[0] })
	band.forEach((each, i) => each.play(12.6 + i * 9.4, i === 1 ? 'Rear' : 'Shy', { then: 'Idle_A' }))

	film.set(0, () => cut.env.apply(FIRST_LIGHT, 0))
	film.grade(0, { exposure: 0.96, contrast: 1.12, saturation: 0.86, vignette: 0.4 })
	film.fade(0, 1.5, 1, 0)
	breath(film, [torrun, kell, ilka, mounted, ...band], 0.4, 64)
	breath(film, herd, 0.4, 46, 0.6, 1.3)
	// (one string and a skin drum, until she has said what is coming)
	music(film, 0, 'stones-calm', { crossfade: 0.5, volume: 0.7 })

	// somebody has breakfast already
	crow?.play(0, 'idle', { loop: true })
	crow
		?.play(2.1, 'move', { loop: true })
		.shift(3.2, at(CARCASS.x + 3, CARCASS.z + 4), 1.1, 'in')
		.lift(3.2, 2.6, 1.1)
	sound(film, 2.1, 'crows-leave', CARCASS, 0.5)
	film.shot(
		0,
		2.9,
		{ ...CARCASS, h: 0.7, distance: 5.2, yaw: 24, pitch: 1, lens: 34 },
		{ to: { distance: 4.5 }, of: [], ease: 'steady', aperture: 2, focus: [0, 0.4] }
	)
	// the last good grass there is, and five stones in it
	film.shot(2.9, 6, { x: 151, z: 104, h: 2.4, distance: 34, yaw: 14, pitch: 5, lens: 38 }, { to: { distance: 30 }, of: [], ease: 'steady' })
	talk(film, 1.2, [says('narrator', 'stones.armies.narrator', { seconds: 8.6 })])
	// ribs, and a hand that knows each of them
	film.shot(
		6,
		8.6,
		{ x: 157.5, z: 69.8, h: 1.35, distance: 4.4, yaw: 338, pitch: 2, lens: 30 },
		{ to: { x: 156.9, distance: 4 }, of: [cow], keep: [torrun], ease: 'steady', aperture: 2 }
	)
	stays(film, 6, 8.6, 'film-lamp', at(156.6, 66.2), { much: 0.9, color: '#ffa860', range: 10 })
	torrun.play(6.9, 'Touch_Face', { then: 'Free_Idle' })
	film.shot(
		8.6,
		11,
		{ on: torrun, eyes: -0.25, distance: 5, yaw: 318, pitch: 0, lens: 28 },
		{ of: [torrun], keep: [cow], to: { distance: 4.5 }, aperture: 1.8 }
	)
	// (his brother comes from the horses, and is the only one there who slept)
	kell.walk(8.6, [BROTHER], { speed: 1.5 })
	kell.face(11.2, HE, 0.4)

	torrun.face(11, BROTHER, 0.7)
	const [arm, stop, west, east, many, all, days, nobody, ours, said] = talk(film, 11.2, [
		says(kell, 'stones.armies.kell.arm', { to: torrun, gesture: ['point', 'ownBreast'] }),
		says(torrun, 'stones.armies.torrun.stop', { to: kell, gesture: false, after: 0.3 }),
		says(ilka, 'stones.armies.ilka.west', { to: torrun, gesture: ['point', 'point'], after: 2 }),
		says(ilka, 'stones.armies.ilka.east', { to: EAST, gesture: 'point', after: 0.2 }),
		says(torrun, 'stones.armies.torrun.many', { to: ilka, gesture: false, after: 0.6 }),
		says(ilka, 'stones.armies.ilka.all', { to: torrun, gesture: 'shakeHead', after: 0.7 }),
		says(torrun, 'stones.armies.torrun.days', { to: ilka, gesture: 'openHand', after: 0.8 }),
		says(torrun, 'stones.armies.torrun.nobody', { to: kell, gesture: 'waveAway', after: 0.3 }),
		says(ilka, 'stones.armies.ilka.ours', { to: torrun, gesture: false, after: 0.7 }),
		says(torrun, 'stones.armies.torrun.said', { to: cow, gesture: false, after: 0.9 })
	])
	// (two who have done this every morning for years)
	film.shot(11, arm[0] + 1.7, { x: 155.2, z: 69.8, h: 1.8, distance: 6, yaw: 222, pitch: 1, lens: 30 }, { of: [torrun, kell], to: { distance: 5.3 } })
	// the arm there is no room on: names, small, from the wrist to the shoulder
	film.shot(
		arm[0] + 1.7,
		arm[0] + 3.4,
		{ on: torrun, x: 0.35, z: 0.45, h: torrun.tall * 0.56, distance: 2, yaw: 214, pitch: 4, lens: 24 },
		// (it is his arm that is looked at, not his face: so the lamp is hung for it here)
		{ of: [], keep: [torrun], to: { h: torrun.tall * 0.61, distance: 1.8 }, ease: 'steady', aperture: 1.8 }
	)
	stays(film, arm[0] + 1.7, arm[0] + 3.4, 'film-lamp', at(HE.x + 2.6, HE.z + 1.6), { much: 0.7, color: '#ffa860', range: 8 })
	faceOf(film, arm[0] + 3.4, arm[1] + 0.1, kell, torrun, { near: 'face' })
	// (he looks at it himself before he says it)
	torrun.acting.gesture(arm[1] - 1.2, stop[0] + 0.5, 'lookDown', 0.8)
	faceOf(film, arm[1] + 0.1, stop[1] + 0.4, torrun, kell, { near: 'face', aside: -20 })
	kell.acting.gesture(stop[1] - 0.3, stop[1] + 1.5, 'shrug')
	// she comes running, and points
	const there = ilka.walk(stop[0] - 0.4, [at(159.4, 77), SHE], { speed: 4.6 })
	ilka.face(there + 0.1, torrun.place(0), 0.2)
	torrun.face(stop[1] + 0.6, SHE, 0.6)
	dustBehind(film, [ilka], stop[0], there, { rate: 14 })
	film.shot(
		stop[1] + 0.4,
		west[0] + 0.9,
		{ x: 157.8, z: 73.2, h: 1.7, distance: 7, yaw: 98, pitch: 1, lens: 34 },
		{ of: [ilka], keep: [torrun, kell], to: { distance: 6.2 }, handheld: 0.16 }
	)

	// (the fires from beside, and behind everybody the cold of the sky; each army has the light it brings with it)
	const half = (west[0] + west[1]) / 2 + 0.3
	const [seen, slag, pale, back] = [west[0] + 0.9, half, west[1] + 0.3, east[1] - 1.2]
	const byTheFire = { key: '#ffa860', rim: '#9db8f4', much: 1.05, rimMuch: 0.8, air: 'ash' } as const
	dress(film, { ...byTheFire, until: seen })
	dress(film, { from: seen, until: slag, key: '#9fe0d8', rim: '#cfe0ff', much: 1.5 })
	dress(film, { from: slag, until: pale, key: '#ff7a34', rim: '#ff9a58', much: 2.2, air: 'embers' })
	dress(film, { from: pale, until: back, key: '#b9a4ff', rim: '#ffc09a', much: 1.7, air: 'scales' })
	dress(film, { ...byTheFire, from: back })

	// what she names, as she names it; and from here to the end the one low note does not stop
	music(film, west[0], 'danger', { crossfade: 4, volume: 0.65 })
	march(brine, west[0] - 6, 22, at(1, 0))
	march(forge, west[0] - 6, 22, at(0, -1))
	march(moth, east[0] - 5, 20, at(-1, 0))
	// (each from among its own first rank, walking with it: wet shells, hot slag, and the third without a sound)
	const among = (from: number, until: number, who: Actor, yaw: number, h: number, distance: number, handheld: number) =>
		film.shot(
			from,
			until,
			{ on: who, h, distance, yaw, pitch: -3, lens: 36 },
			{ to: { distance: distance * 0.88 }, of: [who], keep: [...brine, ...forge, ...moth], ease: 'steady', handheld, aperture: 3.4 }
		)
	among(seen, slag, brine[4], 292, 1.5, 6.4, 0.22)
	among(slag, pale, forge[4], 336, 1.3, 6.2, 0.22)
	among(pale, back, nearest(moth, at(190, 128)), 68, 1.5, 7.2, 0.05)
	dustBehind(film, brine.slice(0, 18), west[0], half + 0.1, { rate: 5, color: '#5d5a55' })
	dustBehind(film, forge.slice(0, 18), half - 0.6, west[1] + 0.4, { rate: 6, color: '#7a5a44' })
	stays(film, half - 0.8, west[1] + 0.3, 'embers', at(150, 176), { size: 2.4, rate: 26, radius: 6 })
	stays(film, west[1] - 0.6, east[1] - 1.1, 'ground-mist', at(200, 127), { color: '#6a6f92', opacity: 0.26, rate: 2.2 }, 1.2)
	sound(film, west[0] + 0.9, 'duel-army-living', undefined, 0.5)
	for (let step = west[0] + 1; step < west[1] + 0.2; step += 0.62) sound(film, step, 'foot-giant', undefined, 0.35)
	sound(film, half, 'war-drums', NORTH, 0.8)
	sound(film, west[1] + 0.5, 'whisper', undefined, 0.5)
	faceOf(film, east[1] - 1.2, many[0], ilka, EAST, { near: 'face' })
	faceOf(film, many[0], many[1] + 0.3, torrun, ilka)
	// the three who wait on their horses have turned round to hear it, and one horse would rather go
	const heard = all[0] + 2
	faceOf(film, many[1] + 0.3, heard, ilka, torrun, { near: 'face', aside: -20 })
	band[0].play(heard - 0.2, 'Shy', { then: 'Idle_A' })
	for (const each of band) each.acting.looksAt(all[0] + 0.6 + each.seed, ilka)
	sound(film, heard, 'foot-hoof', at(146, 72), 0.8)
	film.shot(
		heard,
		all[1] + 0.3,
		{ on: band[0], h: 2.1, distance: 7.4, yaw: 246, pitch: -2, lens: 30 },
		{ of: [band[0]], keep: band, to: { distance: 6.7 }, handheld: 0.09 }
	)

	// (he looks at the cattle while he says it; and one of them has had enough)
	const thin = days[0] + 2.4
	const falls = herd[6]
	const drops = thin + 1.1
	falls.play(thin - 1, 'idle', { loop: true }).play(drops, 'die')
	sound(film, drops + 0.1, 'dies-beast', falls.place(0), 0.4)
	sound(film, drops + 0.9, 'duel-fall', falls.place(0), 0.6)
	film.at(drops + 0.9, () => film.fx('dust', { at: falls.place(0), params: { size: 1, amount: 16, color: '#6f6250', bits: false } }))
	faceOf(film, all[1] + 0.3, thin, torrun, ilka)
	film.shot(
		thin,
		days[1] - 0.3,
		{ on: falls, h: 1, distance: 6.4, yaw: 296, pitch: 2, lens: 32 },
		{ of: [falls], to: { distance: 5.6, h: 0.7 }, aperture: 2 }
	)
	// who sits by the fire hears what he is worth today
	torrun.face(days[1] - 0.9, BROTHER, 0.7)
	const worth = nobody[0] + 2.1
	faceOf(film, days[1] - 0.3, worth, torrun, kell, { near: 'face', turns: false })
	wounded.acting.looksAt(nobody[0] + 1.4, torrun)
	wounded.acting.gesture(worth + 1, worth + 2.8, 'lookDown', 0.9)
	film.shot(
		worth,
		nobody[1] + 0.2,
		{ ...HURT, h: 0.95, distance: 3.5, yaw: 226, pitch: 1, lens: 28 },
		{ of: [wounded], keep: [nurse[0]], to: { distance: 3.1 }, aperture: 1.8 }
	)
	ilka.acting.looksAt(nobody[1] - 0.8, wounded)
	faceOf(film, nobody[1] + 0.2, ours[1] + 0.3, ilka, torrun, { near: 'face', aside: -18 })
	torrun.face(ours[1] + 0.4, cow.place(0), 0.7)
	film.shot(
		ours[1] + 0.3,
		said[1] + 0.5,
		{ on: torrun, eyes: -0.12, distance: 4, yaw: 262, pitch: 0, lens: 26 },
		{ of: [torrun], keep: [cow, ilka], to: { distance: 3.3 }, aperture: 1.8 }
	)

	// his brother is on a horse already
	const rides = said[1] + 0.5
	kell.fade(rides, 0, 0)
	mounted.fade(rides, 1, 0)
	film.set(rides, () => cut.env.apply(SUNRISE, 13))
	const [river, worried] = talk(film, rides + 0.3, [
		says(mounted, 'stones.armies.kell.river', { to: torrun, gesture: false }),
		says(mounted, 'stones.armies.kell.worried', { to: torrun, gesture: false, after: 0.5 })
	])
	sound(film, rides + 0.1, 'foot-hoof', at(152, 71.6), 0.8)
	film.shot(
		rides,
		river[1] + 0.1,
		{ on: mounted, eyes: -0.35, distance: 6.6, yaw: 246, pitch: -4, lens: 30 },
		{ of: [mounted], to: { distance: 5.9 } }
	)
	torrun.face(rides + 0.2, at(152, 71.6), 0.6)
	faceOf(film, river[1] + 0.1, river[1] + 1.4, torrun, mounted, { near: 'face' })
	faceOf(film, river[1] + 1.4, worried[1] + 0.3, mounted, torrun, { turns: false })
	const off = worried[1] + 0.2
	mounted.play(off, 'Rear', { then: 'Idle_A' }).walk(off + 1.1, [at(160, 80), at(182, 108)], { speed: 7.4, clip: 'Running_A' })
	for (const each of band) each.walk(off + 0.7 + each.seed * 0.6, [at(158 + each.seed * 4, 79), at(180, 104)], { speed: 7.2, clip: 'Running_A' })
	sound(film, off + 0.1, 'hero-windhollow', at(154, 74), 0.6)
	sound(film, off + 1, 'stampede', at(160, 80), 0.6)
	dustBehind(film, [mounted, ...band], off + 0.8, off + 6, { size: 1.7, rate: 26, color: '#a08463' })
	// (from before him and low, as it rears: from behind there is only his cloak)
	film.shot(off + 0.1, off + 2, { on: mounted, eyes: -0.5, distance: 7, yaw: 238, pitch: -9, lens: 32 }, { of: [mounted], handheld: 0.25 })
	// (their hooves go by the lens, and what they throw up stays in the air)
	film.shot(off + 2, off + 3.5, { x: 159.4, z: 80, h: 0.8, distance: 6.4, yaw: 212, pitch: -3, lens: 38 }, { of: [], handheld: 0.4, open: -0.5 })
	// (and he does look worried, once nobody sees it)
	const alone = off + 3.5
	torrun.face(alone, at(176, 100), 0.3)
	torrun.acting.gesture(alone + 1, alone + 3, 'lookDown', 0.5)
	faceOf(film, alone, alone + 2.2, torrun, at(176, 100), { near: 'face', aside: -24 })

	// everybody, and the sun behind them
	const { doodads } = await maps.stones()
	const trees = doodads
		.filter(({ x, z, model }) => /tree/.test(model) && Math.hypot(x - 164, z - 99) < 5)
		.map(({ id }) => ({ kind: 'doodad' as const, id }))
	const wide = alone + 2.2
	const long = 7.2
	everybody(film, wide, long, { torrun, ilka, brine, forge, moth }, trees)
	for (const each of [...sitting, ...hurt, ...nurse, ...bearer, ...borne]) each.fade(film.world(wide), 0, 0)
	backToPlay(film, wide + long, at(CAMP.x, STONES.south.z - 18))
	film.set(wide + long, () => {
		cut.env.apply(environments.stones, 0)
	})
	film.grade(wide + long, { exposure: 1, contrast: 1, saturation: 1, vignette: 0.1 }, 0.01)
	await film.warm([0, 3.4, 7, west[0] + 1, half, west[1] + 0.5, wide])
})

/** Behind the family: the fire, who sits at it, and somebody who is brought in from the night */
function camp(
	film: Film,
	{ sitting, wounded, nurse, bearer, borne }: { sitting: Actor[] } & Record<'wounded' | 'nurse' | 'bearer' | 'borne', Actor>
): void {
	stays(film, 0, 65, 'campfire', FIRE, { size: 0.6, light: 0.8, rate: 40 })
	sitting.forEach((each, i) => each.face(0, FIRE, 0).play(0, i ? 'Sit_Eat' : 'Sit_Fire', { loop: true, from: each.seed * 9 }))
	wounded.face(0, HE, 0).play(0, 'Sit_Fire', { loop: true, from: 5 })
	nurse.face(0, HURT, 0).play(0, 'OneKnee_Idle', { loop: true })
	film.at(0, () => film.fx('blood-pool', { at: at(HURT.x + 0.3, HURT.z + 0.3), params: { size: 0.8, seconds: 200 } }))
	const way = [at(146, 68.6), at(147.6, 67.4)]
	// (who carries, and who is carried, on one way at one pace)
	bearer.walk(9, way, { speed: 0.62, clip: 'Carry_Shoulder_Walk', then: 'Carry_Shoulder' })
	const lies = (time: number) => {
		const [{ x, z }, facing] = [bearer.place(time), bearer.facing(time)]
		return beside('Carry_Shoulder_Walk', { id: 'gustcleaver', x, z, facing }, { id: 'gustcleaver' })
	}
	borne.stand(0, lies(9), lies(9).facing).lift(0, lies(9).y, 0)
	borne.play(0, 'Carried_Shoulder', { loop: true }).play(9, 'Carried_Shoulder_Walk', { loop: true })
	bearer.play(0, 'Carry_Shoulder', { loop: true })
	for (let time = 9.1; time < 24; time += 0.1) borne.stand(time, lies(time), lies(time).facing)
	borne.play(21, 'Carried_Shoulder', { loop: true })
	sound(film, 9.6, 'duel-armour', way[0], 0.35)
}

/** The two of them on the last rise, and what comes: before them on three sides, dark against the sun, their dust over them */
function everybody(
	film: Film,
	wide: number,
	long: number,
	{ torrun, ilka, brine, forge, moth }: Record<'torrun' | 'ilka', Actor> & Record<'brine' | 'forge' | 'moth', Actor[]>,
	trees: Parameters<Film['without']>[2]
): void {
	const w = film.world(wide)
	film.set(wide - 1, () => film.cut.audio.musicVolume(0.85, 4))
	torrun.stand(w, LOOKOUT, towards(12)).play(w, 'Free_Idle', { loop: true })
	ilka.stand(w, at(LOOKOUT.x + 2.3, LOOKOUT.z - 0.5), towards(24)).play(w, 'Free_Idle', { loop: true, from: 4 })
	brought(brine, w, at(84, 128), at(138, 112))
	brought(forge, w, at(150, 190), at(157, 123))
	brought(moth, w, at(214, 128), at(177, 111))
	march(brine, w, 7, at(1, 0))
	march(forge, w, 7, at(0, -1))
	march(moth, w, 7, at(-1, 0))
	const front = (all: readonly Actor[]) => all.filter((_, i) => i % 5 === 0)
	dustBehind(film, [...front(brine), ...front(forge), ...front(moth)], wide - 0.5, wide + long, { size: 2.6, rate: 7, color: '#a5805c' })
	for (const place of [at(128, 124), at(160, 140), at(188, 122)]) stays(film, wide - 1, wide + long, 'field-smoke', place, { size: 1.4 })
	stays(film, wide - 1, wide + long, 'embers', at(157, 122), { size: 2.6, rate: 34, radius: 9 })
	film.grade(wide, { exposure: 1.22, contrast: 1.12, saturation: 0.95, vignette: 0.36 }, 0.01)
	sound(film, wide + 0.2, 'far-horn', WEST, 0.9)
	sound(film, wide + 1.8, 'gathers-coldforge', NORTH, 0.7)
	sound(film, wide + 3.4, 'gathers-windhollow', CAMP, 0.8)
	sound(film, wide + 0.4, 'duel-army-living', undefined, 0.6)
	const turns = wide + long * 0.56
	// (two old trees stand right before the eastern army from here)
	film.without(wide, turns, trees)
	film.shot(
		wide,
		turns,
		{ x: LOOKOUT.x + 1.1, z: LOOKOUT.z, h: 2.9, distance: 9.6, yaw: 2, pitch: 12, lens: 42 },
		{ to: { distance: 12, pitch: 15 }, of: [], ease: 'steady', aperture: 11 }
	)
	// from the side of the king's men, over their heads into the sun
	film.shot(
		turns,
		wide + long,
		{ x: 142, z: 111, h: 2.4, distance: 21, yaw: 54, pitch: 5, lens: 38 },
		{ to: { x: 146, distance: 20 }, of: [], ease: 'steady' }
	)
}

const nearest = (all: readonly Actor[], { x, z }: Vec2): Actor =>
	all.reduce((best, each) => {
		const far = (one: Actor) => Math.hypot(one.place(0).x - x, one.place(0).z - z)
		return far(each) < far(best) ? each : best
	})

/** All of them put from one place to another, as they stand to each other */
function brought(all: readonly Actor[], when: number, from: Vec2, to: Vec2): void {
	for (const each of all) {
		const { x, z } = each.place(0)
		each.stand(when - 0.02, at(x - from.x + to.x, z - from.z + to.z))
	}
}

/** They walk, all of them, for so many metres, each in their own time */
function march(all: readonly Actor[], from: number, far: number, way: Vec2): void {
	for (const each of all) {
		const { x, z } = each.place(from)
		each.walk(from + chance(each.seed * 40) * 0.4, [at(x + way.x * far, z + way.z * far)], { speed: 1.35, clip: 'Walking_A' })
	}
}
