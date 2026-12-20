/**
 * The rules, by the name every part of the project knows them by (the page, the editor, the server, the tests):
 * the game's are in `src/game/rules.ts`, its missions in `src/game/missions/`
 */
import type { GameMap, World } from '@v12-engine/engine'
import { startMission } from './game/missions'

export { ALLY, CORVANE, ENEMY, MSG, PLAYER, RES, TILE, UNIT } from './ids'
export { rules } from './game/rules'

/**
 * What the game does once a world is made from a map, before anyone plays: the map's mission is given (each map is a
 * mission's). The page's free play, the editor's Play here and the tests call it with the map; the campaign's own
 * scene gives the mission itself, knowing whether the game is new or loaded from a save, and its difficulty
 */
export function onStart(world: World, { map }: { map?: GameMap }): void {
	startMission(world, map)
}

// the rules' new versions (npm run dev) are taken where they are made (`game/rules.ts`, `look/view.ts`): nothing here to make again
if (import.meta.hot) import.meta.hot.accept(['./game/missions', './game/rules'], () => {})
