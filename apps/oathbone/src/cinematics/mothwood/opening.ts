/**
 * The opening, fifty-four seconds: green lamps going home through the wood, and going out from the last one on. One lampkeeper asked why. A
 * thread comes down behind her. Her lamp rolls to the roots, where somebody lies who has seen it all
 */
import type { Cinematic } from '@v12-engine/client'
import { PLAYER } from '../../ids'
import { makeFilm, sound, title } from '../kit'
import { alone, at, EAST, lamp, model, NORTH, ROSE, says, someone, SOUTH, thing, wood } from './stage'

export const opening: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: 54, from: Number(params?.t ?? 0) })
	/** Where she stands as it happens: before the mouth of the Old Root's hollow */
	const asks = at(24.5, 22)
	const [sylie, friend, bow, vesh, malcor, keepers, cocoon, fallen] = await Promise.all([
		someone(film, 'sylie', at(15, 14), 0.75),
		film.actor(model('gloomstitch'), { at: at(12.5, 12.5), facing: 0.75, owner: PLAYER }),
		film.actor(model('duskneedle'), { at: at(15, 11), facing: 0.75, owner: PLAYER }),
		someone(film, 'vesh', at(26.4, 24.2), 3.9),
		someone(film, 'malcor', at(76, 117.6), SOUTH),
		film.crowd(model('lampkeeper'), [at(52, 26.6), at(47.6, 25.4), at(43.4, 24), at(39.4, 22.6), at(35.4, 23)], { facing: -1.7, owner: PLAYER }),
		thing(film, 'folk/silk_cocoon.glb', asks, { scale: 1.45 }),
		thing(film, 'folk/fx_lantern.glb', asks, { scale: 0.62 })
	])
	alone(film, at(24, 20), 22)
	const nettle = keepers[4]
	vesh.fade(-1e6, 0)
	cocoon?.fade(-1e6, 0)
	fallen?.fade(-1e6, 0)

	wood(film)
	film.fade(0, 2.6, 1, 0)
	film.set(0, () => cut.audio.music('tithe-calm', { crossfade: 1 }))

	// the wood, its water, and small lights in it
	film.shot(
		0,
		9,
		{ x: at(42, 69).x, z: at(42, 69).z, h: 3, distance: 33, yaw: 20, pitch: 14, lens: 44 },
		{ to: { distance: 25, yaw: 10, pitch: 11 }, ease: 'steady' }
	)
	for (const [i, [x, z]] of (
		[
			[36, 52],
			[50, 53],
			[58, 60],
			[42, 74]
		] as const
	).entries())
		lamp(film, 0, 5.2 + i * 1.1, at(x, z), { h: 2, size: 1.5 })
	title(film, 2.4, 8, { title: 'The House of Moths' }, 1.4)

	// they walk home in a line, each with her lamp; and behind them it gets dark
	for (const [i, keeper] of keepers.entries()) {
		if (i < 4) keeper.walk(8.5, [at(24 + (4 - i) * 5.4, 21.8)], { speed: 1.15 })
		const goes = [11.2, 12.7, 14, 15.1][i]
		if (goes) {
			lamp(film, 8.6, goes, at(50.4 - i * 4.4, 26.2 - i * 1.3), { h: 1.9 })
			keeper.fade(goes + 0.35, 0, 0.35)
			sound(film, goes, 'lamp-lit', { volume: 0.35 })
		}
	}
	nettle.walk(8.5, [at(28.6, 22.6)], { speed: 1.15 })
	film.shot(
		9,
		16.4,
		{ x: at(37, 23.4).x, z: at(37, 23.4).z, h: 1.7, distance: 13.5, yaw: 76, pitch: 5, lens: 30 },
		{ to: { distance: 11, x: at(33, 23).x }, ease: 'steady', aperture: 4 }
	)

	// him, a long way off: he has heard the question
	film.shot(
		16.4,
		21,
		{ x: at(76, 117.6).x, z: at(76, 117.6).z, h: 2.8, distance: 17, yaw: 5, pitch: 3, lens: 30 },
		{ to: { distance: 15 }, ease: 'steady', aperture: 5 }
	)
	lamp(film, 16.4, 21, at(73.8, 118), { color: ROSE, h: 2.4, size: 1.3 })
	malcor.face(19.2, SOUTH + 0.9, 1.4)

	// she stands alone with the last lamp; something red comes down behind her
	const turned = 23.4
	nettle.stand(20.9, asks, 3.95)
	nettle.face(turned + 1.7, at(26.4, 24.2), 0.5)
	lamp(film, 21, 26.4, asks, { h: 1.9 })
	film.shot(
		21,
		26.6,
		{ x: asks.x, z: asks.z, h: 2.2, distance: 6, yaw: 66, pitch: 1, lens: 32 },
		{ to: { distance: 5.2 }, ease: 'steady', aperture: 2, handheld: 0.05 }
	)
	vesh
		.fade(turned, 1, 0.3)
		.lift(turned - 0.2, 9, 0)
		.lift(turned + 1.6, 0.05, 1.7)
		.face(turned, asks, 0)
	sound(film, turned + 0.1, 'heartbeat', { volume: 0.8 })
	vesh.play(25.3, 'Melee_Dualwield_Attack_Slice', { then: 'Idle_A' })
	film.during(25.5, 26.4, () => {
		const silk = cut.fx('silk-flies', { at: asks, offset: [0, 1.4, 0] })
		return () => silk?.stop()
	})
	film.at(25.9, () => cut.fx('cocoon-tears', { at: asks, offset: [0, 0.9, 0] }))
	nettle.fade(26.1, 0, 0.3)
	cocoon?.fade(26.1, 1, 0.35)
	cocoon?.lift(26.5, 0, 0.4)

	// her lamp rolls away, down to the roots
	const rolled = at(17.4, 16.4)
	fallen?.fade(26.3, 1, 0.1).stand(26.3, asks).lift(26.3, 1.4, 0).lift(26.8, 0, 0.5, 'in')
	fallen?.shift(30.4, rolled, 3.6, 'out')
	film.shot(
		26.6,
		31,
		{ x: at(21.6, 19.6).x, z: at(21.6, 19.6).z, h: 0.5, distance: 5.4, yaw: 200, pitch: 9, lens: 38 },
		{ to: { x: at(18.4, 17.2).x, z: at(18.4, 17.2).z, distance: 5, yaw: 222 }, ease: 'steady', aperture: 2.4 }
	)
	for (let i = 0; i < 12; i++) lamp12(film, 26.8 + i * 0.3, asks, rolled, i / 11)

	// under the root: three who did not breathe
	lamp(film, 31, 41.6, rolled, { h: 0.6, size: 0.9 })
	film.shot(
		31,
		36.4,
		{ x: at(15, 14).x, z: at(15, 14).z, h: 2.6, distance: 6, yaw: 222, pitch: 1, lens: 32 },
		{ to: { distance: 4.7 }, ease: 'steady', aperture: 1.8, handheld: 0.05 }
	)
	says(film, 32, 'palewing', 'open.1', 2.6)
	bow.face(35, at(15, 14), 0.6)
	friend.face(34.4, at(15, 14), 0.6)

	// out there a head turns. Something listens
	vesh.face(38, at(16, 15), 0.9)
	film.shot(
		36.4,
		41.6,
		{ x: at(26.4, 24.2).x, z: at(26.4, 24.2).z, h: 2.3, distance: 6.4, yaw: 84, pitch: 1, lens: 28 },
		{ to: { distance: 5 }, ease: 'steady', aperture: 1.8 }
	)
	sound(film, 38.2, 'heartbeat', { volume: 0.9 })
	sound(film, 39.4, 'heartbeat', { volume: 0.7 })
	vesh.lift(40, 0, 0).lift(41.4, 10, 1.3, 'in').fade(41.5, 0, 0.3)
	cocoon?.lift(40.2, 0, 0).lift(41.5, 10, 1.2, 'in').fade(41.6, 0, 0.2)

	// she puts her hand over the light
	film.shot(
		41.6,
		47.4,
		{ x: at(15, 14).x, z: at(15, 14).z, h: 2.85, distance: 4, yaw: 203, pitch: 0, lens: 26 },
		{ to: { distance: 3.5 }, ease: 'steady', aperture: 1.6 }
	)
	fallen?.fade(41.7, 0, 0.1)
	lamp(film, 41.6, 45, at(15.6, 14.6), { h: 1.1, size: 0.7 })
	says(film, 42.4, 'palewing', 'open.2', 2.4)
	says(film, 45.2, 'palewing', 'open.3', 2.2)
	sylie.face(46.6, EAST * 0.55, 0.8)
	friend.face(47.5, NORTH + 0.7, 0.6)
	bow.face(47.7, NORTH + 0.7, 0.6)

	// and up, to where play goes on
	film.shot(
		47.4,
		54,
		{ x: at(15, 14).x, z: at(15, 14).z, h: 1.4, distance: 9, yaw: 330, pitch: 20, lens: 34 },
		{ to: { x: at(16, 15.5).x, z: at(16, 15.5).z, h: 0, distance: 24, yaw: 360, pitch: 52 } }
	)
	await film.play()
}

/** One place of a rolling light: there for as long as the next is not */
function lamp12(film: Parameters<typeof lamp>[0], when: number, from: { x: number; z: number }, to: { x: number; z: number }, t: number): void {
	const far = 1 - (1 - t) ** 2
	const place = { x: from.x + (to.x - from.x) * far, z: from.z + (to.z - from.z) * far }
	film.during(when, when + 0.42, () => {
		const handle = film.cut.fx('lamp-glow', { at: place, offset: [0, 0.6, 0], scale: 0.9 })
		return () => handle?.stop()
	})
}
