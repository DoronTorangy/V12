/**
 * Neutral camps the RTS examples share: creeps that guard a spot (with the heroes pack), for the hero to hunt and the
 * army to clear. They are the map's (`GameMap.camps`): a map with camps has the creeps' player, and its world puts them
 * down as it is made. Laid out again, a camp is brought back where it was (`respawnCamp`)
 */
import { campsOf, type GameMap, MAP_CREEPS, respawnCamp, spawnCamp, type Vec2, type World } from '@v12-engine/engine'

/** A camp: its name, where it stands and who is in it */
export interface CampSpot {
	name: string
	at: Vec2
	types: string[]
}

/** The map with the camps on it, by name */
export function withCamps(map: GameMap, spots: readonly CampSpot[]): GameMap {
	map.camps.push(...spots.map((spot, i) => ({ id: i + 1, name: spot.name, x: spot.at.x, z: spot.at.z, units: [...spot.types] })))
	return map
}

/** The camps, each where it was: new ones the first time, the same brought back afterwards (what stood there taken away first) */
export function camps(world: World, spots: readonly CampSpot[]): void {
	const all = campsOf(world)
	for (const spot of spots) {
		const camp = all.find((each) => each.name === spot.name)
		if (!camp) {
			spawnCamp(world, MAP_CREEPS, spot.at, spot.types).name = spot.name
			continue
		}
		for (const id of camp.members) {
			const creep = world.get(id)
			if (creep?.alive) world.kill(creep, undefined, false, 'removed')
		}
		respawnCamp(world, camp)
	}
}
