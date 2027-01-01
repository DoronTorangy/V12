/** What the mode's ground is painted with: the war's own country, of the campaign's tiles */
import { type CellLayerDef } from '@v12-engine/engine'
import { grassLayer } from '../game/plants'
import { type LandTile, tiles as all } from '../game/tiles'

/** In the jungle one goes a little slower, whatever it is painted with there; on everything else nobody does, or a road's paint would decide a chase */
const SLOW: readonly LandTile[] = ['plough', 'forestFloor', 'moss', 'tidalMud']
const USED: readonly LandTile[] = [
	...['stubble', 'poorGrass', 'wetFlags', 'mudWay', 'fenMud', 'wetPlanks', 'saltFlags', 'seaSand', 'shingle'],
	...['cinder', 'ash', 'deadLand', 'deadAsh', 'dullPatches', 'scree'],
	...SLOW
] as LandTile[]
export const tiles = all
	.filter(({ id }) => (USED as readonly string[]).includes(id))
	.map(({ speed: _, ...tile }) => ((SLOW as readonly string[]).includes(tile.id) ? { ...tile, speed: 0.9 } : tile))

/** The layer of a map's cells where the grass stands high enough to hide in */
export const GRASS = 'rc.grass'
export const layers: CellLayerDef[] = [
	{ id: GRASS, name: 'Tall grass', color: [0.4, 0.6, 0.25] },
	// (what only grows there, short, and hides nobody: the campaign's own. Nothing here sets grass on fire)
	{ ...grassLayer, values: grassLayer.values!.map(({ foliage: _, ...value }) => value) }
]
