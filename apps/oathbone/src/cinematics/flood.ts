/**
 * Water let loose in a film: a wall of it going along a way, or the lake it leaves. Only drawn: nobody drowns by it and no
 * house falls. Break those by the same `at`, and carry what floats with `floodHeight`
 *
 * ```ts
 * const goes = (second: number) => 64 * ((second - 20) / 9) ** 1.8 // slow at first, then not slow
 * flood(film, { from: 20, until: 31, path: [{ x: 106, z: 170 }, { x: 107, z: 96 }], width: 120, surface: 4.2, front: 3.4, at: goes })
 * lake(film, { from: 31, until: 44, path, width: 120, surface: 4.2 })
 * ```
 */
import { type FloodLook, reaches, flood as water } from '../look/horizon/flood'
import type { Film } from './kit'

export interface FilmFlood extends FloodLook {
	/** The seconds of the film it is there */
	from: number
	until: number
	/** How far its front has come along its way at a second of the film, in cells */
	at(second: number): number
	/** How much at rest it is at a second, 0..1: it settles, stops rolling and throws no more spray. 0 when left out */
	rest?(second: number): number
	/** The seconds its waves and spray have run at a second of the film: slower than those for slow motion. The film's own when left out */
	clock?(second: number): number
}

function put(film: Film, { from, until, at, rest, clock, ...look }: FilmFlood): void {
	film.flow(from, until, () => {
		// (the tide of the rules, where there is one, is drawn again by its own phase)
		const show = (second: number) =>
			water.lay(look, at(second), rest?.(second) ?? 0, Math.max((at(second + 0.05) - at(second - 0.05)) / 0.1, 0), clock?.(second) ?? second)
		show(film.time)
		return {
			frame: show,
			end: () => {
				if (water.look === look) water.lay()
			}
		}
	})
}

/** A wall of water going along a way, by the film's second */
export const flood = (film: Film, how: FilmFlood): void => put(film, how)

/** The same water come to rest: brown, still, what it took floating on it */
export function lake(film: Film, { from, until, ...look }: Omit<FloodLook, 'front'> & { from: number; until: number }): void {
	const long = look.path.slice(1).reduce((sum, { x, z }, i) => sum + Math.hypot(x - look.path[i].x, z - look.path[i].z), 0)
	put(film, { ...look, mouth: undefined, pours: undefined, front: 0.6, from, until, at: () => long + 60, rest: () => 1 })
}

/** How far a flood's front has to have come (its `at`) to reach a place: its tongues are there sooner than its bays */
export const floodReaches = (look: FloodLook, x: number, z: number): number => reaches(look, x, z)

/** How high the water of the flood there is now stands at a place: for a boat, a roof, whoever swims. Nothing where it has not come */
export const floodHeight = (film: Film, x: number, z: number): number | undefined => water.heightAt(x, z, film.ground(x, z))
