/** The films before the harbour gate: Fusewick among his barrels, the wall gone (where he was not stopped), and the gate shut behind the last of them */
import { looks } from 'folk/view'
import { ENEMY, PLAYER } from '../../ids'
import { blow } from '../kit'
import { at, backToPlay, brighter, guards, line, orsenAt, pellAt, sound, staged, tortoise, towards, villagers } from './stage'

const BOSS = at(195, 60)
const GATE = at(202, 60)
const LAMP = at(219, 34)

export const fusewick = staged(
	15.5,
	{ x: 190, z: 60, radius: 24 },
	async (film) => {
		const [him, orsen] = await Promise.all([
			film.actor(looks.fusewick.model!, { at: at(198.4, 65), facing: towards(330), owner: ENEMY }),
			orsenAt(film, at(181.5, 65), towards(105)),
			guards(film, [at(179.4, 66.6), at(179.8, 63.4), at(178, 65)], towards(105))
		])
		// a wick for hair, humming at his work
		film.shot(
			0,
			4.6,
			{ on: him, h: 1.9, distance: 5.6, yaw: 105, pitch: 2, lens: 34 },
			{ to: { distance: 4.4, h: 2.1 }, handheld: 0.06, aperture: 2.4 }
		)
		him.play(0.4, 'Ranged_2H_Reload', { then: 'Idle_A' })
		sound(film, 0.6, 'hammering', GATE, 0.5)
		him.face(3, at(181.5, 65), 0.35)
		line(film, 3.2, 'fusewick', 'drowned.fusewick.fusewick', 3.2)
		film.shot(4.6, 7.4, { x: 192, z: 62, h: 1.5, distance: 21, yaw: 78, pitch: 11, lens: 36 }, { to: { distance: 18.5 } })
		film.shot(7.4, 9.8, { on: orsen, h: 2.5, distance: 3.8, yaw: 258, pitch: 1, lens: 32 }, { to: { distance: 3 }, aperture: 2 })
		// (he has the light behind him)
		brighter(film, 7.4, 9.8)
		line(film, 7.6, 'tidesworn', 'drowned.fusewick.orsen', 2.4)
		const there = him.walk(9.8, [BOSS], { clip: 'Running_A' })
		him.face(there + 0.2, at(181.5, 65), 0.2).play(there + 0.4, 'Cheer', { then: 'Idle_A' })
		film.shot(9.8, 12.8, { on: him, h: 2.1, distance: 5.4, yaw: 70, pitch: -3, lens: 34 }, { to: { distance: 4.7 }, handheld: 0.1 })
		line(film, 10.2, 'fusewick', 'drowned.fusewick.why', 2.8)
		backToPlay(film, 12.8, at(187, 61))
	},
	[PLAYER, ENEMY]
)

/** The fuse has burnt down */
export const wall = staged(6, { ...GATE, radius: 0 }, async (film, cut) => {
	const bang = (time: number, x: number, z: number, scale: number) =>
		film.at(time, () => blow(film, at(x, z), { effects: ['rockethop'], scale, shake: 1.2 }))
	sound(film, 0.4, 'heartbeat')
	film.shot(0, 1.8, { x: 200, z: 66, h: 0.6, distance: 5, yaw: 60, pitch: 6, lens: 34 }, { to: { distance: 4 } })
	film.shot(1.8, 6, { ...GATE, h: 3, distance: 38, yaw: 74, pitch: 14, lens: 34 }, { to: { distance: 46, pitch: 18 }, handheld: 0.15 })
	film.at(2, () => cut.audio.sound('wall-blown'))
	film.flash(2, 1, 1.4)
	bang(2, 201, 67, 3)
	bang(2.2, 201, 72, 2.4)
	bang(2.5, 201, 60, 3)
	bang(2.9, 202, 54, 2.2)
	// (what is left of it is not shown: nobody of theirs is there to see it)
	film.fade(2.9, 3.9, 0, 1)
})

/**
 * The end: everybody goes in out of the rain, Patience first; the leaves come together, with the sea at their foot. And then the first look at the
 * lamp that all of them walked towards, and it is dark
 */
