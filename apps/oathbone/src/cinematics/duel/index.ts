/** The hill: a duel, a rescue, two armies (`design/duel.md`), played at `/?duel` (`scene.ts`); `/?duel&place` is the hill alone (`trial.ts`) */
import type { Cinematic } from '@v12-engine/client'
import { hill } from './film'
import { kicked, trial } from './trial'

export const DUEL = 'duel.hill'
export const PLACE = 'duel.place'
export const KICKED = 'duel.kicked'

export const duel: Record<string, Cinematic> = { [DUEL]: hill, [PLACE]: trial, [KICKED]: kicked }
