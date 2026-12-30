/** The films of mission II, "Lantern Harbor", in the order they are seen */
import type { Cinematic } from '@v12-engine/client'
import { asked } from './harbor/asked'
import { end } from './harbor/end'
import { lit } from './harbor/lit'
import { opening } from './harbor/opening'

export const harbor: Record<string, Cinematic> = {
	'harbor.opening': opening,
	'harbor.asked': asked,
	'harbor.lit': lit,
	'harbor.end': end
}