export const gate = staged(26, { x: 194, z: 60, radius: 40 }, async (film) => {
	const [patience, orsen, pell, him, band, people] = await Promise.all([
		tortoise(film, at(194, 60), towards(90)),
		orsenAt(film, at(196.6, 56.8), towards(200)),
		pellAt(film, at(190.6, 61.4), towards(90)),
		film.actor(looks.whalebane.model!, { at: at(190, 58), facing: towards(90), owner: PLAYER }),
		guards(film, [at(187.6, 61.4), at(187, 59.6), at(185.8, 60.6), at(185.4, 58.6)], towards(90)),
		villagers(film, [at(206.8, 57), at(205.4, 56.4), at(207.4, 55.9), at(205.8, 62.8)], towards(270))
	])
	sound(film, 0.3, 'gate-opens', GATE)
	film.grade(0, { saturation: 0.85, vignette: 0.25 })
	// she goes in at her own pace
	patience.walk(0.6, [at(202, 60), at(213, 60)], { speed: 1.5 })
	pell.walk(2, [at(202, 60.8), at(214, 61)], { speed: 1.7 })
	him.walk(3, [at(202, 59.4), at(211, 62.8)], { speed: 1.8 })
	for (const guard of band) guard.walk(3 + guard.seed * 1.5, [at(201, 60 + (guard.seed - 0.5)), at(214, 60 + (guard.seed - 0.5) * 4)], { speed: 2 })
	film.shot(0, 6.5, { x: 200, z: 60, h: 2.2, distance: 17, yaw: 62, pitch: 8, lens: 36 }, { to: { distance: 14 } })
	// (inside, the walls are between them and what light there is)
	brighter(film, 6.5, 18)
	film.shot(6.5, 11.2, { x: 201, z: 60, h: 2, distance: 15, yaw: 268, pitch: 7, lens: 34 }, { to: { distance: 13 }, handheld: 0.05 })
	// (they have never seen a tortoise with a lamp on it)
	for (const one of people) one.face(10.4 + one.seed, at(213, 60), 1.4)
	// Orsen last, and what he looks at
	const in_ = orsen.walk(6.3, [at(199, 59.6), at(206, 60)], { speed: 2.1 })
	orsen.face(in_ + 0.5, towards(150), 0.8)
	film.shot(11.2, 18, { on: orsen, h: 2.5, distance: 3.8, yaw: 306, pitch: 0, lens: 32 }, { to: { distance: 3.1 }, aperture: 2 })
	film.fade(25.2, 26, 0, 1)
	film.shot(18, 26, { ...LAMP, h: 11, distance: 40, yaw: 152, pitch: -2, lens: 34 }, { to: { distance: 30, h: 14 } })
	sound(film, 18.4, 'far-horn', LAMP, 0.6)
})

/** Outside: the gate is shut, and the sea comes to its foot */
export const lamp = staged(19, { ...GATE, radius: 40 }, async (film) => {
	const orsen = await orsenAt(film, at(207.4, 57.6), towards(152))
	film.fade(0, 1.2, 1, 0)
	film.grade(0, { saturation: 0.8, vignette: 0.3 })
	film.shot(0, 7, { x: 201, z: 60, h: 1.6, distance: 15, yaw: 84, pitch: 6, lens: 34 }, { to: { distance: 24, h: 2, pitch: 9 } })
	sound(film, 0.4, 'falls-brinehold', GATE, 0.6)
	sound(film, 2, 'tide-comes', GATE, 0.8)
	film.shot(7, 11.4, { on: orsen, h: 2.5, distance: 3.2, yaw: 306, pitch: 0, lens: 32 }, { to: { distance: 2.7 }, aperture: 1.8 })
	brighter(film, 7, 11.4)
	line(film, 7.8, 'tidesworn', 'drowned.gate.orsen', 2.6)
	film.shot(11.4, 19, { ...LAMP, h: 9, distance: 46, yaw: 146, pitch: 0, lens: 30 }, { to: { h: 13, distance: 36 } })
	line(film, 12.6, 'warden', 'drowned.gate.last', 3)
	sound(film, 15.6, 'heartbeat', undefined, 0.6)
	film.fade(16.6, 19, 0, 1)
})
