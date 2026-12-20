/**
 * The maps of the game, each a file in `src/maps` made by a script of `scripts/maps/` (`npm run map -- run …`) and
 * polished in the editor (`/?editor`, whose Save writes there too). `mapsFrom` names each by its file:
 * `./maps/b1-02-saltground.vgmap.json` is `b1-02-saltground`, what a mission of the campaign (`src/campaign.json`) and
 * `mapNamed` ask for. A new map is a new file there, imported here as these are (not with Vite's `import.meta.glob`:
 * the `v12` command and the tests read this file in Node)
 */
import { createMap, type GameMap, mapsFrom } from '@v12-engine/engine'
import firstship from './maps/b1-01-firstship.vgmap.json'
import saltground from './maps/b1-02-saltground.vgmap.json'
import kraal from './maps/b1-03-kraal.vgmap.json'
import spirehalls from './maps/b1-04-spirehalls.vgmap.json'
import firstfire from './maps/b1-05-firstfire.vgmap.json'
import queensgift from './maps/b1-06-queensgift.vgmap.json'
import caulflood from './maps/b1-07-caulflood.vgmap.json'
import compact from './maps/b1-08-compact.vgmap.json'
import fences from './maps/b2-01-fences.vgmap.json'
import well from './maps/b2-02-well.vgmap.json'
import thirdship from './maps/b2-03-thirdship.vgmap.json'
import dykecut from './maps/b2-04-dykecut.vgmap.json'
import spire from './maps/b2-05-spire.vgmap.json'
import moot from './maps/b2-06-moot.vgmap.json'
import harvest from './maps/b2-07-harvest.vgmap.json'
import after from './maps/b2-08-after.vgmap.json'
import watch from './maps/b2-09-watch.vgmap.json'

/** The maps by name: each file's name without its folder and `.vgmap.json` */
export const maps: Readonly<Record<string, GameMap>> = mapsFrom({
	'./maps/b1-01-firstship.vgmap.json': firstship,
	'./maps/b1-02-saltground.vgmap.json': saltground,
	'./maps/b1-03-kraal.vgmap.json': kraal,
	'./maps/b1-04-spirehalls.vgmap.json': spirehalls,
	'./maps/b1-05-firstfire.vgmap.json': firstfire,
	'./maps/b1-06-queensgift.vgmap.json': queensgift,
	'./maps/b1-07-caulflood.vgmap.json': caulflood,
	'./maps/b1-08-compact.vgmap.json': compact,
	'./maps/b2-01-fences.vgmap.json': fences,
	'./maps/b2-02-well.vgmap.json': well,
	'./maps/b2-03-thirdship.vgmap.json': thirdship,
	'./maps/b2-04-dykecut.vgmap.json': dykecut,
	'./maps/b2-05-spire.vgmap.json': spire,
	'./maps/b2-06-moot.vgmap.json': moot,
	'./maps/b2-07-harvest.vgmap.json': harvest,
	'./maps/b2-08-after.vgmap.json': after,
	'./maps/b2-09-watch.vgmap.json': watch
})

/** The map a game is on when nothing says which, and the one the editor opens first */
export const DEFAULT_MAP = 'b1-02-saltground'

/** A map by name, as a copy: a game changes nothing of what the next one starts from. With no such map, a flat one of the game's */
export function mapNamed(name = DEFAULT_MAP): GameMap {
	const map = maps[name]
	if (!map && name === DEFAULT_MAP) return createMap({ width: 64, depth: 64, game: 'warden', name: 'The Reach' })
	if (!map) throw new Error(`There is no map "${name}": the maps are ${Object.keys(maps).join(', ')}`)
	return structuredClone(map)
}

/** The file a map came from, by its name as the map says it: how the rules know which mission a map is */
export function mapKeyOf(map: Pick<GameMap, 'name'>): string | undefined {
	return Object.entries(maps).find(([, each]) => each.name === map.name)?.[0]
}
