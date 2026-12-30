/**
 * How the prologue is lit, period by period: a warm low sun on the faces of the first spring, the flat cold of the first fight, and at the end a
 * cold day before the two in the mud with the last of the sun behind them. The long shot round the hill has no face near enough for a lamp; what
 * it has is weather before the lens (`CLOSE_BY`), snow, ash or rain that the camera goes through
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Air, dress, type Film, sound } from '../kit'
import { HILL, out, ROUND } from './places'
import { SEASONS } from './seasons'
import { BEGINS_AT, DUEL_BEGINS, FIRST_FIGHT, LONG_SHOT, SNOW_BEGINS, TURNS, UNDER_BEGINS, WIPES } from './times'

/** Metres the long shot goes in toward the hill between two passes of the stone: nearest half way round, and out again behind it */
const GOES_IN = 5.4

/** Where the camera of the long shot is on its round at a second of the film, in degrees as seen from the hill */
export const liesAt = (second: number) => BEGINS_AT + (second - LONG_SHOT) * TURNS
/** How far in from its round it is then */
export function goneIn(second: number): number {
	const year = WIPES.findIndex((wipe, i) => second >= wipe && second < (WIPES[i + 1] ?? 0))
	return year < 0 ? 0 : GOES_IN * Math.sin((Math.PI * (second - WIPES[year])) / (WIPES[year + 1] - WIPES[year])) ** 2
}
/** What it looks at: the hill, moved away from the lens by as much as it has gone in, so that all of the picture comes with it */
export const middleAt = (second: number): Vec2 => out(HILL, liesAt(second), -goneIn(second))

/** What is in the air close by the lens in each year of the long shot */
const CLOSE_BY: readonly (readonly Air[])[] = [['snow', 'snow'], ['ash', 'embers'], ['spray', 'embers'], ['ash']]

/** A stroke of lightning over the autumn night: when it blinks, and how brightly */
const BLINKS = [
	[0, 1],
	[0.06, 0.15],
	[0.13, 0.9],
	[0.21, 0.25],
	[0.3, 0.55],
	[0.5, 0]
] as const
type Rgb = [number, number, number]
const mixed = (from: Rgb, to: Rgb, t: number): Rgb => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as Rgb

function lightning(film: Film, second: number, much: number): void {
	const { night } = SEASONS
	for (const [after, bright] of BLINKS)
		film.set(second + after, () => {
			const lit = bright * much
			film.cut.env.apply(
				{
					sky: mixed(night.sky, [0.5, 0.6, 0.76], lit),
					light: { ...night.light, sun: night.light.sun + 2.4 * lit, sunColor: mixed(night.light.sunColor, [0.92, 0.97, 1], lit) },
					fog: { ...night.fog, color: mixed(night.fog.color, [0.4, 0.5, 0.66], lit) }
				},
				0
			)
		})
	sound(film, second + 0.35, much > 0.7 ? 'duel-thunder-near' : 'duel-thunder-far', { volume: 0.5 + much * 0.35 })
}

export function light(film: Film): void {
	dress(film, { until: FIRST_FIGHT, key: '#ffd7a4', rim: '#ffc98a', much: 0.95, air: 'dust' })
	dress(film, { from: FIRST_FIGHT, until: LONG_SHOT, key: '#e9e2d6', rim: '#d5e4ff', much: 0.95, air: 'dust', handheld: 0.09 })
	dress(film, { from: DUEL_BEGINS, until: SNOW_BEGINS, key: '#b9cbea', rim: '#ffab6a', much: 1.7, rimMuch: 0.6, air: 'ash', handheld: 0.07 })
	dress(film, { from: SNOW_BEGINS, until: UNDER_BEGINS, key: '#cfdcf2', rim: '#e8f0ff', much: 0.5, air: 'snow', handheld: 0.03 })

	// the air of the long shot: a box of it wherever the camera is about to be, there before it comes and gone after it
	const [, ...ends] = [...WIPES, DUEL_BEGINS]
	CLOSE_BY.forEach((airs, year) => {
		for (let at = WIPES[year]; at < Math.min(ends[year], WIPES[3] + 2.4); at += 0.45)
			film.during(Math.max(at - 0.5, WIPES[year] - 0.1), Math.min(at + 0.9, ends[year]), () => {
				const place = out(HILL, liesAt(at) + 7, ROUND - goneIn(at) - 5.5)
				const made = airs.map((air) => film.fx(`film-air-${air}`, { at: place, offset: [0, 0.6, 0], params: { wide: 9 } }))
				return () => made.forEach((each) => each?.stop())
			})
	})
	const night = WIPES[2]
	lightning(film, night + 1.7, 0.6)
	lightning(film, night + 5.2, 1)
	lightning(film, night + 8.1, 0.45)
}
