/** The great gate, eighteen seconds: three knocks with an anchor; the woman who made it, on the other side; what it was made for */
import type { Cinematic } from '@v12-engine/client'
import { ENEMY } from '../../ids'
import { blow, sound } from '../kit'
import { close, filmed, GATE, model, says, someone } from './stage'

const NORTH = 0
const SOUTH = Math.PI

export const gate: Cinematic = filmed(18.5, [{ ...GATE, radius: 15 }], async (film) => {
	const [orsen, oma, wardens] = await Promise.all([
		someone(film, 'orsen', { x: GATE.x, z: GATE.z - 8 }, NORTH),
		someone(film, 'oma', { x: GATE.x + 0.4, z: GATE.z + 11 }, SOUTH),
		film.crowd(
			model('glazewarden'),
			[
				{ x: GATE.x - 4.4, z: GATE.z + 10.4 },
				{ x: GATE.x + 3.4, z: GATE.z + 6.8 }
			],
			{ facing: GATE, owner: ENEMY }
		)
	])
	film.grade(0, { saturation: 0.95, contrast: 1.06, vignette: 0.28, grain: 0.06 })

	// he goes up to it alone
	const before = orsen.walk(0, [{ x: GATE.x, z: GATE.z - 4.2 }], { speed: 1.9 })
	film.shot(
		0,
		3.4,
		{ x: GATE.x, z: GATE.z - 3, h: 3.6, distance: 15, yaw: 344, pitch: 3, lens: 40 },
		{ to: { distance: 12.9, yaw: 350 }, ease: 'steady' }
	)
	film.shot(3.4, 6.6, { x: GATE.x, z: GATE.z - 2.9, h: 2.3, distance: 7.4, yaw: 62, pitch: 2, lens: 34 }, { aperture: 2.4, handheld: 0.06 })
	for (const [i, at] of [before + 0.2, before + 1.2, before + 2.2].entries()) {
		orsen.play(at, 'Melee_2H_Attack_Chop', { rate: 1.3, from: 0.15, then: 'Idle_A' })
		film.at(at + 0.35, () =>
			blow(film, { x: GATE.x, z: GATE.z - 0.8, h: 1.6 }, { effects: ['dust'], scale: 0.8 + i * 0.2, sound: 'hammer-on-anchor', shake: 0.12 })
		)
	}

	// inside, everybody looks at her
	for (const warden of wardens) warden.face(7.4, oma.place(0), 0.5)
	film.shot(
		6.6,
		11.4,
		{ x: GATE.x + 0.4, z: GATE.z + 8.6, h: 2.3, distance: 7.4, yaw: 32, pitch: 2, lens: 34 },
		{ to: { z: GATE.z + 6.6, distance: 5.6 }, aperture: 2.4 }
	)
	oma.walk(7.6, [{ x: GATE.x + 0.4, z: GATE.z + 5.8 }], { speed: 1.4 })
	says(film, 8, 'glazemother', 'gate.oma', 3.2)
	close(film, 11.4, 13.8, orsen, { aside: -12, distance: 3.5 }, { handheld: 0.05 })
	says(film, 11.6, 'tidesworn', 'gate.orsen', 2)
	// she lays a hand on it
	close(film, 13.8, 18.5, oma, { aside: 24, distance: 4.9, to: 4.3 })
	says(film, 14, 'glazemother', 'gate.last', 3.4)
	oma.play(16.6, 'Ranged_Magic_Raise', { rate: 0.5, then: 'Idle_A' })
	sound(film, 17.4, 'gate-opens')
	film.at(17.6, () => film.cut.shake(0.3))
})
