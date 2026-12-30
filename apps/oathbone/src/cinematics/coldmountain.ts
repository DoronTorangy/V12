/** The cinematics of mission V, "The Cold Mountain": each in a file of its own */
import type { Cinematic } from '@v12-engine/client'
import { ending } from './coldmountain/ending'
import { gate } from './coldmountain/gate'
import { mask } from './coldmountain/mask'
import { opening } from './coldmountain/opening'

export const coldmountain: Record<string, Cinematic> = {
	'coldmountain.opening': opening,
	'coldmountain.gate': gate,
	'coldmountain.mask': mask,
	'coldmountain.ending': ending
}
