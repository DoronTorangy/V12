/** The end of mission II, on the dock under the lamp: he says it, and she does not answer yet. She does not leave either */
import { looks } from 'folk/view'
import { PLAYER } from '../../ids'
import { at, line, orsenAt, sound, towards } from '../drowned/stage'
import { DOCK, harrowAt, played, SEA_GATE, WATER } from './places'

/** Which way she looks: out to sea, and up at him */
const SEAWARD = towards(118)
const AT_HIM = towards(320)
/** Where his camp still burns: how large */
const EMBERS = [
	[163.5, 88, 2],
	[166, 80.6, 1.6],
	[160.6, 82.4, 1],
	[157, 88.6, 1.2]
] as const

export const end = played(
	55,
	{ ...SEA_GATE, radius: 60 },
	async (film, cut) => {
		const [orsen, harrow, vaela] = await Promise.all([
			orsenAt(film, at(92, 79.4), towards(90)),
			harrowAt(film, at(94, 81.6), towards(90)),
			film.actor(looks.krakenbride.model!, { at: WATER, facing: SEAWARD, owner: PLAYER })
		])
		// what is left of the camp, burning down, and the light that goes over it
		film.fade(0, 1.5, 1, 0)
		film.grade(0, { vignette: 0.25, saturation: 1.05 })
		for (const [x, z, size] of EMBERS) film.at(0, () => void cut.fx('fire', { at: { x, z }, params: { size } }))
		for (const [x, z] of EMBERS.slice(0, 2)) film.at(0, () => void cut.fx('smoke', { at: { x, z }, params: { size: 2 } }))
		film.shot(0, 7, { x: 160, z: 84, h: 3.4, distance: 17, yaw: 250, pitch: 7, lens: 34 }, { to: { distance: 21, h: 5 } })
		film.shot(7, 14, { x: 100, z: 78, h: 3, distance: 34, yaw: 260, pitch: 7, lens: 44 }, { to: { distance: 25, h: 2.4 } })
		sound(film, 1.5, 'far-horn', at(130, 30), 0.35)

		// two old friends come down to the gate; one of them has the sense to stay behind
		const there = orsen.walk(8, [at(98, 79.6)], { speed: 1.15 })
		harrow.walk(8.2, [at(98.6, 81.6)], { speed: 1.15 })
		harrow.face(there + 1.4, at(98, 79.6), 0.5)
		film.shot(14, 18.6, { x: 98.4, z: 80.5, h: 1.9, distance: 6.2, yaw: 292, pitch: 2, lens: 34 }, { to: { distance: 5.4 }, aperture: 2.4 })
		line(film, 15, 'whalebane', 'harbor.end.harrow', 2.4)

		// out on the dock, over her; she has heard him, and looks at the sea
		orsen.stand(18.5, at(107.6, 80), towards(100)).lift(18.5, DOCK.deck, 0).walk(18.7, [DOCK], { speed: 1 })
		orsen.face(21.4, towards(141), 0.7)
		film.shot(18.6, 25.4, { x: 110.4, z: 78.2, h: 3.1, distance: 12, yaw: 8, pitch: 3, lens: 36 }, { to: { distance: 10 } })
		line(film, 21.6, 'krakenbride', 'harbor.end.vaela', 2.8)
		film.shot(25.4, 31.4, { on: orsen, h: 4.2, distance: 3.6, yaw: 312, pitch: -2, lens: 30 }, { to: { distance: 3 }, aperture: 1.7 })
		line(film, 26, 'tidesworn', 'harbor.end.said', 2.4)
		sound(film, 28.6, 'heartbeat', undefined, 0.5)
		line(film, 29, 'tidesworn', 'harbor.end.sorry', 2.2)

		// she looks at him, for as long as it takes, and then at the sea again
		vaela.face(33.4, AT_HIM, 1.2).face(39.8, SEAWARD, 1.8)
		film.shot(31.4, 41, { on: vaela, h: 2.9, distance: 4, yaw: 150, pitch: 1, lens: 30 }, { to: { distance: 3.1 }, aperture: 1.6, ease: 'steady' })
		film.shot(
			41,
			55,
			{ x: 110.8, z: 78.2, h: 2.2, distance: 11, yaw: 262, pitch: 5, lens: 36 },
			{ to: { x: 96, z: 74, h: 8, distance: 66, yaw: 236, pitch: 13, lens: 42 }, ease: 'soft' }
		)
		// (from far out somebody answers the light)
		sound(film, 44, 'far-horn', at(150, 20), 0.6)
		sound(film, 47.6, 'far-horn', at(60, 10), 0.4)
		film.fade(51.6, 55, 0, 1)
	},
	[PLAYER]
)
