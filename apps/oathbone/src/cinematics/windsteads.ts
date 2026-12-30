/** The films of mission III, "What the Wind Owes", in the order they are seen */
import type { Cinematic } from '@v12-engine/client'
import { bram } from './windsteads/bram'
import { ending } from './windsteads/ending'
import { oma } from './windsteads/oma'
import { opening } from './windsteads/opening'
import { storm } from './windsteads/storm'

export const windsteads: Record<string, Cinematic> = {
	'windsteads.opening': opening,
	'windsteads.bram': bram,
	'windsteads.oma': oma,
	'windsteads.storm': storm,
	'windsteads.ending': ending
}
