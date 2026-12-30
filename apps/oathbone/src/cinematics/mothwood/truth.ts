/**
 * What the pond kept, thirty-six seconds, told by what is seen. The water shows the same floor on another night: Ashka before somebody in a mask of
 * moth wings, a small stone between them. He takes the heart out of it, and she sees how. She goes. Then he takes the mask off
 */
import type { Cinematic } from '@v12-engine/client'
import { PLAYER } from '../../ids'
import { makeFilm, sound } from '../kit'
import { alone, at, EAST, lamp, model, NORTH, ROSE, says, someone, SOUTH, thing, WEST, wood } from './stage'

export const truth: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: 37, from: Number(params?.t ?? 0) })
	const water = at(76, 112)
	const [sylie, keepers, ashka, masked, mask, stone, heart, malcor] = await Promise.all([
		someone(film, 'sylie', at(76, 109.6), NORTH),
		film.crowd(model('lampkeeper'), [at(73.4, 109), at(78.6, 109), at(76.6, 107)], { facing: water, owner: PLAYER }),
		someone(film, 'ashka', at(78.4, 117), WEST),
		film.actor(model('duskregent'), { at: at(73.4, 117.4), facing: EAST, owner: 3 }),
		thing(film, 'folk/fx_mask.glb', at(74, 117.54), { facing: EAST, scale: 0.45 }),
		thing(film, 'folk/meetstone.glb', at(76, 118), { scale: 0.3 }),
		thing(film, 'folk/heartstone.glb', at(76, 117.6), { scale: 0.9 }),
		someone(film, 'malcor', at(88, 126), SOUTH + 0.7)
	])
	for (const hidden of [ashka, masked, mask, stone, heart, malcor]) hidden?.fade(-1e6, 0)
	alone(film, water, 26)
	wood(film)

	// three lamps held over the water; it answers
	for (const [i, keeper] of keepers.entries()) lamp(film, 0.3 + i * 0.7, 8.2, keeper, { h: 2, size: 0.55, shine: 0.45, lit: true })
	film.shot(
		0,
		5,
		{ x: water.x, z: water.z - 1.5, h: 1.6, distance: 11, yaw: 20, pitch: 14, lens: 32 },
		{ to: { distance: 8.5, yaw: 12 }, ease: 'steady', aperture: 4 }
	)
	film.at(2.6, () => cut.fx('well-lit', { at: at(76, 114), scale: 0.8 }))
	film.shot(5, 8.2, { on: sylie, h: 2.95, distance: 4, yaw: 176, pitch: 2, lens: 26 }, { to: { distance: 3.5 }, ease: 'steady', aperture: 1.6 })
	sound(film, 6.4, 'time-slows', { volume: 0.6 })

	// that night
	film.flash(8.2, 0.55, 1.2)
	film.set(8.2, () => sylie.fade(8.2, 0))
	sylie.fade(8.15, 1, 0).fade(8.2, 0, 0.02).fade(29.9, 0, 0).fade(29.95, 1, 0.02)
	for (const keeper of keepers) keeper.fade(8.15, 1, 0).fade(8.2, 0, 0.02).fade(29.9, 0, 0).fade(29.95, 1, 0.02)
	film.grade(8.2, { saturation: 0.62, tintAmount: 0.3, contrast: 1.12, vignette: 0.5, exposure: 1.08 }, 0.05)
	film.grade(0, { tint: [0.62, 0.95, 1] })
	// (near to her the picture is darker: her armour is black, and its seams glow)
	for (const [from, until] of [
		[12.6, 15.4],
		[20, 22.6]
	]) {
		film.grade(from, { exposure: 0.85, contrast: 1.25 }, 0.02)
		film.grade(until, { exposure: 1.08, contrast: 1.12 }, 0.02)
	}
	for (const there of [ashka, masked, mask, stone]) there?.fade(8.2, 1, 0.02)
	mask?.lift(8.2, 2.85, 0)
	film.shot(
		8.2,
		12.6,
		{ x: at(76, 117.4).x, z: at(76, 117.4).z, h: 2.1, distance: 10, yaw: 2, pitch: 5, lens: 32 },
		{ to: { distance: 8.4 }, ease: 'steady', aperture: 5 }
	)
	lamp(film, 8.2, 26, at(71, 120), { color: ROSE, h: 2.2, size: 1.5, shine: 0.12 })
	// a bow, not too deep
	masked.play(9, 'Ranged_Magic_Raise', { rate: 0.6, then: 'Idle_A' })
	film.shot(12.6, 15.4, { on: ashka, h: 2.62, distance: 4, yaw: 62, pitch: 0, lens: 24 }, { to: { distance: 3.5 }, ease: 'steady', aperture: 1.6 })

	// he shows her how: the little stone opens, and it is warm
	const opens = 17
	masked.play(opens - 1.1, 'Ranged_Magic_Spellcasting_Long', { then: 'Idle_A' })
	stone?.play(opens, 'Break', { rate: 0.9 })
	heart
		?.fade(opens + 0.4, 1, 0.3)
		.lift(opens + 0.3, 0.6, 0)
		.lift(opens + 2, 1.5, 1.6)
	sound(film, opens, 'stone-breaks', { volume: 0.5 })
	sound(film, opens + 0.5, 'heart-comes-out', { volume: 0.6 })
	film.at(opens + 0.4, () => cut.fx('sunburst', { at: at(76, 117.8), offset: [0, 1, 0], scale: 0.6 }))
	lamp(film, opens + 0.4, 24, at(76, 117.6), { color: '#ffb067', h: 1.5, size: 1.4, shine: 0.1 })
	film.shot(
		15.4,
		20,
		{ x: at(76, 117.8).x, z: at(76, 117.8).z, h: 1.15, distance: 4.2, yaw: 330, pitch: 8, lens: 34 },
		{ to: { distance: 3.7 }, ease: 'steady', aperture: 2.2 }
	)
	film.shot(20, 22.6, { on: ashka, h: 2.5, distance: 3.3, yaw: 66, pitch: 0, lens: 20 }, { to: { distance: 2.9 }, ease: 'steady', aperture: 1.5 })
	ashka.face(23, EAST, 0.5)
	ashka.walk(23, [at(86, 118)], { speed: 2 })
	heart?.shift(22.9, at(77.6, 117.2), 0.7).fade(23, 0, 0.3)

	// alone, he takes it off
	mask?.lift(24.6, 2.85, 0).lift(26, 1.9, 1.2).shift(26, at(74.3, 116.9), 1.2)
	film.shot(22.6, 29.9, { on: masked, h: 3.05, distance: 5, yaw: 262, pitch: 1, lens: 26 }, { to: { distance: 3.8 }, ease: 'steady', aperture: 1.6 })
	sound(film, 26.2, 'sun-goes-out', { volume: 0.4 })
	masked.play(27.4, 'Cheer', { rate: 0.4, then: 'Idle_A' })
	sound(film, 28.1, 'clap', { volume: 0.8 })
	for (const gone of [ashka, masked, mask, stone, heart]) gone?.fade(29.9, 0, 0.02)

	// now
	film.flash(29.9, 0.4, 0.8)
	film.grade(29.9, { saturation: 1.08, tintAmount: 0, contrast: 1.05, vignette: 0.28, exposure: 1 }, 0.05)
	malcor.fade(29.9, 1, 0.02)
	lamp(film, 29.9, 37, at(86.4, 126.6), { color: ROSE, h: 2.4, size: 1.3 })
	film.shot(
		29.9,
		33.6,
		{ x: at(88, 126).x, z: at(88, 126).z, h: 2, distance: 17, yaw: 40, pitch: 2, lens: 24 },
		{ to: { distance: 15.6 }, ease: 'steady', aperture: 4 }
	)
	says(film, 30.4, 'duskregent', 'truth.1', 2.8)
	sylie.face(33.2, at(88, 126), 0.5)
	film.shot(33.6, 37, { on: sylie, h: 2.95, distance: 4, yaw: 236, pitch: 0, lens: 24 }, { to: { distance: 3.5 }, ease: 'steady', aperture: 1.6 })
	says(film, 34, 'palewing', 'truth.2', 2)
	await film.play()
}
