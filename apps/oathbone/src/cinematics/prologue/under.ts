/**
 * Snow on the field, and nobody on it. Then the camera sinks into the grass and goes down through what four hundred years have left
 * under it: the roots, this year's dead with their iron still on them, shields and wheels, the tools of the first of them, and under
 * those only bones, in rows; and under the bones rock, cracked, a red light in the cracks; and in the rock an eye, which opens. Black.
 * It breathes in.
 *
 * The earth is a set: eight pieces of wall that stand on each other (`art/scenery/prologue.py`), out in the fog where no other shot
 * looks, there only for these seconds. The camera goes down along it; the light is the sky's at the top and comes from below at the bottom,
 * where there is more of it (`seasons.ts`, `weather.ts`)
 */
import { GAME_NAME } from '../../name'
import { type Film, title } from '../kit'
import { between, scenery, tells } from './cast'
import { EARTH, heading, HILL, out, TREE } from './places'
import { BLACK, ENDS, SNOW_BEGINS, UNDER_BEGINS } from './times'

/** How many pieces the wall has, how high each is, and how far the camera is from it at the top and at the bottom */
const PIECES = 8
const HIGH = 4.2
const [FROM, NEAR] = [6.4, 3.9]
/** The compass heading the camera looks along at the wall: the pieces face the other way */
const LOOKS = 0
/** How high in the last piece the eye is, and how far its lid goes up (`art/scenery/prologue.py`) */
const EYE_HIGH = 2
const LID_GOES = 0.95
/** The second we are down among the roots, the second the rock begins, when we have stopped before the eye, and when it opens */
export const DEPTHS = { roots: UNDER_BEGINS + 5, rock: BLACK - 8, stops: BLACK - 3.6, opens: BLACK - 2.3 }

