/** The places of "The Uncharted Wood", which its map, its rules and its films all read, and how the rules find who and where */
import { areaShapeOf, type Entity, inShape, type Vec2, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'

/** The land shown round the part that is played */
export const MARGIN = 30
const at = (x: number, z: number): Vec2 => ({ x: MARGIN + x, z: MARGIN + z })

/** How high the wood's floor lies */
export const FLOOR = 4

export const CAMP = at(50, 62)
/** Where the road goes out into the snow */
export const ROAD_END = at(5, 57)
/** What is felled, in the order it is asked for: beside the camp, north of it, in the middle of the wood, past the stream */
export const CLEARINGS = [at(100, 50), at(58, 118), at(112, 102), at(164, 56)] as const
/** How far a clearing's trees stand round its middle */
export const FELLED = 12
/** The four that are older than the rest, with a light in their roots */
export const GREAT_TREES = [at(85, 86), at(98, 150), at(154, 100), at(192, 86)] as const
/** The water the eleven went for */
export const SPRING = at(128, 20)
/** The street in the trees: from the curtain at its west end to the white hall at its east */
export const CURTAIN = at(130, 142)
export const STREET = { from: at(134, 146), to: at(178, 150) }
export const HALL = at(192, 160)
/** Still water before the street */
export const MERE = at(160, 126)
/** Set apart, where no play camera looks: the forty beds in the mountain */
export const NURSERY = { x: 130, z: 10 }
/** And a room of silk in one of the houses, for the last film */
export const SILK_ROOM = { x: 205, z: 12 }

/** Who comes out of the trees: with needles, with bows, unseen */
export const NEEDLE: Folk = 'gloomstitch'
export const ARCHER: Folk = 'duskneedle'
export const DANCER: Folk = 'veildancer'
/** Who fells */
export const LOGGER: Folk = 'ashraker'

export const ashkaOf = (world: World): Entity | undefined => world.named('ashka')
export const fusewickOf = (world: World): Entity | undefined => world.named('fusewick')

export function isIn(world: World, one: Entity | undefined, region: string): boolean {
	const shape = areaShapeOf({ region }, world.map.regions)
	return !!one?.alive && !!shape && inShape(shape, one.pos)
}
