/**
 * The duel's two clocks (`design/duel.md`): the fight was made once at its own speed (`fight.json`, the world's seconds), and the film shows it so
 * fast or so slowly. What the score and the shots go by are the film's seconds; what happens to somebody is told by the world's
 */
import type { Film } from '../kit'

/** The film's second at which the fight's clock starts: before it, only rain and the dead */
export const BEGINS = 8

/** Up to a second of the fight, how fast it is shown: a blow that decides something is held, everything between has the weight of large bodies */
const SHOWN: readonly (readonly [until: number, rate: number])[] = [
	[4.72, 1],
	[5.12, 0.15],
	[8.62, 0.9],
	[9.4, 0.42],
	[11.4, 0.85],
	[14.9, 0.72],
	[15.85, 0.95],
	[16.62, 0.34],
	[20.5, 0.92],
	[21, 0.45],
	[21.9, 0.9],
	[22.8, 0.6],
	[25.08, 0.88],
	[25.5, 0.2],
	[26.6, 0.8],
	[32, 0.9],
	[33.1, 0.42],
	[37.3, 0.8],
	[38.22, 0.55],
	[38.46, 0.09],
	[40, 0.85],
	[40.3, 0.28],
	[40.88, 0.85],
	[41.15, 0.2],
	[45.9, 0.95],
	[49.35, 0.88],
	[50.9, 0.75],
	[51.25, 0.35],
	[51.92, 0.9],
	[52.25, 0.25],
	[53.45, 0.88],
	[54.1, 0.3],
	[56.45, 0.9],
	[56.8, 0.13],
	[57.6, 0.85],
	[57.85, 0.28],
	[58.82, 0.88],
	[59.1, 0.16],
	[61.6, 0.72],
	[67.7, 0.86],
	[68.05, 0.18],
	[73.9, 0.92],
	[82, 0.95],
	[99, 0.97]
]

const PAIRS = SHOWN.reduce<[film: number, world: number][]>(
	(pairs, [until, rate]) => {
		const [film, world] = pairs[pairs.length - 1]
		return [...pairs, [film + (until - world) / rate, until]]
	},
	[[BEGINS, 0]]
)

/** Has the film run by them */
export const keepsTime = (film: Film): void => film.sync(...PAIRS)

/** The film cuts to black; the title is thrown in; all is over */
export const BLACK = 141
export const TITLE = 142
export const END = 152
