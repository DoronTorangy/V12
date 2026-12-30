/** The trophies' place of the Dreadmourn: see `menu-trophy.ts` */
import type { GameMap } from '@v12-engine/engine'
import { trophyLand } from './menu-trophy'

export default function menuTrophyDreadmourn(): GameMap {
	return trophyLand('dreadmourn')
}
