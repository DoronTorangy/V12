/**
 * The game, whole, as every part of the project takes it (`createGame`): the campaign's (`src/campaign/game.ts`): its
 * rules (`src/campaign`), its look (`src/campaign/view`, fetched as the page first plays it), its maps and the mission
 * of a map given as a game of it starts. The page, the server, the editor and the tests all take this
 */
export { campaignGame as game } from './campaign/game'
export { ENEMY, PLAYER, UNIT } from './campaign'
// (saved while it runs, the campaign's rules and its look take their new versions with no new page:
// `src/campaign/index.ts` and `src/campaign/view/index.ts` say so)
