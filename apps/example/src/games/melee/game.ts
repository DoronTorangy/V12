import { createGame } from '@v12-engine/engine'
import { melee } from './index'

/**
 * Melee, whole: its rules, and how it looks (`./view`), fetched as a page first plays it, so that a server and a test
 * take the game without the client
 */
export const meleeGame = createGame(melee).view(() => import('./view').then((module) => module.meleeView))
