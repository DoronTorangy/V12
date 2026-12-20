/** The game whole: its rules (`./rules.ts`) and its look (`./view.ts`), fetched as the page first plays it */
import { game } from './rules'

game.view(() => import('./view'))

export { game, PLACES, TARGETS, UNIT, type Unit, YOU } from './rules'
