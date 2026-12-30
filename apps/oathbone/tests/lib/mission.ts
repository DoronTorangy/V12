/** A mission of the campaign begun with nothing drawn, as its test plays it */
import { cinematicPlayed, createWorldFromMap, type World } from '@v12-engine/engine'
import { game } from '../../src/game'
import type { Difficulty } from '../../src/game/difficulty'
import { type MissionId, missions } from '../../src/game/missions'
import { rules } from '../../src/game/rules'
import { PLAYER } from '../../src/ids'

/**
 * Nobody watches: every film is over as it begins, as if it had played to its end. Gives the films played so far
 */
export function unwatched(world: World): string[] {
	const films: string[] = []
	world.events.on(cinematicPlayed, ({ id }) => {
		films.push(id)
		world.issue({ type: 'cinematic', player: PLAYER, cinematic: id, outcome: 'ended' })
	})
	return films
}

export async function beginMission(id: MissionId, difficulty: Difficulty = 'normal', seed = 5): Promise<{ world: World; films: string[] }> {
	const world = await createWorldFromMap({ map: await game.loadMap(id), rules: rules.toRules(), seed })
	world.computers.defaults = { difficulty }
	const films = unwatched(world)
	await missions[id].start(world, { fresh: true })
	return { world, films }
}
