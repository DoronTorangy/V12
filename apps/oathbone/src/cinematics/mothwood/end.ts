/**
 * The end, forty-six seconds: the moon-lamp shines, and the wood sees who has stood in it. He bows. Sylie goes, and behind her those she freed put
 * their lamps out themselves, one after another, so that nobody can say which way she went
 */
import type { Cinematic } from '@v12-engine/client'
import { ENEMY, PLAYER } from '../../ids'
import { makeFilm, sound } from '../kit'
import { alone, at, EAST, lamp, model, NORTH, ROSE, says, someone, SOUTH, WEST, wood } from './stage'

export const end: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: 47, from: Number(params?.t ?? 0) })
	const moonlamp = at(121, 101)
	const [malcor, sylie, keeper, veiled, others] = await Promise.all([
		someone(film, 'malcor', at(103, 133), 2.4),
		someone(film, 'sylie', at(137, 112), WEST),
		film.actor(model('lampkeeper'), { at: at(134.4, 112), facing: EAST, owner: PLAYER }),
		film.crowd(model('gloomstitch'), [at(112, 104), at(110.4, 107), at(113, 108.4), at(109, 102.6)], { facing: moonlamp, owner: ENEMY }),
		film.crowd(model('lampkeeper'), [at(131, 110), at(129.6, 115.6), at(123, 108.6), at(118.6, 106)], { facing: EAST, owner: PLAYER })
	])
	alone(film, moonlamp, 40)
	wood(film)

	// it is lit: light goes over the wood like water
	film.shot(
		0,
		7,
		{ x: moonlamp.x, z: moonlamp.z, h: 4, distance: 16, yaw: 4, pitch: 15, lens: 38 },
		{ to: { distance: 31, pitch: 33, h: 2 }, ease: 'soft' }
	)
	sound(film, 0.4, 'time-returns', { volume: 0.7 })
	film.at(0.8, () => {
		cut.fx('moonrise', { at: moonlamp, offset: [0, 0.4, 0], scale: 1.6 })
		cut.shake(0.25)
	})
	film.flash(0.9, 0.5, 1.4)
	lamp(film, 0.8, 39.2, moonlamp, { color: '#eafff2', h: 4.4, size: 4 })
	film.grade(0, { exposure: 1 })
	film.grade(2.4, { exposure: 1.22, bloom: 0.8 }, 1.4)
	film.grade(9, { exposure: 1.08, bloom: 0.55 }, 4)

	// those who came faded stand there for everyone to see
	film.shot(
		7,
		11.4,
		{ x: at(111.4, 105.6).x, z: at(111.4, 105.6).z, h: 1.4, distance: 9.5, yaw: 300, pitch: 6, lens: 32 },
		{ to: { distance: 8.4 }, ease: 'steady', aperture: 3 }
	)
	for (const [i, one] of veiled.entries()) {
		one.play(7.6 + i * 0.3, 'Hit_A', { rate: 0.7, then: 'Idle_A' })
		one.walk(9 + i * 0.35, [at(104, 116)], { clip: 'Running_A', speed: 4.4 })
	}
	// he has seen it too; and bows
	film.shot(
		11.4,
		17.4,
		{ x: at(103, 133).x, z: at(103, 133).z, h: 2, distance: 15, yaw: 338, pitch: 2, lens: 24 },
		{ to: { distance: 13.6 }, ease: 'steady', aperture: 4 }
	)
	lamp(film, 11.4, 16.9, at(101, 133.6), { color: ROSE, h: 2.4, size: 1.3 })
	says(film, 12, 'duskregent', 'end.1', 3)
	malcor.play(14.8, 'Ranged_Magic_Raise', { rate: 0.6, then: 'Idle_A' })
	malcor.face(17.2, NORTH - 0.4, 0.9)

	// at the way out
	for (const [i, one] of [keeper, ...others].entries())
		lamp(film, 17.4, [36.4, 34.6, 32.6, 30.6, 28.8][i], one, { h: 2, size: 0.5, shine: i ? 0.7 : 0.25 })
	film.shot(
		17.4,
		21.2,
		{ x: at(135.8, 112).x, z: at(135.8, 112).z, h: 2.4, distance: 6.4, yaw: 12, pitch: 2, lens: 30 },
		{ to: { distance: 4.5 }, ease: 'steady', aperture: 2.2 }
	)
	says(film, 17.8, 'palewing', 'end.2', 2.6)
	film.shot(21.2, 24.2, { on: keeper, h: 2, distance: 3.6, yaw: 325, pitch: 1, lens: 24 }, { aperture: 1.6 })
	says(film, 21.4, 'lampkeeper', 'end.3', 2.4)
	film.shot(24.2, 27.4, { on: sylie, h: 2.65, distance: 4, yaw: 98, pitch: 1, lens: 24 }, { to: { distance: 3.5 }, ease: 'steady', aperture: 1.6 })
	says(film, 24.4, 'palewing', 'end.4', 2.4)

	// she goes; one after another they put them out
	sylie.face(27.4, EAST, 0.8)
	sylie.walk(27.6, [at(144, 115.4), at(149, 118), at(158, 121)], { speed: 1.7 })
	keeper.face(35.6, SOUTH + 0.6, 1)
	film.shot(
		27.4,
		47,
		{ x: at(137, 113).x, z: at(137, 113).z, h: 1.8, distance: 9.5, yaw: 95, pitch: 18, lens: 38 },
		{ to: { distance: 34, pitch: 44, x: at(131, 112).x }, ease: 'steady' }
	)
	for (const when of [28.8, 30.6, 32.6, 34.6, 36.4, 39.2]) sound(film, when, 'lamp-lit', { volume: 0.35 })
	film.grade(38, { exposure: 0.86, saturation: 0.95 }, 10)
	film.fade(42.5, 46.6, 0, 1)
	film.fade(46.7, 47, 1, 0)
	await film.play()
}
