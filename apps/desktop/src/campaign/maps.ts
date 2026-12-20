import { type GameMap, mapsFrom } from '@v12-engine/engine'

import homestead from '../maps/homestead.vgmap.json'
import fort from '../maps/fort.vgmap.json'
import pass from '../maps/pass.vgmap.json'

/**
 * The maps of the campaign, one a mission: the files in `src/maps`, made in the editor (`/?editor`, whose Save writes
 * them there, with a names file each). A new map is a new file there, imported here as these are. (Not with Vite's
 * `import.meta.glob`: a server run by Node has no such thing.)
 */
const files = {
	'./maps/homestead.vgmap.json': homestead,
	'./maps/fort.vgmap.json': fort,
	'./maps/pass.vgmap.json': pass
}

/** The maps by the name of their file, without `.vgmap.json`: `homestead` */
export const maps: Readonly<Record<string, GameMap>> = mapsFrom(files)

/** The map a game is on when nothing says which, and the one the editor opens first */
export const DEFAULT_MAP = 'homestead'

/** A map by name, as a copy: a game changes nothing of what the next one starts from */
export function campaignMap(name = DEFAULT_MAP): GameMap {
	const map = maps[name]
	if (!map) throw new Error(`The campaign has no map "${name}": its maps are ${Object.keys(maps).join(', ')}`)
	return structuredClone(map)
}

/** The file a map came from, by its name as the map says it: how the rules know which mission a map is */
export function mapKeyOf(map: Pick<GameMap, 'name'>): string | undefined {
	return Object.entries(maps).find(([, each]) => each.name === map.name)?.[0]
}
