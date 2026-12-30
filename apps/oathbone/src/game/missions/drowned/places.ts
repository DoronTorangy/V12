/** What the map of mission I (`scripts/maps/drowned.ts`) and its rules both go by, and how the rules find who and where */
import { areaShapeOf, type Entity, inShape, type World } from '@v12-engine/engine'

/**
 * How high the sea stands once it has come in, by the map's own heights: the road lies under it, the kings' headland and the gate over it.
 * Less than a cell over where it stands before: a step higher than that is drawn as a waterfall
 */
export const TIDE = 2.25
export const SEA = 1.35

export const orsenOf = (world: World): Entity | undefined => world.named('orsen')
export const harrowOf = (world: World): Entity | undefined => world.named('harrow')
export const patienceOf = (world: World): Entity | undefined => world.named('patience')
export const fusewickOf = (world: World): Entity | undefined => world.named('fusewick')

export function isIn(world: World, one: Entity | undefined, region: string): boolean {
	const shape = areaShapeOf({ region }, world.map.regions)
	return !!one?.alive && !!shape && inShape(shape, one.pos)
}

/** Whether Orsen has come to a region of the map: what most of the mission waits for */
export const reached = (region: string) => (world: World) => isIn(world, orsenOf(world), region)
