/**
 * The opening of mission III: gold under the wind as far as one sees, until it stops. Three from the kilns stand by a heap of stones and are
 * pleased with it. Two are looking at them, and neither of the two has thought of leaving
 */
import { ENEMY, PLAYER } from '../../ids'
import { scattered, title } from '../kit'
import { at, backToPlay, blown, CAIRN, CAMP, close, line, model, STILL, someone, sound, staged, thing, towards } from './stage'

/** Where the gold ends */
const EDGE = at(70.5, 60.5)

export const opening = staged(56, { ...CAIRN, radius: 26 }, async (film, cut) => {
	const [torrun, ilka, raiders, barrel, banner, riders, hands] = await Promise.all([
		someone(film, 'torrun', at(64, 61.4), towards(92)),
		someone(film, 'ilka', EDGE, towards(92)),
		film.crowd(model('shardrunner'), [at(88.4, 55.6), at(90, 60.6), at(87.6, 58.6)], { facing: towards(270), owner: ENEMY }),
		film.actor(model('slagbarrel'), { at: at(94.6, 55.4), facing: towards(200), owner: ENEMY }),
		thing(film, 'harrowfell/banner_kiln.glb', at(87, 57), { facing: towards(270) }),
		film.crowd(model('gustcleaver'), scattered(at(64, 65), 5, 2, 5, 4), { facing: towards(80), owner: PLAYER }),
		film.crowd(model('flockhand'), scattered(at(54, 64), 5, 1.8, 5, 9), { facing: towards(80), owner: PLAYER })
	])

	// ---- the wind over it, for as long as it takes to believe that it has no end
	film.fade(0, 2, 1, 0)
	blown(film, 0, 24, at(74, 74), 16)
	film.shot(
		0,
		9.5,
		{ x: 74, z: 75, h: 1.6, distance: 14, yaw: 74, pitch: 3, lens: 44 },
		{ to: { x: 82, z: 82, h: 7, distance: 24, yaw: 48, pitch: 13 }, ease: 'steady' }
	)
	title(film, 2.6, 8.8, { title: 'The High Grass', under: 'What the wind owes' })
	sound(film, 1, 'squall', undefined, 0.35)
	sound(film, 5.6, 'squall', undefined, 0.4)

	// ---- low through the stalks, and out of them, onto nothing
	film.shot(
		9.5,
		18.6,
		{ x: 70, z: 55.9, h: 1.2, distance: 8, yaw: 87, pitch: 4, lens: 46 },
		{ to: { x: 84.5, z: 57.8, h: 1.5, distance: 11, yaw: 82, pitch: 7 }, ease: 'steady' }
	)
	sound(film, 14.4, 'grass-burns', at(82, 58), 0.45)
	// they drive a pole in: this is theirs now
	raiders[0]
		.stand(0, at(88.5, 57), towards(270))
		.play(17.4, 'Melee_2H_Attack_Chop', { then: 'Idle_A' })
		.play(20, 'Melee_2H_Attack_Chop', { then: 'Idle_A' })
	for (const time of [18.1, 20.7]) sound(film, time, 'hammering', at(87, 57), 0.8)
	raiders[1].play(20.8, 'Cheer', { then: 'Idle_A' })
	raiders[2].face(19.6, at(87, 57), 0.4).play(21.4, 'Cheer', { then: 'Idle_A' })
	barrel.play(21, 'Cheer', { then: 'Idle_A' })
	film.shot(
		18.6,
		23.6,
		{ x: 87.6, z: 57.6, h: 1.9, distance: 10, yaw: 68, pitch: 4, lens: 34 },
		{ to: { distance: 8.6, yaw: 78 }, handheld: 0.05, aperture: 3 }
	)

	// ---- the one who has been counting the days
	film.shot(23.6, 27.4, { x: 71.6, z: 60.4, h: 2.3, distance: 13, yaw: 262, pitch: 3, lens: 34 }, { to: { distance: 10.6 }, ease: 'steady' })
	const comes = torrun.walk(22.6, [at(68.6, 58)], { speed: 1.5 })
	torrun.face(comes + 0.5, towards(92), 0.5)
	close(film, 27.4, 31.4, ilka, { aside: 28, distance: 4.6 }, { to: { distance: 4 } })
	line(film, 28, 'skyquiver', 'windsteads.opening.ilka', 2.8)
	ilka.face(32.4, at(68.6, 58), 0.7).play(31.4, 'Idle_A', { loop: true, from: STILL, blend: 0 })

	// ---- the one who has not. The grass hears him before anybody else does
	close(film, 31.4, 37.4, torrun, { aside: -30, distance: 4.8 }, { to: { distance: 3.8 } })
	line(film, 32.6, 'stormshepherd', 'windsteads.opening.torrun', 3.4)
	torrun.play(37.2, 'Ranged_Magic_Raise', { rate: 0.8, then: 'Idle_A' })
	film.set(37.6, () => cut.env.apply({ wind: { around: 90, strength: 1.5, gusts: 1 } }, 0.8))
	film.at(37.8, () => cut.fx('wind-lifts', { at: at(68.6, 58), scale: 1.6 }))
	film.at(38, () => cut.shake(0.18))
	sound(film, 37.7, 'tempest', undefined, 0.5)
	blown(film, 37.6, 47, at(72, 60), 9)
	film.shot(37.4, 43, { x: 70, z: 60, h: 3, distance: 15, yaw: 96, pitch: 11, lens: 42 }, { to: { x: 78, distance: 27, h: 5, pitch: 14 } })
	// (over there somebody holds on to his helmet)
	for (const raider of raiders) raider.play(39.4 + raider.seed * 0.5, 'Hit_A', { then: 'Idle_A' }).face(40.4, at(70, 59), 0.4)

	// ---- and the camp is on its feet
	for (const rider of riders)
		rider.walk(43 + rider.seed * 0.8, [at(68 + rider.seed * 3, 61 + rider.seed * 6)], { speed: 4.6, clip: 'Running_A', then: 'Cheer' })
	for (const hand of hands) hand.play(43.2 + hand.seed, 'Cheer', { then: 'Idle_A' })
	sound(film, 42.8, 'gathers-windhollow', CAMP)
	film.shot(43, 48.6, { x: 65, z: 63.5, h: 2, distance: 13, yaw: 236, pitch: 7, lens: 40 }, { to: { distance: 16, h: 2.6 }, handheld: 0.06 })
	film.set(49, () => cut.env.apply({ wind: { around: 90, strength: 0.85, gusts: 0.7 } }, 3))
	backToPlay(film, 48.6, at(64, 61))
	banner?.fade(48.6, 0, 0)
	cut.audio.music?.('stones-calm')
})
