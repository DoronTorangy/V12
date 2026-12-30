/** The short films along the road: the look back from the kings' headland, the bell, Harrow at his ship */
import { looks } from 'folk/view'
import { ENEMY, PLAYER } from '../../ids'
import { blow } from '../kit'
import { at, backToPlay, EXPOSURE, guards, line, orsenAt, pellAt, sound, staged, tortoise, towards } from './stage'

const KINGS = at(127, 45)
/** From the headland back over everything they have walked through */
export const kings = staged(19, { ...KINGS, radius: 26 }, async (film) => {
	const [orsen, pell] = await Promise.all([
		orsenAt(film, at(127.6, 45.2), towards(285)),
		pellAt(film, at(125.4, 46.6), towards(290)),
		tortoise(film, at(131.5, 46.2), towards(280)),
		guards(film, [at(129.4, 43), at(130.6, 48.6), at(128.6, 49)], towards(285))
	])
	film.grade(0, { saturation: 0.9, contrast: 1.04, vignette: 0.25 })
	film.grade(19, { saturation: 1, contrast: 1, vignette: 0 }, 3)
	sound(film, 0.2, 'sea-stands-up', undefined, 0.5)
	// two on a height, and the stones who stood there before them
	film.shot(0, 5, { x: 125, z: 46, h: 2.2, distance: 17, yaw: 284, pitch: 9, lens: 38 }, { to: { distance: 12, h: 2.6, pitch: 7 } })
	// the road, or where it was
	film.shot(5, 11, { x: 84, z: 62, h: 0, distance: 56, yaw: 286, pitch: 15, lens: 26 }, { to: { x: 72, z: 66, distance: 50 }, ease: 'steady' })
	line(film, 5.8, 'pell', 'drowned.kings.pell', 2.4)
	line(film, 8.6, 'tidesworn', 'drowned.kings.orsen', 2.4)
	// the last king, and the living face under his
	pell.face(11, at(131.5, 46.2), 0.5)
	orsen.face(11, at(128, 38.5), 0.1)
	film.shot(11, 15.4, { x: 128, z: 38.6, h: 6.4, distance: 7.6, yaw: 28, pitch: -4, lens: 32 }, { to: { h: 5.6, distance: 10 }, aperture: 3 })
	sound(film, 11.6, 'heartbeat', undefined, 0.5)
	backToPlay(film, 15.4, KINGS)
})

const BELL = at(98, 35)
/** It is rung; all the sea there is stands still to hear */
export const bell = staged(13.5, { ...BELL, radius: 22 }, async (film, cut) => {
	const [orsen, claw] = await Promise.all([
		orsenAt(film, at(98, 37.2), towards(180)),
		film.actor(looks.clawtide.model!, { at: at(94, 45), facing: towards(150), owner: PLAYER })
	])
	orsen.play(0.7, 'Melee_2H_Attack_Chop', { then: 'Idle_A' })
	film.shot(0, 4, { x: 98, z: 36, h: 2.2, distance: 7, yaw: 264, pitch: 11, lens: 34 }, { to: { distance: 7.8, pitch: 7 }, handheld: 0.05 })
	film.at(1.17, () => blow(film, { ...BELL, h: 2.6 }, { effects: ['heaves-anchor'], sound: 'bell', shake: 0.35 }))
	sound(film, 3.4, 'bell', BELL, 0.7)
	film.grade(1.1, { saturation: 1, exposure: EXPOSURE })
	film.grade(4, { saturation: 0.6, exposure: 1.15, tint: [0.7, 0.95, 1], tintAmount: 0.3 }, 2)
	film.shot(4, 8.6, { ...BELL, h: 4, distance: 34, yaw: 20, pitch: 12, lens: 34 }, { to: { distance: 40, pitch: 14 } })
	sound(film, 5.6, 'heartbeat', undefined, 0.8)
	sound(film, 7, 'heartbeat', undefined, 0.6)
	claw.fade(0, 0).lift(0, -2.4).fade(8.7, 1, 0.1).lift(10.3, 0, 1.5)
	claw.play(10.2, 'Cheer', { then: 'Idle_A' })
	// (to where it stands when they play on)
	claw.walk(11.4, [at(96, 40)], { speed: 2.6 })
	film.at(8.8, () => cut.fx('undertow', { at: at(94, 45) }))
	sound(film, 8.8, 'undertow', at(94, 45))
	film.shot(8.6, 11.2, { x: 94, z: 45, h: 1, distance: 9, yaw: 350, pitch: 8, lens: 34 }, { to: { distance: 7.6 }, handheld: 0.08 })
	film.grade(13.5, { saturation: 1, exposure: EXPOSURE, tintAmount: 0 }, 2)
	backToPlay(film, 11.2, at(97, 39))
})

const HARROW = at(150, 57)
/** The last of a crew, and of a ship */
export const harrow = staged(19.5, { ...HARROW, radius: 22 }, async (film) => {
	const [him, orsen, patience, fallen] = await Promise.all([
		film.actor(looks.whalebane.model!, { at: HARROW, facing: towards(40), owner: PLAYER }),
		orsenAt(film, at(143.4, 55.6), towards(80)),
		tortoise(film, at(139.4, 53.6), towards(70)),
		film.crowd(looks.shardrunner.model!, [at(151.6, 59), at(148.6, 60.2)], { owner: ENEMY }),
		guards(film, [at(141.6, 57.8), at(142.4, 52.6)], towards(80))
	])
	for (const one of fallen) one.play(-4, 'Death_A')
	film.shot(0, 5, { on: him, h: 2.5, distance: 6, yaw: 222, pitch: 3, lens: 34 }, { to: { distance: 4.9, yaw: 228 }, handheld: 0.06, aperture: 2.5 })
	him.face(5.4, at(147.2, 56.6), 0.7)
	const there = orsen.walk(0.4, [at(147.2, 56.6)])
	orsen.face(there + 0.3, HARROW, 0.3)
	line(film, 2.4, 'whalebane', 'drowned.harrow.harrow', 3)
	patience.walk(3, [at(144.6, 55.6)], { speed: 0.9 })
	film.shot(5.4, 10, { x: 147.6, z: 56.6, h: 2.1, distance: 8, yaw: 172, pitch: 4, lens: 34 }, { to: { distance: 7.2 }, handheld: 0.05 })
	line(film, 6.6, 'tidesworn', 'drowned.harrow.orsen', 2.6)
	// (a word from the tortoise)
	film.shot(10, 12.6, { on: patience, h: 1.3, distance: 4.8, yaw: 205, pitch: 1, lens: 34 }, { to: { distance: 4.1 } })
	patience.play(10.6, 'Hit_A', { then: 'Idle_A', rate: 0.6 })
	him.face(12.2, at(146.5, 53.5), 0.2)
	film.shot(12.6, 15.8, { on: him, h: 2.75, distance: 4.2, yaw: 50, pitch: 1, lens: 34 }, { to: { distance: 3.6 }, aperture: 2 })
	line(film, 12.9, 'whalebane', 'drowned.harrow.joins', 2.6)
	// (from the side the wreck is not on)
	backToPlay(film, 15.8, at(147, 57), 30)
})
