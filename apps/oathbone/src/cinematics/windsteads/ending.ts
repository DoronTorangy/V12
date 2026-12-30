/**
 * The end of mission III, a minute. After the rain somebody comes up through the grass who owns doors. He has brought a mile of coast with him,
 * under his arm, and gives it away with his own hand. The gift is taken; the hand is not
 */
import type { Vec2 } from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../ids'
import { type Actor, blow, scattered } from '../kit'
import { at, blown, close, PARLEY, line, model, someone, sound, staged, thing, towards } from './stage'

/** Where the two of them stand; he comes up through the grass from the south-west */
const TORRUN = at(PARLEY.x + 1.6, PARLEY.z + 1.6)
const ORSEN = at(PARLEY.x - 1.1, PARLEY.z - 1.1)
/** The mark goes into the ground here */
const SET = at(PARLEY.x + 1.9, PARLEY.z - 1.7)

/** The light after rain: low, gold, everything washed */
const AFTER = {
	sky: [0.62, 0.72, 0.86] as [number, number, number],
	light: {
		ambient: 1,
		ambientColor: [0.8, 0.82, 0.92] as [number, number, number],
		ground: [0.58, 0.5, 0.36] as [number, number, number],
		sun: 1.35,
		sunColor: [1, 0.84, 0.58] as [number, number, number],
		sunAround: 235,
		sunUp: 28
	},
	fog: { color: [0.86, 0.82, 0.76] as [number, number, number], start: 40, end: 760 },
	wind: { around: 90, strength: 0.7, gusts: 0.5 },
	weather: { kind: 'rain' as const, amount: 0 }
}

/** Where somebody carries the mark: so far to their left, ahead of them and up. Orsen has it under his arm, both hands on the hammer; Torrun in the free hand */
interface Hold {
	left: number
	ahead: number
	up: number
}
const UNDER_ARM: Hold = { left: 0.74, ahead: 0.34, up: 1.15 }
const IN_HAND: Hold = { left: 0.84, ahead: 0.62, up: 1.3 }

function placeIn(by: Actor, time: number, { left, ahead }: Hold): Vec2 {
	const [{ x, z }, facing] = [by.place(time), by.facing(time)]
	const [sin, cos] = [Math.sin(facing), Math.cos(facing)]
	return { x: x + sin * ahead + cos * left, z: z + cos * ahead - sin * left }
}

/** Carried by somebody, going where they go, from a second of the world to another */
function carried(load: Actor | undefined, by: Actor, from: number, until: number, hold: Hold): void {
	if (!load) return
	load.stand(from, placeIn(by, from, hold), by.facing(from)).lift(from, hold.up, 0)
	for (let time = from + 0.1; time <= until; time += 0.1) load.shift(time, placeIn(by, time, hold), 0.1, 'steady')
}

