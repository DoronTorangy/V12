/**
 * The opening, fifty-six seconds: the mountain with a fire in it; four people late at its foot; up at the fire children, who are cold;
 * Ashka gives it the heart. It takes. The snow starts to come down, and somebody among her own claps, once
 */
import type { Cinematic } from '@v12-engine/client'
import { blow, sound, title } from '../kit'
import { along, CAMP, carried, close, filmed, kilnlight, MOUTH, model, says, SHELF, someone, thing } from './stage'
import { ENEMY } from '../../ids'

const NORTH = 0
const SOUTH = Math.PI

export const opening: Cinematic = filmed(
	56,
	[
		{ ...CAMP, radius: 9 },
		{ ...SHELF, radius: 28 }
	],
	async (film) => {
		const { cut } = film
		const [orsen, vaela, torrun, sylie, ashka, listener, guards, heart] = await Promise.all([
			someone(film, 'orsen', { x: CAMP.x, z: CAMP.z }, NORTH),
			someone(film, 'vaela', { x: CAMP.x - 2.6, z: CAMP.z - 0.8 }, NORTH),
			someone(film, 'torrun', { x: CAMP.x + 3.2, z: CAMP.z - 1.2 }, NORTH),
			someone(film, 'sylie', { x: CAMP.x + 5.6, z: CAMP.z - 2.4 }, NORTH),
			someone(film, 'ashka', { x: SHELF.x + 1, z: SHELF.z + 7 }, NORTH),
			film.actor(model('glazewarden'), { at: { x: SHELF.x - 1.7, z: SHELF.z + 8.6 }, facing: NORTH, owner: ENEMY }),
			film.crowd(
				model('shardrunner'),
				[
					{ x: 106, z: 187 },
					{ x: 118.4, z: 186.4 },
					{ x: 104.6, z: 190 },
					{ x: 120, z: 189.4 }
				],
				{ facing: MOUTH, owner: ENEMY }
			),
			thing(film, 'folk/heartstone.glb', SHELF, { scale: 1.9 })
		])

		film.set(0, () => cut.audio.music('mountain-calm', { crossfade: 1 }))
		film.fade(0, 2.5, 1, 0)
		film.grade(0, { saturation: 0.92, contrast: 1.06, vignette: 0.3, bloom: 0.4, grain: 0.08 })
		sound(film, 0.8, 'far-horn', { volume: 0.4 })

		// the whole of it, over the dead village: a black mountain with one red window
		film.shot(0, 9, { x: 112, z: 150, h: 16, distance: 92, yaw: 8, pitch: 9, lens: 38 }, { to: { distance: 74, h: 20, yaw: 2 }, ease: 'steady' })
		title(film, 2.8, 8, { title: 'The Cold Mountain' }, 1.4)

		// four backs before it
		film.shot(
			9,
			15,
			{ x: CAMP.x + 0.8, z: CAMP.z + 1, h: 4.05, distance: 12.6, yaw: 356, pitch: -5, lens: 44 },
			{ to: { distance: 10.5, h: 4.37 }, ease: 'steady', aperture: 4, focus: [0, 1] }
		)
		says(film, 10.6, 'tidesworn', 'opening.orsen', 2.2)
		// she does not look at him
		film.shot(15, 19.4, { on: vaela, h: 2.79, distance: 4.7, yaw: 158, pitch: 1, lens: 26 }, { to: { distance: 4.2 }, aperture: 1.8, handheld: 0.06 })
		orsen.face(15.8, vaela.place(0), 0.8)
		says(film, 15.8, 'krakenbride', 'opening.vaela', 2.4)
		orsen.face(19, NORTH, 0.8)

		// where it is warm
		film.shot(
			19.4,
			25.6,
			{ x: 95.5, z: 190.4, h: 1.3, distance: 8.4, yaw: 330, pitch: 5, lens: 30 },
			{ to: { distance: 7, yaw: 338 }, aperture: 2.2, handheld: 0.05 }
		)
		film.set(19.4, () => cut.audio.volume('ambience', 0.4, 0.6))
		says(film, 20.8, 'hearthmother', 'opening.mother', 2.8)

		// she carries it past them, and in
		const there = ashka.walk(
			24.6,
			[
				{ x: 111, z: 189 },
				{ x: 112, z: 194.4 }
			],
			{ speed: 1.5 }
		)
		carried(heart, ashka, 0, there + 1.4)
		kilnlight(film, 25.4, 1, 0.5, 0.2)
		// (from before her only as far as the first stair: what stands beside it would come between)
		close(film, 25.6, 27.3, ashka, { aside: -24, distance: 6.6, to: 6.2 }, { handheld: 0.08 })
		says(film, 26, 'cinderhart', 'opening.ashka', 2)
		const given = there + 1.6
		ashka.play(there + 0.8, 'Melee_2H_Attack_Slice', { rate: 0.7, then: 'Idle_A' })
		heart
			?.shift(given + 0.9, { x: MOUTH.x, z: MOUTH.z + 1.5 }, 0.9, 'in')
			.lift(given + 0.9, 5.2, 0.9)
			.fade(given + 1, 0, 0.1)
		film.shot(
			27.3,
			34.6,
			{ x: 112, z: 195, h: 1.4, distance: 17, yaw: 346, pitch: 3, lens: 36 },
			{ to: { distance: 11.6, yaw: 353, pitch: 2 }, ease: 'steady' }
		)

		// it takes
		const takes = given + 1
		film.at(takes, () => {
			blow(film, { ...MOUTH, h: 2 }, { effects: ['sunburst', 'explosion', 'embers'], scale: 2.4, sound: 'kiln-stirs', shake: 0.9, flash: 0.35 })
		})
		// (no more than her own colours bear, until the film stands farther off)
		kilnlight(film, takes, 0.5, 0.9, 0.4)
		kilnlight(film, takes + 1.4, 0.9, 1.7, 0.4)
		film.grade(takes, { exposure: 1.03, saturation: 1, tintAmount: 0.06, bloom: 0.5 }, 0.2)
		film.grade(0, { tint: [1, 0.72, 0.5] })
		film.grade(takes + 6, { exposure: 1, saturation: 0.95, tintAmount: 0.06, bloom: 0.45 }, 4)
		for (const [i, guard] of guards.entries()) guard.play(takes + 0.3 + i * 0.25, 'Cheer', { then: 'Idle_A' })

		// the snow lets go of the slope over it
		film.shot(
			takes + 1.4,
			42,
			{ x: 112, z: 186, h: 8, distance: 44, yaw: 330, pitch: 8, lens: 42 },
			{ to: { distance: 50, yaw: 322 }, ease: 'steady' }
		)
		for (const x of [97, 128, 88, 138])
			along(film, takes + 1.8 + (x % 7) * 0.2, 3.4, { x, z: 203 }, { x: x + (x < 112 ? -5 : 5), z: 178 }, 9, 'puff', {
				scale: 3.4,
				wide: 5,
				params: { color: '#f3f5fb' }
			})
		film.at(takes + 2, () => {
			cut.shake(0.8)
			void cut.audio.sound('snow-on-fire')
		})

		// she looks back at what it does. Behind her, somebody is pleased
		ashka.face(41, SOUTH, 1.2)
		listener.stand(40, { x: 109.4, z: 191.4 }, SOUTH - 0.2)
		kilnlight(film, 41.6, 1.7, 0.8, 0.4)
		close(film, 42, 45.4, ashka, { aside: -30, distance: 5 }, { handheld: 0.06 })
		film.shot(45.4, 48.6, { x: 109.4, z: 191.4, h: 1.5, distance: 6.6, yaw: 10, pitch: 1, lens: 28 }, { to: { distance: 5 }, aperture: 1.8 })
		listener.play(46, 'Cheer', { rate: 0.5, then: 'Idle_A' })
		sound(film, 46.6, 'clap')
		film.at(47.4, () => cut.fx('veil-dust', { at: { x: 109.4, z: 191.4 }, offset: [0, 1.5, 0] }))

		// down there they have seen it too; and they go
		close(film, 48.6, 53, orsen, { aside: -20, distance: 4.6, to: 5.4 })
		film.at(48.8, () => cut.shake(0.5))
		sound(film, 50.2, 'hammer-on-anchor')
		orsen.play(49.6, 'Cheer', { rate: 0.8, then: 'Idle_A' })
		for (const [i, each] of [orsen, torrun, vaela, sylie].entries())
			each.walk(51.4 + i * 0.4, [{ x: each.place(0).x, z: each.place(0).z + 5 }], { speed: 1.4 })
		film.shot(53, 56, { x: CAMP.x, z: CAMP.z + 1, distance: 16, yaw: 0, pitch: 34, lens: 34 }, { to: { distance: 32, pitch: 54 } })
		film.grade(56, { vignette: 0, grain: 0, contrast: 1, saturation: 1, bloom: 0, tintAmount: 0 }, 2)
	}
)
