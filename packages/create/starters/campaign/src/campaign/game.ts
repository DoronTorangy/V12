import { createGame } from '@v12-engine/engine'
import { campaign, startMission } from './index'
import { maps } from './maps'

/**
 * The campaign's game, whole (`createGame`): its rules, its missions' maps, the mission of a map given as a game of it
 * starts, and its look, fetched as a page first plays it (`./view`, and the client that draws it: not part of a start
 * screen's code, nor of what a server or a test reads). What a page launches, its editor makes maps for and its
 * campaign's scenes play (`scenes.ts`)
 */
export const campaignGame = createGame(campaign).maps(maps)

/**
 * What the game does once a world is made from a map, before anyone plays: the map's mission is given (each map is
 * a mission's; a map of none plays on with no objectives). The page's free play, the server, the tests and the
 * editor's Play here each run it with the map; the campaign's own scene gives the mission itself, knowing whether
 * the game is new or loaded from a save
 */
campaignGame.onStart((world, { map }) => startMission(world, map))

// @if !desktop
campaignGame.view(() => import('./view').then((module) => module.campaignView))
// @end
// @if desktop
// its look with what the desktop app adds to it: a Windowed setting, Quit on the pause menu
campaignGame.view(() => Promise.all([import('./view'), import('../desktop')]).then(([look, shell]) => shell.desktopView(look.campaignView)))
// @end
