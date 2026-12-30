/** The great lamp is lit: first the dark and the faces in it, then all of it at once, and somebody over the water who likes it even better */
import { looks } from 'folk/view'
import { ALLY, ENEMY } from '../../ids'
import { at, backToPlay, line, orsenAt, sound, towards, villagers } from '../drowned/stage'
import { harrowAt, LAMP, LOOKOUT, played, TOWER } from './places'

/** The film's second the light comes */
const NOW = 6.6

export const lit = played(23, { x: 88, z: 76, radius: 30 }, async (film, cut) => {
	const [dark, orsen, harrow, him, folk, menders] = await Promise.all([
		film.thing('greatlamp', { at: LAMP, facing: towards(180), owner: ALLY }),
		orsenAt(film, at(88, 72), towards(235)),
		harrowAt(film, at(90, 70.8), towards(235)),
		film.actor(looks.fusewick.model!, { at: LOOKOUT, facing: towards(250), owner: ENEMY }),
		villagers(film, [at(84.6, 73.4), at(86, 75.4), at(90.6, 74.4)], towards(236)),
		film.crowd(looks.netmender.model!, [at(83.4, 76), at(92.4, 73)], { facing: towards(242), owner: ALLY })
	])
	// (the rules have lit it already: until its moment the film shows the dark one)
	cut.units.hide('great-lamp')
	dark?.fade(0, 1).fade(NOW, 0, 0.05)
	film.set(NOW, () => cut.units.show('great-lamp'))
	// nobody says anything: they have been looking up for a while
	film.grade(0, { exposure: 0.42, saturation: 0.7, vignette: 0.45 })
	// (the same faces from the same place as afterwards, in its light)
	film.shot(0, 3.4, { x: 88, z: 73, h: 1.9, distance: 7.6, yaw: 40, pitch: 2, lens: 34 }, { to: { distance: 7.1 }, aperture: 3 })
	film.shot(3.4, NOW, { ...LAMP, h: TOWER - 5, distance: 34, yaw: 208, pitch: -8, lens: 32 }, { to: { h: TOWER, distance: 27 } })
	sound(film, 1.2, 'heartbeat', undefined, 0.7)
	sound(film, 3.8, 'heartbeat', undefined, 0.8)

	sound(film, NOW - 0.35, 'lamp-lit')
	film.flash(NOW, 0.75, 1.6)
	film.grade(NOW, { exposure: 1.05, saturation: 1.12, vignette: 0.2, bloom: 0.4 }, 0.1)
	film.shot(
		NOW,
		11.4,
		{ ...LAMP, h: TOWER, distance: 27, yaw: 208, pitch: -8, lens: 32 },
		{ to: { x: 74, z: 62, h: 9, distance: 74, yaw: 214, pitch: 7, lens: 40 }, ease: 'out' }
	)
	// (the others take a step towards it)
	for (const [i, one] of folk.entries()) one.walk(10.6 + one.seed, [at(83.8 + i * 2.2, 72.4)], { speed: 0.9 })
	for (const one of menders) one.play(9.8 + one.seed, 'Cheer', { loop: true, from: one.seed })
	orsen.face(13.4, at(90, 70.8), 0.8)
	harrow.play(12, 'Cheer', { then: 'Idle_A' })
	film.shot(11.4, 14.8, { x: 88, z: 73, h: 1.9, distance: 7.6, yaw: 40, pitch: 2, lens: 34 }, { to: { distance: 6.6 }, aperture: 3 })
	sound(film, 11.6, 'far-horn', at(120, 40), 0.5)

	him.play(13, 'Ranged_2H_Reload', { then: 'Idle_A' }).play(18, 'Cheer', { then: 'Idle_A' })
	film.shot(14.8, 18.8, { on: him, h: 2.1, distance: 6.2, yaw: 84, pitch: -3, lens: 34 }, { to: { distance: 4.7 }, handheld: 0.08, aperture: 2.2 })
	line(film, 15.1, 'fusewick', 'harbor.lit.fusewick', 3.2)
	film.grade(23, { exposure: 1, saturation: 1, vignette: 0, bloom: 0 }, 3)
	backToPlay(film, 18.8, at(90, 88))
})
