/**
 * The opening of mission II: the gate shuts behind the last of them, the town lies in evening gold, and the one thing that should shine does
 * not. Over the water somebody else has seen it too
 */
import { looks } from 'folk/view'
import { ENEMY } from '../../ids'
import { at, backToPlay, guards, line, orsenAt, pellAt, sound, tortoise, towards, villagers } from '../drowned/stage'
import { blow, title } from '../kit'
import { harrowAt, HOME, LAMP, LOOKOUT, played, STORE, TOWER } from './places'

const GATE = at(42, 80)

export const opening = played(57, { x: 66, z: 86, radius: 46 }, async (film, cut) => {
	const [orsen, harrow, patience, pell, band, keepers, him, his] = await Promise.all([
		orsenAt(film, at(43.8, 80), towards(90)),
		harrowAt(film, at(45, 78.2), towards(90)),
		tortoise(film, at(47.6, 83.4), towards(90)),
		pellAt(film, at(47, 83), towards(90)),
		guards(film, [at(45.4, 81.8), at(46.6, 77.2), at(45.8, 79.6), at(44.2, 82.6)], towards(90)),
		villagers(film, [at(59.4, 63), at(60.6, 65.4), at(59.6, 68)], towards(180)),
		film.actor(looks.fusewick.model!, { at: LOOKOUT, facing: towards(255), owner: ENEMY }),
		film.crowd(looks.shardrunner.model!, [at(158.2, 85.8), at(159.4, 84.2), at(158, 81.8)], { facing: towards(250), owner: ENEMY })
	])

	// ---- in, and shut
	film.fade(0, 1.6, 1, 0)
	film.grade(0, { vignette: 0.25 })
	sound(film, 0.3, 'wall-blown', GATE, 0.25)
	sound(film, 1.2, 'hammer-on-anchor', GATE, 0.4)
	patience.walk(0, [at(58, 83), at(64, 81.4)], { speed: 1.15 })
	pell.walk(0.4, [at(61, 82.6)], { speed: 1.4 })
	harrow.walk(0.2, [at(57, 77.4)], { speed: 1.5 })
	for (const guard of band) guard.walk(0.3 + guard.seed, [at(56 + guard.seed * 3, 78 + guard.seed * 5)], { speed: 1.5 })
	const stops = orsen.walk(0.8, [at(50.4, 80)], { speed: 1.35 })
	film.shot(0, 6.4, { x: 45, z: 80, h: 2.1, distance: 11, yaw: 268, pitch: 5, lens: 34 }, { to: { x: 47, distance: 13.5, h: 2.4 }, handheld: 0.05 })

	// ---- the town, and what is wrong with it
	film.shot(
		6.4,
		16.6,
		{ x: 56, z: 79, h: 2.2, distance: 14, yaw: 92, pitch: 7, lens: 42 },
		{ to: { x: 78, z: 80, h: 4, distance: 46, yaw: 94, pitch: 21 }, ease: 'soft' }
	)
	sound(film, 7.2, 'bell', at(91, 80), 0.6)
	title(film, 9, 14.4, { title: 'Lantern Harbor', under: 'The last light on the coast' })
	film.shot(16.6, 23.4, { ...LAMP, h: 8, distance: 31, yaw: 178, pitch: -6, lens: 32 }, { to: { h: TOWER, distance: 27, pitch: -10 } })
	for (const keeper of keepers) keeper.walk(15 + keeper.seed * 2, [at(60 + (keeper.seed - 0.5), 56)], { speed: 1.3 })
	sound(film, 17, 'heartbeat', undefined, 0.35)

	// ---- the last of them inside, and the first to look up
	orsen.face(stops + 1, towards(152), 0.9)
	harrow.stand(20, at(49.4, 82.6), towards(140)).face(35.2, towards(84), 0.3)
	film.shot(23.4, 27.4, { on: orsen, h: 2.4, distance: 3.9, yaw: 330, pitch: 0, lens: 32 }, { to: { distance: 2.9 }, aperture: 1.9 })
	line(film, 24.2, 'warden', 'harbor.open.warden', 3)
	// ---- over the water
	him.play(27, 'Ranged_2H_Reload', { then: 'Idle_A' }).play(31.2, 'Cheer', { then: 'Idle_A' })
	for (const one of his) one.play(31.8 + one.seed * 0.6, 'Cheer', { then: 'Idle_A' })
	film.shot(27.4, 31, { on: him, h: 2, distance: 15, yaw: 256, pitch: 13, lens: 38 }, { to: { distance: 10.5 } })
	film.shot(31, 35.4, { on: him, h: 1.95, distance: 5.4, yaw: 84, pitch: -3, lens: 34 }, { to: { distance: 4.7 }, handheld: 0.08, aperture: 2.2 })
	line(film, 29, 'fusewick', 'harbor.open.fusewick', 3.6)
	film.at(34.2, () => blow(film, { ...STORE, h: 3 }, { effects: ['kegburst'], sound: 'kegburst', shake: 0.25 }))

	// ---- the answer
	sound(film, 35.9, 'wall-blown', STORE, 0.18)
	film.shot(35.4, 39.6, { on: harrow, h: 2.9, distance: 4.6, yaw: 252, pitch: 0, lens: 34 }, { to: { distance: 4.1 }, aperture: 2.2 })
	line(film, 36, 'whalebane', 'harbor.open.harrow', 2.4)
	orsen.face(38.9, at(49.4, 82.6), 0.6)
	// (out of the way of his face)
	harrow.stand(39.6, at(46.5, 85.4), towards(90))
	film.shot(39.6, 43.8, { on: orsen, h: 2.4, distance: 3.8, yaw: 146, pitch: -2, lens: 32 }, { to: { distance: 3.1 }, aperture: 1.8 })
	line(film, 40, 'tidesworn', 'harbor.open.orsen', 3)

	// ---- up, all of them, and to work
	const work = [at(56.6, 79), at(58, 82), at(60, 78)]
	const smiths = await film.crowd(looks.netmender.model!, work, { facing: at(58, 80), owner: 1 })
	smiths.forEach((smith, i) => smith.play(40 + smith.seed, ['Hammering', 'Chop', 'Pickaxing'][i], { loop: true, from: smith.seed }))
	sound(film, 44, 'hammering', at(58, 80), 0.6)
	orsen.walk(43.6, [at(60, 81.4), at(66, 87)], { speed: 2 })
	harrow.walk(44, [at(56, 83.4), at(69, 86.4)], { speed: 2.2 })
	patience.stand(43, at(66, 82.4), towards(60)).walk(43.6, [at(72.4, 85)], { speed: 1.1 })
	film.shot(
		43.8,
		50.6,
		{ x: 58, z: 80.6, h: 1.6, distance: 11, yaw: 72, pitch: 9, lens: 38 },
		{ to: { x: 67, z: 88, h: 2, distance: 22, yaw: 40, pitch: 20 } }
	)
	backToPlay(film, 50.6, HOME)
	cut.audio.music?.('harbor-calm')
})
