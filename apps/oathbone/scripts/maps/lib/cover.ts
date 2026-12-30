/** Which of a map's scenery is tall enough to stand behind: kept in the map as the layer `cover`, for the rules and the picture of who sees what (`src/game/lib/cover.ts`) */
import type { GameMap } from '@v12-engine/engine'
import { coverOf } from '../../../src/game/lib/cover'
import { COVER } from '../../../src/game/lib/sightline'

/** Writes the layer from the scenery that blocks the way. Last of all, once everything stands: `finish` does it */
export function coverCells(map: GameMap): void {
	;(map.cells ??= {})[COVER] = coverOf(map.doodads, map.width, map.depth)
}
