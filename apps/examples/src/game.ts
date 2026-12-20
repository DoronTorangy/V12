/**
 * The game whole: its rules (`src/rules.ts`) and its look (`src/view.ts`), fetched as the page first plays it. What the
 * page, the server and the tests take; a server or a test never fetches the look
 */
import { game } from './rules'

game.view(() => import('./view'))

export { game } from './rules'
export { examples, exampleNamed } from './examples/catalog'
export { ENEMY, PLAYER, UNIT } from './examples/common/units'
