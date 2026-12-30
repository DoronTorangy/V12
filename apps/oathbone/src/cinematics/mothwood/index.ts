/** The cinematics of mission IV, "The House of Moths", by the ids its rules play them by */
import type { Cinematic } from '@v12-engine/client'
import { across } from './across'
import { end } from './end'
import { opening } from './opening'
import { truth } from './truth'

export const mothwood: Record<string, Cinematic> = {
	'mothwood.opening': opening,
	'mothwood.across': across,
	'mothwood.truth': truth,
	'mothwood.end': end
}
