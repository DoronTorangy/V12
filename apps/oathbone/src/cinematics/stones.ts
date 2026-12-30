/** The films of chapter 3, "The Dead Get Up", in the order they are seen: who comes, the silence, Kell */
import type { Cinematic } from '@v12-engine/client'
import { armies } from './stones/armies'
import { kell } from './stones/kell'
import { silence } from './stones/silence'

export const stones: Record<string, Cinematic> = {
	'stones.armies': armies,
	'stones.silence': silence,
	'stones.kell': kell
}
