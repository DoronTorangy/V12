import type { GameMap } from '../../map'
import type { MapProblem } from '../../mapFields'
import { RANDOM_RACE } from '../../races'
import type { Registry } from '../../registry'
import { availableTo } from '../../shared'
import type { MapRule } from '../rule'

/**
 * What is wrong with the races of a map: a player fixed to a race the game has not got, or the map offering one, are
 * errors (a world is not made from it); what is placed for a player that their race may not have is a warning. What
 * the map offers is for the players it fixes no race for: one fixed to another is as the map means it
 */
function raceProblems(map: GameMap, registry: Registry): MapProblem[] {
	const problems: MapProblem[] = []
	const known = (race: string) => race === RANDOM_RACE || registry.races.has(race)
	const none = registry.races.size === 0
	for (const race of map.races ?? []) {
		if (race === RANDOM_RACE || registry.races.has(race)) continue
		problems.push({
			message: `The map offers the race "${race}", which ${none ? 'the game does not have: it has no races' : 'is no race of the game'}`,
			error: true,
			rule: 'unknown-race'
		})
	}
	for (const player of map.players) {
		if (player.race === undefined) continue
		if (!known(player.race)) {
			problems.push({
				message: `${player.name} plays the race "${player.race}", which ${none ? 'the game does not have: it has no races' : 'is no race of the game'}`,
				error: true,
				at: player.start,
				rule: 'unknown-race',
				about: { player: player.id }
			})
		}
	}
	// what a player whose race is fixed may not have: they could not make it, and it is theirs all the same
	const fixed = new Map(
		map.players.filter((player) => player.race && player.race !== RANDOM_RACE && registry.races.has(player.race)).map((player) => [player.id, player])
	)
	for (const object of map.objects) {
		const owner = fixed.get(object.owner)
		if (!owner || !registry.units.has(object.type)) continue
		const def = registry.unit(object.type)
		if (availableTo(def, owner.race)) continue
		problems.push({
			message: `${def.name} is ${registry.race(def.race!).name}, and ${owner.name} plays ${registry.race(owner.race!).name}`,
			at: object,
			rule: 'other-race',
			about: { object: object.id }
		})
	}
	return problems
}

/** The races of the map, its players and what is placed for them */
export const raceRules: MapRule = {
	id: 'races',
	check(map, registry, say) {
		for (const problem of raceProblems(map, registry)) say(problem)
	}
}
