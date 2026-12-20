/**
 * The page's worker that makes the random map's preview with the game's generator (`generator` in `src/rules.ts`), so
 * the menu goes on while it is made. Given to the app in `main.ts` (`generatorWorker`)
 */
// the game's rules alone (`src/rules.ts`, the game with no look given yet): nothing of the client is in the worker
import { serveMapGenerator } from '@v12-engine/engine'
import { game } from './rules'

serveMapGenerator(game)