export async function under(film: Film): Promise<void> {
	const w = (second: number) => film.world(second)
	const { cut } = film
	const faces = ((LOOKS + 180) * Math.PI) / 180
	const [wall, lid] = await Promise.all([
		Promise.all(Array.from({ length: PIECES }, (_, i) => film.thing(scenery(`earth_${i + 1}`), { at: EARTH, facing: faces }))),
		film.thing(scenery('earth_lid'), { at: EARTH, facing: faces })
	])
	wall.forEach((piece, i) => {
		if (!piece) return
		// (the first is the turf: it stands highest)
		piece.lift(-1e6, (PIECES - 1 - i) * HIGH, 0)
		between(piece, w(UNDER_BEGINS - 0.5), w(ENDS))
	})
	if (lid) {
		between(lid, w(UNDER_BEGINS - 0.5), w(ENDS))
		// it opens as a lizard's does: not fast, and all the way
		lid.lift(w(DEPTHS.opens) + 1.5, LID_GOES, 1.5)
	}
	const top = PIECES * HIGH

	// ---- snow: the hill, the black oak, the old stone, and what is on the field now
	film.shot(
		SNOW_BEGINS,
		SNOW_BEGINS + 5.6,
		{ ...out(HILL, 200, 8), h: 3.2, distance: 38, yaw: 22, pitch: 3, lens: 30 },
		{ to: { distance: 34, yaw: 17 }, ease: 'steady', of: [] }
	)
	// (a blink of dark: how long it has been since, nobody says)
	film.fade(SNOW_BEGINS - 0.6, SNOW_BEGINS - 0.22, 0, 1)
	film.fade(SNOW_BEGINS + 0.05, SNOW_BEGINS + 0.9, 1, 0)
	tells(film, SNOW_BEGINS + 0.8, 'prologue.mother', 4.4)
	// low between the graves; and down, into the grass at the foot of one
	const grave = out(HILL, 196, 21)
	film.shot(
		SNOW_BEGINS + 5.6,
		UNDER_BEGINS,
		{ ...grave, h: 1.1, distance: 6.5, yaw: (heading(grave, TREE) * 180) / Math.PI - 14, pitch: 6, lens: 30 },
		{ to: { h: 0.12, distance: 1.1, pitch: 38 }, ease: 'in', of: [], aperture: 2.8 }
	)
	tells(film, SNOW_BEGINS + 5.6, 'prologue.everyone', 4)
	// (through the turf: a blink of dark, and we are under it)
	film.fade(UNDER_BEGINS - 0.35, UNDER_BEGINS, 0, 1)
	film.fade(UNDER_BEGINS + 0.02, UNDER_BEGINS + 0.7, 1, 0)

	// ---- down: slowly past the roots and the newest dead, then faster, as years go by faster the further off they are
	const down = (h: number, distance = FROM) => ({ ...EARTH, h, distance, yaw: LOOKS, pitch: 0, lens: 34 })
	const [roots, rock, eye] = [top - 5.6, HIGH * 2 + 0.6, EYE_HIGH + 0.1]
	film.shot(UNDER_BEGINS, DEPTHS.roots, down(top - 0.7, FROM - 1.4), { to: { h: roots, distance: FROM }, ease: 'in', of: [], handheld: 0.02 })
	film.shot(DEPTHS.roots, DEPTHS.rock, down(roots), { to: { h: rock }, ease: 'steady', of: [] })
	// a lamp goes down with the lens: the last of the day's cold, and then, from under it, what is not day
	film.flow(UNDER_BEGINS, BLACK, () => {
		const at = (h: number) => ({ ...out(out(EARTH, LOOKS + 180, 1.7), LOOKS + 270, 2.2), y: film.ground(EARTH.x, EARTH.z) + h })
		const cold = film.fx('film-lamp', { at: at(top), params: { much: 0.7, color: '#a9c4f0', range: 7 } })
		const red = film.fx('film-lamp', { at: at(EYE_HIGH), params: { much: 0.65, color: '#ff6a3a', range: 7 } })
		return {
			frame(time) {
				const shot = film.shots.find((each) => time >= each.from && time < each.until)
				if (!shot) return
				const h = film.lensAt(shot, time).eye.y - film.ground(EARTH.x, EARTH.z)
				// (each day further down is fainter: the cold one stays behind, the red one waits below)
				cold?.move({ at: at(Math.max(h + 1.4, top - 9)) })
				red?.move({ at: at(Math.max(Math.min(h - 3, HIGH * 3), EYE_HIGH + 0.4)) })
			},
			end: () => void (cold?.stop(), red?.stop())
		}
	})
	// earth comes loose as the lens goes by, and falls past it
	for (const [at, h] of [
		[UNDER_BEGINS + 1.2, top - 0.6],
		[UNDER_BEGINS + 4, top - 3],
		[DEPTHS.roots + 2.2, top - 7],
		[DEPTHS.roots + 4.8, top - 14],
		[DEPTHS.rock + 1.2, HIGH * 2],
		[DEPTHS.opens + 0.5, EYE_HIGH + 2.2]
	] as const)
		film.at(at, () => {
			film.fx('dust', { at: out(EARTH, LOOKS + 180, 1), offset: [0, h, 0], scale: 0.5 })
			film.fx('film-air-dust', { at: out(EARTH, LOOKS + 180, 2.4), offset: [0, h - 2, 0], params: { wide: 5 } })
			void cut.audio.sound('duel-slide', { volume: 0.25 })
		})
	film.at(DEPTHS.opens + 0.4, () => cut.shake(0.18))
	// the rock under all of it, the light in its cracks; and here it stops, before something that is shut
	film.shot(DEPTHS.rock, DEPTHS.stops, down(rock), { to: { h: eye, distance: NEAR + 0.5 }, ease: 'out', of: [] })
	// it is not shut any more
	film.shot(DEPTHS.stops, BLACK, down(eye, NEAR + 0.5), { to: { distance: NEAR }, ease: 'steady', of: [], handheld: 0.015 })
	// (black at once, as an eye shuts that has been looked into)
	film.fade(BLACK - 0.08, BLACK, 0, 1)

	// ---- black. It breathes in
	film.shot(BLACK, ENDS, down(eye, NEAR), { of: [] })
	film.fade(BLACK, BLACK + 7.4, 1, 1)
	tells(film, BLACK + 3.6, 'prologue.counting', 3.6)
	title(film, BLACK + 7.6, ENDS - 0.6, { title: GAME_NAME }, 1.6)
	film.fade(ENDS - 0.5, ENDS, 1, 1)
}
