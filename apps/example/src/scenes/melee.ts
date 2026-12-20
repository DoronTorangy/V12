import { loadedGame } from '@v12-engine/client'
import { meleeGame } from '#example/games/melee/game'
import { meleeView } from '#example/games/melee/view/index'

/**
 * Melee with its view in hand (`LoadedGame`), for the scenes of the example that are made at once with it (the map
 * editor's, the intro's, the random map's) and for the page's list of games
 */
export const meleeLoaded = loadedGame(meleeGame.toRules(), meleeView)
