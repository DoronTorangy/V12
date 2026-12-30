/**
 * When the prologue's parts begin, in seconds of the film: said once, so that a part can be made longer without its neighbours being
 * written again. The long shot goes round the hill at one speed; it passes behind the old stone once a round, and each time it does
 * it is another year (`WIPES`)
 */
import { STONE_LIES } from './places'

/** The spring ends and the first fight begins; the long shot begins; the two in the mud; the snow; under the grass; black; the end */
export const FIRST_FIGHT = 40
export const LONG_SHOT = 72.5
export const DUEL_BEGINS = 111.5
export const SNOW_BEGINS = 158.5
export const UNDER_BEGINS = 168.5
export const BLACK = 188.5
export const ENDS = 201.5

/** Seconds the camera takes round the hill, the degrees a second that makes, and where on its round it begins (as a compass has it, seen from the hill) */
export const ROUND_TAKES = 10
export const TURNS = 360 / ROUND_TAKES
export const BEGINS_AT = 150
/** The seconds at which the stone is before the lens: winter, summer, the autumn night, the last years */
export const WIPES = [0, 1, 2, 3].map((round) => LONG_SHOT + (STONE_LIES - BEGINS_AT) / TURNS + round * ROUND_TAKES)

/** Where the world runs slower than the film: a blow on a man who is down already; the last blow of the two in the mud */
export const PACE: [from: number, until: number, rate: number][] = [
	[FIRST_FIGHT + 11.4, FIRST_FIGHT + 13.8, 0.35],
	[DUEL_BEGINS + 21, DUEL_BEGINS + 23.4, 0.3]
]
