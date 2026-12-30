/** The films of chapter 2, "The Uncharted Wood", in the order they are seen: nine days, the street in the trees, out of the smoke */
import type { Cinematic } from '@v12-engine/client'
import { nineDays } from './wood/nine-days'
import { smoke } from './wood/smoke'
import { turn } from './wood/turn'

export const wood: Record<string, Cinematic> = {
	'wood.nine': nineDays,
	'wood.turn': turn,
	'wood.smoke': smoke
}
