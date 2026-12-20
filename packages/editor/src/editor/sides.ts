/**
 * The client's sums the editor reads (`ClientSums`: an effect's length, where a clip hits…) and a few of its values
 * (a mark, the sun's place, a ground's repeat): the lite client's (`lite/sums.ts`), or what a test sets in their place
 * (`useSums`). A panel reads them here (`clientSums()`)
 */
import { LITE_SUMS } from '#editor/lite/sums'
import type * as Values from './clientValues'
import type * as Sums from '#editor/lite/sums'
import type * as Lite from '#editor/lite/client'

/**
 * The sums of the client's (and a few of its values) the editor reads
 *
 * @beta
 */
export interface ClientSums {
	/** How long an effect lasts by itself, in seconds: its `length`, or its parts' that end */
	fxLength: typeof Lite.fxLength
	/** Seconds into an effect a part starts: its `at`, after the mark it waits for */
	partStart: typeof Lite.partStart
	/** Seconds a part of an effect lasts */
	partLife: typeof Lite.partLife
	/** Where the blow lands in a clip, as a share of it: its `hit` mark, else two fifths in */
	hitAtOf: typeof Lite.hitAtOf
	/** A clip timed about its blow: the speed of the part before it and after it, and the seconds to the blow and the end */
	fitAboutHit: typeof Lite.fitAboutHit
	/** Seconds of an attack's clip to its hit and after it, at a speed */
	damagePointFromClip: typeof Sums.damagePointFromClip
	/** What marks a level of detail made in the page (`MADE_HERE`) */
	MADE_HERE: typeof Values.MADE_HERE
	/** The sun's turn about the map where the map does not say (`SUN_AROUND`) */
	SUN_AROUND: typeof Values.SUN_AROUND
	/** The sun's height where the map does not say (`SUN_UP`) */
	SUN_UP: typeof Values.SUN_UP
	/** Times a ground's picture repeats across a cell (`GROUND_REPEAT`) */
	GROUND_REPEAT: typeof Values.GROUND_REPEAT
}

let sums: ClientSums | undefined

/** The sums the editor reads from now on, in the place of the lite client's (a test's) */
export function useSums(given: ClientSums): void {
	sums = given
}

/**
 * The client's sums the editor reads
 *
 * @beta
 */
export function clientSums(): ClientSums {
	return (sums ??= LITE_SUMS)
}

const sumsOf = clientSums

/** How long an effect plays (`fxLength` of the client's) */
export const fxLength: ClientSums['fxLength'] = (...args) => sumsOf().fxLength(...args)
/** When a part of an effect starts (`partStart` of the client's) */
export const partStart: ClientSums['partStart'] = (...args) => sumsOf().partStart(...args)
/** How long a part of an effect lasts (`partLife` of the client's) */
export const partLife: ClientSums['partLife'] = (...args) => sumsOf().partLife(...args)
/** Where in a clip an attack hits (`hitAtOf` of the client's) */
export const hitAtOf: ClientSums['hitAtOf'] = (...args) => sumsOf().hitAtOf(...args)
/** How an attack's clip is fitted about its hit (`fitAboutHit` of the client's) */
export const fitAboutHit: ClientSums['fitAboutHit'] = (...args) => sumsOf().fitAboutHit(...args)
/** An attack's damage point and recovery from its clip (`damagePointFromClip` of the client's) */
export const damagePointFromClip: ClientSums['damagePointFromClip'] = (...args) => sumsOf().damagePointFromClip(...args)
