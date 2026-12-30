/**
 * What is in the air round the iron name: the blood that is thrown on it and what comes off it, the drops that gather at its lower edges and
 * fall, the sparks where its chains bite, rain and embers. Each is where a sum says it is at a second (none is moved on from frame to frame),
 * so all of it can be sought, held still and slowed
 */
import type { Hanging, Snap } from '../../kit/chains'
import { chance, clamp, mix } from '../../kit/sums'
import made from '../ironname.json'
import { MIDDLE } from './hung'

type Point = [number, number, number]

/** Copies of a kind, written afresh each frame: `put` the next one's floats */
export interface Pen {
	put(...floats: number[]): void
}

/** Where the blood comes from, and how fast it crosses the word: as `art/ironname/stains.py` has it */
const [FROM_X, FROM_Y, SPEED] = [-8.2, -0.75, 40]
const G = 9.8

/** A string of blood thrown: when, from where, how fast, how soon the air stops it, how thick, how long (in seconds of its way), how it is drawn in */
interface Thrown {
	born: number
	from: Point
	way: Point
	drag: number
	thick: number
	lag: number
	beads: number
	seed: number
	lives: number
}

/** A bell about 0, from two chances */
const bell = (n: number) => Math.sqrt(-2 * Math.log(1 - chance(n) * 0.999)) * Math.cos(2 * Math.PI * chance(n + 0.5))

function splash(): Thrown[] {
	const all: Thrown[] = []
	// what flies past before the word: thrown in a fan from the left, slowed by the air, hanging, falling
	for (let i = 0; i < 420; i++) {
		const c = (k: number) => chance(i * 13 + k + 1000)
		const fast = mix(17, 46, c(1) ** 0.8)
		const up = 0.12 + bell(i * 3 + 5000) * 0.17
		const near = -c(2) * 5.5 - 0.6
		all.push({
			born: -0.09 + c(3) ** 1.6 * 0.13,
			from: [FROM_X - 1.6, FROM_Y + bell(i * 3 + 6000) * 0.4, -0.35],
			way: [Math.cos(up) * fast, Math.sin(up) * fast, near],
			drag: mix(1.5, 4.6, c(4)),
			thick: 0.006 + 0.066 * c(5) ** 3.6,
			lag: mix(0.012, 0.085, c(6) ** 1.6),
			beads: c(7),
			seed: c(8),
			lives: 2.2
		})
	}
	// what comes off it where it strikes: out towards the lens and up, in strings
	for (let i = 0; i < 380; i++) {
		const c = (k: number) => chance(i * 17 + k + 19000)
		const x = -5.7 + 8.6 * c(1) ** 1.35
		const y = -0.75 + 1.6 * c(2)
		const hard = mix(1.4, 7.5, c(3) ** 1.7)
		all.push({
			born: Math.hypot(x - FROM_X, y - FROM_Y) / SPEED - 0.045 + c(4) * 0.03,
			from: [x, y, -0.22],
			way: [hard * (0.35 + 1.0 * c(5)), hard * (c(6) * 1.15 - 0.15), -hard * (0.25 + 0.75 * c(7))],
			drag: mix(0.7, 2, c(8)),
			thick: 0.007 + 0.04 * c(9) ** 3,
			lag: mix(0.02, 0.1, c(10)),
			beads: 0.3 + 0.7 * c(11),
			seed: c(12),
			lives: 2.4
		})
	}
	return all
}

const SPLASH = splash()
/** Copies of blood there can be at once */
export const MOST_BLOOD = SPLASH.length + made.drips.length * 5

/** Where a thrown string's point is, so long after it was thrown */
function flown({ from, way, drag }: Thrown, since: number): Point {
	const s = Math.max(since, 0)
	const gone = (1 - Math.exp(-drag * s)) / drag
	return [from[0] + way[0] * gone, from[1] + way[1] * gone - (G * s * s) / 2 / (1 + drag * s * 0.35), from[2] + way[2] * gone]
}

