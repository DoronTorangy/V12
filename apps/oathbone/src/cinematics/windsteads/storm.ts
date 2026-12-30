/** The fourth stone, fifteen seconds: what has been gathering all day comes down. By the giant's stone, where one sees furthest */
import type { MapEnvironment } from '@v12-engine/engine'
import { at, blown, close, GIANT, line, someone, sound, staged, towards } from './stage'
import { blow } from '../kit'

/** The dark before it: a lid of slate with a slot of yellow under it, and a wind that lays the grass down */
const LID: Partial<MapEnvironment> = {
	sky: [0.2, 0.25, 0.35],
	light: {
		ambient: 0.84,
		ambientColor: [0.62, 0.7, 0.95],
		ground: [0.4, 0.38, 0.36],
		sun: 0.62,
		sunColor: [1, 0.82, 0.55],
		sunAround: 215,
		sunUp: 30
	},
	fog: { color: [0.36, 0.41, 0.5], start: 24, end: 420 },
	wind: { around: 90, strength: 2.4, gusts: 0.7 },
	horizon: {
		sky: { high: [0.07, 0.1, 0.18], low: [0.4, 0.42, 0.44], glow: [0.95, 0.76, 0.42] },
		clouds: { cover: 0.94, lit: [0.42, 0.44, 0.52], shade: [0.09, 0.11, 0.18] },
		land: 'grassland'
	}
}
/** And the rain, across the field rather than down on it */
const DOWNPOUR: Partial<MapEnvironment> = {
	weather: { kind: 'rain', amount: 1, size: 1.7, speed: 1.3, opacity: 0.75, splashes: 1, direction: { around: 90, tilt: 42 } }
}

export const storm = staged(15, { ...GIANT, radius: 16 }, async (film, cut) => {
	const [torrun, ilka] = await Promise.all([
		someone(film, 'torrun', at(GIANT.x - 6.8, GIANT.z - 3.6), towards(60)),
		someone(film, 'ilka', at(GIANT.x - 3.4, GIANT.z - 5.4), towards(70))
	])
	film.set(0, () => cut.env.apply(LID, 0))
	film.set(2.2, () => cut.env.apply(DOWNPOUR, 2))
	blown(film, 0, 15, at(GIANT.x - 4, GIANT.z - 4), 10)
	const strikes = (time: number, dx: number, dz: number, scale: number) => {
		const place = at(GIANT.x + dx, GIANT.z + dz)
		film.at(time, () => blow(film, place, { effects: ['skybreak', 'lightning'], scale, sound: 'skybreak', shake: 0.35 }))
		// (a bolt comes down the same way three times before the eye has the first, and the sky lights up after it)
		for (const again of [0.12, 0.3]) film.at(time + again, () => blow(film, place, { effects: ['lightning'], scale }))
		film.flash(time + 0.34, 0.2, 0.3)
	}
	// ---- one, a long way off, and she counts
	film.shot(0, 4, { x: GIANT.x, z: GIANT.z, h: 5, distance: 24, yaw: 60, pitch: -4, lens: 46 }, { to: { distance: 19, h: 4 }, ease: 'steady' })
	strikes(1.6, 24, 16, 2)
	sound(film, 2.4, 'tempest', undefined, 0.5)
	close(film, 4, 7, ilka, { aside: 28, distance: 4.4 }, { to: { distance: 4 } })
	line(film, 4.4, 'skyquiver', 'windsteads.storm.ilka', 2.2)
	close(film, 7, 11, torrun, { aside: -26, distance: 4.4 }, { to: { distance: 3.7 } })
	line(film, 7.4, 'stormshepherd', 'windsteads.storm.torrun', 3.2)
	// (behind the camera: what he looks at lights his face)
	strikes(9.1, 4.6, 3.2, 1)

	// ---- what it owes
	torrun.play(10.8, 'Ultimate', { then: 'Idle_A' })
	film.shot(11, 15, { x: GIANT.x, z: GIANT.z, h: 3, distance: 20, yaw: 50, pitch: 12, lens: 44 }, { to: { distance: 34, pitch: 30 } })
	strikes(11.8, 10, 5, 1.4)
	strikes(12.5, -3, 15, 1.5)
	strikes(13.3, 13, 14, 1.7)
	film.at(12, () => cut.fx('wind-lifts', { at: at(GIANT.x - 6.8, GIANT.z - 3.6), scale: 1.6 }))
})
