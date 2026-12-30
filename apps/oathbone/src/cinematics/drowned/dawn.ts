/**
 * The opening of the mission: days after the breaking, a camp under a wreck. Quiet, small and wet. The lamp on the tortoise's back, a handful round
 * a fire that will not burn, a milestone that stood in a field at midnight. Orsen says there is time; the tortoise has got up and gone already
 */
import { at, backToPlay, EXPOSURE, guards, line, orsenAt, pellAt, sound, staged, tortoise, towards } from './stage'

const FIRE = at(48.5, 143.5)
const MARKER = at(39.6, 135.4)

export const dawn = staged(47, { ...FIRE, radius: 16 }, async (film, cut) => {
	const [patience, orsen, pell, band] = await Promise.all([
		tortoise(film, at(53.2, 141), towards(200)),
		orsenAt(film, at(46.2, 140.4), towards(250)),
		pellAt(film, at(41.6, 135.2), towards(262)),
		guards(film, [at(46.6, 145), at(48.2, 146), at(50.4, 145.2), at(50.6, 142.4)], FIRE)
	])

	film.grade(0, { saturation: 0.72, exposure: 1.2, contrast: 1.06, vignette: 0.35, grain: 0.05, tint: [0.82, 0.95, 1], tintAmount: 0.25 })
	film.grade(47, { saturation: 1, exposure: EXPOSURE, contrast: 1, vignette: 0, grain: 0, tintAmount: 0 }, 6)
	film.fade(0, 4.5, 1, 0)

	// a lamp in the rain, and what carries it
	film.shot(
		0,
		9.5,
		{ on: patience, h: 3.35, distance: 3.8, yaw: 32, pitch: 2, lens: 30 },
		{ to: { h: 1.7, distance: 8.5, yaw: 24, pitch: 5 }, aperture: 2.2, ease: 'soft' }
	)
	// the camp, under the ribs of a ship
	film.shot(9.5, 17, { x: 47, z: 143.5, h: 1.6, distance: 19, yaw: 48, pitch: 7, lens: 32 }, { to: { distance: 15.5, yaw: 40 } })
	sound(film, 10, 'bell', at(30, 120), 0.25)
	// the milestone, with the sea about it, and Pell, who has been counting
	film.shot(
		17,
		24.5,
		{ ...MARKER, h: 0.9, distance: 6.5, yaw: 232, pitch: 7, lens: 34 },
		{ to: { distance: 5.2, yaw: 240 }, handheld: 0.06, aperture: 4 }
	)
	line(film, 19, 'pell', 'drowned.dawn.pell', 4)
	pell.face(24.8, at(46, 140.4), 0.8)
	const back = pell.walk(25, [at(44.4, 139)])
	pell.face(back + 0.4, at(46.2, 140.4), 0.4)
	// Orsen, looking at it
	film.shot(24.5, 32.5, { on: orsen, h: 2.4, distance: 3.4, yaw: 62, pitch: 1, lens: 32 }, { to: { distance: 3.1 }, aperture: 1.8, handheld: 0.05 })
	line(film, 28.6, 'tidesworn', 'drowned.dawn.orsen', 3)
	// she does not think so
	const up = patience.walk(31.5, [at(51.4, 139.2), at(50, 137)], { speed: 0.85 })
	sound(film, 33, 'foot-giant', at(52, 140), 0.6)
	sound(film, 34.3, 'foot-giant', at(52, 140), 0.6)
	film.shot(
		32.5,
		39,
		{ x: 49, z: 141, h: 1.5, distance: 11, yaw: 168, pitch: 9, lens: 34 },
		{ to: { distance: 9.5, x: 49.6, z: 139.6 }, handheld: 0.06 }
	)
	for (const guard of band) guard.face(35 + guard.seed * 1.2, at(50.5, 138), 0.7)
	orsen.face(36.2, at(50.5, 138), 0.8)
	const gone = orsen.walk(37.4, [at(45.5, 139)])
	orsen.face(gone + 0.6, towards(180), 0.6)
	patience.face(up + 0.5, towards(180), 0.8)
	band.forEach((guard, i) => guard.walk(37 + guard.seed, [at(43.5 + (i % 3) * 2.2, 141.4 + Math.floor(i / 3) * 1.8)]))
	film.at(33, () => cut.audio.sound('hero-brinehold', { volume: 0.3 }))
	backToPlay(film, 39, at(45.5, 137))
})