/** The blood in the air at a second since it came, about the word's place */
export function bloodInAir(pen: Pen, second: number, [ox, oy, oz]: Point): void {
	for (const each of SPLASH) {
		const since = second - each.born
		if (since < 0 || since > each.lives) continue
		const [head, middle, tail] = [flown(each, since), flown(each, since - each.lag * 0.5), flown(each, since - each.lag)]
		if (head[1] < -9) continue
		// (a string wavers as it flies, and is drawn in to beads)
		const waver = Math.min(since, 0.5) * 0.35 * Math.min(each.lag * 14, 1)
		middle[1] += (each.seed - 0.5) * waver
		middle[2] += (chance(each.seed * 991) - 0.5) * waver
		pen.put(
			head[0] + ox,
			head[1] + oy,
			head[2] + oz,
			each.thick,
			middle[0] + ox,
			middle[1] + oy,
			middle[2] + oz,
			clamp(each.beads * (0.35 + since * 1.6)),
			tail[0] + ox,
			tail[1] + oy,
			tail[2] + oz,
			each.seed
		)
	}
}

/** The seconds a drop lets go of each place the blood leaves by, one after another, slower and slower */
const FALLS = made.drips.map(([, , first, much], i) => {
	const seconds = [first + 0.12 + chance(i * 7 + 1) * 0.35]
	const every = clamp((0.3 + 0.55 * chance(i * 7 + 2)) * (0.11 / much), 0.24, 1.6)
	while (seconds[seconds.length - 1] < 12)
		seconds.push(seconds[seconds.length - 1] + every * (1 + 0.2 * seconds.length) * mix(0.75, 1.25, chance(i * 31 + seconds.length)))
	return seconds
})

/** The drops at a second since the blood came: one growing at each place, and those that have let go. `came`: the world's second it came */
export function drips(pen: Pen, second: number, came: number, hung: Hanging, [ox, oy, oz]: Point): void {
	const m = new Float32Array(16)
	const lip = (i: number, at: number): Point => {
		hung.body(at, m)
		const [x, y] = made.drips[i]
		const z = -0.04 - MIDDLE
		return [0, 1, 2].map((k) => m[k] * x + m[4 + k] * (y + 0.012) + m[8 + k] * z + m[12 + k]) as Point
	}
	FALLS.forEach((falls, i) => {
		const [, , first, much] = made.drips[i]
		if (second < first) return
		const fat = clamp(0.012 + much * 0.075, 0.015, 0.028)
		const next = falls.findIndex((each) => each > second)
		const [x, y, z] = lip(i, came + second)
		const grown = clamp((second - (next ? falls[next - 1] : first)) / (falls[next] - (next ? falls[next - 1] : first)))
		const size = fat * (0.35 + 0.65 * grown ** 0.6)
		const hangs = size * 0.6 + 0.1 * grown ** 4
		pen.put(x + ox, y + oy - hangs, z + oz, size, x + ox, y + oy - hangs * 0.4, z + oz, 0, x + ox, y + oy + 0.02, z + oz, chance(i))
		for (let k = Math.max(next - 4, 0); k < next; k++) {
			const since = second - falls[k]
			const down = (G * since * since) / 2 + 0.11
			if (down > 7) continue
			const [fx, fy, fz] = lip(i, came + falls[k])
			// (it draws a thread after it as it lets go)
			const thread = Math.min(down * 0.55, 0.16) * Math.exp(-since * 3) + since * 0.16
			pen.put(
				fx + ox,
				fy + oy - down,
				fz + oz,
				fat,
				fx + ox,
				fy + oy - down + thread * 0.5,
				fz + oz,
				0.25,
				fx + ox,
				fy + oy - down + thread,
				fz + oz,
				chance(i * 5 + k)
			)
		}
	})
}

/** Copies of streaks there can be at once */
export const MOST_STREAKS = 1900

