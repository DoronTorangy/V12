/** The trophies' place of the Coldforge: see `menu-trophy.ts` */
import type { GameMap } from '@v12-engine/engine'
import { trophyLand } from './menu-trophy'

export default function menuTrophyColdforge(): GameMap {
	return trophyLand('coldforge')
}
