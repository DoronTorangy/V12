import { registerGame, registerMod } from '@v12-engine/client'
import { goldRush } from '#example/games/goldRush/index'
import { sandboxTools } from './sandboxCommands'
import { lanes } from './lanes'
import { meleeLoaded } from './melee'

/**
 * The games this page has, registered here as it is imported, and the mods a game of this page may have been played
 * with. What comes from elsewhere and names its game, a server's game or a save, finds it by its id (`gameById`,
 * `knownRules`)
 */
export const pageGames = [meleeLoaded, lanes]

for (const game of pageGames) registerGame(game)
for (const mod of [goldRush, sandboxTools]) registerMod(mod)
