/**
 * The maps of the game: those in `src/maps`, made in its editor (`/?editor`, whose Save writes them there). A new map is
 * a new file there, loaded here as this one is. Each is fetched as a game or the editor first opens it, not with the start
 * screen: a map is hundreds of KB, and the page starts without them (a fetched map is among the game's maps from then on,
 * so a save of a game on it keeps only what changed of its ground). (Not with Vite's `import.meta.glob`: a server run by
 * Node has no such thing.) Random maps come from the rules' generator (`src/melee/generator.ts`): Play a random map on the
 * start screen
 */
import { type GameMap, type LazyMaps, mapsFrom } from '@v12-engine/engine'

/** The maps by the name of their file, without `.vgmap.json`: `bay`, each fetched as it is asked for */
export const maps: LazyMaps = mapsFrom({ './maps/bay.vgmap.json': () => import('./maps/bay.vgmap.json') })

/** The map a game is on when nothing says which, and the one the editor opens first */
export const DEFAULT_MAP = 'bay'

/** A map by name, fetched, as a copy: a game changes nothing of what the next one starts from */
export async function mapNamed(name = DEFAULT_MAP): Promise<GameMap> {
	const map = maps[name]
	if (!map) throw new Error(`There is no map "${name}": the maps are ${Object.keys(maps).join(', ')}`)
	return structuredClone(await map())
}
