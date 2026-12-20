import { maxPlayersOf } from '../../game'
import { MAP_CREEPS, MAP_NEUTRAL, MAX_MAP_PLAYERS } from '../../map'
import type { MapRule } from '../rule'

/** How many players the map has, against what the game allows */
export const playerRules: MapRule = {
	id: 'players',
	check(map, registry, say, _context) {
		const players = map.players.filter((player) => player.id !== MAP_CREEPS && player.id !== MAP_NEUTRAL).length
		const most = registry.module ? maxPlayersOf(registry.module) : MAX_MAP_PLAYERS
		if (players > most) say({ message: `The map has ${players} players, and the game allows ${most}`, error: true, rule: 'too-many-players' })
	}
}
