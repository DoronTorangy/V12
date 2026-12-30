/**
 * Who wore the mask, twenty-eight seconds. Ashka has had enough and stands up again all the same. Sylie holds nothing up but a light, and
 * in it one of Ashka's own is clapping. Nobody tells her anything
 */
import type { Cinematic } from '@v12-engine/client'
import { ENEMY } from '../../ids'
import { MOVES } from '../opening/cast'
import { blow, sound } from '../kit'
import { close, filmed, kilnlight, model, MOUTH, says, SHELF, someone } from './stage'

const NORTH = 0
const SOUTH = Math.PI
const HERS = { x: SHELF.x, z: SHELF.z + 7 }
/** Where he has stood the whole time */
const HIS = { x: HERS.x + 3.4, z: HERS.z + 4.6 }

export const mask: Cinematic = filmed(28, [{ ...SHELF, radius: 28 }], async (film) => {
	const { cut } = film
	const [ashka, orsen, sylie, , , warden, malcor, guards] = await Promise.all([
		someone(film, 'ashka', HERS, SOUTH),
		someone(film, 'orsen', { x: SHELF.x - 0.6, z: SHELF.z + 2.4 }, NORTH),
		someone(film, 'sylie', { x: SHELF.x - 3.4, z: SHELF.z }, NORTH),
		someone(film, 'vaela', { x: SHELF.x - 4.8, z: SHELF.z + 1.6 }, NORTH),
		someone(film, 'torrun', { x: SHELF.x + 3.2, z: SHELF.z + 0.6 }, NORTH),
		film.actor(model('glazewarden'), { at: HIS, facing: SOUTH, owner: ENEMY }),
		someone(film, 'malcor', HIS, SOUTH),
		film.crowd(
			model('shardrunner'),
			[
				{ x: HERS.x - 3, z: HERS.z + 3.6 },
				{ x: HERS.x - 5, z: HERS.z + 5 },
				{ x: HERS.x + 7.4, z: HERS.z + 5.6 }
			],
			{ facing: SHELF, owner: ENEMY }
		)
	])
	malcor.fade(-1e6, 0)
	film.grade(0, { saturation: 1, contrast: 1.08, vignette: 0.32, grain: 0.08, bloom: 0.4 })
	film.set(0, () => cut.audio.volume('music', 0.35, 1))

	// she gets up
	ashka.play(-0.4, 'Hit_A', { rate: 0.18, then: 'Idle_A' })
	close(film, 0, 3.6, ashka, { aside: -30, distance: 5.6, to: 4.8 }, { handheld: 0.12 })
	sound(film, 0.4, 'heartbeat', { volume: 0.7 })
	sound(film, 1.9, 'heartbeat', { volume: 0.7 })

	// Sylie walks between the two weapons
	sylie.walk(2.4, [{ x: SHELF.x + 0.6, z: SHELF.z + 4.2 }], { speed: 1.7 })
	film.shot(
		3.6,
		8.2,
		{ x: SHELF.x + 0.4, z: SHELF.z + 4.8, h: 2.2, distance: 10.4, yaw: 284, pitch: 3, lens: 34 },
		{ to: { distance: 9.2, yaw: 290 }, aperture: 3 }
	)
	orsen.face(4.4, sylie.place(6), 0.6)
	for (const at of [6.6, 8.6, 10.6, 12.7, 14.9]) sound(film, at, 'clap')
	says(film, 6.9, 'palewing', 'mask.sylie', 2.6)

	// past her shoulder, where the clapping is
	ashka.face(8.8, HIS, 0.9)
	warden.play(0, MOVES.clap, { loop: true, rate: 0.9 })
	for (const guard of guards) guard.face(9.4 + guard.seed, HIS, 0.5)
	film.shot(
		8.2,
		13,
		{ x: HIS.x - 0.8, z: HIS.z, h: 2.1, distance: 8.4, yaw: 338, pitch: 1, lens: 32 },
		{ to: { x: HIS.x, distance: 5.8 }, aperture: 1.8 }
	)

	// the light gets to him
	film.at(11.4, () => {
		cut.fx('moonrise', { at: HIS })
		cut.fx('veil-dust', { at: HIS, offset: [0, 1.4, 0], scale: 2 })
	})
	warden.fade(12.6, 0, 0.9)
	malcor.fade(12.6, 1, 0.9).play(0, MOVES.clap, { loop: true, rate: 0.55 })
	close(film, 13, 17.2, malcor, { aside: -14, distance: 5.6, to: 4.6 })
	says(film, 13.6, 'duskregent', 'mask.malcor', 3)
	close(film, 17.2, 20.6, ashka, { aside: -20, distance: 4, to: 3.6 }, { handheld: 0.08 })
	says(film, 17.6, 'cinderhart', 'mask.ashka', 2.8)

	// her hammer goes through where he was
	ashka.walk(20.4, [{ x: HIS.x - 1.2, z: HIS.z - 1.5 }], { speed: 5.4, clip: 'Running_A' })
	ashka.play(21, 'Melee_2H_Attack_Chop', { then: 'Idle_A' })
	malcor.fade(21.6, 0, 0.15)
	film.when(21.55, () => blow(film, HIS, { effects: ['eclipse', 'veil-dust', 'shockwave'], scale: 1.6, sound: 'sun-goes-out', shake: 0.8 }))
	film.shot(20.6, 23.4, { x: HIS.x - 0.8, z: HIS.z - 1, h: 2.4, distance: 10, yaw: 302, pitch: 5, lens: 36 }, { handheld: 0.2 })

	// and the day goes out behind it
	film.set(21.8, () =>
		cut.env.apply(
			{
				sky: [0.16, 0.13, 0.3],
				light: {
					ambient: 0.8,
					ambientColor: [0.56, 0.52, 0.96],
					ground: [0.42, 0.24, 0.3],
					sun: 0.2,
					sunColor: [0.62, 0.56, 1],
					sunAround: 235,
					sunUp: 30
				},
				fog: { color: [0.16, 0.12, 0.28], start: 20, end: 300 },
				horizon: {
					sky: { high: [0.07, 0.06, 0.18], low: [0.3, 0.16, 0.34], glow: [0.9, 0.3, 0.2] },
					clouds: { cover: 0.8, lit: [0.36, 0.24, 0.42], shade: [0.1, 0.08, 0.2] },
					land: 'mountains'
				}
			},
			1.4
		)
	)
	kilnlight(film, 22, 1, 1.6, 1)
	film.grade(23.6, { exposure: 0.95, tintAmount: 0.14, vignette: 0.45 }, 1.6)
	film.grade(21.6, { tint: [0.72, 0.62, 1] })

	// she comes to stand where they stand, with the fire behind them all
	ashka.walk(23.4, [{ x: SHELF.x + 1.4, z: SHELF.z + 3 }], { speed: 3.4, clip: 'Running_A' })
	ashka.face(26.8, SOUTH, 0.5)
	orsen.face(24.6, SOUTH, 0.7)
	sylie.face(25, SOUTH, 0.7)
	film.shot(
		23.4,
		28,
		{ x: SHELF.x, z: SHELF.z + 3, h: 2.9, distance: 13.5, yaw: 17, pitch: 4, lens: 38 },
		{ to: { distance: 19.5, h: 4.2, pitch: 8 }, ease: 'steady' }
	)
	film.at(24.4, () => cut.fx('embers', { at: MOUTH, offset: [0, 2, 0], scale: 2 }))
	film.set(27, () => cut.audio.volume('music', 1, 1))
})
