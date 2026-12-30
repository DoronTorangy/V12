/** The mountain road, fourteen seconds: Oma Glazemother comes herself, and walks in front */
import { ENEMY } from '../../ids'
import { at, close, line, model, someone, sound, staged, towards } from './stage'

/** Down the road from the mountain (`warmroad`), towards the giant */
const DOWN = 214

export const oma = staged(14, { x: 164, z: 154, radius: 20 }, async (film, cut) => {
	const from = at(165, 156.4)
	const [she, wardens, backs, runners] = await Promise.all([
		someone(film, 'oma', from, towards(DOWN)),
		film.crowd(model('glazewarden'), [at(164.5, 159.9), at(167.9, 157.9)], { facing: towards(DOWN), owner: ENEMY }),
		film.crowd(model('kilnback'), [at(168.9, 163.5), at(171.5, 161.3)], { facing: towards(DOWN), owner: ENEMY }),
		film.crowd(model('shardrunner'), [at(166.9, 161.9), at(170.1, 159.5), at(170.9, 165.3), at(173.5, 163.5)], {
			facing: towards(DOWN),
			owner: ENEMY
		})
	])
	const [ahead, across] = [{ x: Math.sin(towards(DOWN)), z: Math.cos(towards(DOWN)) }, 13]
	for (const each of [she, ...wardens, ...backs, ...runners]) {
		const start = each.place(0)
		each.walk(0, [at(start.x + ahead.x * across, start.z + ahead.z * across)], { speed: 1.15 })
	}
	for (let i = 0; i < 9; i++) sound(film, 0.4 + i * 1.1, 'foot-giant', from, 0.4)
	sound(film, 0, 'war-drums', from, 0.6)
	film.shot(0, 4.6, { x: 163.4, z: 153.4, h: 2.6, distance: 13, yaw: DOWN - 180, pitch: 5, lens: 34 }, { to: { distance: 11.5 }, handheld: 0.08 })
	// (from above: over her shield, which she does not lower for anybody)
	close(film, 4.6, 9.4, she, { aside: -24, distance: 5, h: 2.9, pitch: 13, walks: true }, { to: { distance: 4.4 }, handheld: 0.06 })
	line(film, 5, 'glazemother', 'windsteads.oma.oma', 3.8)

	// ---- the whole of it, and where they are going
	film.at(10, () => cut.shake(0.12))
	sound(film, 9.6, 'far-horn', from, 0.7)
	film.shot(9.4, 14, { x: 160, z: 149, h: 2, distance: 16, yaw: DOWN - 176, pitch: 18, lens: 40 }, { to: { distance: 25, pitch: 27 } })
})
