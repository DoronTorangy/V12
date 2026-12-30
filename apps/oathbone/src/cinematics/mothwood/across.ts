/** Vesh over the water, twelve seconds: she sits at the shore of the mere and draws a thread out of it. It hums. She looks up */
import type { Cinematic } from '@v12-engine/client'
import { ENEMY } from '../../ids'
import { makeFilm, sound } from '../kit'
import { at, lamp, model, ROSE, says, someone, wood } from './stage'

export const across: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: 12.5, from: Number(params?.t ?? 0) })
	const stands = at(23.5, 72)
	const [vesh, guard] = await Promise.all([
		someone(film, 'vesh', stands, 1.5),
		film.actor(model('gloomstitch'), { at: at(20.6, 75), facing: 1.9, owner: ENEMY })
	])
	wood(film)
	lamp(film, 0, 12.5, at(21.4, 70), { color: ROSE, h: 2.3, size: 1.4 })

	// from this shore: the water, and somebody small and red on the other
	film.shot(
		0,
		4.4,
		{ x: at(29, 71).x, z: at(29, 71).z, h: 1.6, distance: 30, yaw: 282, pitch: 5, lens: 26 },
		{ to: { distance: 26 }, ease: 'steady', aperture: 5 }
	)
	film.shot(4.4, 8.4, { on: vesh, h: 2.1, distance: 6.4, yaw: 292, pitch: 4, lens: 30 }, { to: { distance: 5.6 }, ease: 'steady', aperture: 1.9 })
	vesh.play(4.8, 'Melee_1H_Attack_Stab', { rate: 0.45, then: 'Idle_A' })
	film.at(5.8, () => cut.fx('thread-spun', { at: at(24.6, 72), offset: [0, 1.2, 0] }))
	sound(film, 5.8, 'heartbeat', { volume: 0.8 })
	guard.face(7, stands, 0.8)
	// she has it
	vesh.face(8.9, 1.95, 0.4)
	film.shot(
		8.4,
		12.5,
		{ on: vesh, h: 2.4, distance: 3.6, yaw: 290, pitch: 0, lens: 22 },
		{ to: { distance: 3 }, ease: 'steady', aperture: 1.5, handheld: 0.04 }
	)
	says(film, 9.2, 'silkreaver', 'vesh.across', 2.6)
	sound(film, 9, 'heartbeat', { volume: 1 })
	await film.play()
}
