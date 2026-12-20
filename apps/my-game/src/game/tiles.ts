import { defineTile } from '@v12-engine/engine'
import { TILE } from '../ids'

/**
 * What the ground is painted with (`assets.md` §3): the rules' names for it, which the map editor's Paint offers and
 * the rules read (`world.registry.tile('field')`). The Reclaimed's four states come first, in the order the Pump steps
 * them; how each looks is the view's (`look/ground.ts`). A map keeps its paint by these names, so the order can change
 */
export const tiles = [
	defineTile({ id: TILE.saltMud, name: 'Salt mud', speed: 0.7 }),
	defineTile({ id: TILE.saltCrust, name: 'Salt crust', speed: 0.9 }),
	defineTile({ id: TILE.wetEarth, name: 'Wet earth', speed: 0.85 }),
	defineTile({ id: TILE.field, name: 'Field' }),
	defineTile({ id: TILE.stubble, name: 'Stubble' }),
	defineTile({ id: TILE.meadow, name: 'Salt meadow' }),
	defineTile({ id: TILE.hillTurf, name: 'Hill turf' }),
	defineTile({ id: TILE.heather, name: 'Heather', speed: 0.9 }),
	defineTile({ id: TILE.bog, name: 'Bog', speed: 0.6 }),
	defineTile({ id: TILE.scree, name: 'Scree', speed: 0.85 }),
	defineTile({ id: TILE.torStone, name: 'Tor stone' }),
	defineTile({ id: TILE.cobble, name: 'Cobbles', speed: 1.1 }),
	defineTile({ id: TILE.dykeStone, name: 'Dyke stone', speed: 1.1 }),
	defineTile({ id: TILE.marble, name: 'Marble', speed: 1.1 }),
	defineTile({ id: TILE.corvaneRoad, name: 'Corvane road', speed: 1.2 }),
	defineTile({ id: TILE.sand, name: 'Sand', speed: 0.9 }),
	defineTile({ id: TILE.snow, name: 'Snow', speed: 0.8 }),
	// the worn way from a settlement's gate to the road: earth trodden bare, a little quicker than grass
	defineTile({ id: TILE.track, name: 'Worn track', speed: 1.05 }),
	// painted from pictures (`look/ground.ts`): grass and woods, the roads and stones of a village, a mountain's snow and rock
	defineTile({ id: TILE.grass, name: 'Grass' }),
	defineTile({ id: TILE.patchyGrass, name: 'Patchy grass' }),
	defineTile({ id: TILE.forestFloor, name: 'Forest floor', speed: 0.9 }),
	defineTile({ id: TILE.mossHeath, name: 'Moss heath', speed: 0.9 }),
	defineTile({ id: TILE.leafLitter, name: 'Fallen leaves' }),
	defineTile({ id: TILE.dirtRoad, name: 'Dirt road', speed: 1.1 }),
	defineTile({ id: TILE.oldCobbles, name: 'Old cobbles', speed: 1.1 }),
	defineTile({ id: TILE.mossRock, name: 'Mossy rock', speed: 0.85 }),
	defineTile({ id: TILE.snowDeep, name: 'Deep snow', speed: 0.7 }),
	defineTile({ id: TILE.snowTrodden, name: 'Trodden snow', speed: 0.85 }),
	defineTile({ id: TILE.greyRock, name: 'Grey rock', speed: 0.85 }),
	defineTile({ id: TILE.darkRock, name: 'Dark rock', speed: 0.85 }),
	defineTile({ id: TILE.paleScree, name: 'Pale scree', speed: 0.85 })
]
