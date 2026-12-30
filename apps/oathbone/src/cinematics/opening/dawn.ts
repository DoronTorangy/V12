/** The opening's first two parts, shots 1 to 15: dawn over the four countries, and the four courts coming in to the ring (`design/opening.md`) */
import type { Film } from '../kit'
import { type Cast, eyes, RING } from './cast'

export function dawn(film: Film, cast: Cast): void {
	const { orsen, ashka, torrun, malcor } = cast
	film.fade(0, 2.62, 1, 0)
	// 1: the meadow at the ring's edge, the stone small behind
	film.shot(0, 3, { x: 100, z: 82, h: 1.1, distance: 9, yaw: 0, pitch: -2, lens: 30 }, { to: { h: 1.7 }, aperture: 2.8, focus: [-5, 8] })
	// 2 to 5: the four countries and their people (`lands.ts`)
	// 6: down to the stone in its ring, and the four roads to it
	film.shot(27, 33, { ...RING, h: 2, distance: 95, yaw: 200, pitch: 62, lens: 30 }, { to: { distance: 34, yaw: 318, pitch: 24 } })

	// 7: the Brinehold come up their road at the lens
	film.shot(33, 36.5, { x: 84, z: 90.2, h: 1.7, distance: 8.5, yaw: 252, pitch: -3, lens: 30 }, { to: { distance: 8 } })
	// 8: the old king, in passing
	film.shot(
		36.5,
		40,
		{ on: orsen, h: eyes(orsen) - 0.1, distance: 5.5, yaw: 238, pitch: 2, lens: 20 },
		{ aperture: 2.8, ease: 'steady', to: { yaw: 224 } }
	)
	// 9: the Coldforge come down out of the firs, packed by a long lens
	film.shot(40, 43.5, { x: 110.6, z: 116, h: 2.2, distance: 9.8, yaw: 23, pitch: 1, lens: 22 }, { to: { h: 2 } })
	// 10: the forge-queen, the camera backing away before her
	film.shot(
		43.5,
		47,
		{ on: ashka, h: eyes(ashka) - 0.1, distance: 5.5, yaw: 14, pitch: 0, lens: 22 },
		{ aperture: 2.8, to: { yaw: 36 }, ease: 'steady' }
	)
	// 11: the Windhollow cross the frame
	film.shot(47, 50.5, { on: torrun, h: 1.8, distance: 10, yaw: 350, pitch: 2, lens: 34 }, { to: { distance: 9 }, ease: 'steady' })
	// 12: the storm-shepherd looks up
	film.shot(50.5, 55, { on: torrun, h: eyes(torrun), distance: 3.4, yaw: 120, pitch: -14, lens: 30 }, { aperture: 2.8, to: { distance: 3.1 } })
	// 13: the Mothveil pass the lens, shapes against the bright ring
	film.shot(55, 58, { x: 92.2, z: 110.5, h: 2, distance: 8.5, yaw: 160, pitch: -2, lens: 36 })
	// 14: the mask
	film.shot(58, 61, { on: malcor, h: eyes(malcor), distance: 4.2, yaw: 318, pitch: -3, lens: 16 }, { aperture: 2.2, to: { distance: 3.6 } })
	// 15: from among the Brinehold's backs, low, and up until all four hosts are seen round the stone, the kiln mountains behind them
	film.shot(61, 65, { x: 100, z: 99, h: 1.4, distance: 23, yaw: 28, pitch: -1, lens: 34 }, { to: { h: 8, pitch: 13, distance: 30 }, ease: 'soft' })
}
