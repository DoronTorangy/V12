/** Heights and lines of "The Endless War", which its map, its rules and its films all read, and how the rules find who and where */
import { areaShapeOf, type Entity, inShape, type Vec2, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'

/** How high the sea stands behind the dyke, the dyke's crown over it, and the fields it would lie on */
export const SEA = 6.2
export const CROWN = 7.4
export const FIELDS = 1
/** How high it lies over the fields once it is in */
export const LAKE = 4.2

/** The dyke: the foot of its timber, and its crown from one edge to the other, by z */
export const DYKE = { foot: 159.6, from: 165, to: 171 }

const at = (x: number, z: number): Vec2 => ({ x, z })
export const GATE = at(106, DYKE.foot - 0.2)
export const HOUSE = at(127, 184)
export const LOW_HAVEN = at(148, 122)
export const MILL = at(140, 132)
export const SALTMARSH = at(110, 112)
export const EEL_END = at(70, 124)
export const WALL = at(128, 64)
export const CAMP = at(149, 65)

/** Who comes for Windhollow: the many, on horned horses; who throws from behind them; who beats the time for them; and one who knows the king */
export const RIDER: Folk = 'hornrider'
export const THROWER: Folk = 'kitelancer'
export const CAPTAIN: Folk = 'drumcaller'
export const HESSA: Folk = 'hornrider_hessa'

export const orsenOf = (world: World): Entity | undefined => world.named('orsen')
export const harrowOf = (world: World): Entity | undefined => world.named('harrow')
export const vaelaOf = (world: World): Entity | undefined => world.named('vaela')

export function isIn(world: World, one: Entity | undefined, region: string): boolean {
	const shape = areaShapeOf({ region }, world.map.regions)
	return !!one?.alive && !!shape && inShape(shape, one.pos)
}

/** Whether Orsen has come to a region of the map */
export const reached = (region: string) => (world: World) => isIn(world, orsenOf(world), region)
