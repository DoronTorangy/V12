/** The films of chapter 4, "The Black Accord", in the order they are seen: the offer, the empty stand, what burns in the furnaces */
import type { Cinematic } from '@v12-engine/client'
import { chapel } from './gallowmere/chapel'
import { furnaces } from './gallowmere/furnaces'
import { offer } from './gallowmere/offer'

export const gallowmere: Record<string, Cinematic> = {
	'gallowmere.offer': offer,
	'gallowmere.chapel': chapel,
	'gallowmere.furnaces': furnaces
}
