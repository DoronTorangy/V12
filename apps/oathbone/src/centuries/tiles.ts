/** What the mode's ground is painted with (`ground.ts`), and the grass that hides */
import { type CellLayerDef } from '@v12-engine/engine'
import { grassLayer } from '../game/plants'
import { type Ground, LAND } from './ground'

/** In the jungle one goes a little slower, whatever it is painted with there; on everything else nobody does, or a road's paint would decide a chase */
export const tiles = LAND.map(({ id, name, slow }: Ground) => ({ id, name, ...(slow && { speed: 0.9 }) }))

/** The layer of a map's cells where the grass stands high enough to hide in */
export const GRASS = 'rc.grass'
/** What is written in it, by whose half of the land it grows on: it hides alike, and looks like what grows there */
export const TALL_OF = { sworn: 1, forsworn: 2 } as const
export const layers: CellLayerDef[] = [
	{
		id: GRASS,
		name: 'Tall grass',
		color: [0.4, 0.6, 0.25],
		values: [
			{ value: TALL_OF.sworn, name: 'Tall grass' },
			{ value: TALL_OF.forsworn, name: 'Tall grass, dead', color: [0.5, 0.5, 0.64] }
		]
	},
	// (what only grows there, short, and hides nobody: the campaign's own. Nothing here sets grass on fire)
	{ ...grassLayer, values: grassLayer.values!.map(({ foliage: _, ...value }) => value) }
]
