/** The trophies' place of the Brinehold: see `menu-trophy.ts` */
import type { GameMap } from '@v12-engine/engine'
import { trophyLand } from './menu-trophy'

export default function menuTrophyBrinehold(): GameMap {
	return trophyLand('brinehold')
}
