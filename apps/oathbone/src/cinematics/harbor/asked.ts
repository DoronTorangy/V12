/** Orsen alone before the open sea gate, and what comes out of the water when he says a name he has not said for years */
import { looks } from 'folk/view'
import { ALLY, PLAYER } from '../../ids'
import { at, backToPlay, line, orsenAt, sound, towards } from '../drowned/stage'
import { blow } from '../kit'
import { DOCK, played, SEA_GATE, WATER } from './places'

/** How far down she comes from, in metres, and the arms behind her */
const DEEP = -3.2
const DEEPER = -6

export const asked = played(
	29,
	{ ...SEA_GATE, radius: 16 },
	async (film) => {
		const [orsen, vaela, ...arms] = await Promise.all([
			orsenAt(film, at(96, 80), towards(90)),
			film.actor(looks.krakenbride.model!, { at: WATER, facing: towards(293), owner: PLAYER }),
			...[at(115, 73.4), at(118, 77), at(113, 71)].map((place) =>
				film.actor(looks.krakenarm.model!, { at: place, facing: towards(293), owner: ALLY, scale: 1.7 })
			)
		])

		// the leaves are open, and there is only the sea
		sound(film, 0, 'gate-opens', SEA_GATE)
		orsen.walk(0.4, [at(102.6, 80)], { speed: 1.5 })
		film.shot(0, 5, { x: 100, z: 80, h: 1.9, distance: 12, yaw: 90, pitch: 5, lens: 36 }, { to: { x: 103, distance: 9.5 } })
		film.shot(5, 8.6, { on: orsen, h: 2.4, distance: 3.6, yaw: 262, pitch: -1, lens: 32 }, { to: { distance: 3.1 }, aperture: 1.8 })
		line(film, 5.8, 'tidesworn', 'harbor.asked.name', 2)
		sound(film, 7.4, 'heartbeat', undefined, 0.6)

		// the water answers
		vaela.lift(0, DEEP).lift(12.4, 0, 3.2, 'out').play(8.8, 'Ranged_Magic_Raise', { then: 'Idle_A' })
		for (const arm of arms) arm.lift(0, DEEPER).lift(12 + arm.seed * 2, -0.4, 2, 'out')
		film.at(9, () => blow(film, WATER, { effects: ['ripple', 'krakenrise'], sound: 'tide-comes', shake: 0.3 }))
		film.at(10.4, () => blow(film, WATER, { effects: ['splash'], scale: 1.6 }))
		film.shot(8.6, 13.6, { ...WATER, h: 1.2, distance: 6.2, yaw: 64, pitch: 6, lens: 40 }, { to: { h: 2.3, distance: 6 }, handheld: 0.05 })

		// he has gone out on the dock over her, as far as it goes
		orsen.stand(13.5, DOCK, towards(141)).lift(13.5, DOCK.deck, 0)
		film.shot(13.6, 17.4, { on: vaela, h: 2.9, distance: 4.4, yaw: 97, pitch: 2, lens: 32 }, { to: { distance: 3.6 }, aperture: 2 })
		line(film, 14.4, 'krakenbride', 'harbor.asked.never', 2.8)
		film.shot(17.4, 21, { x: 110.6, z: 78.4, h: 2.8, distance: 10, yaw: 22, pitch: 3, lens: 34 }, { to: { distance: 8.8 } })
		line(film, 17.9, 'tidesworn', 'harbor.asked.asking', 2.6)
		film.shot(21, 24.6, { on: vaela, h: 2.9, distance: 3.6, yaw: 104, pitch: 1, lens: 32 }, { to: { distance: 3.1 }, aperture: 1.8 })
		line(film, 21.4, 'krakenbride', 'harbor.asked.move', 2.8)

		// and in they go, she before him
		orsen.stand(24.5, at(102.4, 78), towards(20)).lift(24.5, 0, 0)
		vaela.stand(24.5, at(104.4, 80.4), towards(270)).walk(24.6, [at(100, 82)], { speed: 1.9 })
		for (const arm of arms) arm.play(24.4 + arm.seed, 'Melee_2H_Attack_Chop', { then: 'Idle_A' })
		backToPlay(film, 24.6, at(100, 82))
	},
	[PLAYER]
)
