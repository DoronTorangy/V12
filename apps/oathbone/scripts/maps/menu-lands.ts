/**
 * Whose colours the menus' figures wear: the four peoples as a menu map's seats, none of them played, each in its one colour
 * (sea green, ember orange, storm yellow, pale violet). A seat with a start is
 * given its hall and its workers by the game, so a menu's map takes its seats' starts away again (`nobodyStarts`)
 */
import type { GameMap } from '@v12-engine/engine'
import type { Seat } from './lib'

export const LAND = { salt: 1, kiln: 2, wind: 3, moth: 4 } as const

const nowhere = { x: 0, z: 0 }
export const lands: Seat[] = [
	{ id: LAND.salt, name: 'Brinehold', team: 1, color: [0.2, 0.62, 0.55], controller: 'person', start: nowhere },
	{ id: LAND.kiln, name: 'Coldforge', team: 2, color: [0.94, 0.45, 0.13], controller: 'nobody', start: nowhere },
	{ id: LAND.wind, name: 'Windhollow', team: 3, color: [0.92, 0.74, 0.2], controller: 'nobody', start: nowhere },
	{ id: LAND.moth, name: 'Mothveil', team: 4, color: [0.7, 0.6, 0.95], controller: 'nobody', start: nowhere }
]

/** Nobody starts on the map: the game puts nothing of its own on it */
export function nobodyStarts(map: GameMap): GameMap {
	for (const seat of map.players) delete seat.start
	return map
}
