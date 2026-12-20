/**
 * The game whole: its rules (`src/rules.ts`) and its look (`src/view.ts`), fetched as the page first plays it. What the
 * page, the server and the tests take; a server or a test never fetches the look
 */
import { game } from './rules'

// @if !desktop
game.view(() => import('./view'))
// @end
// @if desktop
// its look with what the desktop app adds to it: a Windowed setting, Quit on the pause menu
game.view(() => Promise.all([import('./view'), import('./desktop')]).then(([{ view }, { desktopView }]) => desktopView(view)))
// @end

export { game } from './rules'
export { examples, exampleNamed } from './examples/catalog'
export { ENEMY, PLAYER, UNIT } from './examples/common/units'
