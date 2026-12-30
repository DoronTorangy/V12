/** The films of mission I, "The Drowned Road", in the order they are seen: a file each for the camp, the road and the gate */
import type { Cinematic } from '@v12-engine/client'
import { dawn } from './drowned/dawn'
import { fusewick, gate, lamp, wall } from './drowned/gate'
import { bell, harrow, kings } from './drowned/road'

export const drowned: Record<string, Cinematic> = {
	'drowned.dawn': dawn,
	'drowned.bell': bell,
	'drowned.kings': kings,
	'drowned.harrow': harrow,
	'drowned.fusewick': fusewick,
	'drowned.wall': wall,
	'drowned.gate': gate,
	'drowned.lamp': lamp
}
