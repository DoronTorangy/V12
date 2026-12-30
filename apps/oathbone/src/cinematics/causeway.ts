/** The films of chapter 1, "The Endless War", in the order they are seen: the wall, the door, the wheel */
import type { Cinematic } from '@v12-engine/client'
import { door } from './causeway/door'
import { wall } from './causeway/wall'
import { wheel } from './causeway/wheel'

export const causeway: Record<string, Cinematic> = {
	'causeway.wall': wall,
	'causeway.door': door,
	'causeway.wheel': wheel
}
