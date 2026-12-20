import { reachedByDefault } from '../../mapFields'
import { walkingAreas } from '../cells'
import type { MapRule } from '../rule'

/** Who can walk to whom: starts cut off from each other, mines nobody can walk to */
export const walkingRules: MapRule = {
	id: 'walking',
	check(map, registry, say, _context) {
		// who can walk to whom: starts that are cut off from each other, mines nobody can walk to
		const starts = map.players.filter((player) => player.start)
		if (starts.length) {
			const { at } = walkingAreas(map, registry)
			const areas = starts.map((player) => at(player.start!))
			starts.forEach((player, i) => {
				if (!areas[i])
					say({
						message: `${player.name} starts where nothing can walk`,
						error: true,
						at: player.start,
						rule: 'start-blocked',
						about: { player: player.id }
					})
				else if (areas.some((other, j) => j !== i && other && other !== areas[i])) {
					say({
						message: `${player.name} cannot walk to every other start: a cliff, water or what is built is in the way`,
						at: player.start,
						rule: 'starts-apart',
						about: { player: player.id }
					})
				}
			})
			const reached = new Set(areas.filter(Boolean))
			for (const object of map.objects) {
				if (!registry.units.has(object.type)) continue
				const def = registry.unit(object.type)
				// what is mined, not what is cut, unless the game says: trees stand where they stand
				if (!(registry.module?.editor?.reach ?? reachedByDefault)(def)) continue
				if (!reached.has(at(object)))
					say({ message: `Nobody can walk to the ${def.name} here`, at: object, rule: 'unreachable', about: { object: object.id } })
			}
		}
	}
}
