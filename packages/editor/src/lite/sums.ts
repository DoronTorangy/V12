/**
 * The client's sums the editor reads (`ClientSums` of `sides.ts`): the lite client's (an effect's length, a part's start and life, where a clip hits, an attack's
 * clip fitted about its hit), and an attack's damage point from its clip as `damagePointFromClip` of the client's
 * `attackLooks.ts` sums it (`tests/liteSums.test.ts` holds the two to the same answers)
 */
import type { ModelDef } from '@v12-engine/client'
import type { ClientSums } from '#editor/editor/sides'
import { GROUND_REPEAT, MADE_HERE, SUN_AROUND, SUN_UP } from '#editor/editor/clientValues'
import { fitAboutHit, fxLength, hitAtOf, partLife, partStart } from './client'

/** Seconds of an attack's clip to its hit and after it, at a speed: `damagePointFromClip` of the client's */
export function damagePointFromClip(model: ModelDef, clip: string, length: number, speed = 1): { damagePoint: number; recovery: number; hitAt: number } {
	const hitAt = hitAtOf(model, clip)
	const factor = speed > 0 && Number.isFinite(speed) ? speed : 1
	const seconds = Math.max(length, 0) / factor
	const round = (value: number) => Math.round(value * 1000) / 1000
	return { damagePoint: round(seconds * hitAt), recovery: round(seconds * (1 - hitAt)), hitAt }
}

/** The sums, as the stage of our own gives them to the editor's files */
export const LITE_SUMS: ClientSums = { fxLength, partStart, partLife, hitAtOf, fitAboutHit, damagePointFromClip, MADE_HERE, SUN_AROUND, SUN_UP, GROUND_REPEAT }
