import { createWorldFromMap, type GameMap, type Rules, type World } from '@v12-engine/engine'
import { type BrainDef, lanesBrain } from '@v12-engine/engine/ai'
import { lanesMap as mapOn, lanesOn } from '#example/games/lanes/index'
import { melee } from '#example/games/melee/index'
import { tiles } from '#example/games/melee/maps'

/*
 * The lanes game put together on melee's units, heroes, items and tiles (a game knows no other game: the scenes put
 * them together), for the Lanes scene, the lanes brain's tests and bench
 */

export { BLUE, core, RED, SIZE } from '#example/games/lanes/index'

/** The lanes game on melee, with the brains it may seat */
export const lanesGame = (brains: BrainDef[] = [lanesBrain]): Rules => lanesOn(melee, brains)

/** Its map, painted with melee's tiles */
export const lanesMap = (): GameMap => mapOn(tiles.map((tile) => tile.id))

/** A lanes game started on its map, with computers seated where asked (the lanes brain, or the one given, which the game lists) */
export async function lanesWorld(
	options: { seed?: number; brain?: BrainDef; game?: Rules; computers?: readonly number[]; every?: number } = {}
): Promise<World> {
	const brain = options.brain ?? lanesBrain
	const game = options.game ?? lanesGame(brain === lanesBrain ? [lanesBrain] : [lanesBrain, brain])
	const world = await createWorldFromMap({ rules: game, map: lanesMap(), seed: options.seed ?? 1 })
	for (const player of options.computers ?? [])
		world.computers.seat(player, { ...(options.every === undefined ? {} : { every: options.every }), brain })
	return world
}