/** Sparks where chains bite, at a second of the hanging */
export function sparks(pen: Pen, second: number, snaps: readonly Snap[], [ox, oy, oz]: Point): void {
	snaps.forEach(({ at, place, hard }, n) => {
		const since = second - at
		if (since < 0 || since > 1.5 || hard < 1.4) return
		const [x, y, z] = [place[0] + ox, place[1] + oy, place[2] + oz]
		if (since < 0.16) {
			const left = 1 - since / 0.16
			const wide = (0.8 + Math.min(hard, 20) * 0.11) * (0.6 + 0.4 * left)
			pen.put(x, y, z - 0.35, wide, x, y, z - 0.35, 0.75 * left, 6, 3.1, 1.2, 0)
		}
		const count = Math.min(26 + hard * 7, 170)
		for (let i = 0; i < count; i++) {
			const c = (k: number) => chance(n * 7001 + i * 11 + k)
			const lives = 0.22 + 1.1 * c(1) ** 2.4
			if (since > lives) continue
			const fast = (2 + 13 * c(2) ** 1.7) * Math.min(0.6 + hard * 0.035, 1.25)
			const [round, up] = [c(3) * 2 * Math.PI, c(4) * 1.9 - 0.75]
			const flat = Math.sqrt(Math.max(1 - up * up * 0.6, 0.1))
			const spark: Pick<Thrown, 'from' | 'way' | 'drag'> = {
				from: [x, y, z - 0.1],
				way: [Math.cos(round) * flat * fast, up * fast, (Math.sin(round) * flat - 0.35) * fast],
				drag: 1.7 + 2 * c(5)
			}
			const [a, b] = [flown(spark as Thrown, since), flown(spark as Thrown, since - 0.022)]
			const heat = 1 - since / lives
			pen.put(...a, 0.014 + 0.018 * c(6), ...b, clamp(heat * 2.2) * 0.95, 9 * heat + 1.2, 4.6 * heat * heat + 0.25, 1.9 * heat ** 3 + 0.03, 0)
		}
	})
}

/** Rain through the cold light behind, at a second */
export function rain(pen: Pen, second: number, [ox, oy, oz]: Point, much: number): void {
	for (let i = 0; i < 620; i++) {
		const c = (k: number) => chance(i * 5 + k + 300)
		const z = -5.5 + 19 * c(1)
		const fast = 15 + 5 * c(2)
		const y = 8 - ((c(3) * 17 + second * fast) % 17)
		const x = -15 + 30 * c(4) - y * 0.16
		// brightest where it falls through the light
		const lit = Math.exp(-(((x + 6 + z * 0.1) / 6.5) ** 2)) * 0.9 + 0.16
		const long = 0.45 + 0.25 * c(5)
		pen.put(x + ox, y + oy, z + oz, 0.013 + 0.01 * c(6), x + ox - long * 0.16, y + oy + long, z + oz, 0.2 * lit * much, 0.75, 1.0, 1.4, 0)
	}
}

/** Embers going up from under it */
export function embers(pen: Pen, second: number, [ox, oy, oz]: Point, much: number): void {
	for (let i = 0; i < 90; i++) {
		const c = (k: number) => chance(i * 9 + k + 70)
		const lives = 4.5 + 4 * c(1)
		const at = (c(2) * lives + second) % lives
		const share = at / lives
		const sway = (s: number) => Math.sin(s * (0.9 + c(5)) + i) * 0.5 + Math.sin(s * (2.3 + c(6)) + i * 2) * 0.16
		const place = (s: number): Point => [
			-9.5 + 19 * c(3) + sway(s) + s * 0.35 + ox,
			-5.8 + s * (0.9 + 1.0 * c(7)) + oy,
			-3.5 + 9 * c(4) + sway(s + 3) * 0.6 + oz
		]
		const flicker = 0.55 + 0.45 * Math.sin(second * (7 + 9 * c(8)) + i * 3)
		const left = Math.sin(Math.PI * share) * flicker * much
		pen.put(...place(at), 0.018 + 0.026 * c(9) ** 2, ...place(at - 0.035), 0.9 * left, 3.6, 1.05, 0.16, 0)
	}
}
