/** Mission V, "The Cold Mountain" (`game/missions/coldmountain`): the parts of the map in the order they are laid, each in `coldmountain/` */
import type { GameMap } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../src/ids'
import { DUSK, GUARD } from '../../src/game/missions/coldmountain/places'
import { environments } from '../../src/look/environments'
import { bay } from './coldmountain/bay'
import { AT, cutTunnels, HIGH, shape } from './coldmountain/land'
import { grown } from './coldmountain/growth'
import { painted } from './coldmountain/ground'
import { lively } from './coldmountain/life'
import { people } from './coldmountain/people'
import { named, NAMES } from './coldmountain/names'
import { standing } from './coldmountain/standing'
import { ways } from './coldmountain/ways'
import { finish, fresh } from './lib'

export default function coldmountain(): GameMap {
	const map = fresh({
		id: 'coldmountain',
		name: 'The Cold Mountain',
		description: 'A mountain full of children, and a stolen heart to warm them',
		played: { width: 176, depth: 176 },
		margin: 24,
		tile: 'snow',
		height: HIGH.foot,
		environment: environments.coldmountain,
		seats: [
			{
				id: PLAYER,
				name: 'Brinehold',
				team: 1,
				color: [0.13, 0.5, 0.72],
				controller: 'person',
				start: AT.camp,
				resources: { gold: 900, lumber: 450 }
			},
			{ id: ALLY, name: 'Windhollow', team: 1, color: [0.95, 0.74, 0.26], controller: 'nobody', start: AT.camp },
			{
				id: ENEMY,
				name: 'Coldforge',
				team: 2,
				color: [0.92, 0.36, 0.1],
				controller: 'computer',
				start: AT.cinderyard,
				resources: { gold: 1000, lumber: 500 }
			},
			{
				id: RIVAL,
				name: 'Mothveil',
				team: 2,
				color: [0.56, 0.26, 0.78],
				controller: 'computer',
				start: AT.mothcamp,
				resources: { gold: 1000, lumber: 500 }
			},
			{ id: GUARD, name: 'The kiln’s watch', team: 2, color: [0.92, 0.36, 0.1], controller: 'nobody', start: AT.kiln },
			{ id: DUSK, name: 'The dark', team: 2, color: [0.4, 0.2, 0.62], controller: 'nobody', start: AT.kiln }
		]
	})
	const races: Record<number, string> = {
		[PLAYER]: 'brinehold',
		[ALLY]: 'windhollow',
		[ENEMY]: 'coldforge',
		[RIVAL]: 'mothveil',
		[GUARD]: 'coldforge',
		[DUSK]: 'mothveil'
	}
	// (who has a start and nothing standing is given a hall and workers there: only those with a base of their own have one)
	const based = [PLAYER, ENEMY, RIVAL] as number[]
	map.players = map.players.map((seat) => ({ ...seat, race: races[seat.id], ...(!based.includes(seat.id) && { start: undefined }) }))

	shape(map)
	const tunnels = cutTunnels(map)
	const laid = ways(map)
	bay(map)
	people(map)
	painted(map, laid, tunnels.floor)
	standing(map, laid, tunnels)
	grown(map, laid, tunnels.floor)
	lively(map, laid)
	named(map, laid)
	return finish(map, { names: NAMES })
}
