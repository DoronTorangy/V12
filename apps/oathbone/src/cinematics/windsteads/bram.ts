/** The gate of the pens, thirteen seconds: it falls open, and he who was locked in behind it has not been in any hurry */
import { looks } from 'folk/view'
import { PLAYER } from '../../ids'
import { at, close, line, PENS, someone, sound, staged, towards } from './stage'

export const bram = staged(13, { ...PENS, radius: 14 }, async (film, cut) => {
	const [he, ...rams] = await Promise.all([
		someone(film, 'bram', at(PENS.x - 2, PENS.z), towards(270)),
		...[
			[2.4, 2.6],
			[3, -1.8],
			[5, 0.6],
			[5.6, 3.6],
			[6.2, -3]
		].map(([dx, dz]) => film.actor(looks.thunderram.model!, { at: at(PENS.x + dx, PENS.z + dz), facing: towards(270), owner: PLAYER, scale: 0.75 }))
	])
	film.shot(
		0,
		3.8,
		{ x: PENS.x - 6, z: PENS.z, h: 2, distance: 12, yaw: 96, pitch: 5, lens: 36 },
		{ to: { distance: 10.4, yaw: 100 }, handheld: 0.06 }
	)
	sound(film, 0.3, 'gate-opens', at(PENS.x - 9, PENS.z))
	film.at(0.9, () => cut.fx('dust', { at: at(PENS.x - 9, PENS.z), scale: 1.6 }))
	const out = he.walk(1.2, [at(PENS.x - 5.2, PENS.z)], { speed: 1.4 })
	// (his pole is in his way on the one side: from the other, in the slow second in which he looks there)
	close(film, 3.8, 8.6, he, { aside: -24, distance: 3.8, pitch: -7, lens: 32, h: 2.75, idle: { from: 0.7, rate: 0.25 } }, { to: { distance: 3.3 } })
	line(film, 4.2, 'herdfather', 'windsteads.bram.bram', 3.8)

	// ---- the company he meant
	he.play(Math.max(out, 8.4), 'Cheer', { then: 'Idle_A' })
	sound(film, 8.8, 'gatherhorn', PENS, 0.8)
	for (const [i, ram] of rams.entries())
		ram.walk(8.8 + i * 0.12, [at(PENS.x - 7 - (i % 3) * 2, PENS.z + (i - 2) * 2.1)], { speed: 5.4, clip: 'Running_A' })
	for (let i = 0; i < 6; i++) film.at(9.2 + i * 0.35, () => cut.fx('dust', { at: at(PENS.x + 2 - i * 1.6, PENS.z + ((i * 5) % 7) - 3), scale: 1.4 }))
	film.at(9.4, () => cut.shake(0.25))
	sound(film, 9.1, 'stampede', PENS, 0.7)
	film.shot(8.6, 13, { x: PENS.x - 5, z: PENS.z, h: 1.7, distance: 13, yaw: 104, pitch: 8, lens: 42 }, { to: { distance: 19, pitch: 20 } })
})