export const ending = staged(60, { ...PARLEY, radius: 26, cleared: true }, async (film, cut) => {
	const [torrun, ilka, orsen, guards, mark, riders] = await Promise.all([
		someone(film, 'torrun', TORRUN, towards(225)),
		someone(film, 'ilka', at(PARLEY.x + 4.6, PARLEY.z - 0.6), towards(244)),
		someone(film, 'orsen', at(PARLEY.x - 10, PARLEY.z - 12), towards(42)),
		film.crowd(model('shoalguard'), [at(PARLEY.x - 12.6, PARLEY.z - 12.4), at(PARLEY.x - 10.6, PARLEY.z - 14.6)], {
			facing: towards(42),
			owner: ALLY
		}),
		thing(film, 'folk/markstone.glb', at(PARLEY.x - 9, PARLEY.z - 11), { scale: 0.34, owner: ALLY }),
		film.crowd(model('gustcleaver'), scattered(at(PARLEY.x + 9, PARLEY.z + 7), 6, 2.2, 5, 3), { facing: towards(225), owner: PLAYER })
	])
	film.set(0, () => cut.env.apply(AFTER, 0))
	film.fade(0, 1.8, 1, 0)
	blown(film, 0, 60, PARLEY, 14)

	// ---- up from the coast, on foot: that is noticed
	const there = orsen.walk(0.4, [at(PARLEY.x - 5, PARLEY.z - 6), ORSEN], { speed: 1.55 })
	carried(mark, orsen, 0, 24.6, UNDER_ARM)
	guards.forEach((guard, i) => guard.walk(0.7, [at(PARLEY.x - 6.4 + i * 2.4, PARLEY.z - 5 - i * 2)], { speed: 1.5 }))
	film.shot(
		0,
		7.4,
		{ x: PARLEY.x - 5, z: PARLEY.z - 6, h: 2.2, distance: 24, yaw: 210, pitch: 6, lens: 36 },
		{ to: { distance: 17, h: 2 }, ease: 'steady' }
	)
	sound(film, 1.4, 'far-horn', at(30, 34), 0.5)
	film.shot(
		7.4,
		12,
		{ x: PARLEY.x + 0.6, z: PARLEY.z + 0.4, h: 2, distance: 13, yaw: 128, pitch: 4, lens: 34 },
		{ to: { distance: 10.4 }, ease: 'steady' }
	)

	// ---- what he needs
	close(film, 12, 16.4, orsen, { aside: -30, distance: 5.4, h: 2.6 }, { to: { distance: 4.9 } })
	line(film, Math.max(there + 0.6, 12.4), 'tidesworn', 'windsteads.ending.orsen', 3.2)
	close(film, 16.4, 20, torrun, { aside: 34, distance: 3.9 }, { to: { distance: 3.6 } })
	line(film, 17.2, 'stormshepherd', 'windsteads.ending.torrun', 2)
	// ---- what he has
	film.shot(
		20,
		25,
		{ x: PARLEY.x - 0.4, z: PARLEY.z - 0.4, h: 2, distance: 7.2, yaw: 316, pitch: 3, lens: 32 },
		{ to: { distance: 6.2 }, aperture: 2.4, ease: 'steady' }
	)
	line(film, 20.4, 'tidesworn', 'windsteads.ending.coast', 3.6)

	// ---- out of one pair of hands, into the other
	mark?.shift(26, placeIn(torrun, 26, IN_HAND), 1.3, 'soft').lift(26, IN_HAND.up, 1.3)
	sound(film, 26, 'press-stone', PARLEY)
	film.shot(
		25,
		29.4,
		{ x: PARLEY.x + 0.2, z: PARLEY.z + 0.2, h: 1.75, distance: 4.4, yaw: 318, pitch: 5, lens: 30 },
		{ to: { distance: 3.9 }, aperture: 1.7 }
	)
	// (and there it stays, the other hand, a little longer than is comfortable)
	close(film, 29.4, 32.6, ilka, { aside: 28, distance: 4.2 }, { aperture: 1.7 })
	close(film, 32.6, 36, orsen, { aside: -34, distance: 5.2, h: 2.6 }, { to: { distance: 4 } })
	line(film, 33, 'tidesworn', 'windsteads.ending.walk', 2.2)

	// ---- it is set down, and the ground knows at once whose it is
	torrun.walk(35.4, [at(SET.x - 0.2, SET.z + 1.3)], { speed: 1.3 })
	carried(mark, torrun, 29.4, 38, IN_HAND)
	mark?.shift(39.2, SET, 1.1, 'soft').lift(39.2, 0, 1.1, 'in')
	film.at(39.2, () => {
		blow(film, SET, { effects: ['wind-lifts', 'shockwave'], scale: 1.3, sound: 'markstone-held', shake: 0.3, flash: 0.15 })
	})
	film.shot(36, 42.6, { ...SET, h: 1.2, distance: 9.5, yaw: 20, pitch: 9, lens: 36 }, { to: { distance: 11.5, h: 1.6 }, handheld: 0.04 })
	// (he says it to the mountain)
	torrun.face(41.6, at(PARLEY.x + 22, PARLEY.z + 20), 0.8)
	close(film, 42.6, 47.4, torrun, { aside: -26, distance: 4.6 }, { to: { distance: 4 } })
	line(film, 43.2, 'stormshepherd', 'windsteads.ending.beside', 3.2)

	// ---- the same way, with room for a cart between them
	const [north, wide] = [towards(48), 2.6]
	for (const [who, side, late] of [
		[orsen, -1, 0],
		[torrun, 1, 0.3],
		[ilka, 2, 0.9]
	] as const) {
		const aside = { x: Math.cos(north) * wide * side, z: -Math.sin(north) * wide * side }
		who.walk(47.2 + late, [at(PARLEY.x + 5 + aside.x, PARLEY.z + 4.5 + aside.z), at(PARLEY.x + 22 + aside.x, PARLEY.z + 20 + aside.z)], {
			speed: 1.7
		})
	}
	for (const rider of riders) rider.face(48 + rider.seed, towards(48), 0.7).play(50 + rider.seed, 'Cheer', { then: 'Idle_A' })
	film.shot(
		47.4,
		60,
		{ x: PARLEY.x + 6, z: PARLEY.z + 6, h: 2, distance: 13, yaw: 48, pitch: 5, lens: 36 },
		{ to: { x: PARLEY.x + 14, z: PARLEY.z + 13, h: 7, distance: 40, pitch: 10, lens: 42 }, ease: 'steady' }
	)
	sound(film, 50, 'gathers-windhollow', PARLEY, 0.6)
	film.fade(57.4, 60, 0, 1)
})
